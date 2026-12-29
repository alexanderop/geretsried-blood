"""Offline crop of Geretsried's survey into fixed-size records for Wasm, one file per map tile. The parts are in survey/.
python3 crop.py            the whole map, if anything it depends on has changed (see survey/stamp.py)
python3 crop.py DIR 0,0 …  some tiles into another folder, for tools/quick.mjs. The list of tiles and the search stay as they are."""
from pathlib import Path
import sys
from land import local, meta
from survey import alm, centre, landmarks, rows, schools, sports, stamp, stern
from survey.files import root, write_manifest, write_tile
from survey.fittings import hang_fittings
from survey.houses import build_houses
from survey.parking import park_cars
from survey.planting import draw_water, plant_gardens, plant_trees
from survey.shapes import outline
from survey.shops import hang_signs
from survey.signals import place_signals
from survey.stops import draw_bays, place_stops
from survey.streets import draw_paths, draw_streets
from survey.tile import HOME, TILES, Tile, tile_of
from survey.town import Town
import places

# What is put on a tile, one after the other. Each step may look at what the earlier ones left there. Those of
# centre.py only do something at the Rathaus.
STEPS = (build_houses, centre.check_hall, centre.build_new_houses, draw_streets, draw_paths, draw_water, draw_bays, plant_trees, centre.plant_young_trees,
         hang_fittings, centre.hang_gabled_balconies, place_signals, place_stops, centre.furnish, park_cars, centre.fit_roofs, plant_gardens, hang_signs, alm.build, stern.build, rows.build, sports.build, schools.build, landmarks.build)

def crop(town, at, folder=root):
    tile = Tile(town, at)
    for step in STEPS: step(tile)
    write_tile(tile, folder)
    return tile

def write_search(town, tiles):
    """What the search offers: once for the whole map, and once for the centre alone, which Geretsried.html contains."""
    scene = places.Scene(town.ground.at, [roof for tile in tiles for roof in tile.roofs], [crown for tile in tiles for crown in tile.crowns])
    # Walls of the houses with a place in them, and the signs of the shops.
    wanted = {p.get("building") for p in [*town.atlas["places"], *landmarks.PLACES]}
    fronts = {number: list(outline(house.faces)) for tile in tiles for number, house in tile.houses.items() if number in wanted}
    signs = {name: at for tile in tiles for name, at in tile.signs.items()}
    for name, part in (("places.json", TILES), ("places.centre.json", [HOME])):
        found = places.index(town.atlas, town.ways, meta["streets"], part, local, tile_of, scene, fronts, signs)
        places.write(root/name, found)
        print(name, *(f"{len(entries)} {kind}" for kind, entries in found.items()))

def crop_all():
    if stamp.unchanged(): return print("Survey: nothing has changed")
    with stamp.Watch():
        town = Town()
        town.ground.write(root/"heights.bin")
        tiles = [crop(town, at) for at in TILES]
        write_manifest(tiles)
        write_search(town, tiles)

def crop_some(folder, wanted):
    (folder/"tiles").mkdir(parents=True, exist_ok=True)
    town = Town()
    town.ground.write(folder/"heights.bin")
    for at in wanted: crop(town, at, folder)

if __name__ == "__main__":
    if len(sys.argv) > 2: crop_some(Path(sys.argv[1]), [tuple(map(int, at.split(","))) for at in sys.argv[2:]])
    else: crop_all()
