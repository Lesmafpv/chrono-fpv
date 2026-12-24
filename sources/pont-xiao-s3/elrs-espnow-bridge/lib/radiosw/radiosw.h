// Chrono FPV pont v10 : commande du chrono par un inter de la radio ELRS (logique pure, sans Arduino, testée sur
// PC, voir test/test_radiosw.cpp).
//
// Le backpack de la radio envoie en ESP-NOW, une fois à chaque bascule, l'état de l'inter choisi dans le menu ELRS
// « Backpack › DVR Rec » : trame MSP v2 MSP_ELRS_BACKPACK_SET_RECORDING_STATE, charge = [état, délai bas, délai haut].
// Le pont l'entend, écarte les copies (la même trame peut arriver par ESP-NOW et par l'écoute passive) et la passe au
// téléphone. C'est l'appli qui décide quoi en faire : le pont n'agit jamais sur le chrono.
#pragma once
#include <stdint.h>
#include <stddef.h>

namespace radiosw {

constexpr uint16_t FN_RECORDING = 0x0305;   // MSP_ELRS_BACKPACK_SET_RECORDING_STATE
constexpr uint32_t COPY_MS = 300;           // même état entendu à nouveau dans ce délai : une copie

inline uint8_t crc8(uint8_t crc, uint8_t a) {
    crc ^= a;
    for (int i = 0; i < 8; i++) crc = (crc & 0x80) ? (uint8_t)((crc << 1) ^ 0xD5) : (uint8_t)(crc << 1);
    return crc;
}

// Trame MSP v2 complète « $X< drapeaux fonction taille charge crc » -> 0 ou 1 (inter), -1 si ce n'en est pas une.
inline int parse(const uint8_t *d, size_t n) {
    if (!d || n < 10 || d[0] != '$' || d[1] != 'X' || d[2] != '<') return -1;
    uint16_t fn = (uint16_t)(d[4] | (d[5] << 8)), sz = (uint16_t)(d[6] | (d[7] << 8));
    if (fn != FN_RECORDING || sz < 1 || (size_t)9 + sz > n) return -1;
    uint8_t crc = 0;
    for (size_t i = 3; i < (size_t)8 + sz; i++) crc = crc8(crc, d[i]);
    if (crc != d[8 + sz]) return -1;
    return d[8] ? 1 : 0;
}

inline int hexVal(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}
// 12 chiffres hexadécimaux -> UID ELRS (bit multicast à 0). Refuse une saisie incomplète ou un UID nul.
inline bool parseUid(const char *s, uint8_t uid[6]) {
    uint8_t u[6]; bool any = false;
    for (int i = 0; i < 6; i++) {
        int a = hexVal(s[2 * i]); if (a < 0) return false;
        int b = hexVal(s[2 * i + 1]); if (b < 0) return false;
        u[i] = (uint8_t)(a << 4 | b);
        any = any || u[i];
    }
    if (hexVal(s[12]) >= 0 || !any) return false;
    u[0] &= (uint8_t)~0x01;
    for (int i = 0; i < 6; i++) uid[i] = u[i];
    return true;
}

struct Switch {
    int last = -1;
    uint32_t lastAt = 0, count = 0, missed = 0;
    void reset() { last = -1; lastAt = 0; count = 0; missed = 0; }
    // true : bascule à transmettre. La radio n'envoie que les changements : deux fois le même état à plus de COPY_MS
    // d'écart = une bascule n'a pas été entendue entre les deux (missed), mais celle-ci est bien réelle.
    bool feed(int state, uint32_t now) {
        if (state < 0) return false;
        if (state == last && now - lastAt < COPY_MS) return false;
        if (state == last) missed++;
        last = state; lastAt = now; count++;
        return true;
    }
};

}  // namespace radiosw
