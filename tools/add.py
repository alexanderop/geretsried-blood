"""Adds map tiles with everything that belongs to them, for example two at once: python3 tools/add.py 2 1 3 1
Tiles are counted east and south from the Rathaus square. Needs a network connection, uv, Node.js, Pillow and
Blood (see README.md). A tile that is already on the map is made again, so the command can be repeated after a failure."""
from pathlib import Path
import json, re, subprocess, sys

root = Path(__file__).parent.parent
numbers = [int(v) for v in sys.argv[1:]]
if not numbers or len(numbers) % 2: sys.exit(__doc__)
new = [numbers[k:k+2] for k in range(0, len(numbers), 2)]

def run(*command):
    print(">", *command, flush=True)
    subprocess.run([*map(str, command)], cwd=root, check=True)
def each(tool, tiles, *before):
    for tile in tiles: run(*(before or ["python3"]), tool, *tile)

run("python3", "tools/tile.py", *numbers)
names = root/"names.json"
tiles = json.loads(names.read_text())["tiles"]
tiles += [tile for tile in new if tile not in tiles]
names.write_text(re.sub(r'"tiles": \[\[.*\]\]', lambda _: f'"tiles": {json.dumps(tiles)}', names.read_text(), count=1))
run("python3", "crop.py")
run("sh", "build.sh", "engine")
# A ground map also depends on the tiles beside it, and gardens stop short of the edge of the map, which has moved.
beside = [t for t in tiles if any(max(abs(t[0]-n[0]), abs(t[1]-n[1])) <= 1 for n in new)]
each("tools/ground.py", beside, "uv", "run", "--with", "pillow", "--with", "numpy", "--with", "scipy", "python")
# Those of the reference district stay as they are.
each("tools/gardens.py", [t for t in beside if t != [0, 0]])
run("uv", "run", "--with", "pillow", "--with", "numpy", "--with", "scipy", "python", "tools/woods.py")
run("python3", "crop.py")
# New paths can continue onto an old tile. Paint both sides of the border.
run("python3", "tools/far.py", *(v for tile in beside for v in tile))
run("sh", "build.sh")
run("node", "geometry.test.mjs", "--update")
print("Next: pnpm check, compare the new tiles and their borders with the aerial photo, and add them to the table in README.md.")
