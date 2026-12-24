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
    // pont v12 : écriture en deux temps, des données arrivent pendant l'écriture ; même résultat
    for (size_t size : {1024u, 4096u, 4097u, 100000u, 1158832u}) {
        auto d = data(size, 5); Session s; assert(!s.begin((uint32_t)size, shaOf(d).c_str(), 3300000));
        Flash f; size_t pos = 0, step = 11;
        auto more = [&]() { while (pos < size && s.len + 244 <= 12288) { size_t n = std::min(size - pos, step); step = step % 244 + 53; if (step > 244) step = 244; assert(s.feed(d.data() + pos, n)); pos += n; if (step % 5 == 0) break; } };
        for (int guard = 0; s.state == RECEIVING && guard < 200000; guard++) { more(); size_t n = s.take(); if (!n) continue; std::vector<uint8_t> block(s.tmp, s.tmp + n); more(); assert(std::equal(block.begin(), block.end(), s.tmp)); f(s.tmp, n); s.commit(n); }
        assert(s.state == DONE && f.mem == d && s.written == size); tests++;
    }
    { auto d = data(9000); Session s; s.begin(9000, shaOf(data(9000, 3)).c_str(), 3300000); s.feed(d.data(), 9000); while (size_t n = s.take()) s.commit(n); assert(s.state == FAILED && std::string(s.error) == "empreinte différente"); assert(s.take() == 0); tests++; }
    // Reproduction du défaut des ponts v9 à v12 : chaque écriture est lue `late` ms plus tard, et c'est la DERNIÈRE valeur reçue qui
    // est lue. Un seul paquet arrivé trop tôt suffit : bonne taille, contenu faux. Lecture directe (v13) ou pause : tout est juste.
    {
        const size_t N = 1158832; auto d = data(N, 9); std::string want = shaOf(d);
        auto send = [&](bool direct, int late, int gap, int early) {
            Session s; assert(!s.begin((uint32_t)N, want.c_str(), 3300000)); Flash f; size_t cnt = (N + 243) / 244; std::vector<long> at(cnt); long t = 0;
            for (size_t i = 0; i < cnt; i++) { at[i] = t; t += (early && i == 2000) ? early : gap; }
            for (size_t i = 0; i < cnt && s.state == RECEIVING; i++) {
                size_t j = i; if (!direct) while (j + 1 < cnt && at[j + 1] <= at[i] + late) j++;
                size_t o = j * 244; s.feed(d.data() + o, std::min<size_t>(244, N - o)); s.pump(std::ref(f));
            }
            return s.state == DONE ? std::string("ok") : std::string(s.error ? s.error : "?");
        };
        assert(send(false, 20, 30, 0) == "ok");                         // téléphone lent : ça passe (cas de la C5)
        assert(send(false, 20, 30, 15) == "empreinte différente");      // un seul paquet 15 ms après le précédent : le message observé
        assert(send(true, 20, 1, 0) == "ok");                           // v13 : lecture directe, envoi rapide
        assert(send(false, 20, 45, 0) == "ok"); tests++;                // appli avec un ancien pont : 15 ms de réponse + 30 ms de pause
    }
    printf("test_otalogic : %d OK\n", tests);
    return 0;
}
