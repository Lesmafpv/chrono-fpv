# 1.1.1 : accueil, gate calibrée appliquée -> la sensibilité est remplacée par les seuils de la gate ;
# « Utiliser une sensibilité à la place » revient aux préréglages (même effet que décocher les valeurs perso).
import asyncio, json
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
CFG="JSON.parse(localStorage.getItem('c5mk.timer')||'{}')"
GATES=[{"id":"gRG","name":"Gate RG","enter":14.5,"exit":7}]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ["fr","en"]:
            init="if(!sessionStorage.getItem('__g')){sessionStorage.setItem('__g','1');localStorage.setItem('c5x.gates',%s)}" % json.dumps(json.dumps(GATES))
            ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}, device_scale_factor=2)
            await ctx.add_init_script(MOCK); await ctx.add_init_script(init)
            await ctx.add_init_script("if(!sessionStorage.getItem('__p')){sessionStorage.setItem('__p','1');localStorage.setItem('c5x.prefs', %s)}" % json.dumps(json.dumps({"uiLang":lang,"voiceLang":lang})))
            pg = await ctx.new_page(); pg.errs=[]
            pg.on("pageerror", lambda e: pg.errs.append(str(e)))
            await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
            E=pg.evaluate
            await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
            check(await E("!document.getElementById('c5xHsPreset').hidden && document.getElementById('c5xHsGate').hidden"),f"{lang} : sans gate, la sensibilité est affichée")
            await E("const s=document.getElementById('c5xQGate'); s.value='gRG'; s.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(400)
            check(await E(CFG+".customThresholds")==True,"gate choisie dans Session : seuils de la gate appliqués")
            check(await E("document.getElementById('c5xHsPreset').hidden && !document.getElementById('c5xHsGate').hidden"),"sensibilité masquée, seuils de la gate affichés")
            t=await E("document.getElementById('c5xHsGate').innerText")
            exp=("Gate « Gate RG »","entrée 14,5 dB · sortie 7,0 dB") if lang=="fr" else ("Gate “Gate RG”","entry 14.5 dB · exit 7.0 dB")
            check(exp[0] in t and exp[1] in t,"texte : "+t.replace("\n"," | ")[:160])
            await E("document.getElementById('c5xHsGate').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"shots/gate_{lang}.png")
            await E("document.getElementById('c5xHsUsePreset').click()"); await pg.wait_for_timeout(400)
            check(await E(CFG+".customThresholds")==False and await E("!document.getElementById('c5xHsPreset').hidden && !!document.querySelector('#c5xHomeSens #segSens')"),"« Utiliser une sensibilité » : préréglages de retour")
            # Auto : les seuils perso ne servent pas -> sensibilité affichée
            await E("const s=document.getElementById('c5xQGate'); s.value='gRG'; s.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
            await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(300)
            await E("document.querySelector('#segSens [data-v=auto]').click()"); await pg.wait_for_timeout(200)
            await E("C5X.back(); C5X.back()"); await pg.wait_for_timeout(400)
            check(await E("!document.getElementById('c5xHsPreset').hidden && document.getElementById('c5xHsGate').hidden"),"sensibilité Auto : sélecteur affiché (seuils de gate non utilisés)")
            check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
