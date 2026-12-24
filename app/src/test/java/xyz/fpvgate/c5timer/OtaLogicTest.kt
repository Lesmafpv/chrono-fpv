package xyz.fpvgate.c5timer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OtaLogicTest {
    private fun img(n: Int) = ByteArray(n) { (it * 7 + 3).toByte() }.also { it[0] = 0xE9.toByte() }

    @Test fun sha256ConnuEtLigneDeDebut() {
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", OtaLogic.sha256Hex("abc".toByteArray()))
        val s = OtaLogic.Session(img(200_000), 244)
        assertEquals("!ota begin 200000 ${s.sha}\n", String(s.beginLine()))
    }

    @Test fun lectureDesLignesAuMilieuDesTrames() {
        val p = OtaLogic.Parser()
        val junk = byteArrayOf(0x54, 0x01, 0x7f, 0x00, 0x0a, 0x4f, 0x54)                 // « T… » puis « OT » coupé en deux
        assertEquals(emptyList<OtaLogic.Ev>(), p.feed(junk))
        assertEquals(listOf<OtaLogic.Ev>(OtaLogic.Ev.Ready), p.feed("A ready\n".toByteArray()))
        assertEquals(listOf(OtaLogic.Ev.Ack(4096), OtaLogic.Ev.Ack(8192)), p.feed("OTA ack 4096\nOTA ack 8192\n".toByteArray()))
        assertEquals(listOf<OtaLogic.Ev>(OtaLogic.Ev.Done), p.feed("OTA done\n".toByteArray()))
        assertEquals(listOf<OtaLogic.Ev>(OtaLogic.Ev.Err("empreinte différente")), p.feed("OTA err empreinte différente\n".toByteArray()))
        assertEquals(emptyList<OtaLogic.Ev>(), p.feed("OTA ack 12".toByteArray()))      // ligne incomplète : on attend la suite
        assertEquals(listOf<OtaLogic.Ev>(OtaLogic.Ev.Ack(123)), p.feed("3\n".toByteArray()))
    }

    @Test fun rienNePartAvantReadyEtLaFenetreEstRespectee() {
        val d = img(300_000)
        val s = OtaLogic.Session(d, 244)
        assertTrue(s.next().isEmpty())                                    // pas de « OTA ready » : aucun octet de firmware
        s.onReady()
        val a = s.next()
        assertEquals(OtaLogic.WINDOW, a.sumOf { it.data.size })           // exactement un bloc du pont
        assertTrue(s.next().isEmpty())                                    // fenêtre pleine : on attend un accusé
        s.onAck(4096)
        assertEquals(4096, s.next().sumOf { it.data.size })
    }

    @Test fun toutLeFichierPartExactementUneFois() {
        val d = img(250_001)
        val s = OtaLogic.Session(d, 244)
        s.onReady()
        val got = java.io.ByteArrayOutputStream()
        var guard = 0
        while (got.size() < d.size && guard++ < 10000) {
            val c = s.next(); c.forEach { got.write(it.data) }
            s.onAck((got.size() / 4096 * 4096).toLong())                  // le pont accuse par blocs de 4 Ko
            if (c.isEmpty() && got.size() < d.size) s.onAck(got.size().toLong())
        }
        assertArrayEquals(d, got.toByteArray())
        s.onDone()
        assertEquals(1.0, s.progress(), 0.0)
    }

    @Test fun envoiRapideConfirmeLaFinDeChaqueBloc() {
        for (chunk in listOf(20, 97, 244)) for (n in listOf(200_001, 200_704, 204_800)) {
            val d = img(n); val s = OtaLogic.Session(d, chunk, fast = true); s.onReady()
            val got = java.io.ByteArrayOutputStream()
            while (got.size() < n) {
                val c = s.next(); assertTrue(c.isNotEmpty())
                c.forEachIndexed { i, x -> assertTrue(x.data.size <= chunk); assertEquals(i < c.size - 1, x.fast); got.write(x.data) }   // seul le dernier est confirmé
                assertTrue(s.next().isEmpty())                            // rien de plus tant que le pont n'a pas écrit ce bloc
                assertTrue(got.size() % 4096 == 0 || got.size() == n)
                s.onAck(got.size().toLong())
            }
            assertArrayEquals(d, got.toByteArray())
        }
        val lent = OtaLogic.Session(img(200_000), 244); lent.onReady()
        assertTrue(lent.next().none { it.fast })                          // mode confirmé : comme avant
    }

    @Test fun miseAJourDeLaC5() {
        val d = img(857_248)
        val v = "1.3.1-bp4+c5zero".toByteArray(); System.arraycopy(v, 0, d, 48, v.size); for (i in v.size until 32) d[48 + i] = 0
        assertEquals("1.3.1-bp4" to "c5zero", OtaLogic.imageVersion(d))
        assertEquals(null, OtaLogic.imageVersion(img(1000).also { it[48] = 1 }))
        val s = OtaLogic.Session(d, 244, "c5", "c5zero")
        assertEquals("!ota c5 857248 ${s.sha} c5zero\n", String(s.beginLine()))
    }

    @Test fun controlesDuFichier() {
        assertNull(OtaLogic.check(img(1_150_000)))
        assertEquals("fichier trop petit", OtaLogic.check(img(5000)))
        assertEquals("fichier trop gros pour la zone d'application", OtaLogic.check(img(OtaLogic.MAX_SIZE + 1)))
        assertEquals("fichier trop gros pour la zone d'application", OtaLogic.check(img(OtaLogic.MAX_SIZE_C5 + 1), OtaLogic.MAX_SIZE_C5))
        assertNull(OtaLogic.check(img(857_248), OtaLogic.MAX_SIZE_C5))
        assertEquals("ce n'est pas un firmware ESP32", OtaLogic.check(ByteArray(200_000)))
    }
}
