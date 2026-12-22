import asyncio
from playwright.async_api import async_playwright
MOCK = r"""
(() => {
  const log = window.__mocklog = [];
  let open = false, statusSeen = false, q = [], seq = 0, t0 = 0;
  function crc(b, s, e){ let c=0xFFFF; for(let i=s;i<e;i++){ c^=b[i]; for(let k=0;k<8;k++) c=(c&1)?(c>>>1)^0x8408:c>>>1;} return (~c)&0xFFFF; }
  function frame(type, payload){ const b=new Uint8Array(7+payload.length); b[0]=0xA5;b[1]=0x5A;b[2]=type.charCodeAt(0);b[3]=payload.length&255;b[4]=payload.length>>8;b.set(payload,5);const c=crc(b,2,5+payload.length);b[5+payload.length]=c&255;b[6+payload.length]=c>>8;return b; }
  function rec(){ const p=new Uint8Array(12+14); const dv=new DataView(p.buffer); dv.setUint16(0,seq++,true); dv.setUint8(2,1); dv.setUint32(4,0,true); dv.setUint32(8,1000,true);
    t0+=1000; dv.setUint32(12,t0,true); const ts=t0/1e6, ph=ts%4, g=()=>{let u=0;for(let k=0;k<6;k++)u+=Math.random();return u-3;}; const bump=(ph>2&&ph<2.5)? (window.__peak||15)*Math.sin((ph-2)/0.5*Math.PI):0; const db=Math.round(((window.__lvl!==undefined? window.__lvl : -60)+(window.__lvl!==undefined?0:bump)+g()*1.2+((window.__noisy&&Math.random()<0.002)?6:0))*100); dv.setInt16(16,db,true); dv.setInt16(18,db,true); dv.setUint16(20,5658,true); return frame("R",p); }
  const b64=u=>btoa(String.fromCharCode(...u));
  const ab=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const R = (id, v) => setTimeout(() => __c5native.resolve(id, v), 20);
  window.C5Native = {
    requestDevice(id){ log.push("requestDevice"); R(id, JSON.stringify({vendorId:0x303A,productId:0x1001})); },
    getDevices(){ return "[]"; },
    open(id){ log.push("open"); open=true; R(id, JSON.stringify({configuration:{interfaces:[
      {interfaceNumber:0,alternates:[{interfaceClass:2,endpoints:[{endpointNumber:1,direction:"in",type:"interrupt"}]}]},
      {interfaceNumber:1,alternates:[{interfaceClass:10,endpoints:[{endpointNumber:2,direction:"in",type:"bulk"},{endpointNumber:2,direction:"out",type:"bulk"}]}]}]}})); },
    read(){ if(!open) return "!"; if(statusSeen){ for(let i=0;i<40;i++) q.push(...rec()); } if(!q.length) return ""; const u=new Uint8Array(q); q=[]; return b64(u); },
    write(s){ const t=new TextDecoder().decode(ab(s)); log.push("write:"+t.trim()); if(t.startsWith("status")){ statusSeen=true; q.push(...frame("T", new TextEncoder().encode("C5MK firmware 1.2.3 single pilot"))); } return ab(s).length; },
    close(){ open=false; log.push("close"); },
    speak(t){ log.push("speak:"+t); }, ttsCancel(){}, ttsPending(){return false;}, ttsSpeaking(){return false;},
    setBars(c,l){ log.push('bars:'+c); }, keepScreenOn(o){ log.push("screen:"+o); }, vibrate(){}, saveFile(n,t){ log.push("save:"+n+":"+t.split("\n")[0]); },
  };
})();
"""
import sys
LANG=sys.argv[2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
        await ctx.add_init_script(MOCK)
        await ctx.add_init_script(f"localStorage.setItem('c5x.prefs', JSON.stringify({{uiLang:'{LANG}', voiceLang:'{LANG}'}}))" if not False else '')
        pg = await ctx.new_page()
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
        E = pg.evaluate
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
        DUMP = """(() => { const out=new Set(); const w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let n; while((n=w.nextNode())){ const p=n.parentNode; if(!p||/SCRIPT|STYLE|OPTION/.test(p.nodeName)) continue; if(p.closest('.about,.promo,.desktop-intro,.desktop-links')) continue;
          const t=n.nodeValue.replace(/\\s+/g,' ').trim(); if(/[A-Za-zÀ-ÿ]{2}/.test(t)) out.add(t);}
          document.querySelectorAll('[aria-label]').forEach(e=>out.add('@'+e.getAttribute('aria-label'))); return [...out]; })()"""
        seen=set()
        async def grab(tag):
            for t in await E(DUMP): seen.add(t)
        async def hold_stop():
            if not await pg.locator("#btnStop").is_visible(): return
            await pg.locator("#btnStop").scroll_into_view_if_needed()
            box = await pg.locator("#btnStop").bounding_box()
            await pg.mouse.move(box["x"]+50, box["y"]+20); await pg.mouse.down(); await pg.wait_for_timeout(900); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await grab("connect")
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(800)
        await E("document.getElementById('btnToggleGraph').click(); document.getElementById('btnSignalHelp').click(); document.querySelector('#advanced').open=true"); await pg.wait_for_timeout(500)
        await grab("setup"); await pg.screenshot(path=f"l_{LANG}_setup.png")
        await E("document.querySelector('#segSens [data-v=auto]').click()"); await pg.wait_for_timeout(3000); await grab("auto")
        await E("document.querySelector('#segMode [data-v=race]').click()"); await grab("race")
        await E("window.__peak=15"); await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(5500); await grab("run")
        await pg.screenshot(path=f"l_{LANG}_run.png")
        await hold_stop(); await grab("res")
        await E("document.querySelector('#segMode [data-v=practice]').click()")
        await E("document.getElementById('btnSetup').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnSetup').click()"); await pg.wait_for_timeout(300); await grab("home")
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(300)
        await E("document.querySelectorAll('#c5xHistBody details').forEach(d=>d.open=true)"); await grab("hist")
        await pg.screenshot(path=f"l_{LANG}_hist.png", full_page=True)
        await E("document.querySelector('#c5xTabs [data-tab=prefs]').click()"); await pg.wait_for_timeout(300); await grab("prefs")
        await pg.screenshot(path=f"l_{LANG}_prefs.png", full_page=True)
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(200); await grab("cal0")
        await E("document.getElementById('calGo').click()")
        for lvl in [-70,-55,-58,-52,-54,-48]:
            await E(f"window.__lvl={lvl}"); await pg.wait_for_timeout(400); await grab("cal")
            await E("document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4500)
        await grab("calres"); await pg.screenshot(path=f"l_{LANG}_cal.png")
        await E("document.getElementById('calApply').click()"); await pg.wait_for_timeout(300); await grab("applied")
        await E("delete window.__lvl")
        open(f"seen_{LANG}.txt","w").write("\n".join(sorted(seen)))
        print("errors:", errs)
        await b.close()
asyncio.run(main())