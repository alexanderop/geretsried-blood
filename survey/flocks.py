"""Where birds circle: over the houses and over the rivers. engine/weather.blood flies them, from the time alone."""
import math
from names import names, R
from survey.tile import HALF

# How far a flock gets from the middle of its circle.
REACH = names["weather"]["flock"]
# A tile with fewer houses, or fewer square metres of water, has none of its own.
HOUSES, WATER = 40, 6000

def waters(tile):
    """Area and middle of every triangle of water on the tile."""
    for ax, az, bx, bz, cx, cz, *_ in tile.records(R.water):
        yield abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax))/2, (ax+bx+cx)/3, (az+bz+cz)/3

def highest(tile, x, z):
    """Top of the highest roof or tree below a flock."""
    roofs = (floor+max(face[1::3]) for floor, face in tile.roofs if any(math.dist((x, z), face[k:k+3:2]) < REACH+20 for k in (0,3,6)))
    trees = (tile.town.ground.at(a, b)+high for a, b, high in tile.crowns if math.dist((x, z), (a, b)) < REACH+10)
    return max(tile.town.ground.at(x, z), *roofs, *trees)

def flock_over(tile):
    """x, z, the highest thing below, how many, 0 for rooks or 1 for gulls, and a seed. None where neither houses nor water are."""
    water = list(waters(tile))
    gulls = sum(area for area, *_ in water) > WATER
    if not gulls and sum(house.height > 3.4 for house in tile.houses.values()) < HOUSES: return None
    x, z = tile.x, tile.z
    if gulls:
        # The circle stays on the tile, whose roofs and trees are known here.
        room = HALF-REACH-6
        _, wet, deep = min(water, key=lambda w: math.dist(w[1:], (tile.x, tile.z)))
        x, z = tile.x+max(-room, min(room, wet-tile.x)), tile.z+max(-room, min(room, deep-tile.z))
    seed = (tile.at[0]*.618034+tile.at[1]*.754878+.31) % 1
    return [round(x, 1), round(z, 1), math.ceil(highest(tile, x, z)), 7+int(seed*5), int(gulls), round(seed, 3)]

def flocks(tiles):
    """At most one flock for every two by two tiles, so that there are never too many in view. The first tile that qualifies gets it."""
    found = {}
    for tile in tiles:
        block = tile.at[0]//2, tile.at[1]//2
        flock = None if block in found else flock_over(tile)
        if flock: found[block] = tile.at, flock
    return dict(found.values())
