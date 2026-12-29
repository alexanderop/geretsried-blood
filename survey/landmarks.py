"""Churches, monuments and other places that people know the town by: windows, doors and clocks on their walls, domes on their towers, graves, tracks and
what else stands around them. Positions were traced on DOP20 or taken from the survey, the look comes from photographs, see geretsried-landmarks.json.
The houses on Sudetenstraße opposite Am Stern are dressed in the same way, see geretsried-sudetenstrasse.json.
engine/landmarks.blood builds the parts.

Every site has a place and an angle ("at": x, z, angle), and everything in it is measured from there: d along it, s to the right of it.
coats     building number and the coat of its walls, see COATS in facades.py
newer     houses that the survey does not know, see buildings.py. Their outlines are on the map, not on the site
domes     building number, middle, radius and height: everything of it above is replaced by parts
dark      buildings whose eaves are dark instead of red, metal those with an edge of sheet metal
walls     building number and a point near one of its walls, then rows of parts: kind, look, width, height, sill, more, and how they are spread:
          nothing for one in the middle, a count for evenly spaced ones, or first, step and count in metres from the left end as seen from outside
tracks    lines of rails with their ballast
graves    outline, angle of the rows, distance between rows and within them, and how many of the places are taken
free      parts that stand by themselves. "on" is the building or the point whose height they share, without it each has the height of its own ground:
          kind, look, d, s, turn, and its four numbers
trees      d, s, height, and 1 for a conifer. cars: d, s, 1 or -1 for the way they face along the site, and a number that picks the car
A look is one or two materials, as in "ivory/bottle"."""
from pathlib import Path
import json, math, struct
from names import names, R
from survey.facades import CHURCHES, LANDMARKS, SITES
from survey.schools import hang
from survey.shapes import outline, segment_gap
from survey.sports import Plot, clear, fence, grow, within
from survey.tile import HALF

# Places for the search that the town snapshot does not have. "at" is on the map, "view" is chosen by eye where the rule of places.py is not good enough.
PLACES = json.loads((Path(__file__).parent.parent/"src/data/towns/geretsried-landmarks.json").read_text())["places"]
M, KINDS = names["materials"], names["pieces"]
DOMES = {}
for site in SITES.values():
    for number, *dome in site.get("domes", []): DOMES.setdefault(number, []).append(dome)
DARK, METAL = ({number for site in SITES.values() for number in site.get(edge, [])} for edge in ("dark", "metal"))
HOMELY = {names["gardens"].index(kind) for kind in ("laundry", "bins", "table")}
# How far beyond its middle a part can reach, by kind. The shader cuts it at the border of the tile.
LARGE = {"box", "gable", "lattice", "pipes", "drum", "vault", "wagon", "track"}

def replaced(number, face):
    """Is a triangle of a house part of a roof that is built by hand?"""
    return any(all(math.dist((face[k], face[k+2]), (x, z)) < r and face[k+1] > y-.3 for k in (0, 3, 6)) for x, z, r, y in DOMES.get(number, ()))

def look_of(text):
    """Materials by name, or by name and number within a block, as in paint+3."""
    first, _, second = text.partition("/")
    def number(name):
        name, _, more = name.partition("+")
        found = M[name]
        return (found[0] if isinstance(found, list) else found)+int(more or 0)
    return number(first)+256*number(second or first)

def build(tile):
    tidy(tile)
    for site in SITES.values():
        x, z, angle = site["at"]
        if tile.away(x, z) > HALF+site["reach"]: continue
        plot = Plot(tile, x, z, angle)
        lay(tile, plot, site)
        park(tile, plot, site)
        for number, *spot, parts in site.get("walls", []): dress(tile, number, plot.at(*spot), parts)
        for line in site.get("tracks", []): rails(tile, plot, line)
        for field in site.get("graves", []): bury(tile, plot, *field)
        for group in site.get("free", []): stand(tile, plot, group)
        for sign in site.get("signs", []): hang(tile, plot, sign)
    for number, house in tile.houses.items():
        if number in CHURCHES and number not in LANDMARKS: plain_church(tile, house)

def tidy(tile):
    """No bins, washing or garden tables beside a church or a monument."""
    near = [reach for number, _, reach in tile.footprints if number in LANDMARKS or number in CHURCHES]
    old, tile.data = tile.data, bytearray()
    for record in struct.iter_unpack("<10f", old):
        x, z = record[1:3]
        homely = record[0] == R.garden and record[5] in HOMELY
        if not (homely and any(west-9 < x < east+9 and north-9 < z < south+9 for west, east, north, south in near)): tile.data.extend(struct.pack("<10f", *record))

def lay(tile, plot, site):
    """The ground and what grows on it."""
    for ring in site.get("cleared", []): clear(tile, [plot.at(*p) for p in ring])
    for material, *points in site.get("areas", []): plot.area(material, points)
    for material, half, *points in site.get("bands", []):
        for a, b in zip(points, points[1:]): plot.band(material, half, a, b)
    for kind, height, *points in site.get("fences", []): fence(plot, kind, height, points)
    for kind, d, s, turn, *size in site.get("kits", []): plot.put(kind, d, s, turn, *size)
    grow(tile, plot, site)
    for d, s, height, conifer in site.get("trees", []):
        if tile.holds(*plot.at(d, s)): tile.emit(R.tree, *plot.at(d, s), height, conifer)

def park(tile, plot, site):
    """Cars in the bays along a street, each where it was put by hand."""
    for d, s, way, seed in site.get("cars", []):
        if tile.holds(*plot.at(d, s)): tile.emit(R.parked_car, *plot.at(d, s), plot.u*way, plot.v*way, seed, 0)

def emit(tile, kind, look, x, z, angle, numbers):
    reach = 3+(numbers[0]+numbers[1] if kind in LARGE else 3)
    if tile.away(x, z) < HALF+reach: tile.emit(R.piece, x, z, angle, KINDS.index(kind), look_of(look), *numbers)

def rails(tile, plot, line):
    for a, b in zip(line, line[1:]):
        plot.band("stone", 1.6, a, b)
        length = math.dist(a, b)
        x, z = plot.at((a[0]+b[0])/2, (a[1]+b[1])/2)
        tile.stand(tile.town.ground.at(x, z))
        emit(tile, "track", "iron", x, z, plot.angle+math.atan2(b[1]-a[1], b[0]-a[0]), [length/2, 0, 0, 0])

def bury(tile, plot, ring, angle, between, apart, share):
    """Rows of graves on a field. None lies on a path, below the trunk of a tree or in a house."""
    ring, u, v = [plot.at(*p) for p in ring], math.cos(angle), math.sin(angle)
    along, across = [x*u+z*v for x, z in ring], [z*u-x*v for x, z in ring]
    for j in range(int((max(across)-min(across))/between)+1):
        for i in range(int((max(along)-min(along))/apart)+1):
            p, q = min(along)+(i+.5)*apart, min(across)+(j+.4)*between
            x, z = p*u-q*v, p*v+q*u
            pick = math.modf(abs(math.sin(i*12.9898+j*78.233+x)*43758.5453))[0]
            if pick > share or not within(ring, x, z) or not tile.holds(x, z) or not tile.free(x, z): continue
            if any(segment_gap((x, z), a, b) < half+1.6 for a, b, half in tile.ways if a != b) or any(math.dist((x, z), crown[:2]) < 1.7 for crown in tile.crowns): continue
            tile.stand(tile.town.ground.at(x, z))
            emit(tile, "grave", "stone", x, z, angle, [pick/share, 0, 0, 0])

# ---- On walls ----
def front(house, x, z):
    """The wall of a house that is nearest to a point, with its neighbours in the same plane: the left end as seen from outside, the way to the right, and its length."""
    walls = list(outline(house.faces))
    gap = lambda w: math.dist((x, z), nearest(w, x, z))
    *_, nx, nz, _ = min(walls, key=gap)
    plane = lambda w: (w[0]+w[2])/2*nx+(w[1]+w[3])/2*nz
    own = min(walls, key=gap)
    u, v = nz, -nx
    ends = sorted(sorted(px*u+pz*v for px, pz in (w[:2], w[2:4])) for w in walls if w[4]*nx+w[5]*nz > .99 and abs(plane(w)-plane(own)) < .4)
    here = nearest(own, x, z)
    here = here[0]*u+here[1]*v
    left, right = next(span for span in joined(ends) if span[0]-.1 <= here <= span[1]+.1)
    return left*u+plane(own)*nx, left*v+plane(own)*nz, u, v, right-left

def nearest(wall, x, z):
    ax, az, bx, bz = wall[:4]
    t = min(1, max(0, ((x-ax)*(bx-ax)+(z-az)*(bz-az))/math.dist((ax, az), (bx, bz))**2))
    return ax+(bx-ax)*t, az+(bz-az)*t

def joined(ends, slack=.7):
    spans = []
    for a, b in ends:
        if spans and a < spans[-1][1]+slack: spans[-1][1] = max(b, spans[-1][1])
        else: spans.append([a, b])
    return spans

def dress(tile, number, spot, parts):
    house = tile.houses.get(number)
    if not house: return
    x, z, u, v, length = front(house, *spot)
    tile.stand(house.floor)
    for kind, look, width, height, sill, more, *spread in parts:
        for t in places_along(length, *spread): emit(tile, kind, look, x+u*t, z+v*t, math.atan2(v, u), (width or length, height, sill, more))

def places_along(length, first=1, step=None, count=1):
    if step is None: return [length*(k+.5)/first for k in range(first)]
    return [first+step*k for k in range(count)]

def plain_church(tile, house):
    """A church that nobody has looked at: tall windows with round tops along its longer walls, and a door."""
    walls = sorted((wall for wall in outline(house.faces) if math.dist(wall[:2], wall[2:4]) > 3), key=lambda w: -math.dist(w[:2], w[2:4]))
    for k, wall in enumerate(walls):
        length, top = math.dist(wall[:2], wall[2:4]), wall[6]
        tall = min(3.4, top-1.7)
        middle = (wall[0]+wall[2])/2+wall[4]*.1, (wall[1]+wall[3])/2+wall[5]*.1
        if not tile.free(middle[0]+wall[4], middle[1]+wall[5], house.number) or tall < 1: continue
        door = k == len(walls)-1
        dress(tile, house.number, middle, [["door", "walnut/ivory", 1.7, 2.5, 0, 1]] if door else [["arch", "ivory/glass", .95, tall, 1.2, 0, max(1, round(length/4))]])

# ---- By themselves ----
def stand(tile, plot, group):
    on = group.get("on")
    if isinstance(on, int):
        if on not in tile.houses: return
        floor = tile.houses[on].floor
    elif on: floor = tile.town.ground.at(*plot.at(*on))
    for kind, look, d, s, turn, *numbers in group["parts"]:
        x, z = plot.at(d, s)
        tile.stand(floor if on else tile.town.ground.at(x, z))
        emit(tile, kind, look, x, z, plot.angle+turn, numbers)
