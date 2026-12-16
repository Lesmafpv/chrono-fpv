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
 * Animation d'ouverture (1.0 RC) : vidéo de 3 s fournie par l'utilisateur, intégrée telle quelle
 * (res/raw/intro.mp4 : 1080×1920, 60 i/s, H.264 High 4.2, son AAC stéréo, 11,5 Mo), jouée par-dessus
 * la page pendant qu'elle se charge derrière.
 *
 * - On ne peut pas la passer (elle prend les appuis) ; un réglage la désactive pour les prochains
 *   démarrages (préférences « ui », clé « intro »).
 * - Décodage matériel (MediaPlayer). Le son passe en média ; la musique des autres applis baisse
 *   pendant les 3 s (focus audio « transitoire, peut baisser ») puis reprend, comme pour la voix.
 * - Jamais bloquante : erreur de lecture, appli mise en arrière-plan ou 6 s écoulées → retirée.
 */
@SuppressLint("ViewConstructor", "ClickableViewAccessibility")
class IntroView(private val act: Activity, private val onDone: () -> Unit) : FrameLayout(act), TextureView.SurfaceTextureListener {
    companion object {
        private const val PREFS = "ui"
        private const val KEY = "intro"
        private const val MAX_MS = 6000L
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

    init {
        setBackgroundColor(Color.BLACK)
        isClickable = true
        setOnTouchListener { _, _ -> true }          // pas de saut de l'animation
        tv.surfaceTextureListener = this
        tv.alpha = 0f                                 // noir jusqu'à la première image (pas de flash)
        addView(tv, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        main.postDelayed(watchdog, MAX_MS)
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
            focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).build()
            try { am?.requestAudioFocus(focus!!) } catch (_: Exception) {}
            p.setOnVideoSizeChangedListener { _, vw, vh -> crop(vw, vh) }
            p.setOnInfoListener { _, what, _ ->
                if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) tv.animate().alpha(1f).setDuration(120).start()
                false
            }
            p.setOnCompletionListener { finish(null) }
            p.setOnErrorListener { _, a, b -> finish("erreur $a/$b"); true }
            p.setOnPreparedListener { it.start() }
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
    override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}

    /** Fin (normale ou non) : fondu court vers la page, puis retrait de la vue. */
    fun finish(why: String?, now: Boolean = false) {
        if (done) return
        done = true
        main.removeCallbacks(watchdog)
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
