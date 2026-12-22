# 1.1.2 (6e série) : (1) états visuels des boutons « Mode de session » (y compris WebView sans color-mix()),
# (2) Coach FPV : tous les pilotes enregistrés, données du bon pilote.
import asyncio, json, time
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
now=int(time.time()*1000)
def sess(k,pid,name,base,track="t1",tname="Salon"):
    d=now-86400000*(20-k)
    return {"id":d+hash(pid)%1000,"date":d,"schema":2,"status":"completed","mode":"practice","track":track,"trackName":tname,
      "pilots":[{"pid":pid,"name":name,"ch":"R1","mhz":5658,"laps":[round(base+0.1*(i%3),3) for i in range(8)],"drone":"d1","droneName":"Tinyhawk","total":None}]}
HA=[sess(k,"pA","Mathieu",4.2) for k in range(4)]
HB=[sess(k+5,"pB","Léo",7.5) for k in range(4)]
SEED0="localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2}));if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.prefs',%s);localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.pilots',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s);localStorage.setItem('c5mk.timer',%s)}"
def seed(hist,pilots,theme="neon"):
    return SEED0 % tuple(json.dumps(json.dumps(x)) for x in [{"theme":theme,"uiLang":"fr"},hist,pilots,[{"id":"d1","name":"Tinyhawk"}],[{"id":"t1","name":"Salon"}],{"pilots":[{"id":"pA","name":"Mathieu","mhz":5658}]}])
async def ctxpage(b, init, w=400, h=860):
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h})
    await ctx.add_init_script(MOCK); await ctx.add_init_script(init)
    pg = await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1800)
    return ctx, pg
OPTS="[...document.querySelectorAll('#coPid option')].map(o=>o.value+':'+o.textContent)"
async def coach(E,pg):
    await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(500)
async def sel(E,pg,v):
    await E("(v=>{const s=document.getElementById('coPid');s.value=v;s.dispatchEvent(new Event('change'))})(%s)"%json.dumps(v)); await pg.wait_for_timeout(400)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ================= 1. Mode de session : états visuels =================
        for nocm in (False,True):
            for th in ["neon","competition","classique","soleil","oled","osd"]:
                ctx,pg=await page(b,{"theme":th,"uiLang":"fr"},400,900,nocolormix=nocm); E=pg.evaluate; await pg.wait_for_timeout(800)
                tag="%s%s"%(th," (sans color-mix)" if nocm else "")
                # un bouton choisi est « coloré » s'il a la classe on ET un fond différent de celui d'un bouton non choisi du même groupe
                PAINT="""(s=>{const e=document.querySelector(s);const c=getComputedStyle(e);const ref=[...e.parentElement.children].find(x=>!x.classList.contains('on')&&x!==e);const rb=ref?getComputedStyle(ref).backgroundColor:'';return [c.backgroundColor,c.backgroundImage!=='none'?'img':'',e.classList.contains('on'),rb]})"""
                async def paint(s): return await E(PAINT+"(%s)"%json.dumps(s))
                def colored(a): return a[2] and (a[1]=="img" or (a[0] not in ("rgba(0, 0, 0, 0)","transparent") and a[0]!=a[3]))
                async def state():
                    return await E("(()=>{const m=document.querySelector('#segMode .on'),s=document.querySelector('#segSens .on'),f=document.querySelector('#c5xHmFmt .on'),h=document.querySelector('#c5xHmSess .on');return [m&&m.dataset.v,s&&s.dataset.v,f&&f.dataset.v,h&&h.dataset.v]})()")
                # simule le :hover collé du toucher + la règle générale button:hover, plus forte que les règles du thème
                await pg.add_style_tag(content="html body button:hover:not(:disabled), html body button:focus:not(:disabled) { background: #171b20; border-color: #444; }")
                # entraînement
                a=await paint("#c5xHmSess [data-v=practice]"); r=await paint("#c5xHmSess [data-v=race]")
                check(colored(a) and not colored(r) and (await state())[0]=="practice", "%s : Entraînement coloré, Course normale, valeur = practice"%tag)
                await pg.click("#c5xHmSess [data-v=race]"); await pg.wait_for_timeout(500)
                a=await paint("#c5xHmSess [data-v=practice]"); r=await paint("#c5xHmSess [data-v=race]"); st=await state()
                check(colored(r) and not colored(a) and st[0]=="race" and st[3]=="race", "%s : Course colorée, Entraînement revenu à la normale, valeur = race"%tag)
                for fmt in ["race","timed","bestlap","consec3"]:
                    await pg.click("#c5xHmFmt [data-v=%s]"%fmt); await pg.wait_for_timeout(450)
                    cs=[colored(await paint("#c5xHmFmt [data-v=%s]"%k)) for k in ["race","timed","bestlap","consec3"]]
                    st=await state()
                    check(cs==[k==fmt for k in ["race","timed","bestlap","consec3"]] and st[0]==fmt and st[2]==fmt, "%s : format %s : seul ce bouton est coloré, valeur enregistrée = %s"%(tag,fmt,st[0]))
                for sv in ["vlow","low","medium","high","auto"]:
                    await pg.click("#segSens [data-v=%s]"%sv); await pg.wait_for_timeout(350)
                    cs=[colored(await paint("#segSens [data-v=%s]"%k)) for k in ["vlow","low","medium","high","auto"]]
                    check(cs==[k==sv for k in ["vlow","low","medium","high","auto"]], "%s : sensibilité %s : seul ce bouton est coloré"%(tag,sv))
                for al in ["peak","classic"]:
                    await pg.click("#segAlgo [data-v=%s]"%al); await pg.wait_for_timeout(350)
                    cs=[colored(await paint("#segAlgo [data-v=%s]"%k)) for k in ["classic","peak"]]
                    check(cs==[k==al for k in ["classic","peak"]], "%s : algorithme %s : seul ce bouton est coloré"%(tag,al))
                await pg.click("#c5xHmSess [data-v=practice]"); await pg.wait_for_timeout(500)
                a=await paint("#c5xHmSess [data-v=practice]"); r=await paint("#c5xHmSess [data-v=race]")
                check(colored(a) and not colored(r) and (await state())[0]=="practice", "%s : Entraînement touché (la souris reste dessus) : bien coloré"%tag)
                check(not pg.errs,"%s : aucune erreur JS"%tag); await ctx.close()
        # ================= 2. Coach FPV =================
        PILOTS=[{"id":"pA","name":"Mathieu"},{"id":"pB","name":"Léo"}]
        ctx,pg=await ctxpage(b,seed(HA,PILOTS)); E=pg.evaluate
        await coach(E,pg)
        o=await E(OPTS)
        check(o==["pA:Mathieu","pB:Léo"], "Coach : les 2 pilotes enregistrés sont proposés, même sans session pour Léo "+str(o))
        await sel(E,pg,"pA"); tA=await E("document.getElementById('c5xCoachBody').innerText")
        check(await E("document.getElementById('coPid').value")=="pA" and "Pas encore de session" not in tA, "pilote 1 sélectionné : ses données sont utilisées")
        await sel(E,pg,"pB"); tB=await E("document.getElementById('c5xCoachBody').innerText")
        check(await E("document.getElementById('coPid').value")=="pB" and "Pas encore de session exploitable" in tB and tB!=tA, "pilote 2 sélectionné : aucune donnée du pilote 1 (« Pas encore de session »)")
        pa=await E("(()=>{const h=JSON.parse(localStorage.getItem('c5x.history'));return [C5Coach.profile(h,'pA',null).sessions,C5Coach.profile(h,'pB',null).sessions]})()")
        check(pa==[4,0], "moteur : pilote 1 = 4 sessions, pilote 2 = 0 %s"%pa)
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # les deux pilotes ont des sessions : données différentes et indépendantes
        ctx,pg=await ctxpage(b,seed(HA+HB,PILOTS)); E=pg.evaluate; await coach(E,pg)
        await sel(E,pg,"pA"); tA=await E("document.getElementById('c5xCoachBody').innerText")
        await sel(E,pg,"pB"); tB=await E("document.getElementById('c5xCoachBody').innerText")
        await sel(E,pg,"pA"); tA2=await E("document.getElementById('c5xCoachBody').innerText")
        check("4.2" in tA or "4,2" in tA, "Mathieu : ses temps (~4.2 s) sont utilisés")
        check(("7.5" in tB or "7,5" in tB) and "4.2" not in tB and "4,2" not in tB, "Léo : ses temps (~7.5 s), aucun temps de Mathieu")
        check(tA==tA2 and tA!=tB, "retour sur Mathieu : mêmes données qu'avant (changement de pilote = changement de données)")
        # nouveau pilote et renommage
        await E("(()=>{const r=JSON.parse(localStorage.getItem('c5x.pilots'));r.push({id:'pC',name:'Nina'});localStorage.setItem('c5x.pilots',JSON.stringify(r))})()")
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(300); await coach(E,pg)
        o=await E(OPTS); check("pC:Nina" in o and len(o)==3, "nouveau pilote enregistré : proposé sans autre action "+str(o))
        await sel(E,pg,"pC"); check("Pas encore de session exploitable" in await E("document.getElementById('c5xCoachBody').innerText"), "nouveau pilote : aucune donnée héritée d'un autre")
        await E("(()=>{const r=JSON.parse(localStorage.getItem('c5x.pilots'));r.find(x=>x.id==='pB').name='Léo2';localStorage.setItem('c5x.pilots',JSON.stringify(r))})()")
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(300); await coach(E,pg)
        o=await E(OPTS); check("pB:Léo2" in o, "pilote renommé : nouveau nom affiché "+str(o))
        await sel(E,pg,"pB"); tB2=await E("document.getElementById('c5xCoachBody').innerText")
        check("7.5" in tB2 or "7,5" in tB2, "pilote renommé : ses données sont conservées (même identifiant)")
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
