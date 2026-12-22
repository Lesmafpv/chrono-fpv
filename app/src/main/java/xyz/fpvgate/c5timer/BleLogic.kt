package xyz.fpvgate.c5timer

/**
 * Règles du lien Bluetooth sans dépendance Android (testées sur JVM, BleLogicTest) :
 * découpage des envois selon le MTU, attente entre deux essais de reconnexion, textes des erreurs
 * de recherche. 1.0 RC.
 */
object BleLogic {
    /** MTU par défaut de BLE : celui de chaque nouvelle connexion tant qu'aucune négociation n'a réussi. */
    const val MTU_DEFAULT = 23
    const val MTU_WANTED = 247
    /** Essais d'une même écriture refusée par le boîtier (statut GATT en erreur ou pas de réponse). */
    const val WRITE_TRIES = 3
    /** Une écriture sans réponse du boîtier pendant ce délai compte comme un échec. */
    const val WRITE_TIMEOUT_MS = 3000L
    /** Pile Bluetooth occupée (writeCharacteristic refusé tout de suite) : nouvel essai tous les 20 ms, au plus. */
    const val BUSY_TRIES = 50
    /** Reconnexion automatique : abandon après cette durée (l'utilisateur peut relancer à la main). */
    const val RECONNECT_GIVE_UP_MS = 30 * 60 * 1000L

    /** Taille utile d'un envoi : MTU − 3 octets d'en-tête ATT, entre 20 et 244. */
    fun chunkSize(mtu: Int): Int = (mtu - 3).coerceIn(20, 244)

    fun split(bytes: ByteArray, mtu: Int): List<ByteArray> {
        val n = chunkSize(mtu)
        val out = ArrayList<ByteArray>()
        var i = 0
        while (i < bytes.size) { val k = minOf(n, bytes.size - i); out.add(bytes.copyOfRange(i, i + k)); i += k }
        return out
    }

    /** MTU retenu après une demande de négociation : la valeur obtenue seulement si elle a réussi. */
    fun mtuAfter(status: Int, offered: Int, success: Int = 0): Int =
        if (status == success && offered >= MTU_DEFAULT) offered else MTU_DEFAULT

    /** Attente avant l'essai n° [attempt] (1, 2, …) : vite au début, puis toutes les 30 s. */
    fun backoffMs(attempt: Int): Long = when {
        attempt <= 2 -> 1500L
        attempt == 3 -> 3000L
        attempt == 4 -> 5000L
        attempt == 5 -> 10000L
        attempt == 6 -> 15000L
        else -> 30000L
    }

    /** Explication d'un échec de recherche (ScanCallback.SCAN_FAILED_*). */
    fun scanError(code: Int): String = when (code) {
        1 -> tr("une recherche est déjà en cours, réessaie dans quelques secondes", "a search is already running, try again in a few seconds")
        2 -> tr("le Bluetooth du téléphone ne répond pas : désactive-le puis réactive-le", "the phone's Bluetooth doesn't respond: turn it off and on")
        3 -> tr("erreur interne du Bluetooth du téléphone : désactive-le puis réactive-le", "internal error in the phone's Bluetooth: turn it off and on")
        4 -> tr("ce téléphone ne permet pas cette recherche Bluetooth", "this phone doesn't allow this Bluetooth search")
        5 -> tr("le Bluetooth du téléphone est saturé : ferme les autres applis Bluetooth et réessaie", "the phone's Bluetooth is overloaded: close other Bluetooth apps and try again")
        6 -> tr("trop de recherches rapprochées : attends 30 secondes et réessaie", "too many searches in a row: wait 30 seconds and try again")
        else -> "erreur $code"
    }
}
