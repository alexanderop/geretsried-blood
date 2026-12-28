"""Water, trees and gardens."""
import math
from land import inside, local, meta, read, rings, triangles
from names import R
from survey.centre import tree_here
from survey.ground import STEP
from survey.shapes import heading, segment_gap, sides
from survey.tile import HALF, tile_of

# West, north, east and south of where the photo shows the Loisach-Isar canal drained for repairs. The Loisach beside it is not.
DRAINED = (-3530, -2360, -3400, -2015), (-3476, -2425, -3400, -2360), (-3434, -2600, -2900, -2425)

def draw_water(tile):
    """Triangles of water, and whether the photo shows the bed instead."""
    ground = tile.town.ground
    for corners in triangles("water", tile.x-HALF, tile.z-HALF, tile.x+HALF, tile.z+HALF, (ground.west, ground.north), STEP):
        x, z = sum(corners[0::2])/3, sum(corners[1::2])/3
        tile.emit(R.water, *corners, any(west < x < east and north < z < south for west, north, east, south in DRAINED))

def plant_trees(tile):
    shores = [(a, b) for ring in rings("water") for a, b in sides(ring) if a != b and tile.crosses(a, b, HALF+20)]
    for x, z, height, kind in tile.town.trees:
        if tile.away(x, z) > HALF+9: continue
        spot = ashore(shores, *beside_ways(tile, x, z))
        if spot is None or not tile.holds(*spot): continue
        tree = tree_here(tile, *spot, height, kind)
        if tree: tile.emit(R.tree, *spot, *tree)

def survey_trees():
    """Yields x, z, height and kind: 0 broadleaf, 1 conifer."""
    trees = read("trees",4)
    for column, line, n in read("treeChunks",3):
        for _ in range(n):
            a, b, h, _ = next(trees)
            yield *local(column*meta["chunk"]+a-(meta["columns"]-1)*meta["step"]/2, line*meta["chunk"]+b-(meta["rows"]-1)*meta["step"]/2), h&63, h>>6

def ashore(shores, x, z):
    """A trunk in a brook is moved to its bank. None if it stands far out in the water."""
    if not inside("water", x, z): return x, z
    a, b = min(shores, key=lambda e: segment_gap((x, z), *e), default=((1e9,0), (2e9,0)))
    gap, (u, v, _) = segment_gap((x, z), a, b), heading(a, b)
    step = math.copysign(gap+.8, (x-a[0])*v-(z-a[1])*u)
    return (x-v*step, z+u*step) if gap < 6 else None

def beside_ways(tile, x, z):
    """The survey saw crowns. A trunk in the middle of a street or path is moved to its edge."""
    for a, b, half in tile.ways:
        if segment_gap((x, z), a, b) > half+.7: continue
        u, v, _ = heading(a, b)
        off = (x-a[0])*-v+(z-a[1])*u
        step = math.copysign(half+1, off)-off
        x, z = x-v*step, z+u*step
    return x, z

def plant_gardens(tile):
    """Hedges, fences and what stands in the gardens, from tools/gardens.py."""
    for x, z, turn, kind in tile.town.gardens:
        at = local(x, z)
        if tile_of(*at) == tile.at and all(math.dist(at, s) > 3.2 for s in tile.shelters): tile.emit(R.garden, *at, math.cos(math.radians(turn)), math.sin(math.radians(turn)), kind)
