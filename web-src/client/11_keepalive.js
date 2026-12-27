/* ---------- v5_391 STAY CONNECTED WHEN THE PHONE / PC IS LOCKED ----------
   A locked phone or PC hides the page; the browser / OS then throttles or freezes it and the connection dies. What this part does (best effort, a web page cannot force it):
   1. a looping near-silent <audio> + Media Session: the OS keeps a page that is playing audio alive with the screen off (Android Chrome, iOS Safari / home-screen app).
      It may show a small "World of Ascension" media card on the lock screen. ?ka=0 (or localStorage woa_ka='0') turns this part off.
   2. a Web Lock: Chrome does not freeze / discard a page that holds one.
   3. a Worker heartbeat (workers are not throttled): the ping + dead-connection watchdog + reconnect keep running while the page is hidden
      (main-thread timers of a hidden tab are slowed to 1 per minute, so the old reconnect could wait a minute).
   4. on waking (visible / pageshow / focus / online / resume): a ping probe. If the socket is still alive the game carries on at once (no 'Connection lost' wall);
      if nothing answers within 4 s the socket is closed and re-opened immediately.
   The server side (ws.go / game.go): a sleeping client now gets 90 s instead of 40 s before the server drops it. */
const KA={on:true,aud:null,lock:false,seq:0,tryAt:0};
try{KA.on=!/[?&]ka=0(&|$)/.test(location.search)&&localStorage.getItem('woa_ka')!=='0'}catch(e){}
function kaWavUrl(){
  const n=80000,b=new Uint8Array(44+n*2),dv=new DataView(b.buffer),w=(o,t)=>{for(let i=0;i<t.length;i++)b[o+i]=t.charCodeAt(i)};
  w(0,'RIFF');dv.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,8000,true);dv.setUint32(28,16000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,n*2,true);
  /* v5_707 10 s long (phones ignore media under 5 s for background / lock screen playback) and a 20 Hz tone near -53 dBFS: too low and quiet to hear,
     but above the level the browser counts as silence (the old +-2 samples were treated as silent, so the locked page was still frozen) */
  for(let i=0;i<n;i++)dv.setInt16(44+i*2,Math.round(100*Math.sin(2*Math.PI*20*i/8000)),true);
  return URL.createObjectURL(new Blob([b],{type:'audio/wav'}));
}
function kaPlay(){
  if(!KA.on||!started||!KA.aud)return;
  if(KA.aud.paused){try{const p=KA.aud.play();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
  try{if(navigator.mediaSession)navigator.mediaSession.playbackState='playing'}catch(e){}
}
function netProbe(){ /* just woke up: is the socket still alive? */
  if(!started||!AUTH.ok||NET.giveUp)return;
  const w=NET.ws;
  if(!w||w.readyState>1){NET.fails=0;netConnect();return}
  if(w.readyState===0)return;
  const t0=Date.now();NET.grace=t0+6000;
  netSend({t:'pg',i:t0%1000000000});
  setTimeout(()=>{
    if(NET.ws!==w||(NET.lastMsg||0)>=t0)return; /* answered (or already replaced): fine */
    try{w.close()}catch(e){}
    setTimeout(()=>{if(NET.ws===w&&w.onclose)w.onclose()},1000); /* a dead socket never fires onclose by itself */
  },4000);
}
function keepAliveStart(){
  if(!KA.on||KA.aud)return;
  try{
    const a=new Audio(kaWavUrl());a.loop=true;a.setAttribute('playsinline','');KA.aud=a;
    a.addEventListener('pause',()=>{setTimeout(kaPlay,300)}); /* an OS interruption (call, other app) must not end it for good */
    kaPlay();
    const ms=navigator.mediaSession;
    if(ms){
      try{ms.metadata=new MediaMetadata({title:'World of Ascension',artist:'Staying connected'})}catch(e){}
      try{ms.setActionHandler('pause',()=>{kaPlay()})}catch(e){}
      try{ms.setActionHandler('play',()=>{kaPlay()})}catch(e){}
    }
  }catch(e){KA.aud=null}
  try{if(navigator.locks&&!KA.lock){KA.lock=true;navigator.locks.request('woa-alive',()=>new Promise(()=>{})).catch(()=>{KA.lock=false})}}catch(e){KA.lock=false}
}
window.addEventListener('pointerdown',kaPlay,{passive:true}); /* if the browser refused to start the audio before a touch, the next touch starts it */
document.addEventListener('visibilitychange',()=>{if(!document.hidden){kaPlay();netProbe()}else if(KA.on)kaPlay()});
window.addEventListener('pageshow',()=>{kaPlay();netProbe()});
window.addEventListener('focus',netProbe);
window.addEventListener('online',netProbe);
document.addEventListener('resume',()=>{kaPlay();netProbe()}); /* Page Lifecycle: the page was frozen and is running again */
(function(){ /* heartbeat while the page is hidden */
  let w=null;
  try{w=new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},1000)'],{type:'text/javascript'})))}catch(e){return}
  w.onmessage=()=>{
    if(!document.hidden||!started||!AUTH.ok||NET.giveUp)return;
    const now=Date.now(),s=NET.ws;
    if(!NET.on&&!(s&&s.readyState<=1)){ /* no socket: reconnect from here, the main-thread retry timer may be a minute late */
      if(now-KA.tryAt>2500){KA.tryAt=now;NET.fails=0;try{netConnect()}catch(e){}}
      return;
    }
    if(!NET.joined)return;
    if(!(++KA.seq&1))netSend({t:'pg',i:now%1000000000}); /* every 2 s, like the visible tab */
    if(s&&now>=(NET.grace||0)&&now-(NET.lastMsg||0)>=20000){ /* the visible-tab watchdog, but not throttled */
      try{s.close()}catch(e){}
      setTimeout(()=>{if(NET.ws===s&&s.onclose)s.onclose()},3000);
    }
  };
})();
