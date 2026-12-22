package xyz.fpvgate.c5timer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.net.Socket

/**
 * Flash contre le simulateur indépendant du chargeur ROM (tools/romsim.py), en TCP.
 * Tout vient du dépôt (firmwares des assets) : reproductible depuis le ZIP source.
 * Ces tests demandent python3 ; sans lui ils sont IGNORÉS avec un message (pas en échec).
 * Le vrai câble USB et la vraie puce ne sont pas couverts ici (voir le rapport).
 */
class EspRomFlasherTest {
    private val sim = File("../tools/romsim.py")   // dossier de travail des tests = app/
    private val assets = File("src/main/assets/firmwares")
    private val bp2 = File(assets, "fpvgate-c5mk-1.3.1-bp4-c5zero")
    private val xiao = File(assets, "xiao-s3-pont-ble-complet.bin")
    private val bp2Parts = listOf("bootloader.bin" to 0x2000, "partitions.bin" to 0x8000, "ota_data_initial.bin" to 0xF000, "firmware.bin" to 0x20000)

    private fun needSim() {
        assumeTrue("tools/romsim.py introuvable", sim.exists())
        val ok = try { ProcessBuilder("python3", "--version").start().waitFor() == 0 } catch (_: Exception) { false }
        assumeTrue("python3 absent : tests du simulateur ROM ignorés", ok)
    }
    private fun need(f: File) = assertTrue("fichier du dépôt manquant : $f", f.exists())

    /** Les 4 fichiers bp2 réunis en une image complète (comme un fichier « -complet.bin »). */
    private fun bp2Complete(): ByteArray {
        need(bp2)
        val parts = bp2Parts.map { (n, o) -> o to File(bp2, n).readBytes() }
        val end = parts.maxOf { it.first + it.second.size }
        val img = ByteArray(end) { 0xFF.toByte() }
        for ((o, d) in parts) d.copyInto(img, o)
        return img
    }

    private class Sim(sim: File, port: Int, chip: Int, mb: Int, vararg extra: String) {
        val out: File = File.createTempFile("flash", ".bin")
        val p: Process = ProcessBuilder(listOf("python3", sim.path, "$port", "$chip", "$mb", out.path) + extra).redirectErrorStream(true).start()
        val rd = p.inputStream.bufferedReader()
        init { assertEquals("ready", rd.readLine()) }
        val s = Socket("127.0.0.1", port)
        val lines = mutableListOf<String>()
        val port0 = object : EspRomFlasher.Port {
            // Comme le vrai port USB (FirmwareFlasher.kt) : une erreur d'entrée/sortie devient FlashError.
            override fun write(data: ByteArray) {
                try { s.getOutputStream().write(data) } catch (e: java.io.IOException) { throw EspRomFlasher.FlashError("écriture : ${e.message}") }
            }
            override fun read(buf: ByteArray, timeoutMs: Int): Int {
                s.soTimeout = maxOf(1, minOf(timeoutMs, 200))   // liaison coupée : on n'attend pas 3 s par essai
                return try { maxOf(0, s.getInputStream().read(buf)) } catch (_: java.net.SocketTimeoutException) { 0 }
                    catch (e: java.io.IOException) { throw EspRomFlasher.FlashError("lecture : ${e.message}") }
            }
            override fun setDtr(on: Boolean) { lines += "D$on" }
            override fun setRts(on: Boolean) { lines += "R$on" }
            override fun sleep(ms: Long) {}
        }
        fun finish(): ByteArray { s.close(); p.waitFor(); println(rd.readText()); return out.readBytes() }
    }

    private fun runComplete(image: ByteArray, chip: Int, mb: Int, port: Int, garbage: Boolean) {
        needSim()
        val sm = if (garbage) Sim(sim, port, chip, mb, "--garbage") else Sim(sim, port, chip, mb)
        val info = EspRomFlasher.inspectImage(image, 0)
        val f = EspRomFlasher(sm.port0) { println(it) }
        f.resetUsbJtagToBootloader()
        assertTrue(f.sync())
        assertEquals(chip, f.readChipId())
        var last = 0f
        val md5 = f.writeFlash(image, 0, info.flashSizeBytes ?: (4 shl 20)) { last = it }
        assertEquals(1f, last)
        assertEquals(EspRomFlasher.md5Hex(image), md5)
        f.hardReset(true)
        val flash = sm.finish()
        assertTrue("contenu identique", flash.copyOf(image.size).contentEquals(image))
        println("lignes DTR/RTS: ${sm.lines}")
    }

    @Test fun c5Complete() = runComplete(bp2Complete(), 23, 4, 5701, garbage = true)
    @Test fun s3Complete() { need(xiao); runComplete(xiao.readBytes(), 9, 8, 5702, garbage = false) }

    /** Paquet en 4 fichiers : chaque région à son adresse, la NVS (0x9000-0xEFFF) intacte. */
    @Test fun c5Parts() {
        needSim(); need(bp2)
        val parts = bp2Parts.map { (n, o) -> Triple(n, o, File(bp2, n).readBytes()) }
        val sm = Sim(sim, 5703, 23, 4, "--prefill")
        val f = EspRomFlasher(sm.port0)
        assertTrue(f.sync()); assertEquals(23, f.readChipId())
        val boot = EspRomFlasher.inspectImage(parts[0].third, 0x2000)
        assertEquals(23, boot.chipId); assertEquals(4 shl 20, boot.flashSizeBytes)
        parts.forEachIndexed { i, (_, o, d) -> assertEquals(EspRomFlasher.md5Hex(d), f.writeFlash(d, o, 4 shl 20, attach = i == 0) {}) }
        val flash = sm.finish()
        for ((n, o, d) in parts) assertTrue(n, flash.copyOfRange(o, o + d.size).contentEquals(d))
        assertTrue("NVS intacte", flash.copyOfRange(0x9000, 0xF000).all { it == 0xAA.toByte() })
        assertTrue("avant le bootloader intact", flash.copyOfRange(0, 0x2000).all { it == 0xAA.toByte() })
    }

    /** Câble débranché en plein flash : erreur claire (FlashError), jamais un succès annoncé. */
    @Test fun connectionLostDuringFlash() {
        needSim(); need(bp2)
        val fw = File(bp2, "firmware.bin").readBytes()
        val sm = Sim(sim, 5704, 23, 4, "--drop-after", "2")
        val f = EspRomFlasher(sm.port0)
        assertTrue(f.sync())
        var last = 0f
        val t0 = System.currentTimeMillis()
        try {
            f.writeFlash(fw, 0x20000, 4 shl 20) { last = it }
            fail("le flash ne doit pas réussir quand la liaison est coupée")
        } catch (e: EspRomFlasher.FlashError) {
            println("erreur attendue : ${e.message}")
        }
        assertTrue("progression jamais à 100 %", last < 1f)
        assertTrue("échec en moins de 60 s", System.currentTimeMillis() - t0 < 60_000)
        sm.finish()
    }

    /**
     * Redémarrage complet de l'ESP32-C5 par le chien de garde (1.1.1) : les 4 écritures de registre
     * exactes d'esptool 5.7 (watchdog_reset, LP_WDT de l'ESP32-C6 repris par le C5), dans l'ordre.
     */
    @Test fun c5WatchdogReset() {
        needSim()
        val sm = Sim(sim, 5705, 23, 4)
        val f = EspRomFlasher(sm.port0)
        assertTrue(f.sync()); assertEquals(23, f.readChipId())
        f.watchdogResetC5()
        sm.finish()
        val regs = File(sm.out.path + ".regs").readText().trim().lines()
        assertEquals(listOf(
            "600b1c18 50d83aa1 ffffffff 0",   // déverrouillage (clé LP_WDT)
            "600b1c04 000007d0 ffffffff 0",   // délai 2000
            "600b1c00 d0000102 ffffffff 0",   // (1<<31)|(5<<28)|(1<<8)|2 : étape 0 -> reset système
            "600b1c18 00000000 ffffffff 0",   // reverrouillage
        ), regs)
    }

    /** « Annuler » avant l'écriture (AN-20) : aucune commande d'effacement, la mémoire reste intacte. */
    @Test fun cancelBeforeWrite() {
        needSim(); need(bp2)
        val fw = File(bp2, "firmware.bin").readBytes()
        val sm = Sim(sim, 5706, 23, 4, "--prefill")
        val f = EspRomFlasher(sm.port0)
        assertTrue(f.sync()); assertEquals(23, f.readChipId())
        f.cancelled = true
        try { f.writeFlash(fw, 0x20000, 4 shl 20) {}; fail("doit s'arrêter") } catch (e: EspRomFlasher.FlashError) { assertEquals(EspRomFlasher.CANCELLED_BEFORE, e.message) }
        assertTrue("aucun effacement demandé", !f.begun)
        try { f.sync(); fail("la synchronisation doit aussi s'arrêter") } catch (e: EspRomFlasher.FlashError) { assertEquals(EspRomFlasher.CANCELLED_BEFORE, e.message) }
        assertTrue("mémoire intacte", sm.finish().all { it == 0xAA.toByte() })
    }

    /** « Annuler » pendant l'écriture : message différent, la carte est à réécrire. */
    @Test fun cancelDuringWrite() {
        needSim(); need(bp2)
        val sm = Sim(sim, 5707, 23, 4)
        val f = EspRomFlasher(sm.port0)
        assertTrue(f.sync())
        try { f.writeFlash(File(bp2, "firmware.bin").readBytes(), 0x20000, 4 shl 20) { if (it > 0.1f) f.cancelled = true }; fail("doit s'arrêter") }
        catch (e: EspRomFlasher.FlashError) { assertEquals(EspRomFlasher.CANCELLED, e.message) }
        assertTrue(f.begun); sm.finish()
    }

    /** Pas de réponse du tout (mauvais port, puce pas en mode téléchargement). */
    @Test fun noAnswer() {
        val silent = object : EspRomFlasher.Port {
            override fun write(data: ByteArray) {}
            override fun read(buf: ByteArray, timeoutMs: Int) = 0
            override fun setDtr(on: Boolean) {}
            override fun setRts(on: Boolean) {}
            override fun sleep(ms: Long) {}
        }
        val ok = try { EspRomFlasher(silent).sync() } catch (_: EspRomFlasher.FlashError) { false }
        assertTrue("sync sans réponse ne doit pas réussir", !ok)
    }

    @Test fun inspect() {
        need(xiao)
        val c5 = bp2Complete()
        val a = EspRomFlasher.inspectImage(c5, 0)
        assertEquals(23, a.chipId); assertEquals(0x2000, a.headerOffset); assertEquals(4 shl 20, a.flashSizeBytes); assertTrue(a.complete)
        val b = EspRomFlasher.inspectImage(xiao.readBytes(), 0)
        assertEquals(9, b.chipId); assertEquals(0, b.headerOffset); assertEquals(8 shl 20, b.flashSizeBytes); assertTrue(b.complete)
        // L'appli seule (à 0x20000 dans l'image complète) : pas complète.
        val app = c5.copyOfRange(0x20000, c5.size)
        val c = EspRomFlasher.inspectImage(app, 0)
        assertEquals(23, c.chipId); assertTrue(!c.complete)
        assertEquals(null, EspRomFlasher.inspectImage(ByteArray(5000), 0).chipId)
    }
}
