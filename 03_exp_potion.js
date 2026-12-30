/* ---------- v5_781 EXP Boost Potions: x5 / x10 / x25 for 1 hour (v5_785; before that x10 / x25 / x100). For now they come from the admin command /exppot only. ----------
   P.xpp = potions owned, by multiplier. P.xb = the running boost {m: multiplier, t: seconds left}.
   The boost applies to monster-kill EXP (your own kills and your party share), not to quest rewards, /exp or pet EXP.
   The timer runs only while the game is open: the seconds left are saved with the character. */
const XPB={5:{c:'#58b4ff',d:'#0d3f8f'},10:{c:'#ff6257',d:'#8a0f10'},25:{c:'#ffc43d',d:'#8a5200'}},XPB_SEC=3600,XPB_MAX=9999;
let xbLast=0,xpbUid=0;
/* v5_783 the flask with its multiplier written on it; every copy gets its own gradient id, so a hidden copy cannot turn another one black
   v5_784 a textured tile behind it in the potion's colour (x5 blue, x10 red, x25 gold): light rays, woven diagonal lines, grain and a rim */
const XPB_TEX=(()=>{
  let rays='',weave='',lite='',dark='',r=7;
  const rnd=()=>(r=(r*75+74)%65537)/65537,dot=()=>'M'+(3+rnd()*57).toFixed(1)+' '+(3+rnd()*57).toFixed(1)+'h1.3v1.3h-1.3z';
  for(let i=0;i<12;i++){const t=i*Math.PI/6,q=t+.22;rays+='M32 40L'+[t,q].map(v=>(32+60*Math.cos(v)).toFixed(1)+' '+(40+60*Math.sin(v)).toFixed(1)).join('L')+'z'}
  for(let k=-56;k<=56;k+=7)weave+='M'+k+' 0l64 64M'+(k+64)+' 0l-64 64';
  for(let i=0;i<45;i++){lite+=dot();dark+=dot()}
  return '<path d="'+rays+'" fill="#fff" fill-opacity=".13"/><path d="'+weave+'" stroke="#000" stroke-opacity=".22" fill="none"/><path d="'+lite+'" fill="#fff" fill-opacity=".45"/><path d="'+dark+'" fill="#000" fill-opacity=".4"/>';
})();
const xpbBack=m=>{
  const u=++xpbUid,g='xbg'+u,c='xbc'+u;
  return '<defs><radialGradient id="'+g+'" cx=".5" cy=".55" r=".7"><stop offset="0" stop-color="'+XPB[m].c+'"/><stop offset="1" stop-color="'+XPB[m].d+'"/></radialGradient><clipPath id="'+c+'"><rect width="64" height="64" rx="9"/></clipPath></defs>'+
    '<g clip-path="url(#'+c+')"><rect width="64" height="64" fill="url(#'+g+')"/>'+XPB_TEX+'<ellipse cx="32" cy="43" rx="25" ry="21" fill="#000" fill-opacity=".35"/></g>'+
    '<rect x="1" y="1" width="62" height="62" rx="8" fill="none" stroke="'+XPB[m].c+'" stroke-width="2"/>';
};
const xpbIcon=m=>flaskSvg(XPB[m].c,XPB[m].d).replace(/fg[0-9a-f]{6}/g,'$&x'+(++xpbUid)).replace('<defs>',xpbBack(m)+'<defs>').replace('</svg>','<text x="32" y="47" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#000" stroke="#fff" stroke-width="2" paint-order="stroke">EXPx'+m+'</text></svg>');
function xpbTick(){
  const now=Date.now(),dt=xbLast?Math.max(0,(now-xbLast)/1000):0;xbLast=now;
  if(!P.xb)return;
  P.xb.t-=dt;
  if(P.xb.t<=0){say('Your x'+P.xb.m+' EXP Boost has ended.','#8d9aa2');P.xb=null;save()}
}
const xpbMul=()=>{xpbTick();return P.xb?P.xb.m:1};
const xpbTime=t=>{const s=Math.max(0,Math.ceil(t)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')};
/* v5_785 the x100 tier is gone: owned x100 potions, a running x100 boost and x100 potions on the market become x25, so nothing is lost */
const xpbTier=m=>+m===100?25:+m;
function xpbLoad(p,b){
  P.xpp={};for(const m in XPB)P.xpp[m]=clamp((p&&p[m])|0,0,XPB_MAX);
  if(p&&p[100]>0)P.xpp[25]=clamp(P.xpp[25]+(p[100]|0),0,XPB_MAX);
  if(b)b={m:xpbTier(b.m),t:b.t};
  P.xb=b&&XPB[b.m]&&+b.t>0?{m:+b.m,t:Math.min(+b.t,XPB_SEC*XPB_MAX)}:null;xbLast=0;
}
/* drinking the same multiplier again adds another hour; a different one is refused while a boost runs, so no potion is wasted */
function xpbUse(m){
  xpbTick();
  if(!(P.xpp[m]>0))return;
  if(P.lvl>=MAXLV){say('You are already at the maximum level.','#8d9aa2');return}
  if(P.xb&&P.xb.m!==m){say('A x'+P.xb.m+' EXP Boost is still running ('+xpbTime(P.xb.t)+' left). Use this one after it ends.','#8d9aa2');return}
  P.xpp[m]--;
  if(P.xb)P.xb.t+=XPB_SEC;else P.xb={m,t:XPB_SEC};
  say('x'+m+' EXP Boost active: '+xpbTime(P.xb.t)+' left.',XPB[m].c);SFX('levelup');save();
}
function xpbBagItems(a){
  for(const k in XPB)if(P.xpp[k]>0)a.push({id:'xpp'+k,n:'EXP Potion x'+k,v:P.xpp[k],t:'x'+fmtQ(P.xpp[k]),r:'leg',ic:xpbIcon(k),xpm:+k,
    d:'You have '+P.xpp[k]+'.\nMonster EXP x'+k+' for 1 hour.\nUsing another x'+k+' adds 1 hour.'});
  return a;
}
function xpbGive(a){
  const w=String(a[0]||'').toLowerCase().replace(/^x/,''),n=clamp(CMDNUM(a[1],1)|0,1,XPB_MAX),keys=w==='all'?Object.keys(XPB):XPB[w]?[w]:null;
  if(!keys){say('Usage: /exppot 5|10|25|all [count]','#ff4b38');return}
  for(const k of keys)P.xpp[k]=clamp((P.xpp[k]|0)+n,0,XPB_MAX);
  save();if(!$('bag').hidden)renderBag();
  say('Added '+n+' EXP Potion'+(n>1?'s':'')+' ('+keys.map(k=>'x'+k).join(', ')+') to your bag.','#ffc43d');
}
