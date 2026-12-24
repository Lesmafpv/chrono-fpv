// Chrono FPV Bluetooth bridge: the C5's host frames on the UART, made fit for
// Bluetooth. Portable (tested on a PC: test/test_blethin.cpp).
//  - finds A5 5A frames (CRC-16/X-25) in the UART stream, which also carries
//    MSP frames and node text;
//  - passes every frame through, except RSSI records ('R'), which are thinned:
//    per window each pilot keeps its highest filtered reading (a pass peak is
//    never lost), records are renumbered (no false "lost" count on the phone)
//    and the bridge's own drops are added to the header's drop counter.
// GPL-3.0, like the rest of the bridge.
#pragma once
#include <stdint.h>
#include <string.h>
#include <stddef.h>

namespace blethin {

#pragma pack(push, 1)
struct RHead { uint16_t seq; uint8_t count; uint8_t flags; uint32_t drops; uint32_t cycleUs; };
struct RPilot { uint32_t tUs; int16_t raw; int16_t filt; uint16_t mhz; uint8_t gain; uint8_t clips; uint8_t flags; uint8_t pad; };
#pragma pack(pop)
static_assert(sizeof(RHead) == 12, "RHead");
static_assert(sizeof(RPilot) == 14, "RPilot");

constexpr int kMaxPilots = 8;
constexpr uint16_t kMaxPayload = 1100;

inline uint16_t crc16x25(const uint8_t *p, size_t n)
{
    uint16_t c = 0xFFFF;
    for (size_t i = 0; i < n; i++) {
        c ^= p[i];
        for (int k = 0; k < 8; k++) c = (c & 1) ? (c >> 1) ^ 0x8408 : c >> 1;
    }
    return (uint16_t)~c;
}

// Writes one frame to `buf` (cap >= len + 7); returns its size.
inline size_t encode(uint8_t type, const uint8_t *payload, uint16_t len, uint8_t *buf)
{
    buf[0] = 0xA5; buf[1] = 0x5A; buf[2] = type; buf[3] = (uint8_t)len; buf[4] = (uint8_t)(len >> 8);
    memcpy(buf + 5, payload, len);
    uint16_t crc = crc16x25(buf + 2, 3 + len);
    buf[5 + len] = (uint8_t)crc; buf[6 + len] = (uint8_t)(crc >> 8);
    return 7 + (size_t)len;
}

struct Thinner {
    // Output: one whole frame. Returns false if it had no room (counted).
    bool (*out)(const uint8_t *frame, size_t n, void *ctx) = nullptr;
    void *ctx = nullptr;
    uint32_t windowUs = 0;       // 0 = every record
    uint32_t drops = 0;          // frames the output refused
    uint32_t framesIn = 0, recordsIn = 0, recordsOut = 0, crcErrors = 0;
    uint8_t count = 1;           // pilots in the last record
    // Chrono FPV (pont v6): the phone pads its pilot list to 8 entries (the C5 keeps its measured
    // size and rate), so one pilot is the same frequency 8 times. Entries of the same frequency
    // are merged before sending: the strongest filtered reading is kept, with its own C5 time
    // (flags OR-ed, clips max). The C5's measurement is unchanged; only copies are left out.
    // Pont v11: `pad` names the antenna when the C5 alternates (« ant alt », firmware bp5): the two antennas are
    // never merged together. It is 0 otherwise, so nothing changes.
    bool mergeSame = true;
    uint8_t outCount = 1;        // entries per record once merged

    void byte(uint8_t b)
    {
        if (fLen == 0) { if (b == 0xA5) fBuf[fLen++] = b; return; }
        if (fLen == 1) { if (b == 0x5A) fBuf[fLen++] = b; else fLen = (b == 0xA5) ? 1 : 0; return; }
        fBuf[fLen++] = b;
        if (fLen == 5) {
            uint16_t len = (uint16_t)(fBuf[3] | (fBuf[4] << 8));
            if (len > kMaxPayload) { fLen = 0; return; }
            fNeed = 7 + (size_t)len;
        }
        if (fLen >= 5 && fLen == fNeed) {
            uint16_t len = (uint16_t)(fBuf[3] | (fBuf[4] << 8));
            uint16_t crc = (uint16_t)(fBuf[5 + len] | (fBuf[6 + len] << 8));
            fLen = 0;
            if (crc16x25(fBuf + 2, 3 + len) != crc) { ++crcErrors; return; }
            ++framesIn;
            if (fBuf[2] == 'R') rssi(fBuf + 5, len);
            else { flush(); emit(fBuf, 7 + (size_t)len); }
        }
    }
    // Closes the open window (also when the radio stops).
    void flush()
    {
        if (!open) return;
        open = false;
        RHead h = head;
        h.seq = seq++;
        h.drops += drops;
        h.cycleUs = sumUs;
        RPilot q[kMaxPilots];
        uint8_t n = merge(p, h.count, q);
        h.count = n;
        uint8_t payload[sizeof(RHead) + kMaxPilots * sizeof(RPilot)];
        memcpy(payload, &h, sizeof h);
        memcpy(payload + sizeof h, q, n * sizeof(RPilot));
        uint8_t frame[sizeof payload + 7];
        size_t fn = encode('R', payload, (uint16_t)(sizeof h + n * sizeof(RPilot)), frame);
        if (emit(frame, fn)) ++recordsOut;
    }
    bool isOpen() const { return open; }

private:
    uint8_t fBuf[7 + kMaxPayload];
    size_t fLen = 0, fNeed = 0;
    bool open = false;
    RHead head;
    RPilot p[kMaxPilots];
    uint32_t startUs = 0, sumUs = 0;
    uint16_t seq = 0;

    // Same-frequency entries merged (first-seen order); returns the entry count.
    uint8_t merge(const RPilot *in, uint8_t n, RPilot *q) const
    {
        uint8_t m = 0;
        for (uint8_t i = 0; i < n; i++) {
            int j = -1;
            if (mergeSame) for (uint8_t k = 0; k < m; k++) if (q[k].mhz == in[i].mhz && q[k].pad == in[i].pad) { j = k; break; }
            if (j < 0) { q[m++] = in[i]; continue; }
            uint8_t fl = q[j].flags | in[i].flags, cl = q[j].clips > in[i].clips ? q[j].clips : in[i].clips;
            if (in[i].filt > q[j].filt) q[j] = in[i];
            q[j].flags = fl; q[j].clips = cl;
        }
        return m;
    }
    bool emit(const uint8_t *f, size_t n)
    {
        if (out && out(f, n, ctx)) return true;
        ++drops;
        return false;
    }
    void rssi(const uint8_t *d, uint16_t len)
    {
        if (len < sizeof(RHead)) return;
        RHead h;
        memcpy(&h, d, sizeof h);
        if (h.count == 0 || h.count > kMaxPilots || len < sizeof h + h.count * sizeof(RPilot)) return;
        ++recordsIn;
        count = h.count;
        RPilot e[kMaxPilots];
        memcpy(e, d + sizeof h, h.count * sizeof(RPilot));
        { RPilot q[kMaxPilots]; outCount = merge(e, h.count, q); }
        bool same = open && head.count == h.count && !(h.flags & 1);
        for (int i = 0; same && i < h.count; i++) if (p[i].mhz != e[i].mhz || p[i].pad != e[i].pad) same = false;
        if (!same) flush();
        if (!open) {
            open = true; head = h; memcpy(p, e, h.count * sizeof(RPilot));
            startUs = e[0].tUs; sumUs = h.cycleUs;
        } else {
            head.flags |= h.flags; head.drops = h.drops; sumUs += h.cycleUs;
            for (int i = 0; i < h.count; i++) {
                uint8_t fl = p[i].flags | e[i].flags, cl = p[i].clips > e[i].clips ? p[i].clips : e[i].clips;
                if (e[i].filt > p[i].filt) p[i] = e[i];
                p[i].flags = fl; p[i].clips = cl;
            }
        }
        if ((uint32_t)(e[0].tUs - startUs) >= windowUs) flush();
    }
};

// Window for a record of `count` pilots: fits `budgetBps` bytes per second
// (`rateHz` forces a rate), never more than 200 records per second.
// Pont v6 : `count` = entries actually sent (merged); never more than 500 records per second.
constexpr uint32_t kMinWindowUs = 2000;
inline uint32_t windowFor(uint8_t count, uint32_t budgetBps, uint32_t rateHz)
{
    if (rateHz) return 1000000UL / rateHz;
    uint32_t bytes = 7 + sizeof(RHead) + count * sizeof(RPilot);
    uint32_t us = (uint32_t)((uint64_t)bytes * 1000000ULL / budgetBps);
    return us < kMinWindowUs ? kMinWindowUs : us;
}

}  // namespace blethin
