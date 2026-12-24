// Le pont XIAO fourni par l'appli : le fichier envoyé par Bluetooth, celui du flash USB et la version annoncée doivent être les mêmes.
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const root = new URL("../../main/", import.meta.url), fw = new URL("assets/firmwares/", root);
const kt = readFileSync(new URL("java/xyz/fpvgate/c5timer/BleBridge.kt", root), "utf8");
const asset = /OTA_ASSET = "firmwares\/([^"]+)"/.exec(kt)[1], want = +/OTA_BRIDGE = (\d+)/.exec(kt)[1];
const ol = readFileSync(new URL("java/xyz/fpvgate/c5timer/OtaLogic.kt", root), "utf8"), js = readFileSync(new URL("assets/c5-flash.js", root), "utf8");
test("envoi rapide : même premier pont côté Android et côté page, et le pont fourni le supporte", () => {
  const a = +/FAST_BRIDGE = (\d+)/.exec(ol)[1]; assert.equal(a, +/FAST_BRIDGE = (\d+)/.exec(js)[1]); assert.ok(want >= a);
});
const ver = b => [...b.toString("latin1").matchAll(/bridge ble (\d+) rate/g)].map(m => +m[1]);
test("Bluetooth : un seul fichier de pont, à la version annoncée", () => {
  assert.deepEqual(readdirSync(fw).filter(f => /^xiao-.*-app\.bin$/.test(f)), [asset]);
  assert.deepEqual(ver(readFileSync(new URL(asset, fw))), [want]);
});
test("USB : l'image complète contient exactement la même appli à 0x10000, deux zones de 3,2 Mo et démarre sur la première", () => {
  const f = readFileSync(new URL("xiao-s3-pont-ble-complet.bin", fw)), a = readFileSync(new URL(asset, fw));
  assert.ok(f.subarray(0x10000).equals(a));
  const parts = []; for (let o = 0x8000; f.readUInt16LE(o) === 0x50aa; o += 32) parts.push([f.toString("latin1", o + 12, o + 28).replace(/\0.*$/s, ""), f.readUInt32LE(o + 4), f.readUInt32LE(o + 8)]);
  assert.deepEqual(parts.filter(p => /^app/.test(p[0])), [["app0", 0x10000, 0x330000], ["app1", 0x340000, 0x330000]]);
  assert.ok(a.length < 0x330000); assert.equal(f.readUInt32LE(0xe000), 1);
});
test("la liste des firmwares annonce la même version", () => assert.ok(JSON.parse(readFileSync(new URL("index.json", fw), "utf8")).some(x => x.version.endsWith("v" + want))));
