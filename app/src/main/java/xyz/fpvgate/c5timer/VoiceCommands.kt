package xyz.fpvgate.c5timer

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.RecognitionListener
import org.vosk.android.SpeechService
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.ZipInputStream

/**
 * Commandes vocales hors ligne (1.1.1) : « Chrono pause », « Chrono go » / « Chrono reprise »,
 * « Chrono stop ». Reconnaissance Vosk (Apache 2.0) limitée à ces phrases, sur le téléphone, sans
 * serveur. Le modèle français (vosk-model-small-fr-0.22, ~41 Mo, Apache 2.0) est téléchargé une fois
 * depuis le site officiel de Vosk, vérifié (taille + SHA-256), puis gardé dans les fichiers de l'appli.
 *
 * Ce module ne fait qu'écouter et transmettre le texte reconnu à la page
 * (window.C5Voice._ev({t:"heard", text})). C'est la page (c5-voice.js) qui décide si c'est une
 * commande valable à ce moment-là (pause en entraînement seulement, « stop » à dire deux fois…).
 * L'écoute est mise en sourdine pendant que l'appli parle (sinon le micro capterait sa propre voix).
 */
class VoiceCommands(private val act: Activity, private val js: (String) -> Unit) {
    companion object {
        const val MODEL_NAME = "vosk-model-small-fr-0.22"
        const val MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-fr-0.22.zip"
        const val MODEL_SHA256 = "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad"
        const val MODEL_BYTES = 42233323L
        /** Phrases écoutées. « [unk] » absorbe tout le reste (paroles, bruit). */
        const val GRAMMAR = "[\"chrono pause\", \"chrono go\", \"chrono reprise\", \"chrono stop\", \"[unk]\"]"
        const val REQ_MIC = 4204
    }

    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val root get() = File(act.filesDir, "vosk")
    private val modelDir get() = File(root, MODEL_NAME)
    @Volatile private var downloading = false
    @Volatile private var cancelDl = false
    private var model: Model? = null
    private var service: SpeechService? = null
    private var recognizer: Recognizer? = null
    @Volatile var listening = false; private set
    @Volatile private var muted = false
    @Volatile private var wanted = false

    private fun ev(o: JSONObject) = js("window.C5Voice&&C5Voice._ev(" + JSONObject.quote(o.toString()) + ")")
    private fun log(m: String) = Diag.log("Commandes vocales : $m")

    fun installed(): Boolean = File(modelDir, "am/final.mdl").exists() && File(modelDir, "graph/HCLr.fst").exists()
    fun micGranted(): Boolean = act.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun status(): String = JSONObject()
        .put("installed", installed()).put("downloading", downloading).put("listening", listening)
        .put("mic", micGranted()).put("bytes", MODEL_BYTES).toString()

    fun requestMic() {
        if (micGranted()) { ev(JSONObject().put("t", "mic").put("ok", true)); return }
        main.post { act.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_MIC) }
    }
    fun onMicResult() = ev(JSONObject().put("t", "mic").put("ok", micGranted()))

    // ---- modèle : téléchargement vérifié, puis décompression -----------------------------------------
    fun download() {
        if (downloading || installed()) { ev(JSONObject().put("t", "model").put("ok", installed())); return }
        downloading = true; cancelDl = false
        worker.execute {
            val tmp = File(act.cacheDir, "$MODEL_NAME.zip.part")
            try {
                log("téléchargement du modèle")
                val c = URL(MODEL_URL).openConnection() as HttpURLConnection
                c.connectTimeout = 15000; c.readTimeout = 30000
                c.instanceFollowRedirects = true
                if (c.responseCode !in 200..299) throw Exception("serveur : HTTP ${c.responseCode}")
                val md = MessageDigest.getInstance("SHA-256")
                var got = 0L; var lastPct = -1
                c.inputStream.use { inp -> FileOutputStream(tmp).use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        if (cancelDl) throw Exception("annulé")
                        val n = inp.read(buf); if (n < 0) break
                        out.write(buf, 0, n); md.update(buf, 0, n); got += n
                        val pct = (got * 100 / MODEL_BYTES).toInt()
                        if (pct != lastPct) { lastPct = pct; ev(JSONObject().put("t", "progress").put("p", pct.coerceIn(0, 100))) }
                    }
                } }
                val sha = md.digest().joinToString("") { "%02x".format(it) }
                if (got != MODEL_BYTES || sha != MODEL_SHA256) throw Exception("fichier différent de celui attendu (vérification échouée)")
                ev(JSONObject().put("t", "unzip"))
                unzip(tmp)
                if (!installed()) throw Exception("modèle incomplet après décompression")
                log("modèle installé")
                ev(JSONObject().put("t", "model").put("ok", true))
            } catch (e: Exception) {
                log("échec du téléchargement : ${e.message}")
                ev(JSONObject().put("t", "model").put("ok", false).put("m", e.message ?: "erreur"))
            } finally {
                tmp.delete(); downloading = false
            }
        }
    }
    fun cancelDownload() { cancelDl = true }

    private fun unzip(zip: File) {
        val stage = File(root, ".stage"); stage.deleteRecursively(); stage.mkdirs()
        val base = stage.canonicalPath + File.separator
        ZipInputStream(zip.inputStream().buffered()).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val out = File(stage, e.name)
                if (!out.canonicalPath.startsWith(base)) throw Exception("archive invalide")   // pas de chemin hors du dossier
                if (e.isDirectory) out.mkdirs() else { out.parentFile?.mkdirs(); FileOutputStream(out).use { z.copyTo(it) } }
            }
        }
        val got = File(stage, MODEL_NAME)
        if (!got.isDirectory) throw Exception("archive inattendue")
        modelDir.deleteRecursively()
        if (!got.renameTo(modelDir)) throw Exception("installation impossible")
        stage.deleteRecursively()
    }

    fun deleteModel() {
        stop()
        worker.execute {
            try { model?.close() } catch (_: Exception) {}
            model = null
            modelDir.deleteRecursively()
            ev(JSONObject().put("t", "model").put("ok", false).put("deleted", true))
        }
    }

    // ---- écoute ---------------------------------------------------------------------------------
    private val listener = object : RecognitionListener {
        override fun onPartialResult(h: String?) {}
        override fun onResult(h: String?) = heard(h)
        override fun onFinalResult(h: String?) = heard(h)
        override fun onError(e: Exception?) { log("erreur : ${e?.message}"); ev(JSONObject().put("t", "error").put("m", e?.message ?: "")) }
        override fun onTimeout() {}
    }
    private fun heard(h: String?) {
        if (h == null || muted) return
        val text = try { JSONObject(h).optString("text", "") } catch (_: Exception) { "" }
        if (text.isBlank() || text == "[unk]") return
        ev(JSONObject().put("t", "heard").put("text", text))
    }

    /** Démarre l'écoute (modèle chargé en arrière-plan, ~1 s). Réponse : {t:"listening", ok}. */
    fun start() {
        wanted = true
        if (listening) { ev(JSONObject().put("t", "listening").put("ok", true)); return }
        if (!micGranted()) { ev(JSONObject().put("t", "listening").put("ok", false).put("m", "mic")); return }
        if (!installed()) { ev(JSONObject().put("t", "listening").put("ok", false).put("m", "model")); return }
        worker.execute {
            try {
                if (model == null) model = Model(modelDir.absolutePath)
                if (!wanted) return@execute
                val r = Recognizer(model, 16000f, GRAMMAR)
                val s = SpeechService(r, 16000f)
                main.post {
                    if (!wanted) { try { s.shutdown(); r.close() } catch (_: Exception) {}; return@post }
                    recognizer = r; service = s
                    listening = s.startListening(listener)
                    s.setPause(muted)
                    log(if (listening) "écoute démarrée" else "écoute impossible")
                    ev(JSONObject().put("t", "listening").put("ok", listening))
                }
            } catch (e: Throwable) {
                log("démarrage impossible : ${e.message}")
                main.post { ev(JSONObject().put("t", "listening").put("ok", false).put("m", e.message ?: "erreur")) }
            }
        }
    }

    fun stop() {
        wanted = false
        main.post {
            val s = service; val r = recognizer
            service = null; recognizer = null
            if (s != null) { try { s.stop(); s.shutdown() } catch (_: Exception) {} }
            try { r?.close() } catch (_: Exception) {}
            if (listening) { listening = false; log("écoute arrêtée"); ev(JSONObject().put("t", "listening").put("ok", false).put("m", "stopped")) }
        }
    }

    /** Pendant que l'appli parle : le micro n'écoute pas (sa propre voix n'est jamais prise pour une commande). */
    fun mute(on: Boolean) {
        muted = on
        main.post { try { service?.setPause(on) } catch (_: Exception) {} }
    }

    fun shutdown() { stop(); worker.execute { try { model?.close() } catch (_: Exception) {}; model = null } }
}
