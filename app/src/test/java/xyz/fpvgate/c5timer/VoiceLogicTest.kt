package xyz.fpvgate.c5timer

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Écoute des commandes vocales : une seule à la fois (AN-21), micro en panne sans plantage (AN-22), langue (AN-32). */
class VoiceLogicTest {
    @After fun french() = Tr.force(false)

    @Test fun startStopStartKeepsOneListener() {
        val g = ListenGate()
        val a = g.begin(); assertNotNull(a)
        assertNull("déjà en route", g.begin())
        g.cancel()
        val b = g.begin(); assertNotNull(b)
        assertFalse("la première demande est dépassée", g.current(a!!)); assertFalse(g.settle(a))
        assertTrue(g.current(b!!)); assertTrue(g.settle(b))
        assertNotNull("une nouvelle demande est possible ensuite", g.begin())
    }

    private class Mic(val ok: Boolean, val reads: List<Int>, val onRead: (Int) -> Unit = {}) : MicSource {
        var i = 0; var stopped = 0
        override fun start() = ok
        override fun read(buf: ShortArray): Int { onRead(i); return reads.getOrElse(i++) { reads.last() } }
        override fun stop() { stopped++ }
    }
    private class Engine(val every: Int = 1) : PhraseEngine {
        var n = 0; var resets = 0
        override fun accept(buf: ShortArray, n: Int): String? { this.n++; return if (this.n % every == 0) "p" + this.n else null }
        override fun reset() { resets++ }
    }
    private fun run(mic: Mic, eng: Engine, setup: (ListenLoop) -> Unit = {}): Triple<Int, List<String>, List<String>> {
        var started = 0; val txt = ArrayList<String>(); val err = ArrayList<String>()
        val l = ListenLoop(mic, eng, { started++ }, { txt.add(it) }, { err.add(it) }, idle = {})
        setup(l); l.run()
        return Triple(started, txt, err)
    }

    @Test fun micRefusedIsReportedOnce() {
        val m = Mic(false, listOf(0)); val (s, t, e) = run(m, Engine())
        assertEquals(0, s); assertTrue(t.isEmpty()); assertEquals(listOf(ListenLoop.MIC_BUSY), e); assertEquals(0, m.i); assertEquals(1, m.stopped)
    }
    @Test fun readErrorStopsWithoutException() {
        val m = Mic(true, listOf(3200, 3200, -3)); val (s, t, e) = run(m, Engine())
        assertEquals(1, s); assertEquals(2, t.size); assertEquals(1, e.size); assertEquals(3, m.i); assertEquals(1, m.stopped)
    }
    @Test fun silentMicDoesNotSpin() {
        val m = Mic(true, listOf(0)); val (_, _, e) = run(m, Engine())
        assertEquals(listOf(ListenLoop.MIC_LOST), e); assertEquals(ListenLoop.EMPTY_MAX, m.i)
    }
    @Test fun engineExceptionIsCaught() {
        val eng = object : PhraseEngine { override fun accept(buf: ShortArray, n: Int): String? = throw RuntimeException("moteur"); override fun reset() {} }
        val err = ArrayList<String>(); val m = Mic(true, listOf(10))
        ListenLoop(m, eng, {}, {}, { err.add(it) }, {}).run()
        assertEquals(listOf("moteur"), err); assertEquals(1, m.stopped)
    }
    @Test fun pauseIgnoresOwnVoiceAndStopIsSilent() {
        lateinit var loop: ListenLoop; val eng = Engine()
        val m = Mic(true, listOf(3200)) { i -> when (i) { 2 -> loop.setPause(true); 5 -> loop.setPause(false); 8 -> loop.stop() } }
        val (_, t, e) = run(m, eng) { loop = it }
        assertEquals("lectures 0, 1, 5, 6, 7", 5, eng.n); assertEquals(5, t.size); assertEquals(1, eng.resets); assertTrue(e.isEmpty())
    }

    @Test fun languages() {
        assertEquals("oui", tr("oui", "yes")); assertEquals("tampon plein", boxWord("tampon plein"))
        assertEquals("fichier trop petit", OtaLogic.check(ByteArray(10)))
        Tr.force(true)
        assertEquals("yes", tr("oui", "yes")); assertEquals("buffer full", boxWord("tampon plein")); assertEquals("xyz", boxWord("xyz"))
        assertEquals("file too small", OtaLogic.check(ByteArray(10)))
        assertEquals("codes reconnus par la page, jamais traduits", "annulé", EspRomFlasher.CANCELLED)
    }
}
