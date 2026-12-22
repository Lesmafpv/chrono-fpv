package xyz.fpvgate.c5timer

import java.util.Collections

/**
 * Annonces vocales envoyées au moteur et pas encore commencées (AN-35). Avant, un simple compteur ne baissait qu'au
 * début d'une annonce : une annonce refusée ou en erreur y restait pour toujours, la musique restait baissée et les
 * commandes vocales sourdes. Chaque annonce est maintenant suivie par son identifiant.
 */
class SpeechQueue {
    private val ids: MutableSet<String> = Collections.synchronizedSet(HashSet())
    val pending: Boolean get() = ids.isNotEmpty()
    fun add(id: String) { ids.add(id) }
    /** Commencée, finie, arrêtée ou en erreur : elle n'attend plus. */
    fun done(id: String?) { if (id != null) ids.remove(id) }
    fun clear() = ids.clear()
}
