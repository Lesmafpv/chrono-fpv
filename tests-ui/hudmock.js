
(() => {
  const log = window.__mocklog = [];
  let open = false, statusSeen = false, q = [], seq = 0, t0 = 0;
  function crc(b, s, e){ let c=0xFFFF; for(let i=s;i<e;i++){ c^=b[i]; for(let k=0;k<8;k++) c=(c&1)?(c>>>1)^0x8408:c>>>1;} return (~c)&0xFFFF; }
  function frame(type, payload){ const b=new Uint8Array(7+payload.length); b[0]=0xA5;b[1]=0x5A;b[2]=type.charCodeAt(0);b[3]=payload.length&255;b[4]=payload.length>>8;b.set(payload,5);const c=crc(b,2,5+payload.length);b[5+payload.length]=c&255;b[6+payload.length]=c>>8;return b; }
  function rec(){ const p=new Uint8Array(12+14); const dv=new DataView(p.buffer); dv.setUint16(0,seq++,true); dv.setUint8(2,1); dv.setUint32(4,0,true); dv.setUint32(8,1000,true);
    t0+=1000; dv.setUint32(12,t0,true); const ts=t0/1e6, g=()=>{let u=0;for(let k=0;k<6;k++)u+=Math.random();return u-3;}; window.__np=window.__np||3; window.__laps=window.__laps||[4.2,3.9,4.4,3.7,4.0,4.6,3.8,4.1]; window.__li=window.__li||0; if(ts>window.__np+0.4){ window.__np+=window.__laps[window.__li++%window.__laps.length]; } const dd=ts-window.__np; const bump=(Math.abs(dd)<0.25)?(window.__peak||15)*Math.cos(dd/0.25*Math.PI/2):0; const db=Math.round(((window.__lvl!==undefined? window.__lvl : -60)+(window.__lvl!==undefined?0:bump)+g()*1.2+((window.__noisy&&Math.random()<0.002)?6:0))*100); dv.setInt16(16,db,true); dv.setInt16(18,db,true); dv.setUint16(20,window.__mhz||5658,true); return frame("R",p); }
  const b64=u=>btoa(String.fromCharCode(...u));
  const ab=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const R = (id, v) => setTimeout(() => __c5native.resolve(id, v), 20);
  window.C5Native = {
    requestDevice(id){ log.push("requestDevice"); R(id, JSON.stringify({vendorId:0x303A,productId:0x1001})); },
    getDevices(){ return "[]"; },
    open(id){ log.push("open"); open=true; R(id, JSON.stringify({configuration:{interfaces:[
      {interfaceNumber:0,alternates:[{interfaceClass:2,endpoints:[{endpointNumber:1,direction:"in",type:"interrupt"}]}]},
      {interfaceNumber:1,alternates:[{interfaceClass:10,endpoints:[{endpointNumber:2,direction:"in",type:"bulk"},{endpointNumber:2,direction:"out",type:"bulk"}]}]}]}})); },
    read(){ if(!open) return "!"; if(window.__pause){ t0=performance.now()*1000; return ""; } if(window.__skipSeq){ seq+=window.__skipSeq; window.__skipSeq=0; } if(statusSeen){ { const target=performance.now()*1000; let k=0; while(t0<target && k<3000){ q.push(...rec()); k++; } } } if(!q.length) return ""; const u=new Uint8Array(q); q=[]; return b64(u); },
    write(s){ const t=new TextDecoder().decode(ab(s)); log.push("write:"+t.trim()); if(window.__noFw) return ab(s).length; if(/^ant\b/m.test(t)){ q.push(...frame("T", new TextEncoder().encode("ant "+(window.__antx?"external":"internal")+"\n"))); } if(/^!info/m.test(t)){ q.push(...frame("T", new TextEncoder().encode((window.__info||"bridge ble 1 rate auto mtu 247 in 1000 out 200 drops 3")+"\n"))); } if(t.startsWith("status") && !window.__noFw){ statusSeen=true; q.push(...frame("T", new TextEncoder().encode("C5MK firmware 1.2.3 single pilot"))); } return ab(s).length; },
    close(){ open=false; log.push("close"); },
    speak(t){ log.push("speak:"+t); }, ttsCancel(){}, ttsPending(){return false;}, ttsSpeaking(){return false;},
    setBars(c,l){ log.push('bars:'+c); }, keepScreenOn(o){ log.push("screen:"+o); }, vibrate(m){ log.push('vib:'+m); }, vibratePattern(p){ log.push('vibp:'+p); }, setImmersive(o){ log.push('imm:'+o); }, shareImage(b,n){ window.__shared=[n,b.length]; window.__img=b; log.push('share:'+n); }, saveFile(n,t){ log.push("save:"+n+":"+t.split("\n")[0]); },
    liveWrite(t){ localStorage.setItem('__nativeLive',t); return true; }, liveRead(){ return localStorage.getItem('__nativeLive'); }, liveClear(){ localStorage.removeItem('__nativeLive'); }, backupWrite(n,t){ log.push('backup:'+n); localStorage.setItem('__bk:'+n,t); return true; },
    backupList(){ const a=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k.startsWith('__bk:')) a.push({name:k.slice(5),size:localStorage.getItem(k).length,date:Date.now()}); } return JSON.stringify(a); },
    backupRead(n){ return localStorage.getItem('__bk:'+n)||''; },
    backupExport(n,t){ log.push('bkexport:'+n); window.__bkText=t; setTimeout(()=>C5X.backupEvent({t:'saved',ok:true}),30); },
    backupShare(n,t){ log.push('bkshare:'+n); window.__bkShared=t; },
    backupPick(){ log.push('bkpick'); setTimeout(()=>C5X.backupEvent(window.__pickText!=null?{t:'picked',ok:true,size:window.__pickText.length}:{t:'picked',ok:false,cancel:true}),30); },
    backupTake(){ const t=window.__pickText; window.__pickText=null; return t||''; },
    historyWrite(t){ window.__histWrites=(window.__histWrites||0)+1; localStorage.setItem('__histMirror',t); return true; },
    historyRead(){ return localStorage.getItem('__histMirror')||''; },
    getTransport(){ return window.__transport||'usb'; },
    setTransport(v){ log.push('transport:'+v); window.__transport=v; },
    bleBox(){ return JSON.stringify({addr:window.__bleAddr||'',name:window.__bleAddr?'ChronoFPV-A1B2':'',perms:true}); },
    bleForget(){ log.push('bleforget'); window.__bleAddr=''; },
    bleState(){ return JSON.stringify(window.__bleState||{state:'idle',msg:'',attempt:0,nextInMs:0,mtu:23,txFailed:0,txRetried:0,reconnects:0,btOn:true}); },
    bleRetryNow(){ log.push('bleretry'); },
    introGet(){ return window.__intro!==false; }, introSet(on){ log.push('intro:'+on); window.__intro=!!on; },
    sessionActive(on,t){ log.push('session:'+on+':'+t); window.__bg=on; }, sessionBackground(){ return !!window.__bg; },
    setVoiceVolume(v){ log.push('vol:'+v); window.__vol=v; }, setVoiceDuck(m){ log.push('duck:'+m); window.__duck=m; },
    ttsInfo(l){ return JSON.stringify(window.__ttsInfo||{ready:true,lang:'ok',offline:true}); },
    tutoSpeak(t,r,l,id){ log.push('tuto:'+t); window.__tutoSpoken=(window.__tutoSpoken||0)+1; window.__tutoLang=l; window.__tutoRate=r; window.__tutoCur=id; window.__tutoActive=true;
      if(window.__tutoFail){ setTimeout(()=>window.C5Tuto&&C5Tuto.ttsEvent(id,'error'),20); return; }
      setTimeout(()=>{ if(window.__tutoCur===id && window.__tutoActive){ window.__tutoActive=false; window.C5Tuto&&C5Tuto.ttsEvent(id,'done'); } }, window.__ttsMs||200); },
    tutoStop(){ log.push('tutostop'); window.__tutoActive=false; },
    flashReboot(){ log.push('flashreboot'); setTimeout(()=>{ if(window.__romMode){ window.__romMode=false; window.__noFw=false; window.C5X&&C5X.rebootDone(JSON.stringify({ok:true,why:'none'})); } else window.C5X&&C5X.rebootDone(JSON.stringify({ok:false,why:'no-rom'})); }, window.__rebootMs||400); },
    voiceStatus(){ const v=window.__v||(window.__v={installed:false,mic:false,listening:false,downloading:false,lang:window.__phone||'fr',phoneLang:window.__phone||'fr',bytes:(window.__phone==='en'?41205931:42233323)}); return JSON.stringify(v); },
    voiceMic(){ log.push('voicemic'); const v=window.__v; setTimeout(()=>{ v.mic=!window.__micDeny; C5Voice._ev(JSON.stringify({t:'mic',ok:v.mic})); },100); },
    voiceDownload(){ log.push('voicedl'); const v=window.__v; v.downloading=true; let p=0; const t=setInterval(()=>{ p+=25; C5Voice._ev(JSON.stringify({t:'progress',p})); if(p>=100){ clearInterval(t); v.downloading=false; v.installed=!window.__dlFail; C5Voice._ev(JSON.stringify(v.installed?{t:'model',ok:true}:{t:'model',ok:false,m:'serveur : HTTP 503'})); } },80); },
    voiceSetLang(l){ log.push('voicelang:'+l); const v=window.__v; v.lang=l; v.installed=false; v.bytes=(l==='en'?41205931:42233323); setTimeout(()=>C5Voice._ev(JSON.stringify({t:'lang',lang:l,installed:false})),60); },
    voiceCancel(){ log.push('voicecancel'); },
    voiceDelete(){ log.push('voicedelete'); window.__v.installed=false; setTimeout(()=>C5Voice._ev(JSON.stringify({t:'model',ok:false,deleted:true})),50); },
    voiceStart(){ log.push('voicestart'); const v=window.__v; setTimeout(()=>{ v.listening=v.installed&&v.mic; C5Voice._ev(JSON.stringify({t:'listening',ok:v.listening})); },150); },
    voiceWait(on){ log.push('voicewait:'+on); },
    voiceStop(){ log.push('voicestop'); const v=window.__v||{}; v.listening=false; setTimeout(()=>window.C5Voice&&C5Voice._ev(JSON.stringify({t:'listening',ok:false,m:'stopped'})),50); },
    bleProbe(){ log.push('bleprobe'); setTimeout(()=>window.__c5bleProbe&&window.__c5bleProbe(JSON.stringify(window.__probe||{ok:true,name:'ChronoFPV-A1B2',addr:'AA:BB:CC:DD:A1:B2'})), window.__probeMs||300); },
    appVersion(){ return window.__appv || '1.0-beta2'; },
    updateCheck(){ log.push('updcheck'); setTimeout(()=>C5X.updateEvent(window.__updFail?{t:'check',ok:false,msg:'HTTP 0'}:{t:'check',ok:true,releases:window.__updReleases||[]}),40); },
    updateDownload(u){ log.push('upddl:'+u); let d=0; const T=3600000; const it=setInterval(()=>{ if(window.__updCancel){ clearInterval(it); window.__updCancel=false; C5X.updateEvent({t:'error',code:'cancel'}); return; } d+=900000; if(d<T){ C5X.updateEvent({t:'progress',done:d,total:T}); } else { clearInterval(it); C5X.updateEvent(window.__updBadSig?{t:'error',code:'signature'}:{t:'ready',version:'1.0-beta3'}); } },60); },
    updateCancel(){ window.__updCancel=true; },
    updateInstall(){ log.push('updinstall'); setTimeout(()=>C5X.updateEvent(window.__updPerm?{t:'permission'}:{t:'installing'}),20); },
    updateReady(){ return window.__updReadyV||''; },
    updateBusy(){ return false; },
  };
})();
