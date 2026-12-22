import asyncio, json
from base import *
IDX=open(os.path.join(HERE,"c5idx.json")).read()
EXTRA = """
(()=>{ const IDX=%s; let key='', cached={};
const fire=o=>setTimeout(()=>window.C5Flash&&C5Flash._ev(JSON.stringify(o)),30);
Object.assign(window.C5Native,{
 flashDevices(){return JSON.stringify([{id:7,name:'USB JTAG/serial debug unit',kind:'esp-usb',vid:12346,pid:4097}])},
 flashBundled(){return JSON.stringify(%s)},
 flashBusy(){return false}, flashFileInfo(){return window.__lastFile||'{}'},
 flashSetApiKey(k){key=k; window.__key=k}, flashBuiltinKey(){return false},
 flashApiIndex(){ if(window.__offline){ fire({t:'api',ok:false,error:'réseau indisponible',hasKey:!!key}); return;}
   const i=JSON.parse(JSON.stringify(IDX)); for(const v in i.versions) for(const b in i.versions[v].boards) i.versions[v].boards[b].cached=!!cached[v+'/'+b];
   fire({t:'api',ok:true,offline:false,index:i,hasKey:!!key}); },
 flashApiLoad(v,b){ if(!key && !cached[v+'/'+b]){ fire({t:'file',error:'clé API FPVGate manquante'}); return; }
   let p=0; const iv=setInterval(()=>{ p+=0.25; C5Flash._ev(JSON.stringify({t:'dl',file:'firmware.bin',p:Math.min(1,p)})); if(p>=1){ clearInterval(iv); cached[v+'/'+b]=true;
     const parts=IDX.versions[v].boards[b].parts.map(x=>({name:x.file,offset:x.offset_hex.toUpperCase().replace('0X','0x'),size:x.size}));
     window.__lastFile=JSON.stringify({t:'file',api:true,multi:true,bundled:true,name:'FPVGate C5MK '+v+' · '+IDX.versions[v].boards[b].name,size:parts.reduce((a,x)=>a+x.size,0),md5:'abc',chip:23,chipName:'ESP32-C5',complete:true,flashMB:4,parts}); C5Flash._ev(window.__lastFile); } },200); },
 flashLoadBundled(f){}, flashStart(){window.__started=true}, appVersion(){return '3.9'}
});})();
""" % (IDX, open(project_file("app/src/main/assets/firmwares/index.json")).read())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(locale="fr-FR", viewport={"width":400,"height":860}, device_scale_factor=2)
        await ctx.add_init_script(MOCK); await ctx.add_init_script(EXTRA)
        await ctx.add_init_script("localStorage.setItem('c5x.prefs', JSON.stringify({theme:'neon'}))")
        pg = await ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        E=pg.evaluate
        await pg.goto(URL, wait_until="commit"); await pg.wait_for_timeout(1500)
        await E("C5Flash.open()"); await pg.wait_for_timeout(600)
        await pg.screenshot(path="f_nokey.png", full_page=True)
        print("disabled boards (no key):", await E("[...document.querySelectorAll('button.fwapi')].map(b=>b.dataset.b+':'+b.disabled)"))
        await E("document.getElementById('c5fKey').value='TESTKEY1234'; document.getElementById('c5fKeySave').click()"); await pg.wait_for_timeout(300)
        print("key pushed:", await E("window.__key"), "boards:", await E("[...document.querySelectorAll('button.fwapi')].map(b=>b.dataset.b+':'+b.disabled)"))
        await E("document.querySelector('button.fwapi[data-b=c5zero]').click()"); await pg.wait_for_timeout(450)
        await pg.screenshot(path="f_dl.png")
        await pg.wait_for_timeout(1200)
        await E("document.querySelector('#c5fDevs button.dev').click()"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="f_loaded.png", full_page=True)
        print("file:", await E("document.querySelector('#c5xFlash .kv b').textContent"), "| c5zero on:", await E("document.querySelector('button.fwapi[data-b=c5zero]').classList.contains('on')"), "go enabled:", await E("!document.getElementById('c5fGo').disabled"))
        # reopen -> cached tag
        await E("C5Flash.close(); C5Flash.open()"); await pg.wait_for_timeout(400)
        print("cached text:", await E("document.querySelector('button.fwapi[data-b=c5zero] small').textContent"))
        # offline
        await E("window.__offline=true; C5Flash.close(); C5Flash.open()"); await pg.wait_for_timeout(400)
        print("offline msg:", await E("document.getElementById('c5fFws').innerText.slice(0,120)"))
        await E("window.__offline=false; C5Flash.close()")
        # settings hw key UI
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(300)
        # 1.1.2 : la saisie de la clé a quitté l'interface ; la clé (intégrée ou déjà enregistrée) reste lue et transmise
        print("key UI absent:", await E("!document.getElementById('c5xKeyStat') && !document.getElementById('c5xKeyIn') && !document.getElementById('c5xKeySave')"))
        print("stored key:", repr(await E("C5Flash.apiKey()")))
        await E("C5Flash.setApiKey('')"); await pg.wait_for_timeout(100)
        print("after clear:", repr(await E("C5Flash.apiKey()")), "| native key:", repr(await E("window.__key")))
        await E("document.getElementById('c5xFlashOpen').click()"); await pg.wait_for_timeout(300)
        # fpvgate link preset
        await E("C5Flash.close()"); await E("C5Flash.setApiKey('K2')")
        await E("(()=>{const a=document.createElement('a'); a.href='https://fpvgate.xyz/c5.html#flasher'; document.body.appendChild(a); a.click();})()"); await pg.wait_for_timeout(1600)
        print("preset file:", await E("(document.querySelector('#c5xFlash .kv b')||{}).textContent"))
        print(errs); await b.close()
asyncio.run(main())
