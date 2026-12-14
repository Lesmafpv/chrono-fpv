"""Simulateur indépendant du chargeur ROM ESP32 (protocole série, sans stub), sur TCP.
Usage : python3 romsim.py PORT CHIP_ID FLASH_MB OUT_FILE [--garbage] [--prefill] [--drop-after N]
--drop-after N : coupe la liaison après N blocs de données (câble débranché en plein flash).
Écrit le contenu final de la flash dans OUT_FILE à la fin de la connexion.
"""
import hashlib, socket, struct, sys, zlib

port, chip_id, flash_mb, out = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
garbage = "--garbage" in sys.argv
drop_after = int(sys.argv[sys.argv.index("--drop-after") + 1]) if "--drop-after" in sys.argv else None
flash = bytearray((b"\xaa" if "--prefill" in sys.argv else b"\xff") * (flash_mb << 20))
log = []
regs = []   # WRITE_REG reçus : (adresse, valeur, masque, délai), écrits dans OUT_FILE.regs

def slip(b):
    return b"\xc0" + b.replace(b"\xdb", b"\xdb\xdd").replace(b"\xc0", b"\xdb\xdc") + b"\xc0"

def reply(op, val=0, data=b"", status=0, err=0):
    body = data + bytes([status, err, 0, 0])
    return slip(struct.pack("<BBHI", 1, op, len(body), val) + body)

class Session:
    def __init__(s):
        s.defl = None; s.dpos = 0; s.dseq = 0; s.dblocks = 0; s.attached = False; s.params = None

    def handle(s, pkt):
        d, op, ln, chk = struct.unpack("<BBHI", pkt[:8])
        data = pkt[8:]
        assert d == 0 and ln == len(data), "bad header %r" % pkt[:8]
        log.append(op)
        if op == 0x08:
            assert data == b"\x07\x07\x12\x20" + b"\x55" * 32
            return reply(op, 0x12345678) * 8
        if op == 0x0A:   # READ_REG
            (addr,) = struct.unpack("<I", data)
            return reply(op, 0x00F01D83 if (addr == 0x40001000 and chip_id == 0) else 0)
        if op == 0x09:   # WRITE_REG (esptool) : adresse, valeur, masque, délai
            regs.append(struct.unpack("<IIII", data[:16]))
            return reply(op)
        if op == 0x14:   # GET_SECURITY_INFO
            if chip_id == 0: return reply(op, 0, b"", 1, 5)
            return reply(op, 0, struct.pack("<IBBBBBBBBII", 0, 0, 0, 0, 0, 0, 0, 0, 0, chip_id, 0))
        if op == 0x0D:   # SPI_ATTACH
            assert len(data) == 8 and data == bytes(8), data
            s.attached = True; return reply(op)
        if op == 0x0B:   # SPI_SET_PARAMS
            s.params = struct.unpack("<IIIIII", data); return reply(op)
        if op == 0x10:   # FLASH_DEFL_BEGIN
            assert s.attached, "SPI_ATTACH manquant"
            want = 20 if chip_id != 0 else 16
            assert len(data) == want, "taille des paramètres %d au lieu de %d" % (len(data), want)
            size, blocks, bsize, off = struct.unpack("<IIII", data[:16])
            assert bsize == 0x400 and size % 0x400 == 0
            assert off % 0x1000 == 0 and off + size <= len(flash)
            e0, e1 = off & ~0xFFF, (off + size + 0xFFF) & ~0xFFF
            flash[e0:e1] = b"\xff" * (e1 - e0)
            s.defl = zlib.decompressobj(); s.dpos = off; s.dseq = 0; s.dblocks = blocks
            return reply(op)
        if op == 0x11:   # FLASH_DEFL_DATA
            size, seq, z1, z2 = struct.unpack("<IIII", data[:16])
            blk = data[16:]
            assert size == len(blk) and z1 == 0 and z2 == 0
            c = 0xEF
            for x in blk: c ^= x
            if c != chk: return reply(op, 0, b"", 1, 7)
            if seq != s.dseq: return reply(op, 0, b"", 1, 8)
            out_ = s.defl.decompress(blk)
            flash[s.dpos:s.dpos + len(out_)] = out_; s.dpos += len(out_); s.dseq += 1
            return reply(op)
        if op == 0x02:   # FLASH_BEGIN
            assert s.attached, "SPI_ATTACH manquant"
            want = 20 if chip_id != 0 else 16
            assert len(data) == want, "taille des paramètres %d au lieu de %d" % (len(data), want)
            size, blocks, bsize, off = struct.unpack("<IIII", data[:16])
            assert bsize == 0x400 and blocks == (size + 0x3FF) // 0x400, (size, blocks)
            assert off % 0x1000 == 0 and off + size <= len(flash)
            e0, e1 = off & ~0xFFF, (off + size + 0xFFF) & ~0xFFF
            flash[e0:e1] = b"\xff" * (e1 - e0)
            s.pos = off; s.seq = 0; s.blocks = blocks; s.end = off + size
            return reply(op)
        if op == 0x03:   # FLASH_DATA
            size, seq, z1, z2 = struct.unpack("<IIII", data[:16])
            blk = data[16:]
            assert size == len(blk) == 0x400 and z1 == 0 and z2 == 0
            c = 0xEF
            for x in blk: c ^= x
            if c != chk: return reply(op, 0, b"", 1, 7)
            if seq != s.seq or seq >= s.blocks: return reply(op, 0, b"", 1, 8)
            flash[s.pos:s.pos + 0x400] = blk; s.pos += 0x400; s.seq += 1
            return reply(op)
        if op == 0x12 or op == 0x04:
            return reply(op)
        if op == 0x13:   # SPI_FLASH_MD5
            addr, size, _, _ = struct.unpack("<IIII", data)
            return reply(op, 0, hashlib.md5(bytes(flash[addr:addr + size])).hexdigest().encode())
        return reply(op, 0, b"", 1, 5)   # commande inconnue

srv = socket.socket(); srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", port)); srv.listen(1)
print("ready", flush=True)
conn, _ = srv.accept()
if garbage: conn.sendall(b"ESP-ROM:esp32c5\r\nboot:0x... waiting for download\r\n\xc0")
ses = Session(); buf = b""; frame = None
try:
    while True:
        r = conn.recv(65536)
        if not r: break
        for b in r:
            if b == 0xC0:
                if frame:   # fin de trame
                    raw = bytes(frame).replace(b"\xdb\xdc", b"\xc0").replace(b"\xdb\xdd", b"\xdb")
                    rep = ses.handle(raw)
                    if drop_after is not None and (log.count(0x03) + log.count(0x11)) > drop_after:
                        raise ConnectionAbortedError("liaison coupée (test)")
                    conn.sendall(rep)
                    frame = bytearray()
                else:
                    frame = bytearray()
            elif frame is not None:
                frame.append(b)
except ConnectionAbortedError as e:
    print(e, flush=True)
finally:
    conn.close()
    open(out, "wb").write(flash)
    open(out + ".regs", "w").write("\n".join("%08x %08x %08x %d" % r for r in regs))
    print("ops", ",".join("%02x" % o for o in log), "params", ses.params, flush=True)
