"""Pack photo materials, foliage, sky and official imagery for the browser.

python3 tools/materials.py <downloads>   (see README.md, Photo materials)
materials.jpg stacks 512 px layers: red is relative brightness, green and blue the
surface normal. Colour comes from the aerial or the plaster tone, not from here.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
root, source = Path(__file__).parent.parent, Path(sys.argv[1])
layers = ["clean_asphalt", "leafy_grass", "ceramic_roof_01", "painted_plaster_wall", "concrete_floor_worn_001", "rectangular_paving"]
strip = []
for name in layers:
    load = lambda kind: np.asarray(Image.open(source/f"tex/{name}_{kind}.jpg").convert("RGB").resize((512,512), Image.LANCZOS), float)
    grey = (load("Diffuse")*[.3,.6,.1]).sum(axis=2)
    normal = load("nor_gl")
    contrast = {"clean_asphalt":2.2, "painted_plaster_wall":1.2}.get(name, 1)
    strip.append(np.dstack([128*(1+(grey/grey.mean()-1)*contrast), normal[...,0], normal[...,1]]).clip(0,255))
Image.fromarray(np.vstack(strip).astype("u1")).save(root/"materials.jpg", quality=86, subsampling=0)
leaves = Image.open(source.parent/"leaves.png").convert("RGBA")
# Bleed colour under the transparent edge so mipmaps stay green.
px = np.asarray(leaves, float); a = px[...,3:]/255
colour = px[...,:3]*a; weight = a.copy()
for _ in range(24):
    s = sum(np.roll(colour, d, (0,1)) for d in ((0,1),(1,0),(0,-1),(-1,0))); w = sum(np.roll(weight, d, (0,1)) for d in ((0,1),(1,0),(0,-1),(-1,0)))
    empty = weight[...,0] < .02
    colour[empty] = s[empty]/np.maximum(w[empty],1e-6)*(w[empty] > .001); weight[empty] = (w[empty] > .001)
solid = colour/np.maximum(weight,1e-6)
Image.fromarray(np.dstack([solid, px[...,3]]).clip(0,255).astype("u1")).save(root/"leaves.webp", quality=82, alpha_quality=80, exact=True)
sky = Image.open(source/"sky/kloofendal_48d_partly_cloudy_puresky.jpg").convert("RGB")
w, h = sky.size
sky.crop((0,0,w,int(h*.505))).resize((2048,512), Image.LANCZOS).save(root/"sky.jpg", quality=84)
town = Image.open(source/"town20.tif").convert("RGB").crop((470,2484,2670,4684))
town.save(root/"aerial.jpg", quality=80)
for f in ("materials.jpg","leaves.webp","sky.jpg","aerial.jpg"): print(f, (root/f).stat().st_size//1024, "KB")
