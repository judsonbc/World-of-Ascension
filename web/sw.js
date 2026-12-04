/* World of Ascension service worker (v5_445).
   The server fills in the list below (RAW) with every game file: {"/path":["hash",bytes],...} (the hash is made from the file's content).
   Each file is saved under its path + hash, so:
   - a file that did not change since the last release is already saved and is NOT downloaded again;
   - only files that are new or changed are downloaded (6 at a time, checked against their hash), and files that are gone are deleted;
   - the new version only takes over after ALL of its files are saved (a failed or interrupted update leaves the old version working).
   Game files are served from the saved copy first (instant start, works offline); /api, /ws, /files.json and this file are never touched.
   Needs https or localhost (browsers do not allow service workers on plain http LAN addresses). */
const RAW='__MANIFEST__';
let M={};try{M=JSON.parse(RAW)||{}}catch(e){M={}}   /* not filled in (served without the server): empty list = the worker does nothing */
const OBJ='woa-obj', EXT='woa-ext';
const CROSS=['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','https://fonts.googleapis.com/css2?family=Marcellus+SC&family=Figtree:wght@400;600;700&display=swap'];
const CROSS_HOSTS=['cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com'];

const objKey=p=>new URL(p+'?h='+M[p][0],self.location.origin).href;   /* where the saved copy of path p (this version) lives */
async function hash6(buf){const d=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(d).slice(0,6)).map(b=>b.toString(16).padStart(2,'0')).join('')}
/* Download path p and check it is exactly the version in the list. The first try may come from the browser's own copy (no network); if that is an older
   version the second try goes to the server. null = the server does not have that version (changed again since this worker was made, or an error). */
async function grab(p){
  const want=M[p][0];
  for(const mode of ['default','reload']){
    let r;try{r=await fetch(p,{cache:mode})}catch(e){return null}
    if(!r.ok)return null;
    const b=await r.arrayBuffer();
    if(await hash6(b)===want){
      const h={},ct=r.headers.get('Content-Type');if(ct)h['Content-Type']=ct;
      return new Response(b,{status:200,headers:h});
    }
  }
  return null;
}

self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(OBJ),need=[];
    for(const p in M)if(!(await c.match(objKey(p))))need.push(p);   /* only what is new or changed */
    let i=0;
    await Promise.all(Array.from({length:6},async()=>{
      while(i<need.length){
        const p=need[i++],r=await grab(p);
        if(!r)throw new Error('could not get '+p);   /* the whole update is dropped; the old version keeps working and the update is tried again later */
        await c.put(objKey(p),r);
      }
    }));
    const x=await caches.open(EXT);
    await Promise.all(CROSS.map(async u=>{if(await x.match(u))return;try{const r=await fetch(new Request(u,{mode:'no-cors'}));await x.put(u,r)}catch(_){}}));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith('woa-')&&k!==OBJ&&k!==EXT)await caches.delete(k);   /* caches of older versions of this worker */
    const c=await caches.open(OBJ),keep=new Set(Object.keys(M).map(objKey));
    for(const rq of await c.keys())if(!keep.has(rq.url))await c.delete(rq);   /* files that changed or were removed */
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||r.headers.has('range'))return;
  const u=new URL(r.url);
  if(u.origin!==location.origin){
    if(!CROSS_HOSTS.includes(u.hostname))return;
    e.respondWith((async()=>{
      const hit=await caches.match(r);if(hit)return hit;
      const res=await fetch(r);
      if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(EXT).then(c=>c.put(r,cp)).catch(()=>{})}
      return res;
    })());
    return;
  }
  if(u.pathname.startsWith('/api')||u.pathname==='/ws'||u.pathname==='/sw.js'||u.pathname==='/files.json')return;
  const p=u.pathname==='/'?'/index.html':u.pathname;
  if(!M[p])return;   /* not a game file: the network handles it */
  e.respondWith((async()=>{
    const c=await caches.open(OBJ),k=objKey(p),hit=await c.match(k);
    if(hit)return hit;
    const res=await grab(p);   /* missing (for example the browser cleared it): get exactly this version again */
    if(!res)return fetch(r);
    c.put(k,res.clone()).catch(()=>{});
    return res;
  })());
});
