"""Water and gravel banks from the town snapshot, for crop.py and tools/ground.py. They were mapped in OpenStreetMap."""
from functools import cache
from pathlib import Path
import gzip, json, math, struct

raw = gzip.decompress((Path(__file__).parent/"src/data/towns/geretsried.bin").read_bytes())
end = 4+int.from_bytes(raw[:4], "little")
meta = json.loads(raw[4:end])
unit = meta["unit"]
def read(name, planes):
    start, n, typ = meta["sections"][name]
    vals = struct.unpack_from("<"+str(n)+{"u1":"B","i2":"h","u2":"H"}[typ], raw, end+start)
    return iter(zip(*(vals[i:i+n//planes] for i in range(0,n,n//planes))))
def local(x, y):
    """Metres east and south of the Rathaus square, from the metres of the snapshot."""
    return x-54, 253-y

@cache
def rings(kind):
    """The outlines of all areas of one kind, holes included. A point is inside if it lies in an odd number of them."""
    points = read("areaPoints", 2)
    found = [(look, [local(a*unit, b*unit) for a, b in (next(points) for _ in range(n))]) for look, _, n in read("areaRings", 3)]
    # The basins on Karl-Lederer-Platz are built by hand.
    return [ring for look, ring in found if meta["areas"][look&15] == kind and len(ring) > 2 and not all(-60 < x < 160 and -160 < z < 60 for x, z in ring)]
@cache
def edges(kind):
    """Their sides by squares of 40 m."""
    found = {}
    for ring in rings(kind):
        for a, b in zip(ring, ring[1:]+ring[:1]):
            if a == b: continue
            for i in range(math.floor(min(a[0], b[0])/40), math.floor(max(a[0], b[0])/40)+1):
                for j in range(math.floor(min(a[1], b[1])/40), math.floor(max(a[1], b[1])/40)+1): found.setdefault((i, j), []).append((a, b))
    return found
@cache
def strips(kind):
    """The same by strips from west to east."""
    found = {}
    for (_, j), some in edges(kind).items(): found.setdefault(j, set()).update(some)
    return found
def inside(kind, x, z):
    return sum((a[1] > z) != (b[1] > z) and x < a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]) for a, b in strips(kind).get(math.floor(z/40), ()))%2 == 1

def pieces(kind, west, north, east, south):
    """Cuts an area into convex shapes within a rectangle."""
    near = {e for i in range(math.floor(west/40), math.floor(east/40)+1) for j in range(math.floor(north/40), math.floor(south/40)+1) for e in edges(kind).get((i, j), ())}
    near = [(a, b) for a, b in near if max(a[0], b[0]) > west and min(a[0], b[0]) < east and max(a[1], b[1]) > north and min(a[1], b[1]) < south]
    if not near:
        shapes = [[(west, north), (east, north), (east, south), (west, south)]] if inside(kind, (west+east)/2, (north+south)/2) else []
    else:
        # Bands from north to south in which no side begins, ends or leaves the rectangle.
        cuts = {north, south}
        for a, b in near:
            cuts |= {z for z in (a[1], b[1]) if north < z < south}
            for x in (west, east):
                if (a[0]-x)*(b[0]-x) < 0:
                    z = a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])
                    if north < z < south: cuts.add(z)
        cuts, shapes = sorted(cuts), []
        for top, bottom in zip(cuts, cuts[1:]):
            if bottom-top < 1e-6: continue
            middle = (top+bottom)/2
            at = lambda e, z: e[0][0]+(e[1][0]-e[0][0])*(z-e[0][1])/(e[1][1]-e[0][1])
            sides = sorted((e for e in near if (e[0][1] > middle) != (e[1][1] > middle) and west < at(e, middle) < east), key=lambda e: at(e, middle))
            sides = [((west, north), (west, south)), *sides, ((east, north), (east, south))]
            wet = inside(kind, west+1e-7, middle)
            for a, b in zip(sides, sides[1:]):
                if wet and at(b, middle)-at(a, middle) > 1e-4: shapes.append([(at(a, top), top), (at(b, top), top), (at(b, bottom), bottom), (at(a, bottom), bottom)])
                wet = not wet
    return shapes
def halves(shape, line):
    """Both parts of a convex shape along the diagonal x-z = line."""
    for sign in (1, -1):
        part = []
        for a, b in zip(shape, shape[1:]+shape[:1]):
            p, q = sign*(a[0]-a[1]-line), sign*(b[0]-b[1]-line)
            if p >= 0: part.append(a)
            if p*q < 0: part.append((a[0]+(b[0]-a[0])*p/(p-q), a[1]+(b[1]-a[1])*p/(p-q)))
        yield part
def triangles(kind, west, north, east, south, first, step):
    """An area on one tile as triangles, x and z of three corners. Each lies on one flat triangle of the ground, see height() in
    engine/relief.blood. first is the north-west corner of the grid of ground heights."""
    for i in range(math.floor((west-first[0])/step), math.ceil((east-first[0])/step)):
        for j in range(math.floor((north-first[1])/step), math.ceil((south-first[1])/step)):
            x, z = first[0]+i*step, first[1]+j*step
            for shape in pieces(kind, max(west, x), max(north, z), min(east, x+step), min(south, z+step)):
                for part in halves(shape, x-z):
                    for a, b, c in zip(part[:1]*len(part), part[1:], part[2:]):
                        if abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])) > .002: yield *a, *b, *c
