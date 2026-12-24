package xyz.fpvgate.c5timer

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.audiofx.LoudnessEnhancer
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger

class MainActivity : Activity() {

    private lateinit var web: KeepAliveWebView
    private lateinit var usb: UsbBridge
    private lateinit var ble: BleBridge
    /** "usb" (câble OTG) or "ble" (boîtier 2 cartes en Bluetooth), kept between launches. */
    @Volatile private var transport = "usb"
    private val useBle get() = transport == "ble"
    private lateinit var flasher: FirmwareFlasher
    private lateinit var updater: AppUpdater
    private lateinit var diagPanel: View
    private lateinit var diagText: TextView
    private val ui = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    @Volatile private var ttsReady = false
    private val ttsQueue = SpeechQueue()   // annonces pas encore commencées
    private val ttsIds = AtomicInteger(0)
    private var lastBack = 0L
    /** Session en cours (1.1.1) : la page reste active en arrière-plan, service « Chrono en cours ». */
    @Volatile private var sessionOn = false
    @Volatile private var voiceWaitOn = false   // 1.0 bêta 4 : écoute de « Chrono reprendre » après l'arrêt
    private var sessionTitle = ""
    /** Commandes vocales hors ligne (Vosk) : « Chrono pause / go / stop » (1.1.1). */
    private val voice by lazy { VoiceCommands(this, { runJs(it) }, { serviceMic() }) }
    private var resumed = false
    private var askedNotif = false

    /**
     * WebView qui peut rester « visible » pour Chromium quand l'appli passe en arrière-plan ou que
     * l'écran s'éteint : sinon la page est mise en veille (minuteries ralenties) et le récepteur n'est
     * plus lu. Seulement pendant une session.
     */
    class KeepAliveWebView(ctx: Context) : WebView(ctx) {
        var keepAlive = false
            set(v) { field = v; super.onWindowVisibilityChanged(if (v) View.VISIBLE else realVisibility) }
        private var realVisibility = View.VISIBLE
        override fun onWindowVisibilityChanged(visibility: Int) {
            realVisibility = visibility
            super.onWindowVisibilityChanged(if (keepAlive) View.VISIBLE else visibility)
        }
    }

    // ---- annonces prioritaires sur la musique (1.1.1) --------------------------------------------
    // Pendant une annonce, l'appli demande à Android de baisser le son des autres applis (« ducking »),
    // puis le rend dès que la file d'annonces est vide.
    private val speechAttrs by lazy {
        AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
    }
    private val audioMgr by lazy { getSystemService(Context.AUDIO_SERVICE) as AudioManager }
    private val focusReq by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(speechAttrs)
            .setWillPauseWhenDucked(false)
            .setOnAudioFocusChangeListener { }
            .build()
    }
    // Mode « pause » : les autres applis se mettent en pause pendant l'annonce au lieu de baisser le son.
    private val focusReqPause by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(speechAttrs)
            .setOnAudioFocusChangeListener { }
            .build()
    }
    @Volatile private var duckPause = false
    private var heldReq: AudioFocusRequest? = null

    // ---- volume de la voix (1.1.1) -------------------------------------------------------------
    // 50 à 99 % : volume de la synthèse (paramètre « volume » du moteur, 1.0 = normal).
    // 101 à 300 % : amplification au-delà du maximum avec l'effet LoudnessEnhancer d'Android, posé sur
    // une session audio réservée aux annonces (jusqu'à +9,5 dB).
    @Volatile private var voicePct = 100
    private var voiceSession = 0
    private var enhancer: LoudnessEnhancer? = null
    private fun applyVoiceGain() {
        val gainMb = if (voicePct > 100) (2000.0 * Math.log10(voicePct / 100.0)).toInt() else 0
        try {
            if (gainMb > 0) {
                if (voiceSession == 0) voiceSession = audioMgr.generateAudioSessionId()
                if (enhancer == null && voiceSession > 0) enhancer = LoudnessEnhancer(voiceSession)
                enhancer?.setTargetGain(gainMb)
                enhancer?.enabled = true
            } else enhancer?.enabled = false
        } catch (e: Exception) {
            Diag.log("Volume de la voix : amplification indisponible ($e)")
            try { enhancer?.release() } catch (_: Exception) {}
            enhancer = null
        }
    }
    @Volatile private var focusHeld = false
    private val releaseFocus = Runnable {
        if (!ttsQueue.pending && tts?.isSpeaking != true) abandonFocus() else scheduleFocusRelease()
    }
    /** Le moteur vocal n'a jamais répondu (arrêté, en panne) : la musique et le micro ne restent pas bloqués (AN-35). */
    private val ttsWatch = object : Runnable {
        override fun run() {
            if (!focusHeld && !ttsQueue.pending) return
            if (tts?.isSpeaking == true) { ui.postDelayed(this, TTS_WATCH_MS); return }
            if (ttsQueue.pending) { Diag.log("TTS : aucune réponse du moteur, musique et micro rétablis"); ttsQueue.clear() }
            scheduleFocusRelease()
        }
    }
    private val TTS_WATCH_MS = 10_000L
    private fun watchTts() { ui.removeCallbacks(ttsWatch); ui.postDelayed(ttsWatch, TTS_WATCH_MS) }
    private fun takeFocus() {
        ui.removeCallbacks(releaseFocus)
        voice.mute(true)   // l'appli parle : le micro n'écoute pas
        if (focusHeld) return
        val req = if (duckPause) focusReqPause else focusReq
        focusHeld = try { audioMgr.requestAudioFocus(req) != AudioManager.AUDIOFOCUS_REQUEST_FAILED } catch (_: Exception) { false }
        heldReq = if (focusHeld) req else null
    }
    private fun scheduleFocusRelease() { ui.removeCallbacks(releaseFocus); ui.postDelayed(releaseFocus, 350) }
    private fun abandonFocus() {
        ui.removeCallbacks(releaseFocus)
        voice.mute(false)
        if (!focusHeld) return
        focusHeld = false
        try { audioMgr.abandonAudioFocusRequest(heldReq ?: focusReq) } catch (_: Exception) {}
        heldReq = null
    }

    private fun setSession(on: Boolean, title: String) = ui.post {
        if (on == sessionOn) return@post
        sessionOn = on
        if (on) {
            ui.removeCallbacks(idleCheck)
            web.keepAlive = true
            try { web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false) } catch (_: Exception) {}
            sessionTitle = title
            SessionService.start(this, title, voice.expected && voice.micGranted())   // micro déclaré dès le départ (AN-23)
            SessionService.setWaiting(false, title)   // relancée par « Chrono reprendre » : texte de session
            if (Build.VERSION.SDK_INT >= 33 && !askedNotif &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                askedNotif = true
                try { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF) } catch (_: Exception) {}
            }
        } else if (voice.listening) {
            // 1.0 bêta 4 : la page va peut-être écouter « Chrono reprendre » (voiceWait) ; on lui laisse le temps
            // de le dire avant d'arrêter le service (le relancer depuis l'arrière-plan serait refusé).
            ui.removeCallbacks(idleCheck); ui.postDelayed(idleCheck, 2000)
        } else goIdle()
    }

    /**
     * L'écoute vient de démarrer (ou retour dans l'appli) : le service d'arrière-plan doit déclarer le micro, sinon
     * Android coupe l'écoute écran éteint. Avant, un seul contrôle 2,5 s après le départ : trop tôt si le modèle
     * mettait plus longtemps à se charger (AN-23).
     */
    private fun serviceMic() {
        if (sessionOn && voice.listening && voice.micGranted() && !SessionService.withMic) SessionService.start(this, sessionTitle, true)
    }

    /** Plus de session ni d'écoute : service arrêté, la page peut se mettre en veille. */
    private fun goIdle() {
        if (sessionOn || voiceWaitOn) return
        SessionService.stop(this)
        web.keepAlive = false
        try { web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true) } catch (_: Exception) {}
        if (!resumed) web.onPause()   // session finie en arrière-plan : la page peut se mettre en veille
    }
    private val idleCheck = Runnable { goIdle() }

    /** La phrase à dire dépend de la langue reconnue, le reste de la langue de l'appli. */
    private fun voiceWaitTitle(): String {
        val w = if (voice.lang == "en") "Chrono restart" else "Chrono reprendre"
        return tr("En attente de « $w »", "Waiting for “$w”")
    }
    private fun setVoiceWait(on: Boolean) = ui.post {
        voiceWaitOn = on
        if (on) {
            ui.removeCallbacks(idleCheck)
            if (!SessionService.running) {   // pas de service (session courte sans écoute ?) : seulement au premier plan
                if (resumed) SessionService.start(this, voiceWaitTitle(), voice.micGranted())
            }
            SessionService.setWaiting(true, voiceWaitTitle())
        } else if (!sessionOn) {
            ui.removeCallbacks(idleCheck); ui.postDelayed(idleCheck, 1500)   // une nouvelle session arrive peut-être
        }
    }

    private val version by lazy {
        try { packageManager.getPackageInfo(packageName, 0).versionName ?: "?" } catch (_: Exception) { "?" }
    }

    private val refresher = object : Runnable {
        override fun run() {
            if (diagPanel.visibility == View.VISIBLE) {
                diagText.text = Diag.report(version)
                ui.postDelayed(this, 500)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private var intro: IntroView? = null
    private var heavyStarted = false

    /** Chargement de la page et du moteur de voix (tout de suite, ou après le départ de l'animation). */
    private fun startHeavy() {
        if (heavyStarted || isDestroyed) return
        heavyStarted = true
        initTts()
        web.loadUrl("https://appassets.androidplatform.net/assets/timer.html")
    }

    override fun onEnterAnimationComplete() {
        super.onEnterAnimationComplete()
        intro?.windowReady()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#111317")
        window.navigationBarColor = Color.parseColor("#111317")
        Tr.init(this)
        Diag.log("Démarrage de l'appli $version")
        lastConf = Configuration(resources.configuration)

        usb = UsbBridge(this, ::runJs, ::toast) { !useBle }
        usb.register()
        ble = BleBridge(this, ::runJs, ::toast)
        transport = getSharedPreferences("link", MODE_PRIVATE).getString("transport", "usb") ?: "usb"
        flasher = FirmwareFlasher(this, usb, ::runJs)
        flasher.register()
        updater = AppUpdater(this) { o -> runJs("window.C5X && C5X.updateEvent && C5X.updateEvent(" + o + ")") }
        val root = FrameLayout(this)
        web = KeepAliveWebView(this)
        root.addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        diagPanel = buildDiagPanel()
        diagPanel.visibility = View.GONE
        root.addView(diagPanel, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        // Animation d'ouverture (1.0 RC), par-dessus la page qui se charge derrière ; désactivable dans
        // Réglages › Affichage et voix (pour les démarrages suivants).
        if (savedInstanceState == null && IntroView.enabled(this)) {
            // Le travail lourd du démarrage (page, moteur de voix) attend la fin de la vidéo : rien ne lui
            // vole d'images, même sur un téléphone modeste (la page s'ouvre ~1 s plus tard).
            intro = IntroView(this, onStarted = {}, onDone = { intro = null; startHeavy() })
            root.addView(intro, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        }
        setContentView(root)

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        web.addJavascriptInterface(JsApi(), "C5Native")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(r.url)

            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.host == "appassets.androidplatform.net") return false
                // Liens externes (fpvgate.xyz, GitHub, licence) : navigateur du téléphone.
                try {
                    val i = if (r.url.scheme == "mailto") Intent(Intent.ACTION_SENDTO, r.url) else Intent(Intent.ACTION_VIEW, r.url)
                    startActivity(i)
                } catch (_: Exception) { toast(tr("Aucune appli pour ouvrir ce lien", "No app can open this link")) }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR || m.messageLevel() == ConsoleMessage.MessageLevel.WARNING)
                    Diag.log("JS ${m.messageLevel().name.lowercase()} : ${m.message()} (ligne ${m.lineNumber()})")
                return true
            }
        }
        if (intro == null) startHeavy()

        // Lancée par le branchement du récepteur ?
        handleUsbIntent(intent)
        usb.checkDevices(askPermission = true)
    }

    /**
     * Taille du texte ou de l'affichage, langue, clavier ou manette branchés (AN-16) : Android recréait
     * l'écran, ce qui coupait la séance ou un flashage. L'appli gère maintenant ces changements : l'écran est
     * recréé seulement quand le texte ou la langue change et que rien n'est en cours.
     */
    private var lastConf: Configuration? = null
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val old = lastConf ?: return
        val redo = old.fontScale != newConfig.fontScale || old.densityDpi != newConfig.densityDpi || old.locales != newConfig.locales
        if (!redo) return
        if (sessionOn || voiceWaitOn || flasher.busy || ble.otaBusy) { Diag.log("Texte ou langue changés : pris en compte au prochain lancement (séance ou mise à jour en cours)"); return }
        lastConf = Configuration(newConfig)
        recreate()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleUsbIntent(intent)
    }

    private fun handleUsbIntent(i: Intent?) {
        if (i?.action != UsbManager.ACTION_USB_DEVICE_ATTACHED) return
        val d = usb.deviceFrom(i) ?: return
        if (d.vendorId == UsbBridge.VID && d.productId == UsbBridge.PID) usb.onAttached(d)
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        web.onResume()
        if (::updater.isInitialized) updater.onResume()
        if (sessionOn) serviceMic()   // micro refusé en arrière-plan : redéclaré au retour
    }

    override fun onStop() {
        intro?.finish("appli mise en arrière-plan", now = true)   // au retour : la page, pas une animation figée
        super.onStop()
    }

    override fun onPause() {
        resumed = false
        if (!sessionOn && !voiceWaitOn) web.onPause()   // pendant une session (ou l'écoute qui suit), la page continue
        super.onPause()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == FirmwareFlasher.REQ_PICK) flasher.onPicked(if (resultCode == RESULT_OK) data?.data else null)
        if (requestCode == REQ_BACKUP_SAVE) backupSaved(if (resultCode == RESULT_OK) data?.data else null)
        if (requestCode == REQ_BACKUP_OPEN) backupOpened(if (resultCode == RESULT_OK) data?.data else null)
        if (requestCode == BleBridge.REQ_ENABLE) ble.onPermissionsResult()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == BleBridge.REQ_PERMS) ble.onPermissionsResult()
        if (requestCode == VoiceCommands.REQ_MIC) voice.onMicResult()
    }

    override fun onDestroy() {
        voice.shutdown()
        flasher.shutdown()
        usb.shutdown()
        ble.destroy()
        SessionService.stop(this)
        abandonFocus()
        try { enhancer?.release() } catch (_: Exception) {}
        tts?.shutdown()
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (intro != null) return   // animation d'ouverture : ne se passe pas
        if (diagPanel.visibility == View.VISIBLE) { hideDiag(); return }
        // Écrans Réglages / Historique ouverts : Retour les ferme.
        web.evaluateJavascript("(window.C5X && C5X.back()) ? 1 : 0") { r -> if (r != "1") backToQuit() }
    }

    private fun backToQuit() {
        if (flasher.busy) { toast(tr("Écriture du firmware en cours : attends la fin.", "Firmware being written: wait until it's done.")); return }
        val now = System.currentTimeMillis()
        if (now - lastBack < 2000) { finish(); return }
        lastBack = now
        toast(tr("Appuie encore sur Retour pour quitter", "Press Back again to quit"))
    }

    // ---- utilitaires ------------------------------------------------------------------------
    private fun runJs(code: String) { ui.post { web.evaluateJavascript(code, null) } }
    private fun toast(msg: String) { ui.post { Toast.makeText(this, msg, Toast.LENGTH_LONG).show() } }
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun setScreenOn(on: Boolean) {
        ui.post {
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        if (Diag.screenOn != on) Diag.log(if (on) "Écran maintenu allumé (session)" else "Écran libéré")
        Diag.screenOn = on
    }

    @Volatile private var ttsLang = ""

    private fun setVoiceLanguage(t: TextToSpeech, tag: String) {
        ttsLang = tag
        val loc = Locale.forLanguageTag(tag)
        val r = t.setLanguage(loc)
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            t.setLanguage(Locale.getDefault())
            Diag.tts = "voix $tag absente, langue du téléphone utilisée"
            Diag.log("TTS : voix $tag non installée")
            toast(if (tag.startsWith("fr")) tr("Voix française non installée : Paramètres > Synthèse vocale", "French voice not installed: Settings > Text-to-speech") else tr("Voix anglaise non installée", "English voice not installed"))
        } else {
            Diag.tts = "prête ($tag)"
            Diag.log("TTS : voix $tag")
        }
    }

    private fun setBars(color: String, light: Boolean) {
        ui.post {
            try {
                val c = Color.parseColor(color)
                window.statusBarColor = c
                window.navigationBarColor = c
                @Suppress("DEPRECATION")
                var f = window.decorView.systemUiVisibility
                f = if (light) f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                    else f and (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR).inv()
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = f
            } catch (_: Exception) {}
        }
    }

    // ---- synthèse vocale -----------------------------------------------------------------------
    private fun initTts() {
        tts = TextToSpeech(applicationContext) { status ->
            val t = tts ?: return@TextToSpeech
            if (status != TextToSpeech.SUCCESS) { Diag.tts = "indisponible (moteur TTS absent ?)"; Diag.log("TTS : échec d'initialisation"); return@TextToSpeech }
            // La page annonce en anglais ("lap 3, 12.4") : voix anglaise si possible.
            val r = t.setLanguage(Locale.US)
            val lang = if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                t.setLanguage(Locale.getDefault()); "langue du téléphone (anglais absent)"
            } else "anglais"
            try { t.setAudioAttributes(speechAttrs) } catch (_: Exception) {}
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) { ttsQueue.done(id) }
                override fun onDone(id: String?) { ttsQueue.done(id); ui.post { scheduleFocusRelease() }; tutoEvent(id, "done") }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) { ttsQueue.done(id); ui.post { scheduleFocusRelease() }; tutoEvent(id, "error") }
                override fun onStop(id: String?, interrupted: Boolean) { ttsQueue.done(id); ui.post { scheduleFocusRelease() }; tutoEvent(id, "stop") }
            })
            ttsLang = if (lang == "anglais") "en-US" else ""
            ttsReady = true
            Diag.tts = "prête ($lang)"
            Diag.log("TTS prête : $lang")
        }
    }

    // ---- tutoriel guidé (1.1.1) : lecture phrase par phrase, avec un signal de fin vers la page --------
    // Même moteur TTS que les annonces (pas de fichier audio, hors ligne si la voix est installée).
    // Le tutoriel est fermé dès qu'une session démarre : il ne parle jamais en même temps que le chrono.
    private fun tutoEvent(id: String?, type: String) {
        if (id == null || !id.startsWith("tuto:")) return
        runJs("window.C5Tuto&&C5Tuto.ttsEvent(" + JSONObject.quote(id.removePrefix("tuto:")) + "," + JSONObject.quote(type) + ")")
    }
    /** Moteur prêt ? voix de la langue installée ? besoin d'Internet ? (lu sur le vrai moteur, rien de supposé) */
    private fun ttsInfo(lang: String): String {
        val o = JSONObject().put("ready", ttsReady)
        val t = tts
        if (t == null || !ttsReady) return o.toString()
        try {
            val loc = Locale.forLanguageTag(lang)
            val r = t.isLanguageAvailable(loc)
            o.put("lang", if (r >= TextToSpeech.LANG_AVAILABLE) "ok" else if (r == TextToSpeech.LANG_MISSING_DATA) "missing" else "unsupported")
            val vs = try { t.voices } catch (_: Exception) { null }
            val mine = vs?.filter { it.locale.language == loc.language } ?: emptyList()
            if (mine.isNotEmpty()) o.put("offline", mine.any { !it.isNetworkConnectionRequired &&
                !it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) })
            o.put("engine", t.defaultEngine ?: "")
        } catch (e: Exception) { o.put("lang", "unknown") }
        return o.toString()
    }
    private fun tutoSpeak(text: String, rate: Float, lang: String, id: String) {
        val t = tts ?: return tutoEvent("tuto:$id", "error")
        if (!ttsReady) return tutoEvent("tuto:$id", "error")
        if (lang.isNotEmpty() && lang != ttsLang) setVoiceLanguage(t, lang)
        t.setSpeechRate(rate.coerceIn(0.5f, 2f))
        t.setPitch(1f)
        ui.post { takeFocus(); watchTts() }
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, (voicePct.coerceAtMost(100) / 100f).coerceIn(0.1f, 1f))
            if (voicePct > 100 && enhancer != null && voiceSession > 0) putInt(TextToSpeech.Engine.KEY_PARAM_SESSION_ID, voiceSession)
        }
        if (t.speak(text, TextToSpeech.QUEUE_FLUSH, params, "tuto:$id") != TextToSpeech.SUCCESS) { tutoEvent("tuto:$id", "error"); ui.post { scheduleFocusRelease() } }
    }

    // ---- objet JS « C5Native » -----------------------------------------------------------------
    inner class JsApi {
        // Le transport choisi (USB ou Bluetooth) reçoit les mêmes appels : la page ne voit pas la différence.
        @JavascriptInterface fun requestDevice(id: Int) { if (useBle) ble.requestDevice(id) else usb.requestDevice(id) }
        @JavascriptInterface fun getDevices(): String = if (useBle) ble.getDevices() else usb.getDevices()
        @JavascriptInterface fun open(id: Int) { if (useBle) ble.open(id) else usb.open(id) }
        @JavascriptInterface fun read(): String = if (useBle) ble.read() else usb.read()
        @JavascriptInterface fun write(b64: String): Int = if (useBle) ble.write(b64) else usb.write(b64)
        @JavascriptInterface fun close() { if (useBle) ble.close() else usb.close() }
        /** Langue choisie dans la page : messages Android, notification et panneau de diagnostic (AN-32). */
        @JavascriptInterface fun setUiLang(lang: String) {
            if (!Tr.set(this@MainActivity, lang)) return
            ui.post {
                val p = diagPanel.parent as? ViewGroup ?: return@post
                val vis = diagPanel.visibility
                p.removeView(diagPanel); diagPanel = buildDiagPanel(); diagPanel.visibility = vis
                p.addView(diagPanel, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            }
        }
        @JavascriptInterface fun getTransport(): String = transport
        @JavascriptInterface fun setTransport(t: String) {
            val v = if (t == "ble") "ble" else "usb"
            if (v == transport) return
            if (useBle) ble.close() else usb.close()
            transport = v
            getSharedPreferences("link", MODE_PRIVATE).edit().putString("transport", v).apply()
            Diag.log("Connexion : " + if (v == "ble") "Bluetooth" else "USB")
        }
        @JavascriptInterface fun bleBox(): String = JSONObject().put("addr", ble.remembered() ?: "").put("name", ble.rememberedName()).put("perms", ble.hasPerms()).toString()
        @JavascriptInterface fun bleForget() { ble.forget() }
        @JavascriptInterface fun bleProbe() { ble.probe() }
        @JavascriptInterface fun introGet(): Boolean = IntroView.enabled(this@MainActivity)
        @JavascriptInterface fun introSet(on: Boolean) { IntroView.setEnabled(this@MainActivity, on); Diag.log("Animation d'ouverture : " + if (on) "activée" else "désactivée") }
        @JavascriptInterface fun bleState(): String = ble.stateJson()
        @JavascriptInterface fun bleRetryNow() { ble.retryNow() }
        @JavascriptInterface fun bleOtaInfo(): String = ble.otaInfo()
        @JavascriptInterface fun bleOtaStart(target: String) { if (useBle) ble.otaStart(if (target == "c5") "c5" else "xiao") }
        @JavascriptInterface fun bleOtaStartFor(target: String, bridge: Int) { if (useBle) ble.otaStart(if (target == "c5") "c5" else "xiao", bridge) }
        @JavascriptInterface fun bleOtaCancel() { ble.otaCancel() }

        @JavascriptInterface fun speak(text: String, rate: Float, pitch: Float, lang: String) {
            val t = tts
            if (t == null || !ttsReady) { Diag.log("TTS pas prête, annonce ignorée : $text"); return }
            if (lang.isNotEmpty() && lang != ttsLang) setVoiceLanguage(t, lang)
            t.setSpeechRate(rate.coerceIn(0.1f, 4f))
            t.setPitch(pitch.coerceIn(0.1f, 4f))
            val uid = "u" + ttsIds.incrementAndGet()
            ttsQueue.add(uid)
            ui.post { takeFocus(); watchTts() }
            val params = Bundle().apply {
                putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, (voicePct.coerceAtMost(100) / 100f).coerceIn(0.1f, 1f))
                val e = enhancer
                if (voicePct > 100 && e != null && voiceSession > 0) putInt(TextToSpeech.Engine.KEY_PARAM_SESSION_ID, voiceSession)
            }
            if (t.speak(text, TextToSpeech.QUEUE_ADD, params, uid) != TextToSpeech.SUCCESS) {   // refusée : jamais d'événement ensuite
                Diag.log("TTS : annonce refusée par le moteur")
                ttsQueue.done(uid); ui.post { scheduleFocusRelease() }
            }
        }
        @JavascriptInterface fun ttsInfo(lang: String): String = this@MainActivity.ttsInfo(lang)
        // Commandes vocales (c5-voice.js)
        @JavascriptInterface fun voiceStatus(): String = voice.status()
        @JavascriptInterface fun voiceDownload() = voice.download()
        @JavascriptInterface fun voiceCancel() = voice.cancelDownload()
        @JavascriptInterface fun voiceDelete() = voice.deleteModel()
        @JavascriptInterface fun voiceMic() = voice.requestMic()
        @JavascriptInterface fun voiceSetLang(lang: String) = voice.chooseLang(lang)
        @JavascriptInterface fun voiceStart() {
            voice.start()
        }
        /** 1.0 bêta 4 : après l'arrêt, garder l'écoute (et le service) pour « Chrono reprendre ». */
        @JavascriptInterface fun voiceWait(on: Boolean) = setVoiceWait(on)
        @JavascriptInterface fun voiceStop() {
            voice.stop()
            if (sessionOn) ui.post { SessionService.start(this@MainActivity, sessionTitle, false) }
        }
        @JavascriptInterface fun tutoSpeak(text: String, rate: Float, lang: String, id: String) = this@MainActivity.tutoSpeak(text, rate, lang, id)
        /** Arrête tout de suite la lecture (le moteur reste prêt pour les annonces de tours). */
        @JavascriptInterface fun tutoStop() { tts?.stop(); ui.post { scheduleFocusRelease() } }
        /** Volume des annonces en % (50 à 300 ; au-delà de 100 : amplification). */
        @JavascriptInterface fun setVoiceVolume(pct: Int) { voicePct = pct.coerceIn(50, 300); ui.post { applyVoiceGain() } }
        /** Pendant une annonce, la musique des autres applis : "duck" (baisse) ou "pause". */
        @JavascriptInterface fun setVoiceDuck(mode: String) { duckPause = mode == "pause" }
        @JavascriptInterface fun ttsCancel() { tts?.stop(); ttsQueue.clear(); ui.post { scheduleFocusRelease() } }
        @JavascriptInterface fun ttsPending(): Boolean = ttsQueue.pending
        @JavascriptInterface fun ttsSpeaking(): Boolean = tts?.isSpeaking == true

        @JavascriptInterface fun keepScreenOn(on: Boolean) = setScreenOn(on)
        /** Début / fin d'une session : chrono en arrière-plan (service + page active). */
        @JavascriptInterface fun sessionActive(on: Boolean, title: String) = setSession(on, title)
        @JavascriptInterface fun sessionBackground(): Boolean = SessionService.running
        @JavascriptInterface fun flashDevices(): String = flasher.devicesJson()
        /** Carte restée en mode téléchargement : redémarrage sur son firmware (rien n'est écrit). */
        @JavascriptInterface fun flashReboot() = flasher.reboot()
        @JavascriptInterface fun flashBundled(): String = flasher.bundledJson()
        @JavascriptInterface fun flashLoadBundled(file: String) = flasher.loadBundled(file)
        // API firmware FPVGate : liste des versions, téléchargement vérifié + cache, clé de l'appli.
        @JavascriptInterface fun flashApiIndex() = flasher.apiIndex()
        @JavascriptInterface fun flashApiLoad(version: String, board: String) = flasher.apiLoad(version, board)
        @JavascriptInterface fun flashSetApiKey(key: String) { flasher.apiKey = key.trim().ifEmpty { BuildConfig.FPVGATE_API_KEY } }
        @JavascriptInterface fun flashBuiltinKey(): Boolean = BuildConfig.FPVGATE_API_KEY.isNotBlank()
        @JavascriptInterface fun flashPickFile() { ui.post { flasher.pickFile() } }
        @JavascriptInterface fun flashFileInfo(offset: Int): String = flasher.fileInfo(offset)
        @JavascriptInterface fun flashStart(deviceId: Int, offset: Int, force: Boolean) = flasher.start(deviceId, offset, force)
        @JavascriptInterface fun flashCancel() = flasher.cancel()
        @JavascriptInterface fun flashBusy(): Boolean = flasher.busy
        /** Page « Infos de l'appli » d'Android : c'est là qu'une autorisation refusée peut être redonnée (AN-31). */
        @JavascriptInterface fun openAppSettings() { ui.post {
            try { startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", packageName, null))) }
            catch (_: Exception) { toast(tr("Ouvre Réglages › Applications › Chrono FPV › Autorisations", "Open Settings › Apps › Chrono FPV › Permissions")) }
        } }
        @JavascriptInterface fun showDiag() { ui.post { this@MainActivity.showDiag() } }
        @JavascriptInterface fun setBars(color: String, light: Boolean) = this@MainActivity.setBars(color, light)

        @Suppress("DEPRECATION")
        @JavascriptInterface fun vibrate(ms: Int) {
            if (ms <= 0) return
            val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            try { v.vibrate(VibrationEffect.createOneShot(ms.toLong().coerceAtMost(2000), VibrationEffect.DEFAULT_AMPLITUDE)) } catch (_: Exception) {}
        }

        @JavascriptInterface fun vibratePattern(csv: String) {
            val p = csv.split(',').mapNotNull { it.trim().toLongOrNull()?.coerceIn(0, 1000) }.take(12)
            if (p.isEmpty()) return
            val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            // motif « pause, vibre, pause, vibre… » d'Android : on commence sans attendre
            try { v.vibrate(VibrationEffect.createWaveform(longArrayOf(0L) + p.toLongArray(), -1)) } catch (_: Exception) {}
        }
        // Plein écran immersif pendant une session (barres système masquées, glisser pour les revoir).
        @JavascriptInterface fun setImmersive(on: Boolean) = this@MainActivity.setFullscreen(on)
        // Résumé de session en image (PNG en base64) : feuille de partage (Discord, messages, Drive…).
        @JavascriptInterface fun shareImage(b64: String, name: String) = this@MainActivity.shareImage(b64, name)

        // Session en cours (sauvegarde continue) : fichier écrit de façon atomique (fichier
        // temporaire + fsync + renommage), lisible au prochain lancement même après un arrêt forcé.
        @JavascriptInterface fun liveWrite(json: String): Boolean = DurableStore.write(File(filesDir, "live-session.json"), json)
        @JavascriptInterface fun liveRead(): String = DurableStore.read(File(filesDir, "live-session.json")) ?: ""
        @JavascriptInterface fun liveClear() { File(filesDir, "live-session.json").delete() }
        // 1.1.1 : copie durable de l'historique (écriture atomique), relue si le stockage de la page perd des sessions.
        @JavascriptInterface fun historyWrite(json: String): Boolean = DurableStore.write(File(filesDir, "history-mirror.json"), json)
        @JavascriptInterface fun historyRead(): String = DurableStore.read(File(filesDir, "history-mirror.json")) ?: ""
        // Copies de sécurité (avant migration, historique illisible) : jamais effacées par l'appli.
        @JavascriptInterface fun backupWrite(name: String, text: String): Boolean {
            val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifEmpty { "backup.json" }
            return DurableStore.write(File(File(filesDir, "backups").apply { mkdirs() }, safe), text)
        }

        // Sauvegarde complète (v3.12) : fichier JSON choisi par l'utilisateur (téléphone, Drive,
        // carte SD… via le sélecteur Android), partage (autre téléphone, PC), ouverture pour restaurer.
        @JavascriptInterface fun backupExport(name: String, text: String) { ui.post { backupSaveAs(name, text) } }
        @JavascriptInterface fun backupShare(name: String, text: String) = shareText(name, text)
        @JavascriptInterface fun backupPick() { ui.post { backupOpen() } }
        @JavascriptInterface fun backupTake(): String { val t = pickedText ?: ""; pickedText = null; return t }
        // Copies de sécurité internes : liste (nom, taille, date) et lecture, pour revenir en arrière.
        @JavascriptInterface fun backupList(): String {
            val arr = org.json.JSONArray()
            File(filesDir, "backups").listFiles()?.filter { it.isFile && !it.name.endsWith(".tmp") }?.sortedByDescending { it.lastModified() }?.forEach {
                arr.put(org.json.JSONObject().put("name", it.name).put("size", it.length()).put("date", it.lastModified()))
            }
            return arr.toString()
        }
        @JavascriptInterface fun backupRead(name: String): String {
            val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
            return DurableStore.read(File(File(filesDir, "backups"), safe)) ?: ""
        }

        @JavascriptInterface fun saveFile(name: String, text: String) = saveExport(name, text)
        // Boîtiers à imprimer (STL dans un ZIP) : Téléchargements, ou partage (Drive, mail, Quick Share…) vers le PC.
        @JavascriptInterface fun appVersion(): String = version
        @JavascriptInterface fun updateCheck() = updater.check()
        @JavascriptInterface fun fwNotes(tag: String) = updater.fwNotes(tag)
        @JavascriptInterface fun updateDownload(url: String) = updater.download(url)
        @JavascriptInterface fun updateCancel() = updater.cancel()
        @JavascriptInterface fun updateInstall() { ui.post { updater.install() } }
        @JavascriptInterface fun updateReady(): String = updater.ready()
        @JavascriptInterface fun updateBusy(): Boolean = updater.busy
        @JavascriptInterface fun saveBox(name: String) { if (name in BOXES) saveAsset("boitiers/$name.zip", "application/zip") }
        @JavascriptInterface fun shareBox(name: String) { if (name in BOXES) shareAsset("boitiers/$name.zip", "application/zip") }
    }

    private fun setFullscreen(on: Boolean) {
        ui.post {
            val c = WindowInsetsControllerCompat(window, window.decorView)
            if (on) {
                c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                c.hide(WindowInsetsCompat.Type.systemBars())
            } else c.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun shareImage(b64: String, rawName: String) {
        Thread {
            try {
                val name = rawName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "chrono-fpv.png" }
                val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
                val dir = File(cacheDir, "exports").apply { mkdirs() }
                val f = File(dir, name).apply { writeBytes(bytes) }
                val uri: Uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                send.clipData = ClipData.newRawUri(name, uri)
                ui.post { startActivity(Intent.createChooser(send, tr("Partager le résumé", "Share the summary"))) }
            } catch (e: Exception) {
                toast(tr("Partage impossible : ${e.message}", "Couldn't share: ${e.message}"))
            }
        }.start()
    }

    private val BOXES = setOf("boitier-waveshare-seule", "boitier-2-cartes")
    private val REQ_BACKUP_SAVE = 4201
    private val REQ_BACKUP_OPEN = 4202
    private val REQ_NOTIF = 4203

    /** Partage un fichier des assets avec une autre appli (copie temporaire dans le cache). */
    // ---- sauvegarde complète ------------------------------------------------------------------------
    private var pendingSave: String? = null
    @Volatile private var pickedText: String? = null
    private fun backupEvent(o: org.json.JSONObject) = runJs("window.C5X && C5X.backupEvent && C5X.backupEvent(" + o + ")")

    private fun backupSaveAs(rawName: String, text: String) {
        pendingSave = text
        val name = rawName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "chrono-fpv-sauvegarde.json" }
        val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name)
        try { @Suppress("DEPRECATION") startActivityForResult(i, REQ_BACKUP_SAVE) }
        catch (e: Exception) { pendingSave = null; backupEvent(org.json.JSONObject().put("t", "saved").put("ok", false).put("msg", tr("pas de sélecteur de fichiers : ${e.message}", "no file picker: ${e.message}"))) }
    }
    private fun backupSaved(uri: Uri?) {
        val text = pendingSave; pendingSave = null
        if (uri == null || text == null) { backupEvent(org.json.JSONObject().put("t", "saved").put("ok", false).put("cancel", true)); return }
        Thread {
            try {
                contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray(Charsets.UTF_8)) }
                // relecture : le fichier écrit doit être identique (support plein, Drive hors ligne…)
                val back = contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) }
                val ok = back == text
                Diag.log("Sauvegarde complète : ${text.length} caractères, relecture ${if (ok) "OK" else "différente"}")
                backupEvent(org.json.JSONObject().put("t", "saved").put("ok", ok).put("msg", if (ok) "" else tr("le fichier relu ne correspond pas", "the file read back doesn't match")))
            } catch (e: Exception) {
                backupEvent(org.json.JSONObject().put("t", "saved").put("ok", false).put("msg", e.message ?: tr("erreur d'écriture", "write error")))
            }
        }.start()
    }
    private fun backupOpen() {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        try { @Suppress("DEPRECATION") startActivityForResult(i, REQ_BACKUP_OPEN) }
        catch (e: Exception) { backupEvent(org.json.JSONObject().put("t", "picked").put("ok", false).put("msg", e.message ?: "")) }
    }
    private fun backupOpened(uri: Uri?) {
        if (uri == null) { backupEvent(org.json.JSONObject().put("t", "picked").put("ok", false).put("cancel", true)); return }
        Thread {
            try {
                val bytes = contentResolver.openInputStream(uri)?.use { s ->
                    val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(65536); var n: Int
                    while (s.read(buf).also { n = it } > 0) { out.write(buf, 0, n); if (out.size() > 64 shl 20) throw java.io.IOException(tr("fichier trop gros (> 64 Mo)", "file too big (> 64 MB)")) }
                    out.toByteArray()
                } ?: throw java.io.IOException(tr("lecture impossible", "can't read it"))
                pickedText = bytes.toString(Charsets.UTF_8)
                backupEvent(org.json.JSONObject().put("t", "picked").put("ok", true).put("size", bytes.size))
            } catch (e: Exception) {
                backupEvent(org.json.JSONObject().put("t", "picked").put("ok", false).put("msg", e.message ?: tr("erreur de lecture", "read error")))
            }
        }.start()
    }
    private fun shareText(rawName: String, text: String) {
        Thread {
            try {
                val name = rawName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "chrono-fpv-sauvegarde.json" }
                val dir = File(cacheDir, "exports").apply { mkdirs() }
                val f = File(dir, name).apply { writeText(text, Charsets.UTF_8) }
                val uri: Uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                val send = Intent(Intent.ACTION_SEND).setType("application/json").putExtra(Intent.EXTRA_STREAM, uri)
                    .putExtra(Intent.EXTRA_SUBJECT, name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                ui.post { startActivity(Intent.createChooser(send, if (name.contains("-vol-")) tr("Envoyer le signal du vol", "Send the flight signal") else tr("Envoyer la sauvegarde", "Send the backup"))) }
            } catch (e: Exception) { toast(tr("Partage impossible : ${e.message}", "Couldn't share: ${e.message}")) }
        }.start()
    }

    private fun shareAsset(path: String, mime: String) {
        Thread {
            try {
                val name = path.substringAfterLast('/')
                val dir = File(cacheDir, "exports").apply { mkdirs() }
                val f = File(dir, name).apply { writeBytes(assets.open(path).use { it.readBytes() }) }
                val uri: Uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
                    .putExtra(Intent.EXTRA_SUBJECT, name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                ui.post { startActivity(Intent.createChooser(send, name)) }
            } catch (e: Exception) {
                toast(tr("Partage impossible : ${e.message}", "Couldn't share: ${e.message}"))
            }
        }.start()
    }

    /** Copie un fichier des assets dans Téléchargements (Android 10+) ou le partage. */
    private fun saveAsset(path: String, mime: String) {
        val name = path.substringAfterLast('/')
        Thread {
            try {
                val bytes = assets.open(path).use { it.readBytes() }
                if (Build.VERSION.SDK_INT >= 29) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, name)
                        put(MediaStore.Downloads.MIME_TYPE, mime)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("MediaStore")
                    contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
                    toast(tr("Enregistré dans Téléchargements : $name", "Saved in Downloads: $name"))
                } else {
                    val dir = File(cacheDir, "exports").apply { mkdirs() }
                    val f = File(dir, name).apply { writeBytes(bytes) }
                    val uri: Uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                    val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    ui.post { startActivity(Intent.createChooser(send, name)) }
                }
            } catch (e: Exception) {
                toast(tr("Enregistrement impossible : ${e.message}", "Couldn't save: ${e.message}"))
            }
        }.start()
    }

    // ---- export CSV ----------------------------------------------------------------------------
    private fun saveExport(rawName: String, text: String) {
        val name = rawName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "laps.csv" }
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, "text/csv")
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("MediaStore")
                contentResolver.openOutputStream(uri)!!.use { it.write(text.toByteArray()) }
                toast(tr("Tours enregistrés dans Téléchargements : $name", "Laps saved in Downloads: $name"))
            } else {
                val dir = File(cacheDir, "exports").apply { mkdirs() }
                val f = File(dir, name).apply { writeText(text) }
                val uri: Uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                val send = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                ui.post { startActivity(Intent.createChooser(send, tr("Enregistrer les tours", "Save the laps"))) }
            }
            Diag.log("Export CSV : $name")
        } catch (e: Exception) {
            Diag.log("Export CSV impossible : ${e.message}")
            toast(tr("Export impossible : ${e.message}", "Couldn't export: ${e.message}"))
        }
    }

    // ---- écran de diagnostic USB --------------------------------------------------------------------
    private fun diagButton(): View = TextView(this).apply {
        text = "USB ⓘ"
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(dp(12), dp(6), dp(12), dp(6))
        background = GradientDrawable().apply { cornerRadius = dp(16).toFloat(); setColor(Color.argb(170, 40, 44, 52)) }
        alpha = 0.85f
        setOnClickListener { showDiag() }
        contentDescription = tr("Diagnostic USB", "USB diagnostic")
    }

    private fun buildDiagPanel(): View {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#F2111317"))
            setPadding(dp(12), dp(12), dp(12), dp(12))
            isClickable = true
        }
        box.addView(TextView(this).apply {
            text = tr("Diagnostic USB", "USB diagnostic")
            setTextColor(Color.WHITE); textSize = 20f; setTypeface(typeface, Typeface.BOLD)
        })
        box.addView(TextView(this).apply {
            text = tr("Fais une capture de cet écran (ou « Copier ») si le récepteur ne se connecte pas.\nFPVGate C5MK © Louis Hitchcock · CC BY-NC-SA 4.0 · appli non officielle, usage personnel.",
                "Take a screenshot of this screen (or “Copy”) if the receiver won't connect. The report itself is in French, for support.\nFPVGate C5MK © Louis Hitchcock · CC BY-NC-SA 4.0 · unofficial app, personal use.")
            setTextColor(Color.parseColor("#9AA3AF")); textSize = 12f
            setPadding(0, dp(4), 0, dp(8))
        })
        diagText = TextView(this).apply {
            setTextColor(Color.parseColor("#E5E7EB")); textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextIsSelectable(true)
        }
        box.addView(ScrollView(this).apply { addView(diagText) }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(8), 0, 0) }
        fun btn(label: String, action: () -> Unit) = Button(this).apply {
            text = label; isAllCaps = false; setOnClickListener { action() }
        }.also { row.addView(it, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)) }
        btn(tr("Copier", "Copy")) {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Diagnostic FPVGate", Diag.report(version)))
            toast(tr("Rapport copié", "Report copied"))
        }
        btn(tr("Rechercher", "Search")) { usb.checkDevices(askPermission = true); diagText.text = Diag.report(version) }
        btn(tr("Envoyer status", "Send status")) { usb.sendStatus() }
        btn(tr("Fermer", "Close")) { hideDiag() }
        box.addView(row)
        return box
    }

    private fun showDiag() {
        usb.checkDevices(askPermission = false)
        diagPanel.visibility = View.VISIBLE
        ui.removeCallbacks(refresher)
        ui.post(refresher)
    }

    private fun hideDiag() {
        diagPanel.visibility = View.GONE
        ui.removeCallbacks(refresher)
    }
}
