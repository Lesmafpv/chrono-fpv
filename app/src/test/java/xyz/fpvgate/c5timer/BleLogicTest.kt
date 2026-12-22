package xyz.fpvgate.c5timer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BleLogicTest {
    @Test fun mtuRepartDe23() {
        assertEquals(23, BleLogic.MTU_DEFAULT)
        assertEquals(247, BleLogic.mtuAfter(0, 247))          // négociation réussie
        assertEquals(23, BleLogic.mtuAfter(133, 247))         // négociation refusée : 23
        assertEquals(23, BleLogic.mtuAfter(0, 10))            // valeur absurde : 23
    }

    @Test fun decoupageSelonLeMtu() {
        assertEquals(20, BleLogic.chunkSize(23))
        assertEquals(244, BleLogic.chunkSize(247))
        assertEquals(244, BleLogic.chunkSize(517))
        val b = ByteArray(50) { it.toByte() }
        val parts = BleLogic.split(b, 23)
        assertEquals(listOf(20, 20, 10), parts.map { it.size })
        assertArrayEquals(b, parts.fold(ByteArray(0)) { a, p -> a + p })   // rien de perdu ni de doublé
        assertEquals(1, BleLogic.split(b, 247).size)
        assertEquals(0, BleLogic.split(ByteArray(0), 247).size)
    }

    @Test fun attentesDeReconnexionCroissantesEtBornees() {
        val w = (1..20).map { BleLogic.backoffMs(it) }
        assertEquals(1500L, w[0])
        for (i in 1 until w.size) assertTrue("croissant", w[i] >= w[i - 1])
        assertEquals(30000L, w.last())
        // Sur 30 min, au plus ~60 essais : peu de batterie, mais le boîtier est retrouvé en 30 s au pire.
        var t = 0L; var n = 0
        while (t < BleLogic.RECONNECT_GIVE_UP_MS) { n++; t += BleLogic.backoffMs(n) }
        assertTrue("essais : $n", n in 55..70)
    }

    @Test fun erreursDeRechercheExpliquees() {
        for (c in 1..6) assertTrue(BleLogic.scanError(c).length > 20)
        assertTrue(BleLogic.scanError(6).contains("30 secondes"))
        assertEquals("erreur 42", BleLogic.scanError(42))
    }

    @Test fun essaisDEcritureLimites() {
        assertEquals(3, BleLogic.WRITE_TRIES)
        assertTrue(BleLogic.WRITE_TIMEOUT_MS in 1000L..5000L)
    }
}
