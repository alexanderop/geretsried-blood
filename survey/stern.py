"""Am Stern: the shops around the car park on Sudetenstraße, and Edeka on Breslauer Weg. Bays, trees, hedges and signs were
traced on DOP20 and in Street View, see geretsried-stern.json. engine/stern.blood builds the shop fronts.
The flats at Königsberger Weg 4 are made in the same way, see geretsried-koenigsberger.json and engine/koenigsberger.blood."""
from html import escape
from pathlib import Path
import json, math, struct
from names import names, R
from survey.shapes import corners, heading, upright
from survey.tile import tile_of

sites = {}
for file in ("stern", "koenigsberger"): sites |= json.loads((Path(__file__).parent.parent/f"src/data/towns/geretsried-{file}.json").read_text())
# About so many of the bays hold a car that stays. The planner uses some of the others, see traffic/shops.mjs.
FULL = .40
CLEARED = {R.tree, R.garden, R.parked_car, R.front_door, R.garage_door, R.balcony, R.item, R.chimney}
RED, GREEN, BLUE, YELLOW, WHITE = "#cd1719", "#57a639", "#1c4f9c", "#ffcf00", "#fff"

class Frame:
    """Metres along and across a car park."""
    def __init__(self, name):
        site = names[name]
        self.x, self.z, self.u, self.v = site["x"], site["z"], math.cos(site["angle"]), math.sin(site["angle"])
        self.plan = sites[name]
    def at(self, d, s): return self.x+self.u*d-self.v*s, self.z+self.v*d+self.u*s
    def way(self, d, s): return self.u*d-self.v*s, self.v*d+self.u*s
    def back(self, x, z): return (x-self.x)*self.u+(z-self.z)*self.v, (z-self.z)*self.u-(x-self.x)*self.v
    def within(self, x, z):
        d, s = self.back(x, z)
        return any(west < d < east and north < s < south for west, north, east, south in [self.plan["zone"], *self.plan.get("more", [])])

FRAMES = [Frame("stern"), Frame("heininger"), Frame("koenigsberger")]
centre = ["Einkaufszentrum Am Stern", "Shopping centre · Sudetenstraße 29–43", "einkaufszentrum-am-stern", *(round(v, 1) for v in FRAMES[0].at(26, 13)), 1, -.54, .62, 125]
flats = ["Königsberger Weg 4", "Flats · Stein", "koenigsberger-weg-4", *(round(v, 1) for v in FRAMES[2].at(33, 4)), 3, -.62, .36, 62]

def build(tile):
    for frame in FRAMES:
        if tile_of(frame.x, frame.z) != tile.at: continue
        clear(tile, frame)
        plan = frame.plan
        for x, z, *look in plan["trees"]: tile.emit(R.tree, *frame.at(x, z), *look)
        for line in plan["hedges"]: hedge(tile, frame, line)
        for line in plan.get("tall", []): hedge(tile, frame, line, 1.7)
        for at in plan.get("shrubs", []): tile.emit(R.garden, *frame.at(*at), 1, 0, names["gardens"].index("shrub"))
        for number, row in enumerate(plan["rows"]): bays(tile, frame, number, *row)
        for sign in plan["signs"]: hang(tile, frame, sign)

def clear(tile, frame):
    """Takes away what was planted, parked and hung there by rule, and the walls behind the shop fronts."""
    old, tile.data = tile.data, bytearray()
    for record in struct.iter_unpack("<10f", old):
        kind, x, z = record[:3]
        gone = kind in CLEARED and frame.within(x, z)
        gone |= kind == R.road and record[7] == 3 and frame.within(x, z)
        gone |= kind == R.parked_car and any(math.dist((x, z), frame.at(*mouth)) < 9 for mouth in frame.plan["mouths"])
        # The edge of a roof above an open front is built together with the front.
        gone |= kind == R.eave and any(along(frame, line, [record[1:4:2], record[4:7:2]]) for line in frame.plan["open"] if not line[4])
        if gone: continue
        keep = lambda kind, face: tile.data.extend(struct.pack("<10f", kind, *face))
        if R.roof <= kind < R.roof+1 and any(all(west < d < east and north < s < south for d, s in local(frame, record[1:])) for west, north, east, south in frame.plan.get("lids", [])):
            keep(kind-R.roof+R.far_roof, record[1:])
            continue
        kept = opened(frame, record[1:]) if R.wall <= kind < R.far_wall else [record[1:]]
        for face in kept: keep(kind, face)
        # From far away the plain wall takes the place of the front.
        if kept != [record[1:]]: keep(kind-R.wall+R.far_wall, record[1:])
    tile.crowns = [crown for crown in tile.crowns if not frame.within(*crown[:2])]

def local(frame, face): return [frame.back(face[k], face[k+2]) for k in (0,3,6)]
def along(frame, line, points):
    """Do all points lie on the front that a line of "open" describes?"""
    axis, place, low, high, _ = line
    across, beside = (0, 1) if axis == "d" else (1, 0)
    return all(abs(p[across]-place) <= .5 and low-.3 < p[beside] < high+.3 for p in (frame.back(*q) for q in points))

def opened(frame, face):
    """The part of a wall that stays above a shop front, or the wall as it was."""
    for line in frame.plan["open"]:
        if along(frame, line, [(face[k], face[k+2]) for k in (0,3,6)]) and upright(face): return above(face, line[4]) if line[4] else []
    return [face]

def above(face, height):
    ring, found = corners(face), []
    for a, b in zip(ring, ring[1:]+ring[:1]):
        if a[1] >= height: found.append(a)
        if (a[1]-height)*(b[1]-height) < 0:
            t = (height-a[1])/(b[1]-a[1])
            found.append((a[0]+(b[0]-a[0])*t, height, a[2]+(b[2]-a[2])*t))
    return [[*found[0], *found[k], *found[k+1]] for k in range(1, len(found)-1)]

def hedge(tile, frame, line, size=1):
    a, b = frame.at(*line[:2]), frame.at(*line[2:])
    u, v, length = heading(a, b)
    count = max(1, round(length/1.2/size))
    for k in range(count):
        t = length*(k+.5)/count
        tile.emit(R.garden, a[0]+u*t, a[1]+v*t, u, v, names["gardens"].index("hedge"), size if size > 1 else 0)

def bays(tile, frame, number, d, s, along, across, count, nose, side):
    for k in range(count):
        x, z = frame.at(d+along*k, s+across*k)
        u, v = frame.way(nose, side)
        full = ((k*.618034+number*.377)%1) < FULL
        tile.emit(R.bay, x, z, u, v, int(full))
        # Most drive in forwards. A few stand a little askew.
        turn = -1 if (k*7+number)%5 == 0 else 1
        shift = ((k*5+number*3)%7-3)*.012
        if full: tile.emit(R.parked_car, x-v*shift, z+u*shift, u*turn, v*turn, k*7+number*13, 0)

# ---- Signs ----
def hang(tile, frame, sign):
    width, height = sign["size"]
    tile.stand(tile.town.ground.at(*frame.at(*sign["at"])))
    # The frame around it is part of the sign, only ordinary shops get an iron one.
    (d, s), (u, v) = sign["at"], sign["face"]
    tile.emit(R.shop, *frame.at(d, s), *frame.way(u, v), len(tile.cells), width, sign["y"], height)
    if "both" in sign: tile.emit(R.shop, *frame.at(d-u*sign["both"], s-v*sign["both"]), *frame.way(-u, -v), len(tile.cells), width, sign["y"], height)
    tile.cells.append(cell(len(tile.cells), sign["text"], sign["style"], width, height))

def cell(k, text, style, width, height):
    """One sign, drawn in metres from its middle and stretched to fill its cell of the atlas."""
    return (f'<g transform="translate({k%4*512+256} {k//4*96+48}) scale({512/width:.2f} {96/height:.2f})">'
            + "".join(STYLES[style](text, width, height))+"</g>")

def plate(width, height, colour): return f'<rect x="{-width/2}" y="{-height/2}" width="{width}" height="{height}" fill="{colour}"/>'
def words(text, x, y, size, colour, width, more=""):
    """Letters of a given height, made narrower if they would run over."""
    room = f' textLength="{width:.2f}" lengthAdjust="spacingAndGlyphs"' if width else ""
    return f'<text x="{x:.2f}" y="{y+size*.36:.2f}" font-size="{size:.2f}" fill="{colour}"{room}{more}>{escape(text)}</text>'

def penny(text, w, h):
    name, place = text.split(" ", 1)
    yield plate(w, h, RED)
    if w < 2: yield words(name[:-1], 0, -.08*h, .42*h, WHITE, .72*w); yield words(place, 0, .3*h, .2*h, WHITE, .4*w); return
    yield words(name[:-1], -.23*w, 0, .5*h, WHITE, .38*w, ' font-style="italic"')
    yield f'<circle cx="{-.015*w:.2f}" cy="{.12*h:.2f}" r="{.075*h:.2f}" fill="{YELLOW}"/>'
    yield words(place, .25*w, .02*h, .3*h, WHITE, .3*w, ' font-weight="normal"')
def plain(back, front, share=.86, size=.62, more=""):
    def draw(text, w, h):
        # Without a back the letters are fixed to the wall one by one.
        if back: yield plate(w, h, back)
        yield words(text, 0, 0, size*h, front, share*w, more)
    return draw
SERIF = ' font-family="Georgia,serif" font-weight="normal"'
SCRIPT = ' font-family="Snell Roundhand,Brush Script MT,cursive"'
def ring(text, w, h):
    yield f'<circle r="{.46*h}" fill="#b9bcbe"/><circle r="{.42*h}" fill="{WHITE}"/><circle r="{.34*h}" fill="none" stroke="{RED}" stroke-width="{.075*h}"/>'
    yield words(text, 0, 0, .42*h, RED, 0, SERIF)
def orterer(text, w, h):
    # The bows stay on the sign, however flat it is. What sticks out would show on the next one.
    wide = min(w, 1.15*h)
    for k, colour in enumerate((RED, WHITE, "#e8641b", WHITE)):
        r = (.40-k*.09)*wide
        yield f'<path d="M{-r:.2f} {.02*h:.2f}A{r:.2f} {r:.2f} 0 0 1 {r:.2f} {.02*h:.2f}Z" fill="{colour}"/>'
    yield words(text, 0, .2*h, .3*h, BLUE, .82*wide)
def green(text, w, h):
    first, *rest = text.split(" ") if " " in text else text.split("-")
    yield plate(w, h, GREEN); yield words(first, 0, -.2*h, .3*h, WHITE, 0); yield words(" ".join(rest), 0, .18*h, .32*h, WHITE, .84*w)
def geyer(text, w, h):
    first, name = text.split(" ")
    yield plate(w, h, "#9d1b1e"); yield plate(.42*w, .92*h, "#f3f1ea")
    yield words(first, 0, -.2*h, .3*h, "#222", .36*w, ' font-weight="normal"'); yield words(name, 0, .2*h, .42*h, "#111", .34*w)
    if w > 2:
        for x, over, under in ((-.36, "Schließanlagen", "Tresore"), (.36, "Briefkästen", "Schlüssel")): yield words(over, x*w, -.18*h, .22*h, WHITE, .2*w); yield words(under, x*w, .2*h, .22*h, WHITE, .14*w)
def heininger(text, w, h):
    yield plate(w, h, "#f2ead0")
    yield f'<rect x="{-w/2}" y="{.28*h:.2f}" width="{w}" height="{.22*h:.2f}" fill="#8fb4d9"/>'
    yield words(text, 0, -.08*h, .56*h, "#1d5fae", .84*w, ' font-style="italic"')
def edeka(text, w, h):
    yield plate(w, h, "#f6f3e6"); yield f'<rect x="{-.42*w}" y="{-.45*h}" width="{.84*w}" height="{.68*h}" fill="{YELLOW}"/>'
    yield words(text, 0, -.11*h, .62*h, "#1d5fae", .5*w); yield words("EDEKA", 0, .36*h, .15*h, "#1d5fae", .7*w)
def lines(back, front, share=.84):
    def draw(text, w, h):
        first, rest = text.split(" ", 1)
        yield plate(w, h, back); yield words(first, 0, -.2*h, .24*h, front, .6*w); yield words(rest, 0, .18*h, .26*h, front, share*w)
    return draw
def pylon(text, w, h):
    yield plate(w, h, YELLOW)
    yield f'<g transform="rotate(90)">{words(text, 0, 0, .55*w, "#1d5fae", .84*h)}</g>'
def parking(text, w, h):
    yield plate(w, h, "#e9e9e4"); yield f'<rect x="{-.46*w}" y="{-.46*h}" width="{.92*w}" height="{.2*h}" fill="{YELLOW}"/>'
    yield words("EDEKA", 0, -.36*h, .15*h, "#1d5fae", .5*w); yield f'<rect x="{-.4*w}" y="{-.2*h}" width="{.34*w}" height="{.38*h}" fill="{BLUE}"/>'
    yield words("P", -.23*w, 0, .32*h, WHITE, 0); yield words(text.split(" ", 1)[1], .2*w, 0, .15*h, "#222", .4*w); yield words("Kundenparkplatz", 0, .34*h, .12*h, "#222", .8*w)
def marc(text, w, h):
    # Three words in red, blue and green above two thin lines.
    for word, x, tone in zip(text.split("-"), (-.33, -.02, .29), ("#a3202b", "#23487f", "#1f7a45")): yield words(word+("-" if x < .2 else ""), x*w, -.12*h, .5*h, tone, .33*w)
    yield f'<rect x="{-.48*w}" y="{.26*h:.2f}" width="{.94*w}" height="{.07*h:.2f}" fill="#d9a514"/>'
def waldorf(text, w, h):
    for word, x, y, size in zip(text.split(" "), (-.18, 0, .2), (-.3, 0, .3), (.24, .27, .24)): yield words(word, x*w, y*h, size*h, "#2f6a7c", .94*w if y == 0 else 0)
def daniele(text, w, h):
    # The name in script below a steaming cup.
    yield words(text, -.1*w, .16*h, .42*h, "#3b2a28", .74*w, SCRIPT)
    for path in (f"M{.2*w} {-.2*h}h{.2*w}q0 {.26*h} {-.1*w} {.26*h}t{-.1*w} {-.26*h}Z", f"M{.4*w} {-.16*h}q{.09*w} 0 {.02*w} {.14*h}", f"M{.27*w} {-.28*h}q{.05*w} {-.08*h} 0 {-.16*h}", f"M{.33*w} {-.28*h}q{.05*w} {-.08*h} 0 {-.16*h}", f"M{.14*w} {.12*h}h{.32*w}"):
        yield f'<path d="{path}" fill="none" stroke="#3b2a28" stroke-width="{.035*h}"/>'
def pair(text, w, h):
    # Two firms share the lowest board.
    first, name = text.rsplit(" ", 1)
    yield plate(w, h, "#f3f1ea"); yield words(first, -.27*w, .05*h, .42*h, "#3b2a28", .34*w, SCRIPT)
    yield f'<rect x="{-.01*w}" y="{-.4*h}" width="{.012*w}" height="{.8*h}" fill="#c9c6bd"/>'
    yield words("Schlüsseldienst", .26*w, -.2*h, .24*h, "#222", .4*w, ' font-weight="normal"'); yield words(name, .26*w, .2*h, .4*h, "#111", .38*w)
def wyrwich(text, w, h):
    # The name in red at both ends, what the firm does in the middle.
    yield plate(w, h, "#f2f2ef")
    for x in (-.33, .33): yield words(text, x*w, 0, .62*h, "#cf3430", .24*w)
    yield f'<path d="M{-.17*w:.2f} {.3*h:.2f}q{-.012*w:.3f} {-.35*h:.2f} {.008*w:.3f} {-.62*h:.2f}q{.0:.1f} {.25*h:.2f} {.012*w:.3f} {.62*h:.2f}Z" fill="#e2553c"/>'
    yield words("Heizung | Sanitär | Klimatechnik", .01*w, 0, .3*h, "#2b3e63", .27*w, ' font-weight="normal"')
def halves(over, under, more):
    """Two lines on two colours, for the boards of a newspaper shop."""
    def draw(text, w, h):
        yield plate(w, h, over); yield f'<rect x="{-w/2}" y="{.05*h:.2f}" width="{w}" height="{.45*h:.2f}" fill="{under[0]}"/>'
        yield words(text, 0, -.22*h, .34*h, WHITE, .88*w, SERIF); yield words(more, 0, .27*h, .3*h, under[1], .7*w)
    return draw
def lotto(text, w, h):
    yield plate(w, h, YELLOW)
    for k in range(4): yield f'<ellipse cx="{-.3*w}" cy="{-.1*h}" rx="{.05*h}" ry="{.16*h}" transform="rotate({45+90*k} {-.3*w} {-.1*h}) translate(0 {-.14*h})" fill="{RED}"/>'
    yield words(text, .1*w, -.1*h, .5*h, RED, .56*w); yield words("Lotto · Tabak · Zeitschriften", 0, .36*h, .2*h, "#222", .84*w)
def stele(text, w, h):
    yield plate(w, h, "#9c1c22")
    yield f'<g transform="rotate(-90)">{words(text, 0, 0, .5*w, WHITE, .8*h)}</g>'
def stop(text, w, h):
    yield plate(w, h, YELLOW); yield f'<circle r="{.44*h}" fill="#00713d"/><circle r="{.36*h}" fill="{YELLOW}"/>'; yield words(text, 0, 0, .5*h, "#00713d", 0)
def timetable(text, w, h):
    yield plate(w, h, "#1f63b5"); yield words(text, 0, -.42*h, .1*h, WHITE, .8*w)
    for k, line in enumerate(("370", "372", "374", "379")): yield f'<rect x="{-.42*w}" y="{(-.32+k*.1)*h:.2f}" width="{.84*w}" height="{.08*h:.2f}" fill="{WHITE}"/>'; yield words(line, 0, (-.28+k*.1)*h, .07*h, "#222", 0)
    yield f'<rect x="{-.42*w}" y="{.12*h}" width="{.84*w}" height="{.34*h}" fill="#eef0ee"/>'
def charging(text, w, h):
    yield plate(w, h, "#1f55a8"); yield f'<rect x="{-.32*w}" y="{-.36*h}" width="{.26*w}" height="{.52*h}" fill="{WHITE}"/><path d="M{.06*w} {.1*h}h{.3*w}v{-.2*h}l{-.08*w} {-.16*h}h{-.16*w}Z" fill="{WHITE}"/>'
    yield words(text, 0, .34*h, .14*h, WHITE, .86*w)

def halt(text, w, h):
    # No stopping: a red cross and ring on blue.
    yield f'<circle r="{.49*h}" fill="{RED}"/><circle r="{.39*h}" fill="{BLUE}"/>'
    for turn in (45, -45): yield f'<rect transform="rotate({turn})" x="{-.42*w}" y="{-.05*h}" width="{.84*w}" height="{.1*h}" fill="{RED}"/>'
    yield text

STYLES = {"penny":penny, "halt":halt, "number":plain(BLUE, WHITE, .5, .7), "rossmann":plain(None, "#d5232a", .92, .74, SERIF), "rossmann-door":plain("#15171a", "#d5232a", .7, .72, SERIF), "ring":ring, "orterer":orterer, "orterer-board":lambda text, w, h: [plate(w, h, "#f3f1ea"), *orterer(text, w, h)],
          "takko":plain("#ffd500", "#1b2a6b", .78, .5), "denns":plain(None, GREEN, .94, .62), "green":green, "geyer":geyer, "daniele":daniele,
          "rossmann-board":plain("#f3f1ea", "#d5232a", .92, .6, SERIF),
          "school":plain("#e6e5e0", "#2a2d5c", .84, .66), "pool":plain(None, "#33373b", .98, .8), "board":plain("#e9eef0", "#24477c", .92, .2), "marc":marc, "waldorf":waldorf, "stele":stele, "museum":plain(None, "#7c1f24", .96, .72), "firesign":lines("#b01c22", WHITE, .8), "hinterhalt":plain(None, "#23272d", .94, .8), "park":plain("#23272d", WHITE, .8, .6),
          "screen":plain("#24704a", "#eef3ec", .9, .55), "timber":plain("#dfe3e6", "#23272d", .86, .5), "banner":plain("#a81d35", WHITE, .8, .52, SCRIPT), "apotheke":plain(None, "#2f8d45", .94, .7), "heininger":heininger, "edeka":edeka, "fleisch":lines("#1f3f8f", WHITE),
          "fascia":plain("#e9ebe8", "#2b3a33", .8, .5), "lightbox":plain("#f1f2ee", "#7ab648", .86, .56, ' font-weight="normal"'), "hair":plain("#23262a", "#e9e9e6", .86, .6), "broker":plain("#c9ced2", "#2c5560", .84, .5, SERIF), "entry":lines("#dfe3e4", "#33424a", .7),
          "wyrwich":wyrwich, "pair":pair, "merkur":halves("#1d4f8f", (YELLOW, "#5a1d1d"), "MEHR ZEITUNG"), "papers":halves("#0f7a6b", ("#c4212b", WHITE), "Abendzeitung"), "lotto":lotto, "hours":lines("#3a271c", "#f2ead0", .7), "pylon":pylon, "parking":parking, "stop":stop, "timetable":timetable, "charging":charging}
