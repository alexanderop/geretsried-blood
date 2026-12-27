"""Traffic lights at junctions other than the hand-made one: a head to the right of every lane that has to stop.
OpenStreetMap says where there are signals. The posts and the plan with two phases are invented."""
import math
from land import local
from names import R
from survey.shapes import heading, segment_gap
from survey.tile import tile_of

RANKS = {"primary":5, "secondary":4, "tertiary":3}

def ways_out(ways):
    """Where every node lies, and every way out of it: a unit vector, the rank of its street, may traffic come in along it,
    and does it lead back along the direction in which the street was mapped?"""
    at, arms = {}, {}
    for way in ways:
        line = [local(*q) for q in way["points"]]
        rank = RANKS.get(way["highway"], 1)
        for k, node in enumerate(way["nodes"]):
            at[node] = line[k]
            for j in (k-1, k+1):
                if not 0 <= j < len(line) or math.dist(line[j], line[k]) <= .1: continue
                u, v, _ = heading(line[k], line[j])
                arms.setdefault(node, []).append((u, v, rank, way.get("oneway") != "yes" or j < k, j < k))
    return at, arms

def signals(roads, lines):
    """Yields x, z, the way towards the driver, the phase and the distance from the middle of the street to its edge."""
    drawn = [(a, b, width/20) for kind, width, line in lines if kind&7 < 3 for a, b in zip(line, line[1:]) if math.dist(a, b) > .1]
    half = lambda p: min(drawn, key=lambda s: segment_gap(p, s[0], s[1]))[2]
    at, arms = ways_out(roads["ways"])
    lights = [(sign, at[sign["osm"]]) for sign in roads["signs"] if sign["kind"] == "traffic_signals" and sign["osm"] in at]
    # The junction in the centre is built by hand.
    lights = [q for q in lights if math.dist(q[1], (8, 68)) > 40]
    for sign, p in lights:
        around = [arm for other, q in lights if math.dist(p, q) < 60 for arm in arms[other["osm"]]]
        main = max(around, key=lambda a: a[2])
        here = arms[sign["osm"]]
        crossing = len(here) > 2
        for u, v, _, enters, before in here:
            if not enters or not crossing and sign["direction"] in ("forward", "backward") and before != (sign["direction"] == "forward"): continue
            back = max(half((p[0]+a*9, p[1]+b*9)) for a, b, *_ in here if abs(a*u+b*v) < .8)+3.4 if crossing else 0
            x, z = p[0]+u*back, p[1]+v*back
            side = half((x, z))+.7
            # The driver comes along the arm towards the node: to the right is the left of the way out.
            yield x+v*side, z-u*side, u, v, 0 if abs(u*main[0]+v*main[1]) > .7 else 1, side-.7

def place_signals(tile):
    for x, z, *rest in tile.town.signals:
        if tile_of(x, z) == tile.at: tile.emit(R.signal, x, z, *rest)
