# 1.1.2 (10e série) : mise à jour du pont XIAO par Bluetooth (bloc dans « Mettre à jour un firmware »).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
MOCKN="""(()=>{const N=window.C5Native;window.__calls=[];
N.getTransport=()=>window.__tr||'ble';
N.bleOtaInfo=()=>JSON.stringify({available:window.__av!==false,sizeKb:1126,bridge:window.__want||0,c5:{available:window.__c5!==false,sizeKb:837,version:'1.3.1-bp4',board:'c5zero'},connected:window.__co!==false,busy:false,mtu:247});
N.bleOtaStart=(t)=>window.__calls.push('start:'+t);N.bleOtaStartFor=(t,v)=>{window.__calls.push('start:'+t);window.__v=v;};N.bleOtaCancel=()=>window.__calls.push('cancel');
N.keepScreenOn=(b)=>window.__calls.push('screen:'+b);})()"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ("fr","en"):
            ctx,pg=await page(b,{"theme":"neon","uiLang":lang},400,900); E=pg.evaluate
            await E(MOCKN)
            await E("C5Flash.open({board:'c5zero'})"); await pg.wait_for_timeout(700)
            check(await E("!!document.getElementById('c5fOta')"), f"{lang} : bloc Bluetooth présent (natif, mode Bluetooth, firmware inclus)")
            t=await E("document.getElementById('c5fOta').innerText")
            check(("pont xiao" in t.lower() if lang=="fr" else "xiao bridge" in t.lower()), f"{lang} : titre ({t[:40]!r})")
            check(not await E("document.getElementById('c5fOtaGo').disabled"), f"{lang} : bouton actif quand le boîtier est connecté")
            await E("document.getElementById('c5fOtaGo').click()"); await pg.wait_for_timeout(200)
            check(await E("window.__calls.length")==0, f"{lang} : 1er appui = confirmation, rien d'envoyé")
            await E("document.getElementById('c5fOtaGo').click()"); await pg.wait_for_timeout(200)
            check(await E("window.__calls.join()")=="screen:true,start:xiao", f"{lang} : 2e appui lance l'envoi ({await E('window.__calls.join()')})")
            check(await E("!!document.getElementById('c5fOtaCancel') && !document.getElementById('c5fOtaGo')"), f"{lang} : pendant l'envoi : Annuler, plus de bouton d'envoi")
            await E("C5Flash._ota(JSON.stringify({state:'send',p:0.42,msg:''}))"); await pg.wait_for_timeout(150)
            check(await E("document.getElementById('c5fOtaPct').textContent")=="42 %" and await E("document.getElementById('c5fOtaBar').style.width")=="42%", f"{lang} : progression 42 %")
            await E("C5Flash.close()"); await pg.wait_for_timeout(150)
            check(await E("C5Flash.isOpen()"), f"{lang} : fermeture refusée pendant l'envoi")
            await E("document.getElementById('c5fOtaCancel').click()")
            check("cancel" in await E("window.__calls.join()"), f"{lang} : Annuler appelle le natif")
            await E("C5Flash._ota(JSON.stringify({state:'error',p:0.5,msg:'Liaison perdue : le boîtier garde son firmware actuel.'}))"); await pg.wait_for_timeout(150)
            check("garde son firmware" in await E("document.getElementById('c5fOta').innerText") and await E("!!document.getElementById('c5fOtaGo')"), f"{lang} : erreur affichée, on peut recommencer")
            check(await E("window.__calls.slice(-1)[0]")=="screen:false", f"{lang} : écran libéré après l'erreur")
            await E("document.getElementById('c5fOtaGo').click();document.getElementById('c5fOtaGo').click();C5Flash._ota(JSON.stringify({state:'done',p:1,msg:''}))"); await pg.wait_for_timeout(150)
            check(await E("!!document.querySelector('#c5fOta .msg.ok')"), f"{lang} : message de réussite")
            # version annoncée par le boîtier après le redémarrage : seule preuve que la mise à jour a pris
            for v,cls,mot in ((13,"ok","v13"),(11,"bad","v11")):
                await E("window.__want=13; window.__bi={v:11,at:Date.now(),part:'app0'}; C5X.bridgeInfo=()=>window.__bi; C5Flash._ota(JSON.stringify({state:'error',p:0,msg:''}))"); await pg.wait_for_timeout(100)
                t=await E("document.getElementById('c5fOta').innerText"); check("v11" in t and "v13" in t and await E("!!document.getElementById('c5fOtaOld')"), f"{lang} : versions affichées, envoi lent annoncé avec un ancien pont")
                await E("document.getElementById('c5fOtaGo').click();document.getElementById('c5fOtaGo').click();C5Flash._ota(JSON.stringify({state:'done',p:1,msg:''}))"); await pg.wait_for_timeout(900)
                check(await E("!document.querySelector('#c5fOta .msg.bad') && /(je vérifie|checking)/.test(document.getElementById('c5fOta').innerText)"), f"{lang} : pas de réussite annoncée avant le contrôle")
                await pg.wait_for_timeout(3600); await E(f"window.__bi={{v:{v},at:Date.now()+500,part:'app1'}}"); await pg.wait_for_timeout(900)
                check(await E(f"document.querySelector('#c5fOta .msg.{cls}')?.innerText.includes('{mot}')"), f"{lang} : boîtier revenu en v{v} : dit clairement")
                check(await E("window.__v")==11, f"{lang} : version du pont donnée à l'envoi")
            await E("window.__bi={v:13,at:Date.now()};C5Flash._ota(JSON.stringify({state:'error',p:0,msg:''}))"); await pg.wait_for_timeout(100)
            check(await E("!document.getElementById('c5fOtaOld')"), f"{lang} : pont v13 : plus d'annonce d'envoi lent")
            if lang=="fr": await E("document.getElementById('c5fOta').scrollIntoView({block:'center'})"); await pg.screenshot(path="/tmp/t87-pont.png")
            await E("window.__want=0;window.__calls=[];C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(400)
            check(await E("!!document.getElementById('c5fOtaGoC5')") and "1.3.1-bp4" in await E("document.getElementById('c5fOtaGoC5').textContent"), f"{lang} : bouton C5 avec la version")
            await E("document.getElementById('c5fOtaGoC5').click()"); await pg.wait_for_timeout(150)
            check("alimentation" in await E("document.getElementById('c5fOta').innerText") or "power" in await E("document.getElementById('c5fOta').innerText"), f"{lang} : confirmation C5 (alimentation branchée)")
            await E("document.getElementById('c5fOtaGoC5').click()"); await pg.wait_for_timeout(150)
            check(await E("window.__calls.join()")=="screen:true,start:c5", f"{lang} : envoi C5 lancé ({await E('window.__calls.join()')})")
            await E("C5Flash._ota(JSON.stringify({state:'done',p:1,msg:''}))"); await pg.wait_for_timeout(150)
            check("C5" in await E("document.querySelector('#c5fOta .msg.ok').innerText"), f"{lang} : réussite C5")
            await E("window.__c5=false;C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(400)
            check(not await E("!!document.getElementById('c5fOtaGoC5')") and await E("!!document.getElementById('c5fOtaGo')"), f"{lang} : sans firmware C5 inclus, seul le bouton du pont reste")
            await E("window.__c5=true")
            await E("window.__co=false;C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("document.getElementById('c5fOtaGo').disabled"), f"{lang} : bouton grisé quand le boîtier n'est pas connecté")
            await E("window.__tr='usb';C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("!document.getElementById('c5fOta')"), f"{lang} : en USB, le bloc n'apparaît pas")
            await E("window.__tr='ble';window.__av=false;window.__c5=false;C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("!document.getElementById('c5fOta')"), f"{lang} : sans firmware inclus, le bloc n'apparaît pas")
            check(not pg.errs, f"{lang} : aucune erreur JS {pg.errs[:2]}")
            await ctx.close()
        await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
