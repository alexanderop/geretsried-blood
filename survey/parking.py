"""Parked cars at the kerb. Occupancy is invented: about every third plot has one, on one side of the street."""
import math
from names import R
from survey.shapes import heading, segment_gap

# Metres per plot.
PLOT = 6.5

def park_cars(tile):
    # Those of the centre were counted on the aerial, see centre.py.
    if tile.home: return
    gates = [r[:2] for r in tile.records(R.garage_door)]
    roads = tile.records(R.road)
    paths = [(r[:2], r[2:4]) for r in tile.records(R.path)]
    for road in roads:
        a, b, half, rank, start, _, line = road[:2], road[2:4], *road[4:]
        if rank not in (1,2) or half < 2.6: continue
        others = [(r[:2], r[2:4], r[4]) for r in roads if r[8] != line and r[4] > 1]
        def room(x, z):
            return tile.holds(x, z) and tile.beside_house(x, z) and tile.free(x, z) and not any(segment_gap((x, z), c, d) < wide+6 for c, d, wide in others) \
                and not any(segment_gap((x, z), c, d) < 3 for c, d in paths) and not any(math.dist((x, z), gate) < 7 for gate in gates)
        ux, uz, length = heading(a, b)
        side = 1 if line%2 else -1
        for k in range(int(start//PLOT)+1, int((start+length)//PLOT)+1):
            t = k*PLOT-start
            if (k*.618034+line*.377)%1 > .36 or t < 3 or t > length-3: continue
            o = half+.75
            x, z = a[0]+ux*t-uz*o*side, a[1]+uz*t+ux*o*side
            if room(x, z): tile.emit(R.parked_car, x, z, ux*side*-1, uz*side*-1, k*7+int(line)*3, 1)
