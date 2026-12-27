"""Turns the aerial photo of each tile into a map of what the ground is made of.

uv run --with pillow --with numpy --with scipy python tools/ground.py   (after sh build.sh)
Add column and row to do a single tile, for example 1 1. Its neighbours also depend on it.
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
FLATS, MEADOW = names["koenigsberger"], json.loads((root/"src/data/towns/geretsried-koenigsberger.json").read_text())["koenigsberger"]["lawn"]
SIZE = 2200
METRE = SIZE/TILE
# The engine's mesh of one tile: x, height above the ground, z and material per vertex.
DUMP = """
import {readFileSync} from 'node:fs'
const [file,column,row]=process.argv.slice(1), {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync('city.wasm'))
e.__wasm_call_ctors?.()
const raw=readFileSync(file), input=e.blood_alloc(raw.length,16), size=8*1024*1024, out=e.blood_alloc(size*4,16)
new Uint8Array(e.memory.buffer,input,raw.length).set(raw)
const heights=readFileSync('heights.bin'), relief=e.blood_alloc(heights.length,16)
new Uint8Array(e.memory.buffer,relief,heights.length).set(heights)
const n=e.mesh(input,raw.length/4,out,size,relief,heights.length/4,+column,+row)
process.stdout.write(new Uint8Array(e.memory.buffer,out,n*20))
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

tiles = json.loads((root/"tiles.json").read_text())
SKIP = [MAT["ground"], MAT["edge"], MAT["ground_cover"]]
meshes, photos = {}, {}
def mesh(tile):
    """The engine's triangles of one tile that matter here, as corners, material and height."""
    at = tuple(tile["at"])
    if at not in meshes:
        out = subprocess.run(["node","--input-type=module","-e",DUMP,tile["data"],*map(str, at)], cwd=root, capture_output=True, check=True).stdout
        all = np.frombuffer(out, "<f4").reshape(-1,3,5)[:,:,:4]
        kind = all[:,0,3].astype(int)
        flat = (kind < names["records"]["wall"]) & ~np.isin(kind, SKIP) & (all[:,:,1].max(1) < .6)
        meshes[at] = all[(kind == MAT["building"]) | flat]
    return meshes[at]
def picture(tile):
    at = tuple(tile["at"])
    if at not in photos: photos[at] = np.asarray(Image.open(root/tile["photo"]).convert("RGB").resize((SIZE,SIZE)))
    return photos[at]

# Every tile is judged together with a strip of its neighbours, so that both sides of a border agree.
STRIP = 300
FULL = SIZE+2*STRIP
for tile in tiles:
    column, row = tile["at"]
    if sys.argv[1:] and [column, row] != [*map(int, sys.argv[1:3])]: continue
    ox, oz = column*TILE-TILE/2-STRIP/METRE, row*TILE-TILE/2-STRIP/METRE
    house, built = Image.new("1", (FULL,FULL)), Image.new("1", (FULL,FULL))
    roofs, floors = ImageDraw.Draw(house), ImageDraw.Draw(built)
    photo, there = np.zeros((FULL,FULL,3), "u1"), np.zeros((FULL,FULL), bool)
    for other in tiles:
        across, down = other["at"][0]-column, other["at"][1]-row
        if max(abs(across), abs(down)) > 1: continue
        x, z = STRIP+across*SIZE, STRIP+down*SIZE
        spot = np.s_[max(0,z):min(FULL,z+SIZE), max(0,x):min(FULL,x+SIZE)]
        photo[spot] = picture(other)[max(0,-z):FULL-z, max(0,-x):FULL-x]
        there[spot] = True
        for t in mesh(other):
            corners = (t[:,:3:2]-(ox,oz))*METRE
            if corners.max() < 0 or corners.min() > FULL: continue
            (roofs if int(t[0,3]) == MAT["building"] else floors).polygon([tuple(c) for c in corners], fill=1)
    house, built = np.asarray(house), np.asarray(built)
    # Beyond the edge of the map the last row of pixels goes on.
    if not there.all(): photo = photo[tuple(nd.distance_transform_edt(~there, return_distances=False, return_indices=True))]
    photo = photo.astype("f4")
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
    # Far from houses large pale ground is a ploughed or mown field, green shoots included.
    remote = nd.distance_transform_edt(~house)/METRE > 40 if house.any() else np.ones_like(house)
    if built.any(): remote &= nd.distance_transform_edt(~built)/METRE > 1
    field = ~drop_small(~drop_small(remote & (smooth(total, 1) > 415), 2000), 200)
    lawn &= ~field
    bare |= field
    # Small hard areas are terraces and garden paths, large ones yards and drives.
    hard = ~lawn & ~bare
    open_yard = nd.binary_opening(hard, iterations=int(1.6*METRE))
    open_yard = nd.binary_dilation(open_yard, iterations=int(1.8*METRE)) & hard
    slabs = drop_small(hard & ~open_yard, 8)
    # Houses stand in a strip of gravel that keeps rain off the plaster.
    wall = nd.distance_transform_edt(~house)/METRE if house.any() else np.full(house.shape, 99.)
    strip = (wall < .55) & lawn
    lawn &= ~strip; bare |= strip
    z, x = np.mgrid[0:FULL,0:FULL]/METRE
    # Dry grass that the photo shows as pale as gravel, traced by hand.
    u, v = np.cos(FLATS["angle"]), np.sin(FLATS["angle"])
    along, across = (x+ox-FLATS["x"])*u+(z+oz-FLATS["z"])*v, (z+oz-FLATS["z"])*u-(x+ox-FLATS["x"])*v
    meadow = (along > MEADOW[0]) & (across > MEADOW[1]) & (along < MEADOW[2]) & (across < MEADOW[3])
    lawn |= meadow; bare &= ~meadow; slabs &= ~meadow
    lawn &= ~built & ~house & ~paved_centre(x+ox, z+oz)
    own = np.s_[STRIP:-STRIP, STRIP:-STRIP]
    layers = [smooth(m, .11)[own] for m in (lawn, bare, slabs)]
    name = tile["ground"]
    Image.fromarray((np.dstack(layers)*255).round().astype("u1")).save(root/name, quality=70, method=6)
    print(name, (root/name).stat().st_size//1024, "KB, lawn", round(100*lawn[own].mean()), "% bare", round(100*bare[own].mean()), "% slabs", round(100*slabs[own].mean()), "%")
