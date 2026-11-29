/* v5_369 BUILDING SKINS (3D view only).
   Every building part used to be one flat colour. Now each part knows its ROLE (wall / roof / trim / accent / stone / door / window / cloth) and the material
   shader paints a pattern on it, chosen by the CULTURE of the world (Ashen Reach = lacquered panels + curved tiles, Dragonbone = bone ribs, Voidmaw = obsidian plates ...).
   The shader also adds moss (low on walls, on top faces), cracks, weathering streaks, and fades the pattern out with distance so far buildings do not shimmer.
   Extra geometry (skinDetails): corner trim posts, a cornice, window frames with mullions on the side and back faces, and banners beside the door.
   Everything is code-made (no image files) and still drawn with 9 instanced meshes. */
const SK_STONE='#76706a',SK_DARK='#1d150f',SK_LIT='#ffd78a',SK_SKIRT='#6e6a62',SK_WELL='#6b6f7a',SK_GLASS='#27384a';
/* wall pattern: 0 plaster 1 brick 2 stone blocks 3 planks 4 glass panels 5 obsidian plates 6 bone ribs 7 riveted metal 8 sandstone courses 9 lacquer panels
   roof pattern: 0 shingle 1 curved tiles 2 thatch 3 standing-seam metal 4 scales 5 glass facets
   moss / crack: 0..1 amounts; bn = banner colour ('' = no banners) */
const SKIN_CUL=[
 {w:8,r:0,moss:.18,crack:.9,bn:''},          /* 0  Arena: ruined sandstone */
 {w:9,r:1,moss:.10,crack:.10,bn:'#b83227'},  /* 1  Ashen Reach: lacquered pagodas */
 {w:2,r:3,moss:0,crack:.45,bn:'#9a1a1a'},    /* 2  Crimson Dominion: war forts */
 {w:4,r:5,moss:0,crack:0,bn:'#5a62d0'},      /* 3  Starfall */
 {w:7,r:3,moss:0,crack:.5,bn:'#d9661a'},     /* 4  Ember Throne: smelters */
 {w:2,r:1,moss:0,crack:0,bn:'#e8c46a'},      /* 5  Heavenfall: marble sky temples */
 {w:3,r:4,moss:.38,crack:.05,bn:'#2a9cb0'},  /* 6  Tideglass: stilt harbour */
 {w:3,r:2,moss:.65,crack:.05,bn:'#7ab030'},  /* 7  Verdant */
 {w:7,r:3,moss:0,crack:.15,bn:'#9aa8c8'},    /* 8  Stormcrown */
 {w:2,r:4,moss:.12,crack:.75,bn:'#8a1a28'},  /* 9  Bloodmoon: cathedrals, ruins */
 {w:8,r:1,moss:0,crack:.28,bn:'#f0b830'},    /* 10 Sunforged */
 {w:4,r:5,moss:0,crack:0,bn:'#b49ae0'},      /* 11 Mirrorveil */
 {w:5,r:4,moss:0,crack:.3,bn:'#7a3ad0'},     /* 12 Voidmaw: obsidian */
 {w:6,r:4,moss:.05,crack:.38,bn:'#c8b878'},  /* 13 Dragonbone */
 {w:1,r:1,moss:0,crack:.12,bn:'#d09a30'},    /* 14 Chronos: clockwork */
 {w:2,r:5,moss:0,crack:.05,bn:'#f0e090'}];   /* 15 Heaven-Sundering */
const skinCul=i=>SKIN_CUL[i===ARENA?0:Math.max(1,Math.min(15,i))]; /* same mapping as genVillages: CUL[arena?0:min(i,15)] */
/* which role a part has, from its colour (the building code already uses fixed colours for each kind of part) */
function skinRole(b,c,st){
  if(c===b.wc)return 1;if(c===b.rc)return 2;if(c===b.tc)return 3;if(c===b.ac)return 4;
  if(c===SK_STONE||c===SK_SKIRT||c===SK_WELL)return 5;if(c===SK_DARK)return 6;if(c===SK_LIT||c===SK_GLASS)return 7;
  if(st&&st.bn&&c===st.bn)return 8;return 0}
/* extra parts: trim posts, cornice, windows with mullions, banners. out = the part list of one building ([g,ox,oy,oz,sx,sy,sz,colour,ry]) */
function skinDetails(b,out,st,hr){
  const hw=b.hw,hh=b.hh,W=hw*2,D=hh*2,fx=b.fx,fy=b.fy;
  const body=out.find(q=>q[0]==='b'&&q[2]===0&&Math.abs(q[1])<.5&&Math.abs(q[3])<.5&&Math.abs(q[4]-W)<1&&Math.abs(q[6]-D)<1&&q[7]===b.wc);
  if(!body||b.rd)return;
  const H=body[5];if(H<50||W<46||D<46)return;
  const A=(ox,oy,oz,sx,sy,sz,c)=>out.push(['b',ox,oy,oz,sx,sy,sz,c,0]);
  /* corner posts + cornice (timber / stone frame) */
  for(const sx of[-1,1])for(const sz of[-1,1])A(sx*hw,0,sz*hh,8,H,8,b.tc);
  A(0,H-6,0,W+6,6,D+6,b.tc);
  /* a panel on a face: face = [axis, sign]; t = offset along it, oy = height, w/h = size, depth d */
  const P=(face,t,oy,w,h,c,d)=>{const off=(face[0]==='x'?hw:hh)+(d||.8);
    if(face[0]==='x')out.push(['b',face[1]*off,oy,t,3,h,w,c,0]);else out.push(['b',t,oy,face[1]*off,w,h,3,c,0])};
  const frontAxis=fx?'x':'z',frontSign=fx?fx:fy;
  const faces=[];
  if(fx){faces.push(['x',-fx],['z',1],['z',-1])}else{faces.push(['z',-fy],['x',1],['x',-1])}
  const rows=H>=110&&!LOW?[H*.36,H*.7]:[H*.55];
  let wi=0;
  for(const f of faces){
    const len=f[0]==='x'?D:W,n=Math.max(1,Math.min(4,Math.floor(len/42)));
    for(const oy of rows)for(let q=0;q<n;q++){
      const t=(q-(n-1)/2)*(len*.78/Math.max(1,n-1+.35)),w=12,h=15;
      P(f,t,oy,w+5,h+5,b.tc,.5);                                  /* frame */
      P(f,t,oy+2.5,w,h,hr(wi++)<.34?SK_LIT:SK_GLASS,1.3);          /* pane: some lit, some dark glass */
      if(!LOW){P(f,t,oy+2.5,1.8,h,b.tc,2.2);P(f,t,oy+2.5+h/2-.9,w,1.8,b.tc,2.2)} /* mullions (cross) */
    }}
  /* banners hanging beside the door */
  if(st.bn){
    const fw=frontAxis==='x'?D:W;
    if(fw>=70){
      const bh=Math.min(H*.5,74);
      for(const s of[-1,1]){const t=s*fw*.36,F=[frontAxis,frontSign];
        P(F,t,H*.3,11,bh,st.bn,1.8);          /* cloth */
        P(F,t,H*.3+bh,16,3.5,b.tc,2.2)}       /* hanging bar */
    }}
}
/* the material: three's Lambert material + a procedural pattern injected into its shaders */
function skinMat(i,double){
  const st=skinCul(i);
  const m=new THREE.MeshLambertMaterial({vertexColors:true,side:double?THREE.DoubleSide:THREE.FrontSide});
  m.onBeforeCompile=sh=>{
    sh.uniforms.uWall={value:st.w};sh.uniforms.uRoof={value:st.r};sh.uniforms.uMoss={value:st.moss};sh.uniforms.uCrack={value:st.crack};sh.uniforms.uLow={value:LOW?1:0};
    sh.vertexShader=sh.vertexShader
      .replace('void main() {','attribute vec3 aInfo;\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying vec3 vInfo;\nvoid main() {')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 skWP4=vec4(transformed,1.0);
        mat3 skM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
          skWP4=instanceMatrix*skWP4;
          skM=skM*mat3(instanceMatrix);
        #endif
        vWP=(modelMatrix*skWP4).xyz;
        vWN=normalize(skM*objectNormal);
        vInfo=aInfo;`);
    sh.fragmentShader=sh.fragmentShader
      .replace('void main() {',SKIN_GLSL+'\nvoid main() {')
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb=skinColor(diffuseColor.rgb);`);
  };
  m.customProgramCacheKey=()=>'skin3d_v1';
  return m}
const SKIN_GLSL=`
uniform float uWall;
uniform float uRoof;
uniform float uMoss;
uniform float uCrack;
uniform float uLow;
varying vec3 vWP;
varying vec3 vWN;
varying vec3 vInfo;
float skH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float skN(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(skH(i),skH(i+vec2(1.0,0.0)),f.x),mix(skH(i+vec2(0.0,1.0)),skH(i+vec2(1.0,1.0)),f.x),f.y);}
float skBrick(vec2 uv,vec2 sz,float seed,float contrast){
  vec2 q=uv/sz;float row=floor(q.y);q.x+=mod(row,2.0)*0.5;
  vec2 id=vec2(floor(q.x),row);vec2 f=fract(q);
  float m=min(min(f.x,1.0-f.x)*sz.x,min(f.y,1.0-f.y)*sz.y);
  float mortar=smoothstep(0.3,1.3,m);
  float tone=1.0-contrast+contrast*2.0*skH(id+seed);
  return mix(0.5,tone,mortar);}
float skWall(float pat,vec2 uv,float seed){
  if(pat<0.5){return 0.92+0.16*skN(uv*0.15+seed);}
  else if(pat<1.5){return skBrick(uv,vec2(14.0,7.0),seed,0.16);}
  else if(pat<2.5){return skBrick(uv,vec2(26.0,13.0),seed,0.13)*(0.94+0.1*skN(uv*0.4));}
  else if(pat<3.5){
    float b=uv.x/9.0;float id=floor(b);float f=fract(b);
    float seam=smoothstep(0.0,0.07,min(f,1.0-f));
    float grain=0.88+0.2*skN(vec2(uv.x*0.9+id*7.0,uv.y*0.06+seed));
    return mix(0.55,grain*(0.92+0.12*skH(vec2(id,seed))),seam);}
  else if(pat<4.5){
    vec2 q=uv/vec2(20.0,26.0);vec2 f=fract(q);
    float fr=min(min(f.x,1.0-f.x)*20.0,min(f.y,1.0-f.y)*26.0);
    float frame=smoothstep(0.5,1.6,fr);vec2 id=floor(q);
    float g=0.85+0.3*skH(id+seed)+0.12*f.y;
    return mix(0.45,g,frame);}
  else if(pat<5.5){
    float p=skBrick(uv,vec2(30.0,22.0),seed,0.10);
    float vein=1.0-smoothstep(0.0,0.03,abs(skN(uv*0.06+seed*5.0)-0.5));
    return p*(0.85+0.1*skN(uv*0.3))+vein*0.9;}
  else if(pat<6.5){return 0.8+0.15*sin(uv.y*0.5)+0.2*skN(vec2(uv.x*0.08,uv.y*0.2)+seed);}
  else if(pat<7.5){
    vec2 sz=vec2(36.0,24.0);vec2 q=uv/sz;vec2 f=fract(q);vec2 id=floor(q);
    float e=min(min(f.x,1.0-f.x)*sz.x,min(f.y,1.0-f.y)*sz.y);
    float seam=smoothstep(0.3,1.1,e);
    vec2 c=min(f,1.0-f)*sz;float rivet=1.0-smoothstep(1.0,2.0,length(c-vec2(4.0)));
    float tone=0.9+0.2*skH(id+seed);
    return mix(0.5,tone,seam)+rivet*0.25;}
  else if(pat<8.5){return skBrick(uv,vec2(34.0,15.0),seed,0.10)*(0.92+0.14*skN(uv*vec2(0.12,0.5)+seed));}
  else{
    vec2 q=uv/vec2(42.0,60.0);vec2 f=fract(q);
    float fr=min(min(f.x,1.0-f.x)*42.0,min(f.y,1.0-f.y)*60.0);
    float frame=smoothstep(0.8,3.0,fr);
    float sheen=0.9+0.25*sin(uv.y*0.12+skN(uv*0.1)*3.0);
    return mix(0.55,sheen,frame);}
}
float skRoof(float pat,vec2 uv,float seed){
  if(pat<0.5){
    float row=floor(uv.y/6.0);float x=uv.x/10.0+mod(row,2.0)*0.5;float id=floor(x);float fy=fract(uv.y/6.0);
    float shade=0.7+0.4*smoothstep(0.0,0.5,fy);
    float edge=mix(0.7,1.0,smoothstep(0.0,0.08,min(fract(x),1.0-fract(x))));
    return shade*(0.85+0.3*skH(vec2(id,row)+seed))*edge;}
  else if(pat<1.5){
    float row=floor(uv.y/9.0);float x=uv.x/12.0+mod(row,2.0)*0.5;float f=fract(x);
    float curve=0.78+0.32*sin(f*3.14159);float fy=fract(uv.y/9.0);
    float shade=0.72+0.35*smoothstep(0.0,0.55,fy);
    return curve*shade*(0.92+0.16*skH(vec2(floor(x),row)+seed));}
  else if(pat<2.5){return 0.78+0.3*skN(vec2(uv.x*1.2,uv.y*0.15)+seed)+0.12*skN(vec2(uv.x*3.5,uv.y*0.4));}
  else if(pat<3.5){
    float f=fract(uv.x/15.0);float d=min(f,1.0-f)*15.0;float seam=smoothstep(0.2,1.2,d);
    return mix(0.5,0.9+0.2*skN(vec2(uv.x*0.1,uv.y*0.03)+seed),seam);}
  else if(pat<4.5){
    vec2 q=vec2(uv.x/12.0,uv.y/8.0);float row=floor(q.y);q.x+=mod(row,2.0)*0.5;vec2 f=fract(q);
    float rim=smoothstep(0.0,0.4,f.y);
    return (0.65+0.4*rim)*(0.8+0.2*sin(f.x*3.14159))*(0.88+0.24*skH(vec2(floor(q.x),row)+seed));}
  else{
    vec2 q=uv/18.0;vec2 id=floor(q);vec2 f=fract(q);float diag=step(f.x,f.y);
    return 0.72+0.5*skH(id+diag*17.0+seed);}
}
vec3 skinColor(vec3 base){
  float role=vInfo.x;float seed=vInfo.y*40.0;float baseY=vInfo.z;
  vec3 n=normalize(vWN);float aY=abs(n.y);
  vec2 uv;
  if(aY>0.9){uv=vWP.xz;}
  else if(aY<0.4){uv=(abs(n.x)>abs(n.z))?vec2(vWP.z,vWP.y):vec2(vWP.x,vWP.y);}
  else{vec2 td=normalize(vec2(n.z,-n.x)+vec2(0.0001));uv=vec2(dot(vWP.xz,td),vWP.y/max(sqrt(1.0-n.y*n.y),0.3));}
  float pat=1.0;
  if(role>0.5&&role<1.5){pat=skWall(uWall,uv,seed);}
  else if(role>1.5&&role<2.5){pat=skRoof(uRoof,uv,seed);}
  else if(role>2.5&&role<3.5){pat=0.8+0.28*skN(vec2(uv.x*1.2,uv.y*0.05)+seed)+0.1*skN(vec2(uv.x*0.1,uv.y*0.9));}
  else if(role>3.5&&role<4.5){pat=0.92+0.2*skN(uv*0.3+seed)+0.1*sin(uv.y*0.4+uv.x*0.1);}
  else if(role>4.5&&role<5.5){pat=skBrick(uv,vec2(30.0,16.0),seed,0.14)*(0.9+0.2*skN(uv*0.25));}
  else if(role>5.5&&role<6.5){float bands=smoothstep(0.0,0.8,abs(fract(uv.y/14.0)-0.5)*14.0-5.0);pat=skWall(3.0,uv,seed)*mix(0.55,1.0,bands);}
  else if(role>6.5&&role<7.5){pat=0.9+0.2*skN(uv*0.3+seed);}
  else if(role>7.5){pat=0.84+0.16*sin(uv.x*3.0)*sin(uv.y*3.0)+0.08*skN(uv*0.4);}
  else{pat=0.95+0.1*skN(uv*0.2);}
  float dist=length(cameraPosition-vWP);
  pat=mix(pat,1.0,smoothstep(1000.0,2400.0,dist));
  vec3 col=base*pat;
  bool stoney=(role>0.5&&role<2.5)||(role>4.5&&role<5.5);
  if(stoney){
    float low=1.0-smoothstep(0.0,110.0,vWP.y-baseY);
    float topf=smoothstep(0.55,0.95,n.y);
    float mn=skN(uv*0.08+seed*3.0)*0.65+skN(uv*0.31+seed)*0.35;
    float moss=uMoss*(low*0.9+topf*0.55)*smoothstep(0.42,0.68,mn);
    if(uLow<0.5&&role<2.5&&role>0.5){
      float cr=(1.0-smoothstep(0.0,0.03,abs(skN(uv*vec2(0.035,0.03)+seed*2.0)-0.5)))*uCrack;
      col*=1.0-0.55*cr;
      col*=1.0-0.18*uCrack*skN(vec2(uv.x*0.35,uv.y*0.015)+seed);
    }
    vec3 mc=vec3(0.27,0.44,0.18)*(0.75+0.5*skN(uv*0.5));
    col=mix(col,mc,clamp(moss,0.0,0.85)*(1.0-smoothstep(1000.0,2400.0,dist)*0.5));
  }
  return col;
}
`;
