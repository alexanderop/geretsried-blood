"""Fetches the outlines of all sports grounds in the town: uv run --with pillow python tools/sports.py
Writes src/data/towns/geretsried-sports.json. Needed once for all tiles, and again when a ground has changed.
Needs a network connection. Where OpenStreetMap does not say what a ground is made of, the aerial photo of the tile does."""
import datetime, json, math
from collections import Counter
from PIL import Image
from town import source, root, east, north, overpass

BOX = "47.835,11.400,47.905,11.515"
TAGS = "sport", "surface", "lit", "name", "hoops"
tiles = {tuple(t["at"]): t["photo"] for t in json.loads((root/"tiles.json").read_text())}
TILE = json.loads((root/"names.json").read_text())["tile"]
photos = {}

def colour(x, z):
    """What the photo shows at a point: red, green, pale or grey. None in the shade."""
    at = round(x/TILE), round(z/TILE)
    if at not in tiles: return None
    if at not in photos: photos[at] = Image.open(root/tiles[at]).convert("RGB")
    photo = photos[at]
    r, g, b = photo.getpixel(tuple(min(photo.width-1, max(0, int(((v-k*TILE)/TILE+.5)*photo.width))) for v, k in ((x, at[0]), (z, at[1]))))
    if r+g+b < 210: return None
    if r > 1.3*b and r > 1.13*g: return "red"
    if g > r and g > b: return "green"
    return "pale" if r+g+b > 560 else "grey"

def within(ring, x, z):
    inside = False
    for (ax, az), (bx, bz) in zip(ring, ring[1:]+ring[:1]):
        if (az > z) != (bz > z) and x < ax+(z-az)*(bx-ax)/(bz-az): inside = not inside
    return inside

grounds = []
for one in overpass(f'[out:json][timeout:180][bbox:{BOX}];(way[leisure~"^(pitch|track)$"][!building];);out body geom;'):
    ring = [(east(p["lat"], p["lon"])-54, 253-north(p["lat"], p["lon"])) for p in one["geometry"]]
    # Lines that do not close are lanes of a track, not grounds.
    if len(ring) < 4 or math.dist(ring[0], ring[-1]) > .1: continue
    ring = ring[:-1]
    if not any((round(x/TILE), round(z/TILE)) in tiles for x, z in ring): continue
    xs, zs = zip(*ring)
    seen = Counter(colour(x, z) for x in range(int(min(xs)), int(max(xs))+1) for z in range(int(min(zs)), int(max(zs))+1) if within(ring, x, z))
    del seen[None]
    grounds.append({"osm":one["id"], **{k: one["tags"][k] for k in TAGS if k in one["tags"]}, "seen":seen.most_common(1)[0][0] if seen else "green",
                    "points":[[round(x+54, 1), round(253-z, 1)] for x, z in ring]})
(source/"geretsried-sports.json").write_text(json.dumps({"source":f"OpenStreetMap contributors, ODbL, {datetime.date.today()}", "grounds":grounds}, ensure_ascii=False, separators=(",", ":")))
print(len(grounds), "grounds")
