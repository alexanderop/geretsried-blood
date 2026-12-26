"""Fetches the source data for one more map tile, for example: python3 tools/tile.py 1 0
Tiles are counted east and south from the Rathaus square. Writes the aerial
photo to tiles/ and adds the foot and cycle paths. Needs Pillow and a network connection."""
import io, json, math, sys, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
from names import names
TILE = names["tile"]
HALF = TILE//2
column, row = map(int, sys.argv[1:3])
AGENT = {"User-Agent": "map-tile-tool/1.0"}
# Origin of the town snapshot in ETRS89 / UTM 32N, fitted to the place index within 0.6 m.
EAST, NORTH = 684260, 5305030
east, north = EAST+54+TILE*column, NORTH+253-TILE*row
name = f"{column}_{row}"

def photo():
    ask = {"SERVICE":"WMS", "VERSION":"1.1.1", "REQUEST":"GetMap", "LAYERS":"by_dop20c", "STYLES":"", "SRS":"EPSG:25832",
           "BBOX":f"{east-HALF},{north-HALF},{east+HALF},{north+HALF}", "WIDTH":TILE*5, "HEIGHT":TILE*5, "FORMAT":"image/png"}
    url = "https://geoservices.bayern.de/od/wms/dop/v1/dop20?"+urllib.parse.urlencode(ask)
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as reply:
        image = Image.open(io.BytesIO(reply.read())).convert("RGB")
    target = root/"tiles"/(name+".jpg")
    target.parent.mkdir(exist_ok=True)
    image.save(target, quality=80, optimize=True)
    print(target.relative_to(root), target.stat().st_size//1024, "KB")

def paths():
    """Mapped paths near the tile, in the metres of the town snapshot."""
    places = [p for p in json.loads((root/"src/data/towns/geretsried.json").read_text())["places"] if "lat" in p]
    def fit(key):
        rows = [[1, (p["lat"]-47.874)*1e3, (p["lon"]-11.465)*1e3, p[key]] for p in places]
        m = [[sum(r[i]*r[j] for r in rows) for j in range(4)] for i in range(3)]
        for i in range(3):
            for j in range(3):
                if i != j: m[j] = [a-m[j][i]/m[i][i]*b for a, b in zip(m[j], m[i])]
        c = [m[i][3]/m[i][i] for i in range(3)]
        return lambda lat, lon: c[0]+c[1]*(lat-47.874)*1e3+c[2]*(lon-11.465)*1e3
    fx, fy = fit("x"), fit("y")
    # Degrees of the tile centre, by two steps of Newton's method.
    lat, lon, x, y = 47.874, 11.465, 54+TILE*column, 253-TILE*row
    for _ in range(3):
        a, b, c, d = fx(lat+1e-3, lon)-fx(lat, lon), fx(lat, lon+1e-3)-fx(lat, lon), fy(lat+1e-3, lon)-fy(lat, lon), fy(lat, lon+1e-3)-fy(lat, lon)
        r, s = x-fx(lat, lon), y-fy(lat, lon)
        lat, lon = lat+(r*d-b*s)/(a*d-b*c)*1e-3, lon+(a*s-r*c)/(a*d-b*c)*1e-3
    high, wide = 240/111200, 240/(111320*math.cos(math.radians(lat)))
    query = f'[out:json][timeout:60];way[highway~"^(path|footway|cycleway|steps|track|pedestrian)$"]({lat-high:.5f},{lon-wide:.5f},{lat+high:.5f},{lon+wide:.5f});out tags geom;'
    ask = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data":query}).encode(), AGENT)
    with urllib.request.urlopen(ask, timeout=90) as reply: ways = json.load(reply)["elements"]
    file = root/"src/data/towns/geretsried-paths.json"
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

photo()
paths()
