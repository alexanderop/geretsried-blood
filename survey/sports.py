"""Sports grounds. By rule, every pitch, track and court of geretsried-sports.json (tools/sports.py) gets its surface, lines, goals, nets,
fences and floodlights. The Isarau-Stadion and the forecourt of the ice rink were traced on DOP20, see geretsried-isarau.json, and so were the
courts that somebody looked at, see geretsried-courts.json. engine/sports.blood builds the parts."""
from pathlib import Path
import json, math, struct
from land import local
from names import names, R
from survey.facades import BROWN_ROOF, RED_ROOF
from survey.shapes import covers, heading, segment_gap, sides
from survey.stern import CLEARED, above, cell
from survey.tile import HALF

source = Path(__file__).parent.parent/"src/data/towns"
BY_HAND = json.loads((source/"geretsried-isarau.json").read_text())
COURTS = json.loads((source/"geretsried-courts.json").read_text())
SITES = BY_HAND["sites"] | COURTS["sites"]
# What DOP20 shows on a ground of the map, where the rule would add something else.
KNOWN = {ground["osm"]: ground for ground in COURTS["known"]}
MAPPED = json.loads((source/"geretsried-sports.json").read_text())["grounds"]
# Where OpenStreetMap shows an older state or nothing, the outline comes from DOP20.
NEWER = {ground.get("osm") for ground in [*BY_HAND["seen"], *COURTS["seen"]]}
GROUNDS = [(ground, ground["at"]) for ground in [*BY_HAND["seen"], *COURTS["seen"]]]+[(ground | KNOWN.get(ground["osm"], {}), [local(*p) for p in ground["points"]]) for ground in MAPPED if ground["osm"] not in NEWER]
M, KITS = names["materials"], names["kits"]
# Built by hand, or no longer there: other buildings stand on some of the mapped courts, that is found out below.
TRACED = {osm for site in SITES.values() for osm in site["osm"]}
# OpenStreetMap still calls it grass. DOP20 shows synthetic turf with all its lines.
SYNTHETIC = {258498598}
# Grounds without a surface and lines that one could draw by rule.
OTHER = {"karting", "bmx", "shooting", "archery"}
SURFACES = {"grass":"pitch", "artificial_turf":"turf", "tartan":"tartan", "rubber":"tartan", "clay":"clay", "asphalt":"asphalt", "sand":"beach", "court":"court", "padel":"azure", "dirt":"concrete", "gravel":"concrete"}
LINE = .05
# What counts as a line, a goal and so on when a ground says what it has.
PARTS = {"goal":"goals", "basket":"baskets", "hoop":"baskets", "mesh":"fence", "net":"net"}
EVERYTHING = {"lines", *PARTS.values()}

class Plot:
    """A place with a direction. d runs along it, s to the right of it, in metres."""
    def __init__(self, tile, x, z, angle, has=EVERYTHING, paint="marking"):
        self.has, self.paint = has, paint
        self.tile, self.x, self.z, self.angle, self.u, self.v = tile, x, z, angle, math.cos(angle), math.sin(angle)
    def at(self, d, s): return self.x+self.u*d-self.v*s, self.z+self.v*d+self.u*s
    def area(self, material, points):
        surface(self.tile, material, [self.at(*p) for p in points])
    def band(self, material, half, a, b, turn=0):
        a, b = self.at(*a), self.at(*b)
        reach = half+(math.dist(a, b) if turn else 0)
        if self.tile.crosses(a, b, HALF+reach): self.tile.emit(R.stroke, *a, *b, half, turn, M[material])
    def turned(self, d, s, quarter=0, paint=None):
        """Another place on the same ground."""
        return Plot(self.tile, *self.at(d, s), self.angle+quarter*math.pi/2, self.has, paint or self.paint)
    def line(self, *ends, turn=0):
        if "lines" in self.has: self.band(self.paint, LINE, ends[:2], ends[2:], turn)
    def lines(self, *corners):
        for a, b in zip(corners, corners[1:]): self.line(*a, *b)
    def frame(self, d, s):
        self.lines((-d, -s), (d, -s), (d, s), (-d, s), (-d, -s))
    def circle(self, d, s, r):
        for k in (1, -1): self.line(d-k*r, s, d+k*r, s, turn=math.pi)
    def put(self, kind, d, s, quarter=0, *size, reach=9):
        x, z = self.at(d, s)
        if PARTS.get(kind, "goals") not in self.has and kind in PARTS: return
        if self.tile.away(x, z) < HALF+reach: self.tile.emit(R.kit, x, z, self.angle+quarter*math.pi/2, 0, KITS.index(kind), *size)

def surface(tile, material, ring):
    if min(tile.away(*p) for p in ring) > HALF and not any(tile.crosses(a, b, HALF) for a, b in sides(ring)) : return
    for a, b, c in triangles(ring): tile.emit(R.field, *a, *b, *c, *c, M[material])

def triangles(ring):
    """Cuts any outline without holes into triangles, ear by ear."""
    turn = lambda a, b, c: (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    ring = list(ring)
    if sum(turn((0, 0), a, b) for a, b in sides(ring)) < 0: ring.reverse()
    while len(ring) > 3:
        for k in range(len(ring)):
            a, b, c = ring[k-1], ring[k], ring[(k+1)%len(ring)]
            if turn(a, b, c) > 1e-6 and not any(min(turn(a, b, p), turn(b, c, p), turn(c, a, p)) >= 0 for p in ring if p not in (a, b, c)): break
        yield a, b, c
        del ring[k]
    yield tuple(ring)

def within(ring, x, z):
    return sum((a[1] > z) != (b[1] > z) and x < a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]) for a, b in sides(ring))%2 == 1

def build(tile):
    for name, site in SITES.items(): trace(tile, name, site)
    for ground, ring in GROUNDS:
        if ground.get("osm") in TRACED or ground.get("sport") in OTHER or min(tile.away(*p) for p in ring) > HALF+12: continue
        lay_out(tile, ground, ring)

def clear(tile, ring):
    """Nothing that was planted or put there by rule stays on a ground."""
    old, tile.data = tile.data, bytearray()
    for record in struct.iter_unpack("<10f", old):
        if not (record[0] in CLEARED and within(ring, *record[1:3])): tile.data.extend(struct.pack("<10f", *record))
    tile.crowns = [crown for crown in tile.crowns if not within(ring, *crown[:2])]

# ---- By hand ----
def trace(tile, name, site):
    place = names[name]
    if tile.away(place["x"], place["z"]) > HALF+130: return
    plot = Plot(tile, place["x"], place["z"], place["angle"])
    for ring in site["cleared"]: clear(tile, [plot.at(*p) for p in ring])
    pave(plot, site)
    furnish(tile, plot, site)
    grow(tile, plot, site)
    houses(tile, plot, site)

def pave(plot, site):
    for material, *points in site["areas"]: plot.area(material, points)
    for material, half, *ends in site["bands"]: plot.band(material, half, ends[:2], ends[2:4], *ends[4:])
    for ends in site["lines"]: plot.line(*ends[:4], turn=ends[4] if len(ends) > 4 else 0)
    for shape, paint, d, s, quarter, *size in site.get("marks", []): MARKS[shape](plot.turned(d, s, quarter, paint), *size)

def furnish(tile, plot, site):
    for kind, height, *points in site["fences"]: fence(plot, kind, height, points)
    for d, s, turn, text, style, *size in site.get("banners", []): banner(tile, plot, d, s, turn, text, style, *size)
    for kind, d, s, quarter, *size in site["kits"]: plot.put(kind, d, s, quarter, *size, reach=95 if kind == "stand" else 9)

def grow(tile, plot, site):
    for wood in site.get("woods", []): plant(tile, plot, *wood)
    for a, b, c, d in site.get("hedges", []): hedge(tile, plot.at(a, b), plot.at(c, d))

def houses(tile, plot, site):
    for part in site.get("open", []): cut(tile, plot, *part)
    for number, kind, d, s, quarter, *size in site.get("on_walls", []):
        # A part of a house is measured from the floor of that house.
        house = tile.houses.get(number)
        if house: plot.put(kind, d, s, quarter, *size, house.floor-tile.town.ground.at(*plot.at(d, s)), reach=20)
    for roof in site["roofs"]: cover(tile, plot, roof)
    hall = tile.houses.get(site.get("hall"))
    if hall: plot.put("ice_hall", 0, 0, 0, hall.floor, reach=300)

def cover(tile, plot, roof):
    """A roof like those of the survey, so that it is there from afar as well: its four corners with their heights, as seen from its floor."""
    ground = tile.town.ground.at(*plot.at(*roof["floor"]))
    a, b, c, d = [(x, h, z) for along, across, h in roof["corners"] for x, z in (plot.at(along, across),)]
    tile.stand(ground)
    for face in ((a, b, c), (a, c, d)):
        for piece in tile.clipped([v for p in face for v in p]): tile.emit(R.roof+(RED_ROOF if roof["red"] else BROWN_ROOF), *piece)

def cut(tile, plot, d, low, high, top):
    """Takes away a surveyed wall across the plot, up to a height. From afar the plain wall takes the place of the front."""
    old, tile.data = tile.data, bytearray()
    for record in struct.iter_unpack("<10f", old):
        keep = lambda kind, face: tile.data.extend(struct.pack("<10f", kind, *face))
        kind, face = record[0], record[1:]
        spots = [((face[k]-plot.x)*plot.u+(face[k+2]-plot.z)*plot.v, (face[k+2]-plot.z)*plot.u-(face[k]-plot.x)*plot.v) for k in (0, 3, 6)] if R.wall <= kind < R.far_wall else []
        if not spots or any(abs(p-d) > .5 or not low-.4 < q < high+.4 for p, q in spots): keep(kind, face); continue
        for piece in above(face, top): keep(kind, piece)
        keep(kind-R.wall+R.far_wall, face)

def plant(tile, plot, gap, conifers, low, high, *ring):
    """The dense forest that DOP20 shows. The survey only has a few of its trees."""
    ring = [plot.at(*p) for p in ring]
    there = [crown[:2] for crown in tile.crowns]
    xs, zs = zip(*ring)
    for i in range(int(min(xs)//gap), int(max(xs)//gap)+1):
        for j in range(int(min(zs)//gap), int(max(zs)//gap)+1):
            pick = [math.modf(abs(math.sin(i*12.9898+j*78.233+k)*43758.5453))[0] for k in range(4)]
            x, z = (i+.2+.6*pick[0])*gap, (j+.2+.6*pick[1])*gap
            if not within(ring, x, z) or not tile.holds(x, z) or not tile.free(x, z): continue
            if any(math.dist((x, z), at) < .75*gap for at in there) or any(segment_gap((x, z), a, b) < half+1.5 for a, b, half in tile.ways if a != b): continue
            tile.emit(R.tree, x, z, round(low+(high-low)*pick[2]), int(pick[3] < conifers))

def hedge(tile, a, b):
    u, v, length = heading(a, b)
    count = max(1, round(length/1.2))
    for k in range(count):
        t = length*(k+.5)/count
        if tile.holds(a[0]+u*t, a[1]+v*t): tile.emit(R.garden, a[0]+u*t, a[1]+v*t, u, v, names["gardens"].index("hedge"))

def banner(tile, plot, d, s, turn, text, style, width, height, up):
    x, z = plot.at(d, s)
    if not tile.holds(x, z): return
    turn = plot.angle+turn*math.pi/2
    tile.stand(tile.town.ground.at(x, z))
    tile.emit(R.shop, x, z, -math.sin(turn), math.cos(turn), len(tile.cells), width, up, height)
    tile.cells.append(cell(len(tile.cells), text, style, width, height))

def fence(plot, kind, height, points):
    for a, b in zip(points, points[1:]):
        u, v, length = heading(a, b)
        count = max(1, round(length/2.4))
        for k in range(count):
            t = length*(k+.5)/count
            plot.put(kind, a[0]+u*t, a[1]+v*t, math.atan2(v, u)/(math.pi/2), length/count/2, height)

# ---- By rule ----
def lay_out(tile, ground, ring):
    x, z, angle, length, width = box(ring)
    has = set(ground["has"]) if "has" in ground else shown(ground)
    plot = Plot(tile, x, z, angle, has, ground.get("paint", "marking"))
    points = [(x+d*plot.u-s*plot.v, z+d*plot.v+s*plot.u) for d in range(int(-length/2)+1, int(length/2), 3) for s in range(int(-width/2)+1, int(width/2), 3)]
    if sum(any(covers(f, *p) for _, roof, (west, east, north, south) in tile.footprints if west < p[0] < east and north < p[1] < south for f in roof) for p in points) > .12*len(points): return
    kinds = ground.get("sport", "").split(";")
    material = made_of(ground, kinds[0], length)
    if material is None: return
    clear(tile, ring)
    surface(tile, material, ring)
    draw = {"soccer":football, "tennis":tennis, "basketball":basketball, "beachvolleyball":volleyball, "athletics":lanes, "equestrian":paddock, "ice_stock":curling, "padel":padel}.get(kinds[0], games)
    # Long and narrow, without a sport: a running track. A field of any other shape than a rectangle is a lawn to play on.
    if length > 8*width: draw = lanes
    if kinds[0] == "multi" and material == "pitch": return
    draw(plot, ring, material, length, width)
    for kind, d, s, quarter, *size in ground.get("kits", []): plot.turned(0, 0).put(kind, d, s, quarter, *size)
    if ground.get("lit") == "yes": lights(plot, length, width)

def shown(ground):
    """What the rule may add to a ground that nobody has looked at. A map that only knows the outline is no reason for lines or goals."""
    kinds, turf = ground.get("sport", "").split(";"), ground.get("surface") in ("artificial_turf", "padel")
    if kinds == [""] or kinds[0] == "multi": return {"lines"} if ground.get("name") == "Laufbahn" else set()
    # Yards with several uses have worn lines at best.
    if len(kinds) > 1 or ground.get("surface") in ("asphalt", "dirt") or kinds[0] == "tennis" and ground.get("seen") == "grey": return set()
    if kinds[0] == "basketball": return {"lines"} if ground.get("hoops") == "0" else {"lines", "baskets"}
    if kinds[0] == "soccer": return {"lines", "goals", "fence"} if turf or ground.get("osm") in SYNTHETIC else {"lines", "goals"}
    return EVERYTHING

def made_of(ground, sport, length):
    seen, tag = ground.get("seen"), ground.get("surface")
    if ground.get("osm") in SYNTHETIC: return "turf"
    if sport == "equestrian": return None if seen == "green" else "beach"
    if tag in SURFACES: return SURFACES[tag] if sport else None
    if seen == "green": return "court" if length < 25 else "pitch"
    if seen == "red": return "clay" if sport == "tennis" else "tartan"
    if seen == "pale": return "beach"
    # Dry grass can be as grey as asphalt.
    return "pitch" if sport == "soccer" else "asphalt"

def box(ring):
    """The smallest rectangle around an outline: its middle, the direction of its longer side, and its size."""
    best = None
    for a, b in sides(ring):
        u, v, _ = heading(a, b)
        d, s = [x*u+z*v for x, z in ring], [z*u-x*v for x, z in ring]
        size = max(d)-min(d), max(s)-min(s)
        if best and size[0]*size[1] >= best[0]: continue
        p, q = (max(d)+min(d))/2, (max(s)+min(s))/2
        best = size[0]*size[1], p*u-q*v, p*v+q*u, math.atan2(v, u), *size
    _, x, z, angle, length, width = best
    return (x, z, angle, length, width) if length >= width else (x, z, angle+math.pi/2, width, length)

def free(plot, d, s):
    """Can a post stand there? Not in a house, not on another ground, and not on a path."""
    at = plot.at(d, s)
    return plot.tile.free(*at) and not any(within(ring, *at) for ground, ring in GROUNDS if ground.get("osm") not in TRACED) and all(segment_gap(at, a, b) > half+1.4 for a, b, half in plot.tile.ways if a != b)
def screen(plot, height, *points):
    """A ball fence with gaps where paths cross it."""
    for a, b in zip(points, points[1:]):
        u, v, length = heading(a, b)
        count = max(1, round(length/3))
        for k in range(count):
            t = length*(k+.5)/count
            if free(plot, a[0]+u*t, a[1]+v*t): plot.put("mesh", a[0]+u*t, a[1]+v*t, math.atan2(v, u)/(math.pi/2), length/count/2, height)
def enclosed(plot, height, ring, outwards=.4):
    turn = [((x-plot.x)*plot.u+(z-plot.z)*plot.v, (z-plot.z)*plot.u-(x-plot.x)*plot.v) for x, z in ring]
    turn = [(d+math.copysign(outwards, d), s+math.copysign(outwards, s)) for d, s in turn]
    screen(plot, height, *turn, turn[0])

def lights(plot, length, width):
    large = length > 70
    for d in (-length/4, length/4) if large else (-length/2+2, length/2-2):
        for side in (1, -1):
            s = side*(width/2+(3 if large else 1.2))
            if free(plot, d, s): plot.put("mast", d, s, -side, 15 if large else 8, 3 if large else 2)

def football(plot, ring, material, length, width):
    half, across = length/2-.4, width/2-.4
    # Full size, a smaller one for the young, and a yard with two goals.
    large, grass = length > 75 and width > 45, material == "pitch"
    if large or not grass or length > 55:
        area, box_, r = ((16.5, 20.16), (5.5, 9.16), 9.15) if large else ((min(11, half*.5), min(13, across*.8)), None, min(7, across*.5))
        plot.frame(half, across)
        plot.line(0, -across, 0, across)
        plot.circle(0, 0, r if length > 35 else 2)
        for k in (1, -1):
            if length > 35: plot.lines((k*half, area[1]), (k*(half-area[0]), area[1]), (k*(half-area[0]), -area[1]), (k*half, -area[1]))
            if not large: continue
            plot.lines((k*half, box_[1]), (k*(half-box_[0]), box_[1]), (k*(half-box_[0]), -box_[1]), (k*half, -box_[1]))
            plot.line(k*(half-area[0]), -7.31*k, k*(half-area[0]), 7.31*k, turn=-2*math.acos(5.5/9.15))
            plot.circle(k*(half-11), 0, .08)
    # A yard that lies deep in the grass has its goals further inside.
    goal = (7.32, 2.44, 2) if large and not (grass and length < 85) else (5, 2, 1.5) if length > 35 else (3, 2, 1)
    for k in (1, -1): plot.put("goal", k*half, 0, 1+k, *goal)
    if length < 45 and not grass: enclosed(plot, 3, ring)
    elif large and not grass:
        for k in (1, -1): screen(plot, 5, (k*(half+3), -min(20, across)), (k*(half+3), min(20, across)))

def tennis(plot, ring, material, length, width):
    for d, s, turned in courts(plot, ring, length, width):
        tennis_court(plot.turned(d, s, turned))
    enclosed(plot, 3, ring)

def tennis_court(court):
    court.frame(11.885, 5.485)
    for k in (1, -1):
        court.line(-11.885, k*4.115, 11.885, k*4.115)
        court.line(k*6.4, -4.115, k*6.4, 4.115)
        court.line(k*11.885, 0, k*11.5, 0)
    court.line(-6.4, 0, 6.4, 0)
    court.put("net", 0, 0, 1, 6.4, 1, .03)

def padel(plot, ring, material, length, width):
    plot.frame(length/2-.3, width/2-.3)
    for k in (1, -1): plot.line(k*6.95, .3-width/2, k*6.95, width/2-.3)
    plot.line(-6.95, 0, 6.95, 0)
    plot.put("net", 0, 0, 1, width/2-.3, .92, .03)
    enclosed(plot, 3, ring, .1)

def courts(plot, ring, length, width):
    """The middles of all tennis courts that fit onto a ground, and whether they lie across it. A court with its run-off takes at least 15.6 by 33 m."""
    if length < 45 and width < 28: return [(0, 0, 0)]
    if len(ring) < 6 and width > 31:
        count = max(1, int((length+1)/15.7))
        return [((k+.5)*length/count-length/2, 0, 1) for k in range(count)]
    # An outline with a corner that points inwards: fill it from one side.
    best = []
    for turned in (0, 1):
        deep, wide = (33, 15.6) if turned == 0 else (15.6, 33)
        found = []
        for s in range(int(-width/2+wide/2), int(width/2-wide/2)+1):
            for d in [k/4 for k in range(int(4*(deep-length)/2), int(4*(length-deep)/2)+1)]:
                if any(abs(d-e) < deep and abs(s-f) < wide for e, f, _ in found): continue
                if all(within(ring, *plot.at(d+i*(deep/2-1), s+j*(wide/2-1))) for i in (-1, 0, 1) for j in (-1, 0, 1)): found.append((d, s, turned))
        best = max(best, found, key=len)
    return best

def basketball(plot, ring, material, length, width):
    half, across = min(14, length/2-.6), min(7.5, width/2-.6)
    basketball_court(plot, half, across)
    for k in (1, -1): plot.put("basket", k*(half+.4), 0, 1+k)

def basketball_court(plot, half, across, close=0):
    plot.frame(half, across)
    plot.line(0, -across, 0, across)
    plot.circle(0, 0, 1.8)
    for k in (1, -1):
        plot.lines((k*half, 2.45), (k*(half-5.8), 2.45), (k*(half-5.8), -2.45), (k*half, -2.45))
        plot.line(k*(half-5.8), -1.8*k, k*(half-5.8), 1.8*k, turn=-math.pi)
        if across > 6.8: plot.line(k*(half-1.6), -6.6*k, k*(half-1.6), 6.6*k, turn=-math.pi)
        # The half circle below the ring.
        if close: plot.line(k*(half-1.6), -1.25*k, k*(half-1.6), 1.25*k, turn=-math.pi)

def handball_court(plot, half, across):
    """Outline, halfway line, and the arcs of 6 and 9 m around goals of 3 m. As far as they fit onto the court."""
    plot.frame(half, across)
    plot.line(0, -across, 0, across)
    for k in (1, -1):
        for r in (6, 9):
            plot.line(k*(half-r), -1.5, k*(half-r), 1.5)
            low = 0 if r+1.5 <= across else math.acos((across-1.5)/r)
            for side in (1, -1): plot.line(k*(half-r), side*1.5, k*(half-r*math.sin(low)), side*(1.5+r*math.cos(low)), turn=-k*side*(math.pi/2-low))

def volleyball_court(plot):
    plot.frame(9, 4.5)
    for d in (-3, 0, 3): plot.line(d, -4.5, d, 4.5)

def dashes(plot, half):
    for k in range(int(half*2/1.5)): plot.line(k*1.5-half, 0, k*1.5-half+.95, 0)

def circle(plot, r): plot.circle(0, 0, r)
def straight(plot, half): plot.line(-half, 0, half, 0)

MARKS = {"tennis":tennis_court, "basketball":basketball_court, "handball":handball_court, "volleyball":volleyball_court, "dashes":dashes, "circle":circle, "line":straight}

def games(plot, ring, material, length, width):
    """All-weather court for handball and more: goals with their circles, baskets on the long sides."""
    if material not in ("tartan", "court", "asphalt"): return
    half, across = length/2-1.4, width/2-.8
    plot.frame(half, across)
    plot.line(0, -across, 0, across)
    r = min(6, half*.4)
    for k in (1, -1):
        plot.put("goal", k*half, 0, 1+k, 3, 2, 1)
        plot.line(k*(half-r), -1.5, k*(half-r), 1.5)
        for side in (1, -1): plot.line(k*(half-r), side*1.5, k*half, side*(1.5+r), turn=-k*side*math.pi/2)
        plot.put("basket", 0, k*(width/2+.2), -k)
        screen(plot, 4, (k*(length/2+1), -min(11, across)), (k*(length/2+1), min(11, across)))

def volleyball(plot, ring, material, length, width):
    plot.put("net", 0, 0, 1, min(4.7, width/2-.5), 2.43, 1.45)
    d, s = min(8, length/2-1), min(4, width/2-1)
    corners = (-d, -s), (d, -s), (d, s), (-d, s), (-d, -s)
    for a, b in zip(corners, corners[1:]): plot.band("azure", .035, a, b)

def lanes(plot, ring, material, length, width):
    count = max(1, round(width/1.22))
    for k in range(count+1): plot.line(-length/2+.2, (k/count-.5)*(width-.3), length/2-.2, (k/count-.5)*(width-.3))

def curling(plot, ring, material, length, width):
    """Lanes for Bavarian curling with the field for the target at both ends."""
    count = max(1, round(width/3.6))
    for k in range(count+1): plot.line(-length/2+.4, (k/count-.5)*(width-.6), length/2-.4, (k/count-.5)*(width-.6))
    for d in (4, 10): plot.line(-length/2+d, -width/2+.3, -length/2+d, width/2-.3); plot.line(length/2-d, -width/2+.3, length/2-d, width/2-.3)

def paddock(plot, ring, material, length, width):
    for a, b in sides(ring):
        u, v, size = heading(a, b)
        count = max(1, round(size/2.4))
        for k in range(count):
            t = size*(k+.5)/count
            x, z = a[0]+u*t, a[1]+v*t
            if plot.tile.away(x, z) < HALF+3 and plot.tile.free(x, z): plot.tile.emit(R.kit, x, z, math.atan2(v, u), 0, KITS.index("rails"), size/count/2, 1.1)
