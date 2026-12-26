"""Fetches the ground heights around the town snapshot, which some tiles at the edge of the town reach beyond:
uv run --with numpy --with tifffile --with imagecodecs python tools/rim.py
Writes src/data/towns/geretsried-rim.json. Needed once for the whole town, about 80 MB. The heights come from the DGM1 of the
Bayerische Vermessungsverwaltung, the terrain model that the snapshot was made from, at the same 20 m spacing."""
from itertools import accumulate
import gzip, io, json, math, urllib.request
import numpy as np, tifffile
from town import source, AGENT

# Rows and columns to add on each side: enough for all tiles with houses and one step more.
WEST, EAST, NORTH, SOUTH = 18, 1, 9, 5
# Origin of the town snapshot in ETRS89 / UTM 32N, see tools/tile.py.
E0, N0 = 684260, 5305030
raw = gzip.decompress((source/"geretsried.bin").read_bytes())
end = 4+int.from_bytes(raw[:4], "little")
meta = json.loads(raw[4:end])
start, count, _ = meta["sections"]["heights"]
wide, deep, step = meta["columns"], meta["rows"], meta["step"]
# Rows run from south to north.
survey = np.frombuffer(raw, "<i2", count, end+start).reshape(deep, wide).cumsum(1)

sheets = {}
def height(column, row):
    e, n = E0+(column-(wide-1)/2)*step, N0+(row-(deep-1)/2)*step
    at = math.floor(e/1000), math.floor(n/1000)
    if at not in sheets:
        ask = urllib.request.Request("https://download1.bayernwolke.de/a/dgm/dgm1/%d_%d.tif" % at, headers=AGENT)
        with urllib.request.urlopen(ask, timeout=120) as reply: sheets[at] = tifffile.imread(io.BytesIO(reply.read()))
    x, y = e-at[0]*1000, (at[1]+1)*1000-n
    # The snapshot was sampled at the middle of a pixel, so take the mean of the four around a corner.
    pixels = sheets[at][max(0, int(y)-1):int(y)+1, max(0, int(x)-1):int(x)+1]
    if pixels.min() < 0: raise ValueError(f"No height at {e}, {n}")
    return float(pixels.mean())
# The snapshot counts from a height of its own. Both are compared all along the edge. In the north-east and at some corners
# the snapshot has no real heights, so the middle value counts. No map tile lies there.
edge = [(i, j) for i in range(wide) for j in (0, deep-1)]+[(i, j) for j in range(deep) for i in (0, wide-1)]
gaps = np.array([height(i, j)*10-survey[j, i] for i, j in edge])
base = float(np.median(gaps))
print(f"The snapshot begins at {base/10:.2f} m. Along half of its edge both differ by less than {np.median(np.abs(gaps-base))/10:.2f} m.")
rows = [[round(height(i, j)*10-base) for i in range(-WEST, wide+EAST) if not (0 <= j < deep and 0 <= i < wide)] for j in range(-SOUTH, deep+NORTH)]
(source/"geretsried-rim.json").write_text(json.dumps({"source": "DGM1, Bayerische Vermessungsverwaltung, CC BY 4.0", "west": WEST, "east": EAST, "north": NORTH, "south": SOUTH,
    "rows": rows}, separators=(",", ":")))
print(len(sheets), "map sheets,", sum(map(len, rows)), "heights")
