"""Makes the photo of each tile for a view from far away: python3 tools/far.py   (after sh build.sh)
Add column and row to do single tiles, for example 1 1 2 1. Needs Pillow.

It is an eighth of the size, and roads and paths are painted on it in the colours of city.frag, because the
distant version of a tile has no triangles for them. Its average colours go into tiles.json. They stand in
for the ground until the photo arrives."""
from pathlib import Path
import base64, json, struct, subprocess, sys
from PIL import Image, ImageChops, ImageDraw

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names
TILE, MAT = names["tile"], names["materials"]
SIZE, FINE = 275, 1100
# Prints what the engine lays on the ground: material, then x and z of three corners.
DUMP = """
import {readFileSync} from 'node:fs'
const [file,column,row,...flat]=process.argv.slice(1), {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync('city.wasm'))
e.__wasm_call_ctors?.()
const store=raw=>{const at=e.blood_alloc(raw.length,16);new Uint8Array(e.memory.buffer,at,raw.length).set(raw);return [at,raw.length/4]}
const input=store(readFileSync(file)), relief=store(readFileSync('heights.bin')), size=8*1024*1024, out=e.blood_alloc(size*4,16)
const f=new Float32Array(e.memory.buffer,out,e.mesh(...input,out,size,...relief,+column,+row)*5), kinds=new Set(flat.map(Number)), list=[]
for(let i=0;i<f.length;i+=15) if(kinds.has(Math.floor(f[i+3])) && f[i+1]<.6) list.push([f[i+1],Math.floor(f[i+3]),...[0,5,10].flatMap(k=>[f[i+k],f[i+k+2]])])
process.stdout.write(new Uint8Array(new Float32Array(list.sort((a,b)=>a[0]-b[0]).flatMap(t=>t.slice(1))).buffer))
"""
# Colour of each surface, and how much of the photo shines through (see city.frag).
PAVED = {"drive":((.50,.495,.48), .45), "road":((.335,.34,.35), .30), "asphalt":((.345,.35,.36), .20), "concrete":((.47,.46,.44), 0),
         "path_asphalt":((.54,.535,.50), 0), "path_slabs":((.50,.49,.47), 0), "path_gravel":((.53,.51,.41), 0)}
# The ground is tinted and darkened a little when it is drawn. This is taken back here.
TINT = (.62,.64,.53)
def paint(colour, share): return tuple((c*(1-share)/.94-.14*t*(1-share))/(.86*.8) for c, t in zip(colour, TINT))

tiles = json.loads((root/"tiles.json").read_text())
wanted = [[*map(int, sys.argv[k:k+2])] for k in range(1, len(sys.argv), 2)]
total = 0
for tile in tiles:
    column, row = tile["at"]
    if wanted and tile["at"] not in wanted: continue
    photo = Image.open(root/tile["photo"]).convert("RGB").resize((FINE,FINE), Image.LANCZOS)
    raw = subprocess.run(["node","--input-type=module","-e",DUMP,tile["data"],str(column),str(row),*(str(MAT[k]) for k in PAVED)], cwd=root, capture_output=True, check=True).stdout
    kinds = {MAT[name]: tuple(round(255*c) for c in (*paint(*look), 1-look[1])) for name, look in PAVED.items()}
    cover = Image.new("RGBA", photo.size)
    draw = ImageDraw.Draw(cover)
    at = lambda x, middle: (x-middle*TILE+TILE/2)*FINE/TILE
    for kind, *c in struct.iter_unpack("<7f", raw):
        draw.polygon([(at(c[k], column), at(c[k+1], row)) for k in (0,2,4)], fill=kinds[int(kind)])
    # The painted colour already allows for its share, so it is added to what is left of the photo.
    alpha = cover.getchannel("A")
    picture = ImageChops.add(Image.composite(Image.new("RGB", photo.size), photo, alpha), cover.convert("RGB"))
    picture = picture.resize((SIZE,SIZE), Image.LANCZOS)
    picture.save(root/tile["distant"], quality=68, method=6)
    tile["look"] = base64.b64encode(picture.resize((8,8), Image.BOX).tobytes()).decode()
    total += (root/tile["distant"]).stat().st_size
(root/"tiles.json").write_text("[\n"+",\n".join(map(json.dumps, tiles))+"\n]\n")
print(f"Distant photos: {total//1024} KB")
