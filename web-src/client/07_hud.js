/* ---------- HUD ---------- */
const el={hp:$('hp'),qi:$('qi'),xp:$('xp'),tg:$('tg'),tgHp:$('tgHp')};
/* v5_736 the HUD and stats window show psVal(), the same PS the change pop-up, inspect, raids and clans use */
/* v5_510 PS for the clan requirement = the HUD Power without the temporary ATK buff (the same number other players see when they inspect you). The server stores what the client reports, like max HP / DEF. */
/* v5_775 PS = damage x toughness, the way combat works (tested with tools/ps_sim.py): 1.5 x sqrt(DPS x effective HP) x a level factor.
   DPS = ATK x average crit x PvP damage bonus x attacks per second. Effective HP = max HP / share of a hit you really take (DEF, evasion, PvP reduction, crit EVA / crit reduction,
   against a standard attacker with 50% crit at 250%). Monster-only stats and temporary buffs are not counted. KEEP EQUAL TO riftGearlessPS in rift.go. */
const PS_K=1.5,PS_LV=.0018;
function psCalc(o){
  const dps=o.atk*(1+o.crit*(o.cm-1))*(1+o.pab/100)*(1+Math.min(60,o.aspd)/100)/.55;
  const rc=.5,rm=2.5,t=o.cev/100,hit=t*rm/CRIT_MUL+(1-t)*rm*(1-(1-1/CRIT_MUL)*o.cdr/100);
  const taken=(1-defRedAt(o.def,o.lv))*(1-o.eva/100)*(1-o.pdr/100)*(1-rc+rc*hit)/(1-rc+rc*rm);
  return Math.round(PS_K*Math.sqrt(dps*o.hp/taken)*Math.exp(PS_LV*(o.lv-1000)));
}
const psVal=()=>psCalc({lv:P.lvl,atk:atkVal()/(1+(P.bfT>0?P.bf:0)),crit:Math.min(.75,critChance()-(P.ceT>0?.25:0)),cm:critMul(),pab:pabVal(),aspd:gearStat('aspd'),
  def:defVal(),hp:maxHp(),eva:evaVal(),cev:cevVal(),cdr:cdrVal(),pdr:pdrVal()});
/* v5_716 PS change pop-up: looks at PS a few times a second, so every cause is caught (gear, gems, forge, pet, level ...) */
let psLast=null,psWait=0,psSum=0,psHide=0,psBuff=false;
setInterval(()=>{
  if(!started){psLast=null;return}
  const v=psVal(),buff=P.bfT>0,flip=buff!==psBuff;psBuff=buff;
  if(psLast===null){psLast=v;psWait=Date.now()+2000;return}
  const d=v-psLast;psLast=v;
  if(!d||Date.now()<psWait||(flip&&Math.abs(d)<=20))return; /* first seconds: still loading. A buff starting or ending only moves PS by rounding */
  let e=$('psPop');
  if(!e){e=document.createElement('div');e.id='psPop';e.hidden=true;document.body.appendChild(e)}
  psSum=e.hidden?d:psSum+d;clearTimeout(psHide);
  if(!psSum){e.hidden=true;return}
  e.hidden=true;void e.offsetWidth; /* restart the animation */
  e.className=psSum>0?'up':'down';
  e.textContent='PS '+(psSum>0?'\u25b2 +':'\u25bc \u2212')+Math.abs(psSum).toLocaleString();
  e.hidden=false;psHide=setTimeout(()=>{e.hidden=true},2200);
},300);
const kfmt=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e4?(n/1e3).toFixed(1)+'K':String(n);
const pad2=n=>(n<10?'0':'')+n;
/* v5_143 buff tooltip: hover (PC) or tap (phone) a buff icon to see its name, description and time left. The panel follows the live buff data, so the numbers
   keep counting down while you hold the mouse still. */
let bfTipName='',bfTipEl=null,bfTipHide=0;
function bfTipBox(){if(!bfTipEl){bfTipEl=document.createElement('div');bfTipEl.id='bftip';bfTipEl.hidden=true;($('hud')||document.body).appendChild(bfTipEl)}return bfTipEl}
function bfTipFill(b){const e=bfTipBox();e.innerHTML='';const n=document.createElement('b');n.textContent=b[3];if(b[6])n.style.color=SET_GOLD;e.appendChild(n);const d=document.createElement('small');d.textContent=b[4];e.appendChild(d);if(b[5]>0){const t=document.createElement('small');t.textContent=b[5]+' s left';e.appendChild(t)}}
function bfTipPlace(x,y){const e=bfTipBox(),w=e.offsetWidth,h=e.offsetHeight;e.style.left=Math.max(4,Math.min(innerWidth-w-4,x+14))+'px';e.style.top=Math.max(4,Math.min(innerHeight-h-4,y+18))+'px'}
function bfTipShow(name,x,y){bfTipName=name;const b=(window.BUFF_NOW||[]).find(z=>z[3]===name);if(!b)return bfTipOff();bfTipFill(b);bfTipBox().hidden=false;bfTipPlace(x,y)}
function bfTipOff(){bfTipName='';clearTimeout(bfTipHide);if(bfTipEl)bfTipEl.hidden=true}
function bfTipRefresh(bs){window.BUFF_NOW=bs;if(!bfTipName)return;const b=bs.find(z=>z[3]===bfTipName);if(!b)return bfTipOff();bfTipFill(b)}
(function(){const bx=$('buffs');if(!bx)return;
  /* v5_164 pointer events only: mouse = hover as before; touch / pen = tap a buff to open its tooltip, tap it again or anywhere else to close. (The old mouseover + click pair fired together on phones: the emulated mouseover opened the tip and the click closed it at once.) */
  const at=e=>{const t=e.target.closest&&e.target.closest('.bf');return t&&bx.contains(t)?t:null};
  const near=t=>{const r=t.getBoundingClientRect();bfTipBox().hidden=false;bfTipPlace(r.left,r.bottom)};
  bx.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const t=at(e);if(t)bfTipShow(t.dataset.n,e.clientX,e.clientY)});
  bx.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&bfTipName&&at(e))bfTipPlace(e.clientX,e.clientY)});
  bx.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse')return;const r=e.relatedTarget;if(!at(e)||!bx.contains(r)||!(r.closest&&r.closest('.bf')))bfTipOff()});
  bx.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')return;const t=at(e);if(!t)return;e.stopPropagation();
    if(bfTipName===t.dataset.n){bfTipOff();return}
    bfTipShow(t.dataset.n,0,0);if(bfTipName){near(t);clearTimeout(bfTipHide);bfTipHide=setTimeout(bfTipOff,4000)}});
  document.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&bfTipName&&!(e.target.closest&&e.target.closest('#buffs')))bfTipOff()},true);
})();
let buffKey='',zoneKey='',lastPing='';
const st=(e,t)=>{t=''+t;if(e.textContent!==t)e.textContent=t},sw=(e,v)=>{v=''+v;if(e.style.width!==v)e.style.width=v},sh=(e,v)=>{v=''+v;if(e.style.height!==v)e.style.height=v};
function hud(){
  const mh=maxHp(),mq=maxQi();
  sw(el.hp.firstElementChild,(P.hp/mh*100)+'%');st(el.hp.lastElementChild,Math.ceil(P.hp).toLocaleString()+' / '+mh.toLocaleString());
  sw(el.qi.firstElementChild,(P.qi/mq*100)+'%');st(el.qi.lastElementChild,Math.floor(P.qi).toLocaleString()+' / '+mq.toLocaleString());
  const xpp=P.lvl>=MAXLV?100:P.exp/expNext()*100;
  sw(el.xp.firstElementChild,xpp+'%');
  st($('xpt'),'EXP '+(P.lvl>=MAXLV?'MAX':xpp.toFixed(4)+'%'));
  st($('lv'),'Lv. '+P.lvl);st($('realm'),realmName(realmIdx()));st($('pw'),psVal().toLocaleString());
  st($('sAtk'),atkVal());st($('sDef'),defVal());st($('sCrit'),Math.round(critChance()*100)+'%');
  statsUpdate();
  st($('coins'),P.coins.toLocaleString());st($('gold'),P.gold.toLocaleString());st($('ore'),P.ore);st($('oreN'),P.ore);
  st($('partyN'),MP?NET.peers.size+1:1);
  const d=new Date();st($('clk'),pad2(d.getHours())+':'+pad2(d.getMinutes()));st($('ign'),AUTH.ign||'');
  /* connection / ping */
  let nt='offline',nc='net off';
  if(NET.joined){if(NET.ping===undefined){nt='online';nc='net'}else{nt=NET.ping+' ms';nc='net'+(NET.ping>250?' bad':NET.ping>100?' mid':'')}}
  if(nt!==lastPing){lastPing=nt;st($('ping'),nt);$('net').className=nc}
  /* target frame */
  const t=started?(P.target&&!P.target.dead?P.target:(P.sel&&!P.sel.dead?P.sel:null)):null;
  el.tg.hidden=!t;
  if(t){
    const tmx=t.isPl?t.mh:t.maxhp;
    st($('tgLv'),'Lv. '+t.lvl);st($('tgNm'),t.name);st($('tgDef'),t.isPl?'':'DEF '+effMonDef(t));
    st($('tgRank'),t.isPl?'Player':t.boss?'Boss':'Common');$('tgRank').className=t.isPl?'pvp':t.boss?'boss mon':'mon';$('tgRank').title=t.isPl?'Click to view '+t.name+'\u2019s equipment':'Click to view monster stats';
    sw(el.tgHp.firstElementChild,Math.max(0,t.hp/tmx*100)+'%');st(el.tgHp.lastElementChild,t.dummy&&!t.copy?'\u221e':Math.max(0,Math.ceil(t.hp)).toLocaleString()+' / '+tmx.toLocaleString());
  }
  tgActRender(t&&t.isPl&&NET.peers.has(t.id)?t:null);
  if(MG.m)mgRender();
  /* zone strip + banner */
  const full=zoneName(),base=full.split(' \u00b7 ')[0],safe=inTown();
  {const pv=!safe&&(PVPLVL>0||curWorld===ARENA);st($('znTag'),safe?'Safe':pv?'PvP \u00b7 '+PVP_NAMES[PVPLVL]:'Danger');$('znTag').className=safe?'safe':pv?'pvp':'';pvpUI()}
  st($('znTxt'),base);st($('znCh'),'World '+curWorld);$('znCh').title=W[curWorld].n;
  const zk=curWorld+':'+base;
  if(zk!==zoneKey){const first=!zoneKey;zoneKey=zk;if(started&&!first){const b=$('banner');b.innerHTML='';b.appendChild(document.createTextNode(base));const sm=document.createElement('small');sm.textContent=W[curWorld].n;b.appendChild(sm);b.style.animation='none';void b.offsetWidth;b.style.animation=''}}
  /* buffs */
  const bs=[];
  const sbR=SETBUF.rage&&SETBUF.rage.until>HBCLK&&P.bfT>0&&Math.abs(P.bf-SETBUF.rage.v)<1e-9; /* v5_488 the ATK boost is the set's Battle Fury */
  if(P.bfT>0){if(sbR)bs.push(['\u25b2',fmtT(P.bfT),SET_GOLD,'Battle Fury (Gear Set)','+'+Math.round(P.bf*100)+'% ATK from your gear set.',fmtT(P.bfT),1]);else bs.push(['\u25b2',fmtT(P.bfT),'#ffd36b','ATK Boost','+'+Math.round(P.bf*100)+'% ATK.',fmtT(P.bfT)])}
  if(P.vlT>0)bs.push(['\u2601',fmtT(P.vlT),'#b79cff','Haste','+35% move speed (Smoke Veil also adds an ATK boost).',fmtT(P.vlT)]);
  if(P.drT>0)bs.push(['\u26e8',fmtT(P.drT),'#ffb070','Damage Reduction','Takes '+Math.round(P.dr*100)+'% less damage from hits.',fmtT(P.drT)]);
  if(P.ceT>0)bs.push(['\u25ce',fmtT(P.ceT),'#ffe27a','Eagle Eye','+25% crit chance.',fmtT(P.ceT)]);
  if(P.lsT>0)bs.push(['\u2665',fmtT(P.lsT),'#ff7a9a','Lifesteal','Heals you for '+Math.round((P.ls||.1)*100)+'% of the damage you deal (max 5% HP per hit).',fmtT(P.lsT)]);
  if(P.rfT>0)bs.push(['\u21b6',fmtT(P.rfT),'#ffd27a','Reflect','Monsters that hit you take '+Math.round((P.rf||.5)*100)+'% of the damage back.',fmtT(P.rfT)]);
  if(P.absT>0)bs.push(['\u25ce',fmtT(P.absT),'#c8d4dc','Vessel','Absorbing damage ('+Math.round(P.abs||0).toLocaleString()+' stored); it is released as a shockwave.',fmtT(P.absT)]);
  if(P.markT>0)bs.push(['\u2620',fmtT(P.markT),'#ff5a7a','Death Mark','Your mark detonates when this ends.',fmtT(P.markT)]);
  if(P.linkT>0)bs.push(['\u26d3',fmtT(P.linkT),'#80e8ff','Soul Web','Damage to a linked monster is shared (40%) with the others.',fmtT(P.linkT)]);
  {const SPN={1:['\u2658','Spirit Wolves','Wolves that focus your target.'],2:['\u2656','Guardian Spirit','A guardian spirit that fights beside you.'],3:['\u2687','Dao Clone','A clone of yourself strikes your target.'],4:['\u265c','Stone Sentinels','Stone sentinels fight beside you.']}; /* v5_164 one icon per kind of summon */
   for(const kd of [1,2,3,4]){const L=P.spirits.filter(q=>q.k===kd);if(!L.length)continue;const n=SPN[kd],fz=kd===1&&L.some(q=>q.fz);bs.push([n[0],fmtT(Math.max(...L.map(q=>q.t))),L[0].col||'#9fe0ff',n[1],'x'+L.length+' active. '+n[2]+(fz?' Pack Frenzy: they strike twice as fast and 50% harder.':''),fmtT(Math.max(...L.map(q=>q.t)))])}}
  if(P.gsT>0)bs.push(['\u21e0',fmtT(P.gsT),'#9fe8c8','Gale Step','Your Piercing / Volley arrows hit harder (+40%).',fmtT(P.gsT)]);
  if(P.inv>.5)bs.push(['\u2727',fmtT(P.inv),'#ffffff','Untouchable','You cannot take damage.',fmtT(P.inv)]);
  for(const k in HB){const h=HB[k],l=h[4]-HBCLK;if(l<=0){delete HB[k];continue}bs.push([h[0],fmtT(l),h[1],h[2],h[3],fmtT(l)])}
  if(P.sh>0&&P.shT>0){const sbW=SETBUF.ward&&SETBUF.ward.until>HBCLK&&P.sh<=SETBUF.ward.v&&P.shT<=SETBUF.ward.until-HBCLK+.05; /* v5_488 the shield is the set's Barrier */
    if(sbW)bs.push(['\u25c8',fmtT(P.shT),SET_GOLD,'Barrier (Gear Set)','Absorbs '+Math.round(P.sh).toLocaleString()+' damage (gear set).',fmtT(P.shT),1]);
    else bs.push(['\u25c8',fmtT(P.shT),'#a9b8ff','Shield','Absorbs '+Math.round(P.sh).toLocaleString()+' damage.',fmtT(P.shT)])}
  xpbTick();if(P.xb)bs.unshift(['x'+P.xb.m,xpbTime(P.xb.t),XPB[P.xb.m].c,'EXP Boost x'+P.xb.m,'Monster EXP x'+P.xb.m+'. Time left: '+xpbTime(P.xb.t),0,0,1]); /* v5_781 */
  const bk=bs.map(x=>x[0]+x[3]).join('|'); /* v5_164 rebuilt only when the SET of buffs changes (a rebuild every second swallowed phone taps); the numbers update in place */
  if(bk===buffKey){const ch=$('buffs').children;for(let i=0;i<bs.length&&i<ch.length;i++){const em=ch[i].firstElementChild;if(em&&em.textContent!==String(bs[i][1]))em.textContent=bs[i][1]}}
  if(bk!==buffKey){buffKey=bk;const bx=$('buffs');bx.innerHTML='';for(const x of bs){const e=document.createElement('div');e.className=x[7]?'bf xpb':x[6]?'bf set':'bf';e.dataset.n=x[3];e.style.color=x[2];e.textContent=x[0];const em=document.createElement('em');em.textContent=x[1];e.appendChild(em);bx.appendChild(e)}}
  bfTipRefresh(bs);
  /* potions */
  st($('potN'),kfmt(P.pots.hp));st($('ckN'),kfmt(P.pots.ck));$('ckCd').hidden=pot.ck<=0;st($('ckCd'),fmtT(pot.ck)+'s');$('bCk').style.opacity=P.pots.ck>0?1:.5;st($('potQN'),kfmt(P.pots.qi));
  $('potCd').hidden=pot.hp<=0;st($('potCd'),fmtT(pot.hp)+'s');$('potQCd').hidden=pot.qi<=0;st($('potQCd'),fmtT(pot.qi)+'s');
  {const tb=$('tpBar');tb.hidden=!(P.tp>0);if(P.tp>0)sw($('tpFill'),Math.round((1-P.tp/TP_CHANNEL)*100)+'%')}
  st($('tpN'),kfmt(P.pots.tp));$('tpCd').hidden=!(pot.tp>0||P.tp>0);st($('tpCd'),P.tp>0?fmtT(P.tp)+'s':fmtT(pot.tp)+'s');$('bTp').style.opacity=P.pots.tp>0?1:.5;
  $('bPot').style.opacity=P.pots.hp>0?1:.5;$('bPotQ').style.opacity=P.pots.qi>0?1:.5;
  st($('viewLb'),MODE3D?'3D':'2D');
  renderOnline();
  if(rsvEl){const ri=P.rsv>=0?P.rsv:P.rsvA,rk=ri>=0?SKILLS[EQ[ri]]:null,key=rk?EQ[ri]+(P.rsv>=0?'m':'a'):'';
    if(key!==rsvKey){rsvKey=key;rsvEl.hidden=!rk;if(rk){rsvEl.style.borderColor=rk.col;rsvEl.classList.toggle('man',P.rsv>=0);rsvEl.innerHTML='<b style="color:'+rk.col+'">'+(skIco(rk.t)||GLYPH[rk.t]||'\u2726')+'</b><u>Reserved</u>'}}} /* v5_189 */
  if(sprEl){const vis=P.runT>=SPRINT_SHOW_T||P.sprT>0;if(vis!==sprEl._vis){sprEl._vis=vis;sprEl.style.display=vis?'':'none'}const on=P.sprT>0;if(on!==sprEl._on){sprEl._on=on;sprEl.classList.toggle('on',on)}const t=on?String(Math.ceil(P.sprT)):'';if(t!==sprEl._t){sprEl._t=t;sprEl.children[2].textContent=t}} /* v5_277 */
  skBtns.forEach((b,i)=>{const id=EQ[i],k=SKILLS[id],cd=k?Math.max(0,SCD[id]):0;
    sh(b.lastElementChild,k?(cd/k.cd*100)+'%':'0');
    st(b.children[2],cd>0?fmtT(cd):'');
    b.classList.toggle('nq',!k||!skCanPay(k));b.classList.toggle('auto',!!k&&i<AUTO_SLOTS&&AUTOSK[i]);
  });
  $('bForge').style.opacity=inTown()?1:.55;$('bWare').style.opacity=inTown()?1:.55;
  {const ha=$('hubArr'),show=started&&P.dead<=0&&!inTown();ha.hidden=!show;
   if(show){const dx0=C-P.x,dy0=C-P.y,d=Math.hypot(dx0,dy0),[dx,dy]=camUnrot(dx0,dy0),an=Math.atan2(dy,dx),hd=$('hud'),R=Math.max(70,Math.min(hd.clientWidth,hd.clientHeight)*.2);
     ha.firstElementChild.style.transform='rotate('+an+'rad) translateX('+R+'px)';
     const lb=ha.lastElementChild;lb.style.transform='translate('+(Math.cos(an)*(R+28))+'px,'+(Math.sin(an)*(R+28))+'px) translate(-50%,-50%)';
     lb.textContent='Hub '+(d>=1000?(d/1000).toFixed(1)+'k':Math.round(d))}}
  jumpEl.classList.toggle('cd',P.air?(P.jn|0)>=2:P.jcd>0); /* v5_528 dimmed while riding: jump is off */ /* v5_459 stays lit in the air while the second jump is still free */
  dodgeEl.classList.toggle('cd',P.dcd>0);{const t=P.dcd>0?P.dcd.toFixed(1)+'s':'DODGE';if(dodgeEl.lastElementChild.textContent!==t)dodgeEl.lastElementChild.textContent=t}
}
function toggleMap(){const w=$('mmw');w.classList.toggle('off');$('bMap').classList.toggle('on',!w.classList.contains('off'))}
$('bMap').classList.add('on');
/* ---------- v5_460 WORLD MAP: click the minimap -> a window with the whole map of this world: the realms (zones) as coloured rings with their boundaries, names and levels, the hub, the villages and you. No monsters.
   Click a spot on it: a small menu with Move (walk there, like a ground click). Esc, Close or a click outside closes it. ---------- */
const WM={tm:0,sel:null};
function wmGeom(){const cv=$('wmCv'),S=cv.width;return{cv,S,k:(S/2-6)/(RIM+40),c:S/2}}
function wmZoneAt(d){if(d<TOWN)return W[curWorld].hub+' \u00b7 safe';if(curWorld===ARENA)return 'Arena Grounds \u00b7 PvP';for(const z of ZONES)if(d<z.d)return z.n+' \u00b7 Lv '+z.lv+'+';return ZONES[ZONES.length-1].n}
function wmDraw(){
  const {cv,S,k,c}=wmGeom(),g=cv.getContext('2d'),arena=curWorld===ARENA,wx=x=>c+(x-C)*k,wy=y=>c+(y-C)*k;
  g.clearRect(0,0,S,S);g.fillStyle='#0d1115';g.fillRect(0,0,S,S);
  g.fillStyle='#1b1f26';g.beginPath();g.arc(c,c,(RIM+30)*k,0,6.2832);g.fill();
  ZONES.map(z=>[Math.min(RIM,z.d),z.fill]).reverse().forEach(([r,col])=>{g.fillStyle=col;g.beginPath();g.arc(c,c,r*k,0,6.2832);g.fill()});
  g.fillStyle='#6b6a58';g.beginPath();g.arc(c,c,TOWN*k,0,6.2832);g.fill();
  for(const b of bld){g.fillStyle='rgba(225,205,150,.7)';g.fillRect(wx(b.x)-1.5,wy(b.y)-1.5,3,3)}
  /* realm boundaries */
  if(!arena){g.strokeStyle='rgba(232,224,202,.5)';g.lineWidth=1.5;g.setLineDash([7,5]);
    for(const z of ZONES)if(z.d<RIM){g.beginPath();g.arc(c,c,z.d*k,0,6.2832);g.stroke()}
    g.setLineDash([]);g.strokeStyle='rgba(52,230,164,.8)';g.beginPath();g.arc(c,c,TOWN*k,0,6.2832);g.stroke()}
  g.strokeStyle='rgba(232,224,202,.9)';g.lineWidth=2.5;g.beginPath();g.arc(c,c,RIM*k,0,6.2832);g.stroke();
  /* realm names (on the vertical axis, in the middle of each ring band) */
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const label=(t,x,y,f,col)=>{g.font=f;g.lineWidth=3.5;g.strokeStyle='rgba(8,10,14,.85)';g.strokeText(t,x,y);g.fillStyle=col;g.fillText(t,x,y)};
  if(!arena)ZONES.forEach((z,i)=>{const r0=i?Math.min(RIM,ZONES[i-1].d):TOWN,r1=Math.min(RIM,z.d);if(r1-r0<=0)return;label(z.n,c,c-(r0+r1)/2*k,'600 13px sans-serif','#f1ead6')});
  label(W[curWorld].hub,c,c+TOWN*k+15,'700 12px sans-serif','#9bf2cf');
  if(arena)label('Arena Grounds',c,c-RIM*k*.55,'700 14px sans-serif','#f1ead6');
  /* v5_469 discovered waypoints: diamonds */
  for(const q of wpList()){const x=wx(q.x),y=wy(q.y);g.fillStyle=q.extra?WPX_COL:'#8ff0c4';g.strokeStyle='#0d1115';g.lineWidth=2;g.beginPath();g.moveTo(x,y-10);g.lineTo(x+7.5,y);g.lineTo(x,y+10);g.lineTo(x-7.5,y);g.closePath();g.stroke();g.fill()}
  /* the picked spot and you */
  if(WM.sel){const x=wx(WM.sel.x),y=wy(WM.sel.y);g.strokeStyle='#8ff0c4';g.lineWidth=2;g.beginPath();g.arc(x,y,9,0,6.2832);g.stroke();g.beginPath();g.moveTo(x-14,y);g.lineTo(x+14,y);g.moveTo(x,y-14);g.lineTo(x,y+14);g.stroke()}
  if(P.mv){const x=wx(P.mv.x),y=wy(P.mv.y);g.strokeStyle='rgba(232,224,202,.8)';g.lineWidth=1.5;g.setLineDash([4,4]);g.beginPath();g.moveTo(wx(P.x),wy(P.y));g.lineTo(x,y);g.stroke();g.setLineDash([]);g.beginPath();g.arc(x,y,5,0,6.2832);g.stroke()}
  g.save();g.translate(wx(P.x),wy(P.y));g.rotate(MODE3D&&window.THREE?Math.atan2(-Math.cos(camView.yaw),-Math.sin(camView.yaw)):P.face);
  g.beginPath();g.moveTo(13,0);g.lineTo(-8,-8);g.lineTo(-3,0);g.lineTo(-8,8);g.closePath();g.fillStyle='#ffe9a8';g.fill();g.lineWidth=2;g.strokeStyle='#1a1408';g.stroke();g.restore();
  label('You',wx(P.x),wy(P.y)-17,'700 12px sans-serif','#ffe9a8');
}
function wmMenuClose(){WM.sel=null;const m=$('wmMenu');m.style.display='none'}
function wmMove(x,y){
  if(P.dead>0){say('You cannot move while defeated.','#8d9aa2');return}
  {const fd=freeDest(x,y);x=fd.x;y=fd.y} /* v5_466 a spot inside a building: the nearest spot outside it */
  P.sel=null;P.target=null;P.task=null;stopMine('Auto-mine off.');P.mv={x,y};
  ring(x,y,46,'#8ff0c4');ring(x,y,26,'#ffffff');wmClose();
}
function wmOpen(){
  if(!started)return;
  $('wmTitle').textContent='World Map \u00b7 '+W[curWorld].n;
  const L=$('wmLeg');L.innerHTML='';
  const row=(col,t)=>{const s=document.createElement('span'),i=document.createElement('i');i.style.background=col;s.appendChild(i);s.appendChild(document.createTextNode(t));s.title=t;L.appendChild(s)};
  row('#6b6a58',W[curWorld].hub+' (safe)');
  if(curWorld!==ARENA)row('#8ff0c4','Waypoint (fast travel): '+(wpList().length?'click a diamond':'walk into a realm to find one'));
  if(curWorld!==ARENA){if(TRE.gen!==worldGen)treBuild();const tc=treCount();row('#ffd24a','Treasure caches opened: '+tc.f+'/'+tc.n+' (hidden on rooftops, type /treasure)')} /* v5_567 */
  if(curWorld!==ARENA)row(WPX_COL,'Bought waypoint ('+(WP.x[curWorld]||[]).length+'/'+WPX_MAX+')');
  if(curWorld!==ARENA)ZONES.forEach(z=>row(z.fill,z.n+' \u00b7 Lv '+z.lv+'+'));
  wmMenuClose();$('wmap').hidden=false;wmDraw();clearInterval(WM.tm);WM.tm=setInterval(wmDraw,250);
}
/* v5_470 'Add waypoint here' (buys a waypoint where you stand) */
function wmAddMenu(e){
  const m=$('wmMenu');m.innerHTML='';WM.sel=null;wmDraw();
  const hd=document.createElement('div');hd.className='pmh';hd.textContent='\u25C6 Add waypoint here';m.appendChild(hd);
  const why=wpxWhy();
  if(why){const t=document.createElement('div');t.style.cssText='font:500 12px var(--body);color:#ff9a7a;max-width:230px;white-space:normal;padding:2px 4px';t.textContent=why;m.appendChild(t)}
  else{const c=wpxCost(P.x,P.y),L=(WP.x[curWorld]||[]).length;
    const t=document.createElement('div');t.style.cssText='font:500 12px var(--body);color:var(--paper);padding:2px 4px';t.textContent='Cost: '+c.toLocaleString()+' coins \u00b7 slot '+(L+1)+' of '+WPX_MAX;m.appendChild(t);
    const b=document.createElement('button');b.type='button';b.textContent='\u{1FA99} Buy waypoint';b.disabled=P.coins<c;if(P.coins<c)b.title='Not enough coins';
    b.addEventListener('click',ev=>{ev.stopPropagation();if(wpxBuy()){wmMenuClose();wmOpen()}});m.appendChild(b)}
  m.style.display='flex';
  const wr=$('wmWrap').getBoundingClientRect(),w=m.offsetWidth,hh=m.offsetHeight;
  m.style.left=Math.max(0,Math.min(wr.width-w,e.clientX-wr.left+8))+'px';m.style.top=Math.max(0,Math.min(wr.height-hh,e.clientY-wr.top+8))+'px';
}
function wmClose(){$('wmap').hidden=true;clearInterval(WM.tm);wmMenuClose()}
$('mmw').addEventListener('click',e=>{e.stopPropagation();wmOpen()});
$('mmw').addEventListener('pointerdown',e=>e.stopPropagation());$('mmw').addEventListener('contextmenu',e=>e.preventDefault());
$('mmw').title='Click for the world map';
$('wmClose').addEventListener('click',wmClose);
{const ab=document.createElement('button');ab.type='button';ab.className='btn';ab.id='wmAdd';ab.textContent='\u25C6 Add waypoint here';ab.title='Buy a waypoint where you stand (price depends on the distance from the hub)';
  $('wmClose').parentNode.insertBefore(ab,$('wmClose'));ab.addEventListener('click',e=>{e.stopPropagation();wmAddMenu(e)})}
$('wmap').addEventListener('pointerdown',e=>{if(e.target===$('wmap'))wmClose()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('wmap').hidden)wmClose()});
$('wmCv').addEventListener('click',e=>{
  const {cv,S,k,c}=wmGeom(),r=cv.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*S,py=(e.clientY-r.top)/r.height*S;
  let x=C+(px-c)/k,y=C+(py-c)/k;const d=dist(x,y,C,C);
  if(d>RIM){wmMenuClose();wmDraw();return}
  if(d>RIM-60){x=C+(x-C)/d*(RIM-60);y=C+(y-C)/d*(RIM-60)}
  let wq=null;{let bd=18;for(const q of wpList()){const dd=Math.hypot(c+(q.x-C)*k-px,c+(q.y-C)*k-py);if(dd<bd){bd=dd;wq=q}}} /* v5_469 clicked a waypoint diamond */
  if(wq){x=wq.x;y=wq.y}
  WM.sel={x,y};wmDraw();
  const m=$('wmMenu');m.innerHTML='';
  const hd=document.createElement('div');hd.className='pmh';hd.textContent=wq?'\u25C6 '+(wq.extra?'':'Waypoint \u00b7 ')+wq.n:wmZoneAt(dist(x,y,C,C));m.appendChild(hd);
  const b=document.createElement('button');b.type='button';b.textContent='\u{1F3C3} Move';b.addEventListener('click',ev=>{ev.stopPropagation();wmMove(x,y)});m.appendChild(b);
  if(wq){const f=document.createElement('button');f.type='button';f.textContent=WP.cd>0?'\u2728 Fast travel ('+Math.ceil(WP.cd)+'s)':'\u2728 Fast travel';f.addEventListener('click',ev=>{ev.stopPropagation();wmClose();wpGo(wq.k)});m.appendChild(f)}
  if(wq&&wq.extra){const d=document.createElement('button');d.type='button';d.textContent='\u{1F5D1} Delete waypoint';d.addEventListener('click',ev=>{ev.stopPropagation();if(d.dataset.sure!=='1'){d.dataset.sure='1';d.textContent='Delete? Tap again (no refund)';return}wpxDel(+wq.k.slice(1));wmMenuClose();wmOpen()});m.appendChild(d)}
  m.style.display='flex';
  const wr=$('wmWrap').getBoundingClientRect(),w=m.offsetWidth,hh=m.offsetHeight;
  m.style.left=Math.max(0,Math.min(wr.width-w,e.clientX-wr.left+8))+'px';m.style.top=Math.max(0,Math.min(wr.height-hh,e.clientY-wr.top+8))+'px';
});
/* v5_59 Who's online: the button is the ONLY thing that shows / hides the list (moving, clicking the map or the joystick no longer closes it).
   The choice is remembered (al_online); the button lights up while the list is on. Default = shown. */
let ONL_OPEN=true;try{ONL_OPEN=localStorage.getItem('al_online')!=='0'}catch(e){}
function onlineApply(){$('online').classList.toggle('off',!ONL_OPEN);$('bParty').classList.toggle('on',ONL_OPEN)}
$('bParty').addEventListener('click',()=>{
  ONL_OPEN=!ONL_OPEN;try{localStorage.setItem('al_online',ONL_OPEN?'1':'0')}catch(e){}
  onlineApply();NET.olKey='';renderOnline();
  if(ONL_OPEN&&!MP)say('The Online list needs the multiplayer server (you are offline).','#8d9aa2');
});
onlineApply();
$('bMap').addEventListener('click',toggleMap);
$('bBell').classList.add('on');
$('bBell').addEventListener('click',()=>{const l=$('log');l.hidden=!l.hidden;$('bBell').classList.toggle('on',!l.hidden)});
function syncMenuOpts(){$('autoPot').checked=!!P.autoPot;$('apHp').value=P.apHp||35;$('apHpV').textContent=(P.apHp||35)+'%';$('apQi').value=P.apQi||20;$('apQiV').textContent=(P.apQi||20)+'%';$('fightBack').checked=!!P.fightBack;$('tapMove').checked=P.tapMove!==false;$('joySmall').checked=!!P.joySmall;$('perfSel').value=PERF}
/* v5_419 the menu's collapsible sections (Hotkeys, Display, Sounds, Auto-use): closed at first, the open / closed state is remembered */
{let o={};try{o=JSON.parse(localStorage.getItem('woa_menu_open')||'{}')||{}}catch(e){}
  document.querySelectorAll('#sysWin details.msec').forEach(d=>{d.open=!!o[d.dataset.k];d.addEventListener('toggle',()=>{o[d.dataset.k]=d.open?1:0;try{localStorage.setItem('woa_menu_open',JSON.stringify(o))}catch(e){}})})}
/* v5_496 Menu = icon grid (every top-right / left-strip button again, they stay where they are); System opens the settings window (Hotkeys, Display, Sounds, Auto-use, How to play, Screen saver, View ...) */
function menuBadges(){for(const it of $('menu').querySelectorAll('.mn-it[data-b]')){const o=$(it.dataset.b),e=it.querySelector('.mn-bd');if(!o||!e)continue;const n=o.textContent.trim(),on=o.style.display!=='none'&&n&&n!=='0';e.hidden=!on;e.textContent=n}
  const cb=$('mnClB');if(cb){const k=typeof CL!=='undefined'?CL.inn.length:0;cb.hidden=!k;cb.textContent=String(k)}} /* v5_504 invites badge on Clan Info */
function menuShow(v){const m=$('menu');m.hidden=!v;clanSub(false);if(v){$('sysWin').hidden=true;menuBadges()}}
/* v5_504 the Clan icon in the Menu grid opens a pulldown with Clan Info (the clan info window) and Clan List (every clan on the server; v5_506) */
function clanSub(v){const sb=$('mnClSub'),it=$('mnCl');if(!sb||!it)return;sb.hidden=!v;it.classList.toggle('sel',!!v);it.setAttribute('aria-expanded',v?'true':'false');if(v)clanSubPlace();else{const g=$('menu').querySelector('.mn-grid');if(g)g.style.paddingBottom=''}} /* v5_512 the menu grows only while the Clan pulldown is open */
/* v5_505 the pulldown hangs right under the Clan icon (not at the bottom of the grid): top = bottom edge of the icon, centred on it and kept inside the Menu */
function clanSubPlace(){const sb=$('mnClSub'),it=$('mnCl'),m=$('menu');if(!sb||!it||!m||sb.hidden)return;const g=m.querySelector('.mn-grid');if(g)g.style.paddingBottom='';const cx=it.offsetLeft+it.offsetWidth/2,w=sb.offsetWidth,l=Math.max(6,Math.min(cx-w/2,m.clientWidth-w-6));sb.style.top=(it.offsetTop+it.offsetHeight)+'px';sb.style.left=l+'px';sb.style.setProperty('--cx',(cx-l)+'px');
  /* v5_512 make the Menu window itself taller so the Clan Info / Clan List buttons sit inside it instead of hanging over (and being cut off by) its bottom edge */
  if(g){const need=sb.offsetTop+sb.offsetHeight+10,have=g.offsetTop+g.offsetHeight;if(need>have)g.style.paddingBottom=(parseFloat(getComputedStyle(g).paddingBottom)+need-have)+'px'}}
window.addEventListener('resize',clanSubPlace);
function sysShow(v){const w=$('sysWin');w.hidden=!v;if(v){$('menu').hidden=true;syncMenuOpts()}}
$('bGear').addEventListener('click',()=>{if(!$('menu').hidden||!$('sysWin').hidden){$('menu').hidden=true;$('sysWin').hidden=true}else menuShow(true)});
for(const it of $('menu').querySelectorAll('.mn-it[data-p]'))it.addEventListener('click',e=>{e.stopPropagation();const o=$(it.dataset.p);if(!o)return;if(started)$('menu').hidden=true;o.click()});
$('mnCl').addEventListener('click',e=>{e.stopPropagation();clanSub($('mnClSub').hidden)});
$('mnClInfo').addEventListener('click',e=>{e.stopPropagation();if(started)$('menu').hidden=true;clanSub(false);if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}cuOpen(true)});
$('mnClList').addEventListener('click',e=>{e.stopPropagation();if(started)$('menu').hidden=true;clanSub(false);if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}lsOpen(true)}); /* v5_506 Clan List = the list of all clans */
$('mnSys').addEventListener('click',e=>{e.stopPropagation();sysShow(true)});
$('mnDaily').addEventListener('click',e=>{e.stopPropagation();dqOpen()}); /* v5_568 */
$('mnWB').addEventListener('click',e=>{e.stopPropagation();wbOpen()}); /* v5_571 */
$('mnRift').addEventListener('click',e=>{e.stopPropagation();rfOpen()}); /* v5_573 */
$('mnRanks').addEventListener('click',e=>{e.stopPropagation();lbOpen()}); /* v5_570 */
$('mnAch').addEventListener('click',e=>{e.stopPropagation();achOpen()}); /* v5_497 the Achievements icon in the Menu grid had no click handler */
$('sysBack').addEventListener('click',e=>{e.stopPropagation();menuShow(true)});
$('sysX').addEventListener('click',e=>{e.stopPropagation();$('sysWin').hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape'){$('sysWin').hidden=true}});
setInterval(()=>{if(!$('menu').hidden)menuBadges()},700);
$('bSaver').addEventListener('click',()=>{if(!started)return;$('menu').hidden=true;$('sysWin').hidden=true;saverOn(true)});
/* volume sliders (menu): music and sound effects are separate and remembered */
(function(){
  const mv=$('volMusic'),sv=$('volSfx');if(!mv||!sv||!window.SND)return;
  const show=()=>{$('volMusicV').textContent=Math.round(SND.music()*100)+'%';$('volSfxV').textContent=Math.round(SND.sfx()*100)+'%'};
  mv.value=Math.round(SND.music()*100);sv.value=Math.round(SND.sfx()*100);show();
  mv.addEventListener('input',()=>{SND.unlock();SND.music(mv.value/100);show()});
  sv.addEventListener('input',()=>{SND.unlock();SND.sfx(sv.value/100);show()});
  sv.addEventListener('change',()=>{SND.play('crit')}); /* let go of the slider = hear the new level */
  for(const el of [mv,sv])el.addEventListener('change',()=>el.blur()); /* give the keyboard back to the game */
})();
/* ---------- stats window + click-outside-to-close ---------- */
/* v5_488 stats window: two tabs, "Stats" and "Gear sets". Stats that a gear set raises are drawn in gold (tooltip says by how much). */
let swTab='stats',swSetsRef=null;
const SW_SETSTAT={swHp:['hp',1],swAtk:['atk',1],swDef:['def',1],swQrg:['qrg'],swCrit:['crit'],swCdb:['cdb'],swCev:['cev'],swCdr:['cdr'],swAs:['aspd'],swMs:['spd'],swAcc:['acc'],swEva:['eva'],swMab:['mab'],swMdr:['mdr'],swBsa:['bsa'],swBsd:['bsd']}; /* [stat key, 1 = a % multiplier] */
function swMarkSets(){
  const S=setNow();
  for(const id in SW_SETSTAT){
    const m=SW_SETSTAT[id],v=m[1]?(S.pct[m[0]]||0)*100:(S.st[m[0]]||0),e=$(id);if(!e)continue;
    const on=v>0.0001;e.classList.toggle('sgb',on);
    const t=on?'Gear sets: +'+setF1(v)+(m[1]||m[0]==='qrg'||/%/.test(STAT_LBL[m[0]]||'')?'%':'')+' (included)':'';
    if(e.title!==t)e.title=t}}
function swSetsRender(){
  const box=$('swSets'),S=setNow();
  const ids=Object.keys(S.sets).map(Number).sort((a,b)=>S.sets[b].n-S.sets[a].n||a-b);
  const nAct=ids.length;st($('swSetN'),nAct?'('+nAct+')':'');
  if(swTab!=='sets'||swSetsRef===S)return;
  swSetsRef=S;box.innerHTML='';
  const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
  if(!ids.length){box.appendChild(mk('div','sgNone','No gear set pieces worn. Set pieces drop from bosses (15% of gear drops, Epic or Legendary) and have a SET badge in your bag. Wear 2, 4, 6, 8 or all 11 pieces of one set to unlock its bonuses.'));return}
  for(const id of ids){
    const e=S.sets[id],D=SETS[id-1],pw=setPower(e.lv),c=mk('div','sgSet'),hd=mk('div','sgHead'),nm=mk('b','',D.n+' Set');nm.style.color=D.c;
    hd.appendChild(nm);hd.appendChild(mk('span','',e.n+' / '+SET_COUNTS[SET_COUNTS.length-1]+' worn'));c.appendChild(hd);
    c.appendChild(mk('div','sgSub','Set power '+Math.round(pw*100)+'% \u2014 lowest worn piece is forge tier '+setTierOf(e.lv)+' ('+setTierName(e.lv)+')'));
    c.appendChild(mk('div','sgSub','World '+id+' set, rank x'+(Math.round(SET_MUL(id)*100)/100).toFixed(2)));
    for(const L of setLines(id,pw)){const on=e.n>=L.n;c.appendChild(mk('div','sgL'+(on?' on':''),(on?'\u2714 ':'\u25CB ')+L.n+' pieces: '+L.t))}
    box.appendChild(c)}
  /* totals of everything the worn sets give you (after the caps) */
  box.appendChild(mk('h5','','Total from all sets (after caps)'));
  const row=(a,b)=>{const r=mk('div','sgTot');r.appendChild(mk('span','',a));r.appendChild(mk('b','',b));box.appendChild(r)};
  let any=false;
  for(const k of ['atk','hp','def']){const v=S.pct[k]*100;if(v>0){any=true;row(k.toUpperCase(),'+'+setF1(v)+'%'+(S.pct[k]>=SET_PCT_CAP*(S.capMul||1)-1e-9?' (cap)':''))}}
  for(const k in S.st){const v=S.st[k];if(v>0){any=true;row((STAT_LBL[k]||k).replace(/^[% ]+/,'').replace(/^./,x=>x.toUpperCase()),'+'+setF1(v)+(/^%/.test(STAT_LBL[k]||'')?'%':''))}}
  for(const k in S.fx){const v=S.fx[k];if(v>0){any=true;const t=SETFX_TXT[k](v);const i=t.indexOf(':');row(i>0?t.slice(0,i):k,i>0?t.slice(i+2):'');}}
  if(!any)box.appendChild(mk('div','sgNone','Wear 2 or more pieces of one set to unlock the first bonus.'))}
function swSetTab(t){
  swTab=t;swSetsRef=null;
  $('swMain').hidden=t!=='stats';$('swSets').hidden=t!=='sets';
  for(const [id,k] of [['swTabStats','stats'],['swTabSets','sets']]){const b=$(id);b.classList.toggle('on',t===k);b.setAttribute('aria-selected',String(t===k))}
  statsUpdate()}
$('swTabStats').addEventListener('click',()=>swSetTab('stats'));$('swTabSets').addEventListener('click',()=>swSetTab('sets'));
function statsUpdate(){
  const w=$('statsWin');if(w.hidden)return;
  swSetsRender();if(swTab==='sets')return;swMarkSets();
  st($('swCls'),CLASSES[P.cls].n);st($('swLv'),P.lvl);st($('swRealm'),realmName(realmIdx()));st($('swPw'),psVal().toLocaleString());
  st($('swHp'),maxHp().toLocaleString());st($('swQi'),maxQi().toLocaleString());st($('swQrg'),'+'+(Math.round(qrgVal()*100)/100)+'%/s');
  st($('swAtk'),atkVal().toLocaleString());st($('swDef'),defVal().toLocaleString());
  st($('swRed'),Math.round(defRedAt(defVal(),P.lvl)*100)+'%');
  {let x=$('swGem');if(!x){x=document.createElement('div');x.id='swGem';w.appendChild(x)}st(x,'Gems: '+gemTotals())}
  st($('swCrit'),Math.round(critChance()*100)+'%');st($('swCd'),Math.round(critMul()*100)+'%');st($('swCdb'),Math.round(cdbVal()*10)/10+'%');st($('swCev'),Math.round(cevVal()*10)/10+'%');st($('swCdr'),Math.round(cdrVal()*10)/10+'%');
  st($('swBab'),Math.round(babVal()*10)/10+'%');st($('swBdr'),Math.round(bdrVal()*10)/10+'%');st($('swPab'),Math.round(pabVal()*10)/10+'%');st($('swPdr'),Math.round(pdrVal()*10)/10+'%');
  st($('swMab'),Math.round(mabVal()*10)/10+'%');st($('swMdr'),Math.round(mdrVal()*10)/10+'%');st($('swBsa'),Math.round(bsaVal()*10)/10+'%');st($('swBsd'),Math.round(bsdVal()*10)/10+'%');
  st($('swAs'),(1/atkCd()).toFixed(2)+'/s');st($('swMs'),Math.round(moveSpd()));
  st($('swAcc'),Math.round(accVal()*10)/10);st($('swEva'),Math.round(evaVal()*10)/10+'%');
  st($('swWl'),P.wlv);st($('swAl'),P.alv);st($('swPk'),P.pvpKills||0);
}
function statsToggle(on){
  const w=$('statsWin');w.hidden=on===undefined?!w.hidden:!on;
  $('bStats').classList.toggle('on',!w.hidden);$('bStats').setAttribute('aria-expanded',String(!w.hidden));
  statsUpdate();
}
$('bStats').addEventListener('click',e=>{e.stopPropagation();statsToggle()});
/* Clicking anywhere outside the pop-up windows closes them. The chat window is left alone, and a click inside the chat never closes anything. */
document.addEventListener('pointerdown',e=>{
  if(!started)return;
  const t=e.target;if(!(t instanceof Element))return;
  if(t.closest('#cp'))return;
  const inside=(win,btn)=>t.closest(win)||(btn&&t.closest(btn));
  if(!$('statsWin').hidden&&!inside('#statsWin','#bStats'))statsToggle(false);
  if(!$('menu').hidden&&!inside('#menu','#bGear'))$('menu').hidden=true;
  if(!$('sysWin').hidden&&!inside('#sysWin','#bGear'))$('sysWin').hidden=true;
  /* full-screen pop-ups: the dimmed backdrop counts as outside */
  if(t.classList.contains('modal')&&t.id!=='title'&&!t.hidden){
    if(t.id==='bag')closeBag();else t.hidden=true;
  }
},true);
$('bLogoutGame').addEventListener('click',()=>{if(!confirm('Log out? Your progress is saved to your account.'))return;try{save()}catch(e){}logout()});
$('bOre').addEventListener('click',()=>{if(started)openForge()});
$('bPot').addEventListener('pointerdown',e=>{e.preventDefault();usePot('hp')});
$('bPotQ').addEventListener('pointerdown',e=>{e.preventDefault();usePot('qi')});
$('bCk').addEventListener('pointerdown',e=>{e.preventDefault();usePot('ck')});
$('bTp').addEventListener('pointerdown',e=>{e.preventDefault();useTp()});
/* the HUD is laid out on a 1000x534 canvas and scaled to fit the window */
function fitHud(){if(!$('hud'))return;$('hud').style.setProperty('--u',Math.max(.55,Math.min(innerWidth/1000,innerHeight/534,2.6))+'px')}
window.addEventListener('resize',fitHud);fitHud();


/* v5_240 CLOSE (X) BUTTONS: every pop-up window gets a round X at its top right. Windows (modals) click their own Close / Cancel button, so the same cleanup runs. */
(function(){
  const MAP={forge:'forgeClose',worlds:'worldClose',wardrobe:'wdClose',book:'bookClose',bag:'bagClose',wh:'whClose',nest:'nestClose',trade:'trClose',mkt:'mkClose',shop:'shopClose',buyDlg:'buyCancel',xcDlg:'xcCancel'};
  for(const id in MAP){
    const m=$(id),c=m&&m.querySelector('.card');if(!c)continue;
    const x=document.createElement('button');x.type='button';x.className='wx';x.textContent='\u2715';x.title='Close';x.setAttribute('aria-label','Close');
    x.addEventListener('click',e=>{e.stopPropagation();const b=$(MAP[id]);if(b)b.click();else m.hidden=true});
    c.insertBefore(x,c.firstChild);
  }
  const sx=$('swX');if(sx)sx.addEventListener('click',e=>{e.stopPropagation();statsToggle(false)});
  const mx=$('menuX');if(mx)mx.addEventListener('click',e=>{e.stopPropagation();$('menu').hidden=true;$('sysWin').hidden=true});
})();

/* v5_245 top-right buttons collapse: the arrow hides every icon except Menu (remembered) */
(function(){
  const tr=$('tr'),t=$('bTrT');if(!tr||!t)return;
  const ap=c=>{tr.classList.toggle('col',c);t.firstChild.textContent=c?'\u2039':'\u203a';t.setAttribute('aria-expanded',c?'false':'true')};
  let c=false;try{c=localStorage.getItem('al_trcol3')==='1'}catch(e){}
  ap(c);
  t.addEventListener('click',()=>{c=!c;try{localStorage.setItem('al_trcol3',c?'1':'0')}catch(e){}ap(c)});
})();

/* v5_421 bottom row (phone landscape): the thin arrow between the social buttons and the potions hides / shows Friends, Chat, Quest, Online, Party, Peace (remembered).
   A red dot on the arrow tells about unread chat / friend / party badges while the group is hidden. */
(function(){
  const bar=$('bbar'),t=$('bbT'),ls=$('ls');if(!bar||!t)return;
  const ap=c=>{bar.classList.toggle('col',c);t.firstChild.textContent=c?'\u2039':'\u203a';t.setAttribute('aria-expanded',c?'false':'true')};
  let c=false;try{c=localStorage.getItem('al_bbcol2')==='1'}catch(e){}
  ap(c);
  t.addEventListener('click',()=>{c=!c;try{localStorage.setItem('al_bbcol2',c?'1':'0')}catch(e){}ap(c)});
  if(ls&&window.MutationObserver){
    const dot=()=>{let on=false;ls.querySelectorAll('.bd').forEach(b=>{if(b.id!=='partyN'&&b.style.display!=='none'&&b.textContent.trim()!=='0'&&b.textContent.trim()!=='')on=true});t.classList.toggle('dot',on)};
    new MutationObserver(dot).observe(ls,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style']});
    dot();
  }
})();
