"""Turns the aerial photo of each tile into a map of what the ground is made of.

uv run --with pillow --with numpy --with scipy python tools/ground.py   (after sh build.sh)
Red is lawn, green loose ground such as gravel and soil, blue paving slabs, black asphalt or
concrete. Cars and shadows in the photo do not show in it. Everything the engine builds on
the ground is cut out of the lawn, so grass cannot grow through a road or a house.
"""
from pathlib import Path
import json, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names
TILE, MAT = names["tile"], names["materials"]
SIZE = 2200
METRE = SIZE/TILE
# The engine's mesh of one tile: x, y, z and material per vertex.
DUMP = """
import {readFileSync} from 'node:fs'
const [file,column,row]=process.argv.slice(1), {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync('city.wasm'))
e.__wasm_call_ctors?.()
const raw=readFileSync(file), input=e.blood_alloc(raw.length,16), size=8*1024*1024, out=e.blood_alloc(size*4,16)
new Uint8Array(e.memory.buffer,input,raw.length).set(raw)
const n=e.mesh(input,raw.length/4,out,size,+column,+row)
process.stdout.write(new Uint8Array(e.memory.buffer,out,n*16))
"""
def smooth(a, metres): return nd.gaussian_filter(a.astype("f4"), metres*METRE)
def drop_small(mask, metres2):
    label, n = nd.label(mask)
    if not n: return mask
    return mask & (nd.sum(mask, label, range(n+1)) >= metres2*METRE**2)[label]

def paved_centre(x, z):
    """The squares and streets that city.frag paves by itself (see centre in city.frag)."""
    along = lambda a, b, c, d: (x-a)*c+(z-b)*d
    sx, sy = along(138.5,-114.7,.79,.613), along(138.5,-114.7,.613,-.79)
    qx, qy = along(81,-48,-.64,.768), along(81,-48,.768,.64)
    u, side = along(18.6,10.3,.515,-.857), along(18.6,10.3,.857,.515)
    return ((sx>-84)&(sx<62)&(sy>-10)&(sy<18) | (qx>-96)&(qx<66)&(abs(qy)<13) | (u>-14)&(u<25)&(side>-2)&(side<18)
        | (abs(along(43,-64,.86,.5))<23)&(abs(along(43,-64,-.5,.86))<11)
        | (along(93.2,17.6,.795,.607)<0)&(along(93.2,17.6,-.607,.795)<6.2)&(along(93.2,17.6,-.607,.795)>-9)&(x>30)
        | (x>8)&(x<62)&(along(42,20,.891,.454)<15)&(along(42,20,.891,.454)>-14)&(along(42,20,-.454,.891)<17)&(along(42,20,-.454,.891)>-40)
        | (abs(along(27,-23,.5,-.87))<6)&(abs(along(27,-23,.87,.5))<15))

for tile in json.loads((root/"tiles.json").read_text()):
    column, row = tile["at"]
    ox, oz = column*TILE-TILE/2, row*TILE-TILE/2
    mesh = np.frombuffer(subprocess.run(["node","--input-type=module","-e",DUMP,tile["data"],str(column),str(row)], cwd=root, capture_output=True, check=True).stdout, "<f4").reshape(-1,3,4)
    kind = mesh[:,0,3].astype(int)
    house, built = Image.new("1", (SIZE,SIZE)), Image.new("1", (SIZE,SIZE))
    roofs, floors = ImageDraw.Draw(house), ImageDraw.Draw(built)
    flat = [(t[:,:3:2]-(ox,oz))*METRE for t in mesh]
    skip = {MAT["ground"], MAT["edge"], MAT["ground_cover"]}
    for corners, k, t in zip(flat, kind, mesh):
        if k == MAT["building"]: roofs.polygon([tuple(c) for c in corners], fill=1)
        elif k < names["records"]["wall"] and k not in skip and t[:,1].max() < .6: floors.polygon([tuple(c) for c in corners], fill=1)
    house, built = np.asarray(house), np.asarray(built)

    photo = np.asarray(Image.open(root/tile["photo"]).convert("RGB").resize((SIZE,SIZE)), "f4")
    # Cars, clothes lines and single shadows are smaller than this.
    r, g, b = (nd.median_filter(photo[...,c], 5) for c in range(3))
    total = r+g+b+1
    # Share of green instead of brightness, so that lawn in the shade still counts.
    green = g/total-.5*(r+b)/total
    lawn = smooth(green > .022, .8) > .5
    lawn = ~drop_small(~drop_small(lawn, 6), 9)
    # What a roof hides, and the lean of its walls, takes over what lies next to it.
    hidden = nd.binary_dilation(house, iterations=int(.8*METRE))
    nearest = nd.distance_transform_edt(hidden, return_distances=False, return_indices=True)
    lawn = lawn[tuple(nearest)]
    warm = smooth((r-b)/total, .8)[tuple(nearest)]
    bare = drop_small(~lawn & (warm > .075), 5)
    # Small hard areas are terraces and garden paths, large ones yards and drives.
    hard = ~lawn & ~bare
    open_yard = nd.binary_opening(hard, iterations=int(1.6*METRE))
    open_yard = nd.binary_dilation(open_yard, iterations=int(1.8*METRE)) & hard
    slabs = drop_small(hard & ~open_yard, 8)
    # Houses stand in a strip of gravel that keeps rain off the plaster.
    wall = nd.distance_transform_edt(~house)/METRE
    strip = (wall < .55) & lawn
    lawn &= ~strip; bare |= strip
    z, x = np.mgrid[0:SIZE,0:SIZE]/METRE
    lawn &= ~built & ~house & ~paved_centre(x+ox, z+oz)
    layers = [smooth(m, .11) for m in (lawn, bare, slabs)]
    name = tile["ground"]
    Image.fromarray((np.dstack(layers)*255).round().astype("u1")).save(root/name, quality=70, method=6)
    print(name, (root/name).stat().st_size//1024, "KB, lawn", round(100*lawn.mean()), "% bare", round(100*bare.mean()), "% slabs", round(100*slabs.mean()), "%")
