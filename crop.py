"""Offline crop of Geretsried's survey into fixed-size records for Wasm, one file per map tile."""
from pathlib import Path
import json, struct, math
from itertools import accumulate, product
from html import escape
from types import SimpleNamespace
from names import names
from land import meta, read, unit, local, rings, inside, triangles
import places

root = Path(__file__).parent
source = root / "src/data/towns"
atlas = json.loads((source / "geretsried.json").read_text())
hall = next(p for p in atlas["places"] if p["id"] == "rathaus-geretsried")
trades = {"Bank", "Museum", "Post office", "Restaurant", "Takeaway", "Café", "Supermarket", "Bakery", "Convenience store",
          "Drugstore", "Pharmacy", "Optician", "Clothes shop", "Jeweller", "Department store", "Tobacconist", "Bookshop",
          "Hairdresser", "Beauty salon", "Ice cream", "Funeral director"}
shops = [p for p in atlas["places"] if p["kind"] in trades and "building" in p]
# Tiles are counted east and south from the Rathaus square. The first is the
# reference district with its hand-built details. tools/tile.py fetches the data for a new one.
TILE, TILES = names["tile"], [tuple(at) for at in names["tiles"]]
HALF = TILE/2
R = SimpleNamespace(**names["records"])
ox = oz = 0
home = True

# Ground heights: the survey has one every 20 m, stored as the step from the western neighbour. tools/rim.py adds a strip
# around it, because some tiles reach beyond.
# heights.bin holds those of the map as numbers above the Rathaus square, from the north-west corner.
STEP, wide, deep = meta["step"], meta["columns"], meta["rows"]
rim = json.loads((source / "geretsried-rim.json").read_text())
WIDE, DEEP = wide+rim["west"]+rim["east"], deep+rim["north"]+rim["south"]
columns, rows = [[at[k] for at in TILES] for k in (0,1)]
FIRST_X, FIRST_Z = -(wide-1)*STEP/2-54-rim["west"]*STEP, 253-(deep-1)*STEP/2-rim["north"]*STEP
first, last = [[edge(k)*TILE+side*(HALF+STEP) for k in (columns, rows)] for edge, side in ((min,-1), (max,1))]
left, top = math.floor((first[0]-FIRST_X)/STEP), math.floor((first[1]-FIRST_Z)/STEP)
right, bottom = math.ceil((last[0]-FIRST_X)/STEP), math.ceil((last[1]-FIRST_Z)/STEP)
if left < 0 or top < 0 or right >= WIDE or bottom >= DEEP: raise ValueError("A tile lies beyond the known ground, see tools/rim.py")
steps = [v for v, in read("heights", 1)]
# From south to north.
survey = [list(accumulate(steps[j*wide:(j+1)*wide])) for j in range(deep)]
for j, more in enumerate(rim["rows"]):
    if len(more) < WIDE: more[rim["west"]:rim["west"]] = survey[j-rim["south"]]
heights = [[rim["rows"][DEEP-1-j][i]/10 for i in range(left, right+1)] for j in range(top, bottom+1)]
WEST, NORTH = FIRST_X+left*STEP, FIRST_Z+top*STEP
def ground_at(x, z):
    """Height of the ground, on the same two triangles per cell as height() in engine/relief.blood."""
    s, t = min(max((x-WEST)/STEP, 0), right-left), min(max((z-NORTH)/STEP, 0), bottom-top)
    i, j = min(int(s), right-left-1), min(int(t), bottom-top-1)
    s, t = s-i, t-j
    a, b, c, d = heights[j][i], heights[j][i+1], heights[j+1][i], heights[j+1][i+1]
    return a+s*(b-a)+t*(d-b) if s > t else a+t*(c-a)+s*(d-c)
# The survey flight saw the new centre as a building site, with a pit 3 m deep and a heap of soil.
# There, and under the Rathaus, the ground runs evenly between the heights around it.
levelled = [(i, j) for j in range(len(heights)) for i in range(len(heights[0])) for x, z in [(WEST+i*STEP, NORTH+j*STEP)]
            if any(a <= x <= c and b <= z <= d for a, b, c, d in names["levelled"])]
for _ in range(400):
    for i, j in levelled: heights[j][i] = (heights[j][i-1]+heights[j][i+1]+heights[j-1][i]+heights[j+1][i])/4
square = ground_at(18.6, 10.3)
heights = [[h-square for h in row] for row in heights]
flat = [h for row in heights for h in row]
(root/"heights.bin").write_bytes(struct.pack(f"<{6+len(flat)}f", WEST, NORTH, STEP, len(heights[0]), min(flat), max(flat), *flat))

data = bytearray()
roofs, crowns, fronts, signs, floor_now = [], [], {}, {}, 0
def emit(*values):
    global floor_now
    # places.py looks past roofs and trees.
    if values[0] == R.floor: floor_now = values[1]
    if int(values[0]) == R.roof: roofs.append((floor_now, values[1:10]))
    if values[0] == R.tree: crowns.append(values[1:4])
    data.extend(struct.pack("<10f", *values, *([0]*(10-len(values)))))

def hang(kind, x, z, *rest):
    """Emit something that is fixed to a wall, if it stands on this tile or reaches onto it."""
    if away(x, z) < HALF+3: emit(kind, x, z, *rest)

def stand(floor):
    """Everything on a building that follows is measured from this height, its ground floor."""
    emit(R.floor, floor)

def upright(face):
    """Horizontal normal and size of a wall triangle, or None for roofs."""
    ax, ay, az = (face[k+3]-face[k] for k in range(3))
    bx, by, bz = (face[k+6]-face[k] for k in range(3))
    x, y, z = ay*bz-az*by, az*bx-ax*bz, ax*by-ay*bx
    flat = math.hypot(x, z)
    if flat > 1e-4 and abs(y) < .35*flat: return math.atan2(x, z) % math.pi, flat
    # Slivers have unreliable normals. Seen from above a wall has almost no depth.
    edges = [(face[(k+3)%9]-face[k], face[(k+5)%9]-face[k+2]) for k in (0,3,6)]
    dx, dz = max(edges, key=lambda e: math.hypot(*e))
    span = math.hypot(dx, dz)
    if span > .05 and abs(y)/span < .3: return math.atan2(-dz, dx) % math.pi, 0
    return None

def turned(a, b):
    return abs((a-b+math.pi/2) % math.pi - math.pi/2)

def crosses(a, b, reach):
    """Does a line come within reach of the tile centre, measured along the axes?"""
    low, high = 0, 1
    for start, step in ((a[0]-ox, b[0]-a[0]), (a[1]-oz, b[1]-a[1])):
        if step == 0:
            if abs(start) >= reach: return False
        else:
            enter, leave = sorted(((-reach-start)/step, (reach-start)/step))
            low, high = max(low, enter), min(high, leave)
    return low < high

def tag(faces, seed):
    """Give near-parallel walls of one building the same direction, so window rows
    continue across survey triangles. Packed as wall record + step + fraction for city.vert."""
    found = [(f, upright(f)) for f in faces]
    axes = []
    for angle, size in sorted((w for _, w in found if w), key=lambda w: -w[1]):
        if all(turned(angle, a) > .14 for a in axes): axes.append(angle)
    for f, w in found:
        if w is None: yield R.roof+seed, f; continue
        axis = min(axes, key=lambda a: turned(w[0], a))
        # The fraction is a multiple of 1/1024, exact in float32 up to 8192.
        yield R.wall+round(axis/math.pi*2000)+min(int(seed*1024), 1018)/1024, f

def chimneys(faces, seed):
    """One or two chimneys on the ridge of a pitched roof."""
    ridge = max(((f[k:k+3], f[(k+3)%9:(k+3)%9+3]) for f in faces if not upright(f) for k in (0,3,6)),
                key=lambda e: (min(e[0][1], e[1][1]) > max(max(f[1::3]) for f in faces)-.4)*math.dist(e[0][::2], e[1][::2]))
    a, b = ridge
    length = math.dist(a[::2], b[::2])
    slopes = [f for f in faces if not upright(f)]
    if length < 5 or abs(a[1]-b[1]) > .5 or max(max(f[1::3])-min(f[1::3]) for f in slopes) < 1: return
    u, v = (b[0]-a[0])/length, (b[2]-a[2])/length
    for t in ((.3,.74) if length > 13 else (.32+.3*(seed%3)/2,)):
        x, z = a[0]+(b[0]-a[0])*t, a[2]+(b[2]-a[2])*t
        if away(x, z) < HALF+1: emit(R.chimney, x, max(a[1], b[1])-.15, z, u, v)

def limit(axis, sign):
    """Distance from the tile centre to its edge. Neighbours meet exactly."""
    x, z = round(ox/TILE), round(oz/TILE)
    return HALF if ((x+sign, z) if axis == 0 else (x, z+sign)) in TILES else HALF-.02
def away(x, z):
    """Distance from the tile centre along the farther axis."""
    return max(abs(x-ox), abs(z-oz))
def holds(x, z, margin=HALF-3):
    """Is a point on this tile? Stays clear of the outer edge, but not of a neighbour."""
    return all(sign*v < (HALF if limit(axis, sign) == HALF else margin) for axis, v in ((0,x-ox), (2,z-oz)) for sign in (1,-1))
def tile_of(x, z):
    return round(x/TILE), round(z/TILE)
def on_map(x, z):
    """Is a point on any tile, clear of the outer edge of the map?"""
    return all(tile_of(x+a, z+b) in TILES for a in (-3,3) for b in (-3,3))
def clipped(face):
    """Cut one triangle at the edge of the tile. Yields the triangles that remain."""
    ring = [tuple(face[k:k+3]) for k in (0,3,6)]
    for axis in (0,2):
        for sign in (1,-1):
            out = []
            edge = limit(axis, sign)+sign*(ox, 0, oz)[axis]
            for a, b in zip(ring, ring[1:]+ring[:1]):
                da, db = edge-sign*a[axis], edge-sign*b[axis]
                if da >= 0: out.append(a)
                if da*db < 0: out.append(tuple(p+(q-p)*da/(da-db) for p, q in zip(a, b)))
            ring = out
            if len(ring) < 3: return
    for k in range(1, len(ring)-1): yield [*ring[0], *ring[k], *ring[k+1]]

def section(faces):
    """Close the houses that the tile edge cuts through: from each cut roof edge to the ground."""
    for f in faces:
        if upright(f): continue
        for k in (0,3,6):
            a, b = f[k:k+3], f[(k+3)%9:(k+3)%9+3]
            if any(abs(sign*(a[c]-(ox, 0, oz)[c])-limit(c, sign)) < .01 and abs(a[c]-b[c]) < .001 for c in (0,2) for sign in (1,-1)) and math.dist(a, b) > .05 and max(a[1], b[1]) > .5:
                emit(R.section, *a, *b)

def covers(f, x, z):
    side = [(q[0]-p[0])*(z-p[2])-(q[2]-p[2])*(x-p[0]) for p, q in zip(f, f[1:]+f[:1])]
    # A sliver without area would cover everything.
    return abs(sum(side)) > .01 and (min(side) >= 0 or max(side) <= 0)

def footprint(i, faces):
    """A house from above: its number, the triangles of its roof and how far it reaches."""
    roof = [[f[k:k+3] for k in (0,3,6)] for f in faces if not upright(f)]
    return i, roof, [pick((p[k] for f in roof for p in f), default=0) for k in (0,2) for pick in (min,max)]

def roof_edges(faces):
    """Emit the edges where a roof meets a wall, for eaves, gables and parapets."""
    key = lambda q: tuple(round(c*20) for c in q)
    points = lambda f: [tuple(f[k:k+3]) for k in (0,3,6)]
    uprights = [points(f) for f in faces if upright(f)]
    top = {}
    for f in uprights:
        for a, b in zip(f, f[1:]+f[:1]): top[frozenset((key(a),key(b)))] = True
    slopes = [points(f) for f in faces if not upright(f)]
    # An edge between two roof triangles is a ridge or a diagonal, not an outer edge.
    shared = {}
    for f in slopes:
        for a, b in zip(f, f[1:]+f[:1]): shared[frozenset((key(a),key(b)))] = shared.get(frozenset((key(a),key(b))), 0)+1
    for f in slopes:
        for k in range(3):
            a, b, c = f[k], f[(k+1)%3], f[(k+2)%3]
            length = math.hypot(b[0]-a[0], b[2]-a[2])
            if length < .8 or min(a[1],b[1]) < 1.9 or frozenset((key(a),key(b))) not in top or shared[frozenset((key(a),key(b)))] > 1: continue
            u, v = (b[2]-a[2])/length, -(b[0]-a[0])/length
            depth = (c[0]-a[0])*u+(c[2]-a[2])*v
            if depth > 0: u, v, depth = -u, -v, -depth
            if depth > -.3: continue
            # Height of the third corner above the edge line gives the pitch.
            t = ((c[0]-a[0])*(b[0]-a[0])+(c[2]-a[2])*(b[2]-a[2]))/length**2
            pitch = (c[1]-(a[1]+(b[1]-a[1])*t))/-depth
            level = abs(b[1]-a[1]) < .12*length
            if pitch < -.05: continue
            # Survey blocks are split by internal walls: skip edges where roof continues.
            x, y, z = (a[0]+b[0])/2+u*.4, (a[1]+b[1])/2, (a[2]+b[2])/2+v*.4
            if any(covers(g, x, z) and max(p[1] for p in g) > y-.5 for g in slopes): continue
            if not crosses((a[0], a[2]), (b[0], b[2]), HALF+1): continue
            emit(R.eave, *a, *b, u, v, -1 if level and pitch < .07 else pitch if level else 0)

# Facades seen in Street View (September 2023) and satellite images. Ids are survey numbers.
# Plaster tones: 0 white, 1 cream, 2 ochre, 3 pale green, 4 orange-yellow, 5 yellow, 6 beige panels.
TONES = {5400:4, 5401:4, 5402:4, 7971:4, 7966:5, 5396:0, 5407:1, 5742:0, 5743:0, 5744:0, 5388:0, 5389:0, 6182:0, 5398:0, 5397:0,
         5735:6, 5736:6, 5738:6, 5740:6, 5737:1, 5739:1, 5741:1, 5641:2, 5483:0, 5505:1, 5486:1, 4678:0, 5672:0, 5673:0}
TONES |= {i:6 for i in (5448,5449,5451,5453,5454,5455,5456,5457,5482)}
# Own patterns in city.frag: 0 PulsG, 1 C&A block, 2 Aldi block, 3 Sparkasse, 4 its side wing,
# 5 red panels, 6 coloured strips, 7 corrugated metal, 8 the new block at Karl-Lederer-Platz 7.
STYLES = {8148:0, 8149:0, 5439:1, 8152:2, 8150:3, 8178:4, 7582:5, 5753:6, 6204:7, 9001:8, 9002:8}
def house_seed(i):
    if i in STYLES: return .705+.02*STYLES[i]
    pick = (i*0.618034) % 1
    tone = TONES.get(i, 0 if pick < .42 else 1 if pick < .78 else 2 if pick < .90 else 3)
    return .07*(tone+.05+.9*((i*0.7548777) % 1))

def outline(faces):
    """Ground-floor edges of a building as (ax, az, bx, bz, nx, nz, eaves), normals outwards."""
    found = {}
    for f in faces:
        if not upright(f): continue
        foot = [(f[k], f[k+2]) for k in (0,3,6) if f[k+1] < .3]
        if len(foot) == 2 and math.dist(*foot) > .6:
            key = tuple(sorted((round(x*10), round(z*10)) for x, z in foot))
            found[key] = max(found.get(key, (0,))[0], max(f[1::3])), foot
    slopes = [f for f in faces if not upright(f)]
    inside = lambda x, z: any(covers([f[k:k+3] for k in (0,3,6)], x, z) for f in slopes)
    for top, ((ax, az), (bx, bz)) in found.values():
        length = math.dist((ax, az), (bx, bz))
        nx, nz = (bz-az)/length, -(bx-ax)/length
        x, z = (ax+bx)/2, (az+bz)/2
        if inside(x+nx*.3, z+nz*.3): nx, nz = -nx, -nz
        if not inside(x+nx*.3, z+nz*.3): yield ax, az, bx, bz, nx, nz, top

def roof_at(x, z):
    """Height of the highest survey roof above a point, measured from the floor of that house, and the house."""
    best = 0, None
    for i, faces, *_ in standing:
        for f in faces:
            a, b, c = f[:3], f[3:6], f[6:]
            if upright(f) or not covers((a, b, c), x, z): continue
            d = (b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
            if abs(d) < 1e-6: continue
            u = ((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d
            v = ((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
            best = max(best, (u*a[1]+v*b[1]+(1-u-v)*c[1], i))
    return best

def beside_house(x, z):
    """Is a building close by? Along other streets nobody parks at the kerb."""
    reach = names["beside_house"]
    return any(roof and west-reach < x < east+reach and north-reach < z < south+reach for _, roof, (west, east, north, south) in footprints)

def toward_road(x, z):
    """Nearest point on a street as (distance, dx, dz, ux, uz, half width). Without a street, no direction is better."""
    best = 1e9, 0, 0, 0, 0, 0
    for (ax, az), (bx, bz), half in streets:
        length = math.dist((ax, az), (bx, bz))
        t = min(1, max(0, ((x-ax)*(bx-ax)+(z-az)*(bz-az))/length**2))
        qx, qz = ax+(bx-ax)*t, az+(bz-az)*t
        d = math.dist((x, z), (qx, qz))
        if d < best[0]: best = d, (qx-x)/max(d,.01), (qz-z)/max(d,.01), (bx-ax)/length, (bz-az)/length, half
    return best

def segment_gap(p, a, b):
    t = min(1, max(0, ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/math.dist(a, b)**2))
    return math.dist(p, (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))

# Drawn streets: kind, width in decimetres and points. kind&7 is 0 for main roads, 1 secondary and 2 residential
# streets, 3 drives, 4 and 5 tracks; 8 marks a bridge and 16 a one-way street.
def streets_of_town():
    points = read("roadPoints",2)
    for kind, width, n in read("roads",3): yield kind, width, [local(a*unit,b*unit) for a,b in (next(points) for _ in range(n))]
lines = list(streets_of_town())
def added():
    """Public streets that the survey lacks, mostly along the edge of the town. OpenStreetMap has them; their width is a guess."""
    known = {}
    cell = lambda p, i=0, j=0: (int(p[0]//20)+i, int(p[1]//20)+j)
    for kind, _, line in lines:
        for a, b in zip(line, line[1:]):
            for q in {cell((a[0]+(b[0]-a[0])*t/16, a[1]+(b[1]-a[1])*t/16)) for t in range(17)} if math.dist(a, b) > .1 else (): known.setdefault(q, []).append((a, b))
    lacks = lambda p: all(segment_gap(p, a, b) > 4 for i in (-1,0,1) for j in (-1,0,1) for a, b in known.get(cell(p, i, j), ()))
    looks = {"primary":(0,64), "secondary":(1,70), "tertiary":(1,70)}
    for way in json.loads((source/"geretsried-roads.json").read_text())["ways"]:
        if way["highway"] == "pedestrian" or "tunnel" in way or way.get("access") in ("private", "no"): continue
        kind, width = looks.get(way["highway"].removesuffix("_link"), (2,50))
        if way.get("lanes") == "1" or way["highway"].endswith("_link"): width = 32
        run = []
        for a, b in [*zip(way["points"], way["points"][1:]), (way["points"][-1], None)]:
            a = local(*a)
            parts = max(1, math.ceil(math.dist(a, local(*b))/5)) if b else 1
            for k in range(parts):
                p, q = [(a[0]+(local(*b)[0]-a[0])*t/parts, a[1]+(local(*b)[1]-a[1])*t/parts) for t in (k, k+1)] if b else (a, None)
                here = q is not None and lacks(((p[0]+q[0])/2, (p[1]+q[1])/2))
                if here and (not run or k == 0): run.append(p)
                if not here and run:
                    run.append(p)
                    if sum(map(math.dist, run, run[1:])) > 15: yield kind, width, run
                    run = []
lines += added()

def signals():
    """Traffic lights at junctions other than the hand-made one: a head to the right of every lane that has to stop.
    OpenStreetMap says where there are signals. The posts and the plan with two phases are invented."""
    town = json.loads((source/"geretsried-roads.json").read_text())
    drawn = []
    for kind, width, line in lines:
        if kind&7 < 3: drawn += [(a, b, width/20) for a, b in zip(line, line[1:]) if math.dist(a, b) > .1]
    def half(p):
        return min(drawn, key=lambda s: segment_gap(p, s[0], s[1]))[2]
    # Every way out of a node as a unit vector, with the rank of its street.
    ranks = {"primary":5, "secondary":4, "tertiary":3}
    arms, at = {}, {}
    for way in town["ways"]:
        line = [local(*q) for q in way["points"]]
        rank = ranks.get(way["highway"], 1)
        for k, node in enumerate(way["nodes"]):
            at[node] = line[k]
            for j in (k-1, k+1):
                if 0 <= j < len(line) and math.dist(line[j], line[k]) > .1:
                    d = math.dist(line[j], line[k])
                    # May traffic come in along this arm?
                    enters = way.get("oneway") != "yes" or j < k
                    arms.setdefault(node, []).append(((line[j][0]-line[k][0])/d, (line[j][1]-line[k][1])/d, rank, enters, j < k))
    lights = [(sign, at[sign["osm"]]) for sign in town["signs"] if sign["kind"] == "traffic_signals" and sign["osm"] in at]
    lights = [q for q in lights if math.dist(q[1], (8, 68)) > 40]
    for sign, p in lights:
        around = [arm for other, q in lights if math.dist(p, q) < 60 for arm in arms[other["osm"]]]
        main = max(around, key=lambda a: a[2])
        crossing = len(arms[sign["osm"]]) > 2
        for u, v, rank, enters, before in arms[sign["osm"]]:
            if not enters or not crossing and sign["direction"] in ("forward", "backward") and before != (sign["direction"] == "forward"): continue
            back = max(half((p[0]+a*9, p[1]+b*9)) for a, b, *_ in arms[sign["osm"]] if abs(a*u+b*v) < .8)+3.4 if crossing else 0
            x, z = p[0]+u*back, p[1]+v*back
            side = half((x, z))+.7
            # The driver comes along the arm towards the node: to the right is the left of the way out.
            yield x+v*side, z-u*side, u, v, 0 if abs(u*main[0]+v*main[1]) > .7 else 1, side-.7
posts = list(signals())

# Every building once: its corners, the corner numbers of its triangles and how far it reaches.
def town():
    corners, indices = read("buildingVertices",3), read("buildingIndices",1)
    for (nv,nt), (x,y,z) in zip(read("buildingCounts",2), read("buildingOrigins",3)):
        pts = [(*local((x+a)*unit,(y+b)*unit),c*unit) for a,b,c in (next(corners) for _ in range(nv))]
        steps = list(accumulate(next(indices)[0] for _ in range(nt*3)))
        yield pts, steps, [f(p[k] for p in pts) for k in (0,1) for f in (min,max)]
buildings = list(town())
# The survey counts road bridges as buildings. Their walls would close the road.
spans = [((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)) for kind, _, line in lines if kind&8 and kind&7 < 3 for a, b in zip(line, line[1:]) for t in (.25,.5,.75)]
def bridge(pts, steps, reach):
    if max(p[2] for p in pts)-min(p[2] for p in pts) > 8: return False
    west, east, north, south = reach
    faces = [[(pts[i][0], 0, pts[i][1]) for i in steps[k:k+3]] for k in range(0, len(steps), 3)]
    return any(west < x < east and north < z < south and any(covers(f, x, z) for f in faces) for x, z in spans)

manifest = []
# The colours of the ground while its photo is on the way, from tools/far.py.
looks = {tuple(t["at"]): t["look"] for t in json.loads((root/"tiles.json").read_text()) if "look" in t} if (root/"tiles.json").exists() else {}
for column, row in TILES:
    ox, oz, home = column*TILE, row*TILE, (column,row) == (0,0)
    data, cells = bytearray(), []
    walls = {p["building"]: [] for p in shops}
    houses = trees = roads = 0
    standing, footprints, streets, ground_floor = [], [], [], {}
    hall_found = False
    for i, (pts, steps, (west, east, north, south)) in enumerate(buildings):
        if max(west-ox, ox-east, north-oz, oz-south) > HALF+30: continue
        if bridge(pts, steps, (west, east, north, south)): continue
        nv = len(pts)
        # A building across a tile border is cut there and continues on the neighbour. Both tiles
        # look at the whole building, so that its windows, eaves, doors and balconies match.
        use = min(away(a,b) for a,b,_ in pts) < HALF-3 or any(holds(a,b) for a,b,_ in pts)
        cut = use and any(away(a,b) > HALF-.02 for a,b,_ in pts)
        near = use or min(away(a,b) for a,b,_ in pts) < HALF+30
        owner = tile_of(sum(p[0] for p in pts)/nv, sum(p[1] for p in pts)/nv)
        low = min(p[2] for p in pts) + 2
        # A house stands level. On a slope it is dug in a little, and its walls reach down on the other side.
        soil = [ground_at(a,b) for a,b,_ in pts] if near else [0]
        floor = 0 if i == hall["building"] else max(sum(soil)/len(soil), max(soil)-.35)
        if near and i != hall["building"]:
            # The ground can be higher between two corners of a long wall than at both.
            for k in range(0, len(steps), 3):
                foot = [q for q in (pts[steps[k+j]] for j in range(3)) if q[2] < low+.3]
                if len(foot) == 2: floor = max(floor, *(ground_at(*(a+(b-a)*t for a, b in zip(foot[0][:2], foot[1][:2])))-.5 for t in (.25,.5,.75)))
        # And lower.
        span = [(min(axis), max(axis)) for axis in list(zip(*pts))[:2]]
        deepest = min(-2, min(ground_at(*(a+(b-a)*t/8 for (a, b), t in zip(span, at))) for at in product(range(9), repeat=2))-floor-.5) if near else -2
        houses += use
        faces = []
        if i == hall["building"]:
            # The clock shader is fitted to this surveyed tower face in district coordinates.
            hall_found = use and any(math.hypot(a-19.6, b-8.6) < 0.6 for a,b,_ in pts)
        for k in range(0, len(steps), 3):
            face = []
            for j in range(3):
                a,b,c = pts[steps[k+j]]
                face.extend((a,c-low if c-low > -1.9 else deepest,b))
            if use and i in walls:
                # Ground-floor wall edges, for hanging shop signs.
                foot = [(face[j], face[j+2]) for j in (0,3,6) if face[j+1] < 0.3]
                if len(foot) == 2 and math.dist(*foot) > 2 and max(face[1::3]) > 2.4: walls[i].append(foot)
            if near: faces.append(face)
        # Garages, sheds and ramp walls below 3.4 m stay plain (.96), houses use up to .95.
        height = max(p[2] for p in pts) - low
        if home and use and height > 11 and sum(p[0] for p in pts) > 30*len(pts) and sum(p[1] for p in pts) < -185*len(pts): TONES[i] = 0
        seed = .99999 if i==hall["building"] else house_seed(i) if i in STYLES else .965 if height < 3.4 else house_seed(i)
        if near: footprints.append(footprint(i, faces))
        if not use: continue
        stand(floor)
        for m, face in tag(faces, seed):
            # Joints between survey blocks show as slim walls on top of roofs: keep them plain.
            low_edge = min(face[1::3])
            if m >= R.wall and low_edge > 4 and max(face[1::3])-low_edge < .9 and i != hall["building"]: m = int(m)+int(.973*1024)/1024
            for piece in clipped(face) if cut else [face]: emit(m, *piece)
        if i != hall["building"] and height > 2.2: roof_edges(faces)
        if cut: section([piece for face in faces for piece in clipped(face)])
        standing.append((i, faces, height, owner))
        ground_floor[i] = floor
        if 4.5 < height < 16 and seed < .70: chimneys(faces, i)
    # Karl-Lederer-Platz 7 was finished after the survey. The front block has the outline mapped in
    # OpenStreetMap, the one behind follows Google's satellite image. Heights are estimates.
    for i, height, ring in ((9001, 12.9, [(63.3,-63.4),(56.1,-50.7),(46.9,-56.0),(54.2,-68.7)]), (9002, 9.8, [(44.6,-70.2),(38.4,-59.4),(26.6,-66.2),(32.8,-77.0)])) if home else ():
        faces = []
        for (ax, az), (bx, bz) in zip(ring, ring[1:]+ring[:1]):
            faces += [[ax,-1,az, bx,-1,bz, bx,height,bz], [bx,height,bz, ax,height,az, ax,-1,az]]
        a, b, c, d = ([x, height, z] for x, z in ring)
        faces += [a+b+c, c+d+a]
        ground_floor[i] = sum(ground_at(*q) for q in ring)/4
        stand(ground_floor[i])
        for m, face in tag(faces, house_seed(i)): emit(m, *face)
        roof_edges(faces)
        standing.append((i, faces, height, (0,0)))
        footprints.append(footprint(i, faces))
        houses += 1
    for i in {p.get("building") for p in atlas["places"]}.intersection(ground_floor):
        fronts[i] = list(outline(next(faces for k, faces, *_ in standing if k == i)))
    carriageways = []
    for i, (kind, width, path) in enumerate(lines):
        # Martin-Luther-Weg is about 5 m wide on the aerial, the survey class says less.
        if any(math.dist(q, (104.4, 26.2)) < 2 for q in path): width = max(width, 50)
        total = sum(map(math.dist,path,path[1:]))
        start = 0
        for a,b in zip(path,path[1:]):
            length = math.dist(a,b)
            # Houses near the border look at streets on both sides of it.
            if length > .1 and kind&7 in (1,2) and crosses(a, b, HALF+100): streets.append((a, b, width/20))
            if length > .1 and crosses(a, b, 240):
                emit(R.road, *a,*b,width/20,kind&7,start,total,i)
                if kind&7 < 3: carriageways.append((a, b, width/20))
                roads += 1
            start += length
    # Foot and cycle paths. Surface 0 asphalt, 1 slabs or concrete, 2 gravel.
    for path in json.loads((source/"geretsried-paths.json").read_text())["paths"]:
        line = [local(*q) for q in path["points"]]
        surface = {"asphalt":0, "concrete":1, "paving_stones":1, "sett":1}.get(path["surface"], 0 if path["bicycle"] == "designated" else 2)
        if path["highway"] == "steps": surface = 1
        if path["highway"] == "path" and path["surface"] == "ground": surface = 2
        half = 1.3 if path["bicycle"] == "designated" else 1.5 if path["highway"] == "track" else .95
        for a, b in zip(line, line[1:]):
            if math.dist(a, b) > .2 and crosses(a, b, HALF+5):
                emit(R.path, *a, *b, half, surface)
                carriageways.append((a, b, half-.5))
    for corners in triangles("water", ox-HALF, oz-HALF, ox+HALF, oz+HALF, (WEST, NORTH), STEP): emit(R.water, *corners)
    shores = [(a, b) for ring in rings("water") for a, b in zip(ring, ring[1:]+ring[:1]) if a != b and crosses(a, b, HALF+20)]
    def ashore(x, z):
        """A trunk in a brook is moved to its bank. None if it stands far out in the water."""
        if not inside("water", x, z): return x, z
        a, b = min(shores, key=lambda e: segment_gap((x, z), *e), default=((1e9,0), (2e9,0)))
        gap, length = segment_gap((x, z), a, b), math.dist(a, b)
        u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
        step = math.copysign(gap+.8, (x-a[0])*v-(z-a[1])*u)
        return (x-v*step, z+u*step) if gap < 6 else None
    def beside_road(x, z):
        """The survey saw crowns. A trunk in the middle of a street or path is moved to its edge."""
        for a, b, half in carriageways:
            if segment_gap((x, z), a, b) > half+.7: continue
            length = math.dist(a, b)
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            off = (x-a[0])*-v+(z-a[1])*u
            step = math.copysign(half+1, off)-off
            x, z = x-v*step, z+u*step
        return x, z
    forest = read("trees",4)
    for col,line,n in read("treeChunks",3):
        for _ in range(n):
            a,b,h,_ = next(forest)
            x,z = local(col*meta["chunk"]+a-(meta["columns"]-1)*meta["step"]/2,
                        line*meta["chunk"]+b-(meta["rows"]-1)*meta["step"]/2)
            if away(x, z) > HALF+9: continue
            spot = ashore(*beside_road(x, z))
            if spot is None: continue
            x, z = spot
            if holds(x, z) and not any(covers([f[:3],f[3:6],f[6:]], x, z) for i, faces, *_ in standing if i > 9000 for f in faces if not upright(f)):
                # Scots pines stand between the B11 and the service road (Street View, September 2023).
                along, off = (x-30)*.817+(z-70)*.577, (x-30)*.577-(z-70)*.817
                pine = 18 < along < 125 and 3 < off < 24
                emit(R.tree, x,z,max(h&63,17) if pine else h&63,2 if pine else h>>6)
                trees += 1
    # Trees around the square that the survey misses because they were planted later.
    details = json.loads((source/"geretsried-details.json").read_text())
    planted = [(x, z) for x, z in (struct.unpack_from("<3f", data, k)[1:] for k in range(0, len(data), 40) if struct.unpack_from("<f", data, k)[0] == R.tree)]
    for q in details["trees"] if home else ():
        x, z = local(*q)
        if all(math.dist((x, z), t) > 3 for t in planted) and roof_at(x, z)[0] == 0: emit(R.tree, x, z, 6.5, 0); trees += 1

    # Doors, garage doors and balconies hang on the surveyed walls.
    def free(x, z, own):
        return on_map(x, z) and not any(i != own and west <= x <= east and north <= z <= south and any(covers(f, x, z) for f in roof)
                                        for i, roof, (west, east, north, south) in footprints)
    RAILS = {5400:0, 5401:0, 5402:0, 7971:0, 5735:0, 5736:0, 5738:0, 5740:0, 5737:0, 5739:0, 5741:0, 5505:1, 5486:1, 5672:0, 5673:0, 5398:2, 5397:2, 5641:2, 5645:2}
    for i, faces, height, owner in standing:
        walls_out = list(outline(faces))
        if not walls_out or i == hall["building"] or i in STYLES and i != 6204: continue
        size = lambda w: math.dist(w[:2], w[2:4])
        middle = lambda w: ((w[0]+w[2])/2, (w[1]+w[3])/2)
        open_walls = [w for w in walls_out if size(w) > 2.4 and free(middle(w)[0]+w[4]*1.5, middle(w)[1]+w[5]*1.5, i)]
        if not open_walls: continue
        facing = lambda w: toward_road(*middle(w))
        stand(ground_floor[i])
        if height < 5.2:
            # A garage opens to the side with a drive: short and close to a street.
            w = min(open_walls, key=lambda w: facing(w)[0]*1.0+size(w)*.4-4*max(0, facing(w)[1]*w[4]+facing(w)[2]*w[5]))
            doors = max(1, min(4, round(size(w)/3.1)))
            for k in range(doors):
                t = (k+.5)/doors
                hang(R.garage_door, w[0]+(w[2]-w[0])*t, w[1]+(w[3]-w[1])*t, w[4], w[5], min(2.5, size(w)/doors-.35), i%4)
            continue
        if height > 16: continue
        # The front door sits in the long wall that looks at the street.
        w = max(open_walls, key=lambda w: size(w)*(1.2+facing(w)[1]*w[4]+facing(w)[2]*w[5]))
        # Window columns are 3.15 m apart across the whole town: put the door between two of them.
        ax = (w[2]-w[0])/size(w), (w[3]-w[1])/size(w)
        x, z = middle(w)
        s = x*ax[0]+z*ax[1]
        shift = round(s/3.15)*3.15-s
        x, z = x+ax[0]*shift, z+ax[1]*shift
        panels = TONES.get(i) == 6 and i < 5700
        hang(R.front_door, x, z, w[4], w[5], 1 if panels else 0, i%5)
        if panels: hang(R.balcony, x, z, w[4], w[5], 3.0, 3.35, 2)
        # New tiles: blocks of flats get balconies by rule, not from photographs. Schools and halls cover more ground.
        ground = sum(abs((f[3]-f[0])*(f[8]-f[2])-(f[5]-f[2])*(f[6]-f[0]))/2 for f in faces if not upright(f))
        rails = RAILS.get(i, i%3 if owner != (0,0) and ground < 1000 and height > 8.5 and max(map(size, open_walls)) > 13 else None)
        if rails is not None:
            # Loggias and balconies are on the sunny side.
            sunny = [q for q in open_walls if size(q) > 6]
            q = max(sunny or open_walls, key=lambda q: size(q)*(1+q[4]*-.35+q[5]*.75))
            floors = max(1, int((q[6]-.6)/3.12)-(0 if q[6] > 5 else 1))
            count = max(1, round(size(q)/7.2))
            for k in range(count):
                t = (k+.5)/count
                for floor in range(1, floors+1):
                    if floor*3.12+2.2 < q[6]+.8: hang(R.balcony, q[0]+(q[2]-q[0])*t, q[1]+(q[3]-q[1])*t, q[4], q[5], 3.4, floor*3.12+.22, rails)
    # The gabled row on Egerlandstraße has blue balconies on every floor.
    for i, faces, height, _ in standing if home else ():
        c = [sum(f[k] for f in faces)/len(faces) for k in (0,2)]
        if not (height > 11 and c[0] > 30 and c[1] < -185): continue
        stand(ground_floor[i])
        for w in outline(faces):
            n = int(math.dist(w[:2], w[2:4])/5.2)
            if w[4]*-.61+w[5]*.79 < .8 or not free((w[0]+w[2])/2+w[4]*2, (w[1]+w[3])/2+w[5]*2, i): continue
            for k in range(n):
                for floor in range(1, int((w[6]-1)/3.12)+1):
                    t = (k+.5)/n
                    hang(R.balcony, w[0]+(w[2]-w[0])*t, w[1]+(w[3]-w[1])*t, w[4], w[5], 3.6, floor*3.12+.22, 3)

    for x, z, *rest in posts:
        if tile_of(x, z) == (column, row): emit(R.signal, x, z, *rest)
    # Street furniture, parked cars and solar rows (geretsried-details.json).
    for item in details["street"] if home else ():
        x, z = local(*item["at"])
        d, fx, fz, ux, uz, _ = toward_road(x, z)
        emit(R.item, x, z, names["items"].index(item["kind"]), fx, fz, item.get("size", 0))
    for k, (a, b, turn) in enumerate(details["cars"] if home else ()):
        x, z = local(a, b)
        d, fx, fz, ux, uz, _ = toward_road(x, z)
        # Traffic keeps to the middle of these streets, so stand well over at the kerb.
        if turn is None and d < 3.4: x, z = x-fx*(3.4-d), z-fz*(3.4-d)
        if turn is None and fx*uz-fz*ux > 0: ux, uz = -ux, -uz
        if turn is not None: ux, uz = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        if holds(x, z) and free(x, z, None): emit(R.parked_car, x, z, ux, uz, k*7+3, turn is None)
    if not home:
        # Occupancy is invented: about every third plot has a car at the kerb, on one side of the street.
        drives = [struct.unpack_from("<3f", data, k)[1:] for k in range(0, len(data), 40) if struct.unpack_from("<f", data, k)[0] == R.garage_door]
        kerb = [r[1:] for r in (struct.unpack_from("<10f", data, k) for k in range(0, len(data), 40)) if r[0] == R.road]
        ways = [r[1:] for r in (struct.unpack_from("<10f", data, k) for k in range(0, len(data), 40)) if r[0] == R.path]
        def apart(x, z, r):
            t = min(1, max(0, ((x-r[0])*(r[2]-r[0])+(z-r[1])*(r[3]-r[1]))/max(.01, math.dist(r[:2], r[2:4])**2)))
            return math.dist((x, z), (r[0]+(r[2]-r[0])*t, r[1]+(r[3]-r[1])*t))
        for r in kerb:
            if r[5] not in (1,2) or r[4] < 2.6: continue
            length = math.dist(r[:2], r[2:4])
            ux, uz = (r[2]-r[0])/length, (r[3]-r[1])/length
            side = 1 if r[8]%2 else -1
            for k in range(int(r[6]//6.5)+1, int((r[6]+length)//6.5)+1):
                t = k*6.5-r[6]
                if (k*.618034+r[8]*.377)%1 > .36 or t < 3 or t > length-3: continue
                o = r[4]+.75
                x, z = r[0]+ux*t-uz*o*side, r[1]+uz*t+ux*o*side
                others = [q for q in kerb if q[8] != r[8] and q[4] > 1]
                if not holds(x, z) or not beside_house(x, z) or not free(x, z, None) or any(apart(x, z, q) < q[4]+6 for q in others) or any(apart(x, z, q) < 3 for q in ways): continue
                if any(math.dist((x, z), d) < 7 for d in drives): continue
                emit(R.parked_car, x, z, ux*side*-1, uz*side*-1, k*7+int(r[8])*3, 1)
    for ax, ay, bx, by, count, half, turn in details["solar"] if home else ():
        a, b = local(ax, ay), local(bx, by)
        u, v = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        for k in range(count):
            t = k/(count-1)
            x, z = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
            y, i = min(roof_at(x+u*half*s, z+v*half*s) for s in (-1,0,1))
            if y > 3: stand(ground_floor[i]); emit(R.solar, x, y, z, u, v, half)
    # Dormers of the Rathaus wing, traced from DOP20.
    for x, z, fx, fz in [(-25.3,-6.2,-.5,.86),(-21.6,-3.8,-.5,.86),(-17.6,-1.5,-.5,.86),(-13.8,.9,-.5,.86),(-9.8,3.2,-.5,.86),(-6.3,5.4,-.5,.86),(-2.4,7.6,-.5,.86),
                         (-21.3,-14.2,.5,-.86),(-17.6,-12,.5,-.86),(-13.9,-9.7,.5,-.86),(-10,-7.4,.5,-.86),(-6.4,-5.2,.5,-.86),(-2.6,-2.9,.5,-.86),(1.2,-.6,.5,-.86)] if home else ():
        y, i = roof_at(x, z)
        if y > 6: stand(ground_floor[i]); emit(R.dormer, x, y, z, fx, fz)
    for x, z, half in ((-22,-8.6,3.2),(-8.6,-1,5.6)) if home else ():
        y, i = roof_at(x, z)
        if y > 6: stand(ground_floor[i]); emit(R.rooflight, x, y, z, .86, .5, half)
    gardens = source/"geretsried-gardens.json"
    if gardens.exists():
        for x, z, turn, kind in json.loads(gardens.read_text())["rows"]:
            a = local(x, z)
            if tile_of(*a) == (column,row): emit(R.garden, *a, math.cos(math.radians(turn)), math.sin(math.radians(turn)), kind)
    def nearest(p):
        x, z = local(p["x"], p["y"])
        best = None
        for a, b in walls[p["building"]]:
            length = math.dist(a, b)
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            half = min(length/2-.1, max(1.1, len(p["name"])*.13))
            t = min(max((x-a[0])*u+(z-a[1])*v, half), length-half)
            q = (a[0]+u*t, a[1]+v*t)
            # Mapped points lie inside the shop, so the sign faces away from them.
            side = 1 if (q[0]-x)*-v+(q[1]-z)*u >= 0 else -1
            d = math.dist(q, (x, z)) + 6*max(0, 1.1-half)
            if best is None or d < best[0]: best = (d, *q, -v*side, u*side, half*2)
        return best
    colours = {"Pharmacy":"#b3151d", "Bank":"#c00d0d", "Bakery":"#6a3b1f", "Café":"#5a3524", "Supermarket":"#184a86", "Post office":"#d9a800",
               "Restaurant":"#5c2626", "Takeaway":"#22653a", "Ice cream":"#a83b6b", "Museum":"#46586a"}
    for p in shops:
        if away(*local(p["x"], p["y"])) >= HALF+10: continue
        spot = nearest(p)
        if spot is None or spot[0] > 25 or not holds(*spot[1:3]): continue
        if len(cells) == names["materials"]["shop_sign"][1]: raise ValueError(f"More shop signs on tile {column},{row} than shop_sign in names.json allows")
        k = len(cells)
        stand(ground_floor[p["building"]])
        emit(R.shop, *spot[1:5], k, spot[5])
        signs[p["id"]] = spot[1:5]
        name = p["name"]
        width = max(1.0, spot[5])
        # Letters keep their proportions after the cell is stretched over the sign.
        stretch = 512/96*.58/width
        size = min(58, 470/stretch/(len(name)*.56))
        cells.append(f'<g transform="translate({k%4*512+256} {k//4*96+48})"><rect x="-256" y="-48" width="512" height="96" fill="{colours.get(p["kind"], "#2b333b")}"/>'
                     f'<text transform="scale({stretch:.3f} 1)" y="{size*.35:.1f}" font-size="{size:.1f}">{escape(name)}</text></g>')
    # Every tile has its own atlas of shop signs, four per row, which is loaded with its detail.
    board = "laeden.svg" if home else f"tiles/{column}_{row}.svg"
    if cells: (root/board).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="{(len(cells)+3)//4*96}">\n'
        '<!-- Generated by crop.py from OpenStreetMap names. Plain lettering, no logos. -->\n'
        '<g font-family="Helvetica Neue,Arial,sans-serif" font-weight="bold" text-anchor="middle" fill="#fff">\n'+'\n'.join(cells)+'\n</g></svg>\n')
    else: (root/board).unlink(missing_ok=True)
    name = "district.bin" if home else f"tiles/{column}_{row}.bin"
    (root/name).write_bytes(data)
    manifest.append({"at":[column,row], "data":name, "photo":"aerial.jpg" if home else f"tiles/{column}_{row}.jpg", "ground":"ground.webp" if home else f"tiles/ground_{column}_{row}.webp",
                     "traffic":"traffic.bin" if home else f"tiles/{column}_{row}.traffic.bin",
                     "far":f"tiles/{column}_{row}.far.bin", "distant":f"tiles/far_{column}_{row}.webp", **({"signs":board} if cells else {}), **({"look":looks[column,row]} if (column,row) in looks else {})})
    print(name, houses, "houses", trees, "trees", roads, "roads", len(data)//40, "records")
    if home and not hall_found: raise ValueError("Check Rathaus identity and tower alignment before rebuilding the map")
(root/"tiles.json").write_text("[\n"+",\n".join(map(json.dumps, manifest))+"\n]\n")

# What the search offers: once for the whole map, and once for the centre alone, which Geretsried.html contains.
ways = json.loads((source/"geretsried-roads.json").read_text())["ways"]
scene = places.Scene(ground_at, roofs, crowns)
for name, tiles in (("places.json", TILES), ("places.centre.json", [(0,0)])):
    found = places.index(atlas, ways, meta["streets"], tiles, local, tile_of, scene, fronts, signs)
    places.write(root/name, found)
    print(name, *(f"{len(entries)} {kind}" for kind, entries in found.items()))
