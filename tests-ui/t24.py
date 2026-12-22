import asyncio, sys
from playwright.async_api import async_playwright
import os; URL="http://127.0.0.1:%s/timer.html" % os.environ.get("C5_PORT","8766")
import os; src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"t8.py")).read()
MOCK=src.split('MOCK = r"""')[1].split('"""')[0]
MOCK=MOCK.replace("for(let i=0;i<40;i++) q.push(...rec());","{ const target=performance.now()*1000; let k=0; while(t0<target && k<2000){ q.push(...rec()); k++; } }")
CASES = {
 "normal (coins bien au-dessus)": [-80,-65,-66,-64,-65,-60,-78],
 "casserole (coins faibles)":     [-80,-75,-76,-74,-75,-62,-77],
 "sans blindage (faux tours)":    [-80,-68,-67,-66,-67,-58,-72],
 "a cote aussi fort":             [-80,-70,-71,-70,-70,-66,-68],
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ["fr","en"]:
          for name, levels in CASES.items():
            ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
            await ctx.add_init_script(MOCK)
            await ctx.add_init_script("localStorage.setItem('c5x.prefs', JSON.stringify({uiLang:'%s', voiceLang:'%s', accent:'violet'}))"%(lang,lang))
            pg = await ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
            E=pg.evaluate
            await pg.goto(URL, wait_until="commit"); await pg.wait_for_timeout(1500)
            await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(800)
            await E("document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(200)
            await E("document.getElementById('calGo').click()")
            for lvl in levels:
                await E(f"window.__lvl={lvl}"); await pg.wait_for_timeout(300)
                await E("document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4300)
            res = await E("document.querySelector('#calibBody .calib-level') ? document.querySelector('#calibBody .calib-level').firstChild.textContent : '-'")
            warn = await E("(document.querySelector('#calibBody .notice')||{}).textContent||''")
            print(lang, name, "->", res, "|", warn[:120], errs)
            if name.startswith("casserole"): await pg.screenshot(path=f"cal_out_{lang}.png", full_page=True)
            await ctx.close()
        await b.close()
asyncio.run(main())
