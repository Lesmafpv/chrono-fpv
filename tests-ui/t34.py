import asyncio, sys, json
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"neon","accent":"violet"})
        E=pg.evaluate
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(400)
        print("calib parent:", await E("document.getElementById('btnCalib').parentNode.id"), await E("document.getElementById('btnCalib').offsetHeight"))
        await E("document.getElementById('btnCalib').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="q_calib.png")
        # change sensitivity + min lap in settings
        await E("document.querySelector('#segSens [data-v=low]').click()"); await E("document.getElementById('minLapPlus').click()")
        await pg.wait_for_timeout(200)
        print("hint:", await E("document.getElementById('sensHint').textContent"))
        await pg.wait_for_timeout(100); print("thr:", await E("document.getElementById('c5xThrSum').innerText.replace(/\\n/g,' | ')"))
        # RSSI graph: open + advanced + custom
        await E("document.getElementById('btnToggleGraph').click()"); await E("document.getElementById('advanced').open=true")
        await E("document.getElementById('chkThresholds').click()"); await pg.wait_for_timeout(1200)
        print("tuning:", await E("document.body.classList.contains('tuning')"), "handle visible:", await E("getComputedStyle(document.querySelector('.signal-handle')).display"))
        await E("document.getElementById('signalCard').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="q_graph.png")
        inp = await E("document.querySelector('#signalPlots input[data-key=enterDb]').value")
        await E("(()=>{const i=document.querySelector('#signalPlots input[data-key=enterDb]'); i.value='19'; i.dispatchEvent(new Event('change'))})()")
        cfg = await E("JSON.parse(localStorage.getItem('c5mk.timer'))")
        print("saved:", cfg["sens"], cfg["minLapS"], cfg["customThresholds"], cfg["pilots"][0].get("enterDb"))
        # leave via Android back -> hub, then close
        print("back1 hub:", await E("C5X.back()"), await E("!!document.querySelector('.c5x-hub')"))
        print("back2 close:", await E("C5X.back()"), "setup visible:", await E("!document.getElementById('scrSetup').hidden"))
        print("signalCard parent:", await E("document.getElementById('signalCard').parentNode.id"), "hidden:", await E("document.getElementById('signalCard').hidden"), "tuning:", await E("document.body.classList.contains('tuning')"))
        print("sum:", await E("document.getElementById('c5xSetupSum').innerText.replace(/\\n/g,' | ')"))
        # pilots: add pilot, rename, find quad meter animates
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnAddPilot').click()"); await pg.wait_for_timeout(300)
        await E("(()=>{const i=document.querySelector('#pilotList .pilot input'); i.value='Lesma'; i.dispatchEvent(new Event('change'))})()")
        await E("document.getElementById('c5xDroneName').value='Tinyhawk'; document.getElementById('c5xDroneAdd').click()"); await pg.wait_for_timeout(300)
        print("drone opts:", await E("[...document.querySelector('#pilotList select.drone').options].map(o=>o.text)"))
        await E("(()=>{const s=document.querySelector('#pilotList select.drone'); s.value=s.options[1].value; s.dispatchEvent(new Event('change'))})()")
        w1 = await E("document.querySelector('#pilotList .meter i').style.width"); await E("window.__peak=15"); await pg.wait_for_timeout(4500)
        print("meter moves:", w1, "->", await E("document.querySelector('#pilotList .meter i').style.width"), "| seen:", await E("[...document.querySelectorAll('#pilotList .seen')].map(x=>x.textContent)"))
        await pg.screenshot(path="q_pilots.png", full_page=True)
        cfg = await E("JSON.parse(localStorage.getItem('c5mk.timer'))")
        print("pilots saved:", [(p['name'],p['mhz'],p.get('drone')) for p in cfg['pilots']])
        # hw: flasher opens, diag
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(1500)
        print("rx:", await E("document.getElementById('c5xRxInfo').innerText.replace(/\\n/g,' | ')"))
        await E("document.getElementById('c5xFlashOpen').click()"); await pg.wait_for_timeout(500)
        print("flasher open:", await E("window.C5Flash.isOpen()"))
        print("back closes flasher:", await E("C5X.back()"), await E("window.C5Flash.isOpen()"))
        # about
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xGoNotice').click()"); await pg.wait_for_timeout(300)
        print("notice view:", await E("document.querySelector('#c5xPrefs .c5x-top h1').textContent"), await E("!!document.getElementById('c5xNtCheck')"))
        # reload -> persisted
        await pg.reload(wait_until="commit"); await pg.wait_for_timeout(1500)
        cfg = await E("JSON.parse(localStorage.getItem('c5mk.timer'))")
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
        print("after reload:", cfg["sens"], cfg["minLapS"], [p['name'] for p in cfg['pilots']], "segSens on:", await E("document.querySelector('#segSens .on').dataset.v"))
        # start a session works
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(9000)
        print("laps:", await E("document.querySelectorAll('#lanes .c5x-lc').length"), "signal in run:", await E("document.getElementById('signalCard').parentNode.id"))
        print("errors:", pg.errs)
        await b.close()
asyncio.run(main())
