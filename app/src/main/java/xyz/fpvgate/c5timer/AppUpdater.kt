package xyz.fpvgate.c5timer

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Mises à jour de l'appli depuis les releases GitHub du projet.
 *
 * - [check] lit la liste des releases (API publique GitHub, sans compte) et la renvoie, allégée,
 *   à la page ; c'est la page (c5-update.js) qui compare les versions et choisit.
 * - [download] télécharge l'APK choisi, uniquement depuis les releases de ce dépôt, puis le
 *   contrôle : même nom de paquet, version plus récente, même certificat de signature que
 *   l'appli installée. Un fichier qui ne passe pas est effacé.
 * - [install] ouvre l'installateur d'Android : l'utilisateur confirme d'un appui (Android
 *   l'exige pour une appli hors magasin). Les données de l'appli sont conservées.
 *
 * Les résultats arrivent dans la page par `C5X.updateEvent({...})`.
 */
class AppUpdater(private val act: Activity, private val emit: (JSONObject) -> Unit) {
    companion object {
        const val REPO = "Lesmafpv/chrono-fpv"
        const val API = "https://api.github.com/repos/$REPO/releases?per_page=15"
        const val DL_PREFIX = "https://github.com/$REPO/releases/download/"
        const val MAX_APK = 64L * 1024 * 1024
    }

    @Volatile var busy = false; private set
    @Volatile private var cancelled = false
    @Volatile private var pendingInstall = false
    private val dir get() = File(act.cacheDir, "updates")
    private val apk get() = File(dir, "chrono-fpv-update.apk")

    private fun http(url: String): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 20000
        c.instanceFollowRedirects = true
        c.setRequestProperty("User-Agent", "ChronoFPV-Android")
        return c
    }

    fun check() {
        Thread {
            val o = JSONObject().put("t", "check")
            try {
                val c = http(API)
                c.setRequestProperty("Accept", "application/vnd.github+json")
                val code = c.responseCode
                if (code != 200) throw Exception("HTTP $code")
                val raw = JSONArray(c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) })
                val out = JSONArray()
                for (i in 0 until raw.length()) {
                    val r = raw.getJSONObject(i)
                    val assets = JSONArray()
                    val ra = r.optJSONArray("assets") ?: JSONArray()
                    for (j in 0 until ra.length()) {
                        val a = ra.getJSONObject(j)
                        assets.put(JSONObject().put("name", a.optString("name")).put("size", a.optLong("size"))
                            .put("url", a.optString("browser_download_url")))
                    }
                    out.put(JSONObject().put("tag", r.optString("tag_name")).put("name", r.optString("name"))
                        .put("prerelease", r.optBoolean("prerelease")).put("draft", r.optBoolean("draft"))
                        .put("body", r.optString("body").take(4000)).put("published", r.optString("published_at"))
                        .put("assets", assets))
                }
                o.put("ok", true).put("releases", out)
            } catch (e: Exception) {
                o.put("ok", false).put("msg", e.message ?: e.javaClass.simpleName)
            }
            emit(o)
        }.start()
    }

    /**
     * 1.0 bêta 4 : notes d'une version du firmware FPVGate C5MK publiée par Louis Hitchcock (GitHub, lecture
     * publique), pour la fenêtre « nouveau firmware » du démarrage. Rien n'est téléchargé d'autre.
     */
    fun fwNotes(tag: String) {
        if (!Regex("^v?[0-9A-Za-z._-]{1,32}$").matches(tag)) { emit(JSONObject().put("t", "fwnotes").put("tag", tag).put("ok", false)); return }
        Thread {
            val o = JSONObject().put("t", "fwnotes").put("tag", tag)
            try {
                val c = http("https://api.github.com/repos/LouisHitchcock/FPVGateC5MK/releases/tags/$tag")
                c.setRequestProperty("Accept", "application/vnd.github+json")
                if (c.responseCode != 200) throw Exception("HTTP ${c.responseCode}")
                val r = JSONObject(c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) })
                o.put("ok", true).put("name", r.optString("name")).put("body", r.optString("body").take(6000))
                    .put("published", r.optString("published_at")).put("url", r.optString("html_url"))
            } catch (e: Exception) {
                o.put("ok", false).put("msg", e.message ?: e.javaClass.simpleName)
            }
            emit(o)
        }.start()
    }

    fun download(url: String) {
        if (busy) return
        if (!url.startsWith(DL_PREFIX) || !url.endsWith(".apk", ignoreCase = true)) {
            emit(JSONObject().put("t", "error").put("code", "url")); return
        }
        busy = true; cancelled = false
        Thread {
            try {
                dir.mkdirs(); apk.delete()
                val part = File(dir, "download.part").apply { delete() }
                val c = http(url)
                if (c.responseCode != 200) throw Exception("HTTP ${c.responseCode}")
                val total = c.contentLengthLong
                if (total > MAX_APK) throw Exception(tr("fichier trop gros", "file too big"))
                var done = 0L; var last = 0L
                c.inputStream.use { inp ->
                    part.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            if (cancelled) throw InterruptedException()
                            val n = inp.read(buf); if (n < 0) break
                            out.write(buf, 0, n); done += n
                            if (done > MAX_APK) throw Exception(tr("fichier trop gros", "file too big"))
                            val now = System.currentTimeMillis()
                            if (now - last > 200) { last = now; emit(JSONObject().put("t", "progress").put("done", done).put("total", total)) }
                        }
                        out.fd.sync()
                    }
                }
                if (total > 0 && done != total) throw Exception(tr("téléchargement incomplet", "incomplete download"))
                val err = verify(part)
                if (err != null) { part.delete(); emit(JSONObject().put("t", "error").put("code", err)); return@Thread }
                part.renameTo(apk)
                val info = archiveInfo(apk)
                emit(JSONObject().put("t", "ready").put("version", info?.versionName ?: ""))
            } catch (e: InterruptedException) {
                File(dir, "download.part").delete()
                emit(JSONObject().put("t", "error").put("code", "cancel"))
            } catch (e: Exception) {
                File(dir, "download.part").delete()
                emit(JSONObject().put("t", "error").put("code", "network").put("msg", e.message ?: ""))
            } finally { busy = false }
        }.start()
    }

    fun cancel() { cancelled = true }

    @Suppress("DEPRECATION")
    private fun archiveInfo(f: File): PackageInfo? {
        val pm = act.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        return pm.getPackageArchiveInfo(f.path, flags)
    }

    @Suppress("DEPRECATION")
    private fun certs(p: PackageInfo?): Set<String> {
        if (p == null) return emptySet()
        val sigs = if (Build.VERSION.SDK_INT >= 28) {
            val si = p.signingInfo ?: return emptySet()
            if (si.hasMultipleSigners()) si.apkContentsSigners else si.signingCertificateHistory
        } else p.signatures
        val md = MessageDigest.getInstance("SHA-256")
        return (sigs ?: emptyArray()).map { s -> md.digest(s.toByteArray()).joinToString("") { "%02x".format(it) } }.toSet()
    }

    /** null si le fichier peut être installé par-dessus l'appli, sinon un code d'erreur. */
    @Suppress("DEPRECATION")
    private fun verify(f: File): String? {
        val info = archiveInfo(f) ?: return "invalid"
        if (info.packageName != act.packageName) return "package"
        val pm = act.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val mine = pm.getPackageInfo(act.packageName, flags)
        if (PackageInfoCompat.getLongVersionCode(info) <= PackageInfoCompat.getLongVersionCode(mine)) return "older"
        val a = certs(info); val b = certs(mine)
        // Un certificat lisible et différent : refusé. Illisible (quelques appareils) : Android
        // refusera de toute façon une mise à jour signée par une autre clé.
        if (a.isNotEmpty() && b.isNotEmpty() && a.intersect(b).isEmpty()) return "signature"
        return null
    }

    fun canInstall(): Boolean = Build.VERSION.SDK_INT < 26 || act.packageManager.canRequestPackageInstalls()

    fun install() {
        if (!apk.exists()) { emit(JSONObject().put("t", "error").put("code", "missing")); return }
        if (!canInstall()) {
            pendingInstall = true
            emit(JSONObject().put("t", "permission"))
            try {
                act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.packageName)))
            } catch (e: Exception) { emit(JSONObject().put("t", "error").put("code", "settings")) }
            return
        }
        pendingInstall = false
        try {
            val uri = FileProvider.getUriForFile(act, act.packageName + ".files", apk)
            val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            act.startActivity(i)
            emit(JSONObject().put("t", "installing"))
        } catch (e: Exception) {
            emit(JSONObject().put("t", "error").put("code", "install").put("msg", e.message ?: ""))
        }
    }

    /** Au retour des réglages Android : relance l'installation si l'autorisation vient d'être donnée. */
    fun onResume() {
        if (pendingInstall && canInstall()) install()
        else if (pendingInstall) { pendingInstall = false; emit(JSONObject().put("t", "denied")) }
    }

    /** Une mise à jour déjà téléchargée et toujours valable (ex. après fermeture de l'installateur). */
    fun ready(): String {
        if (busy || !apk.exists()) return ""
        if (verify(apk) != null) { apk.delete(); return "" }
        return archiveInfo(apk)?.versionName ?: ""
    }
}
