// Mise à jour du firmware de la C5 par la liaison UART de la XIAO (pont v9) : logique pure, sans Arduino.
// Protocole : docs/LINK_PROTOCOL.md de FPVGate C5MK (« Firmware update », firmware 3), côté hôte.
//   U,<octets>,<sha256> → u,ready ; chunks 0xA6 len 'W' offset data crc8 → u,ack,<suite> ; E → u,done ; A = abandon.
// La C5 vérifie la taille et le SHA-256, l'image, bascule, puis revient seule à l'ancienne image si elle n'a pas
// reçu la validation (« node confirm-standalone ») dans les 60 s (essai) : c'est ce qui protège contre une image qui ne démarre pas.
#ifndef C5OTA_H
#define C5OTA_H
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

namespace c5ota {

inline uint8_t crc8(const uint8_t *p, size_t n) {
    uint8_t c = 0;
    for (size_t i = 0; i < n; ++i) { c ^= p[i]; for (int b = 0; b < 8; ++b) c = (uint8_t)(c & 0x80 ? (c << 1) ^ 0x07 : c << 1); }
    return c;
}
inline uint8_t xorsum(const char *p, size_t n) { uint8_t x = 0; for (size_t i = 0; i < n; ++i) x ^= (uint8_t)p[i]; return x; }

// « payload*HH\n » (HH = XOR des octets du payload, hexadécimal majuscule).
inline size_t makeLine(char *out, size_t cap, const char *payload) {
    size_t n = strlen(payload);
    if (n + 5 > cap) return 0;
    memcpy(out, payload, n);
    snprintf(out + n, cap - n, "*%02X\n", (unsigned)xorsum(payload, n));
    return n + 4;
}
// Un morceau : 0xA6, len (= 5 + n), 'W', offset u32 LE, données, crc8 (sur len et le contenu).
constexpr size_t kChunkMax = 250;
inline size_t makeChunk(uint8_t *out, uint32_t off, const uint8_t *d, size_t n) {
    if (n == 0 || n > kChunkMax) return 0;
    out[0] = 0xA6; out[1] = (uint8_t)(5 + n); out[2] = 'W';
    out[3] = (uint8_t)off; out[4] = (uint8_t)(off >> 8); out[5] = (uint8_t)(off >> 16); out[6] = (uint8_t)(off >> 24);
    memcpy(out + 7, d, n);
    out[7 + n] = crc8(out + 1, 1 + 5 + n);
    return 8 + n;
}

// Lignes de la C5 au milieu d'un flux qui peut encore contenir des trames binaires : une ligne n'est rendue
// que si elle finit par « *HH » correct.
class LineScan {
public:
    const char *feed(uint8_t b) {
        if (b == '\n' || b == '\r') {
            size_t n = len_; len_ = 0;
            if (n < 4 || buf_[n - 3] != '*') return nullptr;
            char h[3] = { buf_[n - 2], buf_[n - 1], 0 };
            char *e; long v = strtol(h, &e, 16);
            if (*e || (uint8_t)v != xorsum(buf_, n - 3)) return nullptr;
            buf_[n - 3] = 0;
            return buf_;
        }
        if (len_ >= sizeof buf_ - 1) { len_ = 0; return nullptr; }
        buf_[len_++] = (char)b;
        return nullptr;
    }
private:
    char buf_[120];
    size_t len_ = 0;
};

struct Out { virtual void tx(const uint8_t *d, size_t n) = 0; virtual ~Out() {} };

class Link {
public:
    enum St { IDLE, QUERY, START, SEND, FINISH, CONFIRM, DONE, FAIL };
    St st = IDLE;
    const char *error = "";
    char board[24] = "", version[24] = "";
    uint32_t size = 0, accepted = 0;   // octets du firmware pris en charge (sorties du tampon du pont)

    bool active() const { return st == QUERY || st == START || st == SEND || st == FINISH || st == CONFIRM; }
    // Peut-on aller chercher le firmware dans le tampon ? (Session::pump)
    bool wantsData() const { return st == SEND && !pend_; }

    bool begin(uint32_t now, uint32_t sz, const char *sha, const char *wantBoard, Out *o) {
        if (active()) return false;
        out_ = o; size = sz; accepted = 0; error = ""; pend_ = false; blkLen_ = 0; pos_ = 0; tries_ = 0;
        snprintf(sha_, sizeof sha_, "%s", sha); snprintf(want_, sizeof want_, "%s", wantBoard);
        board[0] = version[0] = 0;
        st = QUERY; t0_ = now; last_ = now; sendQ();
        return true;
    }
    // Un bloc du firmware (jusqu'à 4096 octets) : accepté en entier ou refusé (0).
    size_t offer(const uint8_t *d, size_t n) {
        if (!wantsData() || n == 0 || n > sizeof blk_) return 0;
        memcpy(blk_, d, n); blkLen_ = n; blkBase_ = accepted; pos_ = 0; accepted += (uint32_t)n; pend_ = true; tries_ = 0;
        sendChunk(last_);
        return n;
    }
    void onLine(const char *p, uint32_t now) {
        if (!active()) return;
        if (!strncmp(p, "u,err", 5)) { const char *w = p[5] == ',' ? p + 6 : "?"; fail(w, false); snprintf(errBuf_, sizeof errBuf_, "C5 : %s", w); error = errBuf_; return; }
        if (st == QUERY && p[0] == 'S' && p[1] == ',') { onStatus(p, now); return; }
        if (st == START && !strcmp(p, "u,ready")) { st = SEND; last_ = now; return; }
        if (st == SEND && !strncmp(p, "u,ack,", 6)) { onAck((uint32_t)strtoul(p + 6, nullptr, 10), now); return; }
        if (st == FINISH && !strcmp(p, "u,done")) { st = CONFIRM; t0_ = now; last_ = now; return; }
    }
    void tick(uint32_t now) {
        switch (st) {
        case QUERY:
            if (now - t0_ > 4000) { fail("la C5 ne répond pas (fils TX/RX, ou firmware sans mise à jour par la liaison)", true); return; }
            if (now - last_ >= 500) { last_ = now; sendQ(); }
            break;
        case START: if (now - last_ > 25000) fail("la C5 n'a pas préparé sa zone (délai)", true); break;
        case SEND:
            if (pend_) {
                if (now - last_ >= 300) { if (++tries_ >= 10) { fail("la C5 ne répond plus pendant l'envoi", true); return; } sendChunk(now); }
            } else if (accepted == size) { sendLine("E"); st = FINISH; last_ = now; }
            else if (now - last_ > 25000) fail("plus de données reçues du téléphone", true);
            break;
        case FINISH: if (now - last_ > 25000) fail("la C5 n'a pas confirmé l'image (délai)", true); break;
        case CONFIRM:
            if (now - t0_ > 45000) { fail("la nouvelle image ne répond pas : la C5 reviendra seule à l'ancienne image dans la minute", false); return; }
            if (now - last_ >= 500) { last_ = now; sendConfirm(); }
            break;
        default: break;
        }
    }
    // Octets bruts de la C5 pendant la confirmation : la réponse « trial pending: 0 » (texte dans une trame de l'hôte).
    void feedRaw(uint8_t b, uint32_t now) {
        if (st != CONFIRM) { m_ = 0; return; }
        static const char pat[] = "trial pending: 0";
        if (b == (uint8_t)pat[m_]) { if (++m_ == sizeof pat - 1) { m_ = 0; if (now - t0_ >= kRestartMs) st = DONE; } }
        else m_ = (b == (uint8_t)pat[0]) ? 1 : 0;
    }
    void abort() { if (active()) fail("annulé", true); }

private:
    static constexpr uint32_t kRestartMs = 2500;
    Out *out_ = nullptr;
    char sha_[72] = "", want_[24] = "", errBuf_[160] = "";
    uint8_t blk_[4096];
    size_t blkLen_ = 0, pos_ = 0; uint32_t blkBase_ = 0, last_ = 0, t0_ = 0; int tries_ = 0; bool pend_ = false;
    size_t curLen_ = 0;

    void sendLine(const char *p) { char b[130]; size_t n = makeLine(b, sizeof b, p); if (n && out_) out_->tx((const uint8_t *)b, n); }
    void sendQ() { sendLine("Q"); }
    // La nouvelle image démarre « à l'essai » : la console « node confirm-standalone » la valide sans lui faire
    // quitter le mode console (elle ne passe pas en mode S3, qui ignorerait ensuite les lignes « ~ » du téléphone).
    void sendConfirm() { static const char c[] = "~node confirm-standalone\n"; if (out_) out_->tx((const uint8_t *)c, sizeof c - 1); }
    void fail(const char *why, bool sendAbort) {
        if (sendAbort && (st == START || st == SEND || st == FINISH)) sendLine("A");
        error = why; st = FAIL; pend_ = false;
    }
    void parse(const char *p) {   // S,<MHz>,<gain>,<state>,<fw>,<version>,<board>[,<heard>]
        char f[8][24] = {{0}}; int k = 0; const char *s = p;
        while (k < 8) { const char *c = strchr(s, ','); size_t n = c ? (size_t)(c - s) : strlen(s); if (n >= 24) n = 23; memcpy(f[k], s, n); f[k][n] = 0; ++k; if (!c) break; s = c + 1; }
        if (k >= 7) { snprintf(version, sizeof version, "%s", f[5]); snprintf(board, sizeof board, "%s", f[6]); }
        fw_ = k >= 5 ? atoi(f[4]) : 0; stateUpdate_ = k >= 4 && !strcmp(f[3], "UPDATE");
    }
    void onStatus(const char *p, uint32_t now) {
        parse(p);
        if (fw_ < 3) { fail("la C5 est trop ancienne pour être mise à jour par la liaison (firmware < 3)", false); return; }
        if (strcmp(board, want_)) { snprintf(errBuf_, sizeof errBuf_, "carte différente : la C5 est « %s », l'image est pour « %s »", board, want_); fail(errBuf_, false); return; }
        if (stateUpdate_) { sendLine("A"); last_ = now - 400; return; }   // une mise à jour restée ouverte : on la ferme, puis on recommence
        char u[100]; snprintf(u, sizeof u, "U,%lu,%s", (unsigned long)size, sha_);
        sendLine(u); st = START; last_ = now;
    }
    void sendChunk(uint32_t now) {
        size_t n = blkLen_ - pos_; if (n > kChunkMax) n = kChunkMax;
        uint8_t b[8 + kChunkMax]; size_t m = makeChunk(b, blkBase_ + (uint32_t)pos_, blk_ + pos_, n);
        curLen_ = n; last_ = now;
        if (m && out_) out_->tx(b, m);
    }
    void onAck(uint32_t next, uint32_t now) {
        if (!pend_) return;
        if (next < blkBase_ || next > blkBase_ + blkLen_) { fail("la C5 demande des octets déjà abandonnés (décalage)", true); return; }
        pos_ = next - blkBase_; tries_ = 0;
        if (pos_ >= blkLen_) { pend_ = false; last_ = now; return; }
        sendChunk(now);
    }
    int fw_ = 0, m_ = 0; bool stateUpdate_ = false;
};

}  // namespace c5ota
#endif
