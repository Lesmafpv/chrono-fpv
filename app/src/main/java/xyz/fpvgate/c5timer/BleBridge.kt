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
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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
 *
 * 1.0 RC : MTU remis à 23 à chaque connexion, écritures vérifiées (statut, délai, essais limités,
 * pertes comptées et signalées), erreurs de recherche expliquées, découverte des services vérifiée,
 * reconnexion progressive (jusqu'à 30 min, reprise quand le Bluetooth du téléphone revient) et état
 * du lien lisible par la page ([stateJson]). UUID, protocole NUS et trames inchangés.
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
        const val OTA_ASSET = "firmwares/xiao-s3-pont-ble-v13-app.bin"
        /** Version du pont dans [OTA_ASSET], pour vérifier après le redémarrage que c'est bien elle qui tourne. */
        const val OTA_BRIDGE = 13
        const val OTA_ASSET_C5 = "firmwares/fpvgate-c5mk-1.3.1-bp4-c5zero/firmware.bin"
    }

    private val main = Handler(Looper.getMainLooper())
    private val mgr = act.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager?
    private val adapter: BluetoothAdapter? get() = mgr?.adapter
    private val prefs = act.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private var gatt: BluetoothGatt? = null
    private var rxChar: BluetoothGattCharacteristic? = null
    @Volatile private var isOpen = false
    private var mtu = BleLogic.MTU_DEFAULT
    private val rx = ByteArrayOutputStream()
    private val rxLock = Object()
    private val txQueue = ArrayDeque<OtaLogic.Chunk>()
    private var writing = false
    private var cur: OtaLogic.Chunk? = null      // écriture en cours (renvoyée si le boîtier la refuse)
    private var curTries = 0
    private var busyTries = 0
    private var writeToken = 0
    private var discovering = false
    private var openId = -1
    private var userClosed = false
    private var lost = 0                    // essais de reconnexion depuis la dernière connexion réussie
    private var reconnecting = false
    private var reconnectSince = 0L
    private var nextTryAt = 0L
    private var lastTxFailToast = 0L

    // État du lien pour la page (accueil, Matériel) : idle, scan, connecting, open, reconnecting, btoff, error, lost.
    private var st = "idle"
    private var stMsg = ""
    @Volatile var txFailed = 0L; private set
    @Volatile var txRetried = 0L; private set
    @Volatile var reconnects = 0L; private set

    private var pendingAfterPerms: (() -> Unit)? = null

    // ---- permissions and Bluetooth on --------------------------------------------------------
    private fun neededPerms(): Array<String> =
        if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)

    private fun setState(s: String, msg: String = "") {
        if (s == st && msg == stMsg) return
        st = s; stMsg = msg
        js("window.__c5bleState&&__c5bleState(" + JSONObject.quote(stateJson()) + ")")
    }

    /** État du lien Bluetooth (JSON) : state, msg, name, attempt, nextInMs, mtu, txFailed, txRetried, reconnects. */
    fun stateJson(): String = JSONObject().put("state", st).put("msg", stMsg).put("name", rememberedName())
        .put("attempt", lost).put("nextInMs", if (st == "reconnecting") maxOf(0L, nextTryAt - System.currentTimeMillis()) else 0L)
        .put("mtu", mtu).put("txFailed", txFailed).put("txRetried", txRetried).put("reconnects", reconnects)
        .put("btOn", adapter?.isEnabled == true).toString()

    // Bluetooth du téléphone coupé puis remis : la reconnexion attend son retour au lieu de demander
    // de l'activer à chaque essai, puis repart tout de suite.
    private val btReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1)) {
                BluetoothAdapter.STATE_OFF -> main.post {
                    Diag.log("Bluetooth : désactivé sur le téléphone")
                    if (isOpen || openId >= 0 || reconnecting) {
                        val was = isOpen; val id = openId; openId = -1
                        closeInternal()
                        if (id >= 0) reject(id, "NetworkError", tr("Bluetooth du téléphone désactivé", "The phone's Bluetooth is off"))
                        if (was) emitDisc()
                        if (!userClosed && remembered() != null) { reconnecting = true; retryToken++; if (reconnectSince == 0L) reconnectSince = System.currentTimeMillis() }
                    }
                    if (st != "idle" || reconnecting) setState("btoff", tr("Bluetooth du téléphone désactivé", "The phone's Bluetooth is off"))
                }
                BluetoothAdapter.STATE_ON -> main.post {
                    Diag.log("Bluetooth : réactivé sur le téléphone")
                    if (reconnecting && !userClosed && !isOpen) { lost = 0; reconnectSince = System.currentTimeMillis(); retry(200L) }
                    else if (st == "btoff") setState("idle")
                }
            }
        }
    }
    init {
        try {
            if (Build.VERSION.SDK_INT >= 33) act.registerReceiver(btReceiver, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), Context.RECEIVER_EXPORTED)
            else act.registerReceiver(btReceiver, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED))
        } catch (e: Exception) { Diag.log("Bluetooth : suivi de l'état impossible ($e)") }
    }
    fun destroy() { close(); try { act.unregisterReceiver(btReceiver) } catch (_: Exception) {} }

    /** Bouton « Rechercher maintenant » : nouvel essai tout de suite, compteur remis à zéro. */
    fun retryNow() = main.post {
        if (isOpen || remembered() == null) return@post
        userClosed = false; reconnecting = true; lost = 0; reconnectSince = System.currentTimeMillis()
        retry(0L)
    }

    /**
     * Android 8 à 11 : sans la localisation du téléphone activée, la recherche Bluetooth ne trouve
     * rien, sans erreur (règle d'Android). On le dit au lieu d'afficher « aucun boîtier trouvé ».
     */
    private fun locationBlocksScan(): Boolean {
        if (Build.VERSION.SDK_INT >= 31) return false
        return try {
            if (Build.VERSION.SDK_INT >= 28) (act.getSystemService(Context.LOCATION_SERVICE) as android.location.LocationManager?)?.isLocationEnabled == false
            else @Suppress("DEPRECATION") android.provider.Settings.Secure.getInt(act.contentResolver, android.provider.Settings.Secure.LOCATION_MODE, 1) == 0
        } catch (_: Exception) { false }
    }
    private val LOC_MSG get() = tr("Active la localisation du téléphone : sur Android 11 et moins, elle est nécessaire pour trouver le boîtier en Bluetooth", "Turn on the phone's location: on Android 11 and older it is needed to find the box over Bluetooth")

    /** Autorisation demandée par cette version d'Android : « Appareils à proximité » (12 et plus) ou « Position ». */
    private val permKind get() = if (Build.VERSION.SDK_INT >= 31) "nearby" else "location"
    private val permMsg get() = if (Build.VERSION.SDK_INT >= 31) tr("Autorisation Bluetooth refusée", "Bluetooth permission refused") else tr("Autorisation Position refusée", "Location permission refused")

    fun hasPerms(): Boolean = neededPerms().all { act.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    private fun withReady(onFail: (String) -> Unit, then: () -> Unit) {
        if (adapter == null) { onFail(tr("Ce téléphone n'a pas de Bluetooth", "This phone has no Bluetooth")); return }
        if (!hasPerms()) {
            pendingAfterPerms = { if (hasPerms()) withReady(onFail, then) else { onFail(permMsg); js("window.__c5blePerm&&__c5blePerm(" + JSONObject.quote(permKind) + ")") } }
            act.requestPermissions(neededPerms(), REQ_PERMS)
            return
        }
        if (adapter?.isEnabled != true) {
            pendingAfterPerms = { if (adapter?.isEnabled == true) then() else onFail(tr("Bluetooth désactivé", "Bluetooth is off")) }
            try { act.startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), REQ_ENABLE) }
            catch (e: Exception) { pendingAfterPerms = null; onFail(tr("Active le Bluetooth du téléphone", "Turn on the phone's Bluetooth")) }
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
            if (sc == null) { reject(id, "NotFoundError", tr("Bluetooth indisponible", "Bluetooth unavailable")); return@withReady }
            if (locationBlocksScan()) { toast(LOC_MSG); setState("error", LOC_MSG); reject(id, "NotFoundError", LOC_MSG); return@withReady }
            val found = LinkedHashMap<String, Pair<String, Int>>()
            val names = ArrayList<String>()
            val list = android.widget.ArrayAdapter<String>(act, android.R.layout.simple_list_item_1, names)
            var done = false
            var dlg: AlertDialog? = null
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
                override fun onScanFailed(errorCode: Int) = main.post {
                    val why = BleLogic.scanError(errorCode)
                    Diag.log("Bluetooth : recherche impossible ($errorCode, $why)")
                    setState("error", tr("Recherche Bluetooth impossible : $why", "Bluetooth search failed: $why"))
                    if (!done && dlg?.isShowing == true) dlg?.setTitle(tr("Recherche impossible : $why", "Search failed: $why"))
                    toast(tr("Recherche Bluetooth impossible : $why", "Bluetooth search failed: $why"))
                }.let { }
            }
            dlg = AlertDialog.Builder(act)
                .setTitle(tr("Recherche du boîtier Bluetooth…", "Looking for the Bluetooth box…"))
                .setAdapter(list) { _, which ->
                    done = true
                    try { sc.stopScan(cb) } catch (_: Exception) {}
                    val (addr, v) = found.entries.elementAt(which).let { it.key to it.value }
                    prefs.edit().putString(KEY_ADDR, addr).putString(KEY_NAME, v.first).apply()
                    Diag.log("Bluetooth : boîtier choisi ${v.first} ($addr)")
                    resolve(id, deviceJson(addr, v.first).toString())
                }
                .setNegativeButton(tr("Annuler", "Cancel")) { _, _ -> }
                .setOnDismissListener {
                    if (!done) { done = true; try { sc.stopScan(cb) } catch (_: Exception) {}; if (st == "scan") setState("idle"); reject(id, "NotFoundError", tr("Aucun boîtier choisi", "No box chosen")) }
                }
                .create()   // (pas de setMessage : il cacherait la liste)
            dlg!!.show()
            setState("scan")
            toast(tr("Allume le boîtier (batterie) et garde-le près du téléphone", "Switch on the box (battery) and keep it near the phone"))
            val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(NUS)).build()
            val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
            try { sc.startScan(listOf(filter), settings, cb) } catch (e: Exception) {
                done = true
                Diag.log("Bluetooth : recherche impossible ($e)")
                setState("error", tr("Recherche Bluetooth impossible", "Bluetooth search failed"))
                toast(tr("Recherche Bluetooth impossible : ${e.message ?: e}", "Bluetooth search failed: ${e.message ?: e}"))
                dlg?.dismiss(); reject(id, "NotFoundError", tr("Recherche Bluetooth impossible", "Bluetooth search failed")); return@withReady
            }
            main.postDelayed({
                try { sc.stopScan(cb) } catch (_: Exception) {}
                if (st == "scan") setState("idle")
                if (!done && dlg?.isShowing == true && st != "error")
                    dlg?.setTitle(if (found.isEmpty()) tr("Aucun boîtier trouvé : allumé ? firmware Bluetooth sur la XIAO ?", "No box found: is it on? Bluetooth firmware on the XIAO?") else tr("Choisis ton boîtier", "Choose your box"))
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
        withReady({ msg -> answer(JSONObject().put("ok", false).put("why", "error").put("msg", msg).apply { if (msg == permMsg) put("perm", permKind) }) }) {
            val sc = adapter?.bluetoothLeScanner
            if (sc == null) { answer(JSONObject().put("ok", false).put("why", "error").put("msg", tr("Bluetooth indisponible", "Bluetooth unavailable"))); return@withReady }
            if (locationBlocksScan()) { answer(JSONObject().put("ok", false).put("why", "error").put("msg", LOC_MSG)); return@withReady }
            probeCb?.let { c -> try { sc.stopScan(c) } catch (_: Exception) {} }
            val cb = object : ScanCallback() {
                override fun onScanResult(type: Int, r: ScanResult) {
                    val n = r.scanRecord?.deviceName ?: try { r.device.name } catch (_: SecurityException) { null } ?: "Chrono FPV"
                    main.post { answer(JSONObject().put("ok", true).put("name", n).put("addr", r.device.address)) }
                }
                override fun onScanFailed(errorCode: Int) {
                    main.post { answer(JSONObject().put("ok", false).put("why", "error").put("msg", tr("Recherche Bluetooth impossible : ", "Bluetooth search failed: ") + BleLogic.scanError(errorCode))) }
                }
            }
            probeCb = cb
            val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(NUS)).build()
            val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
            try { sc.startScan(listOf(filter), settings, cb) }
            catch (e: Exception) { answer(JSONObject().put("ok", false).put("why", "error").put("msg", tr("Recherche Bluetooth impossible", "Bluetooth search failed"))); return@withReady }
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
        if (addr == null) { reject(id, "NotFoundError", tr("Aucun boîtier choisi", "No box chosen")); return@post }
        withReady({ msg -> reject(id, "NetworkError", msg) }) {
            closeInternal()
            userClosed = false
            openId = id
            mtu = BleLogic.MTU_DEFAULT   // chaque connexion repart de 23 ; plus grand seulement si la négociation réussit
            synchronized(rxLock) { rx.reset() }
            Diag.openState = "Bluetooth : connexion…"
            if (!reconnecting) setState("connecting")
            val dev: BluetoothDevice = try { adapter!!.getRemoteDevice(addr) } catch (e: Exception) { failOpen(tr("adresse invalide", "invalid address")); return@withReady }
            gatt = if (Build.VERSION.SDK_INT >= 26) dev.connectGatt(act, false, cb, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_2M_MASK)
                   else dev.connectGatt(act, false, cb, BluetoothDevice.TRANSPORT_LE)
            main.postDelayed({ if (openId == id && !isOpen) failOpen(tr("boîtier introuvable (allumé ? à portée ?)", "box not found (on? in range?)")) }, CONNECT_MS)
        }
    }

    private fun failOpen(why: String) {
        val id = openId; openId = -1
        Diag.log("Bluetooth : échec ($why)")
        Diag.openState = "Bluetooth : échec ($why)"
        closeInternal()
        if (id >= 0) reject(id, "NetworkError", why)
        // Boîtier encore éteint ou hors de portée : nouvel essai plus tard, de plus en plus espacé.
        if (!userClosed && remembered() != null && adapter?.isEnabled == true) {
            if (!reconnecting) { reconnecting = true; lost = 0; reconnectSince = System.currentTimeMillis() }
            retry()
        } else if (adapter?.isEnabled != true) setState("btoff", tr("Bluetooth du téléphone désactivé", "The phone's Bluetooth is off"))
        else setState("error", why)
    }

    private fun discover(g: BluetoothGatt) {
        if (discovering) return
        discovering = true
        if (!g.discoverServices()) failOpen(tr("services Bluetooth illisibles", "can't read the Bluetooth services"))
    }

    private val cb = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, state: Int) = main.post {
            if (g != gatt) return@post
            if (state == BluetoothProfile.STATE_CONNECTED) {
                Diag.log("Bluetooth : connecté, MTU…")
                if (!g.requestMtu(BleLogic.MTU_WANTED)) discover(g)
                // Certains téléphones ne répondent jamais à la demande de MTU : on continue avec 23.
                else main.postDelayed({ if (g == gatt && !discovering) { Diag.log("Bluetooth : MTU sans réponse, 23 gardé"); discover(g) } }, 2000L)
            } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                if (openId >= 0) { failOpen(tr("connexion refusée ($status)", "connection refused ($status)")); return@post }
                val was = isOpen
                closeInternal()
                if (was) {
                    Diag.log("Bluetooth : boîtier perdu ($status)")
                    emitDisc()
                    if (!userClosed) { reconnecting = true; lost = 0; reconnectSince = System.currentTimeMillis(); retry() }
                }
            }
        }.let { }

        override fun onMtuChanged(g: BluetoothGatt, m: Int, status: Int) = main.post {
            if (g != gatt) return@post
            mtu = BleLogic.mtuAfter(status, m, BluetoothGatt.GATT_SUCCESS)
            if (status != BluetoothGatt.GATT_SUCCESS) Diag.log("Bluetooth : MTU refusé ($status), 23 gardé")
            discover(g)
        }.let { }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) = main.post {
            if (g != gatt) return@post
            if (status != BluetoothGatt.GATT_SUCCESS) { failOpen(tr("services Bluetooth illisibles ($status)", "can't read the Bluetooth services ($status)")); return@post }
            val s = g.getService(NUS)
            val tx = s?.getCharacteristic(NUS_TX)
            rxChar = s?.getCharacteristic(NUS_RX)
            if (tx == null || rxChar == null) { failOpen(tr("ce n'est pas un boîtier Chrono FPV", "this isn't a Chrono FPV box")); return@post }
            if (!g.setCharacteristicNotification(tx, true)) { failOpen(tr("abonnement impossible", "can't subscribe to the readings")); return@post }
            val d = tx.getDescriptor(CCCD)
            if (d == null) { ready(g); return@post }
            val ok = if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == android.bluetooth.BluetoothStatusCodes.SUCCESS
                     else @Suppress("DEPRECATION") run { d.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE; g.writeDescriptor(d) }
            if (!ok) failOpen(tr("abonnement impossible", "can't subscribe to the readings"))
        }.let { }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = main.post {
            if (g != gatt) return@post
            if (status != BluetoothGatt.GATT_SUCCESS) { failOpen(tr("abonnement refusé ($status)", "subscription refused ($status)")); return@post }
            ready(g)
        }.let { }

        @Deprecated("API < 33")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION") onData(c.value)
        }
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) = onData(value)

        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) = main.post {
            if (g != gatt || !writing) return@post
            writeDone(status == BluetoothGatt.GATT_SUCCESS, "statut $status")
        }.let { }
    }

    private fun ready(g: BluetoothGatt) {
        g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH)
        isOpen = true
        if (reconnecting) { reconnects++; Diag.log("Bluetooth : reconnecté après $lost essai(s)") }
        reconnecting = false; reconnectSince = 0L
        lost = 0
        setState("open")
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

    /**
     * Après une perte ou un essai raté : la page est invitée à rouvrir (elle se reconnecte toute seule
     * quand le boîtier revient). Attentes croissantes (1,5 s … 30 s), abandon après 30 min ; le Bluetooth
     * du téléphone coupé met l'attente en pause jusqu'à son retour.
     */
    private var retryToken = 0
    private fun retry(delay: Long? = null) {
        if (userClosed || isOpen || remembered() == null) return
        if (System.currentTimeMillis() - reconnectSince > BleLogic.RECONNECT_GIVE_UP_MS) {
            reconnecting = false
            Diag.log("Bluetooth : reconnexion abandonnée après $lost essais")
            setState("lost", tr("Boîtier introuvable depuis 30 min", "Box not found for 30 min"))
            return
        }
        lost++
        val wait = delay ?: BleLogic.backoffMs(lost)
        nextTryAt = System.currentTimeMillis() + wait
        setState("reconnecting", tr("essai $lost", "attempt $lost"))
        val tok = ++retryToken
        main.postDelayed({
            if (tok != retryToken || isOpen || userClosed || remembered() == null || openId >= 0) return@postDelayed
            if (adapter?.isEnabled != true) { setState("btoff", tr("Bluetooth du téléphone désactivé", "The phone's Bluetooth is off")); return@postDelayed }
            event("connect", deviceJson(remembered()!!, rememberedName()).toString())
            // La page n'a pas rouvert (connexion fermée par l'utilisateur, autre écran) : on réessaiera.
            main.postDelayed({ if (tok == retryToken && !isOpen && openId < 0 && !userClosed && reconnecting) retry() }, BleBridgeConsts.PAGE_OPEN_MS)
        }, wait)
    }

    private fun onData(v: ByteArray?) {
        if (v == null || v.isEmpty()) return
        if (otaOn) { val c = v.copyOf(); main.post { otaOnData(c) }; return }   // pont v9 : lignes « OTA … » seulement
        Diag.bytesRx += v.size; Diag.reads++; Diag.lastRxAt = System.currentTimeMillis()
        try { Diag.feed(v, v.size) } catch (_: Exception) {}
        synchronized(rxLock) {
            if (rx.size() + v.size > RX_CAP) { rx.reset(); Diag.overflows++ }
            rx.write(v)
        }
    }


    // ---- mise à jour du firmware du pont (XIAO) par Bluetooth, pont v9 ------------------------------
    // Le firmware est dans l'appli (assets/firmwares). Le pont l'écrit dans sa zone inactive et ne la
    // rend active que si l'empreinte SHA-256 est la bonne : sinon (ou liaison coupée) il abandonne et
    // son firmware actuel n'a jamais été touché. Pas de retour arrière automatique après une mise à
    // jour réussie (en cas de souci : USB, l'écriture USB reste inchangée).
    private var otaS: OtaLogic.Session? = null
    private var otaParser = OtaLogic.Parser()
    private var otaTok = 0
    @Volatile private var otaOn = false
    val otaBusy get() = otaOn
    private var otaTarget = "xiao"
    private var otaSlow = false     // un envoi rapide vient d'échouer : le prochain essai confirme chaque morceau
    private var otaT0 = 0L

    fun otaInfo(): String {
        val size = try { act.assets.openFd(OTA_ASSET).use { it.length } } catch (e: Exception) {
            try { act.assets.open(OTA_ASSET).use { it.available().toLong() } } catch (e2: Exception) { -1L } }
        val c5 = try { act.assets.open(OTA_ASSET_C5).use { it.readBytes() } } catch (e: Exception) { null }
        val c5v = c5?.let { OtaLogic.imageVersion(it) }
        return JSONObject().put("available", size > 0).put("sizeKb", (size / 1024).toInt()).put("bridge", OTA_BRIDGE)
            .put("c5", JSONObject().put("available", c5 != null && c5v != null && OtaLogic.check(c5, OtaLogic.MAX_SIZE_C5) == null)
                .put("sizeKb", (c5?.size ?: 0) / 1024).put("version", c5v?.first ?: "").put("board", c5v?.second ?: ""))
            .put("connected", isOpen).put("busy", otaOn).put("mtu", mtu).toString()
    }

    private fun otaEmit(state: String, p: Double, msg: String) =
        js("window.C5Flash&&C5Flash._ota&&C5Flash._ota(" + JSONObject.quote(JSONObject().put("state", state).put("p", p).put("msg", msg).toString()) + ")")

    private fun otaArm(ms: Long, why: String) {
        val t = ++otaTok
        main.postDelayed({ if (t == otaTok && otaOn) otaFail(why) }, ms)
    }

    /** [bridge] : version du pont annoncée par le boîtier (0 : inconnue). Elle décide de la façon d'envoyer. */
    fun otaStart(target: String = "xiao", bridge: Int = 0) = main.post {
        if (otaOn) return@post
        val c5 = target == "c5"
        if (!isOpen || gatt == null) { otaEmit("error", 0.0, tr("Le téléphone n'est pas connecté au boîtier en Bluetooth.", "The phone isn't connected to the box over Bluetooth.")); return@post }
        if (mtu < 100) { otaEmit("error", 0.0, tr("Liaison trop lente (MTU $mtu) : coupe puis rétablis la connexion Bluetooth et recommence.", "Link too slow (MTU $mtu): turn the Bluetooth connection off and on, then try again.")); return@post }
        val data = try { act.assets.open(if (c5) OTA_ASSET_C5 else OTA_ASSET).use { it.readBytes() } } catch (e: Exception) { null }
        if (data == null) { otaEmit("error", 0.0, tr("Le firmware est absent de cette version de l'appli.", "The firmware is missing from this version of the app.")); return@post }
        OtaLogic.check(data, if (c5) OtaLogic.MAX_SIZE_C5 else OtaLogic.MAX_SIZE)?.let { otaEmit("error", 0.0, tr("Firmware refusé : $it", "Firmware refused: $it")); return@post }
        val iv = if (c5) OtaLogic.imageVersion(data) else null
        if (c5 && iv == null) { otaEmit("error", 0.0, tr("Firmware C5 refusé : version illisible.", "C5 firmware refused: unreadable version.")); return@post }
        otaTarget = target
        txQueue.clear()
        synchronized(rxLock) { rx.reset() }
        otaParser = OtaLogic.Parser()
        val fast = !otaSlow && bridge >= OtaLogic.FAST_BRIDGE && (rxChar?.properties ?: 0) and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE != 0
        val s = OtaLogic.Session(data, BleLogic.chunkSize(mtu), if (c5) "c5" else "xiao", iv?.second ?: "", fast)
        otaS = s; otaOn = true; otaT0 = System.currentTimeMillis()
        // Débit radio doublé (2 Mbit/s) le temps de l'envoi, si le téléphone sait le faire ; sinon rien ne change.
        if (fast) try { gatt?.setPreferredPhy(BluetoothDevice.PHY_LE_2M_MASK, BluetoothDevice.PHY_LE_2M_MASK, BluetoothDevice.PHY_OPTION_NO_PREFERRED) } catch (_: Exception) {}
        Diag.log("Bluetooth : mise à jour ${if (c5) "de la C5 (${iv?.first} pour ${iv?.second})" else "du pont"}, ${data.size} octets, MTU $mtu, pont v$bridge, ${if (fast) "envoi rapide" else "envoi lent"}")
        BleLogic.split(s.beginLine(), mtu).forEach { txQueue.add(OtaLogic.Chunk(it, false)) }
        pump()
        otaEmit("begin", 0.0, "")
        otaArm(if (c5) OtaLogic.READY_TIMEOUT_C5_MS else OtaLogic.READY_TIMEOUT_MS, if (c5) tr("Pas de réponse de la C5 : vérifie les fils TX/RX entre la XIAO et la C5, et que le pont est à jour (bloc « Pont XIAO »).", "No answer from the C5: check the TX/RX wires between the XIAO and the C5, and that the bridge is up to date (“XIAO bridge” block).") else tr("Le boîtier ne répond pas à la mise à jour Bluetooth : il a sans doute un firmware plus ancien que la v9. Mets-le d'abord à jour par USB (une seule fois).", "The box doesn't answer the Bluetooth update: its firmware is probably older than v9. Update it over USB first (once only)."))
    }

    fun otaCancel() = main.post { if (otaOn) otaFail(tr("Annulé : le boîtier garde son firmware actuel.", "Cancelled: the box keeps its current firmware."), remote = false) }

    private fun otaFill() { otaS?.next()?.forEach { txQueue.add(it) }; pump() }

    private fun otaOnData(v: ByteArray) {
        val s = otaS ?: return
        if (!otaOn) return
        for (e in otaParser.feed(v)) {
            when (e) {
                is OtaLogic.Ev.Ready -> { s.onReady(); otaEmit("send", 0.0, ""); otaFill(); otaArm(OtaLogic.STALL_TIMEOUT_MS, tr("Plus de réponse du boîtier pendant l'envoi : le boîtier garde son firmware actuel.", "The box stopped answering during the transfer: it keeps its current firmware.")) }
                is OtaLogic.Ev.Ack -> {
                    s.onAck(e.written); otaEmit("send", s.progress(), ""); otaFill()
                    // Tout est parti : la C5 vérifie, bascule, redémarre et se valide (jusqu'à ~1 min) avant « OTA done ».
                    if (s.acked >= s.size) otaArm(OtaLogic.FINISH_TIMEOUT_MS, tr("La C5 n'a pas confirmé la fin de la mise à jour (délai). Elle revient seule à l'ancienne image si la nouvelle n'est pas validée.", "The C5 didn't confirm the end of the update (timeout). It goes back to the previous image by itself if the new one isn't validated."))
                    else otaArm(OtaLogic.STALL_TIMEOUT_MS, tr("Plus de réponse du boîtier pendant l'envoi : le boîtier garde son firmware actuel.", "The box stopped answering during the transfer: it keeps its current firmware."))
                }
                is OtaLogic.Ev.Done -> {
                    otaOn = false; otaTok++; otaS = null; otaSlow = false
                    Diag.log("Bluetooth : envoi terminé en ${(System.currentTimeMillis() - otaT0) / 1000} s")
                    Diag.log(if (otaTarget == "c5") "Bluetooth : mise à jour de la C5 terminée" else "Bluetooth : mise à jour du pont terminée, le boîtier redémarre")
                    otaEmit("done", 1.0, "")
                    if (otaTarget == "c5") {   // la C5 a redémarré : la page rouvre la liaison et redonne sa configuration
                        // Attente plus longue qu'après une perte ordinaire : la C5 vient de redémarrer et Android a besoin
                        // d'un moment après une déconnexion locale avant de pouvoir se reconnecter au même boîtier.
                        Diag.log("Bluetooth : liaison rouverte dans 5 s (C5 redémarrée)")
                        closeInternal(); emitDisc()
                        if (!userClosed) { reconnecting = true; lost = 0; reconnectSince = System.currentTimeMillis(); retry(5000) }
                    }
                    return
                }
                is OtaLogic.Ev.Err -> { otaFail(otaErrText(e.why), remote = true); return }
            }
        }
    }

    // La page réagit à « disconnect » en refermant son port (_lost → close) : cette fermeture automatique ne doit pas
    // annuler la reconnexion qui vient d'être programmée (sinon il faut se reconnecter à la main).
    private var discAt = 0L
    private fun emitDisc() { discAt = System.currentTimeMillis(); event("disconnect", null) }

    private fun otaErrText(why: String): String = when {
        otaTarget == "c5" && why == "commande" -> tr("Le pont du boîtier ne gère pas encore la mise à jour de la C5 : mets-le à jour d'abord (bloc « Pont XIAO »).", "The box's bridge can't update the C5 yet: update the bridge first (“XIAO bridge” block).")
        otaTarget == "c5" -> tr("Mise à jour de la C5 arrêtée : $why. La C5 garde son firmware actuel ; si elle ne réagit plus, débranche puis rebranche son alimentation.", "C5 update stopped: ${boxWord(why)}. The C5 keeps its current firmware; if it no longer responds, unplug its power and plug it back in.")
        else -> tr("Le boîtier a refusé la mise à jour : $why. Il garde son firmware actuel.", "The box refused the update: ${boxWord(why)}. It keeps its current firmware.")
    }

    private fun otaFail(why: String, remote: Boolean = false) {
        if (!otaOn) return
        val pr = otaS?.progress() ?: 0.0
        val slower = otaS?.fast == true && pr > 0 && why.isNotEmpty()
        if (slower) otaSlow = true
        otaOn = false; otaTok++; otaS = null
        txQueue.clear()
        Diag.log("Bluetooth : mise à jour du pont abandonnée : $why")
        otaEmit("error", pr, if (slower) why + tr(" Recommence : l'envoi sera plus lent, mais plus sûr.", " Try again: the transfer will be slower but safer.") else why)
        if (remote) return      // le pont a déjà abandonné de lui-même
        // Liaison coupée puis rouverte : le pont abandonne tout de suite l'écriture commencée.
        closeInternal()
        emitDisc()
        if (!userClosed) { reconnecting = true; lost = 0; reconnectSince = System.currentTimeMillis(); retry(3000) }
    }

    fun read(): String {
        if (otaOn) return ""            // pendant la mise à jour du pont, le lien paraît calme à la page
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
        if (otaOn) return bytes.size    // pendant la mise à jour du pont : rien ne part vers le boîtier hors firmware
        Diag.bytesTx += bytes.size
        val line = String(bytes, Charsets.UTF_8).trim()
        if (line.length < 80) Diag.log("Envoyé (Bluetooth) : \"$line\"")
        main.post {
            if (!isOpen) { txFailed++; Diag.log("Bluetooth : envoi perdu (boîtier déconnecté)"); return@post }
            BleLogic.split(bytes, mtu).forEach { txQueue.add(OtaLogic.Chunk(it, false)) }
            pump()
        }
        return bytes.size
    }

    /**
     * Une écriture à la fois (GATT). Chaque morceau attend la réponse du boîtier : refusé ou sans réponse
     * en 3 s, il est renvoyé (3 essais au plus) ; au-delà il est compté comme perdu, noté dans le
     * diagnostic et signalé (jamais de perte silencieuse), puis l'envoi continue avec la suite.
     */
    private fun pump() {
        if (writing || !isOpen) return
        val g = gatt ?: return
        val c = rxChar ?: return
        val b = cur ?: (txQueue.poll() ?: return).also { cur = it; curTries = 0; busyTries = 0 }
        writing = true
        // Sans confirmation seulement pour le firmware (mise à jour) : les commandes et l'OSD gardent l'envoi confirmé.
        val type = if (b.fast) BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE else BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        val ok = try {
            if (Build.VERSION.SDK_INT >= 33)
                g.writeCharacteristic(c, b.data, type) == android.bluetooth.BluetoothStatusCodes.SUCCESS
            else @Suppress("DEPRECATION") run { c.writeType = type; c.value = b.data; g.writeCharacteristic(c) }
        } catch (e: Exception) { false }
        if (!ok) {   // pile Bluetooth occupée : on réessaie un peu plus tard
            writing = false
            if (++busyTries >= BleLogic.BUSY_TRIES) { busyTries = 0; writeDone(false, tr("pile Bluetooth occupée", "Bluetooth stack busy"), left = false) }
            else main.postDelayed({ pump() }, 20)
            return
        }
        val tok = ++writeToken
        main.postDelayed({ if (tok == writeToken && writing) writeDone(false, tr("pas de réponse du boîtier", "no answer from the box")) }, BleLogic.WRITE_TIMEOUT_MS)
    }

    /** [left] : le morceau est peut-être déjà arrivé (échec ou silence après l'envoi). */
    private fun writeDone(ok: Boolean, why: String, left: Boolean = true) {
        writing = false
        writeToken++
        if (ok) {
            cur = null
            // Ponts v9 à v12 : ils lisent chaque morceau un peu après l'avoir confirmé, et le perdent si le suivant est déjà là.
            if (otaOn && otaS?.fast == false) main.postDelayed({ pump() }, OtaLogic.PACE_MS) else pump()
            return
        }
        curTries++
        // Firmware : renvoyer un morceau peut-être déjà reçu le mettrait en double. On arrête, le boîtier garde son firmware.
        if (otaOn && left) { cur = null; otaFail(tr("écriture Bluetooth sans confirmation ($why)", "Bluetooth write not confirmed ($why)")); return }
        if (curTries < BleLogic.WRITE_TRIES) {
            txRetried++
            Diag.log("Bluetooth : envoi refusé ($why), nouvel essai $curTries")
            main.postDelayed({ pump() }, 50L * curTries)
            return
        }
        cur = null
        if (otaOn) { otaFail(tr("écriture Bluetooth refusée ($why)", "Bluetooth write refused ($why)")); return }
        txFailed++
        Diag.log("Bluetooth : envoi perdu après ${BleLogic.WRITE_TRIES} essais ($why)")
        val now = System.currentTimeMillis()
        if (now - lastTxFailToast > 30000L) { lastTxFailToast = now; toast(tr("Bluetooth : une commande n'a pas pu être envoyée au boîtier", "Bluetooth: a command couldn't be sent to the box")) }
        js("window.__c5bleState&&__c5bleState(" + JSONObject.quote(stateJson()) + ")")
        pump()
    }

    fun close() = main.post {
        if (!isOpen && reconnecting && System.currentTimeMillis() - discAt < 4000L) {
            Diag.log("Bluetooth : fermeture automatique de la page ignorée (reconnexion en cours)")
            return@post
        }
        userClosed = true; reconnecting = false; retryToken++
        closeInternal()
        setState("idle")
    }

    private fun closeInternal() {
        if (otaOn) { otaOn = false; otaTok++; val pr = otaS?.progress() ?: 0.0; if (otaS?.fast == true && pr > 0) otaSlow = true; otaS = null; Diag.log("Bluetooth : mise à jour du pont interrompue (liaison perdue)"); otaEmit("error", pr, "Liaison Bluetooth perdue : le pont garde son firmware actuel. Recommence.") }
        isOpen = false
        writing = false
        writeToken++
        discovering = false
        mtu = BleLogic.MTU_DEFAULT
        if (cur != null || txQueue.isNotEmpty()) { txFailed += (if (cur != null) 1 else 0) + txQueue.size; Diag.log("Bluetooth : envois en attente abandonnés (liaison fermée)") }
        cur = null
        txQueue.clear()
        rxChar = null
        gatt?.let { try { it.disconnect() } catch (_: Exception) {}; try { it.close() } catch (_: Exception) {} }
        gatt = null
    }
}

private object BleBridgeConsts {
    /** Après l'invitation à rouvrir : si la page n'a rien tenté dans ce délai, nouvel essai programmé. */
    const val PAGE_OPEN_MS = 4000L
}
