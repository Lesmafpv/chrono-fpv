# Captures de l'appli 1.0 pour le site (780×1688) : python3 captures_site.py fr|en DOSSIER [noms,séparés,par,virgule]
# Récepteur simulé (simmock.js), données d'exemple. CAP_PORT = port du serveur des assets (8790 par défaut).
import asyncio, json, os, random, subprocess, sys, time
from base import *
LANG=sys.argv[1]; OUT=sys.argv[2]; ONLY=set(sys.argv[3].split(",")) if len(sys.argv)>3 else None; os.makedirs(OUT,exist_ok=True)
FR=LANG=="fr"; TRK="Jardin" if FR else "Garden"; TRK2="Salon RaceGOW" if FR else "Living room RaceGOW"
SIM=open(os.path.join(HERE,"simmock.js")).read(); now=int(time.time()*1000)
random.seed(11); hist=[]
for k in range(12):
    d=now-86400000*(26-k*2); t2=k in (3,6,9); b=2.6 if t2 else 4.5; sA=.30-.012*k; sB=.42
    lA=[round(b*(1-.0055*k)+random.triangular(-sA,sA*1.3,-sA*.2),3) for _ in range(14)]; lB=[round(b*1.045*(1-.0025*k)+random.triangular(-sB,sB*1.4,-sB*.2),3) for _ in range(14)]
    hist.append({"id":d,"date":d,"schema":2,"status":"completed","mode":"practice","track":"t2" if t2 else "t1","trackName":TRK2 if t2 else TRK,
      "pilots":[{"pid":"pA","name":"Max","ch":"R1","mhz":5658,"laps":lA,"drone":"d1","droneName":"Mobula 7","total":None},{"pid":"pB","name":"Léa","ch":"R3","mhz":5732,"laps":lB,"drone":"d2","droneName":"Meteor 75","total":None}]})
P2=[{"id":"pA","name":"Max","mhz":5658,"drone":"d1"},{"id":"pB","name":"Léa","mhz":5732,"drone":"d2"}]
def gen(o,laps,seed,pad=0): return json.loads(subprocess.run(["node",os.path.join(HERE,"flygen.mjs"),json.dumps(o),str(laps),str(seed),"1",str(pad)],capture_output=True,text=True,check=True).stdout)
LA=[4.42,4.31,4.12,4.55,4.24,4.38,4.19,4.33,4.27,4.4]; LB=[4.71,4.58,4.83,4.49,4.66,4.52,4.74,4.6,4.55]
def cum(t,l): out=[t]; [out.append(out[-1]+x) for x in l]; return out
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        async def mk(theme="competition",pilots=1,extra="",sim=None,cfgx=None,gates=None,link="usb"):
            ctx=await b.new_context(locale="fr-FR" if FR else "en-US",user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile",viewport={"width":412,"height":892},device_scale_factor=780/412)
            cfg={"pilots":P2[:pilots],"mode":"practice","laps":5,"sens":"medium","minLapS":3,"voice":True}; cfg.update(cfgx or {})
            s={"up":900,"entries":len((cfgx or {}).get("pilots") or P2[:pilots]),"ant":"external","rate":400,"noise":1.6,"half":.42,"peak":27,"base":{"5658":-62,"5732":-62}}; s.update(sim or {})
            st={"c5x.history":hist,"c5x.prefs":{"theme":theme,"track":"t1","uiLang":LANG,"voiceLang":LANG,"link":link,"f1Start":False},"c5x.schema":2,"c5x.pilots":[{"id":"pA","name":"Max"},{"id":"pB","name":"Léa"}],"c5x.drones":[{"id":"d1","name":"Mobula 7"},{"id":"d2","name":"Meteor 75"}],"c5x.tracks":[{"id":"t1","name":TRK},{"id":"t2","name":TRK2}],"c5mk.timer":cfg,"c5x.tuto":{"state":"skipped","v":2}}
            if gates: st["c5x.gates"]=gates
            await ctx.add_init_script(MOCK); await ctx.add_init_script("window.__appv='1.0'; window.__antx=true; window.__transport='%s'; %s\nif(!sessionStorage.getItem('__i')){sessionStorage.setItem('__i','1'); const st=%s; for(const k in st) localStorage.setItem(k,JSON.stringify(st[k]))}\nwindow.__s0=%s;\n%s"%(link,extra,json.dumps(st),json.dumps(s),SIM))
            pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror",lambda e:pg.errs.append(str(e)))
            await pg.goto("http://127.0.0.1:%s/timer.html"%os.environ.get("CAP_PORT","8790"),wait_until="commit"); await pg.wait_for_timeout(1500)
            await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1800); return ctx,pg
        done=[]
        async def S(pg,n):
            await pg.evaluate("(()=>{const t=document.getElementById('c5xToast'); if(t) t.classList.remove('on'); const a=document.getElementById('notice'); if(a&&!a.hidden&&/calib/.test('%s')) a.hidden=true})()"%n); await pg.wait_for_timeout(300)
            if ONLY is None or n in ONLY: await pg.screenshot(path=f"{OUT}/{n}.png"); done.append(n)
            if pg.errs: print("ERREURS",n,pg.errs[:2])
        want=lambda *n: ONLY is None or any(x in ONLY for x in n)
        async def C(pg,i,ms=400): await pg.evaluate("i=>document.getElementById(i).click()",i); await pg.wait_for_timeout(ms)
        async def Q(pg,q,ms=500): await pg.evaluate("q=>document.querySelector(q).click()",q); await pg.wait_for_timeout(ms)
        async def passes(pg,la,lb=None,t=1.0): await pg.evaluate("([a,b])=>{const n=performance.now()/1000;__s.passes={5658:a.map(x=>n+x),5732:(b||[]).map(x=>n+x)}}",[cum(t,la),cum(t+.7,lb) if lb else None])
        top=lambda pg,q,d=80: pg.evaluate("([q,d])=>{const e=document.querySelector(q); window.scrollTo(0,e.getBoundingClientRect().top+scrollY-d)}",[q,d])
        # ---- calibration en vol ; son résultat sert aussi à l'écran Chrono
        cal=gen({"seed":8001,"T":4.4,"shield":8},5,8101); gate=None
        ctx,pg=await mk(pilots=1,sim={"speed":4,"rate":200,"entries":2,"base":{"5658":-88},"noise":0})
        await pg.evaluate("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(600); await S(pg,"20-calibration-consignes")
        await pg.evaluate("f=>{__s.flight={5658:{fs:f.fs,v:f.v,t0:__now()+.2}}}",cal); await pg.wait_for_timeout(300); await C(pg,"calGo"); await pg.wait_for_timeout(int(len(cal["v"])/200/4*1000)+300); await C(pg,"calStop"); await C(pg,"calAnalyse",1200)
        await pg.evaluate("n=>{document.getElementById('calGateName').value=n}",TRK); await S(pg,"21-calibration-resultat"); await C(pg,"calApply",600)
        cfg=await pg.evaluate("JSON.parse(localStorage.getItem('c5mk.timer'))"); gates=await pg.evaluate("JSON.parse(localStorage.getItem('c5x.gates'))"); await ctx.close()
        fly=cfg["pilots"][0]["fly"]; gid=gates[0]["id"]
        for q in P2: q["fly"]=fly; q["gateProfile"]=gid
        G={"flyOn":True,"gateProfile":gid}
        # ---- écran Chrono et thèmes (deux pilotes, gate calibrée)
        if want("01-chrono","theme-competition"):
            ctx,pg=await mk(pilots=2,cfgx=G,gates=gates); await passes(pg,LA,LB,.2); await pg.wait_for_timeout(5500); await S(pg,"01-chrono"); await S(pg,"theme-competition"); await ctx.close()
        for th in ("oled","osd","soleil","classique","neon"):
            if want("theme-"+th): ctx,pg=await mk(th,2,cfgx=G,gates=gates); await passes(pg,LA,LB,.2); await pg.wait_for_timeout(5500); await S(pg,"theme-"+th); await ctx.close()
        # ---- séance à deux, résultats, réception, coach, historique (réglage Moyenne : le signal simulé ne vient pas de la gate apprise)
        def nogate(): return [{k:v for k,v in q.items() if k not in("fly","gateProfile")} for q in P2]
        if want("02-course"):
            ctx,pg=await mk(cfgx={"pilots":nogate()[:1]}); await C(pg,"btnStart",200); await passes(pg,LA); await pg.wait_for_timeout(int((1+sum(LA[:6])+2.7)*1000)); await S(pg,"02-course"); await ctx.close()
        if want("24-course-2-pilotes","03-resultats","04-bilan-entrainement","05-reception","06-coach","07-objectifs","08-programme","09-progression-coach","10-historique","11-comparateur","12-progression","13-reglages","14-sauvegarde","15-materiel","23-historique-pistes"):
            ctx,pg=await mk(cfgx={"pilots":nogate()}); E=pg.evaluate; await C(pg,"btnStart",200); await passes(pg,LA,LB); await pg.wait_for_timeout(int((1+sum(LA[:6])+2.2)*1000)); await S(pg,"24-course-2-pilotes"); await pg.wait_for_timeout(int(sum(LA[6:])*1000))
            await C(pg,"btnStop",200); await E("C5X.hooksRef().c5Stop&&C5X.hooksRef().isRunning()&&C5X.hooksRef().c5Stop()"); await pg.wait_for_timeout(1800); await E("window.scrollTo(0,0)"); await S(pg,"03-resultats")
            await C(pg,"c5xCoachBtn",600); await S(pg,"04-bilan-entrainement"); await E("C5X.back()"); await C(pg,"c5xRxBtn",600); await E("document.getElementById('c5xSheet').scrollTop=document.querySelectorAll('#c5xSheet .card')[1].offsetTop-10"); await S(pg,"05-reception"); await E("C5X.back()")
            await Q(pg,"#c5xTabs [data-tab=coach]"); await S(pg,"06-coach"); await Q(pg,"[data-cotab=goals]"); await S(pg,"07-objectifs"); await Q(pg,"[data-prog]",700)
            await E("(()=>{let e=document.querySelector('.c5x-step'); e=e&&e.closest('.card'); if(e) window.scrollTo(0,e.getBoundingClientRect().top+scrollY-74)})()"); await S(pg,"08-programme"); await Q(pg,"[data-cotab=progress]"); await E("window.scrollTo(0,0)"); await S(pg,"09-progression-coach")
            await Q(pg,"#c5xTabs [data-tab=hist]"); await E("(()=>{const e=[...document.querySelectorAll('#c5xHist h3,#c5xHist .card,.card')].find(x=>/^(PILOTES|PILOTS|Pilotes|Pilots)/.test(x.innerText)); })()"); await S(pg,"10-historique")
            await Q(pg,"[data-htab=compare]"); await E("window.scrollTo(0,330)"); await S(pg,"11-comparateur"); await Q(pg,"[data-htab=progress]"); await S(pg,"12-progression")
            await E("window.scrollTo(0,0)"); await Q(pg,"[data-htab=overview],[data-htab=general],[data-htab]")
            for v in ("Max",): await E("(n=>{for(const s of document.querySelectorAll('select')){const o=[...s.options]; const p=o.find(x=>x.text===n&&/Tous les pilotes|All pilots/.test(o[0].text)); if(p){s.value=p.value; s.dispatchEvent(new Event('change',{bubbles:true}))}}})('%s')"%v); await pg.wait_for_timeout(500)
            await E("(()=>{for(const s of document.querySelectorAll('select')){if(/Toutes les pistes|All tracks/.test(s.options[0].text)){s.value=s.options[0].value; s.dispatchEvent(new Event('change',{bubbles:true}))}}})()"); await pg.wait_for_timeout(500)
            await E("(()=>{const e=document.querySelector('.c5x-bytrack'); if(e) window.scrollTo(0,e.getBoundingClientRect().top+scrollY-420)})()"); await S(pg,"23-historique-pistes")
            await E("C5X.openSettings()"); await pg.wait_for_timeout(400); await S(pg,"13-reglages"); await E("C5X.openSettings('data')"); await pg.wait_for_timeout(400); await S(pg,"14-sauvegarde"); await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(400); await S(pg,"15-materiel"); await ctx.close()
        # ---- Bluetooth
        if want("22-bluetooth"):
            INFO="bridge ble 9 rate auto mtu 247 in 100 out 100 drops 0 budget 40000 wifi 0 itvl 15 nerr 0 sent 1 lps 71000 crc 0 merge 1/8 txp 3 auto rssi -52 ota 1 c5ota 1"
            BS=json.dumps({"state":"connected","msg":"","attempt":0,"nextInMs":0,"mtu":247,"txFailed":0,"txRetried":0,"reconnects":0,"btOn":True})
            ctx,pg=await mk(link="ble",cfgx={"pilots":nogate()},sim={"info":INFO},extra="window.__bleAddr='AA:BB'; window.__bleState=%s;"%BS); await passes(pg,LA,LB,.2); await pg.evaluate("window.__c5bleState&&window.__c5bleState(JSON.stringify(window.__bleState))"); await pg.wait_for_timeout(7500)
            await pg.evaluate("C5X.openSettings('hw')"); await pg.wait_for_timeout(900); await S(pg,"22-bluetooth"); await ctx.close()
        # ---- voix, pause, tutoriel
        V="localStorage.setItem('c5x.voicecmd',JSON.stringify({enabled:true})); window.__v={installed:true,mic:true,listening:false,downloading:false,lang:'%s',phoneLang:'%s',bytes:42233323};"%(LANG,LANG)
        for n,x in (("16-voix-desactivee",""),("17-commandes-vocales",V)):
            if want(n): ctx,pg=await mk(extra=x); await pg.evaluate("C5X.openSettings('display')"); await pg.wait_for_timeout(500); await top(pg,"#c5vSec",90); await S(pg,n); await ctx.close()
        if want("18-pause-vocale"):
            ctx,pg=await mk(extra=V,cfgx={"pilots":nogate()[:1]}); await C(pg,"btnStart",200); await passes(pg,LA); await pg.wait_for_timeout(int((1+sum(LA[:4])+1.6)*1000)); await pg.evaluate("C5Voice._ev(JSON.stringify({t:'heard',text:'%s pause'}))"%("chrono" if FR else "chronos")); await pg.wait_for_timeout(1300); await pg.evaluate("window.scrollTo(0,0)"); await S(pg,"18-pause-vocale"); await ctx.close()
        if want("19-tutoriel"):
            ctx,pg=await mk(cfgx={"pilots":nogate()}); await pg.evaluate("window.__ttsMs=60000; C5Tuto.start()"); await pg.wait_for_timeout(1500)
            for _ in range(3): await C(pg,"c5xTNext",1700)
            await S(pg,"19-tutoriel"); await ctx.close()
        await b.close(); print(LANG,len(done),"captures")
asyncio.run(main())
