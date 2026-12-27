"""Reference data for one place: python3 place.py COMMAND ... All x and z are metres east and south of the Rathaus square.

find TEXT                             streets and places of the search index
where X Z                             degrees, for maps on the web
osm X Z RADIUS                        what OpenStreetMap knows there
walls X Z RADIUS                      surveyed buildings: number, height, and their walls with the way they face
aerial X Z SIZE FILE                  aerial photo, north up
frame X Z ANGLE D0 D1 S0 S1 FILE      the same along a front, with a grid in metres
sheet FILE PICTURE ...                pictures side by side"""
from pathlib import Path
import io, json, math, sys, urllib.parse, urllib.request

root = Path(__file__).resolve().parents[4]
sys.path[:0] = [str(root), str(root/"tools")]
# Origin of the town snapshot in ETRS89 / UTM 32N, as in tools/tile.py, moved to the Rathaus square.
EAST, NORTH = 684260+54, 5305030+253

def degrees(x, z):
    from town import east, north
    lat, lon = 47.87, 11.47
    # Both are straight lines there, so a few steps are exact.
    for _ in range(30):
        lat += (253-north(lat, lon)-z)/111200
        lon -= (east(lat, lon)-54-x)/74700
    return lat, lon

def find(text):
    from survey.tile import tile_of
    found = json.loads((root/"places.json").read_text())
    for kind, entries in found.items():
        for name, note, _, x, z, *_ in entries:
            if text.lower() in (name+" "+note).lower(): print(f"{kind}: {name} ({note}) x {x} z {z} tile {tile_of(x, z)}")

def where(x, z): print("{:.6f},{:.6f}".format(*degrees(float(x), float(z))))

def osm(x, z, radius):
    from town import east, north, overpass
    lat, lon = degrees(float(x), float(z))
    high, wide = float(radius)/111200, float(radius)/74700
    box = f"({lat-high:.5f},{lon-wide:.5f},{lat+high:.5f},{lon+wide:.5f})"
    place = lambda p: (round(east(p["lat"], p["lon"])-54, 1), round(253-north(p["lat"], p["lon"]), 1))
    for thing in overpass(f"[out:json][timeout:100];(node{box};way{box};);out tags geom;"):
        tags = thing.get("tags")
        if not tags: continue
        points = [place(p) for p in thing.get("geometry") or [thing] if p]
        text = " ".join(f"{k}={v}" for k, v in tags.items() if not k.startswith(("addr:c", "addr:p", "brand:", "operator:", "contact:", "payment:")))
        print(thing["type"], thing["id"], text, points[:14])

def walls(x, z, radius):
    from survey.houses import build_houses
    from survey.shapes import outline
    from survey.tile import Tile, tile_of
    from survey.town import Town
    x, z = float(x), float(z)
    tile = Tile(Town(), tile_of(x, z))
    build_houses(tile)
    for number, house in tile.houses.items():
        sides = [s for s in outline(house.faces) if math.dist(s[:2], s[2:4]) > 3]
        if not any(math.dist((x, z), s[:2]) < float(radius) for s in sides): continue
        print(f"building {number}: {house.height:.1f} m high, floor at {house.floor:.2f}")
        for ax, az, bx, bz, nx, nz, top in sides:
            print(f"   ({ax:.1f},{az:.1f}) to ({bx:.1f},{bz:.1f}), {math.dist((ax, az), (bx, bz)):.1f} m, faces ({nx:.2f},{nz:.2f}), top {top:.1f}, angle {math.atan2(bz-az, bx-ax):.4f}")

def photo(x, z, size, scale):
    from PIL import Image
    east, north = EAST+x, NORTH-z
    pixels = min(4000, round(size*scale))
    ask = {"SERVICE":"WMS", "VERSION":"1.1.1", "REQUEST":"GetMap", "LAYERS":"by_dop20c", "STYLES":"", "SRS":"EPSG:25832", "FORMAT":"image/png",
           "BBOX":f"{east-size/2},{north-size/2},{east+size/2},{north+size/2}", "WIDTH":pixels, "HEIGHT":pixels}
    url = "https://geoservices.bayern.de/od/wms/dop/v1/dop20?"+urllib.parse.urlencode(ask)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"map-tile-tool/1.0"}), timeout=120) as reply:
        return Image.open(io.BytesIO(reply.read())).convert("RGB")

def aerial(x, z, size, file):
    photo(float(x), float(z), float(size), 1600/float(size)).save(file)

def frame(x, z, angle, *rest):
    from PIL import Image, ImageDraw
    x, z, angle, d0, d1, s0, s1 = map(float, (x, z, angle, *rest[:4]))
    u, v, scale = math.cos(angle), math.sin(angle), min(20, 1700/(d1-d0))
    d, s = (d0+d1)/2, (s0+s1)/2
    middle, size = (x+u*d-v*s, z+v*d+u*s), math.hypot(d1-d0, s1-s0)+4
    source = photo(*middle, size, 10)
    dense = source.width/size
    spot = lambda d, s: ((x+u*d-v*s-middle[0]+size/2)*dense, (z+v*d+u*s-middle[1]+size/2)*dense)
    (a, b), (c, e), (f, g) = spot(d0, s0), spot(d0+1/scale, s0), spot(d0, s0+1/scale)
    wide, high = round((d1-d0)*scale), round((s1-s0)*scale)
    picture = source.transform((wide, high), Image.AFFINE, (c-a, f-a, a, e-b, g-b, b), Image.BICUBIC)
    draw = ImageDraw.Draw(picture)
    for k in range(math.ceil(d0/5), math.floor(d1/5)+1):
        draw.line(((k*5-d0)*scale, 0, (k*5-d0)*scale, high), fill="red" if k%2 == 0 else "blue")
        draw.text(((k*5-d0)*scale+3, 2), str(k*5), fill="red")
    for k in range(math.ceil(s0/5), math.floor(s1/5)+1):
        draw.line((0, (k*5-s0)*scale, wide, (k*5-s0)*scale), fill="red" if k%2 == 0 else "blue")
        draw.text((3, (k*5-s0)*scale+2), str(k*5), fill="red")
    picture.save(rest[4])

def sheet(file, *pictures):
    from PIL import Image
    images = [Image.open(p).convert("RGB") for p in pictures]
    high = max(i.height*800//i.width for i in images)
    page = Image.new("RGB", (1600, high*((len(images)+1)//2)))
    for k, image in enumerate(images): page.paste(image.resize((800, image.height*800//image.width)), (k%2*800, k//2*high))
    page.save(file)

COMMANDS = {f.__name__: f for f in (find, where, osm, walls, aerial, frame, sheet)}
if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in COMMANDS: sys.exit(__doc__)
    COMMANDS[sys.argv[1]](*sys.argv[2:])
