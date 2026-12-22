# 1.0 RC : calibration de la gate en vol (enregistrement, compte, verdict, application, séance filtrée, sensibilité, gates, 2 pilotes, anglais, refus).
import asyncio, json, os, subprocess, sys
from base import *
SIM=open(os.path.join(HERE,"simmock.js")).read()
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m,flush=True); ok=ok and bool(c)
def gen(o,laps,seed,ground,pad=0): return json.loads(subprocess.run(["node",os.path.join(HERE,"flygen.mjs"),json.dumps(o),str(laps),str(seed),str(int(ground)),str(pad)],capture_output=True,text=True,check=True).stdout)
P=[{"id":"p0","name":"Marc","mhz":5658},{"id":"p1","name":"Léo","mhz":5843}]
def C(n=1,**k):
    c={"pilots":P[:n],"mode":"practice","laps":3,"timeMin":3,"sens":"low","voice":False,"minLapS":3}; c.update(k); return c
T=lambda i:"(document.getElementById('%s')||{}).innerText||''"%i
BODY=T("calibBody"); CFG="JSON.parse(localStorage.getItem('c5mk.timer'))"
SPEED=4
async def sim(b,cfg,lang="fr",w=400,h=860,theme="competition",**k):
    s={"up":900,"speed":SPEED,"rate":200,"entries":2,"base":{"5658":-88,"5843":-88}}
    ctx,pg=await page(b,{"uiLang":lang,"theme":theme},w,h,cfg,"window.__s0=%s;\n%s"%(json.dumps(s),SIM),**k)
    await pg.wait_for_function("C5X.hooksRef().c5Connected()",timeout=15000); return ctx,pg
async def click(pg,i,ms=250): await pg.evaluate("i=>document.getElementById(i).click()",i); await pg.wait_for_timeout(ms)
async def play(pg,f,mhz="5658"): await pg.evaluate("([m,f])=>{__s.flight={[m]:{fs:f.fs,v:f.v,t0:__now()+.2}}}",[mhz,f]); 
async def fly(pg,f,mhz="5658",pilot=None,shot=None):
    await pg.evaluate("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(300)
    if pilot is not None: await pg.evaluate("i=>document.querySelector('#calPilot [data-i=\"'+i+'\"]').click()",pilot); await pg.wait_for_timeout(250)
    await play(pg,f,mhz); await pg.wait_for_timeout(300); await click(pg,"calGo"); await pg.wait_for_timeout(int(len(f["v"])/f["fs"]/SPEED*600))
    if shot: await pg.screenshot(path=shot)
    await pg.wait_for_timeout(int(len(f["v"])/f["fs"]/SPEED*400)+200); await click(pg,"calStop")
OV="(()=>{const w=innerWidth,o=[];document.querySelectorAll('#calib *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>w+1||r.left<-1)&&!e.closest('svg'))o.push(e.tagName+'#'+e.id+'.'+e.className)});return o.slice(0,4)})()"
A8={"seed":8001,"T":4,"shield":8}
async def main_case(b):
    cal=gen(A8,5,8101,True); te=gen(A8,9,8301,True,6); ctx,pg=await sim(b,C()); E=pg.evaluate; os.makedirs("shots",exist_ok=True)
    await E("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(500); t=await E(BODY)
    check("5 tours" in t and "6 fois" in t and "loin de la gate" in t and not await E(OV), "consignes : 5 tours, 6 passages, décoller loin de la gate"); check("dB" in await E(T("c5fLive")), "signal en direct : "+await E(T("c5fLive")))
    check("coin" not in t.lower() and "2 m de la gate" not in t and not await E("!!document.getElementById('c5xYaw')"), "plus rien de l'ancienne calibration (coins, yaw)"); await pg.screenshot(path="shots/vol_intro.png",full_page=False)
    check(await E("C5X.back()") and await E("document.getElementById('calib').hidden"), "Retour d'Android sur les consignes : ferme la calibration")
    await fly(pg,cal,shot="shots/vol_rec.png"); check((await E("C5X.hooksRef().calibState()"))["step"]=="count", "vol enregistré, l'appli demande le nombre de passages"); await pg.screenshot(path="shots/vol_compte.png")
    check(await E(T("calN"))=="6" and "5 tours" in await E(T("calLaps")), "6 passages proposés = 5 tours"); await click(pg,"calPlus",80); await click(pg,"calAnalyse",900)
    check("6 passages" in await E(T("c5fAlt")), "7 annoncés, 6 volés : l'appli propose 6 : "+(await E(T("c5fAlt")))[:70]); await click(pg,"calAlt",900)
    r=await E("(()=>{const r=C5X.hooksRef().calibState().res;return{ok:r.ok,level:r.level,laps:r.laps,n:r.passes.length,alt:r.alt||0}})()"); truth=[b-a for a,b in zip(cal["pass"],cal["pass"][1:])]
    check(r["ok"] and r["n"]==6 and not r["alt"] and all(abs(a-c)<.1 for a,c in zip(r["laps"],truth)), f"6 passages retrouvés, tours justes {[round(x,2) for x in r['laps']]}"); check(r["level"]=="good" and "Gate bien reconnue" in await E(T("c5fVerdict")), "verdict : "+(await E(T("c5fVerdict"))).replace("\n"," ")[:110])
    check((await E(BODY)).count("Tour ")>=5 and await E("document.getElementById('c5fCv').width>300") and not await E(OV), "courbe du vol et temps des 5 tours affichés"); await pg.screenshot(path="shots/vol_resultat.png",full_page=False)
    await E("window.__sent=null; const o=C5Native.backupShare; C5Native.backupShare=(n,t)=>{window.__sent=[n,t]}"); await click(pg,"calSend"); s=await E("__sent"); j=json.loads(s[1]) if s else {}
    check(s and s[0].endswith(".json") and j["format"]=="chrono-fpv-vol" and j["passes"]==6 and len(j["dtMs"])==len(j["dB10"])>3000 and "Marc" not in s[1], f"signal du vol envoyé pour analyse ({len(s[1])//1024 if s else 0} Ko, sans nom de pilote)")
    await click(pg,"calApply",500); c=await E(CFG); g=await E("C5X.gates()")
    check(c["flyOn"] and not c["customThresholds"] and c["pilots"][0]["fly"]["v"]==1 and len(g)==1 and g[0]["name"]=="Gate 1" and g[0]["fly"], "appliquée et enregistrée : Gate 1"); check("Gate apprise" in await E("document.getElementById('notice').textContent"), "message : "+(await E("document.getElementById('notice').textContent"))[:120])
    check(await E("!document.getElementById('c5xHsGate').hidden && document.getElementById('c5xHsPreset').hidden") and "Gate 1" in await E("document.getElementById('c5xHsGateName').textContent") and "dB" in await E("document.getElementById('c5xHsGateVal').textContent"), "accueil : gate calibrée à la place de la sensibilité, "+await E("document.getElementById('c5xHsGateVal').textContent"))
    check("Calibrée en vol" in await E("document.getElementById('c5xHcSub').textContent") and await E("document.getElementById('c5xQGate').value")==g[0]["id"] and "NaN" not in await E("document.body.innerText"), "carte et liste des gates à jour : "+await E("document.getElementById('c5xHcSub').textContent"))
    # séance
    await click(pg,"btnStart",700); await play(pg,te); await pg.wait_for_timeout(int(len(te["v"])/te["fs"]/SPEED*1000)+900); truth=[b-a for a,b in zip(te["pass"],te["pass"][1:])]
    await E("C5X.hooksRef().c5Stop()"); await pg.wait_for_timeout(800); h=await E("JSON.parse(localStorage.getItem('c5x.history')).slice(-1)[0]"); l=h["pilots"][0]["laps"]; l=[x if isinstance(x,(int,float)) else x.get("t") for x in l]
    check(len(l)==9 and all(abs(a-c)<.12 for a,c in zip(l,truth)), f"séance : 9 tours sur 9, temps justes {[round(x,2) for x in l]}"); rj=[p.get("rejected",{}).get("elsewhere",0) for p in (h.get("rx") or {}).get("pilots",[])]
    check(rj and rj[0]>=1, f"passages ailleurs ignorés et notés dans l'analyse de réception : {rj}")
    await E("document.getElementById('btnSetup')?.click(); C5X.hooksRef().showSetup()"); await pg.wait_for_timeout(300)
    # sensibilité puis retour à la gate
    await click(pg,"c5xHsUsePreset",400); c=await E(CFG); check(not c["flyOn"] and await E("document.getElementById('c5xHsGate').hidden && !document.getElementById('c5xHsPreset').hidden"), "« Utiliser une sensibilité à la place » : retour aux préréglages ("+c["sens"]+")")
    await E("var s=document.getElementById('c5xQGate'); s.value=C5X.gates()[0].id; s.dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(400); c=await E(CFG); check(c["flyOn"] and "Gate 1" in await E("document.getElementById('c5xHsGateName').textContent"), "gate choisie dans la liste : de nouveau utilisée")
    await E("document.querySelector('#segSens [data-v=medium]').click()"); await pg.wait_for_timeout(300); check(not (await E(CFG))["flyOn"], "choisir une sensibilité arrête la gate calibrée"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
async def refus(b):
    f=gen({"seed":8001,"T":4},5,8101,True); ctx,pg=await sim(b,C()); E=pg.evaluate
    await E("__s.mute=true"); await pg.wait_for_timeout(1800); await E("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(500); await click(pg,"calGo"); check((await E("C5X.hooksRef().calibState()"))["step"]=="intro" and "aucune mesure" in await E(T("c5fLive")), "sans mesure : l'enregistrement ne démarre pas, l'écran dit pourquoi")
    await E("__s.mute=false"); await pg.wait_for_timeout(500); await click(pg,"calGo",600); await click(pg,"calStop"); check((await E("C5X.hooksRef().calibState()"))["step"]=="rec" and "trop court" in await E(T("c5fLost")), "vol trop court : refusé, l'enregistrement continue")
    await pg.wait_for_timeout(2500); await click(pg,"calStop"); await click(pg,"calAnalyse",900); t=await E(BODY); check("Calibration impossible" in t and await E("!document.getElementById('calApply')") and await E("!!document.getElementById('calSend')"), "aucun passage dans le vol : "+t.replace("\n"," ")[:130]); await pg.screenshot(path="shots/vol_echec.png")
    check(await E("C5X.back()") and (await E("C5X.hooksRef().calibState()"))["step"]=="intro", "Retour d'Android depuis le résultat : revient aux consignes"); await click(pg,"calGo",900); await E("__s.up=5"); await pg.wait_for_timeout(900); st=await E("C5X.hooksRef().calibState()"); check(st["step"]=="intro", "récepteur redémarré pendant le vol : recommencer, avec un message : "+await E("document.getElementById('c5xToast')?.innerText||''"))
    await click(pg,"calCancel"); c=await E(CFG); check(await E("document.getElementById('calib').hidden") and not c.get("flyOn") and c["sens"]=="low", "Annuler : rien n'a changé"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
    # modèle abîmé dans les réglages : la sensibilité reste en service
    ctx,pg=await sim(b,C(flyOn=True,pilots=[{**P[0],"fly":{"v":1,"T":4}}])); check(await pg.evaluate("document.getElementById('c5xHsGate').hidden") and not pg.errs, f"modèle abîmé : ignoré sans erreur {pg.errs[:1]}"); await ctx.close()
async def deux(b):
    f=gen(A8,5,8101,True); ctx,pg=await sim(b,C(2)); E=pg.evaluate; await fly(pg,f,"5658",0); await click(pg,"calAnalyse",900); n=await E(T("calOthers")); check("Léo" in n and "sensibilité" in n, "2 pilotes, calibration de Marc : "+n); await click(pg,"calApply",500)
    check(await E("!document.getElementById('c5xHsPreset').hidden && !document.getElementById('c5xHsGate').hidden") and "Léo : pas encore calibré" in await E("document.getElementById('c5xHsGateVal').textContent"), "Léo garde la sensibilité, affichée : "+await E("document.getElementById('c5xHsGateVal').textContent"))
    await fly(pg,f,"5843",1); await click(pg,"calAnalyse",900); n=await E(T("calOthers")); check("Marc" in n and "précédente" in n and await E("document.getElementById('calGateName').value")=="Gate 2", "calibration de Léo : nouveau nom, Marc garde la sienne : "+n); await click(pg,"calApply",500)
    c=await E(CFG); check(all(p["fly"]["v"]==1 for p in c["pilots"]) and [p["gateProfile"] for p in c["pilots"]]==[g["id"] for g in await E("C5X.gates()")], "chacun sa gate"); await fly(pg,f,"5658",0); await click(pg,"calAnalyse",900); check(await E("document.getElementById('calGateName').value")=="Gate 1", "Marc recalibré : sa propre gate est reproposée"); await click(pg,"calApply",400); check(len(await E("C5X.gates()"))==2, "gate mise à jour, pas de doublon"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
async def anglais(b):
    f=gen({"seed":7003},5,7103,True); FR=" (le|la|les|des|une|du|et|dans|passages?|tours?|pilote|vol) "
    for w,h,th,nc in [(320,640,"competition",False),(360,740,"light",True),(740,360,"oled",False)]:
        ctx,pg=await sim(b,C(2),"en",w,h,th,nocolormix=nc); E=pg.evaluate; bad=[]; 
        async def look(n):
            t=await E("document.getElementById('calib').innerText"); import re; m=re.search(FR," "+t.replace("\n"," ")+" "); o=await E(OV); 
            if m or o: bad.append((n,m and m.group(0),o))
        await E("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(300); await look("intro"); await click(pg,"calCancel"); await fly(pg,f,"5658",0,f"shots/vol_en_{w}.png"); await look("compte"); await click(pg,"calAnalyse",900); await look("résultat"); await pg.screenshot(path=f"shots/vol_en_res_{w}.png")
        v=(await E(T("c5fVerdict"))).replace("\n"," "); check(not bad, f"anglais {w}px {th} : tout en anglais, rien ne dépasse {bad[:2]} | {v[:120]}"); await click(pg,"calApply",400); check("Gate learned for Marc" in await E("document.getElementById('notice').textContent") and not pg.errs, f"appliquée {pg.errs[:1]}"); await ctx.close()
async def main():
    which=sys.argv[1].split(",") if len(sys.argv)>1 else ["base","refus","deux","anglais"]
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for k,f in (("base",main_case),("refus",refus),("deux",deux),("anglais",anglais)):
            if k in which: await f(b)
        await b.close()
    print("RESULT",("TOUT OK" if ok else "ECHECS")); sys.exit(0 if ok else 1)
asyncio.run(main())
