"""Streets from the survey and OpenStreetMap, foot and cycle paths."""
from pathlib import Path
import json, math
from land import local, read, unit
from names import R
from survey.shapes import segment_gap
from survey.tile import HALF

# Where DOP20 and the photographs show a street in another place than both maps: the middle of its carriageway and half its width, see "carriageway" in
# geretsried-sudetenstrasse.json. tools/roads.py moves the points of OpenStreetMap onto the same line, so that the cars drive there as well.
MEASURED = json.loads((Path(__file__).parent.parent/"src/data/towns/geretsried-sudetenstrasse.json").read_text())["carriageway"]

def beside(line, p, reach=5): return any(segment_gap(p, a, b) < reach for a, b in zip(line, line[1:]))
def onto(line, p):
    """The point of a line that is nearest to p."""
    def nearest(a, b):
        t = min(1, max(0, ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/math.dist(a, b)**2))
        return a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
    return min((nearest(a, b) for a, b in zip(line, line[1:])), key=lambda q: math.dist(p, q))
def straightened(ways):
    """Moves the points of a measured street in OpenStreetMap, and with them the ends of the streets that join it."""
    line = [(x+54, 253-z) for x, z in MEASURED["points"]]
    main = next(way for way in ways if way["osm"] == MEASURED["osm"])
    moved = {node: [round(v, 1) for v in onto(line, p)] for node, p in zip(main["nodes"][1:-1], main["points"][1:-1])}
    for way in ways: way["points"] = [moved.get(node, p) for node, p in zip(way["nodes"], way["points"])]
    return ways

# Drawn streets: kind, width in decimetres and points. kind&7 is 0 for main roads, 1 secondary and 2 residential
# streets, 3 drives, 4 and 5 tracks; 8 marks a bridge and 16 a one-way street.
def drawn_streets(ways):
    lines = list(surveyed())
    return lines+list(missing(ways, lines))

def surveyed():
    points = read("roadPoints",2)
    for kind, width, n in read("roads",3):
        line = [local(a*unit,b*unit) for a,b in (next(points) for _ in range(n))]
        # Martin-Luther-Weg is about 5 m wide on the aerial, the survey class says less.
        if any(math.dist(q, (104.4, 26.2)) < 2 for q in line): width = max(width, 50)
        if kind == 1 and len(line) > 2 and all(beside(MEASURED["points"], q) for q in line): width, line = MEASURED["half"]*20, [tuple(q) for q in reversed(MEASURED["points"])]
        yield kind, width, line

def missing(ways, lines):
    """Public streets that the survey lacks, mostly along the edge of the town. OpenStreetMap has them; their width is a guess."""
    known = {}
    cell = lambda p, i=0, j=0: (int(p[0]//20)+i, int(p[1]//20)+j)
    for _, _, line in lines:
        for a, b in zip(line, line[1:]):
            if math.dist(a, b) <= .1: continue
            for q in {cell((a[0]+(b[0]-a[0])*t/16, a[1]+(b[1]-a[1])*t/16)) for t in range(17)}: known.setdefault(q, []).append((a, b))
    lacks = lambda p: all(segment_gap(p, a, b) > 4 for i in (-1,0,1) for j in (-1,0,1) for a, b in known.get(cell(p, i, j), ()))
    looks = {"primary":(0,64), "secondary":(1,70), "tertiary":(1,70)}
    for way in ways:
        if way["highway"] == "pedestrian" or "tunnel" in way or way.get("access") in ("private", "no"): continue
        kind, width = looks.get(way["highway"].removesuffix("_link"), (2,50))
        if way.get("lanes") == "1" or way["highway"].endswith("_link"): width = 32
        for run in stretches([local(*p) for p in way["points"]], lacks):
            if sum(map(math.dist, run, run[1:])) > 15: yield kind, width, run

def stretches(line, lacks):
    """The parts of a street that the survey lacks, looked at every five metres."""
    run = []
    for a, b in zip(line, line[1:]):
        parts = max(1, math.ceil(math.dist(a, b)/5))
        for k in range(parts):
            p, q = [(a[0]+(b[0]-a[0])*t/parts, a[1]+(b[1]-a[1])*t/parts) for t in (k, k+1)]
            here = lacks(((p[0]+q[0])/2, (p[1]+q[1])/2))
            if here and (not run or k == 0): run.append(p)
            if not here and run:
                yield [*run, p]
                run = []
    if run: yield [*run, line[-1]]

def draw_streets(tile):
    for i, (kind, width, line) in enumerate(tile.town.lines):
        total, start = sum(map(math.dist, line, line[1:])), 0
        for a, b in zip(line, line[1:]):
            length = math.dist(a, b)
            # Houses near the border look at streets on both sides of it.
            if length > .1 and kind&7 in (1,2) and tile.crosses(a, b, HALF+100): tile.streets.append((a, b))
            if length > .1 and tile.crosses(a, b, 240):
                tile.emit(R.road, *a, *b, width/20, kind&7, start, total, i)
                if kind&7 < 3: tile.ways.append((a, b, width/20))
            start += length

def draw_paths(tile):
    """Foot and cycle paths. Surface 0 asphalt, 1 slabs or concrete, 2 gravel."""
    for path in tile.town.paths:
        line = [local(*q) for q in path["points"]]
        surface = {"asphalt":0, "concrete":1, "paving_stones":1, "sett":1}.get(path["surface"], 0 if path["bicycle"] == "designated" else 2)
        if path["highway"] == "steps": surface = 1
        if path["highway"] == "path" and path["surface"] == "ground": surface = 2
        half = 1.3 if path["bicycle"] == "designated" else 1.5 if path["highway"] == "track" else .95
        for a, b in zip(line, line[1:]):
            if math.dist(a, b) > .2 and tile.crosses(a, b, HALF+5):
                tile.emit(R.path, *a, *b, half, surface)
                tile.ways.append((a, b, half-.5))
