"""One tile of the map while it is cropped: its records so far, and what the later steps must know about it."""
from typing import NamedTuple
import math, struct
from names import names, R
from survey.shapes import corners, covers, slopes

# Tiles are counted east and south from the Rathaus square. The first is the reference district with its hand-built
# details, see centre.py. tools/tile.py fetches the data for a new one.
TILE, TILES, HOME = names["tile"], [tuple(at) for at in names["tiles"]], (0,0)
HALF = TILE/2

def tile_of(x, z):
    return round(x/TILE), round(z/TILE)
def on_map(x, z):
    """Is a point on any tile, clear of the outer edge of the map?"""
    return all(tile_of(x+a, z+b) in TILES for a in (-3,3) for b in (-3,3))

class House(NamedTuple):
    """A building of which at least a part stands on the tile."""
    number: int
    faces: list
    height: float
    # The tile with its middle.
    owner: tuple
    # Height of the ground floor. Everything on the house is measured from it.
    floor: float

class Tile:
    # town is what all tiles share, see town.py.
    def __init__(self, town, at):
        self.town, self.at, self.home = town, at, at == HOME
        self.x, self.z = at[0]*TILE, at[1]*TILE
        self.data = bytearray()
        # Houses on the tile by number, and the footprints of those around it as well.
        self.houses, self.footprints = {}, []
        # Streets that houses look at as (a, b), and all ground on which nothing may grow as (a, b, half width).
        self.streets, self.ways = [], []
        # The cells of the atlas of shop signs, and where each sign hangs, by the id of the shop.
        self.cells, self.signs = [], {}
        self.sign_source = "OpenStreetMap names"
        # Bus stops on it and just beside it, and the shelters there.
        self.stops, self.shelters = [], []
        # Roofs and crowns, past which places.py looks for a free view.
        self.roofs, self.crowns, self.floor = [], [], 0
        # Distance from the middle to each edge. Neighbours meet exactly.
        column, row = at
        self.limits = {(axis, sign): HALF if ((column+sign, row) if axis == 0 else (column, row+sign)) in TILES else HALF-.02 for axis in (0,2) for sign in (1,-1)}

    # ---- Records ----
    def emit(self, kind, *values):
        if kind == R.floor: self.floor = values[0]
        if int(kind) == R.roof: self.roofs.append((self.floor, values[:9]))
        if kind == R.tree: self.crowns.append(values[:3])
        self.data.extend(struct.pack("<10f", kind, *values, *([0]*(9-len(values)))))
    def hang(self, kind, x, z, *rest):
        """Emits something that is fixed to a wall, if it stands on this tile or reaches onto it."""
        if self.away(x, z) < HALF+3: self.emit(kind, x, z, *rest)
    def stand(self, floor):
        """Everything on a building that follows is measured from this height, its ground floor."""
        self.emit(R.floor, floor)
    def records(self, kind):
        """The values of all records of one kind so far, as the engine will read them."""
        return [r[1:] for r in struct.iter_unpack("<10f", self.data) if r[0] == kind]
    def count(self, kind):
        return sum(r[0] == kind for r in struct.iter_unpack("<f36x", self.data))

    # ---- Where the tile ends ----
    def away(self, x, z):
        """Distance from the middle along the farther axis."""
        return max(abs(x-self.x), abs(z-self.z))
    def holds(self, x, z, margin=HALF-3):
        """Is a point on this tile? Stays clear of the outer edge, but not of a neighbour."""
        return all(sign*(x-self.x if axis == 0 else z-self.z) < (HALF if limit == HALF else margin) for (axis, sign), limit in self.limits.items())
    def crosses(self, a, b, reach):
        """Does a line come within reach of the middle, measured along the axes?"""
        low, high = 0, 1
        for start, step in ((a[0]-self.x, b[0]-a[0]), (a[1]-self.z, b[1]-a[1])):
            if step == 0:
                if abs(start) >= reach: return False
            else:
                enter, leave = sorted(((-reach-start)/step, (reach-start)/step))
                low, high = max(low, enter), min(high, leave)
        return low < high
    def clipped(self, face):
        """Cuts one triangle at the edge of the tile. Yields the triangles that remain."""
        ring = corners(face)
        for (axis, sign), limit in self.limits.items():
            out = []
            edge = limit+sign*(self.x, 0, self.z)[axis]
            for a, b in zip(ring, ring[1:]+ring[:1]):
                da, db = edge-sign*a[axis], edge-sign*b[axis]
                if da >= 0: out.append(a)
                if da*db < 0: out.append(tuple(p+(q-p)*da/(da-db) for p, q in zip(a, b)))
            ring = out
            if len(ring) < 3: return
        for k in range(1, len(ring)-1): yield [*ring[0], *ring[k], *ring[k+1]]

    # ---- What stands around a point ----
    def roof_at(self, x, z):
        """Height of the highest survey roof above a point, measured from the floor of that house, and its number."""
        best = 0, None
        for house in self.houses.values():
            for a, b, c in map(corners, slopes(house.faces)):
                if not covers([a, b, c], x, z): continue
                d = (b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
                if abs(d) < 1e-6: continue
                u = ((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d
                v = ((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
                best = max(best, (u*a[1]+v*b[1]+(1-u-v)*c[1], house.number))
        return best
    def beside_house(self, x, z):
        """Is a building close by? Along other streets nobody parks at the kerb."""
        reach = names["beside_house"]
        return any(roof and west-reach < x < east+reach and north-reach < z < south+reach for _, roof, (west, east, north, south) in self.footprints)
    def free(self, x, z, own=None):
        """Is a point on the map and not inside a house other than its own?"""
        return on_map(x, z) and not any(number != own and west <= x <= east and north <= z <= south and any(covers(f, x, z) for f in roof)
                                        for number, roof, (west, east, north, south) in self.footprints)
    def toward_road(self, x, z):
        """Nearest point on a street as (distance, dx, dz, ux, uz). Without a street, no direction is better."""
        best = 1e9, 0, 0, 0, 0
        for (ax, az), (bx, bz) in self.streets:
            length = math.dist((ax, az), (bx, bz))
            t = min(1, max(0, ((x-ax)*(bx-ax)+(z-az)*(bz-az))/length**2))
            qx, qz = ax+(bx-ax)*t, az+(bz-az)*t
            d = math.dist((x, z), (qx, qz))
            if d < best[0]: best = d, (qx-x)/max(d,.01), (qz-z)/max(d,.01), (bx-ax)/length, (bz-az)/length
        return best
