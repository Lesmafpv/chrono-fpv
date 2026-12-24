package xyz.fpvgate.c5timer

import java.security.MessageDigest

/**
 * Mise à jour du firmware de la XIAO par Bluetooth (pont v9) : logique pure, sans Android, testée sur PC.
 *
 * Protocole (lignes ASCII brutes, hors trames) :
 *  téléphone → pont : « !ota begin <taille> <sha256> » puis, après « OTA ready », le firmware tel quel ;
 *  pont → téléphone : « OTA ready », « OTA ack <octets écrits> », « OTA done », « OTA err <raison> ».
 * Le pont n'active la nouvelle zone que si l'empreinte SHA-256 reçue est identique à celle annoncée.
 */
object OtaLogic {
    /**
     * Octets envoyés mais pas encore accusés : un seul bloc de 4 Ko, la taille que le pont écrit en flash. Le pont n'a alors
     * rien à recevoir pendant qu'il écrit : jusqu'à la v11, une écriture de plus de 0,5 s faisait échouer la mise à jour.
     */
    const val WINDOW = 4096
    /**
     * Premier pont qui lit chaque morceau dès son arrivée. Avant (v9 à v12), la bibliothèque BLE de la XIAO le lisait un intervalle
     * radio + 5 ms plus tard : si le suivant était déjà là, l'un était perdu et l'autre lu deux fois (« empreinte différente »).
     */
    const val FAST_BRIDGE = 13
    /** Pause après chaque morceau confirmé avec ces anciens ponts, pour leur laisser le temps de le lire. */
    const val PACE_MS = 30L
    const val READY_TIMEOUT_MS = 4000L
    const val STALL_TIMEOUT_MS = 20000L
    const val FINISH_TIMEOUT_MS = 100000L
    const val MIN_SIZE = 100_000
    const val MAX_SIZE = 0x330000          // zone d'application du pont (XIAO)
    const val MAX_SIZE_C5 = 0x1E0000       // zone d'application de la C5
    const val READY_TIMEOUT_C5_MS = 30000L // le pont interroge la C5 puis elle efface sa zone (quelques secondes)

    fun sha256Hex(data: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }

    sealed class Ev {
        object Ready : Ev()
        data class Ack(val written: Long) : Ev()
        object Done : Ev()
        data class Err(val why: String) : Ev()
    }

    /** Lecture des lignes « OTA … » au milieu d'un flux qui peut encore contenir des trames binaires. */
    class Parser {
        private val buf = StringBuilder()
        fun feed(b: ByteArray): List<Ev> {
            for (x in b) buf.append((x.toInt() and 0xFF).toChar())
            if (buf.length > 4096) buf.delete(0, buf.length - 1024)
            val out = ArrayList<Ev>()
            while (true) {
                val i = buf.indexOf("OTA ")
                if (i < 0) { if (buf.length > 3) buf.delete(0, buf.length - 3); break }
                val e = buf.indexOf("\n", i)
                if (e < 0) { if (i > 0) buf.delete(0, i); break }
                val line = String(buf.substring(i + 4, e).toByteArray(Charsets.ISO_8859_1), Charsets.UTF_8).trim()   // le pont écrit en UTF-8
                buf.delete(0, e + 1)
                when {
                    line == "ready" -> out.add(Ev.Ready)
                    line == "done" -> out.add(Ev.Done)
                    line.startsWith("ack ") -> line.substring(4).trim().toLongOrNull()?.let { out.add(Ev.Ack(it)) }
                    line.startsWith("err") -> out.add(Ev.Err(line.removePrefix("err").trim().ifEmpty { "erreur" }))
                }
            }
            return out
        }
    }

    /** Un morceau à écrire. [fast] : sans attendre de confirmation, plusieurs partent alors dans le même échange radio. */
    class Chunk(val data: ByteArray, val fast: Boolean)

    /**
     * Un envoi : découpe en morceaux de la taille de l'écriture GATT, limité par les accusés du pont. En mode rapide, seul le
     * dernier morceau de chaque bloc demande une confirmation : elle garantit que tout le bloc est arrivé.
     */
    class Session(val data: ByteArray, private val chunk: Int, val target: String = "xiao", val board: String = "", val fast: Boolean = false) {
        val sha = sha256Hex(data)
        val size get() = data.size
        var sent = 0; private set
        var acked = 0L; private set
        var ready = false; private set
        var finished = false; private set
        fun beginLine(): ByteArray = (if (target == "c5") "!ota c5 ${data.size} $sha $board\n" else "!ota begin ${data.size} $sha\n").toByteArray(Charsets.US_ASCII)
        fun onReady() { ready = true }
        fun onAck(w: Long) { if (w > acked) acked = minOf(w, data.size.toLong()) }
        fun onDone() { finished = true; acked = data.size.toLong() }
        /** Prochains morceaux à envoyer tout de suite (vide : attendre un accusé, ou tout est parti). */
        fun next(): List<Chunk> {
            val out = ArrayList<Chunk>()
            if (!ready) return out
            while (sent < data.size && sent - acked < WINDOW) {
                val k = minOf(chunk, WINDOW - sent % WINDOW, data.size - sent)
                val part = data.copyOfRange(sent, sent + k); sent += k
                out.add(Chunk(part, fast && sent % WINDOW != 0 && sent < data.size))
            }
            return out
        }
        fun progress(): Double = if (data.isEmpty()) 0.0 else (acked.toDouble() / data.size).coerceIn(0.0, 1.0)
    }

    /** Fichier acceptable avant tout envoi : taille raisonnable et en-tête d'image ESP32 (octet 0xE9). */
    /** « 1.3.1-bp4+c5zero » (descripteur d'application ESP-IDF, octet 48) : version et carte de l'image. */
    fun imageVersion(data: ByteArray): Pair<String, String>? {
        if (data.size < 80) return null
        val raw = String(data, 48, 32, Charsets.ISO_8859_1).substringBefore('\u0000')
        val i = raw.lastIndexOf('+')
        return if (i > 0 && i < raw.length - 1 && raw.all { it.code in 33..126 }) raw.substring(0, i) to raw.substring(i + 1) else null
    }

    fun check(data: ByteArray, max: Int = MAX_SIZE): String? = when {
        data.size < MIN_SIZE -> tr("fichier trop petit", "file too small")
        data.size > max -> tr("fichier trop gros pour la zone d'application", "file too big for the app partition")
        (data[0].toInt() and 0xFF) != 0xE9 -> tr("ce n'est pas un firmware ESP32", "this isn't an ESP32 firmware")
        else -> null
    }
}
