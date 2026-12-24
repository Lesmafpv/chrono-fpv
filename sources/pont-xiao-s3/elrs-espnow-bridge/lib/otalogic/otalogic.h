// Chrono FPV pont v9 : logique de la mise à jour OTA par Bluetooth (sans dépendance Arduino : testée sur PC,
// voir test/test_otalogic.cpp). Le pont reçoit le firmware dans un tampon circulaire, l'écrit par blocs
// dans la zone inactive (Update.write) et calcule son SHA-256 ; la zone active n'est jamais touchée avant
// la fin : une coupure ou une erreur en cours de route ne change rien au firmware qui tourne.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>

namespace otalogic {

// ── SHA-256 (domaine public, FIPS 180-4) ──
struct Sha256 {
    uint32_t h[8]; uint8_t buf[64]; uint64_t total; size_t fill;
    void reset() {
        static const uint32_t i[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
        memcpy(h, i, sizeof h); total = 0; fill = 0;
    }
    static uint32_t ror(uint32_t x, int n) { return (x >> n) | (x << (32 - n)); }
    void block(const uint8_t *p) {
        static const uint32_t K[64] = {
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be,
            0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa,
            0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85,
            0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
            0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f,
            0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2};
        uint32_t w[64];
        for (int i = 0; i < 16; i++) w[i] = (uint32_t)p[i * 4] << 24 | (uint32_t)p[i * 4 + 1] << 16 | (uint32_t)p[i * 4 + 2] << 8 | p[i * 4 + 3];
        for (int i = 16; i < 64; i++) {
            uint32_t s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >> 3);
            uint32_t s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }
        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; i++) {
            uint32_t S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25), ch = (e & f) ^ (~e & g);
            uint32_t t1 = hh + S1 + ch + K[i] + w[i];
            uint32_t S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22), mj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t t2 = S0 + mj;
            hh = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    void update(const uint8_t *d, size_t n) {
        total += n;
        while (n) {
            size_t k = 64 - fill; if (k > n) k = n;
            memcpy(buf + fill, d, k); fill += k; d += k; n -= k;
            if (fill == 64) { block(buf); fill = 0; }
        }
    }
    void final(char hex[65]) {
        uint64_t bits = total * 8;
        uint8_t pad = 0x80; update(&pad, 1);
        uint8_t z = 0; while (fill != 56) update(&z, 1);
        uint8_t l[8]; for (int i = 0; i < 8; i++) l[i] = (uint8_t)(bits >> (56 - 8 * i));
        update(l, 8);
        static const char *x = "0123456789abcdef";
        for (int i = 0; i < 8; i++) for (int j = 0; j < 4; j++) { uint8_t v = (uint8_t)(h[i] >> (24 - 8 * j)); hex[i * 8 + j * 2] = x[v >> 4]; hex[i * 8 + j * 2 + 1] = x[v & 15]; }
        hex[64] = 0;
    }
};

// ── Session de réception ──
enum State : uint8_t { IDLE, RECEIVING, DONE, FAILED };
static const size_t RING = 16384;     // tampon d'entrée (le téléphone n'envoie jamais plus de 8 Ko sans accusé)
static const size_t BLOCK = 4096;     // taille d'une écriture en flash

struct Session {
    State state = IDLE;
    uint32_t size = 0, received = 0, written = 0;
    char want[65];
    const char *error = nullptr;
    uint8_t ring[RING]; size_t head = 0, len = 0;
    Sha256 sha;
    uint8_t tmp[BLOCK];

    bool active() const { return state == RECEIVING; }
    void reset() { state = IDLE; size = received = written = 0; head = len = 0; error = nullptr; want[0] = 0; }

    // nullptr si accepté, sinon la raison du refus.
    const char *begin(uint32_t sz, const char *hex64, uint32_t maxSize) {
        reset();
        if (sz < 1024 || sz > maxSize) return "taille";
        if (!hex64 || strlen(hex64) != 64) return "empreinte";
        for (int i = 0; i < 64; i++) {
            char c = hex64[i];
            want[i] = (c >= 'A' && c <= 'F') ? (char)(c + 32) : c;
            if (!((want[i] >= '0' && want[i] <= '9') || (want[i] >= 'a' && want[i] <= 'f'))) return "empreinte";
        }
        want[64] = 0;
        size = sz; sha.reset(); state = RECEIVING;
        return nullptr;
    }
    // Reçoit des octets du téléphone. false = refusé (trop de données ou tampon plein) : la session échoue.
    bool feed(const uint8_t *d, size_t n) {
        if (state != RECEIVING) return false;
        if ((uint64_t)received + n > size) return fail("trop de données");
        if (len + n > RING) return fail("tampon plein");
        for (size_t i = 0; i < n; i++) ring[(head + len + i) % RING] = d[i];
        len += n; received += (uint32_t)n;
        return true;
    }
    bool fail(const char *why) { state = FAILED; error = why; return false; }

    // Écrit en flash tout bloc complet disponible (ou le reste à la fin). write(data, n) doit renvoyer n.
    // Renvoie le nombre d'octets écrits à ce tour ; à la fin, state passe à DONE ou FAILED (SHA différent).
    template <typename W> size_t pump(W write) {
        if (state != RECEIVING) return 0;
        size_t total = 0;
        for (;;) {
            size_t remainingAll = size - written;
            size_t n = len < BLOCK ? len : BLOCK;
            if (n == 0) break;
            if (n < BLOCK && n < remainingAll) break;   // attendre un bloc complet (sauf le reste final)
            for (size_t i = 0; i < n; i++) tmp[i] = ring[(head + i) % RING];
            if (write(tmp, n) != n) { fail("écriture flash"); return total; }
            sha.update(tmp, n);
            head = (head + n) % RING; len -= n; written += (uint32_t)n; total += n;
            if (written == size) break;
        }
        finish();
        return total;
    }
    void finish() {
        if (written != size) return;
        char got[65]; sha.final(got);
        if (strcmp(got, want) != 0) fail("empreinte différente");
        else state = DONE;
    }

    // Pont v13 : la même chose en deux temps, pour ne pas bloquer la réception pendant l'écriture en flash (l'effacement de 64 Ko
    // peut durer plusieurs dixièmes de seconde). take() copie le prochain bloc dans tmp (0 : rien à écrire) ; après l'écriture,
    // commit() le compte. feed() peut être appelé entre les deux : il n'ajoute qu'à la fin du tampon.
    size_t take() {
        if (state != RECEIVING) return 0;
        size_t left = size - written, n = len < BLOCK ? len : BLOCK;
        if (n == 0 || (n < BLOCK && n < left)) return 0;
        for (size_t i = 0; i < n; i++) tmp[i] = ring[(head + i) % RING];
        return n;
    }
    void commit(size_t n) {
        if (state != RECEIVING || n > len) return;
        sha.update(tmp, n);
        head = (head + n) % RING; len -= n; written += (uint32_t)n;
        finish();
    }
};

}  // namespace otalogic
