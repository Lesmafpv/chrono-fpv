package xyz.fpvgate.c5timer

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import androidx.core.content.ContextCompat
import com.hoho.android.usbserial.driver.CdcAcmSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * « Mettre à jour un firmware » : l'utilisateur choisit un .bin dans le téléphone,
 * puis la carte USB ; on l'écrit avec le chargeur ROM de l'ESP32 (EspRomFlasher).
 * Les firmwares ne sont pas dans l'APK.
 */
class FirmwareFlasher(
    private val act: Activity,
    private val usbBridge: UsbBridge,
    private val js: (String) -> Unit,
) {
    companion object {
        const val REQ_PICK = 4101
        private const val ACTION_PERM = "xyz.fpvgate.c5timer.FLASH_USB_PERMISSION"
        private const val MAX_FILE = 16 shl 20
        private const val API = "https://api.fpvgate.xyz"
    }

    private val usb = act.getSystemService(Context.USB_SERVICE) as UsbManager
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var image: ByteArray? = null
    @Volatile private var imageName = ""

    /** Jeu de fichiers à écrire chacun à son adresse (paquet officiel : bootloader, partitions, ota_data, firmware). */
    class Part(val name: String, val offset: Int, val data: ByteArray)
    @Volatile private var parts: List<Part>? = null
    @Volatile var busy = false; private set
    @Volatile private var current: EspRomFlasher? = null
    @Volatile private var cancelReq = false
    @Volatile private var permLatch: CountDownLatch? = null

    private val permReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { if (i.action == ACTION_PERM) permLatch?.countDown() }
    }

    fun register() {
        ContextCompat.registerReceiver(act, permReceiver, IntentFilter(ACTION_PERM), ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    fun shutdown() {
        current?.cancelled = true
        try { act.unregisterReceiver(permReceiver) } catch (_: Exception) {}
        worker.shutdown()
    }

    private val prober by lazy {
        UsbSerialProber(UsbSerialProber.getDefaultProbeTable().apply {
            addProduct(UsbBridge.VID, UsbBridge.PID, CdcAcmSerialDriver::class.java)   // USB natif ESP32 (C3/S3/C5/C6)
        })
    }

    private fun ev(o: JSONObject) = js("window.C5Flash&&C5Flash._ev(" + JSONObject.quote(o.toString()) + ")")
    private fun log(msg: String) { Diag.log("Firmware : $msg"); ev(JSONObject().put("t", "log").put("m", msg)) }

    // ---- cartes USB -------------------------------------------------------------------------------
    private fun kind(d: UsbDevice): String = when {
        d.vendorId == UsbBridge.VID && d.productId == UsbBridge.PID -> "esp-usb"
        d.vendorId == UsbBridge.VID -> "esp-other"
        prober.probeDevice(d) != null -> "uart"
        else -> "other"
    }

    fun devicesJson(): String {
        val a = JSONArray()
        usb.deviceList.values.sortedBy { it.deviceName }.forEach { d ->
            val k = kind(d)
            if (k == "other") return@forEach
            a.put(JSONObject().put("id", d.deviceId).put("vid", d.vendorId).put("pid", d.productId)
                .put("name", listOfNotNull(d.manufacturerName, d.productName).joinToString(" ").ifEmpty { "USB %04X:%04X".format(d.vendorId, d.productId) })
                .put("kind", k)
                .put("serial", try { d.serialNumber ?: "" } catch (_: SecurityException) { "" }))
        }
        return a.toString()
    }

    // ---- fichier ------------------------------------------------------------------------------------
    fun pickFile() {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        act.startActivityForResult(i, REQ_PICK)
    }

    fun onPicked(uri: Uri?) {
        if (uri == null) { ev(JSONObject().put("t", "file").put("cancel", true)); return }
        worker.execute {
            try {
                var name = uri.lastPathSegment ?: "firmware.bin"
                act.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst()) c.getString(0)?.let { name = it }
                }
                val bytes = act.contentResolver.openInputStream(uri)?.use { readAll(it) } ?: throw IOException(tr("lecture impossible", "can't read it"))
                setImage(name, bytes, false)
            } catch (e: Exception) {
                image = null
                ev(JSONObject().put("t", "file").put("error", e.message ?: tr("erreur", "error")))
            }
        }
    }

    private fun readAll(s: java.io.InputStream): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val b = ByteArray(65536)
        while (true) {
            val n = s.read(b); if (n < 0) break
            out.write(b, 0, n)
            if (out.size() > MAX_FILE) throw IOException(tr("fichier trop gros (plus de 16 Mo)", "file too big (over 16 MB)"))
        }
        return out.toByteArray()
    }

    private fun setImage(name: String, bytes: ByteArray, bundled: Boolean) {
        if (bytes.isEmpty()) throw IOException(tr("fichier vide", "empty file"))
        image = bytes; imageName = name; imageBundled = bundled; parts = null; apiMeta = null
        Diag.log("Firmware : ${if (bundled) "intégré" else "fichier"} « $name » (${bytes.size} octets)")
        ev(describeFile(0))
    }

    // ---- firmwares intégrés à l'APK (assets/firmwares) ---------------------------------------------
    @Volatile private var imageBundled = false

    fun bundledJson(): String = try {
        JSONArray(act.assets.open("firmwares/index.json").use { String(it.readBytes(), Charsets.UTF_8) }).toString()
    } catch (_: Exception) { "[]" }

    fun loadBundled(file: String) {
        worker.execute {
            try {
                val idx = JSONArray(act.assets.open("firmwares/index.json").use { String(it.readBytes(), Charsets.UTF_8) })
                val entry = (0 until idx.length()).map { idx.getJSONObject(it) }.firstOrNull { it.optString("file") == file }
                    ?: throw IOException(tr("firmware inconnu", "unknown firmware"))
                val ps = entry.optJSONArray("parts")
                if (ps != null) {   // paquet en plusieurs fichiers
                    val list = (0 until ps.length()).map { i ->
                        val o = ps.getJSONObject(i)
                        val f = o.getString("file")
                        if (f.contains("..")) throw IOException(tr("nom invalide", "invalid name"))
                        Part(f.substringAfterLast('/'), Integer.decode(o.getString("offset")), act.assets.open("firmwares/$f").use { readAll(it) })
                    }.sortedBy { it.offset }
                    val main = list.maxByOrNull { it.data.size }!!
                    image = main.data; imageName = file; imageBundled = true; parts = list; apiMeta = null
                    Diag.log("Firmware : paquet intégré « $file » (${list.size} fichiers)")
                    ev(describeFile(0))
                    return@execute
                }
                if (file.contains('/') || !file.endsWith(".bin")) throw IOException(tr("nom invalide", "invalid name"))
                val bytes = act.assets.open("firmwares/$file").use { readAll(it) }
                setImage(file, bytes, true)
            } catch (e: Exception) {
                image = null
                ev(JSONObject().put("t", "file").put("error", e.message ?: tr("erreur", "error")))
            }
        }
    }

    // ---- API firmware FPVGate (https://fpvgate.xyz/firmware/API.md) ----------------------------------
    // Les firmwares officiels ne sont plus dans l'APK (demande de Louis Hitchcock) : la liste vient de
    // l'API, chaque fichier est téléchargé avec la clé de l'appli, vérifié (SHA-256 de l'index) avant
    // l'écriture, et gardé dans le téléphone pour pouvoir reflasher sans réseau au terrain.
    @Volatile var apiKey: String = BuildConfig.FPVGATE_API_KEY
    private val apiDir get() = File(act.filesDir, "fwcache/c5mk")
    private val idxFile get() = File(apiDir, "index.json")
    @Volatile private var apiMeta: Pair<String, String>? = null   // (version, carte) du paquet chargé

    private fun appVersion(): String = try { act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: "" } catch (_: Exception) { "" }
    private fun q(v: String) = URLEncoder.encode(v, "UTF-8")
    private fun sha256(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }
    private fun safe(n: String) = n.isNotEmpty() && n.length <= 64 && n.all { it.isLetterOrDigit() || it in "._-" } && !n.startsWith(".")

    private fun http(url: String, key: Boolean): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 20000
        c.setRequestProperty("User-Agent", "ChronoFPV-Android/" + appVersion())
        if (key && apiKey.isNotBlank()) c.setRequestProperty("X-API-Key", apiKey.trim())
        return c
    }

    /** Marque, pour chaque carte de chaque version, si tous ses fichiers sont déjà dans le téléphone. */
    private fun annotate(idx: JSONObject): JSONObject {
        val vs = idx.optJSONObject("versions") ?: return idx
        vs.keys().forEach { v ->
            val bs = vs.getJSONObject(v).optJSONObject("boards") ?: return@forEach
            bs.keys().forEach { b ->
                val ps = bs.getJSONObject(b).optJSONArray("parts") ?: JSONArray()
                val ok = ps.length() > 0 && (0 until ps.length()).all { i ->
                    val p = ps.getJSONObject(i); val f = File(apiDir, "$v/$b/" + p.optString("file"))
                    safe(v) && safe(b) && safe(p.optString("file")) && f.isFile && f.length() == p.optLong("size", -1)
                }
                bs.getJSONObject(b).put("cached", ok)
            }
        }
        return idx
    }

    /** Liste des versions (index de l'API) ; hors ligne, la dernière liste reçue. Réponse par événement « api ». */
    fun apiIndex() {
        Thread {
            val o = JSONObject().put("t", "api").put("hasKey", apiKey.isNotBlank())
            try {
                val c = http("$API/firmware/c5mk?src=${q(BuildConfig.FPVGATE_API_SRC)}&cv=${q(appVersion())}", false)
                val code = c.responseCode
                if (code != 200) throw IOException("HTTP $code")
                val txt = c.inputStream.use { String(readAll(it), Charsets.UTF_8) }
                val idx = JSONObject(txt)
                if (idx.optInt("schema", 0) != 1) throw IOException(tr("format d'index inconnu (schema ${idx.optInt("schema")})", "unknown index format (schema ${idx.optInt("schema")})"))
                apiDir.mkdirs(); idxFile.writeText(txt)
                ev(o.put("ok", true).put("offline", false).put("index", annotate(idx)))
            } catch (e: Exception) {
                Diag.log("Firmware API : index indisponible (${e.message})")
                try {
                    val idx = JSONObject(idxFile.readText())
                    ev(o.put("ok", true).put("offline", true).put("index", annotate(idx)))
                } catch (_: Exception) {
                    ev(o.put("ok", false).put("error", e.message ?: tr("réseau indisponible", "network unavailable")))
                }
            }
        }.start()
    }

    /** Charge (télécharge si besoin) le paquet d'une carte pour une version de l'index. */
    fun apiLoad(version: String, board: String) {
        worker.execute {
            try {
                if (!safe(version) || !safe(board)) throw IOException(tr("nom invalide", "invalid name"))
                val idx = JSONObject(idxFile.readText())
                val bd = idx.getJSONObject("versions").getJSONObject(version).getJSONObject("boards").getJSONObject(board)
                val ps = bd.getJSONArray("parts")
                val total = (0 until ps.length()).sumOf { ps.getJSONObject(it).optLong("size", 0) }.coerceAtLeast(1)
                var done = 0L
                val list = (0 until ps.length()).map { i ->
                    val p = ps.getJSONObject(i)
                    val name = p.getString("file"); val want = p.getString("sha256").lowercase()
                    if (!safe(name)) throw IOException(tr("nom de fichier invalide", "invalid file name"))
                    val f = File(apiDir, "$version/$board/$name")
                    var data: ByteArray? = if (f.isFile) f.readBytes() else null
                    if (data != null && sha256(data) != want) { f.delete(); data = null }   // cache abîmé ou périmé
                    if (data == null) {
                        if (apiKey.isBlank()) throw EspRomFlasher.FlashError(tr("clé API FPVGate manquante : saisis-la dans Réglages › Matériel et firmware, ou connecte-toi une fois avec une version de l'appli qui l'inclut.", "FPVGate API key missing: enter it in the firmware update screen, or use a version of the app that includes it."))
                        val base = p.optString("url").ifEmpty { "$API/dl/c5mk/$version/$board/$name" }
                        val url = base + (if (base.contains('?')) "&" else "?") + "src=${q(BuildConfig.FPVGATE_API_SRC)}&cv=${q(appVersion())}"
                        val c = http(url, true)
                        when (val code = c.responseCode) {
                            200 -> {}
                            401 -> throw EspRomFlasher.FlashError(tr("clé API manquante (401)", "API key missing (401)"))
                            403 -> throw EspRomFlasher.FlashError(tr("clé API refusée par le serveur (403)", "API key refused by the server (403)"))
                            404 -> throw EspRomFlasher.FlashError(tr("fichier introuvable sur le serveur (404)", "file not found on the server (404)"))
                            502, 503 -> throw EspRomFlasher.FlashError(tr("serveur FPVGate momentanément indisponible ($code), réessaie dans un instant", "FPVGate server temporarily unavailable ($code), try again in a moment"))
                            else -> throw EspRomFlasher.FlashError(tr("téléchargement refusé (HTTP $code)", "download refused (HTTP $code)"))
                        }
                        val out = java.io.ByteArrayOutputStream(p.optInt("size", 1 shl 16))
                        c.inputStream.use { ins ->
                            val buf = ByteArray(16384); var n: Int; var last = 0L
                            while (ins.read(buf).also { n = it } >= 0) {
                                out.write(buf, 0, n)
                                val now = System.currentTimeMillis()
                                if (now - last > 150) { last = now; ev(JSONObject().put("t", "dl").put("file", name).put("p", ((done + out.size()).toDouble() / total).coerceAtMost(1.0))) }
                                if (out.size() > MAX_FILE) throw IOException(tr("fichier trop gros", "file too big"))
                            }
                        }
                        val got = out.toByteArray()
                        if (sha256(got) != want) throw EspRomFlasher.FlashError(tr("$name : empreinte SHA-256 différente de l'index. Fichier refusé, rien n'est écrit.", "$name: SHA-256 differs from the index. File refused, nothing is written."))
                        f.parentFile?.mkdirs()
                        val tmp = File(f.path + ".part"); tmp.writeBytes(got); tmp.renameTo(f)
                        data = got
                        log(tr("$name téléchargé et vérifié (SHA-256)", "$name downloaded and checked (SHA-256)"))
                    }
                    done += data.size
                    Part(name, p.getInt("offset"), data)
                }.sortedBy { it.offset }
                val main = list.maxByOrNull { it.data.size }!!
                image = main.data; imageBundled = true; parts = list
                imageName = "FPVGate C5MK $version · " + bd.optString("name", board)
                apiMeta = version to board
                Diag.log("Firmware : paquet API « $version / $board » (${list.size} fichiers)")
                ev(describeFile(0))
            } catch (e: Exception) {
                image = null; parts = null; apiMeta = null
                ev(JSONObject().put("t", "file").put("error", e.message ?: tr("erreur", "error")))
            }
        }
    }

    /** Signalement facultatif des flashs (API › track) : jamais bloquant, abandonné en cas d'échec. */
    private fun track(event: String, err: String? = null) {
        val m = apiMeta ?: return
        Thread {
            try {
                val body = JSONObject().put("event", event).put("board", m.second).put("version", m.first)
                    .put("event_data", JSONObject().put("source", BuildConfig.FPVGATE_API_SRC).put("cv", appVersion()))
                if (err != null) body.put("error_message", err.take(120))
                val c = http("$API/track?src=${q(BuildConfig.FPVGATE_API_SRC)}", true)
                c.requestMethod = "POST"; c.doOutput = true; c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(body.toString().toByteArray()) }
                c.responseCode; c.disconnect()
            } catch (_: Exception) {}
        }.start()
    }

    /** Puce et taille de flash d'un jeu de fichiers : lues dans l'en-tête du bootloader. */
    private fun partsInfo(list: List<Part>): EspRomFlasher.Companion.ImageInfo {
        for (p in list) {
            val i = EspRomFlasher.inspectImage(p.data, p.offset)
            if (i.chipId != null && p.offset < 0x8000) return i
        }
        return EspRomFlasher.Companion.ImageInfo(list.firstNotNullOfOrNull { EspRomFlasher.inspectImage(it.data, it.offset).chipId }, -1, null, false)
    }

    private fun describeFile(offset: Int): JSONObject {
        val img = image ?: return JSONObject().put("t", "file").put("error", tr("aucun fichier", "no file"))
        parts?.let { list ->
            val info = partsInfo(list)
            val a = JSONArray()
            list.forEach { a.put(JSONObject().put("name", it.name).put("offset", "0x%X".format(it.offset)).put("size", it.data.size)) }
            return JSONObject().put("t", "file").put("name", imageName).put("size", list.sumOf { it.data.size }).put("bundled", true)
                .put("md5", EspRomFlasher.md5Hex(img)).put("multi", true).put("parts", a).put("api", apiMeta != null)
                .put("chip", info.chipId ?: JSONObject.NULL).put("chipName", if (info.chipId == null) "" else EspRomFlasher.chipName(info.chipId))
                .put("complete", true).put("flashMB", (info.flashSizeBytes ?: 0) shr 20)
        }
        val info = EspRomFlasher.inspectImage(img, offset)
        return JSONObject().put("t", "file").put("name", imageName).put("size", img.size).put("bundled", imageBundled)
            .put("md5", EspRomFlasher.md5Hex(img))
            .put("chip", info.chipId ?: JSONObject.NULL).put("chipName", if (info.chipId == null) "" else EspRomFlasher.chipName(info.chipId))
            .put("complete", info.complete).put("flashMB", (info.flashSizeBytes ?: 0) shr 20)
    }

    fun fileInfo(offset: Int): String = describeFile(offset).toString()

    // ---- flashage ------------------------------------------------------------------------------------
    fun cancel() {
        cancelReq = true
        current?.cancelled = true
        permLatch?.countDown()   // n'attend plus la réponse à la demande d'autorisation USB
    }
    /** Annulation demandée avant que l'outil de flash existe (préparation, autorisation). */
    private fun checkCancelled() { if (cancelReq) throw EspRomFlasher.FlashError(EspRomFlasher.CANCELLED_BEFORE) }

    /**
     * Restart on the firmware. ESP32-C5 on its own USB: watchdog reset (a plain RTS pulse can leave it
     * in download mode until it's unplugged), then the RTS pulse as a fallback.
     */
    private fun restart(f: EspRomFlasher, esp: Boolean, chip: Int?) {
        if (esp && chip == 23) {
            try { f.watchdogResetC5(); log(tr("Redémarrage complet (chien de garde)", "Full restart (watchdog)")); return }
            catch (e: Exception) { log(tr("Redémarrage par chien de garde impossible (${e.message}), impulsion RTS", "Watchdog restart failed (${e.message}), RTS pulse")) }
        }
        f.hardReset(esp)
    }

    /**
     * La carte est restée en mode téléchargement (bouton BOOT, ou après une installation) : la redémarre
     * sur son firmware, sans la débrancher. N'écrit rien dans la mémoire flash. Si la puce ne répond pas
     * en mode téléchargement (firmware qui tourne, ou carte muette), rien n'est fait.
     * Réponse : window.C5X.rebootDone({ok, why}).
     */
    fun reboot() {
        fun done(ok: Boolean, why: String) =
            js("window.C5X&&C5X.rebootDone(" + JSONObject.quote(JSONObject().put("ok", ok).put("why", why).toString()) + ")")
        if (busy) { done(false, "busy"); return }
        busy = true
        worker.execute {
            var port: UsbSerialPort? = null
            var ok = false
            var why = "none"
            var suspended = false
            try {
                val d = usb.deviceList.values.firstOrNull { it.vendorId == UsbBridge.VID && it.productId == UsbBridge.PID }
                    ?: throw EspRomFlasher.FlashError("no-board")
                if (!usb.hasPermission(d)) throw EspRomFlasher.FlashError("no-permission")
                usbBridge.suspendForFlash(); suspended = true
                Thread.sleep(300)
                val drv: UsbSerialDriver = prober.probeDevice(d) ?: CdcAcmSerialDriver(d)
                val conn = usb.openDevice(d) ?: throw EspRomFlasher.FlashError("open")
                val p = drv.ports[0]
                p.open(conn)
                p.setParameters(115200, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE)
                port = p
                val io = object : EspRomFlasher.Port {
                    override fun write(data: ByteArray) {
                        try { p.write(data, 1000) } catch (e: IOException) { throw EspRomFlasher.FlashError(tr("écriture USB : ${e.message}", "USB write: ${e.message}")) }
                    }
                    override fun read(buf: ByteArray, timeoutMs: Int): Int =
                        try { maxOf(0, p.read(buf, maxOf(1, timeoutMs))) } catch (e: IOException) { throw EspRomFlasher.FlashError(tr("lecture USB : ${e.message}", "USB read: ${e.message}")) }
                    override fun setDtr(on: Boolean) { try { p.dtr = on } catch (_: Exception) {} }
                    override fun setRts(on: Boolean) { try { p.rts = on } catch (_: Exception) {} }
                }
                val f = EspRomFlasher(io) { m -> Diag.log("Redémarrage carte : $m") }
                if (!f.sync(4)) throw EspRomFlasher.FlashError("no-rom")
                val chip = f.readChipId()
                Diag.log("Redémarrage carte : ${EspRomFlasher.chipName(chip)} en mode téléchargement, redémarrage")
                restart(f, true, chip)
                ok = true
            } catch (e: Exception) {
                why = (e as? EspRomFlasher.FlashError)?.message ?: e.javaClass.simpleName
                Diag.log("Redémarrage carte : $why")
            } finally {
                try { port?.close() } catch (_: Exception) {}
                if (suspended) Thread.sleep(1500)
                busy = false
                if (suspended) usbBridge.resumeAfterFlash()
                done(ok, why)
            }
        }
    }

    fun start(deviceId: Int, offset: Int, force: Boolean) {
        if (busy) return
        val img = image ?: run { ev(JSONObject().put("t", "error").put("m", tr("Choisis d'abord un fichier .bin", "Choose a .bin file first"))); return }
        busy = true
        cancelReq = false
        worker.execute {
            var port: UsbSerialPort? = null
            var esp = false
            try {
                val d = usb.deviceList.values.firstOrNull { it.deviceId == deviceId }
                    ?: throw EspRomFlasher.FlashError(tr("la carte n'est plus branchée", "the board is no longer plugged in"))
                esp = d.vendorId == UsbBridge.VID && d.productId == UsbBridge.PID
                val multi = parts
                val regions: List<Part> = multi ?: listOf(Part(imageName, offset, img))
                val info = if (multi != null) partsInfo(multi) else EspRomFlasher.inspectImage(img, offset)
                if (multi == null && offset % 0x1000 != 0) throw EspRomFlasher.FlashError(tr("l'adresse doit être un multiple de 0x1000", "the address must be a multiple of 0x1000"))
                if (multi == null && !force && offset == 0 && !info.complete)
                    throw EspRomFlasher.FlashError(tr("ce fichier n'est pas une image complète (bootloader + table de partitions). Écrit à 0x0, la carte ne démarrerait plus. Coche « Je sais ce que je fais » pour forcer.", "this file isn't a full image (bootloader + partition table). Written at 0x0, the board would no longer start. Tick “I know what I'm doing” to force it."))

                track("api_flash_started")
                // Libère le port : la page lâche la carte.
                log(tr("Préparation…", "Preparing…"))
                usbBridge.suspendForFlash()
                Thread.sleep(300)
                checkCancelled()

                if (!usb.hasPermission(d)) {
                    log(tr("Autorisation USB demandée…", "Asking for USB permission…"))
                    val latch = CountDownLatch(1); permLatch = latch
                    val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                    usb.requestPermission(d, PendingIntent.getBroadcast(act, 2, Intent(ACTION_PERM).setPackage(act.packageName), flags))
                    latch.await(60, TimeUnit.SECONDS)
                    checkCancelled()
                    if (!usb.hasPermission(d)) throw EspRomFlasher.FlashError(tr("autorisation USB refusée", "USB permission refused"))
                }
                val drv: UsbSerialDriver = prober.probeDevice(d) ?: CdcAcmSerialDriver(d)
                val conn = usb.openDevice(d) ?: throw EspRomFlasher.FlashError(tr("impossible d'ouvrir la carte (utilisée par une autre appli ?)", "can't open the board (used by another app?)"))
                val p = drv.ports[0]
                p.open(conn)
                p.setParameters(115200, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE)
                port = p

                val io = object : EspRomFlasher.Port {
                    override fun write(data: ByteArray) {
                        try { p.write(data, 2000) } catch (e: IOException) { throw EspRomFlasher.FlashError(tr("écriture USB : ${e.message}", "USB write: ${e.message}")) }
                    }
                    override fun read(buf: ByteArray, timeoutMs: Int): Int =
                        try { maxOf(0, p.read(buf, maxOf(1, timeoutMs))) } catch (e: IOException) { throw EspRomFlasher.FlashError(tr("lecture USB : ${e.message}", "USB read: ${e.message}")) }
                    override fun setDtr(on: Boolean) { try { p.dtr = on } catch (_: Exception) {} }
                    override fun setRts(on: Boolean) { try { p.rts = on } catch (_: Exception) {} }
                }
                val f = EspRomFlasher(io, ::log)
                current = f
                f.cancelled = cancelReq
                f.checkCancelled()

                log(tr("Passage en mode téléchargement…", "Switching to download mode…"))
                if (esp) f.resetUsbJtagToBootloader() else f.resetClassicToBootloader()
                var ok = f.sync()
                if (!ok) {   // autre séquence, puis sans reset (BOOT maintenu à la main)
                    if (esp) f.resetClassicToBootloader() else f.resetUsbJtagToBootloader()
                    ok = f.sync()
                }
                if (!ok) ok = f.sync(10)
                if (!ok) throw EspRomFlasher.FlashError(tr("la carte ne répond pas en mode téléchargement. Débranche-la, maintiens le bouton BOOT, rebranche-la, relâche BOOT, puis réessaie.", "the board doesn't answer in download mode. Unplug it, hold the BOOT button, plug it back in, release BOOT, then try again."))

                val chip = f.readChipId()
                log(tr("Puce détectée : ${EspRomFlasher.chipName(chip)}", "Chip found: ${EspRomFlasher.chipName(chip)}"))
                ev(JSONObject().put("t", "chip").put("chip", chip ?: JSONObject.NULL).put("name", EspRomFlasher.chipName(chip)))
                if (chip == null) throw EspRomFlasher.FlashError(tr("puce non reconnue", "unknown chip"))
                if (info.chipId != null && info.chipId != chip)
                    throw EspRomFlasher.FlashError(tr("ce firmware est pour ${EspRomFlasher.chipName(info.chipId)}, la carte est un ${EspRomFlasher.chipName(chip)}. Rien n'a été écrit.", "this firmware is for ${EspRomFlasher.chipName(info.chipId)}, the board is a ${EspRomFlasher.chipName(chip)}. Nothing was written."))

                var flashSize = info.flashSizeBytes ?: (4 shl 20)
                val end = regions.maxOf { it.offset + it.data.size }
                while (flashSize < end) flashSize = flashSize shl 1
                val t0 = System.currentTimeMillis()
                val total = regions.sumOf { it.data.size }.toFloat()
                var done = 0
                var md5 = ""
                regions.forEachIndexed { i, r ->
                    if (regions.size > 1) log(tr("Fichier ${i + 1}/${regions.size} : ${r.name} à 0x%X", "File ${i + 1}/${regions.size}: ${r.name} at 0x%X").format(r.offset))
                    val base = done
                    md5 = f.writeFlash(r.data, r.offset, flashSize, attach = i == 0) { x ->
                        ev(JSONObject().put("t", "progress").put("p", ((base + x * r.data.size) / total).toDouble()))
                    }
                    done += r.data.size
                    log(tr("MD5 vérifié : $md5", "MD5 checked: $md5"))
                }
                log(tr("Redémarrage de la carte…", "Restarting the board…"))
                restart(f, esp, chip)
                val s = (System.currentTimeMillis() - t0) / 1000
                ev(JSONObject().put("t", "done").put("chipName", EspRomFlasher.chipName(chip)).put("secs", s).put("md5", md5))
                track("api_flash_complete")
            } catch (e: Exception) {
                val m = if (e is EspRomFlasher.FlashError) e.message else (e.javaClass.simpleName + " : " + e.message)
                // Annulé avant l'écriture : la carte est peut-être en mode téléchargement, on la relance sur son firmware.
                if (m == EspRomFlasher.CANCELLED_BEFORE) current?.let { f -> try { f.cancelled = false; restart(f, esp, f.chipId ?: if (f.sync(3)) f.readChipId() else null) } catch (_: Exception) {} }
                Diag.log("Firmware : échec : $m")
                track("api_flash_failed", m)
                ev(JSONObject().put("t", "error").put("m", m ?: tr("erreur", "error")))
            } finally {
                try { port?.close() } catch (_: Exception) {}
                current = null
                Thread.sleep(1500)   // la carte redémarre et réapparaît sur l'USB
                busy = false
                usbBridge.resumeAfterFlash()
                ev(JSONObject().put("t", "idle"))
            }
        }
    }
}
