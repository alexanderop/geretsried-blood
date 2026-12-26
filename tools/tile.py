"""Fetches the source data for more map tiles, for example two: python3 tools/tile.py 1 0 2 0
Tiles are counted east and south from the Rathaus square. Writes the aerial
photo to tiles/ and adds the foot and cycle paths. Needs Pillow and a network connection."""
import io, json, math, sys, urllib.parse, urllib.request
from PIL import Image
from town import root, source, AGENT, overpass, east as fx, north as fy
from names import names
TILE = names["tile"]
HALF = TILE//2
numbers = [int(v) for v in sys.argv[1:]]
# Origin of the town snapshot in ETRS89 / UTM 32N, fitted to the place index within 0.6 m.
EAST, NORTH = 684260, 5305030

def photo(column, row):
    east, north = EAST+54+TILE*column, NORTH+253-TILE*row
    ask = {"SERVICE":"WMS", "VERSION":"1.1.1", "REQUEST":"GetMap", "LAYERS":"by_dop20c", "STYLES":"", "SRS":"EPSG:25832",
           "BBOX":f"{east-HALF},{north-HALF},{east+HALF},{north+HALF}", "WIDTH":TILE*5, "HEIGHT":TILE*5, "FORMAT":"image/png"}
    url = "https://geoservices.bayern.de/od/wms/dop/v1/dop20?"+urllib.parse.urlencode(ask)
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as reply:
        image = Image.open(io.BytesIO(reply.read())).convert("RGB")
    target = root/"tiles"/f"{column}_{row}.jpg"
    target.parent.mkdir(exist_ok=True)
    image.save(target, quality=80, optimize=True)
    print(target.relative_to(root), target.stat().st_size//1024, "KB")

def box(column, row):
    """A tile and a little around it, in degrees."""
    # Degrees of the tile centre, by two steps of Newton's method.
    lat, lon, x, y = 47.874, 11.465, 54+TILE*column, 253-TILE*row
    for _ in range(3):
        a, b, c, d = fx(lat+1e-3, lon)-fx(lat, lon), fx(lat, lon+1e-3)-fx(lat, lon), fy(lat+1e-3, lon)-fy(lat, lon), fy(lat, lon+1e-3)-fy(lat, lon)
        r, s = x-fx(lat, lon), y-fy(lat, lon)
        lat, lon = lat+(r*d-b*s)/(a*d-b*c)*1e-3, lon+(a*s-r*c)/(a*d-b*c)*1e-3
    high, wide = 240/111200, 240/(111320*math.cos(math.radians(lat)))
    return f"({lat-high:.5f},{lon-wide:.5f},{lat+high:.5f},{lon+wide:.5f})"
def paths(tiles):
    """Mapped paths near the tiles, in the metres of the town snapshot. One question for all of them, as the service asks for."""
    ways = overpass('[out:json][timeout:170];('+"".join(f'way[highway~"^(path|footway|cycleway|steps|track|pedestrian)$"]{box(*tile)};' for tile in tiles)+');out tags geom;')
    file = source/"geretsried-paths.json"
    known = json.loads(file.read_text())
    have = {p["osm"] for p in known["paths"]}
    fresh = 0
    for way in ways:
        tags = way["tags"]
        if way["id"] in have or tags.get("tunnel") or tags.get("area") == "yes" or tags["highway"] == "pedestrian": continue
        known["paths"].append({"osm":way["id"], "highway":tags["highway"], "surface":tags.get("surface"), "bicycle":tags.get("bicycle"), "width":tags.get("width"),
                               "points":[[round(fx(p["lat"], p["lon"]), 1), round(fy(p["lat"], p["lon"]), 1)] for p in way["geometry"]]})
        fresh += 1
    file.write_text(json.dumps(known, ensure_ascii=False, separators=(",", ":")))
    print(fresh, "new paths of", len(ways))

tiles = [numbers[k:k+2] for k in range(0, len(numbers), 2)]
for tile in tiles: photo(*tile)
paths(tiles)
