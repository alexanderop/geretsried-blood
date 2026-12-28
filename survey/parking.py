"""Parked cars at the kerb. Occupancy is invented: about every third plot has one, on one side of the street."""
import math
from names import R
from survey.shapes import heading, segment_gap
from survey.stops import CLEAR

# Metres per plot.
PLOT = 6.5

def park_cars(tile):
    # Those of the centre were counted on the aerial, see centre.py.
    if tile.home: return
    # Keep clear of garages and bus stops.
    gates = [(r[:2], 7) for r in tile.records(R.garage_door)]+[(stop, CLEAR) for stop in tile.stops]
    roads = tile.records(R.road)
    paths = [(r[:2], r[2:4], 3) for r in tile.records(R.path)]
    for road in roads:
        a, b, half, rank, start, _, line = road[:2], road[2:4], *road[4:]
        if rank not in (1,2) or half < 2.6: continue
        # What must not be blocked, and how much room it needs from its middle.
        blocked = [(r[:2], r[2:4], r[4]+6) for r in roads if r[8] != line and r[4] > 1]+paths
        ux, uz, length = heading(a, b)
        side = 1 if line%2 else -1
        for k in range(int(start//PLOT)+1, int((start+length)//PLOT)+1):
            t = k*PLOT-start
            if (k*.618034+line*.377)%1 > .36 or t < 3 or t > length-3: continue
            o = half+.75
            x, z = a[0]+ux*t-uz*o*side, a[1]+uz*t+ux*o*side
            if not tile.holds(x, z) or not tile.beside_house(x, z) or not tile.free(x, z): continue
            if any(segment_gap((x, z), c, d) < gap for c, d, gap in blocked) or any(math.dist((x, z), gate) < room for gate, room in gates): continue
            tile.emit(R.parked_car, x, z, ux*side*-1, uz*side*-1, k*7+int(line)*3, 1)
