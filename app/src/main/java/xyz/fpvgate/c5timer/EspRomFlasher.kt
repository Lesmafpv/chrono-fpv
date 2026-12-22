package xyz.fpvgate.c5timer

import java.io.ByteArrayOutputStream
import java.security.MessageDigest

/**
 * Flashing an ESP32 through its ROM serial bootloader, the way esptool does it with
 * --no-stub (protocol: https://docs.espressif.com/projects/esptool/en/latest/esp32/advanced-topics/serial-protocol.html).
 * No Android types here, so it can be tested on a plain JVM against a simulator.
 *
 * Sequence: (reset into download mode) -> SYNC -> GET_SECURITY_INFO (chip id) ->
 * SPI_ATTACH -> SPI_SET_PARAMS -> FLASH_BEGIN (the ROM erases) -> FLASH_DATA blocks of
 * 0x400 bytes -> SPI_FLASH_MD5 check -> hard reset.
 */
class EspRomFlasher(private val port: Port, private val log: (String) -> Unit = {}) {

    interface Port {
        fun write(data: ByteArray)
        /** Reads what is available within [timeoutMs]; returns the number of bytes, 0 on timeout. */
        fun read(buf: ByteArray, timeoutMs: Int): Int
        /** DTR / RTS as pyserial sets them: true = asserted (line LOW). */
        fun setDtr(on: Boolean)
        fun setRts(on: Boolean)
        fun sleep(ms: Long) = Thread.sleep(ms)
    }

    class FlashError(msg: String) : Exception(msg)

    companion object {
        const val SYNC = 0x08
        const val READ_REG = 0x0A
        const val WRITE_REG = 0x09
        const val SPI_SET_PARAMS = 0x0B
        const val SPI_ATTACH = 0x0D
        const val FLASH_BEGIN = 0x02
        const val FLASH_DATA = 0x03
        const val SPI_FLASH_MD5 = 0x13
        const val GET_SECURITY_INFO = 0x14
        const val FLASH_WRITE_SIZE = 0x400
        const val CHECKSUM_MAGIC = 0xEF
        /** Messages d'annulation, reconnus tels quels par c5-flash.js (ne pas traduire ici). */
        const val CANCELLED = "annulé"
        const val CANCELLED_BEFORE = "annulé avant écriture"

        /** IMAGE_CHIP_ID values used by esptool and in the image header. */
        val CHIP_NAMES = mapOf(
            0 to "ESP32", 2 to "ESP32-S2", 5 to "ESP32-C3", 9 to "ESP32-S3", 12 to "ESP32-C2",
            13 to "ESP32-C6", 16 to "ESP32-H2", 18 to "ESP32-P4", 20 to "ESP32-C61", 23 to "ESP32-C5",
        )
        fun chipName(id: Int?): String = if (id == null) "?" else CHIP_NAMES[id] ?: tr("puce n°$id", "chip no. $id")

        /** Where the 2nd-stage bootloader sits for each chip (a "complete" image starts at 0x0). */
        private val BOOTLOADER_OFFSET = mapOf(0 to 0x1000, 2 to 0x1000, 23 to 0x2000, 18 to 0x2000, 20 to 0x0)

        data class ImageInfo(
            val chipId: Int?,          // from the image header (null: no ESP image found)
            val headerOffset: Int,     // where that header is inside the file
            val flashSizeBytes: Int?,  // flash size written in the header
            val complete: Boolean,     // bootloader at the right place + partition table at 0x8000
        )

        /** What is inside a .bin, assuming it is written at flash address [offset]. */
        fun inspectImage(data: ByteArray, offset: Int): ImageInfo {
            fun header(h: Int): Pair<Int, Int?>? {
                if (h + 24 > data.size || (data[h].toInt() and 0xFF) != 0xE9) return null
                val segs = data[h + 1].toInt() and 0xFF
                if (segs == 0 || segs > 16) return null
                val chip = (data[h + 12].toInt() and 0xFF) or ((data[h + 13].toInt() and 0xFF) shl 8)
                val sizeCode = (data[h + 3].toInt() and 0xF0) shr 4
                return chip to (if (sizeCode in 0..6) (1 shl (20 + sizeCode)) else null)   // 1 MB .. 64 MB
            }
            if (offset == 0) {
                // A complete image: the bootloader where this chip's ROM looks for it, partition table at 0x8000.
                val partTable = data.size > 0x8002 && (data[0x8000].toInt() and 0xFF) == 0xAA && (data[0x8001].toInt() and 0xFF) == 0x50
                for (h in listOf(0x0, 0x1000, 0x2000)) {
                    val hd = header(h) ?: continue
                    if ((BOOTLOADER_OFFSET[hd.first] ?: 0x0) != h) continue
                    return ImageInfo(hd.first, h, hd.second, partTable)
                }
            }
            val hd = header(0) ?: return ImageInfo(null, -1, null, false)
            return ImageInfo(hd.first, 0, hd.second, false)
        }

        fun md5Hex(data: ByteArray): String =
            MessageDigest.getInstance("MD5").digest(data).joinToString("") { "%02x".format(it) }
    }

    var chipId: Int? = null; private set

    // ---- SLIP ------------------------------------------------------------------------------------
    private fun slipEncode(p: ByteArray): ByteArray {
        val o = ByteArrayOutputStream(p.size + 16)
        o.write(0xC0)
        for (b in p) when (b.toInt() and 0xFF) {
            0xC0 -> { o.write(0xDB); o.write(0xDC) }
            0xDB -> { o.write(0xDB); o.write(0xDD) }
            else -> o.write(b.toInt())
        }
        o.write(0xC0)
        return o.toByteArray()
    }

    private val rxBuf = ByteArray(4096)
    private var pending = ByteArray(0)

    /** Next SLIP frame, or null after [timeoutMs]. */
    private fun readFrame(timeoutMs: Int): ByteArray? {
        val end = System.currentTimeMillis() + timeoutMs
        while (true) {
            // Look for a complete frame in what we already have.
            val start = pending.indexOf(0xC0.toByte())
            if (start >= 0) {
                var i = start + 1
                while (i < pending.size && pending[i] == 0xC0.toByte()) i++   // empty frames / doubled delimiters
                val stop = (i until pending.size).firstOrNull { pending[it] == 0xC0.toByte() }
                if (stop != null) {
                    val raw = pending.copyOfRange(i, stop)
                    pending = pending.copyOfRange(stop, pending.size)   // keep the closing 0xC0 as next opener
                    val o = ByteArrayOutputStream(raw.size)
                    var k = 0
                    while (k < raw.size) {
                        val b = raw[k].toInt() and 0xFF
                        if (b == 0xDB && k + 1 < raw.size) {
                            o.write(if ((raw[k + 1].toInt() and 0xFF) == 0xDC) 0xC0 else 0xDB); k += 2
                        } else { o.write(b); k++ }
                    }
                    return o.toByteArray()
                }
                if (start > 0) pending = pending.copyOfRange(start, pending.size)
            } else if (pending.isNotEmpty()) pending = ByteArray(0)   // noise (boot text) before a frame
            val left = (end - System.currentTimeMillis()).toInt()
            if (left <= 0) return null
            val n = port.read(rxBuf, minOf(left, 100))
            if (n > 0) pending += rxBuf.copyOf(n)
        }
    }

    private fun flushInput() { pending = ByteArray(0); while (port.read(rxBuf, 20) > 0) { /* drop */ } }

    // ---- commands ----------------------------------------------------------------------------------
    private fun le32(v: Int) = byteArrayOf(v.toByte(), (v shr 8).toByte(), (v shr 16).toByte(), (v shr 24).toByte())
    private fun u32(b: ByteArray, o: Int) = (b[o].toInt() and 0xFF) or ((b[o + 1].toInt() and 0xFF) shl 8) or
        ((b[o + 2].toInt() and 0xFF) shl 16) or ((b[o + 3].toInt() and 0xFF) shl 24)

    private fun checksum(data: ByteArray): Int { var s = CHECKSUM_MAGIC; for (b in data) s = s xor (b.toInt() and 0xFF); return s }

    private class Reply(val value: Int, val data: ByteArray)

    private fun command(op: Int, data: ByteArray, chk: Int = 0, timeoutMs: Int = 3000): Reply {
        val pkt = byteArrayOf(0x00, op.toByte(), data.size.toByte(), (data.size shr 8).toByte()) + le32(chk) + data
        port.write(slipEncode(pkt))
        val end = System.currentTimeMillis() + timeoutMs
        while (true) {
            val left = (end - System.currentTimeMillis()).toInt()
            if (left <= 0) throw FlashError(tr("pas de réponse à la commande 0x%02X", "no answer to command 0x%02X").format(op))
            val f = readFrame(left) ?: continue
            if (f.size < 8 || f[0].toInt() != 1 || (f[1].toInt() and 0xFF) != op) continue   // other replies (extra SYNCs)
            return Reply(u32(f, 4), f.copyOfRange(8, f.size))
        }
    }

    /** Like esptool's check_command: [respLen] bytes of data, then 2 status bytes (ROM adds 2 more). */
    private fun check(what: String, op: Int, data: ByteArray, chk: Int = 0, respLen: Int = 0, timeoutMs: Int = 3000): ByteArray {
        val r = command(op, data, chk, timeoutMs)
        if (r.data.size < respLen + 2) {
            if (r.data.size >= 2 && r.data[0].toInt() != 0) throw FlashError(tr("$what : erreur 0x%02X", "$what: error 0x%02X").format(r.data[1]))
            throw FlashError(tr("$what : réponse trop courte", "$what: answer too short"))
        }
        if (r.data[respLen].toInt() != 0) throw FlashError(tr("$what : erreur 0x%02X", "$what: error 0x%02X").format(r.data[respLen + 1]))
        return r.data.copyOf(respLen)
    }

    // ---- reset sequences (esptool / esp_pylib) -------------------------------------------------
    /** USB-Serial-JTAG peripheral (VID 303A, PID 1001: ESP32-C3/S3/C5/C6 native USB). Same calls as esptool. */
    fun resetUsbJtagToBootloader() {
        port.setRts(false); port.setDtr(false); port.sleep(100)   // idle
        port.setDtr(true); port.setRts(false); port.sleep(100)    // IO0 low
        port.setRts(true); port.setDtr(false); port.setRts(true)  // reset (through (1,1), not (0,0))
        port.sleep(100)
        port.setDtr(false); port.setRts(false)                     // out of reset, in download mode
    }

    /** Classic DTR/RTS auto-program circuit of dev boards with a USB-UART chip (CP210x, CH340…). */
    fun resetClassicToBootloader() {
        port.setDtr(false); port.setRts(true); port.sleep(100)   // IO0 high, EN low
        port.setDtr(true); port.setRts(false); port.sleep(50)    // IO0 low, EN high
        port.setDtr(false)                                        // IO0 released
    }

    /** Leaves the bootloader and starts the new firmware (pulse on EN through RTS). */
    fun hardReset(usb: Boolean) {
        port.setRts(true); port.sleep(if (usb) 200 else 100)
        port.setRts(false); if (usb) port.sleep(200)
    }

    /**
     * Full chip reset through the low-power watchdog, as esptool's « watchdog-reset » (re-enabled for the
     * ESP32-C5 in esptool 5.x). On chips reached through their own USB-Serial/JTAG, the RTS pulse can
     * leave the chip in download mode (it then only starts again once unplugged); the watchdog reset
     * restarts it on its firmware. Values from esptool 5.7 (targets/esp32c6.py, used by the C5):
     * LP_WDT at 0x600B1C00, write-protect key 0x50D83AA1. Only for the ESP32-C5 (chip id 23).
     */
    fun watchdogResetC5() {
        val base = 0x600B1C00
        val cfg0 = base; val cfg1 = base + 0x4; val wprotect = base + 0x18
        writeReg(wprotect, 0x50D83AA1)                                   // unlock
        writeReg(cfg1, 2000)                                             // timeout
        writeReg(cfg0, (1 shl 31) or (5 shl 28) or (1 shl 8) or 2)       // enable: stage 0 -> system reset
        try { writeReg(wprotect, 0) } catch (_: FlashError) { }          // lock (the reset may come first)
        port.sleep(500)
    }

    fun writeReg(addr: Int, value: Int) {
        check(tr("écriture d'un registre", "register write"), WRITE_REG, le32(addr) + le32(value) + le32(-1) + le32(0))
    }

    /** SYNC, a few attempts. True once the ROM answers. */
    fun sync(attempts: Int = 7): Boolean {
        val payload = byteArrayOf(0x07, 0x07, 0x12, 0x20) + ByteArray(32) { 0x55 }
        repeat(attempts) {
            checkCancelled()
            flushInput()
            try {
                command(SYNC, payload, timeoutMs = 300)
                // The ROM sends 7 more SYNC replies; take what arrives, then start clean.
                repeat(7) { readFrame(60) }
                flushInput()
                return true
            } catch (_: FlashError) { }
        }
        return false
    }

    /** Chip id from GET_SECURITY_INFO (ESP32-S3 and later; null on older ROMs). */
    fun readChipId(): Int? {
        try {
            val r = check(tr("lecture de l'identité", "reading the chip identity"), GET_SECURITY_INFO, ByteArray(0), respLen = 20)
            return u32(r, 12).also { chipId = it }
        } catch (_: FlashError) { flushInput() }
        try {   // ESP32-S2: shorter reply, no chip id
            check(tr("lecture de l'identité", "reading the chip identity"), GET_SECURITY_INFO, ByteArray(0), respLen = 12)
            return 2.also { chipId = it }
        } catch (_: FlashError) { flushInput() }
        // Old ROM: magic value of the original ESP32.
        return try { if (readReg(0x40001000) == 0x00F01D83) 0.also { chipId = it } else null } catch (_: FlashError) { null }
    }

    @Volatile var cancelled = false
    /** Vrai dès que l'effacement a été demandé : avant, annuler laisse la carte intacte. */
    @Volatile var begun = false; private set

    /** Annulation demandée avant toute écriture : on s'arrête là, rien n'est effacé (AN-20). */
    fun checkCancelled() { if (cancelled) throw FlashError(if (begun) CANCELLED else CANCELLED_BEFORE) }

    fun readReg(addr: Int): Int = command(READ_REG, le32(addr)).value

    /**
     * Writes [image] at [offset], then checks the MD5 the ROM computes.
     * [progress] gets 0..1. Returns the MD5 the chip reported.
     */
    fun writeFlash(image: ByteArray, offset: Int, flashSize: Int, attach: Boolean = true, progress: (Float) -> Unit): String {
        checkCancelled()
        if (attach) {   // une fois par session ; les régions suivantes d'un jeu de fichiers s'en passent
            check(tr("activation de la flash", "flash setup"), SPI_ATTACH, ByteArray(8))
            check(tr("taille de la flash", "flash size"), SPI_SET_PARAMS,
                le32(0) + le32(flashSize) + le32(64 * 1024) + le32(4 * 1024) + le32(256) + le32(0xFFFF))
        }

        // Not compressed: what esptool does by default with the ROM loader (--no-stub).
        val blocks = (image.size + FLASH_WRITE_SIZE - 1) / FLASH_WRITE_SIZE
        log(tr("Effacement de ${(image.size + 1023) / 1024} Ko à 0x%X…", "Erasing ${(image.size + 1023) / 1024} KB at 0x%X…").format(offset))
        checkCancelled()   // dernier contrôle : la commande suivante efface la mémoire
        begun = true
        val eraseTimeout = maxOf(3000, (40_000L * image.size / (1024 * 1024)).toInt())
        check(tr("début d'écriture", "write start"), FLASH_BEGIN,
            le32(image.size) + le32(blocks) + le32(FLASH_WRITE_SIZE) + le32(offset) +
                (if (chipId == 0) ByteArray(0) else le32(0)),   // the ESP32 ROM has no "encrypted" field
            timeoutMs = eraseTimeout)
        log(tr("Écriture : ${image.size / 1024} Ko, $blocks blocs…", "Writing: ${image.size / 1024} KB, $blocks blocks…"))
        var lastPct = -1
        for (seq in 0 until blocks) {
            checkCancelled()
            val part = ByteArray(FLASH_WRITE_SIZE) { 0xFF.toByte() }   // last block padded with 0xFF
            System.arraycopy(image, seq * FLASH_WRITE_SIZE, part, 0, minOf(FLASH_WRITE_SIZE, image.size - seq * FLASH_WRITE_SIZE))
            var tries = 3
            while (true) {
                try {
                    check(tr("écriture du bloc $seq", "writing block $seq"), FLASH_DATA,
                        le32(part.size) + le32(seq) + le32(0) + le32(0) + part, checksum(part), timeoutMs = 3000)
                    break
                } catch (e: FlashError) { if (--tries == 0) throw e; flushInput() }
            }
            val pct = (seq + 1) * 100 / blocks
            if (pct != lastPct) { lastPct = pct; progress((seq + 1).toFloat() / blocks) }
        }
        log(tr("Vérification MD5…", "MD5 check…"))
        val md5Timeout = maxOf(3000, (8_000L * image.size / (1024 * 1024)).toInt() + 2000)
        val r = check(tr("calcul du MD5", "MD5 computation"), SPI_FLASH_MD5, le32(offset) + le32(image.size) + le32(0) + le32(0),
            respLen = 32, timeoutMs = md5Timeout)
        val got = String(r, Charsets.US_ASCII).lowercase()
        val want = md5Hex(image)
        if (got != want) throw FlashError(tr("MD5 différent : la puce a $got, le fichier $want", "MD5 mismatch: the chip has $got, the file $want"))
        return got
    }
}
