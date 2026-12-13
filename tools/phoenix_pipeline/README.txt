Phoenix (Ride_FengHuang FBX) -> game data (v5_523). python3 + numpy + pillow (WebP support), no Blender needed.
 fbx.py     binary FBX reader (nodes, zlib arrays)
 ext2.py    bones + skin clusters  -> bones.pkl      ext3.py  mesh (UV expanded), skin weights -> mesh.npz, vw.pkl
 (world = (x, z, -y) of the FBX vertices; bones are already in that space; cm)
 pack_phx.py  reduce 88 -> 61 bones, scale S=0.12, pack geometry + two WebP atlases (body 256 px, wings 384 px, glow maps added, alpha1.jpg as alpha)
              -> phx.b64, phx_bones.json, tex_body.webp, tex_wing.webp; paste them in as PHX_B64 / PHX_SK / PHX_TB / PHX_TW in web/pets3d.js (mkPhoenix)
 ptest.py / trender.py  render the skinned mesh in test poses (software rasteriser) to check animation angles
