"""Version web (docs/app) : récepteur simulé vu par le navigateur comme un vrai port USB (WebUSB), sans pont Android.
   python3 web.py [dossier de captures]     (sert docs/ sur C5_PORT, 8797 par défaut)"""
import asyncio, http.server, json, os, subprocess, sys, threading, functools, zipfile
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DOCS = os.path.join(HERE, "..", "docs"); PORT = int(os.environ.get("C5_PORT", "8797")); OUT = sys.argv[1] if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=DOCS)); threading.Thread(target=srv.serve_forever, daemon=True).start()
# Les simulateurs parlent au pont Android : on les branche derrière un faux périphérique WebUSB, puis on retire le pont.
USB = open(os.path.join(HERE, "hudmock.js"), encoding="utf-8").read() + "\n" + open(os.path.join(HERE, "simmock.js"), encoding="utf-8").read() + r"""
(() => { const N = window.C5Native; delete window.C5Native; if (window.C5Native) window.C5Native = undefined;
  const P = {}; let id = 1; window.__c5native = { resolve: (i, j) => { P[i] && P[i][0](j ? JSON.parse(j) : undefined); }, reject: (i, n, m) => { P[i] && P[i][1](Object.assign(new Error(m), { name: n })); }, event() {} };
  const call = f => new Promise((r, j) => { const i = id++; P[i] = [r, j]; f(i); });
  const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), sleep = t => new Promise(r => setTimeout(r, t)); window.__usb = [];
  class Dev { constructor() { this.vendorId = 0x303A; this.productId = 0x1001; this.configuration = null; this.opened = false; }
    async open() { __usb.push("open"); this.configuration = (await call(i => N.open(i))).configuration; this.opened = true; } async selectConfiguration() {} async claimInterface(n) { __usb.push("claim" + n); } async releaseInterface() {}
    async controlTransferOut() { return { status: "ok", bytesWritten: 0 }; } async transferIn() { for (;;) { await sleep(4); const s = N.read(); if (s === "!") throw new DOMException("x", "NetworkError"); if (s && s.length) { return { status: "ok", data: new DataView(dec(s).buffer) }; } } }
    async transferOut(e, d) { const u = d instanceof Uint8Array ? d : new Uint8Array(d.buffer || d); let s = ""; u.forEach(c => s += String.fromCharCode(c)); __usb.push("w:" + s.trim()); N.write(btoa(s)); return { status: "ok", bytesWritten: u.length }; }
    async close() { this.opened = false; N.close(); } }
  const u = new EventTarget(); u.requestDevice = async () => new Dev(); u.getDevices = async () => []; Object.defineProperty(navigator, "usb", { value: u, configurable: true }); try { delete Navigator.prototype.serial; } catch (e) {}
})();
"""
ok = True
def check(c, t):
    global ok; ok &= bool(c); print(("ok   " if c else "FAIL ") + t)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); base = "http://127.0.0.1:%d/app/" % PORT
        async def page(ctx, url="timer.html", usb=True):
            pg = await ctx.new_page(); pg.er = []; pg.on("pageerror", lambda e: pg.er.append(str(e))); pg.on("response", lambda r: pg.er.append("%d %s" % (r.status, r.url)) if r.status >= 400 else None)
            if usb: await pg.add_init_script(USB)
            await pg.goto(base + url, wait_until="load"); await pg.wait_for_timeout(1500); return pg
        mob = dict(viewport={"width": 412, "height": 892}, locale="fr-FR", is_mobile=True, has_touch=True, accept_downloads=True, service_workers="block")
        shot = lambda pg, n: pg.screenshot(path=os.path.join(OUT, n + ".png")) if OUT else asyncio.sleep(0)
        # 1. démarrage, bandeau, version
        ctx = await b.new_context(**mob); pg = await page(ctx); E = pg.evaluate
        check(await E("!window.C5Native && !!window.C5WebN"), "aucun pont Android, pont web présent")
        check(await E("!!document.getElementById('c5WebNote')"), "bandeau d'information au premier passage"); await shot(pg, "1-bandeau"); await E("document.getElementById('c5WebNoteOk').click()")
        if await E("!!document.querySelector('.c5x-tut, #c5xTuto:not([hidden])')"): print("     (tutoriel proposé)")
        # 2. connexion USB, course de 5 tours
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        check(await E("__usb.includes('open') && __usb.some(x=>x.startsWith('w:status'))"), "connexion par WebUSB : " + ", ".join((await E("__usb"))[:6]))
        await shot(pg, "2-connecte"); lapsT = [4.0, 3.6, 3.8, 3.5]
        await E("(()=>{const f=JSON.parse(localStorage['c5mk.timer']||'{}').pilots?.[0]?.mhz||5658;window.__f=f;const n=performance.now()/1000;let t=n+4,l=[t];for(const x of [4.0,3.6,3.8,3.5]){t+=x;l.push(t)}__s.passes={[f]:l};})()")
        await E("(document.getElementById('btnStart')||{}).click?.()"); await pg.wait_for_timeout(21500); await shot(pg, "3-course")
        live = await E("JSON.parse(localStorage['c5x.live']||'null')"); laps = (live or {}).get("pilots", [{}])[0].get("laps") if live else None
        check(laps and len(laps) == 4 and all(abs(a - b) < .06 for a, b in zip(laps, lapsT)), "4 tours chronométrés : %s (attendu %s)" % (laps, lapsT))
        await E("(()=>{const s=document.getElementById('btnStop');s&&s.click()})()"); await pg.wait_for_timeout(800)
        r = await E("(()=>{const e=document.getElementById('btnStop').getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})()")
        if await E("!!JSON.parse(localStorage['c5x.live']||'null')"): await pg.mouse.move(*r); await pg.mouse.down(); await pg.wait_for_timeout(1300); await pg.mouse.up(); await pg.wait_for_timeout(1200)
        n = await E("JSON.parse(localStorage['c5x.history']||'[]').length"); check(n == 1, "session enregistrée dans l'historique (%s)" % n); await shot(pg, "4-resultats"); check(not pg.er, "aucune erreur pendant la course " + str(pg.er[:3]))
        # 3. sauvegarde : téléchargement, restauration, copie de sécurité
        await E("delete window.showSaveFilePicker; window.showSaveFilePicker=undefined; C5X.openSettings('data')"); await pg.wait_for_timeout(700); await shot(pg, "5-sauvegarde")
        check(await E("!document.getElementById('bkSave').disabled && !document.getElementById('bkPick').disabled"), "boutons de sauvegarde actifs")
        async with pg.expect_download() as d: await E("document.getElementById('bkSave').click()")
        d = await d.value; f = await d.path(); t = open(f, encoding="utf-8").read(); check(len(json.loads(t)["data"]) > 0 and "history" in t, "fichier de sauvegarde téléchargé : " + d.suggested_filename)
        await E("localStorage.setItem('c5x.history','[]')")
        async with pg.expect_file_chooser() as fc: await E("document.getElementById('bkPick').click()")
        await (await fc.value).set_files({"name": "s.json", "mimeType": "application/json", "buffer": t.encode()}); await pg.wait_for_timeout(700)
        check(await E("!!document.getElementById('bkDo')"), "sauvegarde relue et résumée avant restauration"); await shot(pg, "6-restaurer")
        await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(300); await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(3000)
        check(await E("JSON.parse(localStorage['c5x.history']||'[]').length") == 1, "restauration : la session est revenue"); check("avant-restauration" in await E("C5WebN.backupList()"), "copie de sécurité gardée dans le navigateur")
        # stockage plein : la copie de sécurité est téléchargée au lieu d'être perdue
        async with pg.expect_download() as d: r = await E("(()=>{try{let i=0;for(;;)localStorage.setItem('plein'+i++,'x'.repeat(200000))}catch(e){} const g='y'.repeat(900000); const o=C5WebN.backupWrite('essai-plein.json',g)&&C5WebN.backupRead('essai-plein.json')===g; Object.keys(localStorage).filter(k=>/^plein/.test(k)).forEach(k=>localStorage.removeItem(k)); return o})()")
        check(r and (await d.value).suggested_filename == "essai-plein.json", "stockage plein : copie de sécurité téléchargée")
        # 4. fichiers des boîtiers, Bluetooth refusé avec explication, réglages
        for z in ("boitier-waveshare-seule", "boitier-2-cartes"):
            async with pg.expect_download() as d: await E("n=>C5WebN.saveBox(n)", z)
            check(zipfile.is_zipfile(await (await d.value).path()), "STL téléchargé : " + z)
        for c in ("hw", "about", "prefs", "voice", "diag", "timing"):
            try: await E("c=>C5X.openSettings(c)", c); await pg.wait_for_timeout(700); await shot(pg, "7-reglages-" + c)
            except Exception as e: print("     réglage", c, str(e)[:80])
        await E("[...document.querySelectorAll('button')].filter(b=>/Ne plus proposer/i.test(b.textContent)).forEach(b=>b.click())"); await pg.wait_for_timeout(300)
        for cat, sel, mot in (("hw", "button[data-v=ble]", "Bluetooth"), ("hw", "#c5xFlashOpen", "firmwares"), ("diag", "#c5xDiag", "diagnostic"), ("display", "#c5vOn", "vocales")):
            await E("c=>{document.getElementById('c5WebBt')?.remove();C5X.openSettings(c)}", cat); await pg.wait_for_timeout(500); await E("s=>[...document.querySelectorAll(s)].filter(x=>x.offsetParent)[0].click()", sel); await pg.wait_for_timeout(200)
            m = await E("document.getElementById('c5WebBt')?.textContent||''"); check(mot in m and not await E("!!(C5Flash.isOpen&&C5Flash.isOpen())||!!document.querySelector('#c5vOn:checked')"), "réservé à l'appli, expliqué : " + m[:90])
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(500); t = await E("document.getElementById('c5xPrefsBody')?.innerText||document.getElementById('c5xPrefs').innerText"); check("1.0 (web)" in t, "version affichée : 1.0 (web)")
        check(not [e for e in pg.er if "firmwares" not in e], "aucune erreur JavaScript ni fichier manquant " + str(pg.er[:4])); await ctx.close()
        # 5. calibration en vol : 5 tours, résultat, « Envoyer le signal du vol » téléchargé, puis séance de 9 tours avec la gate apprise
        gen = lambda laps, seed, pad: json.loads(subprocess.run(["node", os.path.join(HERE, "flygen.mjs"), json.dumps({"seed": 8001, "T": 4, "shield": 8}), str(laps), str(seed), "1", str(pad)], capture_output=True, text=True, check=True).stdout)
        cal, te, V = gen(5, 8101, 0), gen(9, 8301, 6), 4; ctx = await b.new_context(**mob); pg = await ctx.new_page(); pg.er = []; pg.on("pageerror", lambda e: pg.er.append(str(e)))
        cfg = {"pilots": [{"id": "p0", "name": "Marc", "mhz": 5658}], "mode": "practice", "laps": 3, "timeMin": 3, "sens": "low", "voice": False, "minLapS": 3}
        await pg.add_init_script("window.__s0=%s; localStorage.setItem('c5x.webnote.v1','1'); localStorage.setItem('c5x.tuto',JSON.stringify({state:'done',v:1,never:true})); if(!localStorage['c5mk.timer']) localStorage.setItem('c5mk.timer',%s);" % (json.dumps({"up": 900, "speed": V, "rate": 200, "entries": 2, "base": {"5658": -88}}), json.dumps(json.dumps(cfg))) + USB)
        await pg.goto(base + "timer.html"); await pg.wait_for_timeout(1500); E = pg.evaluate; clic = lambda i: E("i=>document.getElementById(i).click()", i)
        await clic("btnConnect"); await pg.wait_for_function("C5X.hooksRef().c5Connected()", timeout=15000); await pg.wait_for_timeout(1500)
        await E("[...document.querySelectorAll('button')].filter(b=>/Ne plus proposer/i.test(b.textContent)).forEach(b=>b.click())")
        vol = lambda f: E("f=>{__s.flight={5658:{fs:f.fs,v:f.v,t0:__now()+.2}}}", f); dur = lambda f: int(len(f["v"]) / f["fs"] / V * 1000)
        await E("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(400); await vol(cal); await pg.wait_for_timeout(300); await clic("calGo"); await pg.wait_for_timeout(dur(cal) + 300); await clic("calStop"); await pg.wait_for_timeout(500); await clic("calAnalyse"); await pg.wait_for_timeout(1000)
        r = await E("(()=>{const r=C5X.hooksRef().calibState().res;return{ok:r.ok,level:r.level,laps:r.laps,n:r.passes.length}})()"); vrai = [y - x for x, y in zip(cal["pass"], cal["pass"][1:])]
        check(r["ok"] and r["n"] == 6 and all(abs(x - y) < .1 for x, y in zip(r["laps"], vrai)), "calibration en vol : 6 passages, tours %s, verdict %s" % ([round(x, 2) for x in r["laps"]], r["level"])); await shot(pg, "8-calibration")
        async with pg.expect_download() as d: await clic("calSend")
        d = await d.value; j = json.load(open(await d.path(), encoding="utf-8")); check(j["format"] == "chrono-fpv-vol" and j["passes"] == 6, "signal du vol téléchargé : " + d.suggested_filename)
        await clic("calApply"); await pg.wait_for_timeout(600); check(await E("JSON.parse(localStorage['c5mk.timer']).flyOn===true && C5X.gates().length===1"), "gate enregistrée et utilisée")
        await clic("btnStart"); await pg.wait_for_timeout(700); await vol(te); await pg.wait_for_timeout(dur(te) + 900); await E("C5X.hooksRef().c5Stop()"); await pg.wait_for_timeout(900)
        l = await E("JSON.parse(localStorage['c5x.history']).slice(-1)[0].pilots[0].laps"); vrai = [y - x for x, y in zip(te["pass"], te["pass"][1:])]; check(len(l) == 9 and all(abs(x - y) < .12 for x, y in zip(l, vrai)), "séance avec la gate apprise : %d tours sur 9, temps justes" % len(l)); check(not pg.er, "aucune erreur " + str(pg.er[:2])); await ctx.close()
        # 6. anciennes données (version web 1.0 RC1), anglais, hors ligne
        ctx = await b.new_context(**{**mob, "locale": "en-US", "service_workers": "allow"}); pg = await page(ctx, "timer.html?lang=en"); check(await pg.evaluate("window.C5LANG") == "en", "?lang=en : appli en anglais")
        await pg.wait_for_function("navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(()=>true)", timeout=20000); await pg.wait_for_timeout(2500)
        k = await pg.evaluate("caches.keys()"); n = await pg.evaluate("caches.open('%s').then(c=>c.keys()).then(k=>k.length)" % (k[0] if k else "")); m = open(os.path.join(DOCS, 'app', 'sw.js'), encoding='utf-8').read().split('var FILES = [')[1].split('];')[0].count('","') + 1; check(len(k) == 1 and n == m, "cache hors ligne : %s, %d fichiers" % (k, n))
        await ctx.set_offline(True); await pg.reload(wait_until="load"); await pg.wait_for_timeout(1500); check(await pg.evaluate("!!window.C5X && !!document.getElementById('btnConnect') && getComputedStyle(document.body).fontFamily.length>0"), "rechargée sans internet"); await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
