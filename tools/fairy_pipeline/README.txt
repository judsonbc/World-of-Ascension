Fairy ("low polygon fairy" Collada model) -> game data (v5_539). python3 + numpy + pillow (WebP support), node for the smoke test. No Blender needed.
 Put the unzipped source next to this folder as  ../source/Fairy_Anim02.dae  and  ../textures/{Fairy_DS,Fairy_Wings_DO,Wand_DS}.tga.png (the 56 MB original zip; it is NOT part of the game).
 1. python3 parse_dae.py           read the DAE (mesh, UVs, 121 skin joints, bind poses, weights)       -> dae.pkl
 2. skel.py                        reduces 121 bones -> 50 (fingers + face -> hand / head, hair / skirt / wing chains -> 3-4 bones each)
 3. python3 build_geo.py 2400 900 160 312   split into 4 groups (body, hair + leaf skirt, wand, wing membranes) and decimate each (quadric edge collapse) -> geo.pkl
 4. python3 tex.py 384 384 64 70 60 70      4096 px PNGs -> small WebP (body 384, hair / leaves / wings 384 with alpha x1.5, wand 64)
 5. python3 pack_fairy.py          pack geometry + bones + textures (S = 20 units per metre)   -> fairy.b64, fairy_bones.json, fairy_t?.b64
 6. python3 fairy_js.py            writes fairy_block.js (FRY_SK / FRY_B64 / FRY_TB / FRY_TW / FRY_TD + mkFairy); replace mkFairy in web/pets3d.js with it
 pose.py / render.py / animcheck.py   software renderer: skin the mesh with the bone angles of mkFairy and look at it (python3 animcheck.py -> /home/claude/anims.png)
 Check: node tools/test_fairy3d.js  (decodes the embedded model, runs the animation, checks indices / weights / NaN).
