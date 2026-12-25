/* ---------- v5_570 WEEKLY LEADERBOARDS ----------
   Window: Menu > Ranks (or chat /top, /ranks, /leaderboard). Three boards that reset every Monday 00:00 UTC (the server keeps them, see leaderboard.go):
     Level   levels gained this week     Boss damage   damage dealt to bosses this week     Arena wins   PvP kills in the Arena this week
   Shows the top 20 of each board, your own rank (even outside the top 20) and last week's top 3. Needs the multiplayer server. Tune the board size in lbTop (leaderboard.go). */
const LBD={lv:[],bd:[],aw:[],tl:[],tlSel:0,me:{},pv:null,end:0,off:0,got:false};
let LB_UI=null,lbTab=0,lbAsk=0;
const LB_TABS=[{k:'lv',t:'Level',h:'Levels gained this week',u:'levels'},{k:'bd',t:'Boss damage',h:'Damage dealt to bosses this week',u:'damage'},{k:'aw',t:'Arena wins',h:'PvP kills in the Arena this week',u:'wins'},
  {k:'tw',t:'Tower',h:'Best Endless Tower floor this week',u:'floors'}]; /* v5_649 one tab, a level picker; the levels come from the server (towerLevels in tower.go) */
function lbNet(m){
  LBD.lv=(m.lv||[]).map(e=>({n:String(e[0]),s:+e[1]||0,l:e[2]|0}));
  LBD.bd=(m.bd||[]).map(e=>({n:String(e[0]),s:+e[1]||0}));
  LBD.aw=(m.aw||[]).map(e=>({n:String(e[0]),s:+e[1]||0}));
  LBD.tl=(m.tl||[]).map(Number);for(const k of LBD.tl.map(l=>'t'+l))LBD[k]=(m[k]||[]).map(e=>({n:String(e[0]),s:+e[1]||0}));
  LBD.me=m.me||{};LBD.pv=m.pv||null;LBD.end=+m.end||0;LBD.off=(+m.now||Date.now()/1000)-Date.now()/1000;LBD.got=true;
  lbRender();
}
function lbFmt(n){n=Math.round(n);if(n>=1e12)return (n/1e12).toFixed(2)+'T';if(n>=1e9)return (n/1e9).toFixed(2)+'B';if(n>=1e6)return (n/1e6).toFixed(2)+'M';return n.toLocaleString()}
function lbUi(){
  if(LB_UI)return LB_UI;
  const st=document.createElement('style');
  st.textContent='#lb .lbcard{width:min(520px,96vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:hidden}'
   +'#lbTabs{display:flex;flex-wrap:wrap;gap:6px}#lbTabs button{flex:1 1 28%;font:600 12px var(--body);min-height:0;padding:5px 8px;border-radius:6px}#lbTabs button.on{outline:2px solid #8ff0c4}'
   +'#lbHead{font:500 12px var(--body);color:var(--paper);display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}#lbHead b{color:#8ff0c4}'
   +'#lbBody{overflow:auto;display:flex;flex-direction:column;gap:4px;min-height:0;-webkit-overflow-scrolling:touch}'
   +'.lbr{display:grid;grid-template-columns:34px 1fr auto;gap:8px;align-items:center;padding:5px 9px;border-radius:8px;border:1px solid rgba(232,224,202,.16);background:rgba(16,22,28,.7);font:500 13px var(--body);color:var(--paper)}'
   +'.lbr .rk{font-weight:700;color:#9aa7ae;text-align:center}.lbr .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lbr .sc{font-weight:700;color:#ffc43d}.lbr small{color:#9aa7ae;font-weight:500;margin-left:6px}'
   +'.lbr.r1{border-color:#ffd24a}.lbr.r1 .rk{color:#ffd24a}.lbr.r2{border-color:#cfd6dc}.lbr.r2 .rk{color:#cfd6dc}.lbr.r3{border-color:#d08a4e}.lbr.r3 .rk{color:#d08a4e}.lbr.me{background:rgba(60,140,110,.35);border-color:#8ff0c4}'
   +'.lbn{font:500 11px var(--body);color:#9aa7ae;padding:4px 2px}';
  document.head.appendChild(st);
  const el=document.createElement('div');el.className='modal';el.id='lb';el.hidden=true;
  el.innerHTML='<div class="card panel lbcard"><div class="bagtop"><h2>Leaderboards</h2><span id="lbSum" style="font:500 11px var(--body);color:var(--mist,#9aa7ae)"></span></div><div id="lbTabs"></div><div id="lbHead"></div><div id="lbBody"></div><div class="bagbtns" style="display:flex;justify-content:space-between"><button class="btn" id="lbR" type="button" style="min-height:0;padding:3px 12px;font-size:12px">Refresh</button><button class="btn" id="lbX" type="button" style="min-height:0;padding:3px 12px;font-size:12px">Close</button></div></div>';
  ($('wmap')?$('wmap').parentNode:document.body).appendChild(el);
  const tb=el.querySelector('#lbTabs');
  LB_TABS.forEach((t,i)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=t.t;b.addEventListener('click',()=>{lbTab=i;lbRender()});tb.appendChild(b)});
  el.addEventListener('pointerdown',e=>{if(e.target===el)lbClose()});
  $('lbX').addEventListener('click',lbClose);$('lbR').addEventListener('click',()=>lbRequest(true));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden)lbClose()});
  LB_UI=el;return el;
}
function lbRequest(force){if(!(NET.on&&NET.joined))return;const n=Date.now();if(!force&&n-lbAsk<2500)return;lbAsk=n;netSend({t:'lb'})}
function lbOpen(tab){
  if(!started)return;
  if(!(NET.on&&NET.joined)){say('Leaderboards need the multiplayer server.','#8d9aa2');return}
  const el=lbUi();if(tab!==undefined)lbTab=tab;LBD.tlSel=0; /* open on your highest tower */$('menu').hidden=true;el.hidden=false;lbRender();lbRequest(true);
}
function lbClose(){if(LB_UI)LB_UI.hidden=true}
function lbRender(){
  if(!LB_UI||LB_UI.hidden)return;
  const T=LB_TABS[lbTab],body=$('lbBody'),head=$('lbHead');
  LB_UI.querySelectorAll('#lbTabs button').forEach((b,i)=>b.classList.toggle('on',i===lbTab));
  body.innerHTML='';
  const left=LBD.end?Math.max(0,LBD.end-(Date.now()/1000+LBD.off)):0,h=Math.floor(left/3600),d=Math.floor(h/24);
  $('lbSum').textContent=LBD.got&&LBD.end?'Resets in '+(d?d+'d '+(h%24)+'h':h+'h '+Math.floor(left%3600/60)+'m'):'';
  head.innerHTML='<span><b>'+T.h+'</b> \u00b7 resets every Monday 00:00 UTC</span>';
  if(!LBD.got){const e=document.createElement('div');e.className='lbn';e.textContent='Loading\u2026';body.appendChild(e);return}
  let k=T.k;
  if(k==='tw'){
    if(!LBD.tl.includes(LBD.tlSel))LBD.tlSel=[...LBD.tl].reverse().find(l=>(LBD.me['t'+l]||[0])[0])||LBD.tl[0];
    k='t'+LBD.tlSel;
    const sel=document.createElement('select');sel.id='lbTower';sel.style.cssText='font:600 12px var(--body);padding:3px 6px;border-radius:6px;background:#10161c;color:var(--paper);border:1px solid #8ff0c4';
    for(const l of LBD.tl){const o=document.createElement('option');o.value=l;o.textContent='Tower Lv '+l;o.selected=l===LBD.tlSel;sel.appendChild(o)}
    sel.addEventListener('change',()=>{LBD.tlSel=+sel.value;lbRender()});head.appendChild(sel);
  }
  const L=LBD[k]||[],me=LBD.me[k]||[0,0];
  if(!L.length){const e=document.createElement('div');e.className='lbn';e.textContent='Nobody has scored this week yet. Be the first!';body.appendChild(e)}
  L.forEach((r,i)=>{
    const row=document.createElement('div'),isMe=me[0]===i+1;
    row.className='lbr'+(i<3?' r'+(i+1):'')+(isMe?' me':'');
    const a=document.createElement('span');a.className='rk';a.textContent=i<3?['\u{1F947}','\u{1F948}','\u{1F949}'][i]:(i+1);
    const n=document.createElement('span');n.className='nm';n.textContent=r.n;if(T.k==='lv'){const s=document.createElement('small');s.textContent='Lv '+r.l;n.appendChild(s)}
    const c=document.createElement('span');c.className='sc';c.textContent=(T.k==='lv'?'+':'')+lbFmt(r.s);
    row.appendChild(a);row.appendChild(n);row.appendChild(c);body.appendChild(row);
  });
  const note=document.createElement('div');note.className='lbn';
  if(me[0]>lbTopN())note.textContent='Your rank: #'+me[0]+' ('+(T.k==='lv'?'+':'')+lbFmt(me[1])+' '+T.u+')';
  else if(!me[0])note.textContent='You are not on this board yet.';
  if(note.textContent)body.appendChild(note);
  const pv=LBD.pv&&LBD.pv[k];
  if(pv&&pv.length){const p=document.createElement('div');p.className='lbn';p.textContent='Last week\u2019s top: '+pv.map((x,i)=>['\u{1F947}','\u{1F948}','\u{1F949}'][i]+' '+x).join('   ');body.appendChild(p)}
}
function lbTopN(){return 20}
/* chat: /top [level|boss|arena] */
function lbCmd(a){
  const s=String(a||'').toLowerCase();
  lbOpen(/^t/.test(s)?3:/^b/.test(s)?1:/^a|^p/.test(s)?2:/^l/.test(s)?0:undefined);
}
