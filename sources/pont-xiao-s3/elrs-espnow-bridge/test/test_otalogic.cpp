// Test PC de lib/otalogic : g++ -std=c++14 -I lib/otalogic test/test_otalogic.cpp && ./a.out
#include "otalogic.h"
#include <assert.h>
#include <stdio.h>
#include <vector>
#include <string>
using namespace otalogic;

static std::string shaOf(const std::vector<uint8_t> &d) { Sha256 s; s.reset(); s.update(d.data(), d.size()); char h[65]; s.final(h); return h; }
static std::vector<uint8_t> data(size_t n, uint8_t seed = 1) { std::vector<uint8_t> v(n); uint32_t x = seed * 2654435761u; for (auto &b : v) { x = x * 1664525u + 1013904223u; b = (uint8_t)(x >> 24); } return v; }

struct Flash { std::vector<uint8_t> mem; bool fail = false; size_t operator()(const uint8_t *d, size_t n) { if (fail) return 0; mem.insert(mem.end(), d, d + n); return n; } };

static void run(Session &s, const std::vector<uint8_t> &d, Flash &f) {   // comme le téléphone : 8 Ko au plus sans accusé
    for (size_t pos = 0; pos < d.size();) { size_t n = std::min<size_t>(8192, d.size() - pos); if (!s.feed(d.data() + pos, n)) return; pos += n; s.pump(std::ref(f)); }
}

int main() {
    int tests = 0;
    // SHA-256 : vecteurs connus
    { std::string a = "abc"; Sha256 s; s.reset(); s.update((const uint8_t *)a.data(), a.size()); char h[65]; s.final(h);
      assert(std::string(h) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"); tests++; }
    { Sha256 s; s.reset(); char h[65]; s.final(h); assert(std::string(h) == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"); tests++; }
    { std::string m = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"; Sha256 s; s.reset(); s.update((const uint8_t *)m.data(), m.size()); char h[65]; s.final(h);
      assert(std::string(h) == "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"); tests++; }
    // transfert complet par petits morceaux (octets pairs/impairs, tailles variées)
    for (size_t size : {1024u, 4095u, 4096u, 4097u, 100000u, 1125936u}) {
        auto d = data(size); std::string want = shaOf(d);
        Session s; assert(!s.begin((uint32_t)size, want.c_str(), 3300000));
        Flash f; size_t pos = 0, step = 1;
        while (pos < size) {
            size_t n = std::min(size - pos, step); step = step % 244 + 37;
            assert(s.feed(d.data() + pos, n)); pos += n;
            if (s.len >= 8192) s.pump(std::ref(f));     // le téléphone n'envoie pas plus de 8 Ko sans accusé
            else if (pos % 3 == 0) s.pump(std::ref(f));
        }
        s.pump(std::ref(f));
        assert(s.state == DONE); assert(f.mem == d); assert(s.written == size); tests++;
    }
    // empreinte différente : refus, mais tout est écrit dans la zone inactive seulement
    { auto d = data(50000); std::string bad = shaOf(data(50000, 2)); Session s; assert(!s.begin(50000, bad.c_str(), 3300000));
      Flash f; run(s, d, f); assert(s.state == FAILED && std::string(s.error) == "empreinte différente"); tests++; }
    // empreinte en majuscules acceptée
    { auto d = data(2048); std::string w = shaOf(d); for (auto &c : w) c = (char)toupper(c); Session s; assert(!s.begin(2048, w.c_str(), 3300000)); Flash f; s.feed(d.data(), d.size()); s.pump(std::ref(f)); assert(s.state == DONE); tests++; }
    // refus de begin
    { Session s; assert(s.begin(10, std::string(64, 'a').c_str(), 3300000)); assert(s.begin(4000000, std::string(64, 'a').c_str(), 3300000));
      assert(s.begin(2048, "xyz", 3300000)); assert(s.begin(2048, std::string(64, 'g').c_str(), 3300000)); assert(s.state == IDLE); tests++; }
    // trop de données, tampon plein, écriture flash en échec
    { auto d = data(2048); Session s; s.begin(2048, shaOf(d).c_str(), 3300000); Flash f; s.feed(d.data(), 2048); assert(!s.feed(d.data(), 1) && s.state == FAILED && std::string(s.error) == "trop de données"); tests++; }
    { auto d = data(100000); Session s; s.begin(100000, shaOf(d).c_str(), 3300000); assert(s.feed(d.data(), RING)); assert(!s.feed(d.data(), 1) && std::string(s.error) == "tampon plein"); tests++; }
    { auto d = data(8192); Session s; s.begin(8192, shaOf(d).c_str(), 3300000); Flash f; f.fail = true; s.feed(d.data(), 8192); s.pump(std::ref(f)); assert(s.state == FAILED && std::string(s.error) == "écriture flash"); tests++; }
    // aucune écriture avant un bloc complet
    { auto d = data(10000); Session s; s.begin(10000, shaOf(d).c_str(), 3300000); Flash f; s.feed(d.data(), 4000); assert(s.pump(std::ref(f)) == 0 && f.mem.empty()); s.feed(d.data() + 4000, 96); assert(s.pump(std::ref(f)) == 4096); tests++; }
    // la session redémarre proprement après un échec
    { auto d = data(3000); Session s; s.begin(3000, std::string(64, '0').c_str(), 3300000); Flash f; s.feed(d.data(), 3000); s.pump(std::ref(f)); assert(s.state == FAILED);
      assert(!s.begin(3000, shaOf(d).c_str(), 3300000)); Flash g; s.feed(d.data(), 3000); s.pump(std::ref(g)); assert(s.state == DONE); tests++; }
    printf("test_otalogic : %d OK\n", tests);
    return 0;
}
