const z=require('zlib'),fs=require('fs');
const d=fs.readFileSync('Dragon_Sakura_Blender/Dragon_Sakura.blend');
const offs=[];let i=0;while((i=d.indexOf(Buffer.from([0x28,0xb5,0x2f,0xfd]),i))>=0){offs.push(i);i++}
const sk=d.indexOf(Buffer.from([0x5e,0x2a,0x4d,0x18]));offs.push(sk>0?sk:d.length);
const out=[];let s=0;
for(let k=0;k<offs.length-1;k++){
  let e=k+1;
  while(e<offs.length){try{out.push(z.zstdDecompressSync(d.subarray(offs[s],offs[e])));break}catch(err){e++}}
  // note: if failed over range, continue extending
  k=e-1;s=e;if(e>=offs.length-1)break;
}
const b=Buffer.concat(out);fs.writeFileSync('d.blend',b);console.log(b.length,b.subarray(0,17).toString('latin1'));
