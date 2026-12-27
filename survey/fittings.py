"""Doors, garage doors and balconies hang on the surveyed walls."""
from typing import NamedTuple
import math
from names import R
from survey.facades import BLANK, CORRUGATED, RAILS, STYLES, TONES
from survey.shapes import outline, upright
from survey.tile import HOME

# Height of a storey, and the distance between two columns of windows across the whole town.
STOREY, WINDOWS = 3.12, 3.15

class Wall(NamedTuple):
    """One side of a house on the ground, see outline()."""
    a: tuple
    b: tuple
    nx: float
    nz: float
    eaves: float
    def size(self): return math.dist(self.a, self.b)
    def at(self, t): return self.a[0]+(self.b[0]-self.a[0])*t, self.a[1]+(self.b[1]-self.a[1])*t
    def middle(self): return (self.a[0]+self.b[0])/2, (self.a[1]+self.b[1])/2

def walls_of(house):
    return [Wall((ax, az), (bx, bz), nx, nz, eaves) for ax, az, bx, bz, nx, nz, eaves in outline(house.faces)]

def hang_fittings(tile):
    for house in tile.houses.values():
        if house.number in BLANK or house.number == tile.town.hall or house.number in STYLES and house.number != CORRUGATED: continue
        walls = [w for w in walls_of(house) if w.size() > 2.4 and tile.free(w.middle()[0]+w.nx*1.5, w.middle()[1]+w.nz*1.5, house.number)]
        if not walls: continue
        tile.stand(house.floor)
        if house.height < 5.2: garage(tile, house, walls)
        elif house.height <= 16: front_door(tile, house, walls); balconies(tile, house, walls)

def toward(tile, wall):
    """Distance to the nearest street, and how far the wall turns towards it."""
    distance, dx, dz, *_ = tile.toward_road(*wall.middle())
    return distance, dx*wall.nx, dz*wall.nz

def garage(tile, house, walls):
    # It opens to the side with a drive: short and close to a street.
    def cost(w):
        distance, dx, dz = toward(tile, w)
        return distance+w.size()*.4-4*max(0, dx+dz)
    w = min(walls, key=cost)
    doors = max(1, min(4, round(w.size()/3.1)))
    for k in range(doors): tile.hang(R.garage_door, *w.at((k+.5)/doors), w.nx, w.nz, min(2.5, w.size()/doors-.35), house.number%4)

def front_door(tile, house, walls):
    # It sits in the long wall that looks at the street.
    def fit(w):
        _, dx, dz = toward(tile, w)
        return w.size()*(1.2+dx+dz)
    w = max(walls, key=fit)
    # Between two columns of windows.
    ux, uz = (w.b[0]-w.a[0])/w.size(), (w.b[1]-w.a[1])/w.size()
    x, z = w.middle()
    s = x*ux+z*uz
    shift = round(s/WINDOWS)*WINDOWS-s
    x, z = x+ux*shift, z+uz*shift
    panels = TONES.get(house.number) == 6 and house.number < 5700
    tile.hang(R.front_door, x, z, w.nx, w.nz, 1 if panels else 0, house.number%5)
    if panels: tile.hang(R.balcony, x, z, w.nx, w.nz, 3.0, 3.35, 2)

def balconies(tile, house, walls):
    # Blocks of flats outside the centre get them by rule, not from photographs. Schools and halls cover more ground.
    ground = sum(abs((f[3]-f[0])*(f[8]-f[2])-(f[5]-f[2])*(f[6]-f[0]))/2 for f in house.faces if not upright(f))
    flats = house.owner != HOME and ground < 1000 and house.height > 8.5 and max(w.size() for w in walls) > 13
    rails = RAILS.get(house.number, house.number%3 if flats else None)
    if rails is None: return
    # Loggias and balconies are on the sunny side.
    w = max([w for w in walls if w.size() > 6] or walls, key=lambda w: w.size()*(1+w.nx*-.35+w.nz*.75))
    floors = max(1, int((w.eaves-.6)/STOREY)-(0 if w.eaves > 5 else 1))
    count = max(1, round(w.size()/7.2))
    for k in range(count):
        for floor in range(1, floors+1):
            if floor*STOREY+2.2 < w.eaves+.8: tile.hang(R.balcony, *w.at((k+.5)/count), w.nx, w.nz, 3.4, floor*STOREY+.22, rails)
