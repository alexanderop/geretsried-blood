"""The search index: districts, streets and places with a camera view for each. crop.py calls it.

Every entry is [name, note, id, x, z, h, heading, pitch, distance, more]. h is the height of the target above the ground.
The view is chosen here because only here all walls and trees around a target are known. more is what host/labels.js needs
to write the name on the model, see survey/labels.py."""
import json, math, re, unicodedata
from collections import Counter, defaultdict
from survey.alm import garden
from survey.landmarks import PLACES
from survey.shops import BRANDED
from survey.labels import course, on_map, place_label, street_label
from survey.stern import centre as shops, flats

# Kinds that are a building of their own and are shown whole. All others with a building are shown from their wall.
WHOLE = {"Church", "Mosque", "School", "Kindergarten", "Childcare", "Town hall", "Museum", "Gallery", "Library", "Community centre", "Fire station", "Police",
         "Sports hall", "Sports centre", "Ice rink", "Stadium", "Swimming pool", "Events venue", "Hotel", "Hospice", "Squash and gym", "Chapel", "Former church", "Monument", "Estate"}
# Large open places need more room than a bus stop.
OPEN = {"Football pitch":130, "Athletics track":170, "Sports ground":150, "Horse riding":110, "Stadium":170, "Golf course":170, "Ice rink":110, "Tennis court":90, "Karting track":130, "Factory":170, "Depot":120, "Recycling centre":100, "Animal shelter":100, "Public utility":90, "Civil protection":100, "Bridge":80}
DISTRICTS = {"suburb":("District", 800), "town":("District", 800), "village":("Village", 620), "hamlet":("Hamlet", 420), "water":("River or canal", 420)}
# Labels in the town snapshot that are not streets one could look for.
NO_STREET = ("Autobahn", "Lieferantenzufahrt")
# The sun stands here in every lighting, see engine/camera.blood. Walls that face it look best.
SUN = .51

# Chosen by eye where the rule below fails, by place id: x, z, height, heading, pitch, distance. This shop lies deep under the floors above.
VIEWS = {"isarau-stadion": [744.0, 548.0, 1, .5, .5, 200],
         "heinz-schneider-eisstadion": [1096.0, 520.0, 3, .2, .34, 118],
         "esc-river-rats-geretsried": [1086.0, 540.0, 3, .3, .32, 72],
         # The schools from the street, the court over the roof of the containers, the wing of the Realschule from the forest.
         "schulzentrum-geretsried": [590.0, 655.0, 3, 1.95, .5, 190],
         "gymnasium-geretsried": [566.0, 652.0, 2, 2.25, .62, 72],
         "staatliche-realschule-geretsried": [606.0, 697.0, 3, .45, .45, 80],
         "neue-sporthalle-schulzentrum": [532.0, 548.0, 3, 1.9, .45, 110],
         "turnhalle-gymnasium": [560.0, 596.0, 3, 1.75, .5, 95],
         "mittelschule-geretsried": [650.0, 775.0, 3, 2.4, .5, 115],
         "turnhalle-mittelschule": [690.0, 733.0, 3, 1.3, .4, 75],
         "interkommunales-hallenbad-geretsried": [742.0, 802.0, 3, 2.15, .33, 56],
         # Churches and the museum, each from the side with its tower or its door.
         "st-benedikt": [-3212.0, -2017.0, 16, .75, .32, 100],
         "petruskirche": [280.0, 64.0, 8, -2.6, .4, 78],
         "maria-hilf": [1292.0, 2022.0, 13, -.35, .32, 95],
         "hl-familie": [588.0, -500.0, 3, -2.3, .4, 92],
         "aussegnungshalle": [1336.0, 1264.0, 3, .7, .9, 70],
         "museum-der-stadt-geretsried": [-75.5, -64.0, 2, 2.35, .35, 56],
         # The smaller schools: the glass porch and the red slab over the trees, the entrance yards of the other three.
         "karl-lederer-hauptschule-geretsried": [1206.0, 1950.0, 5, -.2, .62, 80],
         "karl-lederer-grundschule-geretsried": [1258.0, 1950.0, 4, -.3, .6, 95],
         "isardammschule": [626.0, -920.0, 3, -1.75, .42, 62],
         "franz-marc-schule": [758.0, 1928.0, 3, -2.75, .4, 66],
         "freie-waldorfschule-isartal": [-140.0, -1462.0, 5, -.35, .36, 78],
         # The tennis club along the four courts to the house, the new court of the Karl-Lederer school over its low side.
         "tennisclub-geretsried": [742.0, -846.0, 2, -1.92, .5, 118],
         "sportplatz-karl-lederer-hauptschule": [1190.0, 1850.0, 1, 1.5, .62, 90],
         "sports-ground-jahnstrasse": [818.0, 514.0, 1, 1.2, .5, 85],
         "tennis-court-leitenstrasse": [-2562.0, -1828.0, 1, .2, .6, 80],
         "sport-center-hahn": [2704.0, 2800.0, 2, 1.9, .6, 105],
         "edeka": [91.7, -18.0, 3, 2.08, .42, 64],
         # The shop fronts at Am Stern stand on the car park, see survey/stern.py.
         "edeka-heininger": [1865.6, 1899.1, 3, -0.88, .32, 50],
         "baeckerei-backhupferl": [1862.4, 1895.3, 3, -0.88, .32, 50],
         "penny": [1744.5, 1902.5, 3, -1.5, .32, 50],
         "da-daniele": [1739.2, 1915.5, 3, -2.11, .32, 50],
         "ahorn-apotheke": [1735.1, 1922.3, 3, -2.11, .32, 50],
         "rossmann-2": [1708.4, 1877.3, 3, -0.54, .32, 50],
         "orterer-getraenkemarkt": [1655.8, 1867.9, 3, 1.03, .32, 50],
         "takko-fashion": [1660.4, 1860.2, 3, 1.03, .32, 50],
         "denns-biomarkt": [1671.0, 1850.2, 3, 1.03, .32, 50]}

# Places that are not in the town snapshot, with their category.
SITES = (garden, "food"), (shops, "shop"), (flats, "home")

def slug(name):
    text = name.lower()
    for a, b in zip("äöüß", ("ae", "oe", "ue", "ss")): text = text.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()).strip("-")

class Scene:
    """What can stand between a camera and its target: roofs as triangles and crowns as cylinders, by cells of 20 m."""
    CELL = 20
    def __init__(self, ground_at, roofs, crowns):
        self.ground_at, self.cells = ground_at, defaultdict(list)
        for floor, face in roofs:
            xs, zs, top = face[0::3], face[2::3], floor+sum(face[1::3])/3
            self.put(xs, zs, (top, 0, tuple(zip(xs, zs))))
        for x, z, height in crowns:
            r = .22*height
            self.put((x-r, x+r), (z-r, z+r), (ground_at(x, z)+height, r, (x, z)))
    def put(self, xs, zs, thing):
        for i in range(math.floor(min(xs)/self.CELL), math.floor(max(xs)/self.CELL)+1):
            for j in range(math.floor(min(zs)/self.CELL), math.floor(max(zs)/self.CELL)+1): self.cells[i,j].append(thing)
    def blocked(self, x, z, y):
        """0 for free, 1 behind a house, less behind a tree."""
        worst = 0
        for top, radius, shape in self.cells.get((math.floor(x/self.CELL), math.floor(z/self.CELL)), ()):
            if y > top: continue
            if radius: worst = max(worst, .6*(math.dist((x, z), shape) < radius))
            else:
                side = [(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]) for p, q in zip(shape, shape[1:]+shape[:1])]
                if min(side) >= 0 or max(side) <= 0: return 1
        return worst
    def hidden(self, points, heading, pitch):
        """How much of some points (x, z, height above the ground) cannot be seen from this side."""
        total = 0
        for x, z, h in points:
            # Shop fronts often lie under the floors above them, so the first steps are free.
            y, worst, t = self.ground_at(x, z)+h, 0, 2.5/math.cos(pitch)
            while t*math.sin(pitch) < 32 and worst < 1:
                worst = max(worst, self.blocked(x+t*math.cos(pitch)*math.sin(heading), z+t*math.cos(pitch)*math.cos(heading), y+t*math.sin(pitch)))
                t += 1.5
            total += worst
        return total/len(points)

def turned(a, b):
    return abs((a-b+math.pi)%math.tau-math.pi)

def best(scene, candidates, most=1):
    """The view with the lowest cost, or None if more than a part of the target is hidden there. Candidates are (cost, points to see, x, z, h, heading, pitch, distance)."""
    ranked = sorted(((c[0]+.12*turned(c[5], SUN)+.9*max(0, c[6]-.45), k) for k, c in enumerate(candidates)))
    lowest, found = math.inf, None
    for cost, k in ranked:
        # The rest cannot get better, however free the view is.
        if cost >= lowest: break
        part = scene.hidden(candidates[k][1], *candidates[k][5:7])
        if cost+3*part < lowest: lowest, found, behind = cost+3*part, candidates[k], part
    if behind > most: return None
    x, z, h, heading, pitch, distance = found[2:]
    return [round(x, 1), round(z, 1), round(h, 1), round((heading+math.pi)%math.tau-math.pi, 2), pitch, round(distance)]

PITCHES = .42, .55, .7, .9, 1.15
AROUND = [SUN+k*math.pi/8 for k in range(16)]

def front(wall, x, z):
    """Views of the point of a wall that is nearest to x, z."""
    ax, az, bx, bz, nx, nz, *_ = wall
    length = math.dist((ax, az), (bx, bz))
    u, v = (bx-ax)/length, (bz-az)/length
    t = min(max((x-ax)*u+(z-az)*v, min(3, length/2)), max(length-3, length/2))
    px, pz = ax+u*t+nx, az+v*t+nz
    points = [(px+u*s, pz+v*s, 2) for s in (-3, 0, 3)]
    return [(math.dist((x, z), (px, pz))/9+.25*abs(side), points, px, pz, 3, math.atan2(nx, nz)+side, p, 64) for side in (0, -.4, .4, -.8, .8) for p in PITCHES]

def view_place(scene, place, x, z, house, sign):
    if place["id"] in VIEWS: return VIEWS[place["id"]]
    if "view" in place: return place["view"]
    if house:
        walls = [w for w in house if math.dist(w[:2], w[2:4]) > 2]
    if house and walls and place["kind"] in WHOLE:
        xs, zs = [[w[k+i] for w in walls for i in (0,2)] for k in (0,1)]
        middle, size = ((min(xs)+max(xs))/2, (min(zs)+max(zs))/2), math.hypot(max(xs)-min(xs), max(zs)-min(zs))
        def seen(heading):
            return [((w[0]+w[2])/2+w[4], (w[1]+w[3])/2+w[5], 2.5) for w in walls if w[4]*math.sin(heading)+w[5]*math.cos(heading) > .3]
        return best(scene, [(0, points, *middle, .35*max(w[6] for w in walls), a, p, min(190, max(90, 40+1.35*size))) for a in AROUND if (points := seen(a)) for p in PITCHES])
    if sign:
        # At the wall that carries the name of the shop, unless other houses stand too close to see it.
        sx, sz, nx, nz = sign
        view = best(scene, front((sx-nz*3, sz+nx*3, sx+nz*3, sz-nx*3, nx, nz), sx, sz), .35)
        if view: return view
    if house and walls:
        return best(scene, [view for wall in walls for view in front(wall, x, z)])
    r = 6 if place["kind"] in OPEN else 3
    points = [(x, z, 1), (x+r, z, 1), (x-r, z, 1), (x, z+r, 1), (x, z-r, 1)]
    return best(scene, [(0, points, x, z, 1, a, p, OPEN.get(place["kind"], 64)) for a in AROUND for p in PITCHES])

def view_street(scene, points):
    """Looks along the street from its middle, so that it lies open between the houses. points are 5 m apart."""
    mx, mz = [sum(p[k] for p in points)/len(points) for k in (0,1)]
    x, z = min(points, key=lambda p: math.dist(p, (mx, mz)))
    axis = .5*math.atan2(2*sum((p[0]-mx)*(p[1]-mz) for p in points), sum((p[0]-mx)**2-(p[1]-mz)**2 for p in points))
    reach = [(p[0]-mx)*math.cos(axis)+(p[1]-mz)*math.sin(axis) for p in points]
    distance = min(420, max(95, 1.15*(max(reach)-min(reach))))
    near = [(*p, 1) for p in points if math.dist(p, (x, z)) < distance*.4][::3]
    along = math.atan2(math.cos(axis), math.sin(axis))
    return best(scene, [(0, near, x, z, 0, a, p, distance) for a in (along, along+math.pi) for p in (.62, .8, 1)])

def groups(items, points, gap):
    """Joins items that come within a distance of each other."""
    found = []
    for item in items:
        near = [g for g in found if any(math.dist(a, b) < gap for other in g for a in points(item) for b in points(other))]
        found = [g for g in found if g not in near]+[[*(i for g in near for i in g), item]]
    return found

def ahead(a, b):
    """The side of b on which a lies, as a word."""
    side = "north" if b[1]-a[1] > abs(a[0]-b[0])*.4 else "south" if a[1]-b[1] > abs(a[0]-b[0])*.4 else ""
    across = "east" if a[0]-b[0] > abs(a[1]-b[1])*.4 else "west" if b[0]-a[0] > abs(a[1]-b[1])*.4 else ""
    return side+"-"+across if side and across else side or across

def index_districts(atlas, local, here):
    found = []
    for d in atlas["districts"]:
        x, z = local(d["x"], d["y"])
        kind, distance = DISTRICTS[d["size"]]
        if not here(x, z): continue
        more = {"lines":on_map([course(x, z)], here)} if d["size"] == "water" else {}
        found.append([d["name"], kind, slug(d["name"]), round(x, 1), round(z, 1), 0, .62, .8, distance, more])
    return found

def named_lines(ways, labels, local):
    """The parts of every street by its name, and which classes of road they are."""
    lines, classes = defaultdict(list), defaultdict(set)
    for way in ways:
        # The only main road without a name is the B11.
        name = way.get("name") or ("B11" if way["highway"] == "primary" else None)
        if name: lines[name].append([local(*p) for p in way["points"]])
        if name: classes[name].add(way["highway"])
    # The snapshot spells some of them with fewer double letters.
    plain = lambda name: re.sub(r"(.)\1", r"\1", slug(name))
    known = {plain(name) for name in lines}
    # Squares and tracks are not among the streets with traffic. The snapshot knows single points and directions of them.
    for name, x, y, dx, dy in labels:
        if plain(name) not in known and not name.startswith(NO_STREET): lines[name].append([local(x-dx*20, y-dy*20), local(x+dx*20, y+dy*20)])
    return lines, classes

def spread(lines):
    """Points along some lines, about 5 m apart."""
    points = []
    for line in lines:
        for a, b in zip(line, line[1:]):
            n = max(1, round(math.dist(a, b)/5))
            points += [(a[0]+(b[0]-a[0])*(k+.5)/n, a[1]+(b[1]-a[1])*(k+.5)/n) for k in range(n)]
    return points

def index_streets(lines, classes, scene, here, district):
    found = []
    for name in sorted(lines):
        # Streets of the same name in two districts are two results.
        parts = {}
        for part in [lines[name]] if name == "B11" else groups(lines[name], lambda line: line, 400): parts.setdefault(district(part[len(part)//2][0]), []).extend(part)
        for town, part in parts.items():
            points = spread(part)
            seen = [p for p in points if here(*p)]
            # A street that only touches the map is not worth a flight.
            if len(seen) < min(6, len(points)): continue
            if len(parts) == 1: note, name_of = "Main road" if name == "B11" else "Street", slug(name)
            else: note, name_of = f"Street in {town}", slug(name)+"-"+slug(town)
            found.append([name, note, name_of, *view_street(scene, seen), street_label(part, classes[name], here)])
    return found

def index_places(atlas, local, here, scene, houses, signs):
    spots = defaultdict(list)
    known = [*atlas["places"], *PLACES]
    for p in known: spots[p["name"], p.get("address") or p.get("near")].append(p)
    at = lambda p: p.get("at") or local(p["x"], p["y"])
    tenants = Counter(p.get("building") for p in known)
    found = []
    for (name, where), same in spots.items():
        # Neighbouring pitches of one ground are one result.
        parts = groups(same, lambda p: [at(p)], 100) if "unnamed" in same[0] else [[p] for p in same]
        centre = [sum(at(p)[k] for p in same)/len(same) for k in (0,1)]
        for p, *_ in parts:
            if not here(*at(p)): continue
            note = [p["kind"]] if p["kind"] != name else []
            if where: note.append(where+(", "+ahead(at(p), centre) if len(parts) > 1 else ""))
            house, sign = houses.get(p.get("building")), signs.get(p["id"])
            view = view_place(scene, p, *at(p), house, sign)
            found.append([name, " · ".join(note) or p["kind"], p["id"], *view, place_label(p, house, tenants[p.get("building")], view[3] if p["id"] in BRANDED else sign and math.atan2(*sign[2:4]), p["kind"] in WHOLE)])
    return sorted(found, key=lambda p: slug(p[0]))

def index(atlas, ways, labels, tiles, local, tile_of, scene, houses, signs):
    """atlas is the town snapshot, ways the streets and labels its street names. houses are the walls by building number,
    signs the place and direction of shop signs by the id of the shop."""
    here = lambda x, z: tile_of(x, z) in tiles
    towns = [(d["name"], local(d["x"], d["y"])) for d in atlas["districts"] if d["size"] != "water"]
    district = lambda p: min(towns, key=lambda t: math.dist(t[1], p))[0]
    found = index_places(atlas, local, here, scene, houses, signs)
    found += [[*site, place_label({"kind":site[1].split(" · ")[0], "category":category}, None, 1, None, False)] for site, category in SITES if here(*site[3:5])]
    found.sort(key=lambda p: slug(p[0]))
    return {"districts":index_districts(atlas, local, here), "streets":index_streets(*named_lines(ways, labels, local), scene, here, district),
            "places":found}

def write(path, found):
    lines = [f'"{kind}":[\n'+",\n".join(json.dumps(e, ensure_ascii=False, separators=(",", ":")) for e in entries)+"\n]" for kind, entries in found.items()]
    path.write_text("{\n"+",\n".join(lines)+"\n}\n")
