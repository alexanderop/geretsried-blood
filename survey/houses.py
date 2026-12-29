"""Walls and roofs. A building across a tile border is cut there and continues on the neighbour. Both tiles look at the
whole building, so that its windows, eaves, doors and balconies match."""
from itertools import product
import math
from names import R
from survey.facades import CLOCK_TOWER, ICE_RINK, JOINT, LANDMARKS, PLAIN, SCHOOLS, STYLES, TIMBER, house_seed
from survey.landmarks import DARK, METAL, replaced
from survey.shapes import corners, covers, footprint, sides, slopes, turned, upright
from survey.tile import HALF, House, tile_of

def build_houses(tile):
    for building in tile.town.buildings:
        west, east, north, south = building.reach
        if max(west-tile.x, tile.x-east, north-tile.z, tile.z-south) <= HALF+30: build(tile, building)

def build(tile, building):
    number, points, hall = building.number, building.points, building.number == tile.town.hall
    gaps = [tile.away(x, z) for x, z, _ in points]
    use = min(gaps) < HALF-3 or any(tile.holds(x, z) for x, z, _ in points)
    if not use and min(gaps) >= HALF+30: return
    low = min(p[2] for p in points) + 2
    floor, deepest = footing(tile.town.ground, building, low, hall)
    # Walls end below the ground, the rest is measured from the floor.
    faces = [[v for i in building.indices[k:k+3] for x, z, y in (points[i],) for v in (x, y-low if y-low > -1.9 else deepest, z)] for k in range(0, len(building.indices), 3)]
    tile.footprints.append(footprint(number, faces))
    if not use: return
    # Garages and sheds are lower than 3.4 m.
    height = max(p[2] for p in points) - low
    seed = CLOCK_TOWER if hall else PLAIN if height < 3.4 and number not in STYLES and number not in SCHOOLS and number not in TIMBER and number not in LANDMARKS else house_seed(number)
    cut = any(gap > HALF-.02 for gap in gaps)
    tile.stand(floor)
    for kind, face in tag(faces, seed):
        # Joints between survey blocks show as slim walls on top of roofs: keep them plain.
        low_edge = min(face[1::3])
        if kind >= R.wall and low_edge > 4 and max(face[1::3])-low_edge < .9 and not hall: kind = int(kind)+int(JOINT*1024)/1024
        # A dome is built by hand. From afar the pointed roof of the survey stands there.
        if replaced(number, face): kind += R.far_wall-R.wall if kind >= R.wall else R.far_roof-R.roof
        for piece in tile.clipped(face) if cut else [face]: tile.emit(kind, *piece)
    if not hall and height > 2.2: roof_edges(tile, [face for face in faces if not replaced(number, face)], number in ICE_RINK or number in SCHOOLS or number in METAL, number in DARK)
    if cut: section(tile, [piece for face in faces for piece in tile.clipped(face)])
    tile.houses[number] = House(number, faces, height, tile_of(sum(p[0] for p in points)/len(points), sum(p[1] for p in points)/len(points)), floor)
    if 4.5 < height < 16 and seed < .70: chimneys(tile, faces, number)

def footing(ground, building, low, hall):
    """Height of the ground floor, and how far below it the walls end. A house stands level. On a slope it is dug in a
    little, and its walls reach down on the other side."""
    points, between = building.points, lambda a, b, t: ground.at(a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)
    # The Rathaus is where all heights are measured from.
    floor = 0
    if not hall:
        soil = [ground.at(x, z) for x, z, _ in points]
        floor = max(sum(soil)/len(soil), max(soil)-.35)
        # The ground can be higher between two corners of a long wall than at both.
        for k in range(0, len(building.indices), 3):
            foot = [q for q in (points[i] for i in building.indices[k:k+3]) if q[2] < low+.3]
            if len(foot) == 2: floor = max(floor, *(between(*foot, t)-.5 for t in (.25,.5,.75)))
    # And lower.
    west, east, north, south = building.reach
    lowest = min(ground.at(west+(east-west)*i/8, north+(south-north)*j/8) for i, j in product(range(9), repeat=2))
    return floor, min(-2, lowest-floor-.5)

def tag(faces, seed):
    """Give near-parallel walls of one building the same direction, so window rows
    continue across survey triangles. Packed as wall record + step + fraction for city.vert."""
    found = [(f, upright(f)) for f in faces]
    axes = []
    for angle, _ in sorted((w for _, w in found if w), key=lambda w: -w[1]):
        if all(turned(angle, a) > .14 for a in axes): axes.append(angle)
    for f, w in found:
        if w is None: yield R.roof+seed, f; continue
        axis = min(axes, key=lambda a: turned(w[0], a))
        # The fraction is a multiple of 1/1024, exact in float32 up to 8192.
        yield R.wall+round(axis/math.pi*2000)+min(int(seed*1024), 1018)/1024, f

def section(tile, faces):
    """Close the houses that the tile edge cuts through: from each cut roof edge to the ground."""
    edges = [(axis, limit+sign*(tile.x, 0, tile.z)[axis], sign) for (axis, sign), limit in tile.limits.items()]
    for a, b in (side for f in slopes(faces) for side in sides(corners(f))):
        on_edge = any(abs(sign*a[c]-edge) < .01 and abs(a[c]-b[c]) < .001 for c, edge, sign in edges)
        if on_edge and math.dist(a, b) > .05 and max(a[1], b[1]) > .5: tile.emit(R.section, *a, *b)

def chimneys(tile, faces, number):
    """One or two chimneys on the ridge of a pitched roof."""
    roof = slopes(faces)
    top = max(max(f[1::3]) for f in faces)
    a, b = max((side for f in roof for side in sides(corners(f))), key=lambda e: (min(e[0][1], e[1][1]) > top-.4)*math.dist(e[0][::2], e[1][::2]))
    length = math.dist(a[::2], b[::2])
    if length < 5 or abs(a[1]-b[1]) > .5 or max(max(f[1::3])-min(f[1::3]) for f in roof) < 1: return
    u, v = (b[0]-a[0])/length, (b[2]-a[2])/length
    for t in ((.3,.74) if length > 13 else (.32+.3*(number%3)/2,)):
        x, z = a[0]+(b[0]-a[0])*t, a[2]+(b[2]-a[2])*t
        if tile.away(x, z) < HALF+1: tile.emit(R.chimney, x, max(a[1], b[1])-.15, z, u, v)

def roof_edges(tile, faces, metal=False, dark=False):
    """Emit the edges where a roof meets a wall, for eaves, gables and parapets."""
    key = lambda *ends: frozenset(tuple(round(c*20) for c in q) for q in ends)
    roof = [corners(f) for f in slopes(faces)]
    walls = {key(a, b) for f in faces if upright(f) for a, b in sides(corners(f))}
    # An edge between two roof triangles is a ridge or a diagonal, not an outer edge.
    shared = {}
    for a, b in (side for f in roof for side in sides(f)): shared[key(a, b)] = shared.get(key(a, b), 0)+1
    for f in roof:
        for k in range(3):
            a, b, c = f[k], f[(k+1)%3], f[(k+2)%3]
            length = math.hypot(b[0]-a[0], b[2]-a[2])
            if length < .8 or min(a[1],b[1]) < 1.9 or key(a, b) not in walls or shared[key(a, b)] > 1: continue
            u, v, pitch = fall(a, b, c, length)
            if pitch is None: continue
            # Survey blocks are split by internal walls: skip edges where roof continues.
            x, y, z = (a[0]+b[0])/2+u*.4, (a[1]+b[1])/2, (a[2]+b[2])/2+v*.4
            if any(covers(g, x, z) and max(p[1] for p in g) > y-.5 for g in roof): continue
            if not tile.crosses((a[0], a[2]), (b[0], b[2]), HALF+1): continue
            level = abs(b[1]-a[1]) < .12*length
            tile.emit(R.eave, *a, *b, u, v, -1 if metal or level and pitch < .07 else (pitch if level else 0)+10*dark)

def fall(a, b, c, length):
    """The way out over the edge a, b of a roof triangle, and its pitch. None for slivers and for roofs that rise outwards."""
    u, v = (b[2]-a[2])/length, -(b[0]-a[0])/length
    depth = (c[0]-a[0])*u+(c[2]-a[2])*v
    if depth > 0: u, v, depth = -u, -v, -depth
    if depth > -.3: return u, v, None
    # Height of the third corner above the edge line gives the pitch.
    t = ((c[0]-a[0])*(b[0]-a[0])+(c[2]-a[2])*(b[2]-a[2]))/length**2
    pitch = (c[1]-(a[1]+(b[1]-a[1])*t))/-depth
    return u, v, pitch if pitch >= -.05 else None
