// PC test : g++ -std=c++14 -I lib/radiosw -I lib/msp test/test_radiosw.cpp lib/msp/msp.cpp lib/msp/crc.cpp -o t && ./t
#include "radiosw.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include <vector>
using namespace radiosw;

static std::vector<uint8_t> msp(uint16_t fn, std::vector<uint8_t> p) {
    std::vector<uint8_t> f = {'$', 'X', '<', 0, (uint8_t)fn, (uint8_t)(fn >> 8), (uint8_t)p.size(), (uint8_t)(p.size() >> 8)};
    f.insert(f.end(), p.begin(), p.end());
    uint8_t c = 0; for (size_t i = 3; i < f.size(); i++) c = crc8(c, f[i]);
    f.push_back(c); return f;
}
int main() {
    // trame réelle d'ELRS (devBackpack.cpp : état, délai sur 2 octets)
    auto on = msp(0x0305, {1, 0, 0}), off = msp(0x0305, {0, 0, 0});
    assert(parse(on.data(), on.size()) == 1 && parse(off.data(), off.size()) == 0);
    auto late = msp(0x0305, {1, 30, 0}); assert(parse(late.data(), late.size()) == 1);   // délai DVR réglé : même inter
    auto tlm = msp(0x0011, {1, 0, 0}); assert(parse(tlm.data(), tlm.size()) == -1);      // télémétrie : pas un inter
    auto bad = on; bad[8] ^= 1; assert(parse(bad.data(), bad.size()) == -1);             // somme fausse
    assert(parse(on.data(), on.size() - 1) == -1 && parse(nullptr, 0) == -1);            // tronquée, vide
    auto lie = on; lie[6] = 200; assert(parse(lie.data(), lie.size()) == -1);            // taille annoncée trop grande
    auto resp = on; resp[2] = '>'; assert(parse(resp.data(), resp.size()) == -1);
    auto empty = msp(0x0305, {}); assert(parse(empty.data(), empty.size()) == -1);

    uint8_t u[6];
    assert(parseUid("ab12cd34ef56", u) && u[0] == 0xaa && u[1] == 0x12 && u[5] == 0x56);   // bit multicast retiré
    assert(!parseUid("ab12cd34ef5", u) && !parseUid("ab12cd34ef567", u) && !parseUid("000000000000", u) && !parseUid("xb12cd34ef56", u) && !parseUid("", u));

    Switch s;
    assert(s.feed(1, 1000) && !s.feed(1, 1002) && !s.feed(1, 1100));      // copies écartées
    assert(s.feed(0, 1150) && !s.feed(0, 1151) && s.feed(1, 1300));       // aller-retour rapide : trois vraies bascules
    assert(s.count == 3 && s.missed == 0);
    assert(s.feed(1, 5000) && s.missed == 1 && s.count == 4);             // le retour n'a pas été entendu
    assert(!s.feed(-1, 6000) && s.count == 4);
    Switch w; w.last = 1; w.lastAt = 0xFFFFFF00u; assert(!w.feed(1, 10)); // horloge millis() qui repasse à zéro
    s.reset(); assert(s.count == 0 && s.last == -1);
    puts("radiosw : OK");
}
