/* ---------- v5_495 CLAN INFO window: Tabs (Clan Info / Clan Members / Clan Management), open, close, drag. v5_499-v5_501: the Clan Members, Clan Info and Clan Management tabs show the real clan (CL.f from the server); the other two tabs are still static placeholders. ---------- */
const CU={box:$('clanUI'),sort:'pos',q:'',timer:0};
function cuTab(name){
  for(const t of CU.box.querySelectorAll('.cu-tab')){const on=t.dataset.cu===name;t.classList.toggle('on',on);t.setAttribute('aria-selected',on?'true':'false')}
  for(const p of CU.box.querySelectorAll('.cu-pg'))p.classList.toggle('on',p.id==='cu'+name);
}
function cuOpen(v){
  const show=v===undefined?CU.box.hidden:!!v;
  CU.box.hidden=!show;
  if(CU.timer){clearInterval(CU.timer);CU.timer=0}
  if(show){cuTab('Info');CW.key='';if(NET.on&&NET.joined)clSend('wboard');if(NET.on&&NET.joined){clSend('list');CU.timer=setInterval(()=>{if(NET.joined&&!CU.box.hidden)clSend('list')},10000)}cuMembers()} /* v5_499 fresh member list while the window is open */
}
for(const t of CU.box.querySelectorAll('.cu-tab'))t.addEventListener('click',()=>cuTab(t.dataset.cu));
CU.box.querySelector('.cu-back').addEventListener('click',()=>cuOpen(false));
CU.box.querySelector('.cu-x').addEventListener('click',()=>cuOpen(false));
for(const i of CU.box.querySelectorAll('input,textarea')){i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')i.blur()});i.addEventListener('keyup',e=>e.stopPropagation())}
addEventListener('keydown',e=>{if(e.key==='Escape'&&!CU.box.hidden)cuOpen(false)});
makeDrag(CU.box,'.cu-head');

/* v5_499 CLAN MEMBERS tab = the real members. Data: CL.f from the server ({n name, on online, lv level, w world, k position}) + s (unix time they last left, saved by the server). */
function cuAgo(s){
  if(!s)return 'Unknown';
  const d=Math.max(0,Math.floor(Date.now()/1000-s));
  if(d<60)return 'Just now';
  if(d<3600){const m=Math.floor(d/60);return m+(m===1?' minute ago':' minutes ago')}
  if(d<86400){const h=Math.floor(d/3600);return h+(h===1?' hour ago':' hours ago')}
  const n=Math.floor(d/86400);if(n<30)return n+(n===1?' day ago':' days ago');
  const mo=Math.floor(n/30);if(mo<12)return mo+(mo===1?' month ago':' months ago');
  return Math.floor(n/365)+' y ago';
}
function cuMembers(){
  const list=$('cuList'),cnt=$('cuCnt');if(!list||!cnt)return;
  cuInfo();cuMgmt();cwRender(); /* v5_500 / v5_557 */
  const all=CL.f,on=all.filter(f=>f.on).length;
  cnt.innerHTML='';
  const b=document.createElement('b');b.textContent=String(all.length);cnt.appendChild(b);cnt.appendChild(document.createTextNode('/50 members'));
  if(all.length){cnt.appendChild(document.createTextNode(' \u00b7 '));const e=document.createElement('em');e.textContent=on+' online';cnt.appendChild(e)}
  const q=CU.q.trim().toLowerCase();
  let rows=all.filter(f=>!q||f.n.toLowerCase().includes(q));
  const byName=(a,c)=>a.n.toLowerCase()<c.n.toLowerCase()?-1:a.n.toLowerCase()>c.n.toLowerCase()?1:0;
  if(CU.sort==='lv')rows.sort((a,c)=>(c.lv-a.lv)||(c.k-a.k)||byName(a,c));
  else if(CU.sort==='seen')rows.sort((a,c)=>(c.on-a.on)||((c.s||0)-(a.s||0))||byName(a,c));
  else rows.sort((a,c)=>(c.k-a.k)||(c.on-a.on)||byName(a,c));
  list.innerHTML='';
  if(!rows.length){
    const e=document.createElement('div');e.className='cu-empty';
    e.textContent=!(NET.on&&NET.joined)?'Clans need the multiplayer server.':!CL.c?'You are not in a clan.':'No member matches that name.';
    list.appendChild(e);return;
  }
  const cls=['n','m','o','l'];
  for(const f of rows){
    const r=document.createElement('div');r.className='cu-row '+(f.on?'on':'off');
    const rk=document.createElement('span');rk.className='cu-rk '+cls[f.k];rk.textContent=CL_RK[f.k];
    const nm=document.createElement('span');nm.className='cu-nm';nm.appendChild(document.createElement('i'));nm.appendChild(document.createTextNode(f.n));nm.title=f.n+(f.on&&f.w!==curWorld&&W[f.w]?' \u00b7 World '+f.w:'');
    const lv=document.createElement('span');lv.className='cu-lv';lv.textContent=f.lv>0?String(f.lv):'\u2014';
    const ls=document.createElement('span');ls.className='cu-ls';ls.textContent=f.on?'Online':cuAgo(f.s);
    r.append(rk,nm,lv,ls);list.appendChild(r);
  }
}
for(const bt of $('cuSort').querySelectorAll('button'))bt.addEventListener('click',()=>{CU.sort=bt.dataset.s;for(const o of $('cuSort').querySelectorAll('button'))o.classList.toggle('on',o===bt);cuMembers()});
$('cuFind').addEventListener('input',e=>{CU.q=e.target.value;cuMembers()});
setInterval(()=>{if(!CU.box.hidden)cuMembers()},30000); /* keeps "5 minutes ago" fresh */

/* v5_500 CLAN INFO tab = real data from CL (the same list the Members tab uses). Only what the game really knows: name, your position, leader, member count, online, level average / top, invites sent, leaders + officers. There is no clan level, XP, power score or introduction in the game, so none is shown. */
function cuInfo(){
  if(!$('cuName'))return;
  const all=CL.f,inC=!!CL.c,T=(id,v)=>{$(id).textContent=v},D='\u2014';
  const on=all.filter(f=>f.on).length,lvs=all.map(f=>f.lv).filter(v=>v>0);
  const lead=all.find(f=>f.k===3);
  T('cuPos',inC?'\u2605 Your position: '+CL_RK[CL.r]:'');
  T('cuName',inC?CL.c:'No clan');
  T('cuFill',inC?all.length+'/50':D);
  $('cuBar').style.width=inC?Math.min(100,all.length*2)+'%':'0%';
  T('cuOnl',inC?on+' online':'');
  T('cuLead',inC&&lead?lead.n:D);
  T('cuMem',inC?all.length+'/50':D);
  T('cuAvg',lvs.length?String(Math.round(lvs.reduce((a,v)=>a+v,0)/lvs.length)):D);
  T('cuTop',lvs.length?String(Math.max(...lvs)):D);
  T('cuInv',inC?String(CL.out.length):D);
  const ld=$('cuLd');ld.innerHTML='';
  const staff=all.filter(f=>f.k>=2).sort((a,c)=>(c.k-a.k)||(a.n.toLowerCase()<c.n.toLowerCase()?-1:1));
  if(!staff.length){
    const e=document.createElement('div');e.className='cu-empty';
    e.textContent=!(NET.on&&NET.joined)?'Clans need the multiplayer server.':inC?'No leader or officer to show.':'You are not in a clan. Found one or accept an invite in the Clan window.';
    ld.appendChild(e);return;
  }
  const cls=['n','m','o','l'];
  for(const f of staff){
    const r=document.createElement('div');r.className='cu-row '+(f.on?'on':'off');
    const rk=document.createElement('span');rk.className='cu-rk '+cls[f.k];rk.textContent=CL_RK[f.k];
    const nm=document.createElement('span');nm.className='cu-nm';nm.appendChild(document.createElement('i'));nm.appendChild(document.createTextNode(f.n));
    const lv=document.createElement('span');lv.className='cu-lv';lv.textContent=f.lv>0?String(f.lv):'\u2014';
    r.append(rk,nm,lv);ld.appendChild(r);
  }
}

/* v5_501 CLAN MANAGEMENT tab = the real clan actions the server supports: found a clan, answer invites, invite a player, set positions (Leader only), take back sent invites, leave. It rebuilds only when the data it shows changes, so typing is never interrupted. No notice / emblem / recruiting / join requests / disband: the server has none of them. Badges (!) = invites waiting for you. */
const CUM={key:''};
function cuEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
function cuBtn(txt,cls,title,fn){const b=cuEl('button','cu-btn'+(cls?' '+cls:''),txt);b.type='button';if(title){b.title=title;b.setAttribute('aria-label',title)}b.addEventListener('click',fn);return b}
function cuBox(title){const b=cuEl('div','cu-bx');b.appendChild(cuEl('h4','',title));return b}
function cuAdd(box,ph,btn,title,fn){
  const row=cuEl('div','cu-add'),i=cuEl('input','cu-find');i.type='text';i.maxLength=16;i.placeholder=ph;i.setAttribute('aria-label',ph);
  const go=cuBtn(btn,'',title,()=>{const v=i.value.trim();if(v){fn(v);i.value=''}});
  i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')go.click();else if(e.key==='Escape')i.blur()});i.addEventListener('keyup',e=>e.stopPropagation());
  row.append(i,go);box.appendChild(row);return i;
}
function cuMgmt(){
  const mg=$('cuMg');if(!mg)return;
  const n=CL.inn.length+(CL.c&&CL.r>=2?CL.rq.length:0); /* v5_509 join requests waiting also light the badge for Leader / Officers */
  for(const id of ['cuBang1','cuBang2','cuBang3']){const b=$(id);if(b){b.hidden=!n;b.textContent=n?String(n):''}}
  const key=JSON.stringify([NET.on&&NET.joined,CL.c,CL.r,CL.f.map(f=>[f.n,f.k]),CL.inn,CL.out,CL.mj,CL.mp,CL.rq,CL.my]);
  if(key===CUM.key)return;
  let draft='',focus=false;const old=mg.querySelector('input');if(old){draft=old.value;focus=document.activeElement===old}
  CUM.key=key;mg.innerHTML='';
  if(!(NET.on&&NET.joined)){const b=cuBox('Clan');b.appendChild(cuEl('span','cu-hint','Clans need the multiplayer server.'));mg.appendChild(b);return}
  if(CL.inn.length){
    const b=cuBox('Invites for you');
    for(const c of CL.inn){const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-nm',c));
      r.appendChild(cuBtn('Accept','','Join the clan '+c,()=>clSend('accept',c)));r.appendChild(cuBtn('\u2715','no','Decline',()=>clSend('decline',c)));b.appendChild(r)}
    mg.appendChild(b);
  }
  let inp=null;
  if(!CL.c){
    const b=cuBox('Found a clan');
    inp=cuAdd(b,'Clan name','Create','Found a clan with this name',v=>clSend('create',v));
    b.appendChild(cuEl('span','cu-hint','3-16 letters or digits. You become its Leader. Or wait for an invite above.'));
    mg.appendChild(b);
    if(CL.my.length){ /* v5_509 clans you asked to join from the Clan List */
      const q=cuBox('Your join requests');
      for(const c of CL.my){const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-nm',c));r.appendChild(cuEl('span','cu-lv','waiting'));
        r.appendChild(cuBtn('Cancel','no','Take the request back',()=>clSend('cancelreq',c)));q.appendChild(r)}
      q.appendChild(cuEl('span','cu-hint','A Leader or Officer of that clan has to approve you.'));
      mg.appendChild(q);
    }
  }else{
    const lead=CL.r===3,full=CL.f.length>=50;
    const b=cuBox('Invite a player');
    inp=cuAdd(b,'Player name','Invite','Invite this player to your clan',v=>clSend('add',v));
    b.appendChild(cuEl('span','cu-hint',CL.f.length+'/50 members \u00b7 '+CL.out.length+'/30 invites waiting'+(full?' \u00b7 clan is full':'')));
    mg.appendChild(b);
    { /* v5_509 JOIN APPROVAL: Auto = anybody can join from the Clan List, Manual = a Leader / Officer approves each request. Only the Leader can change it. */
      const ap=cuBox('Join approval');
      const row=cuEl('div','cu-seg');
      for(const [man,txt,tip] of [[false,'Auto approve','Anybody can join from the Clan List at once'],[true,'Manual approve','Join requests wait for a Leader or Officer']]){
        const bt=cuBtn(txt,CL.mj===man?'on':'',tip,()=>{if(CL.mj!==man)netSend({t:'clan',m:'mode',tx:man?'manual':'auto'})});
        bt.setAttribute('aria-pressed',CL.mj===man?'true':'false');if(!lead)bt.disabled=true;row.appendChild(bt);
      }
      ap.appendChild(row);
      ap.appendChild(cuEl('span','cu-hint',(CL.mj?'Players who press Request in the Clan List wait for a Leader or Officer to approve them.':'Anybody can join from the Clan List and starts as a New Member. Invites always work.')+(lead?' Switching to Auto admits everybody who is waiting.':' Only the Leader can change this.')));
      mg.appendChild(ap);
      { /* v5_510 PS REQUIREMENT: the PS (Power) a player needs to join from the Clan List. Leader sets it; invites ignore it. */
        const pb=cuBox('PS requirement');
        pb.appendChild(cuEl('span','cu-hint',CL.mp>0?'Players need at least \u26A1 '+CL.mp.toLocaleString()+' PS to join from the Clan List.':'No PS requirement: players of any PS can join from the Clan List.'));
        if(lead){
          cuAdd(pb,'PS needed (0 = none)','Set','Set the PS a player needs to join the clan',v=>netSend({t:'clan',m:'minps',tx:v}));
          if(CL.mp>0)pb.appendChild(cuBtn('Remove requirement','no','Let players of any PS join',()=>netSend({t:'clan',m:'minps',tx:'0'})));
          pb.appendChild(cuEl('span','cu-hint','PS = the Power on your HUD (ATK x6 + DEF x4 + max HP x0.25, without temporary buffs). Invites and requests already waiting ignore it.'));
        }else pb.appendChild(cuEl('span','cu-hint','Only the Leader can change this.'));
        mg.appendChild(pb);
      }
      if(CL.r>=2&&(CL.rq.length||CL.mj)){
        const rb=cuBox('Join requests'+(CL.rq.length?' ('+CL.rq.length+')':''));
        for(const q of CL.rq){const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-nm',q.n));r.appendChild(cuEl('span','cu-lv',(q.lv>0?'Lv '+q.lv:'')+(q.ps>0?' \u00b7 \u26A1 '+q.ps.toLocaleString():'')));
          r.appendChild(cuBtn('Approve','','Let '+q.n+' join the clan',()=>clSend('approve',q.n)));r.appendChild(cuBtn('\u2715','no','Decline '+q.n,()=>clSend('reject',q.n)));rb.appendChild(r)}
        if(!CL.rq.length)rb.appendChild(cuEl('span','cu-hint','No join requests waiting.'));
        mg.appendChild(rb);
      }
    }
    const p=cuBox('Positions');
    const staff=CL.f.slice().sort((a,c)=>(c.k-a.k)||(a.n.toLowerCase()<c.n.toLowerCase()?-1:1));
    const cls=['n','m','o','l'];
    for(const f of staff){
      const r=cuEl('div','cu-req');
      r.appendChild(cuEl('span','cu-rk '+cls[f.k],CL_RK[f.k]));r.appendChild(cuEl('span','cu-nm',f.n));
      if(lead&&f.k<3){
        if(f.k>0)r.appendChild(cuBtn('\u25BC','','Demote '+f.n+' to '+CL_RK[f.k-1],()=>clRole(f.n,f.k===2?'member':'new')));
        if(f.k<2)r.appendChild(cuBtn('\u25B2','','Promote '+f.n+' to '+CL_RK[f.k+1],()=>clRole(f.n,f.k===0?'member':'officer')));
        r.appendChild(cuBtn('Kick','no','Remove '+f.n+' from the clan',()=>clKick(f.n))); /* v5_502 */
      }
      p.appendChild(r);
    }
    p.appendChild(cuEl('span','cu-hint',lead?'You are the Leader: promote or demote with the arrows, or kick a member.':'Only the Leader can change positions. Yours: '+CL_RK[CL.r]+'.'));
    mg.appendChild(p);
    if(CL.out.length){
      const o=cuBox('Invites your clan sent');
      for(const c of CL.out){const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-nm',c));r.appendChild(cuEl('span','cu-lv','waiting'));
        r.appendChild(cuBtn('Cancel','no','Take the invite back',()=>clSend('cancel',c)));o.appendChild(r)}
      mg.appendChild(o);
    }
    const d=cuBox('Leave clan');
    const act=cuEl('div','cu-act');
    act.appendChild(cuEl('span','cu-hint',lead&&CL.f.length>1?'Leadership passes to the highest-ranked member.':CL.f.length<=1?'You are the last member: the clan is deleted.':'You can be invited back.'));
    act.appendChild(cuBtn('Leave clan','no','Leave the clan '+CL.c,()=>{if(confirm('Leave the clan '+CL.c+'?'))clSend('leave')}));
    d.appendChild(act);d.classList.add('cu-danger');mg.appendChild(d);
  }
  if(inp&&draft){inp.value=draft;if(focus)inp.focus()}
}

/* ---------- v5_506 CLAN LIST window: every clan on the server (replaces the old clan window). Data: {t:'clall',me,c:[[name,leader,members,online],...]} from clans.go (clanAllMsg). ---------- */
const LS={box:$('clanLS'),all:[],me:'',q:'',timer:0,got:false};
function lsOpen(v){
  const show=v===undefined?LS.box.hidden:!!v;
  LS.box.hidden=!show;
  if(LS.timer){clearInterval(LS.timer);LS.timer=0}
  lvClose();
  if(show){LS.got=false;lsRender();if(NET.on&&NET.joined){clSend('all');LS.timer=setInterval(()=>{if(NET.joined&&!LS.box.hidden)clSend('all')},10000)}}
}
function lsSet(m){ /* v5_507 rows have a Join button while you are not in a clan */
  LS.me=String(m.me||'');
  LS.all=(m.c||[]).map(e=>({n:String(e[0]),l:String(e[1]||''),m:e[2]|0,o:e[3]|0,mj:(e[4]|0)===1,ask:(e[5]|0)===1,mp:Math.max(0,+e[6]||0)})); /* v5_509 mj = manual approve, ask = you already asked to join */
  LS.got=true;lsRender();
}
/* v5_511 short PS for the narrow column: 9,999 and below in full, then 12.5K / 3.4M / 1.2B */
function lsPS(n){const f=(v,s)=>(v>=100?Math.round(v):Math.round(v*10)/10)+s;return n>=999.5e6?f(n/1e9,'B'):n>=999500?f(n/1e6,'M'):n>=1e4?f(n/1e3,'K'):n.toLocaleString()}
function lsRender(){
  const list=$('lsList'),cnt=$('lsCnt');if(!list||!cnt)return;
  $('lsNew').hidden=!!CL.c; /* v5_508 create box only while you have no clan */
  const q=LS.q.trim().toLowerCase();
  cnt.innerHTML='';const b=document.createElement('b');b.textContent=String(LS.all.length);cnt.append(b,document.createTextNode(LS.all.length===1?' clan':' clans'));
  list.innerHTML='';
  /* rank = place in the full list (biggest clan first), kept while searching */
  const rows=LS.all.map((c,i)=>({c,i:i+1})).filter(r=>!q||r.c.n.toLowerCase().includes(q)||r.c.l.toLowerCase().includes(q));
  if(!rows.length){
    const e=document.createElement('div');e.className='ls-empty';
    e.textContent=!(NET.on&&NET.joined)?'Clans need the multiplayer server.':!LS.got?'Loading...':LS.all.length?'No clan matches that name.':'No clans yet. Found the first one in Clan Info > Clan Management.';
    list.appendChild(e);return;
  }
  for(const {c,i} of rows){
    const r=document.createElement('div');r.className='ls-row'+(LS.me&&c.n===LS.me?' me':'');
    const rk=document.createElement('span');rk.className='ls-rk';rk.textContent=String(i);
    const nm=document.createElement('span');nm.className='ls-nm';nm.textContent=c.n+(c.mj?' \u{1F512}':'');nm.title=c.n+(LS.me&&c.n===LS.me?' (your clan)':'')+(c.mj?' \u00b7 Manual approve: a Leader or Officer approves new members':' \u00b7 Auto approve: anybody can join')+(c.mp?' \u00b7 needs at least '+c.mp.toLocaleString()+' PS (yours: '+psVal().toLocaleString()+')':'');
    const ld=document.createElement('span');ld.className='ls-ld';ld.textContent=c.l||'\u2014';ld.title=c.l;
    const ps=document.createElement('span');ps.className='ls-n ls-ps'; /* v5_511 PS needed to join: dash = none, green = you meet it, red = you are below it */
    if(c.mp>0){ps.textContent=lsPS(c.mp);ps.classList.add(psVal()>=c.mp?'ok':'no');ps.title='Needs at least '+c.mp.toLocaleString()+' PS to join (yours: '+psVal().toLocaleString()+')'}
    else{ps.textContent='\u2014';ps.title='No PS requirement'}
    const mm=document.createElement('span');mm.className='ls-n';mm.textContent=c.m+'/50';
    const on=document.createElement('span');on.className='ls-n';const em=document.createElement('em');em.textContent=String(c.o);on.appendChild(em);
    const jn=document.createElement('span');jn.className='ls-n';
    if(!CL.c&&c.ask){ /* v5_509 request already sent: click to take it back */
      const jb=document.createElement('button');jb.type='button';jb.className='ls-j wait';jb.textContent='Asked';jb.title='Waiting for approval. Click to cancel the request to join '+c.n;jb.addEventListener('click',()=>clSend('cancelreq',c.n));jn.appendChild(jb)}
    else if(!CL.c&&c.m<50&&c.mp>psVal()){const jb=document.createElement('button');jb.type='button';jb.className='ls-j wait';jb.textContent='PS';jb.disabled=true;jb.title='Your PS is '+psVal().toLocaleString()+'. The clan '+c.n+' needs at least '+c.mp.toLocaleString()+'.';jn.appendChild(jb)} /* v5_510 */
    else if(!CL.c&&c.m<50){const jb=document.createElement('button');jb.type='button';jb.className='ls-j';jb.textContent=c.mj?'Request':'Join';jb.title=c.mj?'Ask to join the clan '+c.n+' (a Leader or Officer must approve)':'Join the clan '+c.n;jb.addEventListener('click',()=>{if(confirm(c.mj?'Ask to join the clan '+c.n+'? A Leader or Officer must approve you.':'Join the clan '+c.n+'?'))clSend('join',c.n)});jn.appendChild(jb)}
    else if(c.m>=50&&c.n!==LS.me)jn.textContent='Full';
    r.append(rk,nm,ld,ps,mm,on,jn);list.appendChild(r);
    r.title='Tap to visit '+c.n;
    r.addEventListener('click',e=>{if(e.target.closest('button'))return;lvOpen(c.n)}); /* v5_599 visit any clan */
  }
}

/* v5_599 VISIT A CLAN: tap a row in the Clan List to see that clan's details and members (read-only). Data: {t:'clview',ok,n,lv,cp,w,l,d,mj,mp,f:[[name,online,level,world,position,lastSeen],...]} from clans.go (clanViewMsg). */
const LV={name:'',data:null,timer:0};
function lvOpen(name){
  LV.name=name;LV.data=null;LS.box.classList.add('viewing');$('lsView').hidden=false;lvRender();
  if(NET.on&&NET.joined){clSend('view',name);if(LV.timer)clearInterval(LV.timer);LV.timer=setInterval(()=>{if(NET.joined&&!LS.box.hidden&&LS.box.classList.contains('viewing'))clSend('view',LV.name)},10000)}
}
function lvClose(){
  LS.box.classList.remove('viewing');$('lsView').hidden=true;LV.data=null;LV.name='';
  if(LV.timer){clearInterval(LV.timer);LV.timer=0}
}
function lvSet(m){
  if(String(m.n||'').toLowerCase()!==LV.name.toLowerCase()||!LS.box.classList.contains('viewing'))return; /* a late answer for a clan you already left */
  LV.data=m;lvRender();
}
function lvRender(){
  const d=LV.data,list=$('lvList'),st=$('lvStats');
  $('lvName').textContent=d&&d.ok?d.n:LV.name;
  $('lvLvl').textContent=d&&d.ok?'Clan Lv '+(d.lv|0):'';
  st.innerHTML='';list.innerHTML='';
  const empty=t=>{const e=document.createElement('div');e.className='ls-empty';e.textContent=t;list.appendChild(e)};
  if(!d){empty(!(NET.on&&NET.joined)?'Clans need the multiplayer server.':'Loading...');return}
  if(!d.ok){empty('This clan no longer exists.');return}
  const f=Array.isArray(d.f)?d.f:[],on=f.filter(x=>x[1]).length,lead=f.find(x=>(x[4]|0)===3),lvs=f.map(x=>x[2]|0).filter(v=>v>0);
  const add=(k,v,cls)=>{const r=document.createElement('div'),a=document.createElement('span'),b=document.createElement('b');a.textContent=k;b.textContent=v;if(cls)b.className=cls;r.append(a,b);st.appendChild(r)};
  add('Leader',lead?lead[0]:'\u2014');
  add('Members',f.length+'/50');
  add('Online',on+' online');
  add('Avg level',lvs.length?String(Math.round(lvs.reduce((a,v)=>a+v,0)/lvs.length)):'\u2014');
  add('Top level',lvs.length?String(Math.max(...lvs)):'\u2014');
  add('War record',(d.w|0)+'W / '+(d.l|0)+'L / '+(d.d|0)+'D');
  add('Joining',d.mj?'Manual approve':'Auto approve');
  const mp=d.mp|0;add('PS needed',mp>0?mp.toLocaleString():'None',mp>0?(psVal()>=mp?'ok':'no'):'');
  if(!f.length){empty('No members to show.');return}
  const cls=['n','m','o','l'];
  for(const x of f){
    const k=Math.max(0,Math.min(3,x[4]|0));
    const r=document.createElement('div');r.className='lv-row '+(x[1]?'on':'off');
    const rk=document.createElement('span');rk.className='lv-rk '+cls[k];rk.textContent=CL_RK[k];
    const nm=document.createElement('span');nm.className='lv-nm';nm.appendChild(document.createElement('i'));nm.appendChild(document.createTextNode(String(x[0])));
    const lv=document.createElement('span');lv.className='lv-lv';lv.textContent=(x[2]|0)>0?String(x[2]|0):'\u2014';
    const ls=document.createElement('span');ls.className='lv-ls';ls.textContent=x[1]?'Online':cuAgo(x[5]|0);
    r.append(rk,nm,lv,ls);list.appendChild(r);
  }
}
$('lvBack').addEventListener('click',lvClose);
LS.box.querySelector('.cu-back').addEventListener('click',()=>lsOpen(false));
LS.box.querySelector('.cu-x').addEventListener('click',()=>lsOpen(false));
{const f=$('lsFind');f.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')f.blur()});f.addEventListener('keyup',e=>e.stopPropagation());f.addEventListener('input',()=>{LS.q=f.value;lsRender()})}
addEventListener('keydown',e=>{if(e.key==='Escape'&&!LS.box.hidden){if(LS.box.classList.contains('viewing'))lvClose();else lsOpen(false)}});
{ /* v5_508 found a new clan from the Clan List */
  const f=$('lsName'),go=()=>{const v=f.value.trim().replace(/\s+/g,' ');if(!v)return;if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}clSend('create',v);f.value='';setTimeout(()=>{if(NET.joined&&!LS.box.hidden)clSend('all')},700)};
  $('lsCreate').addEventListener('click',go);
  f.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')go();else if(e.key==='Escape')f.blur()});f.addEventListener('keyup',e=>e.stopPropagation());
}
makeDrag(LS.box,'.cu-head');
