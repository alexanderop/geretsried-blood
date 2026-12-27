"""Plants woods where the tree survey ends, from the crowns in the aerial photo:
uv run --with pillow --with numpy --with scipy python tools/woods.py && python3 crop.py
Writes src/data/towns/geretsried-woods.json for all tiles that reach beyond the survey. Run it again when such a tile is added."""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names
from survey.planting import survey_trees
TILE = names["tile"]
# The survey counts about one tree on this many metres squared where the photo shows a closed wood.
STEP = 17

def crowns(photo):
    """Dark green with a coarse grain, by square metres. Meadows are smooth and bright. The shade between tall trees counts as well."""
    r, g, b = np.moveaxis(np.asarray(Image.open(photo).convert("RGB").resize((TILE, TILE), Image.BOX)).astype("f4"), 2, 0)
    total = r+g+b
    soft, green = nd.gaussian_filter(total, 3), nd.gaussian_filter((g-(r+b)/2)/(total+1), 3)
    grain = np.sqrt(np.maximum(0, nd.gaussian_filter(total*total, 3)-soft**2))
    return nd.binary_opening((green > .012) & (soft < 270) & (grain > 22) | (soft < 135), iterations=2)
def chance(*k): return math.modf(abs(math.sin(k[0]*12.9898+k[1]*78.233+k[2]*37.719)*43758.5453))[0]

known = list(survey_trees())
west, north = (min(tree[k] for tree in known) for k in (0, 1))
trees = []
for tile in json.loads((root/"tiles.json").read_text()):
    left, top = (v*TILE-TILE//2 for v in tile["at"])
    if left >= west and top >= north: continue
    wood = crowns(root/tile["photo"])
    for i in range(math.ceil(left/STEP), math.ceil((left+TILE)/STEP)):
        for j in range(math.ceil(top/STEP), math.ceil((top+TILE)/STEP)):
            x, z = (k*STEP+STEP*.8*(chance(i, j, n)-.5) for n, k in enumerate((i, j)))
            if x >= west and z >= north or not (0 <= x-left < TILE and 0 <= z-top < TILE) or not wood[int(z-top), int(x-left)]: continue
            # Height in metres, and one conifer in twelve, as in the surveyed part of the same wood.
            trees.append([round(x, 1), round(z, 1), 12+int(12*chance(i, j, 2)), int(chance(i, j, 3) < 1/12)])
(root/"src/data/towns/geretsried-woods.json").write_text(json.dumps(
    {"source":"Derived from DOP20, Bayerische Vermessungsverwaltung, CC BY 4.0. Heights and kinds are invented.", "trees":trees}, separators=(",", ":")))
print(len(trees), "trees west of", west, "or north of", north)
