"""Fetches the public streets and pedestrian zones of the whole town with their traffic rules: python3 tools/roads.py
Writes src/data/towns/geretsried-roads.json. Needed once for all tiles, and again when streets have changed.
Needs a network connection."""
import datetime, json, sys
from town import source, east, north, overpass

BOX = "47.835,11.415,47.905,11.515"
KINDS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian"
KEEP = ("highway", "name", "oneway", "junction", "maxspeed", "lanes", "access", "motor_vehicle", "vehicle", "tunnel")
found = overpass(f'[out:json][timeout:120][bbox:{BOX}];(way[highway~"^({KINDS})(_link)?$"];'
                 'node[highway~"^(stop|give_way|traffic_signals)$"];relation[type=restriction];);out body geom;')
ways, signs, bans = [], [], []
for one in found:
    tags = one.get("tags", {})
    if one["type"] == "way":
        if tags.get("area") == "yes": continue
        ways.append({"osm":one["id"], **{k: tags[k] for k in KEEP if k in tags}, "nodes":one["nodes"],
                     "points":[[round(f(p["lat"], p["lon"]), 1) for f in (east, north)] for p in one["geometry"]]})
    elif one["type"] == "node":
        kind = tags["highway"]
        # Signals of the fire station, flashing beacons and crossings for pedestrians only do not control a junction.
        if kind == "traffic_signals" and ("crossing" in tags or tags.get("traffic_signals") in ("emergency", "blinker", "crossing")): continue
        signs.append({"osm":one["id"], "kind":kind, "direction":tags.get("direction", tags.get("traffic_signals:direction"))})
    else:
        ends = {m["role"]: m["ref"] for m in one["members"]}
        if "restriction" in tags and {"from", "via", "to"} <= ends.keys():
            bans.append({"osm":one["id"], "rule":tags["restriction"], **{k: ends[k] for k in ("from", "via", "to")}})
# Where the photographs show a street in another place, its points are moved.
sys.path.insert(0, str(source.parent.parent.parent))
from survey.streets import straightened
ways = straightened(ways)
(source/"geretsried-roads.json").write_text(json.dumps(
    {"source":f"OpenStreetMap contributors, ODbL, {datetime.date.today()}", "ways":ways, "signs":signs, "bans":bans}, ensure_ascii=False, separators=(",", ":")))
print(len(ways), "streets", len(signs), "signs and signals", len(bans), "turn restrictions")
