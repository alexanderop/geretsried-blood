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
def tedi(text, w, h):
    size = min(w, h)
    yield plate(w, h, "#1746a8"); yield f'<circle r="{.42*size:.2f}" fill="none" stroke="{YELLOW}" stroke-width="{.035*size:.3f}"/>'
    yield plate(.98*size, .3*size, "#1746a8"); yield words(text, 0, 0, .34*size, YELLOW, .92*size)
def carmaker(text, w, h):
    # Letters in a ring, not the badge itself.
    yield f'<circle r="{.49*h:.2f}" fill="#2a5db0"/><circle r="{.41*h:.2f}" fill="{WHITE}"/><circle r="{.37*h:.2f}" fill="#2a5db0"/>'
    yield words(text.split(" ")[0], 0, 0, .4*h, WHITE, .56*h)
def bank(text, w, h):
    yield f'<rect x="{-.5*w:.2f}" y="{-.42*h:.2f}" width="{1.1*h:.2f}" height="{.84*h:.2f}" fill="#1c4fa8"/><path d="M{-.5*w+.2*h:.2f} {-.1*h:.2f}l{.35*h:.2f} {.32*h:.2f}l{.35*h:.2f} {-.32*h:.2f}" fill="none" stroke="#f08a2c" stroke-width="{.16*h:.2f}"/>'
    yield words(text, .095*w, 0, .74*h, "#1c4fa8", .8*w)
def slogan(text, w, h):
    # A name in a frame and a line beside it.
    name, line = text[:11], text[12:]
    yield plate(w, h, "#17191c"); yield f'<rect x="{-.3*w:.2f}" y="{-.28*h:.2f}" width="{.22*w:.2f}" height="{.56*h:.2f}" fill="none" stroke="#d5232a" stroke-width="{.05*h:.3f}"/>'
    yield words(name, -.19*w, 0, .36*h, WHITE, .19*w); yield words(line, .12*w, 0, .24*h, "#d9dadb", .34*w, ' font-weight="normal"')
def phones(text, w, h):
    # Four makers in their colours on grey.
    yield plate(w, h, "#8b9094")
    for word, x, tone, wide in zip(text.split(" "), (-.22, .1, .27), ("#d5232a", "#d8107c", "#17318f"), (.28, 0, 0)): yield words(word, x*w, 0, .56*h, tone, wide*w)
    yield f'<rect x="{-.48*w:.2f}" y="{-.36*h:.2f}" width="{.11*w:.2f}" height="{.72*h:.2f}" fill="#3d4a7a"/><rect x="{.37*w:.2f}" y="{-.4*h:.2f}" width="{.11*w:.2f}" height="{.8*h:.2f}" fill="#d8107c"/>'
    yield words("@", -.425*w, 0, .5*h, WHITE, 0); yield words("T", .425*w, 0, .56*h, WHITE, 0)
def toys(text, w, h):
    first, name = text.split(" ")
    yield plate(w, h, "#cfe3ee"); yield words(first, -.08*w, -.14*h, .4*h, "#2a66b8", .6*w, ' font-style="italic"'); yield words(name, .14*w, .24*h, .34*h, "#c8322f", .32*w, ' font-style="italic"')
    for x, y, tone in ((-.43, -.2, YELLOW), (-.45, .26, "#2a66b8"), (.42, -.24, "#f0913a"), (.44, .2, RED)): yield f'<circle cx="{x*w:.2f}" cy="{y*h:.2f}" r="{.11*h:.3f}" fill="{tone}"/>'
def tea(text, w, h):
    # A band between two ovals.
    yield f'<rect x="{-.4*w:.2f}" y="{-.24*h:.2f}" width="{.8*w:.2f}" height="{.48*h:.2f}" fill="#b0436f"/>'
    for x in (-.44, .44): yield f'<ellipse cx="{x*w:.2f}" rx="{.058*w:.2f}" ry="{.48*h:.2f}" fill="#b0436f"/>'; yield words("Tee", x*w, 0, .4*h, "#e9c9d8", 0, SCRIPT)
    yield words(text, 0, 0, .34*h, "#e9dbe4", .5*w)
def mark(text, w, h):
    yield plate(w, h, "#f3f1ea"); yield words("A", 0, -.12*h, .78*h, "#cf2a27", .8*w, SERIF); yield words(text.split(" ")[0], 0, .4*h, .13*h, "#cf2a27", .84*w)
def bakery(text, w, h):
    name, *rest = text.split(" ")
    yield plate(w, h, "#f3f1ea"); yield words(name, -.12*w, 0, .62*h, "#4a1f1c", .56*w)
    for k, word in enumerate(rest): yield words(word, .33*w, (k-.5)*.4*h, .27*h, "#4a1f1c", .24*w)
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

# ---- Signs between Breslauer Weg and Jeschkenstraße ----
def rows_of(back, *lines):
    """A board with words below each other: text (None for the first words of the sign), colour, height, middle and width, all as parts of the board."""
    def draw(text, w, h):
        if back: yield plate(w, h, back)
        for word, colour, size, y, wide, *more in lines: yield words(word or text, 0, y*h, size*h, colour, wide*w, *more)
    return draw
ITALIC = ' font-style="italic"'
def spielothek(text, w, h):
    # Upright boards have the words turned.
    if h > w: yield plate(w, h, "#23242a"); yield f'<g transform="rotate(-90)">{words(text, 0, 0, .5*w, "#d8c9a0", .8*h)}</g>'; return
    yield plate(w, h, "#a5232a"); yield words(text.split(" ")[0], -.36*w, 0, .74*h, "#15161a", .17*w); yield words(text.split(" ")[1], .1*w, 0, .52*h, "#e9e4da", .68*w)
def innings(text, w, h):
    name, rest = text.split(" ")
    yield plate(w, h, "#7f8180"); yield words(name, 0, -.32*h, .13*h, WHITE, .4*w)
    for x, r in ((-.4, .13), (.4, .11)): yield f'<circle cx="{x*w:.2f}" cy="{-.3*h:.2f}" r="{r*h:.2f}" fill="{WHITE}"/>'
    for line, y, size in ((rest, -.08, .13), ("AEROBIC + BOXGYM", .16, .12)): yield words(line, 0, y*h, size*h, WHITE, (.34 if y < 0 else .62)*w, ' font-weight="normal"')
    yield f'<path d="M{-.36*w:.2f} {.02*h:.2f}V{.4*h:.2f}H{.36*w:.2f}V{.02*h:.2f}" fill="none" stroke="{WHITE}" stroke-width="{.012*h:.3f}"/>'
def prices(text, w, h):
    # The tall board of the petrol station. No price is a real one.
    first, second = text.split(" ")
    yield plate(w, h, "#1746a8"); yield f'<path d="M{-.5*w} {-.5*h}h{w}v{.08*h}l{-w} {.3*h}Z" fill="#7cc04b"/><rect x="{-.4*w}" y="{-.46*h}" width="{.8*w}" height="{.14*h}" fill="{WHITE}"/>'
    yield words(first, 0, -.39*h, .1*h, "#1746a8", .62*w); yield f'<ellipse cy="{-.2*h}" rx="{.36*w}" ry="{.035*h}" fill="{RED}"/>'; yield words(second, 0, -.2*h, .05*h, WHITE, .4*w)
    yield f'<rect x="{-.42*w}" y="{-.14*h}" width="{.84*w}" height="{.12*h}" fill="{WHITE}"/>'; yield words("MAXX Motion", 0, -.08*h, .06*h, "#e07a2c", .7*w)
    for k, name in enumerate(("Diesel", "Diesel MM", "Super E10", "Super 95", "Super 100")):
        y = (.04+.062*k)*h
        yield words(name, -.2*w, y, .032*h, WHITE, .4*w); yield f'<rect x="{.1*w}" y="{y-.02*h:.2f}" width="{.32*w}" height="{.042*h}" fill="#10131a"/>'; yield words("8.88", .26*w, y, .036*h, "#dfe6ef", .26*w)
    for k, tone in enumerate((RED, BLUE, "#e07a2c", "#3b7f4a")): yield f'<rect x="{(-.42+.215*k)*w:.2f}" y="{.38*h}" width="{.19*w}" height="{.04*h}" fill="{WHITE}"/><rect x="{(-.39+.215*k)*w:.2f}" y="{.39*h}" width="{.13*w}" height="{.02*h}" fill="{tone}"/>'
def third(draw):
    """One of three boards above each other: a cell of the atlas is too low for a sign that is as high as a house."""
    def part(text, w, h):
        *words_, k = text.split(" ")
        yield f'<svg x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" viewBox="{-w/2} {(int(k)-1.5)*h} {w} {h}">'; yield from draw(" ".join(words_), w, 3*h); yield "</svg>"
    return part
def viva(text, w, h): yield plate(w, h, RED); yield words(text, 0, 0, .7*h, WHITE, .5*w, ITALIC)
def wash(text, w, h): yield plate(w, h, "#eef1f3"); yield f'<path d="M{.1*w} {.4*h}q{.2*w} {-.1*h} {.36*w} {-.7*h}" fill="none" stroke="#e07a2c" stroke-width="{.14*h}"/>'; yield words(text, -.1*w, 0, .56*h, "#1f7bb8", .62*w, ITALIC)
def seal(text, w, h):
    # A round stamp with teeth.
    yield f'<circle r="{.44*h:.3f}" fill="none" stroke="#b01c22" stroke-width="{.1*h:.3f}" stroke-dasharray="{.05*h:.3f} {.036*h:.3f}"/><circle r="{.44*h:.3f}" fill="#b01c22"/><circle r="{.36*h:.3f}" fill="none" stroke="{WHITE}" stroke-width="{.012*h:.3f}"/>'
    for word, y in zip(text.split(" "), (-.09, .13)): yield f'<g transform="rotate(-6)">{words(word, 0, y*h, .2*h, WHITE, .56*h)}</g>'
def physio(text, w, h):
    yield plate(w, h, "#ece9e6")
    for x, y, r, tone in ((-.3, .2, .24, "#cfc6c0"), (.22, .24, .3, "#c3b7b0"), (.42, .02, .2, "#d8cfc9")): yield f'<ellipse cx="{x*w:.2f}" cy="{y*h:.2f}" rx="{r*w:.2f}" ry="{.2*h:.2f}" fill="{tone}"/>'
    yield f'<ellipse cx="{-.38*w:.2f}" cy="{-.36*h:.2f}" rx="{.09*w:.2f}" ry="{.1*h:.2f}" fill="none" stroke="#b01c22" stroke-width="{.03*h:.3f}"/>'; yield words(text, .04*w, -.12*h, .2*h, "#b5534f", .6*w); yield words("w/m/d", .04*w, .1*h, .17*h, "#b5534f", .24*w)
def ring_of(text, w, h):
    yield f'<circle r="{.42*h:.3f}" fill="none" stroke="#c4512a" stroke-width="{.13*h:.3f}"/>'; yield words(text, 0, 0, .01*h, "#c4512a", 0)
def aldi(text, w, h):
    first, second = text.split(" ")
    yield plate(w, h, "#e2662b"); yield plate(.9*w, .92*h, "#15254f")
    for k in range(3): yield f'<path d="M{(-.3+.16*k)*w:.2f} {.02*h:.2f}l{.14*w:.2f} {-.36*h:.2f}h{.1*w:.2f}l{-.1*w:.2f} {.36*h:.2f}Z" fill="#35a3cf"/>'
    yield words(first, 0, .2*h, .2*h, WHITE, .72*w); yield words(second, 0, .36*h, .08*h, "#35a3cf", .3*w)
def oku(text, w, h):
    name, rest = text.split(" ", 1)
    yield plate(w, h, "#b9c4cb"); yield f'<ellipse cx="{-.02*w:.2f}" rx="{.34*w:.2f}" ry="{.4*h:.2f}" fill="none" stroke="#5f9cc9" stroke-width="{.12*h:.3f}"/>'
    yield words(name, .12*w, .06*h, .4*h, "#26486b", .5*w); yield words(rest, 0, .38*h, .15*h, "#26486b", .8*w); yield words("plastic and pool products", -.2*w, -.36*h, .1*h, "#26486b", .52*w)
def kuehne(text, w, h):
    # Three blocks before the name.
    size = min(.3*w, h) if " " in text else 0
    for k in range(3 if size else 0): yield f'<path d="M{-.5*w+size*(.1+.28*k):.2f} {.3*h-.2*h*k:.2f}l{.24*size:.2f} {-.16*h:.2f}l{.24*size:.2f} {.1*h:.2f}v{.24*h:.2f}l{-.24*size:.2f} {.16*h:.2f}l{-.24*size:.2f} {-.1*h:.2f}Z" fill="#2347a0" stroke="#e8ebf2" stroke-width="{.03*h:.3f}"/>'
    if size: yield words(text, .5*size, 0, .52*h, "#2347a0", .98*w-size)
    else: yield f'<g transform="skewY(-9)">{words(text, 0, 0, .78*h, "#2347a0", .94*w)}</g>'
def running_up(back, front, share=.9):
    """Words that run up a narrow board."""
    def draw(text, w, h): yield plate(w, h, back); yield f'<g transform="rotate(-90)">{words(text, 0, 0, .62*w, front, share*h)}</g>'
    return draw
def ankauf(text, w, h):
    first, second = text.split(" ")
    yield plate(w, h, "#1f49b0")
    for k, letter in enumerate(first): yield words(letter, 0, (-.4+.132*k)*h, .11*h, "#f6d53a", 0)
    yield words(second, 0, .42*h, .07*h, "#f6d53a", .7*w)
def verbot(text, w, h):
    yield plate(w, .62*h, "#ecebe6").replace(f'y="{-.31*h}"', f'y="{-.5*h}"'); yield f'<rect x="{-w/2}" y="{.16*h:.2f}" width="{w}" height="{.32*h:.2f}" fill="#e5a01c"/>'
    yield words(text, 0, -.42*h, .07*h, "#222", .86*w)
    for k in range(3): yield f'<circle cx="{-.3*w:.2f}" cy="{(-.28+.13*k)*h:.2f}" r="{.05*h:.3f}" fill="none" stroke="{RED}" stroke-width="{.016*h:.3f}"/><rect x="{-.12*w:.2f}" y="{(-.3+.13*k)*h:.2f}" width="{.5*w:.2f}" height="{.03*h:.3f}" fill="#8a8a86"/>'
def wegweiser(text, w, h):
    yield plate(w, h, "#8b8f90")
    for k, word in enumerate(("Gartenberg", *text.split(" "))): yield f'<rect x="{-.46*w:.2f}" y="{(-.44+.31*k)*h:.2f}" width="{.92*w:.2f}" height="{.27*h:.2f}" fill="#f1f1ee"/>'; yield words(word, .05*w, (-.305+.31*k)*h, .16*h, "#222", .6*w if len(word) > 5 else 0)
FAT = ' font-family="Futura,Avant Garde,Arial Black,sans-serif"'
def teppich(text, w, h): yield f'<g stroke="#4a4541" stroke-width="{.05*h:.3f}">{words(text, 0, 0, .9*h, "#4a4541", .97*w, FAT)}</g>'
def tanz(text, w, h): yield plate(w, h, "#dd9a55"); yield words(text.split(" ", 1)[0], .1*w, -.2*h, .36*h, "#5c2c14", .7*w); yield words(text.split(" ", 1)[1], .16*w, .22*h, .36*h, "#5c2c14", .54*w)

OUTER = {"spielothek":spielothek, "innings":innings, "prices":third(prices), "viva":viva, "wash":wash, "seal":seal, "physio":physio, "ringo":ring_of, "aldi":aldi, "oku":oku, "kuehne":kuehne, "ankauf":ankauf, "verbot":verbot, "wegweiser":wegweiser, "teppich":teppich, "tanz":tanz,
         "bar3000":rows_of("#5a6fa8", ("Billard Bar", "#f0b13c", .34, -.2, .5), ("3000", "#f0b13c", .5, .2, .6)), "duo":rows_of("#2b2320", ("Café Bar", "#cfc4b4", .16, -.3, .3), ("Duo", WHITE, .56, .06, .6)), "zoo":rows_of("#f2c22c", ("Isartaler", "#c4322a", .3, -.22, .5), ("ZOOFACHMARKT", "#1f3f8f", .34, .2, .86)),
         "albromet":rows_of("#eceded", ("ALBROMET", "#1d3b8f", .2, -.34, .84, ITALIC), ("ARZTPRAXIS", "#333", .1, -.1, .5), ("PHYSIO", "#333", .1, .08, .3), ("Ergotherapie", "#333", .1, .26, .4)), "fahrzeug":rows_of("#232527", ("Kapfenberger Automobile", "#cfd3d4", .13, -.3, .4), (None, WHITE, .24, .06, .92), ("SOFORTIGE BARZAHLUNG!", WHITE, .13, .34, .6)),
         "golmayer":rows_of("#e9e9e6", ("KFZ-Beschriftungen", "#333", .12, -.32, .6), ("Schaufenster · Aufkleber", "#333", .12, -.12, .76), ("GOLMAYER", "#0f7a6b", .26, .16, .84)), "kapfen":plain("#3a3530", "#e3c04a", .9, .62), "premio":rows_of("#17204a", ("premio", WHITE, .26, -.3, .74, ITALIC), ("FORSTER KG", "#f0b13c", .11, -.04, .66), ("REIFEN + AUTOSERVICE", WHITE, .09, .12, .78), ("EINFAHRT", WHITE, .13, .32, .6)),
         "plakat":rows_of("#1f5b58", ("BioMarkt garantiert", "#e9efe8", .08, -.4, .5), ("PREIS", "#d8386a", .3, -.18, .44), ("WERT.", WHITE, .3, .12, .5), ("BioMarkt", "#c8d94a", .1, .38, .3)), "studio":running_up("#bfe0ee", "#1f5f94"), "omv":plain(None, WHITE, .8, .98), "wor":rows_of("#e8ebe6", ("Wor Automobile", "#3b7f4a", .44, -.16, .8), ("Meisterwerkstatt", "#333", .24, .26, .6)),
         "boeck":rows_of("#c3c5c6", ("Böck Fahrzeugtechnik", "#222", .1, -.38, .84), ("Reparaturen aller Marken", "#333", .08, -.14, .7), ("Unfall · Reifen · Klima", "#333", .08, .04, .66), ("Offroad Technik", "#333", .08, .22, .5)), "dudek":rows_of(None, ("Autotechnik", "#8b99ab", .34, -.26, .74, SERIF), ("DUDEK", "#26282c", .56, .2, .98, SERIF)), "dudeksmall":rows_of("#e9e9e6", ("Autotechnik", "#7d8a9a", .24, -.24, .5, SERIF), ("DUDEK", "#26282c", .44, .16, .7, SERIF)),
         "motul":plain("#b5202a", WHITE, .82, .66), "clubband":plain("#a81d25", WHITE, .5, .6), "faded":plain(None, "#c3bdb8", .98, .84, SERIF), "music":rows_of("#a9b83c", ("Musik", "#5c2c14", .34, -.2, .5, SCRIPT), ("Klavier · Gitarre · Gesang", "#33401a", .16, .24, .8)), "carglass":plain("#c9342a", "#f2c22c", .8, .72), "starcar":rows_of("#dfe3c9", ("STARCAR", "#8f9a1f", .34, -.24, .8), ("Autovermietung", "#333", .2, .06, .74), ("Geretsried", "#1f3f8f", .2, .3, .5)),
         "lack":rows_of("#1c1d20", ("LACKIERCENTER", WHITE, .3, -.1, .86), ("› › › › ›", "#d8472a", .4, .26, .8)), "okublue":plain(None, "#5f9cc9", .7, .9), "poster":rows_of("#9c2f2a", ("Plakat", "#e9d9c9", .2, .3, .5)), "kuehneboard":rows_of("#d9d9d4", ("BETONWERK KÜHNE", "#2347a0", .22, -.2, .84), ("Beton-Bauteile", "#333", .18, .16, .6)),
         "club57v":running_up("#17171a", "#dfe1e3"), "club57":plain(None, "#e6e8ea", .97, .92), "qmark":plain(None, "#8fb4d0", .8, 1), "imperial":rows_of("#dfe3e4", ("Imperial Ballsaal", "#5a4a1f", .18, -.1, .84, SERIF)), "shapeg":plain(None, "#a02c30", .98, .94), "axotec":plain("#e9e9e6", "#26282c", .7, .36, ITALIC)}

STYLES = OUTER | {"tedi":tedi, "vw":carmaker, "vr":bank, "body":slogan, "phones":phones, "toys":toys, "tea":tea, "mark":mark, "muehl":bakery, "kind":plain("#1b2450", WHITE, .8, .86, SERIF), "jorde":plain(None, "#26304f", .98, .84), "service":lines("#a9acad", "#26304f", .96),
          "malor":plain("#cfc3ab", "#4a3a30", .84, .4), "redscript":plain(None, "#b8322c", .96, .9, SCRIPT), "arkaden":plain(None, "#c4322a", .98, .94, SERIF), "finance":lines("#5a2320", WHITE, .92), "rent":plain("#e9ebea", "#3a4245", .84, .42), "jacks":plain(None, "#cbbfa5", .98, .96),
          "cafe":plain("#24221f", "#e9e6da", .84, .66, SCRIPT), "gelato":plain("#f1efe8", "#3b2a4a", .82, .62), "blume":plain(None, "#f3e9e4", .4, .95, SCRIPT), "nails":plain("#c2317d", "#e8c98a", .76, .66, SCRIPT), "film":plain("#dfe1df", "#c4322a", .84, .56), "billion":plain("#e9ebea", "#26292c", .8, .66), "woolworth":plain("#f1f1ee", "#c8202a", .94, .86),
          "penny":penny, "halt":halt, "number":plain(BLUE, WHITE, .5, .7), "rossmann":plain(None, "#d5232a", .92, .74, SERIF), "rossmann-door":plain("#15171a", "#d5232a", .7, .72, SERIF), "ring":ring, "orterer":orterer, "orterer-board":lambda text, w, h: [plate(w, h, "#f3f1ea"), *orterer(text, w, h)],
          "takko":plain("#ffd500", "#1b2a6b", .78, .5), "denns":plain(None, GREEN, .94, .62), "green":green, "geyer":geyer, "daniele":daniele,
          "rossmann-board":plain("#f3f1ea", "#d5232a", .92, .6, SERIF),
          "school":plain("#e6e5e0", "#2a2d5c", .84, .66), "pool":plain(None, "#33373b", .98, .8), "board":plain("#e9eef0", "#24477c", .92, .2), "marc":marc, "waldorf":waldorf, "stele":stele, "museum":plain(None, "#7c1f24", .96, .72), "firesign":lines("#b01c22", WHITE, .8), "hinterhalt":plain(None, "#23272d", .94, .8), "park":plain("#23272d", WHITE, .8, .6),
          "screen":plain("#24704a", "#eef3ec", .9, .55), "timber":plain("#dfe3e6", "#23272d", .86, .5), "banner":plain("#a81d35", WHITE, .8, .52, SCRIPT), "apotheke":plain(None, "#2f8d45", .94, .7), "heininger":heininger, "edeka":edeka, "fleisch":lines("#1f3f8f", WHITE),
          "fascia":plain("#e9ebe8", "#2b3a33", .8, .5), "lightbox":plain("#f1f2ee", "#7ab648", .86, .56, ' font-weight="normal"'), "hair":plain("#23262a", "#e9e9e6", .86, .6), "broker":plain("#c9ced2", "#2c5560", .84, .5, SERIF), "entry":lines("#dfe3e4", "#33424a", .7),
          "wyrwich":wyrwich, "pair":pair, "merkur":halves("#1d4f8f", (YELLOW, "#5a1d1d"), "MEHR ZEITUNG"), "papers":halves("#0f7a6b", ("#c4212b", WHITE), "Abendzeitung"), "lotto":lotto, "hours":lines("#3a271c", "#f2ead0", .7), "pylon":pylon, "parking":parking, "stop":stop, "timetable":timetable, "charging":charging}
