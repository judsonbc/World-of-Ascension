Dragon Sakura -> game data (v5_517). Needs python3 + numpy + pillow, and node 22 (zstd). No Blender needed.
 1. node unz.js            unpack the zstd .blend (edit the path inside) -> d.blend
 2. rd.py / sdna.py        read the .blend structs; the steps used to extract position / faces / uv / skin weights / bones
                           are shown in the v5_517 chat; they write pos.npy tris.npy vcol.npy skinB.npy skinW.npy bones.json vg.json
 3. python3 pack.py 6500   decimate to ~6500 triangles, reduce to 29 bones, quantise -> dragon.b64 + dragon_bones.json
 4. paste them in as DRG_B64 / DRG_SK in web/pets3d.js (mkDragon).
 posetest.py / sheet.py render the skinned mesh in test poses (software rasteriser, prev3.py) to check the animation angles.
