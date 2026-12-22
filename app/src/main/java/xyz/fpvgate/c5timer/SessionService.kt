package xyz.fpvgate.c5timer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/**
 * Chrono en arrière-plan (1.1.1) : pendant une session, ce service au premier plan (notification
 * « Chrono en cours ») garde l'appli active quand le pilote passe sur une autre appli (musique,
 * YouTube) ou éteint l'écran. Le processeur reste éveillé (verrou partiel) : la page continue de lire
 * le récepteur, de compter les tours et d'annoncer les temps. Arrêté à la fin de la session.
 * Type « connectedDevice » : l'appli parle au récepteur (USB ou Bluetooth).
 */
class SessionService : Service() {
    companion object {
        private const val CHANNEL = "session"
        private const val NOTIF_ID = 4401
        const val EXTRA_TITLE = "title"
        const val EXTRA_MIC = "mic"
        @Volatile var running = false; private set
        /** Le service en cours a déclaré le micro (écoute possible écran éteint). */
        @Volatile var withMic = false; private set
        @Volatile private var instance: SessionService? = null

        /**
         * 1.0 bêta 4 : après l'arrêt d'une session, le service reste au premier plan (micro compris) pendant
         * l'écoute de « Chrono reprendre ». Seule la notification change : pas de nouveau démarrage du service,
         * qu'Android refuse souvent quand l'appli est en arrière-plan.
         */
        fun setWaiting(waiting: Boolean, title: String) { instance?.let { s -> s.ui(waiting, title) } }

        /** [mic] : commandes vocales actives, le service déclare aussi le micro (Android 14 : écoute en arrière-plan). */
        fun start(ctx: Context, title: String, mic: Boolean = false): Boolean = try {
            val i = Intent(ctx, SessionService::class.java).putExtra(EXTRA_TITLE, title).putExtra(EXTRA_MIC, mic)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
            true
        } catch (e: Exception) { Diag.log("Arrière-plan : démarrage impossible ($e)"); false }

        fun stop(ctx: Context) { try { ctx.stopService(Intent(ctx, SessionService::class.java)) } catch (_: Exception) {} }
    }

    private var wake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val title = intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() } ?: tr("Session en cours", "Session running")
        val n = notification(title)
        try {
            val mic = intent?.getBooleanExtra(EXTRA_MIC, false) == true &&
                checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED
            val type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE or (if (mic && Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0)
            if (Build.VERSION.SDK_INT >= 29) {
                try { startForeground(NOTIF_ID, n, type); withMic = mic }
                catch (e: Exception) {   // micro refusé (appli déjà en arrière-plan) : le chrono, lui, doit continuer
                    if (!mic) throw e
                    Diag.log("Arrière-plan : micro refusé par Android ($e), chrono gardé sans l'écoute")
                    startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); withMic = false
                }
            } else { startForeground(NOTIF_ID, n); withMic = mic }
        } catch (e: Exception) {
            Diag.log("Arrière-plan : service refusé par Android ($e)")
            stopSelf(); return START_NOT_STICKY
        }
        if (wake == null) {
            wake = (getSystemService(Context.POWER_SERVICE) as PowerManager)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ChronoFPV:session").apply {
                    setReferenceCounted(false)
                    acquire(6 * 60 * 60 * 1000L)   // filet de sécurité : 6 h au plus
                }
        }
        if (!running) Diag.log("Arrière-plan : chrono actif ($title)")
        running = true
        instance = this
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}
        wake = null
        if (running) Diag.log("Arrière-plan : fin")
        running = false; withMic = false
        if (instance === this) instance = null
        super.onDestroy()
    }

    override fun onTaskRemoved(rootIntent: Intent?) { stopSelf(); super.onTaskRemoved(rootIntent) }

    private fun ui(waiting: Boolean, title: String) {
        try {
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIF_ID, notification(title, waiting))
        } catch (_: Exception) {}
    }

    private fun notification(title: String, waiting: Boolean = false): Notification {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26)   // (déjà créée : seuls le nom et la description suivent la langue)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, tr("Chrono en cours", "Lap timer running"), NotificationManager.IMPORTANCE_LOW).apply {
                description = tr("Affichée pendant une session : le chrono continue quand tu changes d'appli.", "Shown during a session: the timer keeps running when you switch apps.")
                setShowBadge(false)
            })
        val open = PendingIntent.getActivity(this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setSmallIcon(R.drawable.ic_stat_chrono)
            .setContentTitle(if (waiting) title else tr("Chrono en cours · $title", "Lap timer running · $title"))
            .setContentText(if (waiting) tr("Écoute des commandes vocales (5 min au plus).", "Listening for voice commands (5 min at most).") else tr("Les tours sont comptés même si tu changes d'appli.", "Laps are counted even if you switch apps."))
            .setContentIntent(open)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .build()
    }
}
