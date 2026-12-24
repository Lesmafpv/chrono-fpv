// PC test for lib/blethin: g++ -std=c++14 -I lib/blethin test/test_blethin.cpp
#include "blethin.h"
#include <assert.h>
#include <stddef.h>
#include <stdio.h>
#include <vector>
using namespace blethin;

static std::vector<std::vector<uint8_t>> got;
static size_t room = 1 << 30;
static bool out(const uint8_t *f, size_t n, void *) {
    if (n > room) return false;
    got.emplace_back(f, f + n);
    return true;
}
static void feed(Thinner &t, const std::vector<uint8_t> &b) { for (uint8_t x : b) t.byte(x); }
static std::vector<uint8_t> frame(uint8_t type, const std::vector<uint8_t> &p) {
    std::vector<uint8_t> f(p.size() + 7);
    encode(type, p.data(), (uint16_t)p.size(), f.data());
    return f;
}
static std::vector<uint8_t> rec(uint16_t seq, uint32_t t, std::vector<int16_t> filt, uint32_t drops = 0, uint8_t flags = 0,
                                std::vector<uint16_t> mhz = {}) {
    RHead h{seq, (uint8_t)filt.size(), flags, drops, 1000};
    std::vector<uint8_t> p(sizeof h + filt.size() * sizeof(RPilot));
    memcpy(p.data(), &h, sizeof h);
    for (size_t i = 0; i < filt.size(); i++) {
        RPilot e{t + (uint32_t)i * 100, (int16_t)(filt[i] - 50), filt[i], mhz.empty() ? (uint16_t)(5658 + 37 * i) : mhz[i], 40, 0, 0, 0};
        memcpy(p.data() + sizeof h + i * sizeof e, &e, sizeof e);
    }
    return frame('R', p);
}
static RHead headOf(const std::vector<uint8_t> &f) { RHead h; memcpy(&h, f.data() + 5, sizeof h); return h; }
static RPilot pilotOf(const std::vector<uint8_t> &f, int i) { RPilot e; memcpy(&e, f.data() + 5 + sizeof(RHead) + i * sizeof e, sizeof e); return e; }
static bool crcOk(const std::vector<uint8_t> &f) {
    uint16_t len = f[3] | (f[4] << 8);
    return crc16x25(f.data() + 2, 3 + len) == (uint16_t)(f[5 + len] | (f[6 + len] << 8));
}

int main() {
    int checks = 0;
#define CHECK(c) do { assert(c); ++checks; } while (0)
    // 1. text frames pass through untouched, among MSP and node noise
    { Thinner t; t.out = out; got.clear();
      auto txt = frame('T', {'o', 'k', '\n'});
      std::vector<uint8_t> noise = {'$', 'X', '<', 0, 0xA5, 1, 2, 'F', ',', '1', '\n'};
      feed(t, noise); feed(t, txt); feed(t, noise);
      CHECK(got.size() == 1 && got[0] == txt); }
    // 2. corrupted frame dropped, next one found
    { Thinner t; t.out = out; got.clear();
      auto a = frame('T', {'a'}); a[5] ^= 0xFF; auto b = frame('T', {'b'});
      feed(t, a); feed(t, b);
      CHECK(t.crcErrors == 1 && got.size() == 1 && got[0] == b); }
    // 3. every record when windowUs = 0, renumbered from 0
    { Thinner t; t.out = out; got.clear();
      for (int i = 0; i < 5; i++) feed(t, rec(1000 + i * 3, 1000 * i, {100}));
      CHECK(got.size() == 5);
      for (int i = 0; i < 5; i++) CHECK(headOf(got[i]).seq == i && crcOk(got[i])); }
    // 4. 1 kHz -> 5 ms windows keep the peak and its timestamp
    { Thinner t; t.out = out; t.windowUs = 5000; got.clear();
      int16_t v[] = {10, 20, 300, 40, 50, 60, 70, 900, 80, 90, 1};
      for (int i = 0; i < 11; i++) feed(t, rec(i, 1000 * i, {v[i]}));
      t.flush();
      // windows: records 0-5 (closed at t = 5 ms) and 6-10 (closed by flush)
      CHECK(got.size() == 2);
      CHECK(pilotOf(got[0], 0).filt == 300 && pilotOf(got[0], 0).tUs == 2000);
      CHECK(pilotOf(got[1], 0).filt == 900 && pilotOf(got[1], 0).tUs == 7000);
      CHECK(headOf(got[0]).cycleUs == 6000 && headOf(got[1]).cycleUs == 5000);
      CHECK(headOf(got[1]).seq == 1 && t.recordsIn == 11 && t.recordsOut == 2); }
    // 5. per pilot, independently
    { Thinner t; t.out = out; t.windowUs = 3000; got.clear();
      feed(t, rec(0, 0, {5, 500})); feed(t, rec(1, 1000, {600, 6})); feed(t, rec(2, 2000, {7, 7})); feed(t, rec(3, 3000, {1, 1}));
      CHECK(got.size() == 1 && pilotOf(got[0], 0).filt == 600 && pilotOf(got[0], 1).filt == 500 && headOf(got[0]).count == 2); }
    // 6. a settings change or another pilot set closes the window first
    { Thinner t; t.out = out; t.windowUs = 100000; got.clear();
      feed(t, rec(0, 0, {5})); feed(t, rec(1, 1000, {9}, 0, 1)); feed(t, rec(2, 2000, {9}, 0, 0, {5800}));
      t.flush();
      CHECK(got.size() == 3 && (headOf(got[1]).flags & 1)); }
    // 7. output full: drops counted and reported in the next record's header
    { Thinner t; t.out = out; got.clear();
      room = 0; feed(t, rec(0, 0, {1}, 7)); feed(t, rec(1, 1000, {1}, 7)); room = 1 << 30;
      feed(t, rec(2, 2000, {1}, 7));
      CHECK(t.drops == 2 && got.size() == 1 && headOf(got[0]).drops == 9); }
    // 8. window sizes
    CHECK(windowFor(1, 12000, 0) == 2750);   // pont v6 : plancher 2 ms (500/s) au lieu de 5 ms
    CHECK(windowFor(8, 12000, 0) > 10000 && windowFor(8, 12000, 0) < 11500);
    CHECK(windowFor(1, 12000, 50) == 20000);
    // 9. a captured record split across arbitrary chunk boundaries
    { Thinner t; t.out = out; got.clear();
      std::vector<uint8_t> all; for (int i = 0; i < 20; i++) { auto r = rec(i, 1000 * i, {(int16_t)i}); all.insert(all.end(), r.begin(), r.end()); }
      for (size_t i = 0; i < all.size(); i += 7) feed(t, std::vector<uint8_t>(all.begin() + i, all.begin() + std::min(all.size(), i + 7)));
      CHECK(got.size() == 20 && t.crcErrors == 0); }
        // 13. pont v6: same frequency 8 times (one pilot padded to 8) -> one entry, the strongest
    { Thinner t; t.out = out; got.clear();
      std::vector<uint16_t> one(8, 5658);
      feed(t, rec(1, 1000, {10, 20, 300, 40, 50, 60, 70, 80}, 0, 0, one));
      CHECK(got.size() == 1 && headOf(got[0]).count == 1 && crcOk(got[0]));
      RPilot e = pilotOf(got[0], 0);
      CHECK(e.filt == 300 && e.mhz == 5658 && e.tUs == 1000 + 2 * 100);
      CHECK(got[0].size() == 7 + sizeof(RHead) + sizeof(RPilot)); }
    // 14. two pilots padded (a,b,a,b,...) -> two entries, order kept, each its own peak
    { Thinner t; t.out = out; got.clear();
      std::vector<uint16_t> two = {5658, 5695, 5658, 5695, 5658, 5695, 5658, 5695};
      feed(t, rec(1, 5000, {1, 2, 3, 400, 5, 6, 700, 8}, 0, 0, two));
      CHECK(headOf(got[0]).count == 2);
      CHECK(pilotOf(got[0], 0).mhz == 5658 && pilotOf(got[0], 0).filt == 700);
      CHECK(pilotOf(got[0], 1).mhz == 5695 && pilotOf(got[0], 1).filt == 400); }
    // 15. merge off (sweep-like distinct list unaffected anyway): 8 entries kept
    { Thinner t; t.out = out; t.mergeSame = false; got.clear();
      std::vector<uint16_t> one(8, 5658);
      feed(t, rec(1, 1000, {1, 2, 3, 4, 5, 6, 7, 8}, 0, 0, one));
      CHECK(headOf(got[0]).count == 8); }
    // 16. window size follows the merged size: 1 pilot is 4x smaller than 8 entries
    { CHECK(windowFor(1, 12000, 0) < windowFor(8, 12000, 0) / 3); CHECK(windowFor(1, 1000000, 0) == kMinWindowUs); }
    // 17. pont v11 : deux antennes en alternance (firmware bp5) : une entrée par antenne, jamais mélangées, chacune son pic et son heure
    { Thinner t; t.out = out; got.clear();
      std::vector<uint16_t> one(8, 5658);
      auto f = rec(1, 1000, {10, 500, 300, 40, 50, 600, 70, 80}, 0, 0, one);
      auto mark = [](std::vector<uint8_t> f) { std::vector<uint8_t> p(f.begin() + 5, f.end() - 2);
        for (int i = 0; i < 8; i++) p[sizeof(RHead) + i * sizeof(RPilot) + offsetof(RPilot, pad)] = (uint8_t)(0x80 | (i & 1)); return frame('R', p); };
      feed(t, mark(f));
      CHECK(got.size() == 1 && headOf(got[0]).count == 2 && t.outCount == 2 && crcOk(got[0]));
      RPilot a = pilotOf(got[0], 0), b = pilotOf(got[0], 1);
      CHECK(a.pad == 0x80 && a.filt == 300 && a.tUs == 1200);
      CHECK(b.pad == 0x81 && b.filt == 600 && b.tUs == 1500);
      // fenêtre : le passage d'une antenne à deux (ou l'inverse) ferme la fenêtre en cours, rien n'est mélangé
      Thinner w; w.out = out; w.windowUs = 1000000; got.clear();
      feed(w, rec(1, 1000, {1, 2, 3, 4, 5, 6, 7, 8}, 0, 0, one)); CHECK(got.empty());
      feed(w, mark(rec(2, 2000, {9, 9, 9, 9, 9, 9, 9, 9}, 0, 0, one)));
      CHECK(got.size() == 1 && headOf(got[0]).count == 1 && pilotOf(got[0], 0).filt == 8 && pilotOf(got[0], 0).pad == 0); }
printf("blethin: %d checks passed\n", checks);
}
