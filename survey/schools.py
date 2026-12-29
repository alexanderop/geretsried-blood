"""The campus on Adalbert-Stifter-Straße and four more schools: yards, canopies, roofs that reach beyond the walls, stairs, bicycles and signs, traced on DOP20 and in
photographs. See geretsried-schulen.json. The walls are drawn by school() in city.frag, engine/schools.blood builds the parts. Another
school needs an entry under "sites" and one in names.json with its origin and angle."""
from pathlib import Path
import json, math, struct
from names import names, R
from survey.sports import Plot, fence, within
from survey.stern import cell
from survey.tile import HALF

SITES = json.loads((Path(__file__).parent.parent/"src/data/towns/geretsried-schulen.json").read_text())["sites"]
# What the rule for homes puts beside a house. Its hedges and shrubs may stay.
HOMELY = {R.parked_car, R.front_door, R.garage_door, R.balcony, R.chimney}
GREEN = {names["gardens"].index(kind) for kind in ("hedge", "shrub")}
# The way out of a wall as quarter turns of the direction along it.
OUT = {"south":0, "west":1, "north":2, "east":-1}

def build(tile):
    for name, site in SITES.items():
        place = names[name]
        if tile.away(place["x"], place["z"]) > HALF+site["reach"]: continue
        plot = Plot(tile, place["x"], place["z"], place["angle"])
        tidy(tile, [plot.at(*p) for p in site["ground"]])
        for material, *points in site["areas"]: plot.area(material, points)
        for material, half, *ends in site["bands"]: plot.band(material, half, ends[:2], ends[2:4])
        for kind, height, *points in site["fences"]: fence(plot, kind, height, points)
        for kind, d, s, out, *size in site["free"]: plot.put(kind, d, s, OUT.get(out, out), *size, reach=40)
        for number, kind, d, s, out, *size in site["on_walls"]: fix(tile, plot, number, kind, d, s, OUT.get(out, out), size)
        for sign in site["signs"]: hang(tile, plot, sign)

def tidy(tile, ring):
    old, tile.data = tile.data, bytearray()
    for record in struct.iter_unpack("<10f", old):
        strange = record[0] in HOMELY or record[0] == R.garden and record[5] not in GREEN
        if not (strange and within(ring, *record[1:3])): tile.data.extend(struct.pack("<10f", *record))

def fix(tile, plot, number, kind, d, s, out, size):
    """A part of a house is measured from the floor of that house. Its owner is the tile it stands on, so that it is built once."""
    house, (x, z) = tile.houses.get(number), plot.at(d, s)
    if house: plot.put(kind, d, s, out, *size, *[0]*(3-len(size)), house.floor-tile.town.ground.at(x, z), reach=40)

def hang(tile, plot, sign):
    x, z = plot.at(*sign["at"])
    house = tile.houses.get(sign["building"])
    width, height = sign["size"]
    # A long one that reaches over the edge of the tile hangs on both, and each shows its part.
    if not house or tile.away(x, z) > HALF+(width/2 if width > 3 else 0): return
    turn = plot.angle+sign.get("turn", OUT[sign["out"]]*math.pi/2 if "out" in sign else 0)
    tile.stand(house.floor)
    tile.emit(R.shop, x, z, -math.sin(turn), math.cos(turn), len(tile.cells), width, sign["y"], height)
    tile.cells.append(cell(len(tile.cells), sign["text"], sign["style"], width, height))
