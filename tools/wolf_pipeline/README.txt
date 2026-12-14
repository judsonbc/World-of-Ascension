WOLF PIPELINE (v5_550): rebuilds the wolf data in web/pets3d.js (WLF_SK, WLF_B64) from the source GLB.
Source: midium-poly-wolf-animal-3d-model-free.zip (source/*.glb + textures/). NOT part of the game (195 MB).
Needs python3 with numpy, scipy, scikit-image, scikit-learn, pillow. Layout: unzip the wolf zip into a folder W (W/source, W/textures), make W/work, copy these scripts there, run in W/work in this order:
  1. python3 extract.py        GLB -> raw.npz (vertices, uv, triangles, welded ids)
  2. python3 prev.py           8K base colour texture -> 2K, per-vertex colours (vcol.npy)
  3. python3 align2.py         turn the wolf to face +Z (yaw 36 deg, measured with PCA) -> Qa.npy
  4. python3 prep.py 31        move paws to y = 0, centre, straighten the head by 31 deg -> Qb.npy
  5. python3 hull.py           the fur shells are hollow: rebuild a solid from 120 silhouettes + marching cubes -> mc.npz
  6. python3 dec.py 9000       quadric decimation to 9000 triangles (decim.py) -> dec9000.npz
  7. python3 vcolor.py dec9000.npz     vertex colours from the 8K texture -> dec9000_col.npy
  8. python3 rig.py            29 bones (same names as the tiger) + skin weights from bone distance -> skin.npz   (tune bones / sigmas here)
  9. python3 pack_wolf.py      -> wolf_data.js (WLF_SK, WLF_B64)   (S = 20 model scale, gain on the colours)
 10. python3 splice.py         writes the data + mkWolf into web/pets3d.js (edit the path inside; it replaces the old mkWolf, run it once on a pets3d.js that still has the OLD wolf; afterwards just paste wolf_data.js over the two consts)
Preview: python3 rview.py dec9000.npz out.png (4 views) and python3 pose.py (skinned walk / fight poses -> pose.png).
Check: node tools/test_wolf3d.js
