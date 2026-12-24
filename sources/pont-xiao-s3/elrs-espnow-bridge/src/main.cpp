#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <esp_idf_version.h>
#include "msp.h"
#include "msptypes.h"

// UART to the host (elrs-netpack's XIAO ESP32-S3, or a lap timer).
// Defaults are the ESP32 Wrover-E wiring; other boards set these in
// platformio.ini (env:xiao_esp32c3: Serial1 on D7/GPIO20 RX, D6/GPIO21 TX).
// Wire: bridge RX ← host TX
//       bridge TX → host RX
//       GND       ↔ GND
#ifndef UART_RX_PIN
#define UART_RX_PIN  26
#endif
#ifndef UART_TX_PIN
#define UART_TX_PIN  27
#endif
#ifndef BRIDGE_SERIAL
#define BRIDGE_SERIAL Serial2
#endif
#ifndef UART_BAUD
#define UART_BAUD    115200
#endif

// Per-packet / per-UID-switch logging. Off by default: a lap timer switches
// UID several times a second (one burst per pilot for the race clock), and
// printing three lines each time held up loop() and made the OSD late.
// Build with -DBRIDGE_VERBOSE to see them.
#ifdef BRIDGE_VERBOSE
#define VLOG(...) Serial.printf(__VA_ARGS__)
#else
#define VLOG(...) do {} while (0)
#endif

#ifdef BRIDGE_NO_UPLINK
#define UPLINK_WRITE(b, n) do { (void)(b); (void)(n); } while (0)
#else
#define UPLINK_WRITE(b, n) BRIDGE_SERIAL.write((b), (n))
#endif

#ifndef ESPNOW_CHANNEL
#define ESPNOW_CHANNEL 1
#endif

static uint8_t sendAddress[6] = {0};
static uint8_t bindAddress[6] = {0};
static uint8_t appliedMac[6]  = {0};  // MAC currently applied via esp_wifi_set_mac
static bool    macApplied     = false;

static MSP mspFromS3;      // parse bytes arriving from XIAO over UART
static MSP mspFromEspnow;  // parse bytes arriving from backpack over ESP-NOW

// ── Sending: connectionless, every burst three times ────────────────────────
// Goggles' backpacks (ELRS VRx) accept an OSD packet when it comes from
// their bind-phrase UID. So this ESP32 takes the pilot's UID as its MAC and
// sends to the broadcast address: no ACK, no waiting, no retries (like UDP).
// Before, packets were sent to the UID itself and every one waited for the
// goggles' ACK and was retried: goggles that were off (up to 8 of them at a
// field) held up everyone else's OSD, and two goggles on one bind phrase
// ACKed at once, collided and looked like a failure.
// Instead each burst (what the host sends for one pilot: SET_SEND_UID, the
// OSD packets, display) goes out SEND_REPEATS times in a row, a few ms
// apart: one lost packet (10 % loss -> 0.1 % with three copies) is covered
// by the next copy; the host's own timed repeats cover longer dropouts.
// Every packet is idempotent (write a row, display, clear), so goggles that
// get two or three copies show the same.
#ifndef SEND_REPEATS
#define SEND_REPEATS   3
#endif
// Copies of one packet at least this far apart. ELRS 2.4 GHz TXs (one per
// pilot, right next to the goggles) hop to a new frequency every packet,
// every few ms, and about a third of the hops fall in ESP-NOW's channel 1:
// a copy a few ms later meets a different hop. A full burst takes longer
// than this anyway; a short one (a race-clock tick: row + display) waits.
#define COPY_GAP_US    3000
#define BURST_MAX      32    // packets in one burst (a full screen is ~20)
#define BURST_IDLE_MS  20    // a host that doesn't end its bursts: send after this quiet
#define SEND_CB_TIMEOUT_MS 10
#define MSP_MAX_FRAME  (MSP_PORT_INBUF_SIZE + 9)  // $X< + header(5) + payload + crc

static const uint8_t broadcastAddress[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// ── Listen filter (set by the host) ──────────────────────────────────────────
// Everything this ESP32 hears on channel 1 used to go to the host: the race
// director's switch, but also every other bridge's broadcast OSD and other
// backpacks' traffic. A lap timer sends MSP_BRIDGE_SET_LISTEN with the race
// director's UID: from then on only frames *from* that UID are passed on
// (the RD's TX backpack sends from its UID), so a pilot's own DVR switch,
// heard while the bridge is on that pilot's UID, can't start the race, and
// nothing else floods the UART / TCP link. The bridge answers so the host
// knows the filter is on. Size 0 clears it (forward everything, as before,
// for hosts that never send it, e.g. RotorHazard's vrxc_elrs).
#define MSP_BRIDGE_SET_LISTEN 0x0F01
static bool    listenSet = false;
static uint8_t listenUid[6];

// ── Link watch (asked for by the host) ───────────────────────────────────────
// A pilot's TX backpack with Backpack > Telemetry = ESPNOW (ELRS 3.4+) sends
// the TX module's CRSF telemetry, link statistics among it, to its bind
// phrase UID over ESP-NOW, a few times a second while the radio is on. The
// uplink LQ says whether the radio is linked to the aircraft. The bridge
// listens to channel 1 in promiscuous mode (frames to every UID, not just its
// own MAC) and reports per UID: MSP_BRIDGE_LINK_REPORT, payload uid[6],
// uplink LQ, age (1/10 s). Only while a host keeps asking for it
// (MSP_BRIDGE_LINK_WATCH [1], every few seconds): a host that never asks
// (RotorHazard's vrxc_elrs) sees nothing new.
#define MSP_BRIDGE_LINK_WATCH  0x0F03
#define MSP_BRIDGE_LINK_REPORT 0x0F04
#define CRSF_FRAMETYPE_LINK_STATISTICS 0x14
#define LINK_WATCH_HOLD_MS   20000   // off again without a refresh from the host
#define LINK_REPORT_EVERY_MS 1000    // per UID, or at once when it links / unlinks
#define LINK_FORGET_MS       5000    // nothing heard from a UID for this long
#define LINK_SLOTS             16
// While watching, also: the TX's VTX settings (Lua VTX Administrator), which
// the TX sends when it links and the backpack passes on to the goggles at the
// same UID (MSP_SET_VTX_CONFIG). Reported at once: MSP_BRIDGE_VTX_REPORT,
// payload uid[6] and the VTX config's first two bytes (band/channel index,
// or a frequency in MHz, little-endian).
#define MSP_BRIDGE_VTX_REPORT  0x0F05
#define MSP_SET_VTX_CONFIG     89
#define VTX_QUEUE              8
struct VtxSeen { uint8_t uid[6]; uint8_t b0, b1; };
static VtxSeen  vtxQ[VTX_QUEUE];
static volatile uint8_t vtxHead = 0, vtxTail = 0;   // written under linkMux
struct LinkSeen {
    uint8_t  uid[6];
    uint8_t  lq;
    bool     used;
    uint32_t at;       // millis() when last heard
    uint32_t sentAt;   // last report to the host
    uint8_t  sentLq;
};
static LinkSeen      links[LINK_SLOTS];
static portMUX_TYPE  linkMux = portMUX_INITIALIZER_UNLOCKED;
static bool          linkWatch = false;
static uint32_t      linkWatchAt = 0;

// Frames heard over ESP-NOW wait here for loop() to pass them to the host:
// the receive callback runs in the WiFi task and must not block on the UART.
#define RX_QUEUE_LEN 8
struct RxItem {
    uint8_t len;
    uint32_t at;          // Chrono FPV (pont v10) : heure de réception, avant l'attente dans la file
    uint8_t data[250];
};
static RxItem            rxQueue[RX_QUEUE_LEN];
static volatile uint8_t  rxHead = 0, rxTail = 0;   // written by loop / the callback
static volatile uint32_t rxDropped = 0;

static bool sameUid(const uint8_t *a, const uint8_t *b)
{
    return (a[0] & ~0x01) == (b[0] & ~0x01) && memcmp(a + 1, b + 1, 5) == 0;
}

struct BurstPkt {
    uint8_t len;
    uint8_t data[MSP_MAX_FRAME];
};
static BurstPkt      burst[BURST_MAX];
static uint8_t       burstLen    = 0;
static uint32_t      burstLastMs = 0;
static volatile bool txDone      = false;

// ── helpers ──────────────────────────────────────────────────────────────────

static bool isNonZero(const uint8_t *addr)
{
    for (int i = 0; i < 6; i++) if (addr[i]) return true;
    return false;
}

static void registerBroadcastPeer()
{
    esp_now_peer_info_t p = {};
    memcpy(p.peer_addr, broadcastAddress, 6);
    p.channel = ESPNOW_CHANNEL;
    p.encrypt = false;
    if (esp_now_add_peer(&p) != ESP_OK) Serial.println("[espnow] failed to add broadcast peer");
}

static void reinitEspNow();

// ── ESP-NOW callbacks ─────────────────────────────────────────────────────────
// コールバックのシグネチャは ESP-IDF / Arduino-ESP32 のバージョンで変化した:
//   recv: const uint8_t* mac  →  const esp_now_recv_info_t*  (Arduino 3.x / IDF 5.x)
//   send: const uint8_t* mac  →  const wifi_tx_info_t*       (IDF 5.4+)
// どちらも第1引数（MAC/送信情報）は未使用なので、型だけ合わせる。
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 4, 0)
static void onDataSent(const wifi_tx_info_t * /*info*/, esp_now_send_status_t status)
#else
static void onDataSent(const uint8_t * /*mac*/, esp_now_send_status_t status)
#endif
{
    // Broadcast: no ACK, so this only says the packet has left the radio.
    (void)status;
    txDone = true;
}

// The race director's frames reach the host two ways (see onSniff): through
// ESP-NOW while the bridge is on the RD's UID, and sniffed. The same frame
// heard again within RX_DEDUP_MS (the other way, or the sender's retries of
// an unanswered frame) is passed on once. A switch flipped back and forth
// is a different frame each time, so it still goes through.
#define RX_DEDUP_MS 500
static uint8_t  lastRx[16];
static uint8_t  lastRxLen = 0;
static uint32_t lastRxAt = 0;

// WiFi task (receive and sniff callbacks): queue a frame for the host.
static void queueRx(const uint8_t *data, int len)
{
    if (len <= 0 || len > (int)sizeof(rxQueue[0].data)) return;
    uint32_t now = millis();
    if (len <= (int)sizeof lastRx)
    {
        if (len == lastRxLen && now - lastRxAt < RX_DEDUP_MS && memcmp(data, lastRx, len) == 0) return;
        memcpy(lastRx, data, len);
        lastRxLen = (uint8_t)len;
        lastRxAt = now;
    }
    uint8_t next = (rxTail + 1) % RX_QUEUE_LEN;
    if (next == rxHead) { rxDropped = rxDropped + 1; return; }          // host link backed up
    rxQueue[rxTail].len = (uint8_t)len;
    rxQueue[rxTail].at = now;
    memcpy(rxQueue[rxTail].data, data, len);
    rxTail = next;
}

#if ESP_ARDUINO_VERSION_MAJOR >= 3
static void onDataRecv(const esp_now_recv_info_t *info, const uint8_t *data, int len)
{
    const uint8_t *mac = info->src_addr;
#else
static void onDataRecv(const uint8_t *mac, const uint8_t *data, int len)
{
#endif
    if (listenSet && !sameUid(mac, listenUid)) return;   // not the race director
    queueRx(data, len);
}

// loop(): pass what was heard to the host.
#ifdef BRIDGE_BLE
static void radioHeard(const uint8_t *data, uint8_t len, uint32_t at);
#endif
static void forwardRx()
{
    while (rxHead != rxTail)
    {
#ifdef BRIDGE_BLE
        radioHeard(rxQueue[rxHead].data, rxQueue[rxHead].len, rxQueue[rxHead].at);   // pont v10 : inter de la radio
#endif
        UPLINK_WRITE(rxQueue[rxHead].data, rxQueue[rxHead].len);
        rxHead = (rxHead + 1) % RX_QUEUE_LEN;
    }
}

// ── Link watch: sniffing ─────────────────────────────────────────────────────

static uint8_t crc8DvbS2(uint8_t crc, uint8_t a)
{
    crc ^= a;
    for (int i = 0; i < 8; i++) crc = (crc & 0x80) ? (uint8_t)((crc << 1) ^ 0xD5) : (uint8_t)(crc << 1);
    return crc;
}

static void noteLink(const uint8_t *uid, uint8_t lq)
{
    uint32_t now = millis();
    portENTER_CRITICAL(&linkMux);
    int slot = -1, freeSlot = -1, oldest = 0;
    for (int i = 0; i < LINK_SLOTS; i++)
    {
        if (!links[i].used) { if (freeSlot < 0) freeSlot = i; continue; }
        if (sameUid(links[i].uid, uid)) { slot = i; break; }
        if ((int32_t)(links[i].at - links[oldest].at) < 0) oldest = i;
    }
    if (slot < 0)
    {
        slot = freeSlot >= 0 ? freeSlot : oldest;
        links[slot] = LinkSeen{};
        memcpy(links[slot].uid, uid, 6);
        links[slot].sentLq = 0xFF;   // new: report it at once
        links[slot].used = true;
    }
    links[slot].lq = lq;
    links[slot].at = now;
    portEXIT_CRITICAL(&linkMux);
}

// Promiscuous receive (WiFi task): an ESP-NOW frame carrying a TX backpack's
// CRSF link statistics. ESP-NOW is an 802.11 action frame: header (24),
// category 127 + OUI 18:FE:34 + 4 random bytes, then the vendor element
// (DD, length, 18:FE:34, type 4, version) and the body, here an MSP v2 frame
// MSP_ELRS_BACKPACK_CRSF_TLM whose payload is the CRSF frame.
static void onSniff(void *buf, wifi_promiscuous_pkt_type_t type)
{
    if (type != WIFI_PKT_MGMT) return;
    const wifi_promiscuous_pkt_t *p = (const wifi_promiscuous_pkt_t *)buf;
    const uint8_t *f = p->payload;
    int len = (int)p->rx_ctrl.sig_len;
    if (len < 48 || f[0] != 0xD0) return;   // action frame
    if (f[24] != 0x7F || f[25] != 0x18 || f[26] != 0xFE || f[27] != 0x34) return;
    if (f[32] != 0xDD || f[34] != 0x18 || f[35] != 0xFE || f[36] != 0x34 || f[37] != 0x04) return;
    if (f[4] & 0x01) return;               // to a group / broadcast: not a pilot's UID
    int bodyLen = (int)f[33] - 5;
    const uint8_t *b = f + 39;
    if (bodyLen < 9 || 39 + bodyLen > len) return;
    if (b[0] != '$' || b[1] != 'X' || b[2] != '<') return;
    uint16_t fn = b[4] | (b[5] << 8), sz = b[6] | (b[7] << 8);
    bool rdSwitch = fn == MSP_ELRS_BACKPACK_SET_RECORDING_STATE;
    if (rdSwitch ? !listenSet : (!linkWatch || (fn != MSP_ELRS_BACKPACK_CRSF_TLM && fn != MSP_SET_VTX_CONFIG))) return;
    if (8 + sz + 1 > bodyLen || sz < (rdSwitch ? 1 : fn == MSP_SET_VTX_CONFIG ? 2 : 6)) return;
    uint8_t crc = 0;
    for (int i = 3; i < 8 + sz; i++) crc = crc8DvbS2(crc, b[i]);
    if (crc != b[8 + sz]) return;
    if (rdSwitch)
    {
        // The race director's switch, sent once per flip to the RD's UID.
        // ESP-NOW hands the bridge only frames to the MAC it has right now,
        // and during the OSD bursts that is a pilot's UID: the flip was
        // missed. Sniffed, it is heard whatever the bridge's MAC is (and
        // again in each retry the TX backpack makes while nobody answers).
        if (sameUid(f + 4, listenUid) || sameUid(f + 10, listenUid)) queueRx(b, 9 + sz);
        return;
    }
    if (fn == MSP_SET_VTX_CONFIG)
    {
        portENTER_CRITICAL(&linkMux);
        uint8_t next = (uint8_t)((vtxHead + 1) % VTX_QUEUE);
        if (next != vtxTail)
        {
            memcpy(vtxQ[vtxHead].uid, f + 4, 6);
            vtxQ[vtxHead].b0 = b[8];
            vtxQ[vtxHead].b1 = b[9];
            vtxHead = next;
        }
        portEXIT_CRITICAL(&linkMux);
        return;
    }
    const uint8_t *crsf = b + 8;   // [address, length, type, payload...]
    if (crsf[2] != CRSF_FRAMETYPE_LINK_STATISTICS) return;
    noteLink(f + 4, crsf[5]);      // addr1 = the pilot's UID; payload[2] = uplink LQ
}

// Sniffing runs while the host watches links or listens for the race
// director (MSP_BRIDGE_SET_LISTEN).
static bool sniffing = false;
static void updateSniff()
{
    bool on = linkWatch || listenSet;
    if (on == sniffing) return;
    sniffing = on;
    if (on)
    {
        wifi_promiscuous_filter_t filt = {};
        filt.filter_mask = WIFI_PROMIS_FILTER_MASK_MGMT;
        esp_wifi_set_promiscuous_filter(&filt);
        esp_wifi_set_promiscuous_rx_cb(onSniff);
        esp_wifi_set_promiscuous(true);
    }
    else
    {
        esp_wifi_set_promiscuous(false);
    }
}

static void setLinkWatch(bool on)
{
    if (on == linkWatch) return;
    linkWatch = on;
    if (!on)
    {
        portENTER_CRITICAL(&linkMux);
        memset(links, 0, sizeof links);
        portEXIT_CRITICAL(&linkMux);
    }
    updateSniff();
    Serial.printf("[link] watch %s\n", on ? "on" : "off");
}

static void sendToHost(mspPacket_t &pkt)
{
    MSP msp;
    uint8_t buf[MSP_MAX_FRAME];
    uint8_t size = msp.getTotalPacketSize(&pkt);
    if (size <= MSP_MAX_FRAME && msp.convertToByteArray(&pkt, buf)) UPLINK_WRITE(buf, size);
}

// loop(): report each UID heard, at once when it links or unlinks, else
// once a second; drop UIDs not heard for LINK_FORGET_MS.
static void reportLinks()
{
    if (!linkWatch) return;
    uint32_t now = millis();
    if (now - linkWatchAt > LINK_WATCH_HOLD_MS) { setLinkWatch(false); return; }
    for (;;)
    {
        VtxSeen v;
        portENTER_CRITICAL(&linkMux);
        bool any = vtxTail != vtxHead;
        if (any)
        {
            v = vtxQ[vtxTail];
            vtxTail = (uint8_t)((vtxTail + 1) % VTX_QUEUE);
        }
        portEXIT_CRITICAL(&linkMux);
        if (!any) break;
        mspPacket_t r;
        r.reset();
        r.makeCommand();
        r.function = MSP_BRIDGE_VTX_REPORT;
        for (int k = 0; k < 6; k++) r.addByte(v.uid[k]);
        r.addByte(v.b0);
        r.addByte(v.b1);
        sendToHost(r);
    }
    for (int i = 0; i < LINK_SLOTS; i++)
    {
        LinkSeen e;
        portENTER_CRITICAL(&linkMux);
        e = links[i];
        bool due = e.used && (e.sentLq == 0xFF || (e.lq > 0) != (e.sentLq > 0) ||
                              now - e.sentAt >= LINK_REPORT_EVERY_MS);
        bool gone = e.used && now - e.at > LINK_FORGET_MS;
        if (gone) links[i].used = false;
        else if (due) links[i].sentAt = now, links[i].sentLq = e.lq;
        portEXIT_CRITICAL(&linkMux);
        if (gone || !due) continue;
        mspPacket_t r;
        r.reset();
        r.makeCommand();
        r.function = MSP_BRIDGE_LINK_REPORT;
        for (int k = 0; k < 6; k++) r.addByte(e.uid[k]);
        r.addByte(e.lq);
        uint32_t ageDs = (now - e.at) / 100;
        r.addByte(ageDs > 255 ? 255 : (uint8_t)ageDs);
        sendToHost(r);
    }
}

// ── ESP-NOW init ──────────────────────────────────────────────────────────────

static void reinitEspNow()
{
    esp_now_deinit();
    if (esp_now_init() != ESP_OK) { Serial.println("[espnow] init failed"); return; }
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
    registerBroadcastPeer();
    if (sniffing) esp_wifi_set_promiscuous(true);   // a MAC change must not end the sniffing
    VLOG("[espnow] (re)initialized\n");
}

// ── Bursts ───────────────────────────────────────────────────────────────────

static void sendOne(const BurstPkt &p)
{
    txDone = false;
    if (esp_now_send(broadcastAddress, p.data, p.len) != ESP_OK) return;   // queue full: next copy
    uint32_t start = millis();
    while (!txDone && millis() - start < SEND_CB_TIMEOUT_MS) delayMicroseconds(100);
}

// Send the collected burst SEND_REPEATS times (under the MAC it was collected
// for) and start a new one.
#ifdef BRIDGE_LED_PIN
static uint32_t ledOffAt = 0;
#endif
static void flushBurst()
{
    if (burstLen == 0) return;
    for (int r = 0; r < SEND_REPEATS; r++)
    {
        uint32_t start = micros();
        for (uint8_t i = 0; i < burstLen; i++) sendOne(burst[i]);
        uint32_t took = micros() - start;
        if (r + 1 < SEND_REPEATS && took < COPY_GAP_US) delayMicroseconds(COPY_GAP_US - took);
    }
    VLOG("[espnow] burst of %u sent x%d\n", burstLen, SEND_REPEATS);
#ifdef BRIDGE_LED_PIN
    ledOffAt = millis() + 40;
    digitalWrite(BRIDGE_LED_PIN, LOW);   // LED de la XIAO S3 : allumée à l'état bas
#endif
    burstLen = 0;
}

#ifndef UART_SLICE
#define UART_SLICE 2048     // octets UART traités au plus par tour de boucle
#endif
static uint32_t loopCount = 0;

// ── Wi-Fi à la demande ─────────────────────────────────────────────────────────
// Chrono FPV (pont v3) : en Bluetooth, le Wi-Fi (ESP-NOW de l'OSD) partage la radio de la XIAO
// avec le Bluetooth et en mange le débit. Il ne s'allume qu'à l'arrivée d'une trame MSP de la C5
// (OSD des lunettes activé dans l'appli) et s'éteint après WIFI_IDLE_OFF_MS sans OSD.
// Sans Bluetooth (boîtier USB), il reste allumé comme avant.
#define WIFI_IDLE_OFF_MS 20000
static bool wifiOn = false;
static uint32_t wifiLastMsp = 0;
static void wifiUp()
{
    if (wifiOn) return;
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
#if CONFIG_SOC_WIFI_SUPPORT_5G || CONFIG_IDF_TARGET_ESP32C5
    esp_wifi_set_band_mode(WIFI_BAND_MODE_2G_ONLY);
#endif
    esp_wifi_set_max_tx_power(84);  // 84 * 0.25 = 21 dBm (max for ESP32)
    esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);
    macApplied = false;
    if (isNonZero(sendAddress)) {       // UID du pilote déjà connu : les lunettes n'acceptent que lui
        esp_wifi_set_mac(WIFI_IF_STA, sendAddress);
        memcpy(appliedMac, sendAddress, 6);
        macApplied = true;
    }
    reinitEspNow();
    wifiOn = true;
    Serial.printf("[wifi] on, channel %d\n", ESPNOW_CHANNEL);
}
#ifdef BRIDGE_BLE
static void wifiDown()
{
    if (!wifiOn) return;
    flushBurst();
    if (sniffing) { esp_wifi_set_promiscuous(false); sniffing = false; }
    esp_now_deinit();
    WiFi.mode(WIFI_OFF);
    wifiOn = false;
    macApplied = false;
    Serial.println("[wifi] off (no OSD)");
}
#endif

// ── MSP packet handler (packets received from XIAO via UART) ─────────────────

static void handlePacketFromS3(mspPacket_t *pkt)
{
    switch (pkt->function)
    {
    case MSP_ELRS_SET_SEND_UID:
    {
        uint8_t mode = pkt->readByte();
        memset(sendAddress, 0, 6);
        if (mode == 0x01)
        {
            for (int i = 0; i < 6; i++) sendAddress[i] = pkt->readByte();
            sendAddress[0] &= ~0x01;  // clear multicast bit
        }
        else
        {
            memcpy(sendAddress, bindAddress, 6);
        }

        // The previous pilot's burst is complete: send it with its MAC.
        flushBurst();
        if (isNonZero(sendAddress))
        {
            // 同じ UID なら MAC 変更 + ESP-NOW 再初期化をスキップする（毎秒の
            // レースクロックで UID が変わらないときに loop() を止めないため）。
            if (!macApplied || memcmp(sendAddress, appliedMac, 6) != 0)
            {
                // Take the pilot's UID as this ESP32's MAC: the goggles only
                // accept packets from it (and the race director's switch is
                // sent to it, so the bridge hears it while on the RD's UID).
                esp_wifi_set_mac(WIFI_IF_STA, sendAddress);
                reinitEspNow();
                memcpy(appliedMac, sendAddress, 6);
                macApplied = true;
                VLOG("[uid] set to [%d,%d,%d,%d,%d,%d]\n",
                    sendAddress[0], sendAddress[1], sendAddress[2],
                    sendAddress[3], sendAddress[4], sendAddress[5]);
            }
        }
        break;
    }
    case MSP_BRIDGE_SET_LISTEN:
    {
        flushBurst();
        listenSet = pkt->payloadSize >= 6;
        for (int i = 0; i < 6 && listenSet; i++) listenUid[i] = pkt->readByte();
        updateSniff();
        // Answer, so the host knows the filter is on (payload: 1 = on).
        mspPacket_t resp;
        resp.reset();
        resp.makeResponse();
        resp.function = MSP_BRIDGE_SET_LISTEN;
        resp.addByte(listenSet ? 1 : 0);
        MSP msp;
        uint8_t buf[MSP_MAX_FRAME];
        uint8_t size = msp.getTotalPacketSize(&resp);
        if (size <= MSP_MAX_FRAME && msp.convertToByteArray(&resp, buf)) UPLINK_WRITE(buf, size);
        break;
    }
    case MSP_BRIDGE_LINK_WATCH:
    {
        bool on = pkt->payloadSize >= 1 && pkt->readByte() == 1;
        linkWatchAt = millis();
        setLinkWatch(on);
        mspPacket_t resp;
        resp.reset();
        resp.makeResponse();
        resp.function = MSP_BRIDGE_LINK_WATCH;
        resp.addByte(on ? 1 : 0);
        sendToHost(resp);
        break;
    }
    default:
    {
        // Forward all other MSP packets via ESP-NOW to the backpack
        if (!isNonZero(sendAddress))
        {
            Serial.printf("[espnow] no peer yet, drop MSP 0x%04X\n", pkt->function);
            break;
        }
        MSP msp;
        uint8_t size = msp.getTotalPacketSize(pkt);
        if (size > MSP_MAX_FRAME) break;
        if (burstLen >= BURST_MAX) flushBurst();   // very long burst: send what we have
        BurstPkt &bp = burst[burstLen];
        if (!msp.convertToByteArray(pkt, bp.data)) break;
        bp.len = size;
        burstLen++;
        burstLastMs = millis();
        break;
    }
    }
}


// ── Bluetooth bridge (Chrono FPV, boîtier 2 cartes sans câble) ────────────────
// With BRIDGE_BLE the XIAO is also the phone's link to the C5, over Bluetooth
// Low Energy (Nordic UART Service):
//   phone --BLE write--> XIAO --"~line\n" on UART--> C5 console (FPVGate C5MK
//     with the link UART host: hostlink::uartLine)
//   C5 host frames (A5 5A ...) on UART --> XIAO --BLE notify--> phone
// The C5 still relays OSD MSP frames ("bp") on the same TX; they go to the
// MSP parser and out over ESP-NOW as before. Lines starting with '!' are for
// the bridge itself ("!info", "!rate <Hz>", 0 = every record).
// RSSI records ('R') are thinned for Bluetooth: per window, each pilot keeps
// its highest filtered reading (so a pass peak is never lost), the records are
// renumbered (no false "lost" count on the phone) and the bridge's own drops
// are added to the header's drop counter.
#ifdef BRIDGE_BLE
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include <esp_mac.h>
#include "blethin.h"
#include "otalogic.h"
#include "c5ota.h"
#include "radiosw.h"
#include <Update.h>
#include <esp_ota_ops.h>
#include "esp_coexist.h"
#include "esp_bt.h"

#define NUS_SERVICE "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define NUS_RX      "6e400002-b5a3-f393-e0a9-e50e24dcca9e"   // phone -> bridge
#define NUS_TX      "6e400003-b5a3-f393-e0a9-e50e24dcca9e"   // bridge -> phone
#define BLE_KEEPALIVE_MS 1000     // "~" to the C5 while a phone is connected
#define BLE_BUDGET_BPS   40000    // plafond du budget RSSI (octets/s) ; le budget réel s'adapte (pont v6 : 12000 avant)
#define BLE_TXQ          16384
#define BLE_FLUSH_MS     12

static BLECharacteristic *bleTx = nullptr;
static volatile bool bleConnected = false;
static volatile uint16_t bleMtu = 23;
static uint32_t bleLastKeep = 0, bleLastNotify = 0;
static uint32_t bleRateHz = 0;      // 0 = automatic budget
// Chrono FPV 1.0 (pont v2) : le débit Bluetooth réel est bien plus bas que BLE_BUDGET_BPS
// (radio partagée avec l'ESP-NOW). Le budget s'adapte à la file d'envoi : il baisse dès
// qu'elle se remplit, remonte doucement quand elle reste vide. Ainsi les fenêtres
// s'élargissent au lieu que des enregistrements entiers (et leurs pics) soient jetés.
#define BLE_BUDGET_MIN   800
#define BLE_BUDGET_START 4000
static uint32_t bleBudget = BLE_BUDGET_START;
static uint32_t bleAdaptAt = 0;
// Pont v4 : diagnostic et fiabilité de l'envoi (connexion rapide demandée au téléphone, paquets longs,
// notification refusée par la pile = gardée et renvoyée, jamais perdue).
static volatile bool bleNotifyFailed = false;
static uint32_t bleNotifyErrors = 0, bleSentBytes = 0;
static uint16_t bleConnHandle = 0xFFFF;
// Pont v7/v8 : puissance d'émission Bluetooth. La XIAO émettait à +9 dBm en permanence, à quelques
// centimètres de la C5 : trop pour un téléphone à quelques mètres, et suspecté de gêner la mesure.
// Elle est maintenant réglée automatiquement (bleTxpLoop) ; « !txp N » (dBm, -24 à +20) la fixe.
static int bleTxpDbm = 9;   // pont v8 : annonce à +9 dBm, puis puissance automatique une fois connecté
static esp_power_level_t bleTxpLevel(int dbm)
{
    if (dbm <= -24) return ESP_PWR_LVL_N24;
    if (dbm >= 20) return ESP_PWR_LVL_P20;
    int idx = (dbm + 24 + 1) / 3;                 // -24, -21 … +18 par pas de 3 dB, au plus proche
    if (idx > 14) idx = 14;
    return (esp_power_level_t)idx;
}
static int bleTxpOf(esp_power_level_t l) { return l >= ESP_PWR_LVL_P20 ? 20 : -24 + 3 * (int)l; }
// Pont v8 : puissance automatique. La XIAO mesure le signal du téléphone (RSSI de la liaison) ; le
// trajet radio étant le même dans les deux sens, elle en déduit comment le téléphone l'entend et
// règle sa puissance pour qu'il la reçoive vers TXP_TARGET_DBM, avec de la marge : peu de puissance
// téléphone tout près, davantage quand il s'éloigne (jusqu'à TXP_MAX_DBM, l'ancien réglage).
// Monte vite (liaison qui faiblit), descend doucement. « !txp N » fixe une puissance, « !txp auto » revient.
#define TXP_MIN_DBM    -21
#define TXP_MAX_DBM    9
#define TXP_PHONE_DBM  5      // puissance typique d'un téléphone (estimation)
#define TXP_TARGET_DBM -65    // niveau visé à la réception du téléphone (sensibilité vers -95 dBm)
static bool bleTxpAuto = true;
static float bleRssiAvg = 0;
static int8_t bleRssiLast = 0;
static uint32_t bleTxpAt = 0, bleTxpDownAt = 0;
static bool bleTxpFirst = true;
static void bleApplyTxp();
static void bleTxpLoop()
{
#if defined(CONFIG_NIMBLE_ENABLED)
    if (!bleConnected || bleConnHandle == 0xFFFF || millis() - bleTxpAt < 250) return;
    bleTxpAt = millis();
    int8_t r;
    if (ble_gap_conn_rssi(bleConnHandle, &r) != 0 || r == 127) return;
    bleRssiLast = r;
    bleRssiAvg = bleRssiAvg == 0 ? r : bleRssiAvg + 0.25f * (r - bleRssiAvg);
    if (!bleTxpAuto) return;
    // niveau reçu par le téléphone ≈ notre puissance - (puissance du téléphone - ce que nous recevons)
    int want = (int)lroundf(TXP_TARGET_DBM + TXP_PHONE_DBM - min(bleRssiAvg, (float)r));
    if (want < TXP_MIN_DBM) want = TXP_MIN_DBM;
    if (want > TXP_MAX_DBM) want = TXP_MAX_DBM;
    if (bleTxpFirst) { bleTxpFirst = false; bleTxpDbm = want + 3; bleApplyTxp(); bleTxpDownAt = millis(); return; }
    if (want >= bleTxpDbm + 3) { bleTxpDbm = want; bleApplyTxp(); bleTxpDownAt = millis(); }          // monte tout de suite
    else if (want <= bleTxpDbm - 6 && millis() - bleTxpDownAt > 2000) {                              // descend par paliers de 3 dB
        bleTxpDbm -= 3; bleApplyTxp(); bleTxpDownAt = millis();
    }
#endif
}
static void bleApplyTxp()
{
    esp_power_level_t l = bleTxpLevel(bleTxpDbm);
    bleTxpDbm = bleTxpOf(l);
    esp_ble_tx_power_set_enhanced(ESP_BLE_ENHANCED_PWR_TYPE_DEFAULT, 0, l);
    esp_ble_tx_power_set_enhanced(ESP_BLE_ENHANCED_PWR_TYPE_ADV, 0, l);
    if (bleConnHandle != 0xFFFF) esp_ble_tx_power_set_enhanced(ESP_BLE_ENHANCED_PWR_TYPE_CONN, bleConnHandle, l);
}
static bool bleWantAll = false;

// Lines from the phone, assembled in the BLE task, handed to loop().
static char bleLine[200];
static size_t bleLineLen = 0;
#define BLE_LINES 8
static char bleLines[BLE_LINES][200];
static volatile uint8_t bleLHead = 0, bleLTail = 0;
static portMUX_TYPE bleMux = portMUX_INITIALIZER_UNLOCKED;

// Bytes for the phone.
static uint8_t bleQ[BLE_TXQ];
static size_t bleQHead = 0, bleQLen = 0;

static size_t bleQFree() { return BLE_TXQ - bleQLen; }
static bool bleQueue(const uint8_t *d, size_t n)
{
    if (!bleConnected) return true;
    if (n > bleQFree()) return false;
    for (size_t i = 0; i < n; i++) bleQ[(bleQHead + bleQLen + i) % BLE_TXQ] = d[i];
    bleQLen += n;
    return true;
}

// ── Pont v9 : mise à jour du firmware de la XIAO par Bluetooth (OTA) ──
// « !ota begin <taille> <sha256> » ouvre la zone inactive (Update.begin) et répond « OTA ready ». Ensuite,
// tout ce que le téléphone écrit est le firmware (plus de lignes), reçu dans un tampon et écrit par blocs de
// 4 Ko ; chaque bloc écrit est accusé (« OTA ack <octets écrits> »). À la fin, le SHA-256 est comparé à celui
// annoncé : seulement s'il est identique, la zone est activée (« OTA done ») puis la XIAO redémarre. Sinon
// (empreinte, délai de 15 s sans données, déconnexion, erreur) la zone inactive est abandonnée : le firmware
// qui tourne n'a jamais été touché. Pendant l'OTA, plus de mesures RSSI ni de lignes vers la C5.
static otalogic::Session ota;
static SemaphoreHandle_t otaMx = nullptr;
static volatile bool otaAbort = false;
static bool otaFinalized = true, otaFlashOpen = false;
static uint32_t otaLastData = 0, otaRebootAt = 0;
static void bleRaw(const char *fmt, ...)
{
    char b[96];
    va_list ap; va_start(ap, fmt);
    int n = vsnprintf(b, sizeof b, fmt, ap);
    va_end(ap);
    if (n > 0) bleQueue((const uint8_t *)b, (size_t)min(n, (int)sizeof b - 1));
}
// Mise à jour de la C5 par la liaison UART (« !ota c5 <taille> <sha256> <carte> ») : le téléphone envoie le même
// flux brut que pour la XIAO ; le pont le range dans son tampon, vérifie le SHA-256, puis le passe à la C5 par
// morceaux de 250 octets, chacun acquitté (protocole « Firmware update » de FPVGate C5MK). La C5 vérifie à son
// tour taille, SHA-256 et image, bascule, et revient seule à l'ancienne image si elle n'est pas validée en 60 s.
static c5ota::Link c5l;
static c5ota::LineScan c5scan;
static bool c5Mode = false, c5Ready = false;
struct C5Out : c5ota::Out { void tx(const uint8_t *d, size_t n) override { BRIDGE_SERIAL.write(d, n); } };
static C5Out c5out;
static void c5Finish(const char *err)
{
    if (err) { bleRaw("OTA err %s\n", err); Serial.printf("[c5ota] échec : %s\n", err); }
    else { bleRaw("OTA done\n"); Serial.println("[c5ota] terminé"); }
    c5Mode = false; c5Ready = false; ota.reset(); otaFinalized = true;
}
static void c5Command(const char *line)
{
    if (!otaMx) otaMx = xSemaphoreCreateMutex();
    unsigned size = 0; char sha[80] = "", brd[24] = "";
    if (sscanf(line, "!ota c5 %u %79s %23s", &size, sha, brd) != 3) { bleRaw("OTA err commande\n"); return; }
    if (ota.active() || c5Mode || otaRebootAt) { bleRaw("OTA err occupé\n"); return; }
    const char *why = ota.begin(size, sha, 0x1E0000);
    if (why) { bleRaw("OTA err %s\n", why); return; }
    c5Mode = true; c5Ready = false; otaFinalized = false; otaAbort = false; otaLastData = millis();
    bleQHead = bleQLen = 0;
    c5l.begin(millis(), size, sha, brd, &c5out);
    Serial.printf("[c5ota] début : %u octets pour la carte %s\n", size, brd);
}
static void c5Loop()
{
    if (otaAbort) { otaAbort = false; if (c5l.st == c5ota::Link::QUERY || c5l.st == c5ota::Link::START || c5l.st == c5ota::Link::SEND) { c5l.abort(); c5Finish("liaison coupée"); return; } }
    c5l.tick(millis());
    if (!c5Ready && c5l.st == c5ota::Link::SEND) { c5Ready = true; otaLastData = millis(); bleRaw("OTA ready\n"); }
    if (c5Ready && c5l.wantsData() && ota.state == otalogic::RECEIVING) {
        size_t n = 0;
        if (xSemaphoreTake(otaMx, pdMS_TO_TICKS(100)) == pdTRUE) {
            n = ota.pump([](const uint8_t *d, size_t len) -> size_t { return c5l.offer(d, len); });
            xSemaphoreGive(otaMx);
        }
        if (n) bleRaw("OTA ack %lu\n", (unsigned long)ota.written);
    }
    if (ota.state == otalogic::FAILED) { c5l.abort(); c5Finish(ota.error ? ota.error : "erreur"); return; }
    if (ota.state == otalogic::RECEIVING && c5Ready && millis() - otaLastData > 15000) { c5l.abort(); c5Finish("délai dépassé (téléphone)"); return; }
    if (c5l.st == c5ota::Link::FAIL) { c5Finish(c5l.error); return; }
    if (c5l.st == c5ota::Link::DONE) c5Finish(nullptr);
}

static void otaStop(const char *why)      // abandon : la zone inactive est jetée, le firmware actuel reste en place
{
    if (otaFlashOpen) { Update.abort(); otaFlashOpen = false; }
    if (ota.state == otalogic::RECEIVING) ota.fail(why);
    if (!otaFinalized) { otaFinalized = true; bleRaw("OTA err %s\n", why); Serial.printf("[ota] abandon : %s\n", why); }
}
static void otaCommand(const char *line)
{
    if (!strncmp(line, "!ota c5", 7)) { c5Command(line); return; }
    if (!otaMx) otaMx = xSemaphoreCreateMutex();
    unsigned size = 0; char sha[80] = "";
    if (sscanf(line, "!ota begin %u %79s", &size, sha) != 2) { bleRaw("OTA err commande\n"); return; }
    if (ota.active() || otaRebootAt) { bleRaw("OTA err occupé\n"); return; }
    const char *why = ota.begin(size, sha, 0x330000);
    if (why) { bleRaw("OTA err %s\n", why); return; }
    if (!Update.begin(size, U_FLASH)) { ota.reset(); bleRaw("OTA err partition (%s)\n", Update.errorString()); return; }
    otaFlashOpen = true; otaFinalized = false; otaAbort = false; otaLastData = millis();
    bleQHead = bleQLen = 0;                       // plus rien d'ancien dans la file d'envoi
    bleRaw("OTA ready\n");
    Serial.printf("[ota] début : %u octets\n", size);
}
static void otaLoop()
{
    if (c5Mode) { c5Loop(); return; }
    if (otaAbort) { otaAbort = false; if (ota.active() || otaFlashOpen) otaStop("liaison coupée"); return; }
    if (ota.state == otalogic::RECEIVING) {
        if (millis() - otaLastData > 15000) { otaStop("délai dépassé"); return; }
        // Pont v13 : un bloc par tour, écrit sans garder le tampon : le téléphone peut continuer d'envoyer pendant l'effacement.
        // Avant, une écriture de plus de 0,5 s faisait échouer la mise à jour (« tampon occupé »).
        size_t n = 0;
        if (xSemaphoreTake(otaMx, pdMS_TO_TICKS(100)) == pdTRUE) { n = ota.take(); xSemaphoreGive(otaMx); }
        if (n) {
            bool ok = Update.write(ota.tmp, n) == n;
            if (xSemaphoreTake(otaMx, pdMS_TO_TICKS(1000)) == pdTRUE) {
                if (ok) ota.commit(n); else ota.fail("écriture flash");
                xSemaphoreGive(otaMx);
            } else ota.fail("tampon occupé");
            if (ota.state != otalogic::FAILED) { otaLastData = millis(); bleRaw("OTA ack %lu\n", (unsigned long)ota.written); }
        }
    }
    if (!otaFinalized && ota.state == otalogic::DONE) {
        otaFinalized = true;
        if (Update.end(true)) { otaFlashOpen = false; bleRaw("OTA done\n"); otaRebootAt = millis() + 2500; Serial.println("[ota] terminé, redémarrage"); }
        else { otaFlashOpen = false; bleRaw("OTA err %s\n", Update.errorString()); }
    } else if (!otaFinalized && ota.state == otalogic::FAILED) {
        otaStop(ota.error ? ota.error : "erreur");
    }
    if (otaRebootAt && (int32_t)(millis() - otaRebootAt) >= 0) ESP.restart();
}

static void bleFrame(uint8_t type, const uint8_t *payload, uint16_t len)
{
    static uint8_t f[7 + 256];
    if (len > 256) return;
    size_t n = blethin::encode(type, payload, len, f);
    bleQueue(f, n);
}
static void bleSay(const char *fmt, ...)
{
    char b[256];   // pont v13 : la ligne « bridge ble » dépassait 160 caractères et perdait sa fin
    va_list ap; va_start(ap, fmt);
    int n = vsnprintf(b, sizeof b, fmt, ap);
    va_end(ap);
    if (n > 0) bleFrame('T', (const uint8_t *)b, (uint16_t)min(n, (int)sizeof b - 1));
}

// ── Pont v10 : commande du chrono par un inter de la radio ELRS ──
// « !radio on <uid> » : l'appli demande au pont d'écouter le backpack de la radio qui a cet UID (bind phrase du
// pilote). Le Wi-Fi (ESP-NOW, canal 1) reste alors allumé même sans OSD, et chaque bascule de l'inter « DVR Rec »
// part vers le téléphone : « radio sw <0|1> n <numéro> t <ms> ». Le pont ne commande rien lui-même.
// La demande est renouvelée par l'appli ; sans nouvelle pendant RADIO_HOLD_MS (appli fermée), l'écoute s'arrête et le
// Wi-Fi s'éteint comme avant. « !radio off » l'arrête tout de suite, « !radio » donne l'état.
// « !coex 0|1 » : priorité de la radio partagée, 0 = Bluetooth (défaut, comme avant), 1 = équilibrée (essais).
#define RADIO_HOLD_MS 300000
static bool radioOn = false;
static uint32_t radioAt = 0;
static int radioCoex = 0;
static radiosw::Switch radioSw;
static void radioHeard(const uint8_t *data, uint8_t len, uint32_t at)
{
    if (!radioOn || !radioSw.feed(radiosw::parse(data, len), at)) return;
    bleSay("radio sw %d n %lu t %lu\n", radioSw.last, (unsigned long)radioSw.count, (unsigned long)at);
}
static void radioStop()
{
    if (!radioOn) return;
    radioOn = false;
    listenSet = false;
    if (wifiOn) updateSniff();
    wifiLastMsp = millis();          // le Wi-Fi s'éteint après WIFI_IDLE_OFF_MS s'il n'y a pas d'OSD
}
static void radioStart(const uint8_t uid[6])
{
    bool same = radioOn && memcmp(uid, listenUid, 6) == 0;
    radioAt = millis();
    if (same && wifiOn && sniffing) return;
    if (!same) radioSw.reset();
    flushBurst();                    // un OSD en cours part d'abord avec son propre UID
    memcpy(listenUid, uid, 6);
    listenSet = true;
    radioOn = true;
    // Même adresse que les lunettes du pilote : la XIAO reçoit alors l'ESP-NOW de la radio directement (réception
    // annoncée stable par Espressif avec le Bluetooth connecté, contrairement à l'écoute passive, gardée en secours).
    memcpy(sendAddress, uid, 6);
    if (!wifiOn) wifiUp();
    else if (!macApplied || memcmp(sendAddress, appliedMac, 6) != 0)
    {
        esp_wifi_set_mac(WIFI_IF_STA, sendAddress);
        reinitEspNow();
        memcpy(appliedMac, sendAddress, 6);
        macApplied = true;
    }
    updateSniff();
}
static void radioCommand(const char *line)
{
    const char *v = line + 6; while (*v == ' ') v++;
    if (!strncmp(v, "on", 2)) {
        v += 2; while (*v == ' ') v++;
        uint8_t uid[6];
        if (!radiosw::parseUid(v, uid)) { bleSay("radio err uid\n"); return; }
        radioStart(uid);
    } else if (!strncmp(v, "off", 3)) radioStop();
    bleSay("radio %s n %lu miss %lu last %d coex %d\n", radioOn ? "on" : "off", (unsigned long)radioSw.count,
           (unsigned long)radioSw.missed, radioSw.last, radioCoex);
}

// ── C5 host frames -> phone (lib/blethin) ──
// Latence bornée : au-delà d'un quart de file, les enregistrements RSSI ('R') attendent la fenêtre
// suivante (qui garde le pic) au lieu de s'empiler avec plusieurs secondes de retard.
static bool bleOut(const uint8_t *f, size_t n, void *)
{
    if (!bleConnected || ota.active() || c5Mode) return true;   // pendant l'OTA, plus d'enregistrements vers le téléphone
    if (n > 2 && f[2] == 'R' && bleQLen > BLE_TXQ / 4) return false;
    return bleQueue(f, n);
}
static blethin::Thinner thin;

// ── phone lines ──
static void bleLineDone()
{
    if (!bleLineLen) return;
    portENTER_CRITICAL(&bleMux);
    uint8_t next = (bleLTail + 1) % BLE_LINES;
    if (next != bleLHead) {
        memcpy(bleLines[bleLTail], bleLine, bleLineLen);
        bleLines[bleLTail][bleLineLen] = 0;
        bleLTail = next;
    }
    portEXIT_CRITICAL(&bleMux);
    bleLineLen = 0;
}
static void rxBytes(const uint8_t *d, size_t n)
{
    if (ota.active()) {           // pont v9 : pendant l'OTA, tout ce qui arrive est du firmware
        if (otaMx && xSemaphoreTake(otaMx, pdMS_TO_TICKS(500)) == pdTRUE) {
            ota.feed(d, n);
            otaLastData = millis();
            xSemaphoreGive(otaMx);
        } else ota.fail("tampon occupé");
        return;
    }
    for (size_t i = 0; i < n; i++) {
        char ch = (char)d[i];
        if (ch == '\n' || ch == '\r') bleLineDone();
        else if (bleLineLen < sizeof bleLine - 1) bleLine[bleLineLen++] = ch;
    }
}
// Pont v13 : lecture directe de ce que le téléphone écrit. La bibliothèque BLE d'Arduino (3.3.x, NimBLE) appelle onWrite dans
// une tâche créée pour chaque écriture, un intervalle radio + 5 ms plus tard, et onWrite lit alors la DERNIÈRE valeur reçue :
// si l'écriture suivante est arrivée entre-temps, un morceau est perdu et le suivant est lu deux fois. La taille est bonne, le
// contenu faux : « empreinte différente » pendant une mise à jour, et de temps en temps une commande perdue. On remplace donc,
// pour cette caractéristique, la fonction que NimBLE appelle à chaque écriture : les octets sont pris sur-le-champ, dans l'ordre.
#if defined(CONFIG_NIMBLE_ENABLED)
template <typename Tag, typename Tag::type Member> struct PrivateMember { friend typename Tag::type memberOf(Tag) { return Member; } };
struct SvcDefTag { typedef ble_gatt_svc_def *BLEService::*type; friend type memberOf(SvcDefTag); };
template struct PrivateMember<SvcDefTag, &BLEService::m_pSvcDef>;   // définition du service donnée à NimBLE (membre privé)
static ble_gatt_access_fn *rxOriginal = nullptr;
static int rxAccess(uint16_t conn, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    if (ctxt->op != BLE_GATT_ACCESS_OP_WRITE_CHR) return rxOriginal(conn, attr, ctxt, arg);
    for (const struct os_mbuf *m = ctxt->om; m; m = SLIST_NEXT(m, om_next)) rxBytes(m->om_data, m->om_len);
    return 0;
}
static bool rxDirect(BLEService *svc, BLECharacteristic *rx)
{
    ble_gatt_svc_def *def = svc->*memberOf(SvcDefTag());
    if (!def || !def[0].characteristics) return false;
    for (ble_gatt_chr_def *c = const_cast<ble_gatt_chr_def *>(def[0].characteristics); c->uuid; c++)
        if (c->arg == rx) { rxOriginal = c->access_cb; c->access_cb = rxAccess; return true; }   // relue par NimBLE à chaque écriture
    return false;
}
#else
static bool rxDirect(BLEService *, BLECharacteristic *) { return false; }
#endif
static bool rxIsDirect = false;
class RxCb : public BLECharacteristicCallbacks {   // secours seulement, si la lecture directe n'a pas pu être posée
    void onWrite(BLECharacteristic *c) override { String v = c->getValue(); rxBytes((const uint8_t *)v.c_str(), v.length()); }
};
class TxCb : public BLECharacteristicCallbacks {
    void onStatus(BLECharacteristic *, Status s, uint32_t) override
    {
        if (s == Status::ERROR_GATT) bleNotifyFailed = true;
    }
};
class ServerCb : public BLEServerCallbacks {
    void onConnect(BLEServer *) override { bleConnected = true; bleQHead = bleQLen = 0; bleBudget = BLE_BUDGET_START; bleRssiAvg = 0; bleTxpFirst = true; }
#if defined(CONFIG_NIMBLE_ENABLED)
    // Le téléphone choisit souvent une connexion lente (intervalle long, petits paquets de 27 octets) :
    // on demande 7,5-15 ms et des paquets de 251 octets.
    void onConnect(BLEServer *srv, ble_gap_conn_desc *desc) override
    {
        bleConnHandle = desc->conn_handle;
        bleApplyTxp();
        srv->updateConnParams(desc->conn_handle, 6, 12, 0, 400);
        ble_gap_set_data_len(desc->conn_handle, 251, 2120);
    }
#endif
    void onDisconnect(BLEServer *) override
    {
        bleConnected = false; bleMtu = 23; bleConnHandle = 0xFFFF;
        if (ota.active()) otaAbort = true;   // liaison coupée en plein OTA : abandon, firmware actuel intact
        if (bleTxpAuto) { bleTxpDbm = TXP_MAX_DBM; bleApplyTxp(); }   // annonce à pleine puissance : le téléphone la retrouve de loin
        BLEDevice::startAdvertising();
    }
#if defined(CONFIG_NIMBLE_ENABLED)
    void onMtuChanged(BLEServer *, ble_gap_conn_desc *, uint16_t mtu) override { bleMtu = mtu; }
#else
    void onMtuChanged(BLEServer *, esp_ble_gatts_cb_param_t *param) override { bleMtu = param->mtu.mtu; }
#endif
};

static void bleSetup()
{
    uint8_t mac[6];
    esp_read_mac(mac, ESP_MAC_BT);
    char name[24];
    snprintf(name, sizeof name, "ChronoFPV-%02X%02X", mac[4], mac[5]);
    BLEDevice::init(name);
    BLEDevice::setMTU(247);
    BLEServer *srv = BLEDevice::createServer();
    srv->setCallbacks(new ServerCb());
    BLEService *svc = srv->createService(NUS_SERVICE);
    bleTx = svc->createCharacteristic(NUS_TX, BLECharacteristic::PROPERTY_NOTIFY);
    bleTx->setCallbacks(new TxCb());
#if !defined(CONFIG_NIMBLE_ENABLED)
    bleTx->addDescriptor(new BLE2902());
#endif
    BLECharacteristic *rx = svc->createCharacteristic(NUS_RX, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
    rx->setCallbacks(new RxCb());
    svc->start();
    rxIsDirect = rxDirect(svc, rx);
    BLEAdvertising *adv = BLEDevice::getAdvertising();
    adv->addServiceUUID(NUS_SERVICE);
    adv->setScanResponse(true);
    bleApplyTxp();
    BLEDevice::startAdvertising();
    thin.out = bleOut;
    Serial.printf("[ble] advertising as %s\n", name);
}

static void bleLoop()
{
    bleTxpLoop();
    otaLoop();
    if (radioOn && (millis() - radioAt > RADIO_HOLD_MS || ota.active() || c5Mode)) radioStop();   // l'appli le redemande
    // Lines from the phone: '!' for the bridge, the rest to the C5 console.
    while (bleLHead != bleLTail) {
        char line[200];
        portENTER_CRITICAL(&bleMux);
        strcpy(line, bleLines[bleLHead]);
        bleLHead = (bleLHead + 1) % BLE_LINES;
        portEXIT_CRITICAL(&bleMux);
        if (!strncmp(line, "!ota", 4)) { otaCommand(line); continue; }
        if (c5Mode) continue;   // mise à jour de la C5 en cours : rien d'autre ne part vers elle
        if (!strncmp(line, "!radio", 6)) { radioCommand(line); continue; }   // pont v10
        if (!strncmp(line, "!coex", 5)) {
            radioCoex = atoi(line + 5) == 1 ? 1 : 0;
            esp_coex_preference_set(radioCoex ? ESP_COEX_PREFER_BALANCE : ESP_COEX_PREFER_BT);
            bleSay("coex %d\n", radioCoex);
            continue;
        }
        if (line[0] == '!') {
            if (!strncmp(line, "!merge", 6)) thin.mergeSame = atoi(line + 6) != 0;   // essais : « !merge 0 » envoie les 8 entrées
            if (!strncmp(line, "!txp", 4)) {
                const char *v = line + 4; while (*v == ' ') v++;
                if (!strncmp(v, "auto", 4)) bleTxpAuto = true;
                else { bleTxpAuto = false; bleTxpDbm = atoi(v); bleApplyTxp(); }
            }
            if (!strncmp(line, "!rate", 5)) {
                int hz = atoi(line + 5);
                bleWantAll = hz < 0; bleRateHz = hz > 0 ? (uint32_t)min(hz, 1000) : 0;
            }
            unsigned itvl = 0;
#if defined(CONFIG_NIMBLE_ENABLED)
            struct ble_gap_conn_desc d;
            if (bleConnHandle != 0xFFFF && ble_gap_conn_find(bleConnHandle, &d) == 0) itvl = d.conn_itvl * 125 / 100;
#endif
            static uint32_t lpsAt = 0, lpsCount = 0;
            uint32_t lps = 0, nowMs = millis();
            if (lpsAt && nowMs > lpsAt) lps = (uint32_t)((uint64_t)(loopCount - lpsCount) * 1000 / (nowMs - lpsAt));
            lpsAt = nowMs; lpsCount = loopCount;
            bleSay("bridge ble 13 rate %s mtu %u in %lu out %lu drops %lu budget %lu wifi %d itvl %u nerr %lu sent %lu lps %lu crc %lu merge %d/%d txp %d%s rssi %d ota 1 c5ota 1 part %s rx %d\n",
                   bleWantAll ? "all" : bleRateHz ? String(bleRateHz).c_str() : "auto", bleMtu,
                   (unsigned long)thin.recordsIn, (unsigned long)thin.recordsOut, (unsigned long)thin.drops,
                   (unsigned long)bleBudget, wifiOn ? 1 : 0, itvl, (unsigned long)bleNotifyErrors,
                   (unsigned long)bleSentBytes, (unsigned long)lps, (unsigned long)thin.crcErrors,
                   thin.mergeSame ? (int)thin.outCount : (int)thin.count, (int)thin.count, bleTxpDbm, bleTxpAuto ? " auto" : "", (int)bleRssiLast,
                   esp_ota_get_running_partition() ? esp_ota_get_running_partition()->label : "?", rxIsDirect ? 1 : 0);   // pont v13 : zone démarrée (app0 après USB), lecture directe
            continue;
        }
        BRIDGE_SERIAL.write('~');
        BRIDGE_SERIAL.write((const uint8_t *)line, strlen(line));
        BRIDGE_SERIAL.write('\n');
        bleLastKeep = millis();
    }
    if (bleConnected && !ota.active() && !c5Mode && millis() - bleLastKeep >= BLE_KEEPALIVE_MS) {
        BRIDGE_SERIAL.write((const uint8_t *)"~\n", 2);
        bleLastKeep = millis();
    }
    // A thinning window that stays open (radio stopped): close it.
    // Window size follows the pilot count; a window left open (radio stopped) closes.
    if (millis() - bleAdaptAt >= 250) {
        bleAdaptAt = millis();
        if (bleQLen > BLE_TXQ / 8)                                    // file qui se remplit : on ralentit
            bleBudget = max((uint32_t)BLE_BUDGET_MIN, bleBudget * 7 / 10);
        else if (bleQLen < BLE_TXQ / 64 && bleBudget < BLE_BUDGET_BPS)  // file vide : on remonte doucement
            bleBudget = min((uint32_t)BLE_BUDGET_BPS, bleBudget + bleBudget / 16 + 50);
    }
    thin.windowUs = bleWantAll ? 0 : blethin::windowFor(thin.outCount, bleBudget, bleRateHz);
    static uint32_t quietSince = 0;
    static uint32_t lastIn = 0;
    if (thin.recordsIn != lastIn) { lastIn = thin.recordsIn; quietSince = millis(); }
    else if (thin.isOpen() && millis() - quietSince > 50) thin.flush();
    // Notifications: full packets at once, a partial one after BLE_FLUSH_MS.
    static uint32_t retryAt = 0;
    for (int burst = 0; burst < 4; burst++) {   // jusqu'à 4 paquets par tour (intervalle de 15 ms)
    if (!bleConnected || !bleQLen) return;
    if (retryAt && (int32_t)(millis() - retryAt) < 0) return;
    retryAt = 0;
    size_t chunk = bleMtu > 3 ? bleMtu - 3 : 20;
    if (chunk > 244) chunk = 244;
    if (bleQLen < chunk && millis() - bleLastNotify < BLE_FLUSH_MS) return;
    size_t n = min(chunk, bleQLen);
    uint8_t out[244];
    for (size_t i = 0; i < n; i++) out[i] = bleQ[(bleQHead + i) % BLE_TXQ];
    bleTx->setValue(out, n);
    bleNotifyFailed = false;
    bleTx->notify();
    bleLastNotify = millis();
    if (bleNotifyFailed) { ++bleNotifyErrors; retryAt = millis() + 3; return; }   // pile pleine : même paquet au prochain tour (après BLE_FLUSH_MS ou dès qu'il est plein)
    bleQHead = (bleQHead + n) % BLE_TXQ;
    bleQLen -= n;
    bleSentBytes += n;
    }
}
#endif  // BRIDGE_BLE

// ── Arduino entry points ──────────────────────────────────────────────────────

void setup()
{
    Serial.begin(115200);
#ifdef BRIDGE_LED_PIN
    pinMode(BRIDGE_LED_PIN, OUTPUT);
    digitalWrite(BRIDGE_LED_PIN, HIGH);
#endif
    // RX バッファを拡張（既定 256B）。ESP-NOW 再初期化などで loop() が
    // 一時的に止まっても、XIAO からの OSD バースト（1 ラップ 300B 超）を
    // 取りこぼさないようにする。XIAO 側と同じ対策。
    BRIDGE_SERIAL.setRxBufferSize(4096);
    BRIDGE_SERIAL.begin(UART_BAUD, SERIAL_8N1, UART_RX_PIN, UART_TX_PIN);
    Serial.printf("[boot] ESP-NOW bridge (UART RX=GPIO%d TX=GPIO%d)\n", UART_RX_PIN, UART_TX_PIN);

    // WiFi in STA mode but NOT connected to any AP — ESP-NOW only.
    // Bluetooth bridge: Wi-Fi only while the OSD is in use (wifiUp on the first MSP frame).
#ifndef BRIDGE_BLE
    wifiUp();
#endif
#ifdef BRIDGE_BLE
    bleSetup();
    // Radio partagée Wi-Fi (ESP-NOW de l'OSD, quelques paquets) / Bluetooth (flux continu vers
    // le téléphone) : priorité au Bluetooth.
    esp_coex_preference_set(ESP_COEX_PREFER_BT);
#endif
    Serial.println("[boot] ready");
}

void loop()
{
    // UART → ESP-NOW: read MSP bytes from the host, parse, collect bursts
    // Pont v5 : lecture par blocs, et au plus UART_SLICE octets par tour. Avant, l'octet par octet ne
    // suivait pas le flux de la C5 (jusqu'à 92 Ko/s) : la boucle restait coincée ici et le Bluetooth
    // n'était servi que quelques fois par seconde (latence, file pleine, mesures jetées).
    static uint8_t rbuf[512];
    size_t slice = UART_SLICE;
    while (slice)
    {
        int avail = BRIDGE_SERIAL.available();
        if (avail <= 0) break;
        size_t want = min((size_t)avail, min(sizeof rbuf, slice));
        size_t got = BRIDGE_SERIAL.read(rbuf, want);
        if (!got) break;
        slice -= got;
        for (size_t i = 0; i < got; i++)
        {
            uint8_t b = rbuf[i];
#ifdef BRIDGE_BLE
            if (c5Mode) { c5l.feedRaw(b, millis()); const char *cl = c5scan.feed(b); if (cl) c5l.onLine(cl, millis()); continue; }
            thin.byte(b);
#endif
            if (mspFromS3.processReceivedByte(b))
            {
                wifiUp();
                wifiLastMsp = millis();
                mspPacket_t *pkt = mspFromS3.getReceivedPacket();
                handlePacketFromS3(pkt);
                mspFromS3.markPacketReceived();
            }
        }
    }
    ++loopCount;

    forwardRx();
    reportLinks();
#ifdef BRIDGE_BLE
    bleLoop();
#endif

#ifdef BRIDGE_BLE
    if (wifiOn && !burstLen && !linkWatch && !radioOn && millis() - wifiLastMsp > WIFI_IDLE_OFF_MS) wifiDown();
#endif
    // A host that never sends the closing SET_SEND_UID: the burst ends when
    // the UART goes quiet.
    if (burstLen && millis() - burstLastMs >= BURST_IDLE_MS) flushBurst();
#ifdef BRIDGE_LED_PIN
    if (ledOffAt && (int32_t)(millis() - ledOffAt) >= 0) { ledOffAt = 0; digitalWrite(BRIDGE_LED_PIN, HIGH); }
#endif
}
