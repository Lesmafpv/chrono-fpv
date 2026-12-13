import asyncio, json, sys
from base import *
IDX=json.load(open("/tmp/c5idx.json"))
latest = sys.argv[1] if len(sys.argv)>1 else "v1.3.0"
fw = sys.argv[2] if len(sys.argv)>2 else "1.3.0+c5zero"
if latest!="v1.3.0":
    IDX["versions"][latest]=IDX["versions"]["v1.3.0"]; IDX["latest"]=latest
EXTRA="""(()=>{ const IDX=%s; const fire=o=>setTimeout(()=>window.C5Flash&&C5Flash._ev(JSON.stringify(o)),30);
Object.assign(window.C5Native,{ flashDevices(){return '[]'}, flashBundled(){return '[]'}, flashBusy(){return false}, flashSetApiKey(){}, flashBuiltinKey(){return true},
 flashApiIndex(){ fire({t:'api',ok:true,offline:false,index:IDX,hasKey:true}); }, flashApiLoad(v,b){ window.__load=[v,b]; } }); })();""" % json.dumps(IDX)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}, device_scale_factor=2)
        mock = MOCK.replace("C5MK firmware 1.2.3 single pilot", "C5MK firmware %s single pilot\\n" % fw)
        await ctx.add_init_script(mock); await ctx.add_init_script(EXTRA)
        await ctx.add_init_script("localStorage.setItem('c5x.prefs', JSON.stringify({theme:'neon'}))")
        pg = await ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        E=pg.evaluate
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
        print("connect line:", await E("(document.getElementById('c5xFwLatest')||{}).textContent"))
        await pg.screenshot(path=f"u_connect.png")
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        await E("window.__t=[]; C5X.hooksRef().c5OnText(s=>window.__t.push(s)); C5X.hooksRef().c5Send('status')"); await pg.wait_for_timeout(800)
        print("texts:", await E("window.__t"), (await E("__mocklog"))[-6:], errs)
        print("sum:", await E("document.getElementById('c5xSetupSum').innerText.replace(/\\n/g,' | ')"))
        print("badge:", await E("(()=>{const b=document.getElementById('c5xFwBadge'); return b? (b.hidden?'hidden':b.textContent):'none'})()"))
        await pg.screenshot(path=f"u_setup_{fw.split('+')[0]}_{latest}.png")
        await E("document.querySelector('[data-go=fw]').click()"); await pg.wait_for_timeout(600)
        print("after tap: flasher", await E("!!window.C5Flash.isOpen()"), "load:", await E("window.__load||null"), "prefs:", await E("!document.getElementById('c5xPrefs').hidden"))
        print(errs); await b.close()
asyncio.run(main())
