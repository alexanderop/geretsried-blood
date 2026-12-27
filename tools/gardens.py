"""Places hedges and fences along residential streets, where the aerial shows a garden, and things in the gardens.
Run after crop.py for one tile, east and south of the Rathaus square:
python3 tools/gardens.py 1 0 && python3 crop.py. Needs Pillow."""
import json, math, struct, sys
from pathlib import Path
from PIL import Image

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names, R
from survey.shapes import heading, segment_gap
TILE, KIND = names["tile"], {name: k for k, name in enumerate(names["gardens"])}
# Metres of street per garden, and between two pieces of hedge or fence.
PLOT, PIECE = 17, 1.12

def records(tile): return list(struct.iter_unpack("<10f", (root/tile["data"]).read_bytes()))
def on_the_ground(rows):
    """Where the walls of the houses meet the ground."""
    return [((r[1+3*k], r[3+3*k]), (r[1+3*((k+1)%3)], r[3+3*((k+1)%3)])) for r in rows if r[0] >= R.wall for k in range(3) if r[2+3*k] < .3 and r[2+3*((k+1)%3)] < .3]
def gap(p, a, b):
    return math.dist(p, a) if math.dist(a, b) < .01 else segment_gap(p, a, b)
def chance(*k): return math.modf(abs(math.sin(k[0]*12.9898+k[1]*78.233+(k[2] if len(k) > 2 else 0)*37.719)*43758.5453))[0]
def row(x, z, u, v, kind):
    """One entry of the file, in metres of the town snapshot."""
    return [round(x+54, 1), round(253-z, 1), round(math.degrees(math.atan2(v, u))), kind]

class Yard:
    """One tile with everything that a garden has to respect."""
    def __init__(self, column, row):
        self.at, self.x, self.z = [column, row], TILE*column, TILE*row
        tiles = json.loads((root/"tiles.json").read_text())
        tile = next(t for t in tiles if t["at"] == self.at)
        self.rows = rows = records(tile)
        of = lambda *kinds: [r for r in rows if r[0] in kinds]
        self.roads = [(r[1:3], r[3:5], r[5]) for r in of(R.road)]
        self.paths = [(r[1:3], r[3:5], r[5]) for r in of(R.path)]
        # Doors with the way out of them. Garages count for all but dustbins.
        self.doors = [(r[1:3], r[3:5]) for r in of(R.front_door)]
        self.gates = [(r[1:3], r[3:5]) for r in of(R.front_door, R.garage_door)]
        self.cars, self.trees = [r[1:3] for r in of(R.parked_car)], [r[1:3] for r in of(R.tree)]
        self.feet = on_the_ground(rows)
        # Gardens lie beside houses, which may stand across the border.
        near = [t for t in tiles if max(abs(t["at"][0]-column), abs(t["at"][1]-row)) <= 1]
        self.walled = [f for t in near for f in on_the_ground(records(t)) if max(abs(f[0][0]-self.x), abs(f[0][1]-self.z)) < TILE/2+names["beside_house"]+20]
        self.photo = Image.open(root/tile["photo"]).convert("RGB").resize((TILE, TILE), Image.BOX)
        self.ground = Image.open(root/tile["ground"]).convert("RGB").getchannel(0).resize((TILE*2, TILE*2), Image.BOX)
    def here(self, x, z):
        """Is a point on this tile, and clear of the outer edge of the map?"""
        return max(abs(x-self.x), abs(z-self.z)) <= TILE/2 and all([round((x+a)/TILE), round((z+b)/TILE)] in names["tiles"] for a in (-4,4) for b in (-4,4))
    def lush(self, x, z):
        r, g, b = self.photo.getpixel((min(TILE-1, max(0, int(x-self.x+TILE/2))), min(TILE-1, max(0, int(z-self.z+TILE/2)))))
        return g > r*1.02 and g > b*1.06
    def lawn(self, x, z, reach=0):
        """Is everything within reach of a point mown?"""
        points = [(x, z)]+[(x+reach*math.cos(k), z+reach*math.sin(k)) for k in range(6) if reach]
        cells = [((a-self.x+TILE/2)*2, (b-self.z+TILE/2)*2) for a, b in points]
        return all(0 <= a < TILE*2 and 0 <= b < TILE*2 and self.ground.getpixel((int(a), int(b))) > 215 for a, b in cells)
    def beside_house(self, p): return any(gap(p, *f) < names["beside_house"] for f in self.walled)
    def in_the_way(self, p):
        """Is a street, path, house, door or car too close for a hedge?"""
        return any(gap(p, a, b) < half+1.5 for a, b, half in self.roads if half) or any(gap(p, a, b) < half+.8 for a, b, half in self.paths) \
            or any(gap(p, *f) < 1.3 for f in self.feet) or any(gap(p, q, (q[0]+f[0]*9, q[1]+f[1]*9)) < 1.9 for q, f in self.gates) or any(math.dist(p, c) < 3 for c in self.cars)

def boundary(plot, line):
    """Hedge, timber pickets or mesh fence, by garden. Some stay open."""
    pick = (plot*0.618034+line*0.377) % 1
    return KIND["hedge"] if pick < .55 else KIND["pickets"] if pick < .75 else KIND["mesh"] if pick < .9 else None

def hedges_and_fences(yard):
    found, seen = [], []
    for r in yard.rows:
        if r[0] != R.road or r[6] != 2 or r[5] <= 1.9: continue
        a, start, line, o = r[1:3], r[7], r[9], r[5]+2.35
        u, v, length = heading(a, r[3:5])
        for side in (-1, 1):
            for k in range(math.ceil(length/PIECE-.5)):
                t = (k+.5)*PIECE
                kind = boundary(int((start+t)/PLOT)*2+side, line)
                # Every garden has a gate, and pieces of fence are twice as long as those of a hedge.
                if kind is None or (start+t) % PLOT < 2.6 or kind and not k % 2: continue
                p = (a[0]+u*t-v*o*side, a[1]+v*t+u*o*side)
                if not yard.here(*p) or sum(yard.lush(p[0]-v*q*side, p[1]+u*q*side) for q in (1,2,3,4.5,6)) < 2: continue
                if yard.in_the_way(p) or any(math.dist(p, q) < (.9 if not kind else 1.8) for q in seen) or not yard.beside_house(p): continue
                seen.append(p)
                found.append(row(*p, u, v, kind))
    # A single leftover piece of fence looks like litter.
    return [q for q in found if sum(q[3] == o[3] and math.dist(q[:2], o[:2]) < 2.6 for o in found) > 1]

# Things in the gardens. Where they stand follows the ground map, what stands there is invented.
# planted holds what is there already, and each step adds its own.
def shrubs(yard, planted):
    """Bushes in groups along the walls, but not in front of doors."""
    for a, b in yard.feet:
        if math.dist(a, b) < 3: continue
        u, v, length = heading(a, b)
        for side in (-1, 1):
            for k in range(int(length/1.35)):
                t = (k+.5)*1.35+.4*(chance(a[0], k)-.5)
                o = 1.15+.35*chance(b[1], k)
                x, z = a[0]+u*t-v*o*side, a[1]+v*t+u*o*side
                if chance(round(x/6), round(z/6)) > .5 or chance(x, z) > .8 or not yard.lawn(x, z): continue
                if any(math.dist((x, z), q) < 1 for q in planted) or any(math.dist((x, z), (q[0]+f[0]*1.5, q[1]+f[1]*1.5)) < 2.6 for q, f in yard.gates): continue
                planted.append((x, z))
                yield row(x, z, math.cos(x*9), math.sin(x*9), KIND["shrub"])

def dustbins(yard, planted):
    """Beside every second front door."""
    for (x, z), (fx, fz) in yard.doors:
        if chance(x, z) > .5: continue
        x, z = x+fz*3+fx*.75, z-fx*3+fz*.75
        if any(gap((x, z), *f) < .5 for f in yard.feet) or any(math.dist((x, z), q) < 1.6 for q in planted): continue
        planted.append((x, z))
        yield row(x, z, fz, -fx, KIND["bins"])

def lines_and_tables(yard, planted):
    """One clothes line or table per garden, on open lawn near a house."""
    grid = range(-TILE//2+6, TILE//2-6, 13)
    for gx, gz in ((gx, gz) for gx in grid for gz in grid):
        x, z = yard.x+gx+6*chance(gx, gz), yard.z+gz+6*chance(gz, gx, 1)
        if chance(gx, gz, 2) > .62 or not yard.lawn(x, z, 2.4): continue
        near = min((gap((x, z), *f) for f in yard.feet), default=99)
        if not 3 < near < 13 or any(math.dist((x, z), q) < 2.5 for q in [*yard.trees, *planted, *yard.cars]) or any(gap((x, z), a, b) < half+5 for a, b, half in yard.roads): continue
        planted.append((x, z))
        yield row(x, z, math.cos(gx), math.sin(gx), KIND["laundry" if chance(gx, gz, 3) < .45 else "table"])

def write(yard, found):
    file = root/"src/data/towns/geretsried-gardens.json"
    # Rows of the other tiles stay as they are.
    others = [q for q in json.loads(file.read_text())["rows"] if max(abs(q[0]-54-yard.x), abs(253-q[1]-yard.z)) > TILE/2]
    file.write_text(json.dumps({"source": "Derived from DOP20 (Bayerische Vermessungsverwaltung, CC BY 4.0) and OpenStreetMap roads. Kinds are invented.", "rows": others+found}, separators=(",", ":")))
    print(len(found), "pieces")

if __name__ == "__main__":
    yard, planted = Yard(*(map(int, sys.argv[1:3]) if len(sys.argv) > 2 else (0, 0))), []
    write(yard, [*hedges_and_fences(yard), *shrubs(yard, planted), *dustbins(yard, planted), *lines_and_tables(yard, planted)])
