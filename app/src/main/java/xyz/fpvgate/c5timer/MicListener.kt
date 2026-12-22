package xyz.fpvgate.c5timer

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import org.vosk.Recognizer
import java.io.IOException

/**
 * Suivi des demandes d'écoute (AN-21). « démarrer, arrêter, démarrer » pendant le chargement du modèle (~1 s) lançait
 * deux écoutes : la première n'était plus jamais arrêtée. Chaque demande a maintenant un numéro ; une demande dépassée
 * s'arrête d'elle-même.
 */
class ListenGate {
    private var gen = 0
    private var starting = false
    /** Nouvelle demande : son numéro, ou null si une demande encore valable est déjà en route. */
    @Synchronized fun begin(): Int? { if (starting) return null; starting = true; return ++gen }
    @Synchronized fun current(g: Int): Boolean = g == gen
    /** La demande [g] a abouti ou échoué. Faux : elle était dépassée, il ne faut rien en faire. */
    @Synchronized fun settle(g: Int): Boolean { if (g != gen) return false; starting = false; return true }
    /** Arrêt : toutes les demandes en route sont dépassées. */
    @Synchronized fun cancel() { gen++; starting = false }
}

/** Source audio, remplaçable dans les tests. */
interface MicSource {
    /** Démarre l'enregistrement ; faux si le micro est refusé (pris par une autre appli). */
    fun start(): Boolean
    fun read(buf: ShortArray): Int
    fun stop()
}

/** Reconnaissance d'un bloc de son : texte JSON si une phrase est finie, sinon null. */
interface PhraseEngine {
    fun accept(buf: ShortArray, n: Int): String?
    fun reset()
}

/**
 * Boucle d'écoute (AN-22), à la place de org.vosk.android.SpeechService : celui-ci continuait quand le micro ne
 * démarrait pas, et levait une exception non rattrapée (l'appli se fermait) si la lecture échouait. Ici, tout échec
 * arrête l'écoute et passe par [onError], une seule fois.
 */
class ListenLoop(
    private val mic: MicSource, private val engine: PhraseEngine,
    private val onStarted: () -> Unit, private val onText: (String) -> Unit, private val onError: (String) -> Unit,
    private val idle: (Long) -> Unit = { Thread.sleep(it) },
) : Runnable {
    @Volatile private var stopped = false
    @Volatile private var paused = false
    @Volatile private var needReset = false
    fun setPause(on: Boolean) { if (paused && !on) needReset = true; paused = on }
    fun stop() { stopped = true }

    override fun run() {
        var err: String? = null
        try {
            if (!mic.start()) err = MIC_BUSY
            else {
                onStarted()
                val buf = ShortArray(BLOCK)
                var empty = 0
                while (!stopped) {
                    val n = mic.read(buf)
                    if (stopped) break
                    if (n < 0) { err = "$MIC_LOST ($n)"; break }
                    if (n == 0) { if (++empty >= EMPTY_MAX) { err = MIC_LOST; break }; idle(20); continue }
                    empty = 0
                    if (paused) continue   // l'appli parle : ce son est ignoré
                    if (needReset) { needReset = false; engine.reset() }
                    engine.accept(buf, n)?.let(onText)
                }
            }
        } catch (e: Throwable) { if (!stopped) err = e.message ?: e.javaClass.simpleName }
        finally { try { mic.stop() } catch (_: Throwable) {} }
        if (err != null && !stopped) onError(err)
    }
    companion object {
        const val BLOCK = 3200          // 0,2 s à 16 kHz, comme Vosk
        const val EMPTY_MAX = 100       // ~2 s sans aucun son lu
        const val MIC_BUSY = "mic-busy"
        const val MIC_LOST = "mic-lost"
    }
}

/** Écoute réelle : micro du téléphone et reconnaissance Vosk. À créer hors du fil principal. */
class MicListener(rec: Recognizer, rate: Int, onStarted: () -> Unit, onText: (String) -> Unit, onError: (String) -> Unit) {
    @SuppressLint("MissingPermission")   // contrôlée par VoiceCommands.start()
    private val record = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT, maxOf(ListenLoop.BLOCK * 4, AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)))
    init {
        if (record.state != AudioRecord.STATE_INITIALIZED) { try { record.release() } catch (_: Exception) {}; throw IOException(ListenLoop.MIC_BUSY) }
    }
    private val loop = ListenLoop(object : MicSource {
        override fun start(): Boolean { record.startRecording(); return record.recordingState == AudioRecord.RECORDSTATE_RECORDING }
        override fun read(buf: ShortArray) = record.read(buf, 0, buf.size)
        override fun stop() { try { record.stop() } catch (_: Exception) {}; record.release() }
    }, object : PhraseEngine {
        override fun accept(buf: ShortArray, n: Int): String? = if (rec.acceptWaveForm(buf, n)) rec.result else null
        override fun reset() = rec.reset()
    }, onStarted, onText, onError)
    private val thread = Thread(loop, "c5-voice")
    private var begun = false

    fun start(paused: Boolean) { loop.setPause(paused); begun = true; thread.start() }
    fun setPause(on: Boolean) = loop.setPause(on)
    /** Arrête l'écoute et libère le micro. Vrai si la boucle est bien finie : la reconnaissance peut être fermée. */
    fun shutdown(): Boolean {
        loop.stop()
        if (!begun) { try { record.release() } catch (_: Exception) {}; return true }
        try { thread.join(1000) } catch (_: InterruptedException) {}
        return !thread.isAlive
    }
}
