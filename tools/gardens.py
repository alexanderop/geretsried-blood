"""Places hedges and fences along residential streets, where the aerial shows a garden.
Run after crop.py for one tile, east and south of the Rathaus square:
python3 tools/gardens.py 1 0 && python3 crop.py. Needs Pillow."""
import json, math, struct, sys
from pathlib import Path
from types import SimpleNamespace
from PIL import Image

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names
TILE, R = names["tile"], SimpleNamespace(**names["records"])
column, row = map(int, sys.argv[1:3]) if len(sys.argv) > 2 else (0, 0)
ox, oz = TILE*column, TILE*row
tile = next(t for t in json.loads((root/"tiles.json").read_text()) if t["at"] == [column, row])
raw = (root/tile["data"]).read_bytes()
rows = [struct.unpack_from("<10f", raw, k) for k in range(0, len(raw), 40)]
photo = Image.open(root/tile["photo"]).convert("RGB")
scale = photo.width/TILE
small = photo.resize((TILE, TILE), Image.BOX)

def lush(x, z):
    r, g, b = small.getpixel((min(TILE-1, max(0, int(x-ox+TILE/2))), min(TILE-1, max(0, int(z-oz+TILE/2)))))
    return g > r*1.02 and g > b*1.06

roads = [(r[1:3], r[3:5], r[5]) for r in rows if r[0] == R.road]
paths = [(r[1:3], r[3:5], r[5]) for r in rows if r[0] == R.path]
walls = [(r[1:3], r[3:5]) for r in rows if r[0] == R.front_door or r[0] == R.garage_door]
feet = [((r[1+3*k], r[3+3*k]), (r[1+3*((k+1)%3)], r[3+3*((k+1)%3)])) for r in rows if r[0] >= R.wall for k in range(3) if r[2+3*k] < .3 and r[2+3*((k+1)%3)] < .3]
cars = [r[1:3] for r in rows if r[0] == R.parked_car]

def gap(p, a, b):
    l = math.dist(a, b)
    if l < .01: return math.dist(p, a)
    t = min(1, max(0, ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/l**2))
    return math.dist(p, (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))

out, seen = [], []
for n, r in enumerate(r for r in rows if r[0] == R.road and r[6] == 2 and r[5] > 1.9):
    a, b, half, start = r[1:3], r[3:5], r[5], r[7]
    l = math.dist(a, b); u, v = (b[0]-a[0])/l, (b[1]-a[1])/l
    for side in (-1, 1):
        step = 0
        while (step+.5)*1.12 < l:
            t = (step+.5)*1.12
            step += 1
            plot = int((start+t)/17)*2+side
            # Kind per garden: 0 hedge, 1 timber pickets, 2 mesh fence. Some stay open.
            pick = (plot*0.618034+r[9]*0.377) % 1
            kind = 0 if pick < .55 else 1 if pick < .75 else 2 if pick < .9 else None
            if kind is None or (start+t) % 17 < 2.6: continue
            if kind and step % 2: continue
            o = half+2.35
            p = (a[0]+u*t-v*o*side, a[1]+v*t+u*o*side)
            if max(abs(p[0]-ox), abs(p[1]-oz)) > TILE/2-4 or sum(lush(p[0]-v*k*side, p[1]+u*k*side) for k in (1,2,3,4.5,6)) < 2: continue
            if any(gap(p, c, d) < w+1.5 for c, d, w in roads if w): continue
            if any(gap(p, c, d) < w+.8 for c, d, w in paths) or any(gap(p, *f) < 1.3 for f in feet): continue
            if any(gap(p, q, (q[0]+f[0]*9, q[1]+f[1]*9)) < 1.9 for q, f in walls) or any(math.dist(p, c) < 3 for c in cars): continue
            if any(math.dist(p, q) < (.9 if not kind else 1.8) for q in seen): continue
            seen.append(p)
            out.append([round(p[0]+54, 1), round(253-p[1], 1), round(math.degrees(math.atan2(v, u))), kind])
# A single leftover piece looks like litter.
out = [q for q in out if sum(q[3] == o[3] and math.dist(q[:2], o[:2]) < 2.6 for o in out) > 1]
file = root/"src/data/towns/geretsried-gardens.json"
# Rows of the other tiles stay as they are.
others = [q for q in json.loads(file.read_text())["rows"] if max(abs(q[0]-54-ox), abs(253-q[1]-oz)) > TILE/2]
file.write_text(json.dumps({"source": "Derived from DOP20 (Bayerische Vermessungsverwaltung, CC BY 4.0) and OpenStreetMap roads. Kinds are invented.", "rows": others+out}, separators=(",", ":")))
print(len(out), "pieces")
