package xyz.fpvgate.c5timer

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque
import java.util.UUID

/**
 * Bluetooth Low Energy link to the 2-board box: a XIAO ESP32-S3 running the Chrono FPV
 * Bluetooth bridge (Nordic UART Service), which passes the C5's frames through.
 *
 * Same calls as [UsbBridge] (requestDevice, getDevices, open, read, write, close): to the page
 * the box looks like the C5 on USB (same frames, same commands), so the timer itself doesn't
 * change. The box chosen once is remembered and reconnects by itself.
 */
@SuppressLint("MissingPermission")
class BleBridge(
    private val act: Activity,
    private val js: (String) -> Unit,
    private val toast: (String) -> Unit,
) {
    companion object {
        val NUS: UUID = UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e")
        val NUS_RX: UUID = UUID.fromString("6e400002-b5a3-f393-e0a9-e50e24dcca9e")   // phone -> box
        val NUS_TX: UUID = UUID.fromString("6e400003-b5a3-f393-e0a9-e50e24dcca9e")   // box -> phone
        val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
        const val REQ_PERMS = 4301
        const val REQ_ENABLE = 4302
        private const val PREFS = "ble"
        private const val KEY_ADDR = "addr"
        private const val KEY_NAME = "name"
        private const val SCAN_MS = 5000L
        private const val PROBE_MS = 5000L
        private const val CONNECT_MS = 12000L
        private const val RX_CAP = 1 shl 20
    }

    private val main = Handler(Looper.getMainLooper())
    private val mgr = act.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager?
    private val adapter: BluetoothAdapter? get() = mgr?.adapter
    private val prefs = act.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private var gatt: BluetoothGatt? = null
    private var rxChar: BluetoothGattCharacteristic? = null
    @Volatile private var isOpen = false
    private var mtu = 23
    private val rx = ByteArrayOutputStream()
    private val rxLock = Object()
    private val txQueue = ArrayDeque<ByteArray>()
    private var writing = false
    private var openId = -1
    private var userClosed = false
    private var lost = 0

    private var pendingAfterPerms: (() -> Unit)? = null

    // ---- permissions and Bluetooth on --------------------------------------------------------
    private fun neededPerms(): Array<String> =
        if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)

    fun hasPerms(): Boolean = neededPerms().all { act.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    private fun withReady(onFail: (String) -> Unit, then: () -> Unit) {
        if (adapter == null) { onFail("Ce téléphone n'a pas de Bluetooth"); return }
        if (!hasPerms()) {
            pendingAfterPerms = { if (hasPerms()) withReady(onFail, then) else onFail("Autorisation Bluetooth refusée") }
            act.requestPermissions(neededPerms(), REQ_PERMS)
            return
        }
        if (adapter?.isEnabled != true) {
            pendingAfterPerms = { if (adapter?.isEnabled == true) then() else onFail("Bluetooth désactivé") }
            try { act.startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), REQ_ENABLE) }
            catch (e: Exception) { pendingAfterPerms = null; onFail("Active le Bluetooth du téléphone") }
            return
        }
        then()
    }

    /** From MainActivity.onRequestPermissionsResult / onActivityResult. */
    fun onPermissionsResult() { val p = pendingAfterPerms; pendingAfterPerms = null; p?.invoke() }

    // ---- JS -> native ---------------------------------------------------------------------------
    private fun resolve(id: Int, json: String?) =
        js("window.__c5native&&__c5native.resolve($id," + (if (json == null) "null" else JSONObject.quote(json)) + ")")
    private fun reject(id: Int, name: String, msg: String) =
        js("window.__c5native&&__c5native.reject($id," + JSONObject.quote(name) + "," + JSONObject.quote(msg) + ")")
    private fun event(type: String, json: String?) =
        js("window.__c5native&&__c5native.event(" + JSONObject.quote(type) + "," + (if (json == null) "null" else JSONObject.quote(json)) + ")")

    private fun deviceJson(addr: String, name: String) = JSONObject().apply {
        put("vendorId", UsbBridge.VID); put("productId", UsbBridge.PID)
        put("productName", "Bluetooth $name"); put("manufacturerName", "Chrono FPV")
        put("serialNumber", addr); put("transport", "ble")
    }

    fun remembered(): String? = prefs.getString(KEY_ADDR, null)
    fun rememberedName(): String = prefs.getString(KEY_NAME, "") ?: ""
    fun forget() { close(); prefs.edit().clear().apply() }

    /** Scan for boxes and let the user pick one (a list even with a single box: never a stranger's by surprise). */
    fun requestDevice(id: Int) = main.post {
        withReady({ msg -> toast(msg); reject(id, "NotFoundError", msg) }) {
            val sc = adapter?.bluetoothLeScanner
            if (sc == null) { reject(id, "NotFoundError", "Bluetooth indisponible"); return@withReady }
            val found = LinkedHashMap<String, Pair<String, Int>>()
            val names = ArrayList<String>()
            val list = android.widget.ArrayAdapter<String>(act, android.R.layout.simple_list_item_1, names)
            var done = false
            val cb = object : ScanCallback() {
                override fun onScanResult(type: Int, r: ScanResult) {
                    val a = r.device.address
                    val n = r.scanRecord?.deviceName ?: try { r.device.name } catch (_: SecurityException) { null } ?: "Chrono FPV"
                    found[a] = n to r.rssi
                    main.post {
                        names.clear(); found.forEach { (_, v) -> names.add("${v.first}   (${v.second} dBm)") }
                        list.notifyDataSetChanged()
                    }
                }
            }
            val dlg = AlertDialog.Builder(act)
                .setTitle("Recherche du boîtier Bluetooth…")
                .setAdapter(list) { _, which ->
                    done = true
                    try { sc.stopScan(cb) } catch (_: Exception) {}
                    val (addr, v) = found.entries.elementAt(which).let { it.key to it.value }
                    prefs.edit().putString(KEY_ADDR, addr).putString(KEY_NAME, v.first).apply()
                    Diag.log("Bluetooth : boîtier choisi ${v.first} ($addr)")
                    resolve(id, deviceJson(addr, v.first).toString())
                }
                .setNegativeButton("Annuler") { _, _ -> }
                .setOnDismissListener {
                    if (!done) { try { sc.stopScan(cb) } catch (_: Exception) {}; reject(id, "NotFoundError", "Aucun boîtier choisi") }
                }
                .create()   // (pas de setMessage : il cacherait la liste)
            dlg.show()
            toast("Allume le boîtier (batterie) et garde-le près du téléphone")
            val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(NUS)).build()
            val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
            try { sc.startScan(listOf(filter), settings, cb) } catch (e: Exception) { dlg.dismiss(); return@withReady }
            main.postDelayed({
                try { sc.stopScan(cb) } catch (_: Exception) {}
                if (!done && dlg.isShowing) dlg.setTitle(if (found.isEmpty()) "Aucun boîtier trouvé : allumé ? firmware Bluetooth sur la XIAO ?" else "Choisis ton boîtier")
            }, SCAN_MS)
        }
    }

    /**
     * Is a box (XIAO ESP32-S3 with the Bluetooth bridge) switched on and in range? Short scan for the
     * bridge's service, without a list. Answers once through window.__c5bleProbe(json):
     * {"ok":true,"name":…} on the first box heard, {"ok":false,"why":"none"} after [PROBE_MS],
     * or {"ok":false,"why":"error","msg":…} (no Bluetooth, permission refused, Bluetooth off).
     * Used before switching to Bluetooth mode (1.1.1).
     */
    private var probeCb: ScanCallback? = null
    fun probe() = main.post {
        var answered = false
        fun answer(o: JSONObject) {
            if (answered) return
            answered = true
            probeCb?.let { c -> try { adapter?.bluetoothLeScanner?.stopScan(c) } catch (_: Exception) {} }
            probeCb = null
            js("window.__c5bleProbe&&__c5bleProbe(" + JSONObject.quote(o.toString()) + ")")
        }
        withReady({ msg -> answer(JSONObject().put("ok", false).put("why", "error").put("msg", msg)) }) {
            val sc = adapter?.bluetoothLeScanner
            if (sc == null) { answer(JSONObject().put("ok", false).put("why", "error").put("msg", "Bluetooth indisponible")); return@withReady }
            probeCb?.let { c -> try { sc.stopScan(c) } catch (_: Exception) {} }
            val cb = object : ScanCallback() {
                override fun onScanResult(type: Int, r: ScanResult) {
                    val n = r.scanRecord?.deviceName ?: try { r.device.name } catch (_: SecurityException) { null } ?: "Chrono FPV"
                    main.post { answer(JSONObject().put("ok", true).put("name", n).put("addr", r.device.address)) }
                }
                override fun onScanFailed(errorCode: Int) {
                    main.post { answer(JSONObject().put("ok", false).put("why", "error").put("msg", "Recherche Bluetooth impossible ($errorCode)")) }
                }
            }
            probeCb = cb
            val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(NUS)).build()
            val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
            try { sc.startScan(listOf(filter), settings, cb) }
            catch (e: Exception) { answer(JSONObject().put("ok", false).put("why", "error").put("msg", "Recherche Bluetooth impossible")); return@withReady }
            main.postDelayed({ answer(JSONObject().put("ok", false).put("why", "none")) }, PROBE_MS)
        }
    }

    fun getDevices(): String {
        val a = remembered() ?: return "[]"
        if (!hasPerms() || adapter?.isEnabled != true) return "[]"
        return JSONArray().put(deviceJson(a, rememberedName())).toString()
    }

    /** Connect, raise the MTU, subscribe to the box's notifications; then the page sees an open "USB" port. */
    fun open(id: Int) = main.post {
        val addr = remembered()
        if (addr == null) { reject(id, "NotFoundError", "Aucun boîtier choisi"); return@post }
        withReady({ msg -> reject(id, "NetworkError", msg) }) {
            closeInternal()
            userClosed = false
            openId = id
            synchronized(rxLock) { rx.reset() }
            Diag.openState = "Bluetooth : connexion…"
            val dev: BluetoothDevice = try { adapter!!.getRemoteDevice(addr) } catch (e: Exception) { failOpen("adresse invalide"); return@withReady }
            gatt = if (Build.VERSION.SDK_INT >= 26) dev.connectGatt(act, false, cb, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_2M_MASK)
                   else dev.connectGatt(act, false, cb, BluetoothDevice.TRANSPORT_LE)
            main.postDelayed({ if (openId == id && !isOpen) failOpen("boîtier introuvable (allumé ? à portée ?)") }, CONNECT_MS)
        }
    }

    private fun failOpen(why: String) {
        val id = openId; openId = -1
        Diag.log("Bluetooth : échec ($why)")
        Diag.openState = "Bluetooth : échec ($why)"
        closeInternal()
        if (id >= 0) reject(id, "NetworkError", why)
    }

    private val cb = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, state: Int) = main.post {
            if (g != gatt) return@post
            if (state == BluetoothProfile.STATE_CONNECTED) {
                Diag.log("Bluetooth : connecté, MTU…")
                if (!g.requestMtu(247)) g.discoverServices()
            } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                if (openId >= 0) { failOpen("connexion refusée ($status)"); return@post }
                val was = isOpen
                closeInternal()
                if (was) {
                    Diag.log("Bluetooth : boîtier perdu ($status)")
                    event("disconnect", null)
                    if (!userClosed) retry()
                }
            }
        }.let { }

        override fun onMtuChanged(g: BluetoothGatt, m: Int, status: Int) = main.post {
            if (g != gatt) return@post
            if (status == BluetoothGatt.GATT_SUCCESS) mtu = m
            g.discoverServices()
        }.let { }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) = main.post {
            if (g != gatt) return@post
            val s = g.getService(NUS)
            val tx = s?.getCharacteristic(NUS_TX)
            rxChar = s?.getCharacteristic(NUS_RX)
            if (tx == null || rxChar == null) { failOpen("ce n'est pas un boîtier Chrono FPV"); return@post }
            g.setCharacteristicNotification(tx, true)
            val d = tx.getDescriptor(CCCD)
            if (d == null) { ready(g); return@post }
            val ok = if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothGatt.GATT_SUCCESS
                     else @Suppress("DEPRECATION") run { d.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE; g.writeDescriptor(d) }
            if (!ok) failOpen("abonnement impossible")
        }.let { }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = main.post {
            if (g != gatt) return@post
            if (status != BluetoothGatt.GATT_SUCCESS) { failOpen("abonnement refusé ($status)"); return@post }
            ready(g)
        }.let { }

        @Deprecated("API < 33")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION") onData(c.value)
        }
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) = onData(value)

        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) = main.post {
            writing = false
            pump()
        }.let { }
    }

    private fun ready(g: BluetoothGatt) {
        g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH)
        isOpen = true
        lost = 0
        val id = openId; openId = -1
        Diag.openState = "Bluetooth : ouvert (MTU $mtu)"
        Diag.log("Bluetooth : prêt (MTU $mtu)")
        // Same shape as a USB CDC device: the page looks for a data interface with two bulk endpoints.
        val ep = { dir: String -> JSONObject().put("endpointNumber", 1).put("direction", dir).put("type", "bulk").put("packetSize", 64) }
        val itfs = JSONArray()
            .put(JSONObject().put("interfaceNumber", 0).put("alternates", JSONArray().put(JSONObject()
                .put("interfaceClass", 2).put("interfaceSubclass", 2).put("interfaceProtocol", 0).put("endpoints", JSONArray()))))
            .put(JSONObject().put("interfaceNumber", 1).put("alternates", JSONArray().put(JSONObject()
                .put("interfaceClass", 10).put("interfaceSubclass", 0).put("interfaceProtocol", 0)
                .put("endpoints", JSONArray().put(ep("in")).put(ep("out"))))))
        if (id >= 0) resolve(id, JSONObject().put("configuration", JSONObject().put("configurationValue", 1).put("interfaces", itfs)).toString())
    }

    /** After a loss: tell the page to try again a few times (it reconnects quietly when the box is back). */
    private fun retry() {
        if (lost++ >= 20) return
        main.postDelayed({
            if (!isOpen && !userClosed && remembered() != null) event("connect", deviceJson(remembered()!!, rememberedName()).toString())
        }, if (lost < 3) 1500L else 5000L)
    }

    private fun onData(v: ByteArray?) {
        if (v == null || v.isEmpty()) return
        Diag.bytesRx += v.size; Diag.reads++; Diag.lastRxAt = System.currentTimeMillis()
        try { Diag.feed(v, v.size) } catch (_: Exception) {}
        synchronized(rxLock) {
            if (rx.size() + v.size > RX_CAP) { rx.reset(); Diag.overflows++ }
            rx.write(v)
        }
    }

    fun read(): String {
        synchronized(rxLock) {
            if (rx.size() > 0) {
                val bytes = rx.toByteArray(); rx.reset()
                return Base64.encodeToString(bytes, Base64.NO_WRAP)
            }
        }
        return if (isOpen) "" else "!"
    }

    fun write(b64: String): Int {
        if (!isOpen) return -1
        val bytes = Base64.decode(b64, Base64.DEFAULT)
        Diag.bytesTx += bytes.size
        val line = String(bytes, Charsets.UTF_8).trim()
        if (line.length < 80) Diag.log("Envoyé (Bluetooth) : \"$line\"")
        main.post {
            val chunk = (mtu - 3).coerceIn(20, 244)
            var i = 0
            while (i < bytes.size) { val n = minOf(chunk, bytes.size - i); txQueue.add(bytes.copyOfRange(i, i + n)); i += n }
            pump()
        }
        return bytes.size
    }

    private fun pump() {
        if (writing || !isOpen) return
        val g = gatt ?: return
        val c = rxChar ?: return
        val b = txQueue.poll() ?: return
        writing = true
        val ok = if (Build.VERSION.SDK_INT >= 33)
            g.writeCharacteristic(c, b, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothGatt.GATT_SUCCESS
        else @Suppress("DEPRECATION") run { c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT; c.value = b; g.writeCharacteristic(c) }
        if (!ok) { writing = false; txQueue.addFirst(b); main.postDelayed({ pump() }, 20) }
    }

    fun close() = main.post { userClosed = true; closeInternal() }

    private fun closeInternal() {
        isOpen = false
        writing = false
        txQueue.clear()
        rxChar = null
        gatt?.let { try { it.disconnect() } catch (_: Exception) {}; try { it.close() } catch (_: Exception) {} }
        gatt = null
    }
}
