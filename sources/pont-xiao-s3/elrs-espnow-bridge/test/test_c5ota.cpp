// Test PC de la mise à jour de la C5 : une fausse C5 parle le protocole de docs/LINK_PROTOCOL.md.
// g++ -std=c++14 -Wall -I lib/c5ota test/test_c5ota.cpp -o /tmp/test_c5 && /tmp/test_c5
#include "c5ota.h"
#include <assert.h>
#include <string>
#include <vector>
#include <deque>
#include <algorithm>
using namespace c5ota;
static int fails = 0;
#define CHECK(c) do { if (!(c)) { printf("ECHEC ligne %d : %s\n", __LINE__, #c); ++fails; } } while (0)

struct FakeC5 : Out {
    std::string board = "c5zero", version = "1.3.1-bp4"; int fw = 3; bool updateOpen = false;
    std::vector<uint8_t> img; uint32_t want = 0; bool open = false, restarted = false, rejectVerify = false;
    int dropAck = 0, corrupt = 0; std::deque<std::string> replies; std::vector<uint8_t> in; std::string line;
    int chunks = 0, qs = 0; bool confirmed = false;
    void reply(const std::string &p) { char b[160]; size_t n = makeLine(b, sizeof b, p.c_str()); replies.push_back(std::string(b, n)); }
    std::string raw;   // octets bruts de la C5 vers l'hôte (trames)
    void frame(const std::string &t) { raw += std::string("\xA5\x5A\x54", 3) + (char)t.size() + (char)0 + t + "xx"; }
    void status() { reply("S,0,30," + std::string(open ? "UPDATE" : "SCAN") + "," + std::to_string(fw) + "," + version + "," + board); }
    void tx(const uint8_t *d, size_t n) override {
        for (size_t i = 0; i < n; ++i) in.push_back(d[i]);
        for (;;) {
            if (in.empty()) return;
            if (in[0] == 0xA6) {
                if (in.size() < 2) return; size_t len = in[1]; if (in.size() < len + 3) return;
                std::vector<uint8_t> c(in.begin() + 1, in.begin() + 2 + len); uint8_t crc = in[2 + len]; in.erase(in.begin(), in.begin() + 3 + len);
                if (corrupt > 0) { --corrupt; continue; }
                if (crc8(c.data(), c.size()) != crc || !open) continue;
                uint32_t off = c[2] | c[3] << 8 | c[4] << 16 | (uint32_t)c[5] << 24; size_t dl = len - 5;
                if (off == img.size()) { img.insert(img.end(), c.begin() + 6, c.begin() + 6 + dl); ++chunks; }
                if (dropAck > 0 && off == img.size() - dl) { --dropAck; continue; }   // l'acquittement se perd : l'hôte renvoie
                reply("u,ack," + std::to_string(img.size())); continue;
            }
            uint8_t b = in[0]; in.erase(in.begin());
            if (b != '\n') { line += (char)b; continue; }
            std::string l = line; line.clear();
            if (l == "~node confirm-standalone") { if (restarted) { confirmed = true; frame("trial pending: 0\n"); } else frame("trial pending: 0\n"); continue; }
            size_t s = l.rfind('*'); std::string p = l.substr(0, s);
            if (l.size() < 4 || s == std::string::npos || xorsum(p.c_str(), p.size()) != (uint8_t)strtol(l.substr(s + 1).c_str(), nullptr, 16)) continue;
            if (p == "Q") { ++qs; status(); }
            else if (p[0] == 'U') { open = true; img.clear(); want = (uint32_t)atol(p.c_str() + 2); reply("u,ready"); }
            else if (p == "E") { if (rejectVerify || img.size() != want) { open = false; reply("u,err,verify"); } else { reply("u,done"); open = false; restarted = true; } }
            else if (p == "A") { open = false; reply("u,err,aborted"); }
        }
    }
};
// Boucle : horloge simulée, 1 ms par tour.
static bool run(Link &L, FakeC5 &c, const std::vector<uint8_t> &data, uint32_t maxMs, uint32_t &now, bool blocks = true) {
    size_t sent = 0;
    for (uint32_t t = 0; t < maxMs; ++t, ++now) {
        while (!c.replies.empty()) { std::string r = c.replies.front(); c.replies.pop_front(); LineScan sc; const char *p = nullptr; for (char ch : r) p = sc.feed((uint8_t)ch); if (p) L.onLine(p, now); }
        for (char ch : c.raw) L.feedRaw((uint8_t)ch, now); c.raw.clear();
        if (blocks && L.wantsData() && sent < data.size()) { size_t n = std::min<size_t>(4096, data.size() - sent); sent += L.offer(data.data() + sent, n); }
        L.tick(now);
        if (!L.active()) return L.st == Link::DONE;
    }
    return false;
}
static std::vector<uint8_t> image(size_t n) { std::vector<uint8_t> v(n); for (size_t i = 0; i < n; ++i) v[i] = (uint8_t)(i * 31 + 7); v[0] = 0xE9; return v; }

int main() {
    // éléments de base
    { char b[64]; size_t n = makeLine(b, sizeof b, "Q"); CHECK(n == 5 && !memcmp(b, "Q*51\n", 5)); LineScan s; const char *p = nullptr; for (size_t i = 0; i < n; ++i) p = s.feed((uint8_t)b[i]); CHECK(p && !strcmp(p, "Q")); }
    { LineScan s; const char *p = nullptr; const char *bad = "S,1,2*00\n"; for (const char *c = bad; *c; ++c) p = s.feed((uint8_t)*c); CHECK(!p);
      const uint8_t junk[] = {0xA5, 0x5A, 0x00, 0x13, 0x0A}; for (uint8_t j : junk) p = s.feed(j); CHECK(!p); }
    { uint8_t o[300]; uint8_t d[3] = {1, 2, 3}; size_t n = makeChunk(o, 0x01020304, d, 3); CHECK(n == 11 && o[0] == 0xA6 && o[1] == 8 && o[2] == 'W' && o[3] == 4 && o[6] == 1 && o[10] == crc8(o + 1, 9)); CHECK(!makeChunk(o, 0, d, 251)); }
    // transfert complet, tailles variées
    for (size_t sz : {1000u, 4096u, 4097u, 100000u, 857248u}) {
        FakeC5 c; Link L; uint32_t now = 1000; auto d = image(sz);
        CHECK(L.begin(now, (uint32_t)sz, "ab", "c5zero", &c));
        bool ok = run(L, c, d, 400000, now);
        CHECK(ok && L.st == Link::DONE); CHECK(c.img == d); CHECK(c.confirmed); CHECK(!strcmp(L.version, "1.3.1-bp4") && !strcmp(L.board, "c5zero"));
    }
    // acquittement perdu : renvoi après 300 ms ; morceau corrompu : renvoi
    { FakeC5 c; c.dropAck = 3; c.corrupt = 2; Link L; uint32_t now = 0; auto d = image(30000); L.begin(now, 30000, "ab", "c5zero", &c); CHECK(run(L, c, d, 100000, now)); CHECK(c.img == d); }
    // mauvaise carte, firmware trop ancien, C5 muette, refus à la vérification, erreur « begin »
    { FakeC5 c; c.board = "xiaoc5"; Link L; uint32_t now = 0; L.begin(now, 5000, "ab", "c5zero", &c); CHECK(!run(L, c, image(5000), 5000, now) && L.st == Link::FAIL && strstr(L.error, "carte")); CHECK(c.img.empty() && !c.open); }
    { FakeC5 c; c.fw = 2; Link L; uint32_t now = 0; L.begin(now, 5000, "ab", "c5zero", &c); CHECK(!run(L, c, image(5000), 5000, now) && strstr(L.error, "trop ancienne")); }
    { struct Mute : Out { void tx(const uint8_t *, size_t) override {} } m; Link L; uint32_t now = 0; L.begin(now, 5000, "ab", "c5zero", &m);
      for (uint32_t t = 0; t < 6000 && L.active(); ++t, ++now) L.tick(now); CHECK(L.st == Link::FAIL && strstr(L.error, "ne répond pas")); }
    { FakeC5 c; c.rejectVerify = true; Link L; uint32_t now = 0; auto d = image(9000); L.begin(now, 9000, "ab", "c5zero", &c); CHECK(!run(L, c, d, 100000, now) && L.st == Link::FAIL && strstr(L.error, "verify")); }
    // annulation : « A » envoyé, la C5 referme
    { FakeC5 c; Link L; uint32_t now = 0; auto d = image(50000); L.begin(now, 50000, "ab", "c5zero", &c); run(L, c, d, 50, now); L.abort(); CHECK(L.st == Link::FAIL); c.tx((const uint8_t *)"", 0); CHECK(!c.open); }
    // la nouvelle image ne répond jamais : échec signalé (la C5 reviendra seule à l'ancienne)
    { FakeC5 c; Link L; uint32_t now = 0; auto d = image(8000); L.begin(now, 8000, "ab", "c5zero", &c);
      for (uint32_t t = 0; t < 120000 && L.active(); ++t, ++now) {
        while (!c.replies.empty()) { std::string r = c.replies.front(); c.replies.pop_front(); LineScan sc; const char *p = nullptr; for (char ch : r) p = sc.feed((uint8_t)ch); if (p) L.onLine(p, now); }
        c.raw.clear(); static size_t sent; if (t == 0) sent = 0; if (L.wantsData() && sent < d.size()) sent += L.offer(d.data() + sent, std::min<size_t>(4096, d.size() - sent)); L.tick(now); }
      CHECK(L.st == Link::FAIL && strstr(L.error, "ne répond pas")); }
    printf(fails ? "test_c5ota : %d ECHEC(S)\n" : "test_c5ota : tout OK\n", fails);
    return fails != 0;
}
