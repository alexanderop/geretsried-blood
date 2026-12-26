"""Converts degrees to the metres of the town snapshot, and asks OpenStreetMap."""
import json, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

root = Path(__file__).parent.parent
sys.path.insert(0, str(root))
source = root/"src/data/towns"
AGENT = {"User-Agent": "map-tile-tool/1.0"}
places = [p for p in json.loads((source/"geretsried.json").read_text())["places"] if "lat" in p]

def fit(key):
    """Straight line through the places of the index, which have both kinds of coordinates."""
    rows = [[1, (p["lat"]-47.874)*1e3, (p["lon"]-11.465)*1e3, p[key]] for p in places]
    m = [[sum(r[i]*r[j] for r in rows) for j in range(4)] for i in range(3)]
    for i in range(3):
        for j in range(3):
            if i != j: m[j] = [a-m[j][i]/m[i][i]*b for a, b in zip(m[j], m[i])]
    c = [m[i][3]/m[i][i] for i in range(3)]
    return lambda lat, lon: c[0]+c[1]*(lat-47.874)*1e3+c[2]*(lon-11.465)*1e3
east, north = fit("x"), fit("y")

def overpass(query):
    ask = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data":query}).encode(), AGENT)
    for pause in (20, 60, 120, None):
        try:
            with urllib.request.urlopen(ask, timeout=180) as reply: return json.load(reply)["elements"]
        except urllib.error.HTTPError as fault:
            # The service is busy or has had enough questions for now.
            if fault.code not in (429, 504) or pause is None: raise
            print(f"OpenStreetMap is busy, next attempt in {pause} s", flush=True)
            time.sleep(pause)
