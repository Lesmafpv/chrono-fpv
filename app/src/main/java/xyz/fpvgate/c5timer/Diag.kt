package xyz.fpvgate.c5timer

import android.os.Build
import java.text.SimpleDateFormat
import java.util.ArrayDeque
import java.util.Date
import java.util.Locale

/** Ce que l'écran de diagnostic affiche. Mis à jour par le pont USB. */
object Diag {
    @Volatile var deviceSeen = "non"
    @Volatile var permission = "—"
    @Volatile var interfaces = "—"
    @Volatile var openState = "fermé"
    @Volatile var lineCoding = "—"
    @Volatile var controlLines = "—"
    @Volatile var bytesRx = 0L
    @Volatile var bytesTx = 0L
    @Volatile var reads = 0L
    @Volatile var framesT = 0L
    @Volatile var framesR = 0L
    @Volatile var crcErrors = 0L
    @Volatile var overflows = 0L
    @Volatile var tts = "pas encore prêt"
    @Volatile var screenOn = false
    @Volatile var lastRxAt = 0L
    @Volatile var extra: () -> String = { "" }

    private val texts = ArrayDeque<String>()
    private val log = ArrayDeque<String>()
    private val fmt = SimpleDateFormat("HH:mm:ss.SSS", Locale.FRANCE)

    @Synchronized fun log(msg: String) {
        log.addLast(fmt.format(Date()) + "  " + msg)
        while (log.size > 120) log.removeFirst()
    }

    @Synchronized fun text(msg: String) {
        texts.addLast(msg.trim().take(200))
        while (texts.size > 6) texts.removeFirst()
    }

    fun resetCounters() {
        bytesRx = 0; bytesTx = 0; reads = 0; framesT = 0; framesR = 0; crcErrors = 0; overflows = 0
        parserBuf = ByteArray(0)
    }

    // ---- décodage des trames pour le diagnostic (A5 5A | type | len u16 LE | payload | CRC-16/X-25)
    private var parserBuf = ByteArray(0)

    private fun crc16x25(b: ByteArray, start: Int, end: Int): Int {
        var c = 0xFFFF
        for (i in start until end) {
            c = c xor (b[i].toInt() and 0xFF)
            repeat(8) { c = if (c and 1 != 0) (c ushr 1) xor 0x8408 else c ushr 1 }
        }
        return c.inv() and 0xFFFF
    }

    fun feed(chunk: ByteArray, n: Int) {
        val b = ByteArray(parserBuf.size + n)
        System.arraycopy(parserBuf, 0, b, 0, parserBuf.size)
        System.arraycopy(chunk, 0, b, parserBuf.size, n)
        var i = 0
        while (true) {
            while (i + 1 < b.size && !(b[i] == 0xA5.toByte() && b[i + 1] == 0x5A.toByte())) i++
            if (i + 5 > b.size) break
            val len = (b[i + 3].toInt() and 0xFF) or ((b[i + 4].toInt() and 0xFF) shl 8)
            if (len > 4096) { i += 2; continue }
            if (i + 7 + len > b.size) break
            val crc = (b[i + 5 + len].toInt() and 0xFF) or ((b[i + 6 + len].toInt() and 0xFF) shl 8)
            if (crc16x25(b, i + 2, i + 5 + len) != crc) { crcErrors++; i += 2; continue }
            when (b[i + 2].toInt().toChar()) {
                'T' -> { framesT++; text(String(b, i + 5, len, Charsets.UTF_8)) }
                'R' -> framesR++
            }
            i += 7 + len
        }
        val keep = minOf(i, b.size)
        parserBuf = if (b.size - keep > 65536) ByteArray(0) else b.copyOfRange(keep, b.size)
    }

    @Synchronized fun report(appVersion: String): String {
        val sb = StringBuilder()
        sb.append("FPVGate Timer Android ").append(appVersion).append('\n')
        sb.append("Téléphone : ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
            .append(" · Android ").append(Build.VERSION.RELEASE).append(" (API ").append(Build.VERSION.SDK_INT).append(")\n\n")
        sb.append("1. Périphérique détecté : ").append(deviceSeen).append('\n')
        sb.append("2. Permission USB : ").append(permission).append('\n')
        sb.append("3. Interfaces : ").append(interfaces).append('\n')
        sb.append("4. Ouverture : ").append(openState).append('\n')
        sb.append("   SET_LINE_CODING 115200 8N1 : ").append(lineCoding).append('\n')
        sb.append("   SET_CONTROL_LINE_STATE 0 (DTR/RTS bas) : ").append(controlLines).append('\n')
        val ago = if (lastRxAt == 0L) "jamais" else "il y a ${(System.currentTimeMillis() - lastRxAt) / 1000} s"
        sb.append("5. Octets reçus : ").append(bytesRx).append(" (dernier : ").append(ago).append(")\n")
        sb.append("   Octets envoyés : ").append(bytesTx).append('\n')
        sb.append("   Trames valides : texte 'T' = ").append(framesT).append(", scan RSSI 'R' = ").append(framesR)
            .append(", erreurs CRC = ").append(crcErrors).append('\n')
        if (overflows > 0) sb.append("   Tampon plein (page trop lente) : ").append(overflows).append('\n')
        sb.append("6. Voix : ").append(tts).append(" · écran maintenu allumé : ").append(if (screenOn) "oui" else "non").append("\n\n")
        extra().let { if (it.isNotEmpty()) sb.append("7. ").append(it).append("\n\n") }
        sb.append("Derniers messages texte du C5 :\n")
        if (texts.isEmpty()) sb.append("  (aucun)\n") else texts.forEach { sb.append("  ").append(it).append('\n') }
        sb.append("\nJournal :\n")
        log.reversed().forEach { sb.append(it).append('\n') }
        return sb.toString()
    }
}
