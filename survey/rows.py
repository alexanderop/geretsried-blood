"""The houses around Königsberger Weg 4: rows of flats, the tower, garages and sheds. Which house has which colours was seen in
Apple Look Around and Street View. The fronts follow the surveyed walls, engine/rows.blood builds what is on them."""
import math
from typing import NamedTuple
from names import R
from survey.facades import BLANK
from survey.shapes import outline

# In the order of "paint" in city.frag. The one left out is the taupe of the tower, which only rows.blood needs.
OCHRE, LIME, YELLOW, BLUE, SALMON, TERRACOTTA, CREAM, SPRING, _, SKY, MIST, WHITE = range(12)
# What rows.blood builds on a wall.
DOORS, GARDENS, GABLE, TOWER, DECK_WALL, DECK_OPEN, GARAGE, SHED, LOG = range(9)

class Row(NamedTuple):
    # The way the side with the doors faces.
    front: tuple
    base: int
    trim: int
    stairs: int

NORTH_EAST, NORTH_WEST = (.62, -.79), (-.62, -.78)
ROWS = {number: Row(NORTH_EAST, WHITE, OCHRE, WHITE) for number in (10161, 10162, 10163)}
ROWS |= {number: Row((.72, -.69), WHITE, LIME, WHITE) for number in (10143, 3851)}
ROWS |= {number: Row(NORTH_WEST, WHITE, YELLOW, WHITE) for number in (10166, 10235, 10237)}
ROWS |= {number: Row(NORTH_WEST, WHITE, BLUE, WHITE) for number in (10165, 10167)}
ROWS |= {10150: Row((-.71, -.70), SALMON, SALMON, SKY), 10168: Row((-.71, -.70), SKY, SKY, SALMON),
         10149: Row((-.77, -.64), CREAM, OCHRE, TERRACOTTA), 10148: Row((-.77, -.64), SPRING, SPRING, MIST),
         10147: Row((-.81, -.59), CREAM, OCHRE, WHITE), 10146: Row((-.81, -.59), CREAM, OCHRE, WHITE),
         10144: Row((-.83, -.55), CREAM, OCHRE, CREAM), 10145: Row((-.83, -.55), CREAM, OCHRE, CREAM),
         3922: Row((-.83, -.55), YELLOW, OCHRE, YELLOW), 3923: Row((-.83, -.55), YELLOW, OCHRE, YELLOW)}
TOWER_BLOCK, PARKING = 10164, 10873
GARAGES, SHEDS = (10262, 10894), (10246, 10263, 10900)
# Trunks on concrete feet that keep cars off the grass, as ends in metres.
LOGS = [(1712.6, 1799.2, 1715.2, 1802.8), (1717.0, 1804.6, 1719.8, 1807.6), (1722.0, 1809.8, 1725.0, 1812.4), (1806.5, 1840.2, 1810.4, 1838.0), (1846.5, 1807.5, 1850.4, 1804.0)]
# How far from the middle of the street they lie.
VERGE = 4.1
BLANK |= {*ROWS, TOWER_BLOCK, PARKING, *GARAGES, *SHEDS}

def build(tile):
    for number, house in tile.houses.items():
        if number in ROWS: tile.stand(house.floor); row(tile, house, walls_of(house), ROWS[number])
        elif house.owner == tile.at and number in SINGLE:
            tile.stand(house.floor)
            for wall in walls_of(house): put(tile, wall, *SINGLE[number](wall))
    for log in LOGS: lay(tile, *log)

def walls_of(house): return [wall for wall in outline(house.faces) if math.dist(wall[:2], wall[2:4]) > 1]
def deck(wall):
    """Closed towards the street and the flats, open towards the ramp."""
    x, z, *_, nx, nz, top = wall
    closed = nz > .3 and (x+wall[2])/2 > 1718 or nx > .5 and z > 1787
    return DECK_WALL if closed else DECK_OPEN, WHITE, top
# What stands alone: a rule that turns a wall into its kind, colour and height.
SINGLE = {TOWER_BLOCK: lambda wall: (TOWER,), PARKING: deck}
SINGLE |= dict.fromkeys(GARAGES, lambda wall: (GARAGE, YELLOW, wall[6]))
SINGLE |= dict.fromkeys(SHEDS, lambda wall: (SHED, WHITE, wall[6]))

def lay(tile, *log):
    """A trunk beside the street, unless a car stands there."""
    ends = []
    for x, z in (log[:2], log[2:]):
        gap, dx, dz, *_ = tile.toward_road(x, z)
        step = max(0, VERGE-gap)
        ends.append((x-dx*step, z-dz*step))
    a, b = ends
    middle = (a[0]+b[0])/2, (a[1]+b[1])/2
    if not tile.holds(*middle) or any(math.dist(middle, car[:2]) < 4.5 for car in tile.records(R.parked_car)): return
    tile.stand(tile.town.ground.at(*middle))
    tile.emit(R.facade, *a, math.atan2(b[1]-a[1], b[0]-a[0]), math.dist(a, b), 0, LOG, 0, 0)

def row(tile, house, walls, look):
    turned = lambda wall, way: wall[4]*way[0]+wall[5]*way[1]
    (x, z), back = look.front, (-look.front[0], -look.front[1])
    for way, kind in ((look.front, DOORS), (back, GARDENS)):
        side = [wall for wall in walls if turned(wall, way) > .95]
        if side: emit(tile, house, side, kind, look)
    for way in ((z, -x), (-z, x)):
        # Only the ends of a row are open, between its houses there is no gap.
        ends = [wall for wall in walls if turned(wall, way) > .9 and tile.free((wall[0]+wall[2])/2+wall[4], (wall[1]+wall[3])/2+wall[5], house.number)]
        if ends: emit(tile, house, ends, GABLE, look)

def emit(tile, house, side, kind, look):
    """One front from several pieces of wall in about one plane. The gap between them is where the stairs are."""
    nx, nz = (sum(wall[k] for wall in side) for k in (4, 5))
    size = math.hypot(nx, nz)
    nx, nz = nx/size, nz/size
    # To the right, seen from outside.
    u, v = nz, -nx
    spans = sorted(sorted(x*u+z*v for x, z in (wall[:2], wall[2:4])) for wall in side)
    left, right, plane = spans[0][0], max(s[1] for s in spans), max(x*nx+z*nz for wall in side for x, z in (wall[:2], wall[2:4]))
    gaps = [(b[0]-a[1], (a[1]+b[0])/2-left) for a, b in zip(spans, spans[1:])]
    stairs = max(gaps)[1] if gaps and max(gaps)[0] > 1 else (right-left)/2
    # On some houses the stairs stand out a little.
    corners = [(f[k]*u+f[k+2]*v-left, f[k]*nx+f[k+2]*nz-plane) for f in house.faces for k in (0,3,6) if f[k+1] < 7]
    ahead = max((s for t, s in corners if abs(t-stairs) < 1.8 and s < 2.5), default=0) if kind == DOORS else 0
    x, z = u*left+nx*plane, v*left+nz*plane
    if tile.away(x+u*(right-left)/2, z+v*(right-left)/2) > tile.limits[0,1]: return
    tile.emit(R.facade, x, z, math.atan2(v, u), right-left, stairs, kind, look.base+16*look.trim+256*look.stairs, max(0, ahead))

def put(tile, wall, kind, base=WHITE, height=0):
    ax, az, bx, bz, nx, nz, *_ = wall
    if (bx-ax)*nz-(bz-az)*nx < 0: ax, az, bx, bz = bx, bz, ax, az
    tile.emit(R.facade, ax, az, math.atan2(-nx, nz), math.dist((ax, az), (bx, bz)), 0, kind, base, height)
