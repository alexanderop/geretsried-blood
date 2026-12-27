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
tiles = json.loads((root/"tiles.json").read_text())
tile = next(t for t in tiles if t["at"] == [column, row])
def records(tile): return list(struct.iter_unpack("<10f", (root/tile["data"]).read_bytes()))
rows = records(tile)
photo = Image.open(root/tile["photo"]).convert("RGB")
scale = photo.width/TILE
small = photo.resize((TILE, TILE), Image.BOX)

def here(x, z):
    """Is a point on this tile, and clear of the outer edge of the map?"""
    return max(abs(x-ox), abs(z-oz)) <= TILE/2 and all([round((x+a)/TILE), round((z+b)/TILE)] in names["tiles"] for a in (-4,4) for b in (-4,4))
def lush(x, z):
    r, g, b = small.getpixel((min(TILE-1, max(0, int(x-ox+TILE/2))), min(TILE-1, max(0, int(z-oz+TILE/2)))))
    return g > r*1.02 and g > b*1.06

roads = [(r[1:3], r[3:5], r[5]) for r in rows if r[0] == R.road]
paths = [(r[1:3], r[3:5], r[5]) for r in rows if r[0] == R.path]
walls = [(r[1:3], r[3:5]) for r in rows if r[0] == R.front_door or r[0] == R.garage_door]
def on_the_ground(rows):
    """Where the walls of the houses meet the ground."""
    return [((r[1+3*k], r[3+3*k]), (r[1+3*((k+1)%3)], r[3+3*((k+1)%3)])) for r in rows if r[0] >= R.wall for k in range(3) if r[2+3*k] < .3 and r[2+3*((k+1)%3)] < .3]
feet = on_the_ground(rows)
cars = [r[1:3] for r in rows if r[0] == R.parked_car]

def gap(p, a, b):
    l = math.dist(a, b)
    if l < .01: return math.dist(p, a)
    t = min(1, max(0, ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/l**2))
    return math.dist(p, (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))

# Gardens lie beside houses, which may stand across the border.
walled = [f for t in tiles if max(abs(t["at"][0]-column), abs(t["at"][1]-row)) <= 1 for f in on_the_ground(records(t))
          if max(abs(f[0][0]-ox), abs(f[0][1]-oz)) < TILE/2+names["beside_house"]+20]
def beside_house(p): return any(gap(p, *f) < names["beside_house"] for f in walled)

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
            if not here(*p) or sum(lush(p[0]-v*k*side, p[1]+u*k*side) for k in (1,2,3,4.5,6)) < 2: continue
            if any(gap(p, c, d) < w+1.5 for c, d, w in roads if w): continue
            if any(gap(p, c, d) < w+.8 for c, d, w in paths) or any(gap(p, *f) < 1.3 for f in feet): continue
            if any(gap(p, q, (q[0]+f[0]*9, q[1]+f[1]*9)) < 1.9 for q, f in walls) or any(math.dist(p, c) < 3 for c in cars): continue
            if any(math.dist(p, q) < (.9 if not kind else 1.8) for q in seen): continue
            if not beside_house(p): continue
            seen.append(p)
            out.append([round(p[0]+54, 1), round(253-p[1], 1), round(math.degrees(math.atan2(v, u))), kind])
# A single leftover piece of fence looks like litter.
out = [q for q in out if sum(q[3] == o[3] and math.dist(q[:2], o[:2]) < 2.6 for o in out) > 1]

# Things in the gardens. Where they stand follows the ground map, what stands there is invented.
G = {name: k for k, name in enumerate(names["gardens"])}
ground = Image.open(root/tile["ground"]).convert("RGB").getchannel(0).resize((TILE*2, TILE*2), Image.BOX)
def lawn(x, z, reach=0):
    """Is everything within reach of a point mown?"""
    points = [(x, z)]+[(x+reach*math.cos(k), z+reach*math.sin(k)) for k in range(6) if reach]
    return all(0 <= (a-ox+TILE/2)*2 < TILE*2 and 0 <= (b-oz+TILE/2)*2 < TILE*2 and ground.getpixel((int((a-ox+TILE/2)*2), int((b-oz+TILE/2)*2))) > 215 for a, b in points)
def chance(*k): return math.modf(abs(math.sin(k[0]*12.9898+k[1]*78.233+(k[2] if len(k) > 2 else 0)*37.719)*43758.5453))[0]
def put(kind, x, z, u, v): out.append([round(x+54, 1), round(253-z, 1), round(math.degrees(math.atan2(v, u))), G[kind]])
trees = [r[1:3] for r in rows if r[0] == R.tree]
doors = [(r[1:3], r[3:5]) for r in rows if r[0] == R.front_door]
planted = []
# Bushes in groups along the walls, but not in front of doors.
for (a, b) in feet:
    l = math.dist(a, b)
    if l < 3: continue
    u, v = (b[0]-a[0])/l, (b[1]-a[1])/l
    for side in (-1, 1):
        for k in range(int(l/1.35)):
            t = (k+.5)*1.35+.4*(chance(a[0], k)-.5)
            o = 1.15+.35*chance(b[1], k)
            x, z = a[0]+u*t-v*o*side, a[1]+v*t+u*o*side
            if chance(round(x/6), round(z/6)) > .5 or chance(x, z) > .8 or not lawn(x, z): continue
            if any(math.dist((x, z), q) < 1 for q in planted) or any(math.dist((x, z), (q[0]+f[0]*1.5, q[1]+f[1]*1.5)) < 2.6 for q, f in walls): continue
            planted.append((x, z)); put("shrub", x, z, math.cos(x*9), math.sin(x*9))
# Dustbins beside every second front door.
for (x, z), (fx, fz) in doors:
    if chance(x, z) > .5: continue
    x, z = x+fz*3+fx*.75, z-fx*3+fz*.75
    if any(gap((x, z), *f) < .5 for f in feet) or any(math.dist((x, z), q) < 1.6 for q in planted): continue
    planted.append((x, z)); put("bins", x, z, fz, -fx)
# One clothes line or table per garden, on open lawn near a house.
for gx in range(-TILE//2+6, TILE//2-6, 13):
    for gz in range(-TILE//2+6, TILE//2-6, 13):
        x, z = ox+gx+6*chance(gx, gz), oz+gz+6*chance(gz, gx, 1)
        if chance(gx, gz, 2) > .62 or not lawn(x, z, 2.4): continue
        near = min((gap((x, z), *f) for f in feet), default=99)
        if not 3 < near < 13 or any(math.dist((x, z), q) < 2.5 for q in [*trees, *planted, *cars]) or any(gap((x, z), c, d) < w+5 for c, d, w in roads): continue
        planted.append((x, z)); put("laundry" if chance(gx, gz, 3) < .45 else "table", x, z, math.cos(gx), math.sin(gx))

file = root/"src/data/towns/geretsried-gardens.json"
# Rows of the other tiles stay as they are.
others = [q for q in json.loads(file.read_text())["rows"] if max(abs(q[0]-54-ox), abs(253-q[1]-oz)) > TILE/2]
file.write_text(json.dumps({"source": "Derived from DOP20 (Bayerische Vermessungsverwaltung, CC BY 4.0) and OpenStreetMap roads. Kinds are invented.", "rows": others+out}, separators=(",", ":")))
print(len(out), "pieces")
