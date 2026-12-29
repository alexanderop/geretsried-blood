"""How the walls of single houses look: seen in Street View (September 2023) and satellite images. Numbers are those of the survey."""
from pathlib import Path
import json
from names import names

source = Path(__file__).parent.parent/"src/data/towns"

# Plaster tones: 0 white, 1 cream, 2 ochre, 3 pale green, 4 orange-yellow, 5 yellow, 6 beige panels.
TONES = {5400:4, 5401:4, 5402:4, 7971:4, 7966:5, 5396:0, 5407:1, 5742:0, 5743:0, 5744:0, 5388:0, 5389:0, 6182:0, 5398:0, 5397:0,
         5735:6, 5736:6, 5738:6, 5740:6, 5737:1, 5739:1, 5741:1, 5641:2, 5483:0, 5505:1, 5486:1, 4678:0, 5672:0, 5673:0}
# The house behind Penny. Those around the car park have coats, see geretsried-sudetenstrasse.json.
TONES[11079] = 0
TONES |= dict.fromkeys((5448,5449,5451,5453,5454,5455,5456,5457,5482), 6)
# The gabled row on Egerlandstraße. centre.py gives it balconies.
GABLED = 5461, 5655, 5656
TONES |= dict.fromkeys(GABLED, 0)
# Own patterns in city.frag: 0 PulsG, 1 C&A block, 2 Aldi block, 3 Sparkasse, 4 its side wing,
# 5 red panels, 6 coloured strips, 7 corrugated metal, 8 the new block at Karl-Lederer-Platz 7,
# 10 Edeka on Breslauer Weg, 11 the hall beside the Isarau-Stadion. 9 is the Alm, see alm.py.
STYLES = {8148:0, 8149:0, 5439:1, 8152:2, 8150:3, 8178:4, 7582:5, 5753:6, 6204:7, 9001:8, 9002:8, 10301:10, 5349:11}
CORRUGATED = 6204
# Kinds of balcony railings, see balcony() in engine/details.blood.
RAILS = {5400:0, 5401:0, 5402:0, 7971:0, 5735:0, 5736:0, 5738:0, 5740:0, 5737:0, 5739:0, 5741:0, 5505:1, 5486:1, 5672:0, 5673:0, 5398:2, 5397:2, 5641:2, 5645:2}

# Seeds pick the look of a wall in city.frag. Houses use up to .95, garages, sheds and ramp walls stay plain.
CLOCK_TOWER, PLAIN, JOINT = .99999, .965, .973
# The ice rink with its metal roof, and its wing with the changing rooms.
ICE_RINK = {8162:.94, 8160:.955}
# The campus on Adalbert-Stifter-Straße: 0 the Schulzentrum, 1 its sports halls, 2 the Mittelschule with its hall, 3 pool, car park,
# heating plant, canteen and class rooms in containers. school() in city.frag knows which wall is which by where it stands.
SCHOOLS = {**dict.fromkeys((4904,8141,8142,8144,7884,5179,5180,7889,5176,8085), 2), **dict.fromkeys((4910,7576,4911,4909,4908,4906,4907,7904,7906,4905), 0),
           **dict.fromkeys((5181,8177,8204), 1), **dict.fromkeys((8121,8145,8097,4913,7756,5183), 3)}
# Schools with a function of their own in city.frag: 5 the two Karl-Lederer schools, 6 the Isardammschule, 7 the Franz-Marc-Schule and, in the
# north, the Waldorfschule. 4 would be PLAIN.
SCHOOLS |= dict.fromkeys((3786,4085,4263,4407,3787,3788,3789,4087,4481,4533,4550), 5) | dict.fromkeys((8757,8758,9028,9725,9729,9670,9857), 6) | dict.fromkeys((2691,2884,4372,9022), 7)
# Upright brown boards below red tiles, without windows: the hut of the tennis courts in Gelting, and the hall of the sports centre in
# Stein, whose foot is white, and the hall on Robert-Schumann-Weg.
TIMBER = {1512:.9766, 10643:.9785, 4482:.9785}
# Plain white walls below a grey roof: the house of the tennis club, see veranda() in engine/sports.blood.
CLUB = {8365:.970}
# Roofs without a survey: brown sheets and red tiles.
BROWN_ROOF, RED_ROOF = .985, .5
# Landmarks and churches. survey/landmarks.py puts windows, doors and clocks on them, so the walls themselves only have a coat. The nine coats of
# city.frag (coated) take the numbers that schools and halls leave free, white is the plaster of garages.
SITES = {name: site for file in ("landmarks", "sudetenstrasse") for name, site in json.loads((source/f"geretsried-{file}.json").read_text())["sites"].items()}
LANDMARKS = {number: coat for site in SITES.values() for number, coat in site.get("coats", [])}
COATS = {"white":PLAIN} | {name: (number+.5)/1024 for name, number in zip(names["coats"], (1004, 1005, 1006, 1007, 1010, 1011, 1012, 1013, 1009))}
# No church has the windows of a house, whether somebody has looked at it or not.
CHURCHES = {place["building"] for place in json.loads((source/"geretsried.json").read_text())["places"] if place["kind"] == "Church"}
# Walls without the usual windows, doors and balconies. engine/koenigsberger.blood and rows.blood put the real ones there.
# survey/rows.py adds its houses. 1615 is the low stand beside the shooting range on Geltinger Straße, which has no garage.
BLANK = {10875, 10876, 10878, *ICE_RINK, *SCHOOLS, *TIMBER, *CLUB, *LANDMARKS, *CHURCHES, 8095, 1615}
def house_seed(number):
    if number in ICE_RINK: return ICE_RINK[number]
    if number in TIMBER: return TIMBER[number]
    if number in CLUB: return CLUB[number]
    if number in LANDMARKS: return COATS[LANDMARKS[number]]
    if number in SCHOOLS: return (984.5+SCHOOLS[number])/1024
    if number in BLANK: return PLAIN
    if number in STYLES: return .705+.02*STYLES[number]
    pick = (number*0.618034) % 1
    tone = TONES.get(number, 0 if pick < .42 else 1 if pick < .78 else 2 if pick < .90 else 3)
    return .07*(tone+.05+.9*((number*0.7548777) % 1))
