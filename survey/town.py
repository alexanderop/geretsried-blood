"""What all tiles share: the town snapshot, the mapped streets and paths, and the ground. Each file is read once."""
from pathlib import Path
import json
from survey.buildings import survey_buildings
from survey.ground import Ground
from survey.planting import survey_trees
from survey.signals import signals
from survey.streets import drawn_streets

source = Path(__file__).parent.parent/"src/data/towns"

class Town:
    def __init__(self):
        read = lambda name: json.loads((source/f"geretsried{name}.json").read_text())
        self.atlas, self.details = read(""), read("-details")
        roads = read("-roads")
        self.ways, self.paths = roads["ways"], read("-paths")["paths"]
        self.stops = read("-buses")["stops"]
        self.gardens = read("-gardens")["rows"] if (source/"geretsried-gardens.json").exists() else []
        self.ground = Ground(source)
        # Drawn streets as (kind, width in decimetres, points), see streets.py.
        self.lines = drawn_streets(self.ways)
        self.signals = list(signals(roads, self.lines))
        # Beyond the survey the woods come from the photo, see tools/woods.py.
        self.trees = [*survey_trees(), *read("-woods")["trees"]]
        self.buildings = survey_buildings(self.lines, self.paths)
        # The number of the Rathaus in the survey.
        self.hall = next(p["building"] for p in self.atlas["places"] if p["id"] == "rathaus-geretsried")
