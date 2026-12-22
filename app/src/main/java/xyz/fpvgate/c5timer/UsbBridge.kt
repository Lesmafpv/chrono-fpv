package xyz.fpvgate.c5timer

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/**
 * Pont USB natif pour le récepteur C5MK (CDC-ACM, 303A:1001).
 * Exposé à la page sous le nom `C5Native` ; le shim JS en fait un faux navigator.usb.
 */
class UsbBridge(
    private val ctx: Context,
    private val js: (String) -> Unit,
    private val toast: (String) -> Unit,
    private val active: () -> Boolean = { true },   // faux en mode Bluetooth
) {
    companion object {
        const val VID = 0x303A
        const val PID = 0x1001
        private const val ACTION_PERM = "xyz.fpvgate.c5timer.USB_PERMISSION"
        private const val RX_CAP = 1 shl 20
    }

    private val usb = ctx.getSystemService(Context.USB_SERVICE) as UsbManager
    private val worker = Executors.newSingleThreadExecutor()

    private var device: UsbDevice? = null
    private var conn: UsbDeviceConnection? = null
    private var claimed = ArrayList<UsbInterface>()
    private var epIn: UsbEndpoint? = null
    private var epOut: UsbEndpoint? = null
    @Volatile private var isOpen = false
    @Volatile private var readerRunning = false
    private var reader: Thread? = null
    private val rx = ByteArrayOutputStream()
    private val rxLock = Object()

    private val waitingPermission = ArrayList<Int>()   // ids JS de requestDevice en attente
    private var permissionInFlight = false

    /** Mise à jour de firmware en cours : le port est laissé au flasheur, la page ne peut pas le rouvrir. */
    @Volatile var suspended = false; private set

    fun suspendForFlash() { suspended = true; closeInternal("mise à jour de firmware") }

    fun resumeAfterFlash() {
        suspended = false
        val d = findDevice() ?: return
        if (!usb.hasPermission(d)) requestPermission(d)
        else if (!isOpen) event("connect", deviceJson(d).toString())
    }

    // ---- récepteurs système -----------------------------------------------------------------
    private val permReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            if (i.action != ACTION_PERM) return
            permissionInFlight = false
            val d = findDevice()
            val ok = d != null && usb.hasPermission(d)
            Diag.permission = if (ok) "accordée" else "refusée"
            Diag.log("Permission USB " + (if (ok) "accordée" else "refusée"))
            val ids = ArrayList(waitingPermission); waitingPermission.clear()
            if (ok) {
                val info = deviceJson(d!!).toString()
                ids.forEach { resolve(it, info) }
                if (ids.isEmpty()) event("connect", info)   // la page se connecte toute seule
            } else {
                ids.forEach { reject(it, "NotAllowedError", tr("Permission USB refusée", "USB permission refused")) }
                toast(tr("Permission USB refusée", "USB permission refused"))
            }
        }
    }

    private val plugReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val d = deviceFrom(i) ?: return
            if (d.vendorId != VID || d.productId != PID) return
            when (i.action) {
                UsbManager.ACTION_USB_DEVICE_ATTACHED -> onAttached(d)
                UsbManager.ACTION_USB_DEVICE_DETACHED -> onDetached(d)
            }
        }
    }

    fun register() {
        ContextCompat.registerReceiver(ctx, permReceiver, IntentFilter(ACTION_PERM), ContextCompat.RECEIVER_NOT_EXPORTED)
        val f = IntentFilter().apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        ContextCompat.registerReceiver(ctx, plugReceiver, f, ContextCompat.RECEIVER_EXPORTED)
    }

    fun shutdown() {
        try { ctx.unregisterReceiver(permReceiver) } catch (_: Exception) {}
        try { ctx.unregisterReceiver(plugReceiver) } catch (_: Exception) {}
        closeInternal("appli fermée")
        worker.shutdownNow()
    }

    @Suppress("DEPRECATION")
    fun deviceFrom(i: Intent): UsbDevice? =
        if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
        else i.getParcelableExtra(UsbManager.EXTRA_DEVICE)

    private fun findDevice(): UsbDevice? =
        usb.deviceList.values.firstOrNull { it.vendorId == VID && it.productId == PID }

    /** Au démarrage / retour dans l'appli : état du récepteur, demande de permission si besoin. */
    fun checkDevices(askPermission: Boolean) {
        val d = findDevice()
        if (d == null) {
            if (!isOpen) { Diag.deviceSeen = "non (aucun 303A:1001 branché)"; Diag.permission = "—" }
            Diag.log("Liste USB : " + usb.deviceList.values.joinToString { "%04X:%04X".format(it.vendorId, it.productId) }.ifEmpty { "vide" })
            return
        }
        describe(d)
        if (!usb.hasPermission(d) && askPermission) requestPermission(d)
    }

    fun onAttached(d: UsbDevice) {
        if (suspended) return
        Diag.log("Récepteur branché")
        describe(d)
        if (usb.hasPermission(d)) {
            if (!isOpen) event("connect", deviceJson(d).toString())
        } else requestPermission(d)
    }

    private fun onDetached(d: UsbDevice) {
        if (suspended) return
        Diag.log("Récepteur débranché")
        Diag.deviceSeen = "non (débranché)"
        closeInternal("débranché")
        // En mode Bluetooth, la page prenait ce débranchement pour celui de son récepteur et coupait la liaison
        // Bluetooth sans la rétablir (AN-19).
        if (active()) event("disconnect", deviceJson(d).toString())
        else Diag.log("Mode Bluetooth : débranchement USB ignoré, liaison gardée")
    }

    private fun describe(d: UsbDevice) {
        val name = listOfNotNull(d.manufacturerName, d.productName).joinToString(" ").ifEmpty { "?" }
        Diag.deviceSeen = "oui · %04X:%04X · %s · %s".format(d.vendorId, d.productId, name, d.deviceName)
        Diag.permission = if (usb.hasPermission(d)) "accordée" else "pas encore accordée"
        val sb = StringBuilder()
        for (k in 0 until d.interfaceCount) {
            val itf = d.getInterface(k)
            sb.append("\n   #").append(itf.id).append(" classe 0x%02X".format(itf.interfaceClass))
            when (itf.interfaceClass) {
                UsbConstants.USB_CLASS_COMM -> sb.append(" (CDC contrôle)")
                UsbConstants.USB_CLASS_CDC_DATA -> sb.append(" (CDC données)")
                UsbConstants.USB_CLASS_VENDOR_SPEC -> sb.append(" (JTAG)")
            }
            for (e in 0 until itf.endpointCount) {
                val ep = itf.getEndpoint(e)
                sb.append(" · EP 0x%02X %s %s".format(ep.address,
                    if (ep.direction == UsbConstants.USB_DIR_IN) "IN" else "OUT",
                    when (ep.type) { UsbConstants.USB_ENDPOINT_XFER_BULK -> "bulk"; UsbConstants.USB_ENDPOINT_XFER_INT -> "int"; else -> "?" }))
            }
        }
        Diag.interfaces = if (d.interfaceCount == 0) "aucune" else d.interfaceCount.toString() + sb
    }

    private fun requestPermission(d: UsbDevice) {
        if (permissionInFlight) return
        permissionInFlight = true
        Diag.log("Demande de permission USB")
        val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val pi = PendingIntent.getBroadcast(ctx, 0, Intent(ACTION_PERM).setPackage(ctx.packageName), flags)
        usb.requestPermission(d, pi)
    }

    private fun deviceJson(d: UsbDevice) = JSONObject().apply {
        put("vendorId", d.vendorId); put("productId", d.productId)
        put("productName", d.productName ?: "ESP32-C5")
        put("manufacturerName", d.manufacturerName ?: "Espressif")
        put("serialNumber", try { d.serialNumber ?: "" } catch (_: SecurityException) { "" })
    }

    // ---- appels JS -> natif ---------------------------------------------------------------------
    private fun resolve(id: Int, json: String?) =
        js("window.__c5native&&__c5native.resolve($id," + (if (json == null) "null" else JSONObject.quote(json)) + ")")

    private fun reject(id: Int, name: String, msg: String) =
        js("window.__c5native&&__c5native.reject($id," + JSONObject.quote(name) + "," + JSONObject.quote(msg) + ")")

    private fun event(type: String, json: String?) =
        js("window.__c5native&&__c5native.event(" + JSONObject.quote(type) + "," + (if (json == null) "null" else JSONObject.quote(json)) + ")")

    @JavascriptInterface
    fun requestDevice(id: Int) {
        if (suspended) { reject(id, "NetworkError", tr("mise à jour de firmware en cours", "firmware update in progress")); return }
        val d = findDevice()
        if (d == null) {
            Diag.log("Connecter : aucun récepteur 303A:1001 trouvé")
            checkDevices(false)
            toast(tr("Aucun récepteur C5 détecté. Vérifie le câble OTG.", "No C5 receiver found. Check the OTG cable."))
            reject(id, "NotFoundError", tr("Aucun récepteur", "No receiver"))
            return
        }
        describe(d)
        if (usb.hasPermission(d)) { resolve(id, deviceJson(d).toString()); return }
        waitingPermission.add(id)
        requestPermission(d)
    }

    @JavascriptInterface
    fun getDevices(): String {
        val d = findDevice() ?: return "[]"
        return if (usb.hasPermission(d)) JSONArray().put(deviceJson(d)).toString() else "[]"
    }

    @JavascriptInterface
    fun open(id: Int) {
        worker.execute {
            try {
                if (suspended) throw IllegalStateException(tr("mise à jour de firmware en cours", "firmware update in progress"))
                resolve(id, openInternal().toString())
            } catch (e: Exception) {
                Diag.openState = "échec : " + e.message
                Diag.log("Ouverture impossible : " + e.message)
                closeInternal(null)
                reject(id, "NetworkError", e.message ?: tr("erreur", "error"))
            }
        }
    }

    private fun openInternal(): JSONObject {
        closeInternal(null)
        val d = findDevice() ?: throw IllegalStateException(tr("récepteur absent", "receiver not found"))
        describe(d)
        if (!usb.hasPermission(d)) throw IllegalStateException(tr("permission USB non accordée", "USB permission not granted"))
        val c = usb.openDevice(d) ?: throw IllegalStateException(tr("openDevice a renvoyé null (utilisé par une autre appli ?)", "openDevice returned null (used by another app?)"))
        var ctrl: UsbInterface? = null
        var data: UsbInterface? = null
        var inEp: UsbEndpoint? = null
        var outEp: UsbEndpoint? = null
        for (k in 0 until d.interfaceCount) {
            val itf = d.getInterface(k)
            if (itf.interfaceClass == UsbConstants.USB_CLASS_COMM && ctrl == null) ctrl = itf
            if (itf.interfaceClass == UsbConstants.USB_CLASS_CDC_DATA && data == null) {
                for (e in 0 until itf.endpointCount) {
                    val ep = itf.getEndpoint(e)
                    if (ep.type != UsbConstants.USB_ENDPOINT_XFER_BULK) continue
                    if (ep.direction == UsbConstants.USB_DIR_IN) inEp = ep else outEp = ep
                }
                if (inEp != null && outEp != null) data = itf else { inEp = null; outEp = null }
            }
        }
        if (data == null) { c.close(); throw IllegalStateException(tr("pas d'interface CDC données (classe 0x0A) avec 2 endpoints bulk", "no CDC data interface (class 0x0A) with 2 bulk endpoints")) }
        claimed = ArrayList()
        if (ctrl != null) { if (c.claimInterface(ctrl, true)) claimed.add(ctrl) else Diag.log("claim interface contrôle #${ctrl.id} refusé") }
        if (!c.claimInterface(data, true)) { c.close(); throw IllegalStateException(tr("claim interface données #${data.id} refusé", "can't claim data interface #${data.id}")) }
        claimed.add(data)
        val ctrlIdx = ctrl?.id ?: 0
        // SET_LINE_CODING : 115200 bauds, 1 stop, pas de parité, 8 bits.
        val coding = byteArrayOf(0x00, 0xC2.toByte(), 0x01, 0x00, 0, 0, 8)
        val r1 = c.controlTransfer(0x21, 0x20, 0, ctrlIdx, coding, coding.size, 1000)
        // SET_CONTROL_LINE_STATE : DTR et RTS bas, sinon l'ESP32-C5 redémarre.
        val r2 = c.controlTransfer(0x21, 0x22, 0, ctrlIdx, null, 0, 1000)
        Diag.lineCoding = if (r1 >= 0) "OK ($r1)" else "erreur ($r1)"
        Diag.controlLines = if (r2 >= 0) "OK ($r2)" else "erreur ($r2)"
        conn = c; device = d; epIn = inEp; epOut = outEp
        synchronized(rxLock) { rx.reset() }
        Diag.resetCounters()
        isOpen = true
        Diag.openState = "ouvert · contrôle #${ctrl?.id ?: "-"}, données #${data.id}, IN 0x%02X, OUT 0x%02X".format(inEp!!.address, outEp!!.address)
        Diag.log("Port ouvert (line coding $r1, DTR/RTS $r2)")
        startReader()

        // Configuration au format WebUSB, pour la page.
        val itfs = JSONArray()
        for (k in 0 until d.interfaceCount) {
            val itf = d.getInterface(k)
            if (itf.alternateSetting != 0) continue
            val eps = JSONArray()
            for (e in 0 until itf.endpointCount) {
                val ep = itf.getEndpoint(e)
                eps.put(JSONObject().put("endpointNumber", ep.endpointNumber)
                    .put("direction", if (ep.direction == UsbConstants.USB_DIR_IN) "in" else "out")
                    .put("type", when (ep.type) { UsbConstants.USB_ENDPOINT_XFER_BULK -> "bulk"; UsbConstants.USB_ENDPOINT_XFER_INT -> "interrupt"; else -> "isochronous" }))
            }
            val alt = JSONObject().put("alternateSetting", 0).put("interfaceClass", itf.interfaceClass)
                .put("interfaceSubclass", itf.interfaceSubclass).put("interfaceProtocol", itf.interfaceProtocol).put("endpoints", eps)
            itfs.put(JSONObject().put("interfaceNumber", itf.id).put("alternates", JSONArray().put(alt)))
        }
        return JSONObject().put("configuration", JSONObject().put("configurationValue", 1).put("interfaces", itfs))
    }

    private fun startReader() {
        readerRunning = true
        val c = conn!!; val ep = epIn!!
        reader = Thread({
            val buf = ByteArray(16384)
            var misses = 0
            while (readerRunning) {
                val n = c.bulkTransfer(ep, buf, buf.size, 200)
                if (n > 0) {
                    misses = 0
                    Diag.bytesRx += n; Diag.reads++; Diag.lastRxAt = System.currentTimeMillis()
                    if (Diag.bytesRx == n.toLong()) Diag.log("Premiers octets reçus ($n)")
                    try { Diag.feed(buf, n) } catch (_: Exception) {}
                    synchronized(rxLock) {
                        if (rx.size() + n > RX_CAP) { rx.reset(); Diag.overflows++ }
                        rx.write(buf, 0, n)
                    }
                } else if (++misses % 10 == 0) {
                    // délai dépassé ou erreur : le récepteur est-il toujours là ?
                    if (findDevice() == null) { Diag.log("Lecture : récepteur disparu"); isOpen = false; break }
                }
            }
        }, "c5-usb-reader").apply { isDaemon = true; start() }
    }

    @JavascriptInterface
    fun read(): String {
        synchronized(rxLock) {
            if (rx.size() > 0) {
                val bytes = rx.toByteArray(); rx.reset()
                return Base64.encodeToString(bytes, Base64.NO_WRAP)
            }
        }
        return if (isOpen) "" else "!"
    }

    @JavascriptInterface
    fun write(b64: String): Int {
        val c = conn ?: return -1
        val ep = epOut ?: return -1
        if (!isOpen) return -1
        val bytes = Base64.decode(b64, Base64.DEFAULT)
        val n = c.bulkTransfer(ep, bytes, bytes.size, 1000)
        if (n >= 0) {
            Diag.bytesTx += n
            val line = String(bytes, Charsets.UTF_8).trim()
            if (line.length < 80) Diag.log("Envoyé : \"$line\" ($n octets)")
        } else Diag.log("Écriture USB échouée ($n)")
        return n
    }

    @JavascriptInterface
    fun close() { worker.execute { closeInternal("fermé par la page") } }

    /** Pour l'écran de diagnostic : renvoie la commande status. */
    fun sendStatus() {
        worker.execute {
            if (!isOpen) { toast(tr("Port USB fermé : connecte d'abord le récepteur", "USB port closed: connect the receiver first")); return@execute }
            write(Base64.encodeToString("status\n".toByteArray(), Base64.NO_WRAP))
        }
    }

    @Synchronized private fun closeInternal(why: String?) {
        val wasOpen = isOpen || conn != null
        isOpen = false
        readerRunning = false
        try { reader?.join(500) } catch (_: Exception) {}
        reader = null
        conn?.let { c ->
            claimed.forEach { try { c.releaseInterface(it) } catch (_: Exception) {} }
            try { c.close() } catch (_: Exception) {}
        }
        claimed = ArrayList(); conn = null; epIn = null; epOut = null
        if (wasOpen && why != null) { Diag.openState = "fermé ($why)"; Diag.log("Port fermé : $why") }
    }
}
