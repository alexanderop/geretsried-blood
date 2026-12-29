"""Geometry of walls, roofs and lines on the plan. A face is one survey triangle as nine numbers: x, height and z of three corners."""
import math

def corners(face):
    return [tuple(face[k:k+3]) for k in (0,3,6)]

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

def slopes(faces):
    return [f for f in faces if not upright(f)]

def turned(a, b):
    return abs((a-b+math.pi/2) % math.pi - math.pi/2)

def covers(f, x, z):
    """Does a triangle, given as three corners, lie above or below a point?"""
    side = [(q[0]-p[0])*(z-p[2])-(q[2]-p[2])*(x-p[0]) for p, q in zip(f, f[1:]+f[:1])]
    # A sliver without area would cover everything.
    return abs(sum(side)) > .01 and (min(side) >= 0 or max(side) <= 0)

def footprint(number, faces):
    """A house from above: its number, the triangles of its roof and how far it reaches."""
    roof = [corners(f) for f in slopes(faces)]
    return number, roof, [pick((p[k] for f in roof for p in f), default=0) for k in (0,2) for pick in (min,max)]

def outline(faces):
    """Ground-floor edges of a building as (ax, az, bx, bz, nx, nz, eaves), normals outwards."""
    found = {}
    for f in faces:
        if not upright(f): continue
        foot = [(f[k], f[k+2]) for k in (0,3,6) if f[k+1] < .3]
        if len(foot) == 2 and math.dist(*foot) > .6:
            key = tuple(sorted((round(x*10), round(z*10)) for x, z in foot))
            found[key] = max(found.get(key, (0,))[0], max(f[1::3])), foot
    roof = [corners(f) for f in slopes(faces)]
    inside = lambda x, z: any(covers(f, x, z) for f in roof)
    for top, ((ax, az), (bx, bz)) in found.values():
        length = math.dist((ax, az), (bx, bz))
        nx, nz = (bz-az)/length, -(bx-ax)/length
        x, z = (ax+bx)/2, (az+bz)/2
        if inside(x+nx*.3, z+nz*.3): nx, nz = -nx, -nz
        if not inside(x+nx*.3, z+nz*.3): yield ax, az, bx, bz, nx, nz, top

def segment_gap(p, a, b):
    t = min(1, max(0, ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/math.dist(a, b)**2))
    return math.dist(p, (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))

def heading(a, b):
    """The way from one point to another as a unit vector, and how long it is."""
    length = math.dist(a, b)
    return (b[0]-a[0])/length, (b[1]-a[1])/length, length

def sides(ring):
    """Every corner of a closed line with the next one."""
    return zip(ring, ring[1:]+ring[:1])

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
