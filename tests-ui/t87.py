# 1.1.2 (10e série) : mise à jour du pont XIAO par Bluetooth (bloc dans « Mettre à jour un firmware »).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
MOCKN="""(()=>{const N=window.C5Native;window.__calls=[];
N.getTransport=()=>window.__tr||'ble';
N.bleOtaInfo=()=>JSON.stringify({available:window.__av!==false,sizeKb:1126,connected:window.__co!==false,busy:false,mtu:247});
N.bleOtaStart=()=>window.__calls.push('start');N.bleOtaCancel=()=>window.__calls.push('cancel');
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
            check(await E("window.__calls.join()")=="screen:true,start", f"{lang} : 2e appui lance l'envoi ({await E('window.__calls.join()')})")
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
            await E("window.__co=false;C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("document.getElementById('c5fOtaGo').disabled"), f"{lang} : bouton grisé quand le boîtier n'est pas connecté")
            await E("window.__tr='usb';C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("!document.getElementById('c5fOta')"), f"{lang} : en USB, le bloc n'apparaît pas")
            await E("window.__tr='ble';window.__av=false;C5Flash.close();C5Flash.open({})"); await pg.wait_for_timeout(500)
            check(await E("!document.getElementById('c5fOta')"), f"{lang} : sans firmware inclus, le bloc n'apparaît pas")
            check(not pg.errs, f"{lang} : aucune erreur JS {pg.errs[:2]}")
            await ctx.close()
        await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
