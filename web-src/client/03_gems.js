/* v5_710 GEMS: bag items with a rarity. A code is kind + rarity (0 Common .. 3 Legendary), P.gems = {code: count}. v5_711: every gem has its own rolled stat %, P.gems = {code: [roll,...] high to low}; any 4 of one rarity combine into the next (result type is picked from the 4 used). Sockets are below. */
const GEMS={atk:'Attack',def:'Defense',acc:'Accuracy',eva:'Evasion',cdb:'Crit Damage'};
const GEM_ODDS_BOX=[.15,.06,.025,.01]; /* World Boss chest: Common, Rare, Epic, Legendary */
const gemOk=c=>/^(atk|def|acc|eva|cdb)[0-3]$/.test(c);
const gemName=c=>RAR[+c.slice(-1)].n+' '+GEMS[c.slice(0,-1)]+' Gem';
const GEM_MAX=999,GEM_NEED=4;
const GEM_UP=[20,16,12]; /* % success Common>Rare, Rare>Epic, Epic>Legendary (same as pet F>E, E>D, D>C) */
const gemRange=r=>[[.5,1],[1.1,2],[2.1,3],[3.1,5]][r];
const gem1=v=>Math.round(v*10)/10;
function gemRoll(r){const g=gemRange(r);return gem1(g[0]+Math.floor(rnd()*(Math.round((g[1]-g[0])*10)+1))/10)}
const gemList=c=>(P.gems&&P.gems[c])||[];
const gemCanCombine=c=>+c.slice(-1)<3;
/* a value saved on the v5_714 ranges keeps its place inside the new range */
function gemFix(r,v,old){
  const g=gemRange(r);v=+v||0;
  if(old){const o=[[1,3],[4,6],[7,10],[11,15]][r];v=g[0]+(v-o[0])/(o[1]-o[0])*(g[1]-g[0])}
  return gem1(Math.max(g[0],Math.min(g[1],v)));
}
function gemLoad(o,s,ver){
  P.gems={};P.gemS={};const old=ver!==2;
  for(const c in o||{}){
    if(!gemOk(c))continue;
    const r=+c.slice(-1);
    const a=Array.isArray(o[c])?o[c].slice(0,GEM_MAX).map(v=>gemFix(r,v,old)):Array.from({length:Math.max(0,Math.min(GEM_MAX,o[c]|0))},()=>gemRoll(r));
    if(a.length)P.gems[c]=a.sort((x,y)=>y-x);
  }
  for(const q of GEAR)for(const k of gemKeysOf(q.k)){const e=s&&s[k];if(e&&gemOk(e[0])&&gemFits(k,e[0]))P.gemS[k]=[e[0],gemFix(+e[0].slice(-1),e[1],false)]}
}
/* v5_754 gems kept in the Warehouse: P.gemW has the same shape as P.gems. One slot = one stack of identical gems (kind, rarity, roll). */
const GEM_WH_CAP=200;
function gemWhLoad(o){
  P.gemW={};
  for(const c in o||{})if(gemOk(c)&&Array.isArray(o[c])){const a=o[c].slice(0,GEM_MAX).map(v=>gemFix(+c.slice(-1),v,false));if(a.length)P.gemW[c]=a.sort((x,y)=>y-x)}
}
const gemStacks=m=>{const out=[];for(const c in m||{}){const n={};for(const v of m[c])n[v]=(n[v]||0)+1;for(const v in n)out.push({c,v:+v,n:n[v]})}return out.sort((a,b)=>b.c.slice(-1)-a.c.slice(-1)||a.c.localeCompare(b.c)||b.v-a.v)};
/* move up to max gems of one stack; returns how many moved */
function gemWhShift(c,v,toWh,max){
  const src=(toWh?P.gems:P.gemW)||{},dst=toWh?(P.gemW||(P.gemW={})):(P.gems||(P.gems={})),a=src[c];if(!a||!a.includes(v))return 0;
  if(toWh&&!(dst[c]||[]).includes(v)&&gemStacks(dst).length>=GEM_WH_CAP)return 0;
  const d=dst[c]||(dst[c]=[]);let n=0;
  while(n<max&&d.length<GEM_MAX){const i=a.indexOf(v);if(i<0)break;a.splice(i,1);d.push(v);n++}
  d.sort((x,y)=>y-x);if(!a.length)delete src[c];return n;
}
/* ---- v5_715 SOCKETS: one per gear SLOT (stays when you swap gear), open at forge +10. P.gemS = {slot: [code, roll]} ---- */
const gemBase=k=>k.split('_')[0]; /* sockets of a gear slot: slot, slot+'_2', slot+'_3' */
const gemKeysOf=k=>[k,k+'_2',k+'_3'];
function gemFits(k,c){return (['wpn','wpn2','ear','neck','ring'].includes(gemBase(k))?['atk','cdb','acc']:['def','eva']).includes(c.slice(0,-1))}
const gemNo=k=>+k.split('_')[1]||1;
const GEM_REQ=()=>[[10,0],[50,300],[90,900]]; /* [forge level, player level] for socket 1, 2, 3 */
const gemOpen=k=>{const q=GEM_REQ()[gemNo(k)-1];return (P.gear[gemBase(k)].lv|0)>=q[0]&&P.lvl>=q[1]};
const gemNeed=k=>{const q=GEM_REQ()[gemNo(k)-1];return 'forge +'+q[0]+(q[1]?' and level '+q[1]:'')};
const gemFee=c=>[1000,5000,20000,80000][+c.slice(-1)];
function gemPct(t){
  if(!P.gemS)return 0;
  let n=0;for(const k in P.gemS){const e=P.gemS[k];if(e[0].slice(0,-1)===t&&gemOpen(k))n+=e[1]}
  return t==='eva'?Math.min(15,n):n;
}
const gemTotals=()=>Object.keys(GEMS).filter(t=>gemPct(t)).map(t=>GEMS[t]+' +'+gem1(gemPct(t))+'%').join(', ')||'none';
/* take the gem out of a slot; costs coins and returns it to the bag */
function gemUnsocket(k){
  const e=P.gemS&&P.gemS[k];if(!e)return true;
  const fee=gemFee(e[0]);
  if(P.coins<fee){say('Removing this gem costs '+fee.toLocaleString()+' coins.','#ff8a7a');return false}
  P.coins-=fee;const a=P.gems[e[0]]||(P.gems[e[0]]=[]);a.push(e[1]);a.sort((x,y)=>y-x);delete P.gemS[k];return true;
}
function gemSocket(k,c,v){
  const i=gemList(c).indexOf(v);
  if(i<0||!gemOpen(k)||!gemFits(k,c)||!gemUnsocket(k))return false;
  const a=P.gems[c];a.splice(a.indexOf(v),1);if(!a.length)delete P.gems[c];
  P.gemS[k]=[c,v];return true;
}
function gemDone(){P.hp=Math.min(P.hp,maxHp());save();if(!$('bag').hidden)renderBag()}
function gemSlotBtn(k){
  const b=document.createElement('button'),e=(P.gemS||{})[k],open=gemOpen(k);b.type='button';
  b.className='gslot'+(e?' full bslot '+gemCls(e[0]):open?'':' lock');
  if(e){b.innerHTML=gemIcon(e[0]);b.title=gemName(e[0])+' +'+e[1]+'%'+(open?'':' (inactive until '+gemNeed(k)+')')}
  else{b.textContent=open?'+':'\uD83D\uDD12';b.title=open?'Empty gem socket':'Gem socket opens at '+gemNeed(k)}
  b.addEventListener('click',ev=>{ev.stopPropagation();gemSockOpen(k)});return b;
}
function gemSockOpen(k){
  let m=$('gemSock');
  if(!m){m=document.createElement('div');m.id='gemSock';m.className='modal';$('nest').parentNode.appendChild(m);m.addEventListener('click',e=>{if(e.target===m)m.hidden=true})}
  m.hidden=false;m.textContent='';
  const el=(t,cl,x)=>{const e=document.createElement(t);if(cl)e.className=cl;if(x)e.textContent=x;return e};
  const btn=(x,f,dis)=>{const b=el('button','btn',x);b.type='button';b.disabled=!!dis;b.addEventListener('click',f);return b};
  const w=el('div','card panel gswin'),e=(P.gemS||{})[k],q=GEAR.find(x=>x.k===gemBase(k));
  w.appendChild(el('h2','',gearName(q,P.gear[gemBase(k)])+' socket '+gemNo(k)));
  if(e){
    w.appendChild(el('div','','In socket: '+gemName(e[0])+' +'+e[1]+'%'));
    w.appendChild(btn('Remove ('+gemFee(e[0]).toLocaleString()+' coins)',()=>{if(gemUnsocket(k)){gemDone();gemSockOpen(k)}}));
  }else w.appendChild(el('div','',gemOpen(k)?'Empty socket.':'Locked. Needs '+gemNeed(k)+'.'));
  const L=el('div','gslist');
  if(gemOpen(k)){
    const all=[];
    for(const c in P.gems||{})if(gemFits(k,c))for(const v of new Set(P.gems[c]))all.push([c,v]);
    all.sort((a,b)=>b[1]-a[1]);
    if(!all.length)L.appendChild(el('div','','No gems that fit this slot.'));
    for(const [c,v] of all){const nb=btn(gemName(c)+' +'+v+'% \u00d7'+P.gems[c].filter(x=>x===v).length+(e?' (replace, '+gemFee(e[0]).toLocaleString()+' coins)':''),()=>{if(gemSocket(k,c,v)){gemDone();m.hidden=true}});
      const ic=el('span','bslot gsic '+gemCls(c));ic.innerHTML=gemIcon(c);nb.prepend(ic);L.appendChild(nb)}
  }
  w.appendChild(L);w.appendChild(el('div','','Gem totals: '+gemTotals()));
  w.appendChild(btn('Close',()=>{m.hidden=true}));m.appendChild(w);
}
function gemAdd(c){
  if(!P.gems)P.gems={};
  const a=P.gems[c]||(P.gems[c]=[]),v=gemRoll(+c.slice(-1));
  if(a.length<GEM_MAX){a.push(v);a.sort((x,y)=>y-x)}
  return v;
}
function gemTake(c){if(!gemOk(c))return '';const v=gemAdd(c);return gemName(c)+' (+'+v+'%)'}
function gemBoxRoll(){
  let x=rnd();
  for(let r=0;r<GEM_ODDS_BOX.length;r++){if(x<GEM_ODDS_BOX[r])return gemTake(Object.keys(GEMS)[Math.floor(rnd()*5)]+r);x-=GEM_ODDS_BOX[r]}
  return '';
}
/* v5_720 gem colour = stat, background = rarity. White rim + dark edge keep it clear on every background. */
const gemCol=c=>({atk:'#ff3b3b',def:'#2f6bff',acc:'#2fd35a',eva:'#ff8c1a',cdb:'#ff4fd0'})[c.slice(0,-1)];
const gemIcon=c=>'<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M9 5h14l6 8-13 15L3 13z" fill="none" stroke="#10161a" stroke-width="4" stroke-linejoin="round"/><path d="M9 5h14l6 8-13 15L3 13z" fill="'+gemCol(c)+'" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 13h26M9 5l7 23 7-23" fill="none" stroke="#fff" stroke-opacity=".45"/></svg>';
const gemCls=c=>RAR[+c.slice(-1)].cls||'rare';
function gemBagItems(a){ /* one stack per type + rarity + roll: only identical gems group */
  for(const c in P.gems||{}){
    const count={};for(const v of P.gems[c])count[v]=(count[v]||0)+1;
    for(const v of Object.keys(count).map(Number).sort((x,y)=>y-x)){
      const n=count[v];
      a.push({id:'gem_'+c+'_'+v,gem:c,n:gemName(c)+' +'+v+'%'+(n>1?' \u00d7 '+n:''),v:n,t:'+'+v+(n>1?' \u00d7'+fmtQ(n):''),r:gemCls(c),ic:gemIcon(c),
        d:GEMS[c.slice(0,-1)]+' +'+v+'%\n\nCombine any 4 gems of this rarity for a higher one\n(lowest rolls are used first)\n\nSocket it from an equipped gear piece'});
    }
  }
  return a;
}
/* ---- Gem Combine window (shares the Nest window frame, without the pet tabs), laid out like the pet combine tab ---- */
let gemRows=Array.from({length:10},()=>[]),gemOut=[],gemSnap=null;
const gemUsed=c=>gemRows.reduce((n,r)=>n+r.filter(x=>x===c).length,0);
const gemRar=c=>+c.slice(-1),gemShort=c=>({atk:'Atk',def:'Def',acc:'Acc',eva:'Eva',cdb:'Crit'})[c.slice(0,-1)];
const gemAvail=c=>gemList(c).length-gemUsed(c);
function gemReset(){gemRows.forEach(r=>r.length=0);gemOut=[];gemSnap=null}
function gemValidate(){
  for(let i=gemRows.length-1;i>=0;i--){const r=gemRows[i];for(let k=r.length-1;k>=0;k--)if(gemUsed(r[k])>gemList(r[k]).length)r.splice(k,1)}
}
function gemPick(c){
  if(nestBusy||!gemCanCombine(c)||gemAvail(c)<=0)return;
  gemOut=[];
  const r=gemRows.find(x=>x.length&&x.length<GEM_NEED&&gemRar(x[0])===gemRar(c))||gemRows.find(x=>!x.length);
  if(r)r.push(c);else say('All combine slots are full.','#8d9aa2',3000);
  nestRender();
}
const gemKeysSorted=()=>Object.keys(P.gems||{}).filter(c=>gemList(c).length&&gemCanCombine(c)).sort((x,y)=>x.slice(-1)-y.slice(-1)||x.localeCompare(y));
function gemAuto(){ /* finish started rows, then full sets of 4, lowest rarity first: single-type sets, then mixed from the leftovers */
  if(nestBusy)return;gemOut=[];
  const keys=gemKeysSorted(),free=()=>gemRows.find(x=>!x.length);
  for(const r of gemRows)if(r.length)for(const c of keys)while(r.length<GEM_NEED&&gemRar(c)===gemRar(r[0])&&gemAvail(c)>0)r.push(c);
  for(let t=0;t<3;t++){
    const K=keys.filter(c=>gemRar(c)===t);
    for(const c of K)while(gemAvail(c)>=GEM_NEED&&free())free().push(c,c,c,c);
    while(free()&&K.reduce((n,c)=>n+gemAvail(c),0)>=GEM_NEED){
      const r=free();for(const c of K)while(r.length<GEM_NEED&&gemAvail(c)>0)r.push(c);
    }
  }
  nestRender();
}
function gemCombineAll(){
  if(nestBusy)return;
  const rows=gemRows.map(r=>r.slice()),out=[];let ok=0,bad=0;
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(r.length!==GEM_NEED||!gemCanCombine(r[0])||r.some(c=>gemRar(c)!==gemRar(r[0])||gemList(c).length<r.filter(x=>x===c).length))continue;
    for(const c of r){P.gems[c].pop();if(!P.gems[c].length)delete P.gems[c]} /* the lowest rolls are used first */
    const c=r[Math.floor(rnd()*GEM_NEED)];
    const t=+c.slice(-1);
    if(rnd()*100<GEM_UP[t]){
      const nc=c.slice(0,-1)+(t+1),v=gemAdd(nc);ok++;out[i]={ok:1,c:nc,v};
      bagLog('Combined \u2192 '+gemName(nc)+' (+'+v+'%)',RAR[t+1].c);
    }else{bad++;out[i]={ok:0};bagLog('Gem combine failed: lost '+r.map(gemName).join(', '),'#ff8a7a')}
    gemRows[i].length=0;
  }
  if(!ok&&!bad)return;
  say('Gem combine: '+ok+' success'+(ok===1?'':'es')+', '+bad+' failed'+(bad?' ('+bad*GEM_NEED+' gems lost)':'')+'.',ok?'#ffe14a':'#ff8a7a',8000);
  gemSnap=rows;gemOut=out;save();if(!$('bag').hidden)renderBag();
  nestBusy=true;nestRender();
  clearTimeout(nestT);nestT=setTimeout(()=>{nestBusy=false;gemSnap=null;if(ok)SFX('levelup');nestRender()},1000);
}
function gemCombUi(b){
  const rows=nestBusy&&gemSnap?gemSnap:gemRows,ready=rows.filter(r=>r.length===GEM_NEED).length,keys=gemKeysSorted();
  const wrap=nestEl('div','ncomb'),L=nestEl('div','nleft'),R=nestEl('div','nright');
  L.appendChild(nestEl('div','nhd','Your gems'));
  if(!keys.length)L.appendChild(nestEl('div','nline','No gems to combine. Gems drop from raid bosses and World Boss chests.'));
  else{
    const g=nestEl('div','ngrid');
    for(const c of keys){
      const av=gemAvail(c),s=nestEl('button','bslot '+gemCls(c)+(av<=0?' dim':''));
      s.type='button';s.title=gemName(c)+' \u00d7'+av;s.innerHTML=gemIcon(c);
      s.appendChild(nestEl('span','q',gemShort(c)+' \u00d7'+av));
      s.addEventListener('click',()=>gemPick(c));g.appendChild(s);
    }
    L.appendChild(g);
  }
  R.appendChild(nestEl('div','nhd','Combine slots ('+ready+' ready)'));
  const list=nestEl('div','nrows gemrows'),next={};
  rows.forEach((r,i)=>{
    const res=!nestBusy?gemOut[i]:null,c=r[0],full=r.length===GEM_NEED;
    const d=nestEl('div','nrw'+(full?' rdy':'')+(nestBusy&&full?' merge':''));
    d.appendChild(nestEl('span','nno',String(i+1)));
    for(let k=0;k<GEM_NEED;k++){
      const e=nestEl('button','bslot nslot');e.type='button';
      const g=r[k];
      if(g){
        const l=gemList(g),at=l.length-1-(next[g]|0),v=nestBusy?0:l[at];next[g]=(next[g]|0)+1;
        e.className+=' '+gemCls(g);e.innerHTML=gemIcon(g);e.title=gemName(g)+(v?' +'+v+'%':'')+' (tap to remove)';
        e.appendChild(nestEl('span','q',gemShort(g)+(v?' '+v:'')));
        e.addEventListener('click',()=>{if(nestBusy)return;gemOut=[];gemRows[i].splice(k,1);nestRender()});
      }else{e.className+=' empty';e.disabled=true}
      d.appendChild(e);
    }
    d.appendChild(nestEl('span','nop','\u2192'));
    const o=nestEl('div','bslot nslot nout');
    if(res&&res.ok){o.className+=' '+gemCls(res.c)+' won';o.innerHTML=gemIcon(res.c);o.appendChild(nestEl('span','q',gemShort(res.c)+' '+res.v));o.title=gemName(res.c)+' +'+res.v+'%'}
    else if(res){o.className+=' lost';o.textContent='\u2717';o.title='Failed: 4 gems lost'}
    else if(c){const nc=c.slice(0,-1)+(+c.slice(-1)+1);o.className+=' '+gemCls(nc)+' ghost';o.innerHTML=gemIcon(nc);o.title=r.every(x=>x===c)?gemName(nc):'Type is picked from the 4 gems used'}
    else o.className+=' empty';
    d.appendChild(o);
    d.appendChild(nestEl('span','nch',res?(res.ok?'OK':'Lost'):(c?GEM_UP[+c.slice(-1)]+'%':'')));
    list.appendChild(d);
  });
  R.appendChild(list);wrap.appendChild(L);wrap.appendChild(R);b.appendChild(wrap);
  const bt=nestEl('div','nbtns');
  bt.appendChild(nestBtn('Combine all ('+ready+')','pri',gemCombineAll,!ready||nestBusy));
  bt.appendChild(nestBtn('Auto fill','',gemAuto,nestBusy||!keys.length));
  bt.appendChild(nestBtn('Clear all','',()=>{gemReset();nestRender()},nestBusy||(!gemRows.some(r=>r.length)&&!gemOut.length)));
  b.appendChild(bt);
}
/* v5_755 Gem Combine is its own window (opened from the Menu or a bag gem), not a Pet Nest tab */
$('mnGem').addEventListener('click',e=>{e.stopPropagation();if(!started)return;$('menu').hidden=true;nestOpen('gems')});
