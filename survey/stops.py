"""Bus stops from OpenStreetMap (geretsried-buses.json): a sign and a timetable at each, and a shelter or a bench where they are mapped.
Mapped is one point per stop. That the sign stands at the kerb there and the shelter some metres behind it is a rule.
On the B11 every stop has a bay in the DOP20 photo. Their size is a rule as well."""
import math
from land import local
from names import names, R
from survey.shapes import heading, segment_gap
from survey.tile import HALF, on_map, tile_of

# Nobody may park this many metres before and after the sign.
CLEAR = 17
# Where the middle of the shelter may be: metres against the direction of travel, and from the kerb to its middle.
SPOTS = [(back, away) for away in (2.95, 3.6, 4.4) for back in (5, 7, 3.4, 9, 11, -4, -6)]

def kerb_at(roads, x, z):
    """The point at the kerb beside a stop, the way towards the street, and the direction of travel. None if no street is near."""
    gap, a, b, half = min(((segment_gap((x, z), r[:2], r[2:4])-r[4], r[:2], r[2:4], r[4]) for r in roads), default=(1e9, 0, 0, 0))
    if gap > 9: return None
    u, v, _ = heading(a, b)
    off = (x-a[0])*-v+(z-a[1])*u
    # Traffic keeps to the right, so the stop is on the right of those who call at it.
    if off < 0: u, v, off = -u, -v, -off
    return x+v*(off-half), z-u*(off-half), v, -u, u, v

# Half the width of a bay, half its length without the slanted ends, and how long those are.
BAY, REACH, SLANT = 1.65, 14, 24

def draw_bay(tile, roads, x, z):
    """A bay for the bus beside the B11, so that cars can pass. It leaves the lane beside it free."""
    road = min(roads, key=lambda r: segment_gap((x, z), r[:2], r[2:4]))
    u, v, _ = heading(road[:2], road[2:4])
    off = (x-road[0])*-v+(z-road[1])*u
    if off < 0: u, v, off = -u, -v, -off
    lane = 0 if tile.town.lines[int(road[8])][0]&16 else min(1.75, road[4]/2)
    out = max(lane+4, road[4]+.2)-BAY-off
    px, pz = x-v*out, z+u*out
    ends = [(px+u*s-v*d, pz+v*s+u*d) for s, d in ((-7-REACH-SLANT, -3), (-7-REACH, 0), (REACH-7, 0), (REACH-7+SLANT, -3))]
    for a, b in zip(ends, ends[1:]):
        # The start of the measure is chosen so that no lamp stands there.
        tile.emit(R.road, *a, *b, BAY, 0, -17.9, 999, -1)
        tile.ways.append((a, b, BAY))

def draw_bays(tile):
    """Before trees are planted, so that none stands in a bay. A bay may reach over the edge of a tile."""
    # Those at the Rathaus are part of the junction, which is drawn by hand.
    if tile.home: return
    # Its carriageways are the wide ones among the main roads of the survey.
    roads = [r for r in tile.records(R.road) if r[5] == 0 and r[4] > 2.5]
    for stop in tile.town.stops:
        x, z = local(*stop["at"])
        if roads and tile.away(x, z) < HALF+60 and on_map(x, z) and beside_b11(tile, stop["at"]): draw_bay(tile, roads, x, z)

def beside_b11(tile, at):
    """Is a stop on the B11, the only primary road of the town?"""
    return any(a != b and segment_gap(at, a, b) < 14 for way in tile.town.ways if way["highway"] == "primary" for a, b in zip(way["points"], way["points"][1:]))

def place_stops(tile):
    roads = [r for r in tile.records(R.road) if r[5] < 3]
    for stop in tile.town.stops:
        x, z = local(*stop["at"])
        if tile.away(x, z) < HALF+CLEAR: tile.stops.append((x, z))
        spot = kerb_at(roads, x, z) if tile_of(x, z) == tile.at and on_map(x, z) else None
        if spot: furnish(tile, roads, stop, *spot)

def furnish(tile, roads, stop, x, z, fx, fz, u, v):
    """x and z are at the kerb, fx and fz lead into the street, u and v along it."""
    def put(kind, back, away): tile.emit(R.item, x-u*back-fx*away, z-v*back-fz*away, names["items"].index(kind), fx, fz)
    # In the centre signs and shelters are built by hand, and on the B11 also a pylon with the timetable.
    if not tile.home or z < 0: put("timetable", 1.6, 1.95)
    if tile.home: return
    put("stop_sign", 0, .9)
    wanted = "shelter" if stop.get("shelter") else "bench" if stop.get("bench") else None
    if not wanted: return
    ways = [*roads, *(r for r in tile.records(R.path))]
    trees = [r[:2] for r in tile.records(R.tree)]
    for back, away in SPOTS:
        ground = [(x-u*(back+s)-fx*(away+d), z-v*(back+s)-fz*(away+d)) for s in (-2.3, 0, 2.3) for d in (-.9, .9)]
        if not all(tile.free(*q) and tile.away(*q) < HALF and all(segment_gap(q, r[:2], r[2:4]) > r[4]+.4 for r in ways) and all(math.dist(q, t) > 1.2 for t in trees) for q in ground): continue
        put(wanted, back, away)
        tile.shelters.append((x-u*back-fx*away, z-v*back-fz*away))
        return
    print("No room for the", wanted, "at", stop["name"], round(x), round(z))
