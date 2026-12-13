package xyz.fpvgate.c5timer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/** Sauvegarde de la session en cours (fichier natif) : écriture atomique, relecture. */
class DurableStoreTest {
    private val dir: File = Files.createTempDirectory("live").toFile()

    @Test fun writeReadOverwrite() {
        val f = File(dir, "sub/live-session.json")
        assertNull(DurableStore.read(f))
        assertTrue(DurableStore.write(f, "{\"laps\":[4.1]}"))
        assertEquals("{\"laps\":[4.1]}", DurableStore.read(f))
        assertTrue(DurableStore.write(f, "{\"laps\":[4.1,3.9]}"))
        assertEquals("{\"laps\":[4.1,3.9]}", DurableStore.read(f))
        assertFalse("pas de fichier temporaire laissé", File(f.path + ".tmp").exists())
    }

    @Test fun unicodeAndBig() {
        val f = File(dir, "big.json")
        val text = "Léo · Météor " + "x".repeat(200_000)
        assertTrue(DurableStore.write(f, text))
        assertEquals(text, DurableStore.read(f))
    }

    /** Un fichier temporaire à moitié écrit (arrêt brutal) n'abîme pas la version en place. */
    @Test fun leftoverTmpIgnored() {
        val f = File(dir, "live.json")
        DurableStore.write(f, "bon")
        File(f.path + ".tmp").writeText("{à moiti")
        assertEquals("bon", DurableStore.read(f))
        assertTrue(DurableStore.write(f, "nouveau"))
        assertEquals("nouveau", DurableStore.read(f))
    }

    @Test fun unwritableTargetFails() {
        val blocker = File(dir, "blocker"); blocker.writeText("x")
        assertFalse(DurableStore.write(File(blocker, "live.json"), "y"))   // parent = fichier
    }
}
