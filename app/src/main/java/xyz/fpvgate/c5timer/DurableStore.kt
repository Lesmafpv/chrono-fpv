package xyz.fpvgate.c5timer

import java.io.File
import java.io.FileOutputStream

/**
 * Écriture atomique et durable d'un petit fichier texte : on écrit un fichier
 * temporaire, on force l'écriture sur le support (fsync), puis on le renomme.
 * Un arrêt brutal laisse soit l'ancienne version, soit la nouvelle, jamais un
 * fichier à moitié écrit.
 */
object DurableStore {
    fun write(target: File, text: String): Boolean = try {
        target.parentFile?.mkdirs()
        val tmp = File(target.path + ".tmp")
        FileOutputStream(tmp).use { out ->
            out.write(text.toByteArray(Charsets.UTF_8))
            out.flush()
            out.fd.sync()
        }
        if (!tmp.renameTo(target)) {   // certains systèmes refusent d'écraser : on remplace
            target.delete()
            tmp.renameTo(target)
        } else true
    } catch (_: Exception) { false }

    fun read(target: File): String? = try {
        if (target.isFile) target.readText(Charsets.UTF_8) else null
    } catch (_: Exception) { null }
}
