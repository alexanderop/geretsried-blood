"""What host/labels.js needs to write names on the model: how much each one matters, and where streets and rivers run. For places.py.

rank    how early a name appears and which one stays where two would overlap, 0 to 100. LANDMARK and MAIN_STREET in host/levels.js are two marks on this scale.
lines   streets and rivers: their course as [x, z, x, z, ...], in whole metres
kind    places: the category that chooses the icon
at      places: x, z and height of the label where it does not stand at the target of the view
sign    places: the way the sign of the shop faces, as an angle
hours   places: opening hours as in OpenStreetMap
plain   places: 1 if the name only repeats the kind, such as Playground"""
import math
from land import inside

# By class of road. A street counts as the largest it has.
ROADS = {"primary":95, "secondary":80, "tertiary":76, "unclassified":45, "pedestrian":48, "residential":40, "living_street":36}
CATEGORIES = {"city":46, "swim":60, "school":50, "grocery":44, "food":42, "shop":36, "health":34, "sport":34, "fitness":32, "home":30, "play":18, "transport":16}
# Kinds that people use to find their way, and kinds that nobody looks for from afar.
KINDS = {"Town hall":88, "Church":70, "Mosque":66, "Museum":66, "Library":60, "Stadium":66, "Ice rink":66, "School":64, "Market":64, "Shopping centre":68, "Fire station":56, "Police":56,
         "Chapel":66, "Former church":62, "Ruin":58, "Monument":56, "Village centre":60, "Estate":62, "Power station":60, "New quarter":58, "Square":44, "Cemetery":60, "Fire service school":64, "Bridge":44, "Petrol station":30, "Public toilet":8, "ATM":8, "EV charging":8, "Car wash":14}

def place_label(place, house, tenants, sign, whole):
    """house are the walls of the building with this place, tenants the number of places in it.
    sign is the angle its sign faces."""
    rank, more = KINDS.get(place["kind"], CATEGORIES[place["category"]]), {"kind":place["category"]}
    if house:
        xs, zs = [[w[k+i] for w in house for i in (0,2)] for k in (0,1)]
        # A large house stands out. Its places share that.
        rank += min(12, math.hypot(max(xs)-min(xs), max(zs)-min(zs))/8/tenants)
        # Above the roof, because it means the whole house.
        if whole: more["at"] = [round((min(xs)+max(xs))/2, 1), round((min(zs)+max(zs))/2, 1), round(max(w[6] for w in house)+2, 1)]
    if sign is not None: more["sign"] = round(sign, 2)
    if "hours" in place: more["hours"] = place["hours"]
    if "unnamed" in place: more["plain"] = 1
    return {"rank":round(rank), **more}

def street_label(lines, classes, here):
    # Squares and tracks from the labels of the snapshot have no class.
    return {"rank":max((ROADS.get(c, 40) for c in classes), default=40), "lines":on_map(joined(lines), here)}

def joined(lines):
    """Puts the pieces of a street together where one ends and another begins."""
    whole = []
    for line in lines:
        line = list(line)
        for other in whole[:]:
            for a, b in ((other, line), (line, other), (other, line[::-1]), (line[::-1], other)):
                if math.dist(a[-1], b[0]) < .5:
                    whole.remove(other)
                    line = a+b[1:]
                    break
        whole.append(line)
    return whole

def on_map(lines, here):
    """The parts of some lines that lie on the map, with only the points that matter."""
    found = []
    for line in lines:
        run = []
        for a, b in zip(line, line[1:]):
            n = max(1, math.ceil(math.dist(a, b)/10))
            for k in range(n+1):
                p = a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n
                if here(*p): run.append(p)
                else:
                    found.append(run)
                    run = []
        found.append(run)
    return [[round(v) for p in simple(run) for v in p] for run in found if len(run) > 1 and math.dist(run[0], run[-1])+math.dist(run[0], run[len(run)//2]) > 12]

def simple(line, slack=1.5):
    """Leaves out points that lie almost on the straight line between others (Douglas and Peucker)."""
    a, b = line[0], line[-1]
    length = math.dist(a, b)
    away = [abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/length if length > .1 else math.dist(a, p) for p in line]
    k = max(range(len(line)), key=away.__getitem__)
    return simple(line[:k+1], slack)[:-1]+simple(line[k:], slack) if away[k] > slack and len(line) > 2 else [a, b]

def course(x, z, step=20, widest=90):
    """The middle of a river as a line. The snapshot has its banks and one point near it: walk from there in both directions and stay between the banks."""
    wet = lambda x, z: inside("water", x, z)
    def bank(x, z, turn):
        return next((r for r in range(2, widest, 2) if not wet(x+r*math.cos(turn), z+r*math.sin(turn))), widest)
    def centred(x, z, turn):
        left, right = bank(x, z, turn-math.pi/2), bank(x, z, turn+math.pi/2)
        off = (right-left)/2
        return x-off*math.sin(turn), z+off*math.cos(turn)
    start = min(((r, x+r*math.cos(a), z+r*math.sin(a)) for r in range(0, 200, 4) for a in (k*math.pi/12 for k in range(24)) if wet(x+r*math.cos(a), z+r*math.sin(a))), default=None)
    if not start: return [(x, z), (x, z)]
    # Along the river the water goes on for longest.
    turn = max((k*math.pi/24 for k in range(24)), key=lambda t: bank(*start[1:], t)+bank(*start[1:], t+math.pi))
    halves = []
    for way in (turn, turn+math.pi):
        at, line = centred(*start[1:], way), []
        while len(line) < 800:
            line.append(at)
            free = [t for t in (way+k*.15*s for k in range(7) for s in (1, -1)) if wet(at[0]+step*math.cos(t), at[1]+step*math.sin(t))]
            if not free: break
            ahead = centred(at[0]+step*math.cos(free[0]), at[1]+step*math.sin(free[0]), free[0])
            if math.dist(ahead, at) < step/3 or any(math.dist(ahead, p) < step*.6 for p in line[:-2]): break
            way = math.atan2(ahead[1]-at[1], ahead[0]-at[0])
            at = ahead
        halves.append(line)
    return halves[0][::-1]+halves[1][1:]
