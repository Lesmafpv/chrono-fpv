package xyz.fpvgate.c5timer

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout

/**
 * Animation d'ouverture (1.0 RC) : vidéo de 3 s fournie par l'utilisateur (res/raw/intro.mp4 :
 * 1080×1920, 60 i/s, H.264 High 4.2, son AAC d'origine ; image réencodée à 11 Mbit/s au lieu de 30,
 * 4,4 Mo au lieu de 11,5). La page se charge après elle.
 *
 * - On ne peut pas la passer (elle prend les appuis) ; un réglage la désactive pour les prochains
 *   démarrages (préférences « ui », clé « intro »).
 * - Décodage matériel (MediaPlayer). Le son passe en média ; la musique des autres applis baisse
 *   pendant les 3 s (focus audio « transitoire, peut baisser ») puis reprend, comme pour la voix.
 * - Jamais bloquante : erreur de lecture, appli mise en arrière-plan ou 6 s écoulées → retirée.
 */
@SuppressLint("ViewConstructor", "ClickableViewAccessibility")
class IntroView(private val act: Activity, private val onStarted: () -> Unit, private val onDone: () -> Unit) : FrameLayout(act), TextureView.SurfaceTextureListener {
    companion object {
        private const val PREFS = "ui"
        private const val KEY = "intro"
        private const val MAX_MS = 8000L
        /** Volume du son de l'animation : 65 % du volume média (−35 %). */
        private const val VOLUME = 0.65f
        /** Si Android ne signale pas la fin de l'animation d'ouverture de la fenêtre : départ quand même. */
        private const val WINDOW_FALLBACK_MS = 700L
        fun enabled(a: Activity): Boolean = a.getSharedPreferences(PREFS, Activity.MODE_PRIVATE).getBoolean(KEY, true)
        fun setEnabled(a: Activity, on: Boolean) = a.getSharedPreferences(PREFS, Activity.MODE_PRIVATE).edit().putBoolean(KEY, on).apply()
    }

    private val main = Handler(Looper.getMainLooper())
    private val tv = TextureView(act)
    private var mp: MediaPlayer? = null
    private var surface: Surface? = null
    private var done = false
    private val am = act.getSystemService(android.content.Context.AUDIO_SERVICE) as AudioManager?
    private val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build()
    private var focus: AudioFocusRequest? = null
    private val watchdog = Runnable { finish("délai dépassé") }
    // Départ seulement quand tout est prêt, pour que le début de la vidéo soit vu :
    // lecteur préparé, première image déjà affichée (en pause), fenêtre de l'appli ouverte.
    private var prepared = false
    private var firstFrame = false
    private var windowReady = false
    private var started = false
    private val windowFallback = Runnable { windowReady() }
    private val frameFallback = Runnable { firstFrame = true; tryStart() }

    init {
        setBackgroundColor(Color.BLACK)
        isClickable = true
        setOnTouchListener { _, _ -> true }          // pas de saut de l'animation
        tv.surfaceTextureListener = this
        tv.alpha = 0f                                 // noir jusqu'à la première image (pas de flash)
        addView(tv, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        main.postDelayed(watchdog, MAX_MS)
        main.postDelayed(windowFallback, WINDOW_FALLBACK_MS)
    }

    /** Appelé quand l'animation d'ouverture de la fenêtre (Android) est finie. */
    fun windowReady() {
        if (windowReady) return
        windowReady = true
        main.removeCallbacks(windowFallback)
        tryStart()
    }

    private fun tryStart() {
        val p = mp ?: return
        if (done || started || !prepared || !firstFrame || !windowReady) return
        started = true
        try { focus?.let { am?.requestAudioFocus(it) } } catch (_: Exception) {}
        try { p.start() } catch (e: Exception) { finish(e.toString()); return }
        onStarted()
    }

    override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
        if (done) return
        try {
            val s = Surface(st); surface = s
            val p = MediaPlayer()
            mp = p
            act.resources.openRawResourceFd(R.raw.intro).use { fd -> p.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length) }
            p.setSurface(s)
            p.setAudioAttributes(attrs)
            p.setVolume(VOLUME, VOLUME)   // son de la vidéo 35 % plus bas (demande de l'utilisateur)
            focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).build()
            p.setOnVideoSizeChangedListener { _, vw, vh -> crop(vw, vh) }
            p.setOnInfoListener { _, what, _ ->
                if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) tv.alpha = 1f   // sans fondu : rien de caché
                false
            }
            p.setOnCompletionListener { finish(null) }
            p.setOnErrorListener { _, a, b -> finish("erreur $a/$b"); true }
            p.setOnPreparedListener {
                prepared = true
                // Première image décodée et affichée en pause (seekTo), puis départ : pas d'images
                // sautées pendant que le décodeur démarre.
                try { it.seekTo(0) } catch (_: Exception) {}
                main.postDelayed(frameFallback, 400L)
            }
            p.prepareAsync()
        } catch (e: Exception) { finish(e.toString()) }
    }

    /** Remplit l'écran sans déformer (recadrage centré), quel que soit le format du téléphone. */
    private fun crop(vw: Int, vh: Int) {
        val w = tv.width.toFloat(); val h = tv.height.toFloat()
        if (vw <= 0 || vh <= 0 || w <= 0f || h <= 0f) return
        val s = maxOf(w / vw, h / vh)
        val m = Matrix()
        m.setScale(vw * s / w, vh * s / h, w / 2f, h / 2f)
        tv.setTransform(m)
    }

    override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) { mp?.let { crop(it.videoWidth, it.videoHeight) } }
    override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean { release(); return true }
    override fun onSurfaceTextureUpdated(st: SurfaceTexture) {
        if (!started && prepared && !firstFrame) {   // première image prête à l'écran
            tv.alpha = 1f
            firstFrame = true
            main.removeCallbacks(frameFallback)
            tryStart()
        }
    }

    /** Fin (normale ou non) : fondu court vers la page, puis retrait de la vue. */
    fun finish(why: String?, now: Boolean = false) {
        if (done) return
        done = true
        main.removeCallbacks(watchdog); main.removeCallbacks(windowFallback); main.removeCallbacks(frameFallback)
        if (why != null) Diag.log("Animation d'ouverture arrêtée ($why)")
        val remove = {
            release()
            (parent as? ViewGroup)?.removeView(this)
            onDone()
        }
        if (now) remove() else animate().alpha(0f).setDuration(250).withEndAction { remove() }.start()
    }

    private fun release() {
        focus?.let { f -> try { am?.abandonAudioFocusRequest(f) } catch (_: Exception) {} }
        focus = null
        try { mp?.release() } catch (_: Exception) {}
        mp = null
        try { surface?.release() } catch (_: Exception) {}
        surface = null
    }

    val playing: Boolean get() = !done
}
