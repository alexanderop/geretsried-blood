"""Writes the files of the tiles, and tiles.json, which lists them."""
from pathlib import Path
import json
from names import R
from survey.flocks import flocks
from survey.shops import atlas_of
from survey.tile import HOME

root = Path(__file__).parent.parent

def files_of(at):
    """The centre keeps the names it had before there were other tiles."""
    name = f"{at[0]}_{at[1]}"
    own = ("district.bin", "aerial.jpg", "ground.webp", "traffic.bin", "laeden.svg") if at == HOME else \
          (f"tiles/{name}.bin", f"tiles/{name}.jpg", f"tiles/ground_{name}.webp", f"tiles/{name}.traffic.bin", f"tiles/{name}.svg")
    data, photo, ground, traffic, signs = own
    return {"data":data, "photo":photo, "ground":ground, "traffic":traffic, "far":f"tiles/{name}.far.bin", "distant":f"tiles/far_{name}.webp", "signs":signs}

def write_tile(tile, root=root):
    files = files_of(tile.at)
    (root/files["data"]).write_bytes(tile.data)
    if tile.cells: (root/files["signs"]).write_text(atlas_of(tile.cells, tile.sign_source))
    else: (root/files["signs"]).unlink(missing_ok=True)
    print(files["data"], len(tile.houses), "houses", tile.count(R.tree), "trees", tile.count(R.road), "roads", len(tile.data)//40, "records")

def write_manifest(tiles):
    birds = flocks(tiles)
    path = root/"tiles.json"
    # The colours of the ground while its photo is on the way, from tools/far.py.
    looks = {tuple(t["at"]): t["look"] for t in json.loads(path.read_text()) if "look" in t} if path.exists() else {}
    entries = []
    for tile in tiles:
        entry = {"at":list(tile.at), **files_of(tile.at)}
        if not tile.cells: del entry["signs"]
        if tile.at in birds: entry["flock"] = birds[tile.at]
        if tile.at in looks: entry["look"] = looks[tile.at]
        entries.append(entry)
    path.write_text("[\n"+",\n".join(map(json.dumps, entries))+"\n]\n")
