"""The buildings of the survey, before they are put on tiles."""
from itertools import accumulate
import math
from typing import NamedTuple
from land import inside, local, read, unit
from survey.shapes import covers

class Building(NamedTuple):
    number: int
    points: list
    # Numbers of the corners of every triangle, one after the other.
    indices: list
    # West, east, north and south.
    reach: list

# Canopies that the survey took for houses: over the trolleys and the door of Penny. engine/stern.blood builds it.
CANOPIES = {11034}
# The glass porch of the Mittelschule on Johann-Sebastian-Bach-Straße, which leans. engine/schools.blood builds it.
# The roof of its walk stands on posts, and so does the one in front of the hall of the Franz-Marc-Schule.
CANOPIES |= {4410, 4372}
# Houses that got another storey after the survey: corners between these heights above the ground go up by so much. The house for the
# afternoons at the Karl-Lederer-Grundschule (2025) and the north wing of the Franz-Marc-Schule (2022).
RAISED = {4550:(2.4, 6, 3.35), 2691:(3.6, 6, 3.8)}

def survey_buildings(lines, paths):
    # The survey counts road bridges as buildings. Their walls would close the road.
    spans = [((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)) for kind, _, line in lines if kind&8 and kind&7 < 3 for a, b in zip(line, line[1:]) for t in (.25,.5,.75)]
    # Footbridges as well. The paths do not say which part is a bridge, but it is one where it crosses water.
    spans += [p for path in paths for line in [[local(*q) for q in path["points"]]] for a, b in zip(line, line[1:]) for p in along(a, b) if inside("water", *p)]
    return [building for building in all_buildings() if building.number not in CANOPIES and not bridge(building, spans)]

def along(a, b):
    """Points of a line, every two metres."""
    n = max(1, math.ceil(math.dist(a, b)/2))
    return [(a[0]+(b[0]-a[0])*(k+.5)/n, a[1]+(b[1]-a[1])*(k+.5)/n) for k in range(n)]

def all_buildings():
    points, indices = read("buildingVertices",3), read("buildingIndices",1)
    for number, ((nv,nt), (x,y,_)) in enumerate(zip(read("buildingCounts",2), read("buildingOrigins",3))):
        pts = [(*local((x+a)*unit,(y+b)*unit),c*unit) for a,b,c in (next(points) for _ in range(nv))]
        if number in RAISED:
            low, high, more = RAISED[number]
            foot = min(p[2] for p in pts)+2
            pts = [(x, z, h+more*(low < h-foot < high)) for x, z, h in pts]
        yield Building(number, pts, list(accumulate(next(indices)[0] for _ in range(nt*3))), [f(p[k] for p in pts) for k in (0,1) for f in (min,max)])

def bridge(building, spans):
    west, east, north, south = building.reach
    over = [(x, z) for x, z in spans if west < x < east and north < z < south]
    if not over or max(p[2] for p in building.points)-min(p[2] for p in building.points) > 8: return False
    corners = [(building.points[i][0], 0, building.points[i][1]) for i in building.indices]
    return any(covers(corners[k:k+3], x, z) for x, z in over for k in range(0, len(corners), 3))
