"""Fetches the bus stops and bus routes of the whole town: python3 tools/buses.py
Writes src/data/towns/geretsried-buses.json. Needed once for all tiles, and again when lines have changed.
Needs a network connection. Only where the buses run and stop comes from there. The times are invented, see traffic/buses.mjs."""
import datetime, json
from town import source, east, north, overpass

BOX = "47.835,11.400,47.905,11.515"
# The lines on the MVV network map of December 2026 for Geretsried.
LINES = ("310", "370", "371", "374", "376", "378", "379", "X970")

def both_ways(routes):
    """Most lines are mapped in many variants. Takes the one with most stops in the town, and then the one with most stops on the other sides of the streets."""
    first = max(routes, key=lambda r: (len(r["stops"]), -r["osm"]))
    back = [r for r in routes if len(set(r["stops"]) & set(first["stops"])) < len(r["stops"])*.3]
    return [first, *([max(back, key=lambda r: (len(r["stops"]), -r["osm"]))] if back else [])]

found = overpass(f'[out:json][timeout:180][bbox:{BOX}];(node[highway=bus_stop];relation[route=bus][ref~"^({"|".join(LINES)})$"];);out body geom;')
stops, routes = {}, {}
for one in found:
    if one["type"] != "node": continue
    tags = one.get("tags", {})
    # One stop is mapped without a name and without a line.
    if "name" not in tags: continue
    stops[one["id"]] = {"osm":one["id"], "name":tags["name"].removeprefix("Geretsried, "), "at":[round(f(one["lat"], one["lon"]), 1) for f in (east, north)],
                        **{k: tags[k] == "yes" for k in ("shelter", "bench") if k in tags}}
for one in found:
    if one["type"] != "relation": continue
    tags, members = one["tags"], one["members"]
    calls = [m["ref"] for m in members if m["role"].startswith("platform") and m["ref"] in stops]
    if calls: routes.setdefault(tags["ref"], []).append({"osm":one["id"], "ref":tags["ref"], "from":tags["from"].removeprefix("Geretsried, "), "to":tags["to"].removeprefix("Geretsried, "),
        "stops":calls, "ways":[m["ref"] for m in members if m["type"] == "way" and m["role"] in ("", "forward", "backward")]})
lines = [route for ref in LINES for route in both_ways(routes.get(ref, []))]
# Bays and lanes for buses only are not among the streets of tools/roads.py.
streets = {way["osm"] for way in json.loads((source/"geretsried-roads.json").read_text())["ways"]}
rest = sorted({way for line in lines for way in line["ways"]}-streets)
bays = [{"osm":one["id"], "oneway":one["tags"].get("oneway", "no"), "nodes":one["nodes"], "points":[[round(f(p["lat"], p["lon"]), 1) for f in (east, north)] for p in one["geometry"]]}
        for one in overpass(f'[out:json][timeout:120][bbox:{BOX}];(way(id:{",".join(map(str, rest))})[highway~"^(busway|service)$"];);out body geom;')]
(source/"geretsried-buses.json").write_text(json.dumps(
    {"source":f"OpenStreetMap contributors, ODbL, {datetime.date.today()}", "stops":list(stops.values()), "bays":bays, "lines":lines}, ensure_ascii=False, separators=(",", ":")))
print(len(stops), "stops", len(bays), "bays", *(f"\n{r['ref']} {r['from']} - {r['to']}: {len(r['stops'])} stops in the town" for r in lines))
