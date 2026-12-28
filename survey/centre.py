"""Everything that is special about the tile at the Rathaus: what was built after the survey, and details from photographs
(geretsried-details.json). See alm.py for the beer garden south of Stein."""
import math
from functools import wraps
from land import local
from names import names, R
from survey.facades import GABLED, house_seed
from survey.fittings import STOREY, walls_of
from survey.houses import roof_edges, tag
from survey.shapes import corners, covers, footprint, segment_gap, sides, slopes
from survey.tile import HOME, House

def only_here(step):
    """A step that the other tiles skip."""
    @wraps(step)
    def run(tile):
        if tile.home: step(tile)
    return run

@only_here
def check_hall(tile):
    # The clock shader is fitted to this surveyed tower face in district coordinates.
    house = tile.houses.get(tile.town.hall)
    if not house or not any(math.hypot(x-19.6, z-8.6) < 0.6 for f in house.faces for x, _, z in corners(f)):
        raise ValueError("Check Rathaus identity and tower alignment before rebuilding the map")

# Karl-Lederer-Platz 7 was finished after the survey. The front block has the outline mapped in
# OpenStreetMap, the one behind follows Google's satellite image. Heights are estimates.
NEW_HOUSES = {9001:(12.9, [(63.3,-63.4),(56.1,-50.7),(46.9,-56.0),(54.2,-68.7)]), 9002:(9.8, [(44.6,-70.2),(38.4,-59.4),(26.6,-66.2),(32.8,-77.0)])}

@only_here
def build_new_houses(tile):
    for number, (height, ring) in NEW_HOUSES.items():
        faces = []
        for (ax, az), (bx, bz) in sides(ring): faces += [[ax,-1,az, bx,-1,bz, bx,height,bz], [bx,height,bz, ax,height,az, ax,-1,az]]
        a, b, c, d = ([x, height, z] for x, z in ring)
        faces += [a+b+c, c+d+a]
        floor = sum(tile.town.ground.at(*q) for q in ring)/4
        tile.stand(floor)
        for kind, face in tag(faces, house_seed(number)): tile.emit(kind, *face)
        roof_edges(tile, faces)
        tile.houses[number] = House(number, faces, height, HOME, floor)
        tile.footprints.append(footprint(number, faces))

def tree_here(tile, x, z, height, kind):
    """Changes a surveyed tree where more is known. None where a new house has taken its place."""
    if not tile.home: return height, kind
    if any(covers(corners(f), x, z) for number in NEW_HOUSES for f in slopes(tile.houses[number].faces)): return None
    # Scots pines stand between the B11 and the service road (Street View, September 2023).
    along, off = (x-30)*.817+(z-70)*.577, (x-30)*.577-(z-70)*.817
    return (max(height, 17), 2) if 18 < along < 125 and 3 < off < 24 else (height, kind)

@only_here
def plant_young_trees(tile):
    """Trees around the square that the survey misses because they were planted later."""
    planted = [r[:2] for r in tile.records(R.tree)]
    for q in tile.town.details["trees"]:
        x, z = local(*q)
        if all(math.dist((x, z), t) > 3 for t in planted) and tile.roof_at(x, z)[0] == 0: tile.emit(R.tree, x, z, 6.5, 0)

@only_here
def hang_gabled_balconies(tile):
    """The gabled row on Egerlandstraße has blue balconies on every floor."""
    for house in (tile.houses[number] for number in GABLED):
        tile.stand(house.floor)
        for w in walls_of(house):
            if w.nx*-.61+w.nz*.79 < .8 or not tile.free(w.middle()[0]+w.nx*2, w.middle()[1]+w.nz*2, house.number): continue
            count = int(w.size()/5.2)
            for k in range(count):
                for floor in range(1, int((w.eaves-1)/STOREY)+1): tile.hang(R.balcony, *w.at((k+.5)/count), w.nx, w.nz, 3.6, floor*STOREY+.22, 3)

@only_here
def furnish(tile):
    """Street furniture and parked cars."""
    for item in tile.town.details["street"]:
        x, z = local(*item["at"])
        _, fx, fz, *_ = tile.toward_road(x, z)
        # Some are mapped on the carriageway by a hand's breadth. They belong on the pavement.
        if item["kind"] in ("bin", "hydrant"):
            for r in tile.records(R.road):
                gap = segment_gap((x, z), r[:2], r[2:4])
                if r[5] < 3 and gap < r[4]+.3: x, z = x-fx*(r[4]+.3-gap), z-fz*(r[4]+.3-gap)
        tile.emit(R.item, x, z, names["items"].index(item["kind"]), fx, fz, item.get("size", 0))
    for k, (a, b, turn) in enumerate(tile.town.details["cars"]):
        x, z = local(a, b)
        d, fx, fz, ux, uz = tile.toward_road(x, z)
        if turn is None:
            # Traffic keeps to the middle of these streets, so stand well over at the kerb.
            if d < 3.4: x, z = x-fx*(3.4-d), z-fz*(3.4-d)
            if fx*uz-fz*ux > 0: ux, uz = -ux, -uz
        else: ux, uz = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        if tile.holds(x, z) and tile.free(x, z): tile.emit(R.parked_car, x, z, ux, uz, k*7+3, turn is None)

# Dormers of the Rathaus wing, traced from DOP20, and its rooflights.
DORMERS = [(-25.3,-6.2,-.5,.86),(-21.6,-3.8,-.5,.86),(-17.6,-1.5,-.5,.86),(-13.8,.9,-.5,.86),(-9.8,3.2,-.5,.86),(-6.3,5.4,-.5,.86),(-2.4,7.6,-.5,.86),
           (-21.3,-14.2,.5,-.86),(-17.6,-12,.5,-.86),(-13.9,-9.7,.5,-.86),(-10,-7.4,.5,-.86),(-6.4,-5.2,.5,-.86),(-2.6,-2.9,.5,-.86),(1.2,-.6,.5,-.86)]
ROOFLIGHTS = [(-22,-8.6,3.2),(-8.6,-1,5.6)]

@only_here
def fit_roofs(tile):
    """Solar rows, dormers and rooflights."""
    def on_roof(kind, y, number, least, *values):
        if y > least: tile.stand(tile.houses[number].floor); tile.emit(kind, *values)
    for ax, ay, bx, by, count, half, turn in tile.town.details["solar"]:
        a, b = local(ax, ay), local(bx, by)
        u, v = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        for k in range(count):
            t = k/(count-1)
            x, z = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
            y, number = min(tile.roof_at(x+u*half*s, z+v*half*s) for s in (-1,0,1))
            on_roof(R.solar, y, number, 3, x, y, z, u, v, half)
    for x, z, fx, fz in DORMERS:
        y, number = tile.roof_at(x, z)
        on_roof(R.dormer, y, number, 6, x, y, z, fx, fz)
    for x, z, half in ROOFLIGHTS:
        y, number = tile.roof_at(x, z)
        on_roof(R.rooflight, y, number, 6, x, y, z, .86, .5, half)
