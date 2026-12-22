package xyz.fpvgate.c5timer

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Annonces en attente (AN-35) : une annonce refusée ou en erreur ne doit pas rester comptée. */
class SpeechQueueTest {
    @Test fun normalAnnouncement() {
        val q = SpeechQueue(); assertFalse(q.pending)
        q.add("u1"); q.add("u2"); assertTrue(q.pending)
        q.done("u1"); q.done("u1"); assertTrue("la fin de u1 ne libère pas u2", q.pending)
        q.done("u2"); assertFalse(q.pending)
    }
    @Test fun errorBeforeStartFreesTheMusic() {
        val q = SpeechQueue(); q.add("u1"); q.add("u2"); q.done("u1")
        q.done("u2"); assertFalse(q.pending)      // onError sans onStart
        q.add("u3"); q.clear(); assertFalse(q.pending)
        q.done(null); q.done("tuto:x"); assertFalse(q.pending)
    }
}
