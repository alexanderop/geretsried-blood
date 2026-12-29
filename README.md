# Geretsried Blood

[Explore Geretsried in 3D](https://alexanderop.github.io/geretsried-blood/)

Open **Geretsried.html** in a WebGL 2 browser. It contains the release Wasm, shaders,
district data and browser host. It works offline. For local development run `pnpm dev` and open
[the source version](http://127.0.0.1:14583/).

The town centre is shown as a table-top model, in the spirit of large model railway
exhibitions. Scroll, pinch or use +/- to zoom towards the pointer, from the whole model
down to a single person. Drag or use W A S D to move. Drag with the right button, with
Shift, or use the arrow keys to turn and tilt. Double-click to fly closer. On a touch
screen, pinch to zoom, twist to turn and slide two fingers to tilt. The buttons fly to
the Rathaus, the market and the B11 junction. **Sights** opens a list with pictures of the best known
buildings (see [Sights](#sights)). The magnifying glass finds districts, streets and places (see [Search](#search)). The tag button shows and hides the [names](#names-on-the-model). The half-moon button runs a day and
night cycle of 26 seconds per lighting. Pause freezes traffic, people and the weather. Reduced
motion starts paused and replaces flights and fades with cuts.

## Street life

Jump to a [wedding photo](Geretsried.html#life=wedding), a [street musician](Geretsried.html#life=music),
a [reader](Geretsried.html#life=reader), a [dog chasing a pigeon](Geretsried.html#life=dog),
the [bakery](Geretsried.html#life=bakery), [cyclists at Aldi](Geretsried.html#life=cycling),
a [missed shuttle](Geretsried.html#life=shuttle), a [family walk](Geretsried.html#life=family)
or the [café](Geretsried.html#life=cafe). The shops at [Am Stern](#am-stern) are on the full map only. The same fragments work on the development server.
Each link sets the camera, daylight and simulation time. Press Play if paused.

The ten-minute traffic loop doubles as a miniature day. During the first five minutes
in Day mode, look for a bakery queue, a delivery and children with school bags.
The Gymnasium courtyard is on the extended map. In the second half a family takes
a stroller across the square, a neighbour joins the reader and the café fills up.
Dusk keeps the diners and walking companions. Night thins the market crowd.

All scenes are fictional simulations. The locations use the local place index
(`places.centre.json` and `places.json`) and the [square references](#references-for-the-square).
The shop entrances, props and timings are artistic approximations. The shuttle is
one vehicle on the existing B11 timetable dressed for the scene. It passes the
stop without boarding passengers.

`engine/life.blood` computes routines from the clock and tile coordinates.
`engine/props.blood` builds the objects. The last field of each instance is the
negative form number for a prop or three times the action number plus the body index
for a person. The poses in `names.json` follow the walk and pedal frames in
`people.bin`. The rig in `tools/people.py` positions hands for each activity and
`figure.vert` blends the poses. `life.test.mjs` samples the centre every quarter
second to check clearances against the survey, other people and passing traffic.

## Königsdorfer Alm

On the full map, search for [Königsdorfer Alm](https://alexanderop.github.io/geretsried-blood/#place=koenigsdorfer-alm)
or type `Biergarten`. The clearing lies south of Stein on tile 3,8. The entrance
is on the west (left with north up). Follow the gravel path through the fence
to the lodge door or between the cabins to the terrace. Zoom in on the
benches to see guests pick up bread and lift their mugs. These are simulated
summer scenes. Guests stay through dusk and leave at night. The offline file
covers the Rathaus district only.

The [municipal listing](https://www.gemeinde-koenigsdorf.de/a-koenigsdorfer-alm)
identifies the site. The town survey omits the cabins. Their roof outlines,
orientation, the edge of the woods and the seating area are estimates from
[the DOP20 aerial](#photo-materials). The [Alm’s own photographs](https://koenigsdorfer-alm.de/die-alm/)
informed the timber walls, serving hatch, flower boxes, wooden tables, white
parasols, fence, roofed sign, striped pole and red slide. Heights, tree positions, lettering,
colours, furniture layout, food and guests are illustrative. No venue photos are bundled.

`survey/alm.py` adds the two gables, trees, sign and search view separately from
the imported survey. `engine/alm.blood` builds the terrace and times each guest’s
movements. The arm and the food or drink follow the same phase.

## Am Stern

On the full map, search for [Einkaufszentrum Am Stern](https://alexanderop.github.io/geretsried-blood/#place=einkaufszentrum-am-stern),
[Penny](https://alexanderop.github.io/geretsried-blood/#place=penny), Rossmann, Takko, denns, Orterer or
[Edeka](https://alexanderop.github.io/geretsried-blood/#place=edeka-heininger). [This link](https://alexanderop.github.io/geretsried-blood/#life=shopping)
shows a customer at Penny. The two car parks lie on tile 4,4.

Every ten minutes 49 cars come from the street, drive along the aisles and turn into a free bay. The driver fetches a trolley from the
shelter, takes it through the door, comes back with the shopping, loads the car, returns the trolley and gets in. The car
backs out and leaves by one of the drives. Small shops are visited without a trolley. Where nobody finds a gap to cross, the driver
stays in the car (1 of 49). These visits are simulated: how many come, where they park and what they buy is invented.

- Traced on DOP20: the rows, the aisles, hedges, trees, trolley shelters and lamps, in metres along each car park, in
  `src/data/towns/geretsried-stern.json`. Drives and gates agree with OpenStreetMap (read on 27 December 2026).
- Seen in Street View in August 2022, from Sudetenstraße ([towards Penny](https://www.google.com/maps/@?api=1&map_action=pano&pano=sBIlNvzPmHAQ17-fxtLZBw&heading=61&pitch=3),
  [towards Rossmann](https://www.google.com/maps/@?api=1&map_action=pano&pano=rAmtLSwSEgZ3Oq8VUwLA1w&heading=30&pitch=5)): the fronts of the three buildings, all signs, barriers, the bus stops, the boards at the drives and the
  houses opposite. The pictures were laid flat onto the surveyed walls and measured there, so that posts, storeys, windows and doors stand within about a metre of where they really are.
  [Edeka](https://www.google.com/maps/@?api=1&map_action=pano&pano=xJQaRLBCFDCPf9JRpry3zQ&heading=108&pitch=4) is from September 2023, when its sign read Heininger & Dietz.
- Seen in Apple Look Around, from four places, undated: the same fronts from other angles, above all the end of Penny with its flue pipes and the shops of number 34 and 36.
- Penny's [own page](https://www.penny.de/markt/geretsried/830815/penny-am-stern-sudetenstrasse-29-43) shows its entrance,
  [GoingElectric](https://www.goingelectric.de/stromtankstellen/Deutschland/Geretsried/Einkaufszentrum-Sudetenstrasse-Sudetenstrasse-29-43/26144/) the arcade with the charging point. No photos are bundled.

**The flats** above the shops are open galleries two metres deep below a roof that juts out: with steel panels and concrete posts on the buildings of Rossmann and Orterer, with upright rods and white posts above Penny.

**The houses opposite**, Sudetenstraße 28 to 38, are flat fronts without balconies: yellow, pale grey, peach with a blue door, and white with grey frames above a glass canopy. The gateway of number 34 is open to the yard.
Their windows, shops and signs are data in `geretsried-sudetenstrasse.json`, which `survey/landmarks.py` puts on the walls.

**The street** has bays between cobbled beds, each with a tree, and lamps that lean over it. The trees are those of OpenStreetMap. `engine/sudetenstrasse.blood` builds it from Mozartweg to Breslauer Weg.

Where the two sources differ, Street View is taken as the newer one. The board at the west drive is dark and reads "denn's Biomarkt" in Look Around, green and "denns BioMarkt" in Street View.
Older articles about the chain write its name with the apostrophe, newer ones [without](https://www.lebensmittelzeitung.net/handel/charts/storetracker-aktuelle-neueroeffnungen-und-schliessungen-bei-denns-biomarkt-188533).
That is a guess from the spelling, no source gives the date of either board.

Estimated:

- What no picture shows: the backs of the houses opposite, which are plain, the west ends of the building of Orterer, the north end and the yard behind Penny, and the inner side of the lower building behind Takko.
- Heights of canopies and signs, the order of doors and windows behind the railings, which blinds are down, which bays are taken and what lies behind the shop windows.
- The balconies of number 38 towards Breslauer Weg were only seen at an angle.

The signs are own drawings in the colours of the shops. The rider of Rossmann is only a letter. Shops change: this is how the place looked on those dates.

`survey/stern.py` clears what the general rules put there, opens the walls behind the fronts and emits bays, plants and signs. `engine/stern.blood` builds the ground floors and everything on the car parks,
`engine/loggias.blood` the galleries, their roofs and the end walls. `traffic/shops.mjs` finds the way into each bay and the walks to the shops.

### Sudetenstraße towards Richard-Wagner-Straße

On the full map, search for [Bistro Malor](https://alexanderop.github.io/geretsried-blood/#place=bistro-malor), [Mühlenbäck](https://alexanderop.github.io/geretsried-blood/#place=muehlenbaeck),
[Spielwaren Krömer](https://alexanderop.github.io/geretsried-blood/#place=spielwaren-kroemer), TEDi, Woolworth or Autohaus Billion. The street goes on to the west with shops on both sides, on the tiles 3,4 and 4,4.

- Seen in Street View in July and August 2022 and in September 2023, from about twenty places on the street (for example [the bistro and KIND](https://www.google.com/maps/@?api=1&map_action=pano&pano=1hTp3a7jgscx9mSDKbPyNw&heading=213&pitch=8), [Dolce Gelato](https://www.google.com/maps/@?api=1&map_action=pano&pano=Du2WEAR71isJyMzJsBuY1g&heading=33&pitch=8), [Spielwaren Krömer](https://www.google.com/maps/@?api=1&map_action=pano&pano=UHE7IKmyT2JDFgNoDxt5Rg&heading=213&pitch=9)), and undated in
  Apple Look Around from three. As at Am Stern the pictures were laid flat onto the
  surveyed walls, so most storeys, windows, doors and signs stand within about a metre of where they are.
- Traced on DOP20 (19 August 2025): bays, beds, islands, trees and the car parks. The street bends a little, so what lies along it is measured from its middle line.
- **South-west side:** a canteen below a dark canopy, two low houses behind parking spaces, the white block with curved balconies, KIND and the bistro with its red parasols, Autohof Jorde with its glass hall
  and workshop, the grey houses on arches with the pharmacy, the orange house with blue balconies and glass stairs, the long white house with yellow boxes above its windows and a glass canopy, the gateway to
  the yard, the house with two brown oriels, and TEDi.
- **North-east side:** trees and Café Waldmann, the care home St. Ursula in cream and ochre, VR Bank, Body Street, the flower shop and the ice cream parlour below red awnings, the tall white house with glass balconies,
  Mühlenbäck, Autohaus Billion with flags and cars in front, and the car park of Woolworth below its flats.
- **Street:** bays along the kerb on the north, at an angle on the south, with trees in cobbles or in pavers with grass between them, gutters of setts, lamps that lean over the street, the zebra crossing at Berliner Weg, and flower beds in the middle of the crossing.

Shops change. In July 2022 and in Look Around the shop in the building of Woolworth is called Picks Raus, in September 2023 it is Woolworth. The newest name counts here. How the street looks today was not checked.

Estimated:

- All sides that no picture shows: the backs, most side walls and the yards. They have plain windows by rule, drawn by `street_wall()` in `city.frag`.
- What stands behind trees, above all the ground floor of Café Waldmann and parts of the care home. Which shutters are down, which cars stand where, and what lies in the racks in front of the shops.
- Size and place of the two small islands on Adalbert-Stifter-Straße and Richard-Wagner-Straße. The large one is narrower than in reality, because the drawn lanes leave less room, and the signals keep the posts that the rule gives them.
- The front of the car dealer in Kirchweg ends early, because the bus of line 310 needs the room there.

`survey/landmarks.py` puts the parts on the walls and along the street, from the site `shoppingstreet` in `geretsried-sudetenstrasse.json`. `engine/shopstreet.blood` builds arches, curved balconies, dormers, awnings and what stands
in front of the shops, `street_part()` in `engine/sudetenstrasse.blood` the ground. The colour of a wall comes from its place along the street (`shell_of()` in `city.frag`). Signs are own drawings: the carmaker is a ring with two letters.

### Sudetenstraße from Breslauer Weg to Jeschkenstraße

On the full map, search for [ClubVital](https://alexanderop.github.io/geretsried-blood/#place=clubvital), [Imperial Ballsaal](https://alexanderop.github.io/geretsried-blood/#place=imperial-ballsaal),
Aldi Süd, Autotechnik Dudek or Carglass. The last 1.1 km of the street, on the tiles 4,4 to 6,6, are works, workshops, car yards and woods.

- Seen in Street View in September 2023 (the corner of Breslauer Weg also in August 2022, Gustav-Adolf-Straße in July 2022), every 45 metres and to both sides (for example [number 53](https://www.google.com/maps/@?api=1&map_action=pano&pano=6LGJ8A_z_HNUNy7if_UpPg&heading=32&pitch=6),
  [the petrol station](https://www.google.com/maps/@?api=1&map_action=pano&pano=IyV6v-H6m7bViotWGRWv7g&heading=32&pitch=6), [ClubVital](https://www.google.com/maps/@?api=1&map_action=pano&pano=OS0RQJ_SGZKHpNSqQgE9vw&heading=31&pitch=6) and [Teppich-Welt](https://www.google.com/maps/@?api=1&map_action=pano&pano=OS0RQJ_SGZKHpNSqQgE9vw&heading=211&pitch=6)), and undated in Apple Look Around from five places.
  The fronts towards the street were measured on these pictures as in the parts before.
- Traced on DOP20 (19 August 2025): yards, piles, cars, tents, beds, trees and roofs. Names and numbers also come from OpenStreetMap.
- **Corner of Breslauer Weg:** striped paving, the bronze figure on the lawn, the clock, the Bildungszentrum with its glazed bridge, and the stepped flats at Altvaterstraße.
- **North-east side:** the white house with the amusement arcade, number 49 with timber below its eaves and a tiled canopy, the doctors' house, number 53 with its green glass, a car yard, a white house with pools to look at,
  the yard with loaders, the board of Premio, the dance school with its round balconies, the petrol station, tents over used cars, Autotechnik Dudek, ClubVital with the red band and red windows, the wood, and the fences of the fire service school.
- **South-west side:** old trees behind hedges, stacks of timber, the red hut of Carglass, used cars, the concrete halls of oku behind their high hedge, a wood, the car park and gable of Aldi, Betonwerk Kühne with silos and rings of concrete,
  Club 57, Teppich-Welt with its balloons and round windows, the ballroom, the long white house in Keplerweg, Shapeg, a yard with pallets and the brown brick house at the end.
- **Street:** one lane each way with a broken line, narrow pavements of patched asphalt, kerbs of granite that become setts at every drive, lamps that lean over, hedges and mesh fences right behind the pavement.

Street View and DOP20 put the carriageway up to four metres beside the line of both maps. `carriageway` in `geretsried-sudetenstrasse.json` holds its measured middle line. `survey/streets.py` draws the street there, and
`tools/roads.py` moves the points of OpenStreetMap onto it, so that cars and buses drive on the drawn lanes.

Where the sources differ, the newest one counts:

- Where Street View shows a car dealer between number 42 and Carglass, DOP20 shows a timber yard, which is built here.
- The petrol station was OMV in September 2023. OpenStreetMap calls it Esso now, and so does the search. No picture of it as Esso was looked at, so it still has the older colours. The prices on its board are not real ones.
- The missing letters of "Teppich-Reste" were missing in September 2023.

Estimated:

- All backs and most sides, which have plain windows by rule or none (`yard_of()` in `city.frag`), and everything behind the first row of buildings.
- Heights of yards full of things, how many cars, boards and concrete rings lie where, and what the loaders and the lorry look like in detail.
- What trees hide: the ground floor of number 51, the lower half of Shapeg and the walls of the fire service school. The woods are filled by a rule between the trees that were seen.
- Number 53 has a storey above its terrace that the survey lacks. Its depth is a guess.
- The two islands in Jeschkenstraße and the signs at that junction are left out.

`survey/landmarks.py` puts the parts there from the site `outerstreet`, `engine/outerstreet.blood` builds what only this part of the street has.

## Königsberger Weg 4

[Königsberger Weg 4](https://alexanderop.github.io/geretsried-blood/#place=koenigsberger-weg-4) is one of the six doors, 4 to 14, of the block
with the long balconies north of the street, on tile 4,4. At its door [someone takes out the rubbish](https://alexanderop.github.io/geretsried-blood/#life=flats)
every 75 seconds. Others sit or stand on their balconies, and children use the [playground](https://alexanderop.github.io/geretsried-blood/#life=playground) in the yard behind. All of them are simulated and stand for nobody who lives there.

- Traced on DOP20: the hedge and its gaps, trees, paths, the bin house and the bays across the street, in `src/data/towns/geretsried-koenigsberger.json`.
- Seen in Street View (September 2023), [from the street](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.857322,11.487758&heading=5&pitch=8)
  and [from the north-west](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.857586,11.487198&heading=60&pitch=8): the balconies
  with the colours of their cloth, sliding shutters, the blank gable with three small windows, perforated sheets, the no-stopping sign.
  Street View labels some pictures of the row opposite with this number. The house was found through its address.
- Checked against [Apple Look Around](https://maps.apple.com/look-around?coordinate=47.857590,11.487240): the colours of the cloth on both blocks. The yard cannot be seen from any street.
- Estimated: the side with the doors, which can only be seen at an angle: how the doors and windows are spread. The house numbers and their order come from the labels of Google Maps.
  Also the inside of the bin house, and the colours of the few balconies that trees hide. The block of number 2 is built from the same parts.

- The playground is known from someone who lives nearby. It is not in OpenStreetMap and no street leads past it. DOP20 shows, partly in the shade, a beam
  4.6 m long, a bright chute, a log on worn grass and two small things on the lawn. They stand where they were traced. That they are swings,
  a slide, a spring rider and a boulder, and their heights and colours, is a reading of these shapes.

`survey/stern.py` clears and plants the place, `engine/koenigsberger.blood` builds it.

### The houses around it

Seen in [Apple Look Around](https://maps.apple.com/look-around?coordinate=47.857590,11.487240) and Street View, in December 2026. No pictures are bundled.

| House | What was seen |
|---|---|
| Königsberger Weg 13 to 17, the row north-west of it, 1 to 5, 7 and 9 | White, with boards beside the windows in ochre, green, yellow and blue |
| Marienburgweg 5, 7, 9 and 11 | Salmon with blue bands, blue, cream with terracotta stairs, light green |
| Königsberger Weg 11 | Nine storeys, taupe below, cream and white above, white stairs, wooden door |
| Königsberger Weg 16 | A parking deck: concrete, channel glass, open towards the ramp |
| Garages, sheds and trunks on concrete feet along the street | Yellow plaster, sheet metal, timber |

The walls and the place of most stairs are surveyed. Estimated: the order of the windows, which boards are painted, and all sides that face away from the street.
There the balconies of Marienburgweg 5 and 7 serve as a pattern for the other rows. The colours of Marienburgweg 13 to 19 were seen from afar only.
Behind Penny, at the turning circle, DOP20 shows an oval of sand with a timber frame in it. The climbing tower, slide, posts and benches there are a guess.

`survey/rows.py` lists the houses with their colours, `engine/rows.blood` builds windows, doors, balconies and garages from it. To add a house of this
kind, give it a line in `ROWS`.

## Sports grounds

[Isarau-Stadion](https://alexanderop.github.io/geretsried-blood/#place=isarau-stadion) on tile 2,1 and the
[Heinz-Schneider-Eisstadion](https://alexanderop.github.io/geretsried-blood/#place=heinz-schneider-eisstadion) on the border of 2,1 and 3,1 were built by hand.
The [courts](#courts) for tennis, basketball and handball were traced one by one. All other pitches and tracks follow a rule.

### Isarau-Stadion

- Traced on DOP20: pitch, track, the two half circles with run-ups, landing mats, rings and sand, the discus cage, both parts of the stand roof, terraces, dugouts, spare goals, the hut beside
  the start and the fence, in metres along the pitch in `src/data/towns/geretsried-isarau.json`. The [town](https://www.geretsried.de/isaraustadion) gives six lanes, 400 m and a field of 70 by 100 m; the photo
  shows eight lanes on the home straight and lines of 68 by 100 m.
- Seen in the [Stadtblatt of September 2025](https://www.geretsried.de/user_uploads/de/rathaus/veroeffentlichungen/stadtblatt-geretsriederleben/Final-35-Stadtblatt-September-2025.pdf), page 13, while the stand was
  being renovated: leaning dark steel posts, timber rafters, new concrete steps, the fence of upright sheets. Seen in the undated photo of the town: terraces, fence and floodlights. It still shows blue half circles, DOP20 red ones.
  The boarded hall beside it was seen in Street View (September 2023) and Apple Look Around.
- Estimated: all heights, the benches, the back wall of the stand, the number of floodlights and where the two behind the stand stand, what the scoreboard looks like and where it is (a photo of the athletes shows only a
  blue board with "Heim" and "Gast"), and everything below the stand. A long jump that OpenStreetMap has there lies in the shade of the photo and is left out.
- Simulated by day and at dusk: six runners who go round five or six times in ten minutes, a coach and four who stretch. The floodlights are on every night.

### Heinz-Schneider-Eisstadion

- Surveyed: the arched roof, 50 by 78 m, the terrace and the wing with the changing rooms. Since 2020 the hall is closed on all sides, so nothing is built inside.
- Seen in photographs of the [town](https://www.geretsried.de/de/bauen-verkehr-umwelt/hochbau/eisstadion) (2020 and 2021), its [engineers](https://duschl.de/planung/sportanlagen/heinz-schneider-eisstadion-geretsried/)
  and [architects](https://kiessler.info/) (published 2021): metal roof, white plaster, grey plinth and wing, two strips of sheet metal in the gable, downpipes, doors, lamps, three flights of steps of which the first has a
  blue roof, the flight at the corner, the timber hut and rails. The elevations there show the ten bays.
- Traced on DOP20: the flights, the islands and lamps of the forecourt, the hatches in the roof.
- Estimated: which bay has a gate, the north side and the far gable. The terrace is 2.4 m above the floor as surveyed, but the forecourt lies a metre lower there, so that the steps are higher than in the photographs.
  They show no permanent sign with the name, so there is none. The car park is still the one of the general rule.

### Courts

`src/data/towns/geretsried-courts.json` holds them as data: `sites` in metres along each place (origin and angle in `names.json`), `known` for what the aerial photo shows on a ground of the map, `seen` for another outline.
A site has areas, `marks` (the lines of a sport with their colour, place and direction), fences, kits, banners, forest and parts of houses. Positions were read from DOP20 of 19 August 2025, heights from the length of shadows (±15 %).

- [Tennisclub Geretsried](https://alexanderop.github.io/geretsried-blood/#place=tennisclub-geretsried): ten clay courts in three blocks, the paths between them, benches, parasols, nets between courts and gates from DOP20. Fence with green screens, rails with
  braces and the club house from pictures and a video of the [club](https://tc-geretsried.de/verein/anlage/) (2019 and June 2026, webcam 29 December 2026). The words on the screens are invented, the real ones name sponsors.
  Estimated: the sides and the back of the house, what stands behind its windows, how many caravans there are, the position of single trees, that the two masts are lit at night.
- [Court of the Karl-Lederer school](https://alexanderop.github.io/geretsried-blood/#place=sportplatz-karl-lederer-hauptschule), new in summer 2025: four sets of lines, run-ups, long jump, goals and fence from DOP20, post, arm and mesh from the photo of the town in the
  [Stadtblatt of September 2025](https://www.geretsried.de/user_uploads/de/rathaus/veroeffentlichungen/stadtblatt-geretsriederleben/Final-35-Stadtblatt-September-2025.pdf), page 11.
  Estimated: the lines below the trees, which mirror the others, the gate and the volleyball net.
- [Jahnstraße](https://alexanderop.github.io/geretsried-blood/#place=sports-ground-jahnstrasse) beside the stadium: the pale red court with worn lines and two baskets at the halfway line, the small green court with boards and the beach court from DOP20, the green net and the
  yellow posts from Street View (September 2023). Estimated: the lines are too faint to measure and follow the usual sizes.
- [Leitenstraße 6 in Gelting](https://alexanderop.github.io/geretsried-blood/#place=tennis-court-leitenstrasse): three courts side by side from DOP20, the timber hut with its sign and the gate from Street View (September 2023). The club's own logo is left out.
  Estimated: the back of the hut. The bank it stands on is only as high as in the survey.
- [Sportcenter Hahn](https://alexanderop.github.io/geretsried-blood/#place=sport-center-hahn): blue ground and white awning between the padel courts, goals in the sand, parasols and pads from DOP20, timber walls above a white foot from a photo of the centre. Windows and doors of the hall are not known and left out.
- The court of the fire service school has two goals and paler lines, the red one near the Förderschule its real outline with a bay. DOP20 shows no lines, goals, baskets or fences on the gravel near Jeschkenstraße, the yard on Isardamm, the red ground of
  the Isardammschule, the grey one in Stein and the meadow of the campus, so they have none.

### The rule for all others

`tools/sports.py` downloads the outlines from OpenStreetMap (read on 28 December 2026) into `src/data/towns/geretsried-sports.json`, with the sport, the surface and floodlights where someone has mapped them. Where the
surface is missing the colour in DOP20 decides: red, green, pale or grey. `survey/sports.py` turns each outline into a surface, lines and equipment:

| Sport | What it gets |
|---|---|
| Football | Lines of full size from 75 m, smaller ones below, goals to match. A small meadow only has goals |
| Tennis | As many courts as fit, with nets and a fence of 3 m, but not on asphalt |
| Basketball, padel, beach volleyball | Lines, baskets or net |
| Grounds without a sport, with several, or on asphalt | Only the surface |
| Running tracks, Bavarian curling | Lanes of 1.22 m and 3.6 m |
| Riding | Sand and rails |

A ground that somebody has looked at says under `known` what it `has`: `lines`, `goals`, `baskets`, `net` or `fence`, and nothing else is added. On the others lines follow the rules of the sport, not the ones painted there. Fences and the place of the floodlights are by rule as well: floodlights stand where OpenStreetMap says `lit=yes`. A court that a surveyed building has taken the place of
is left out. Karting, the dirt park, archery, shooting and the traffic training ground keep the ground of the photo. DOP20 is newer than the map at the Karl-Lederer school and at the tennis hall in Stein: those outlines are traced, under
`seen` in `geretsried-isarau.json`.

`engine/sports.blood` builds the parts. After a change of the outlines run `python3 crop.py` and `tools/ground.py` for the tile, so that no grass grows through a court.

## School campus

The schools on Adalbert-Stifter-Straße, on tiles 1,1, 2,1, 1,2 and 2,2: the
[Schulzentrum](https://alexanderop.github.io/geretsried-blood/#place=schulzentrum-geretsried) with Gymnasium and Realschule, its
[two](https://alexanderop.github.io/geretsried-blood/#place=neue-sporthalle-schulzentrum) [sports halls](https://alexanderop.github.io/geretsried-blood/#place=turnhalle-gymnasium), the
[Mittelschule](https://alexanderop.github.io/geretsried-blood/#place=mittelschule-geretsried) with its hall and the
[Hallenbad](https://alexanderop.github.io/geretsried-blood/#place=interkommunales-hallenbad-geretsried). The canteen, the class rooms in containers, the heating plant and the car park between them belong to it.

All walls, roofs and heights are surveyed. `SCHOOLS` in `survey/facades.py` names the buildings, and `school()` in `city.frag` draws each wall by where it stands, so it is
the same from afar. `src/data/towns/geretsried-schulen.json` holds what was traced on DOP20 (flown on 19 August 2025), in metres along and across the wings: yards, canopies, roofs that reach
beyond the walls, stairs, bicycles, table tennis, fences and signs. `survey/schools.py` places them and `engine/schools.blood` builds them. Another school gets an entry under `sites`, its origin and
angle in `names.json`, and can use `ribbon`, `court`, `curtain` and `glaze` in `city.frag` with the parts `arcade`, `recess`, `visor`, `stair`, `racks`, `walk` and `seats`.

What was seen, and when. No photo is part of the model:

| Source | Date | Shows |
|---|---|---|
| [Gymnasium](https://gymger.de/schulgeschichteschulhaus/) | published 2019, before the new hall | All roofs and the forest side from the air, the painted boards, a model of the building phases |
| [Merkur](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/50-jahre-schulzentrum-geretsried-grosse-feier-zum-jubilaeum-91687725.html) | July 2022 | The whole campus from the air, from the street |
| [Gelbes Blatt](https://www.dasgelbeblatt.de/lokales/bad-toelz-wolfratshausen/schulzentrum-geretsried-soll-millionen-euro-saniert-werden-lerninseln-verbilligen-projekt-sogar-6509358.html), Merkur | 2016 to 2022 | The court: glass behind concrete posts, red slabs with paintings, grey gables, the deck of boards |
| [D2KP](https://www.d2kp.de/projekte/gymnasium-geretsried-klassenerweiterung/) | undated | The dark north front of the class room wing |
| [Realschule](https://rsger.de/) | uploaded December 2024 | The renovated front: grey slabs, ribbons of windows with orange, yellow and red posts |
| [Town, schools](https://www.geretsried.de/hochbauschulen) | about 2018 to 2023 | Renovated inner courts, the yard and the low wing of the Mittelschule, the plan of its extension |
| [Town, pool](https://www.geretsried.de/de/bauen-verkehr-umwelt/hochbau/hallenbad) | September 2021, May and June 2022 | Entrance, steps, slabs with thin orange, dark and white lines, slate upper part, car park with its stairs, steel cylinders |
| Street View | September 2023 | Canteen, white gable and shed of the Schulzentrum, bus stop with its long roof and the clock, hall of the Mittelschule, heating plant, containers, pool and car park from the street |

- The Schulzentrum has been renovated since 2017. According to the [district](https://www.lra-toelz.de/site-wurzel/de/zentrale-infos/pressestelle/presseinformation-2026/presseinformation-120-2026-landkreisschulen-in-den-sommerferien-handwerker-schwingen-das-zepter/)
  the buildings were to be finished in autumn 2026 and only the grounds were left. No picture of the finished state was found. The model therefore shows the long wings with their new grey fronts, the class rooms at the forest
  in white and the court as it was before the works. DOP20 still shows it as a building site, without the deck.
- The Mittelschule stands as it did before its extension. The [tender](https://ted.europa.eu/de/notice/-/detail/42154-2026) expects work on the new wing to begin on 31 August 2026 and to last until March 2028. No picture of it was found.
  DOP20 shows an open pit with a digger north of its hall a year earlier, which the model leaves out. The photographs, the aerial of 2022 and DOP20 agree on the old building.
- Estimated: the west front of the long wing and the order of the coloured posts, everything about the walls of the new sports hall but its size and roof, the far sides of the Mittelschule, the garden side of the pool, which windows have their
  blinds down, how many bicycles there are and where, and the lamps. The paintings in the court are free shapes, not those that hang there. The signs MITTELSCHULE and SCHULZENTRUM hang where an older photo has
  Hauptschule and Schulzentrum, GYMNASIUM and REALSCHULE above the doors are a guess.
- Left out: the underpass below the street, the ramps of the pool and the inside of all buildings.
- Simulated: the pupils with school bags in the court, as before. At night a few single class rooms are lit.

## The other schools

Four more schools, on tiles 3,4, 1,-2, 2,4 and 0,-3: the [Mittelschule](https://alexanderop.github.io/geretsried-blood/#place=karl-lederer-hauptschule-geretsried) and the
[Karl-Lederer-Grundschule](https://alexanderop.github.io/geretsried-blood/#place=karl-lederer-grundschule-geretsried) on Johann-Sebastian-Bach-Straße, the
[Isardammschule](https://alexanderop.github.io/geretsried-blood/#place=isardammschule), the [Franz-Marc-Schule](https://alexanderop.github.io/geretsried-blood/#place=franz-marc-schule) and the
[Waldorfschule](https://alexanderop.github.io/geretsried-blood/#place=freie-waldorfschule-isartal) on Malvenweg.

They work like the campus: an entry under `sites` in `geretsried-schulen.json`, origin and angle in `names.json`, a number in `SCHOOLS`. Each has a function of its own in `city.frag`
(`lederer`, `isardamm`, `marc`, `waldorf`), which only says where which windows are. `rooms` draws all rows of windows, `coat` plaster, `slabbed` slabs, `boards` boards and corrugated sheets. The seeds of a wall
leave room for three numbers, so the last two schools share one and are told apart by where they stand. `engine/porches.blood` builds the leaning glass porch, the gallery, the canteen and the blue porch
behind walls that `opened()` cuts away, glass canopies, roof lights, stones, climbing frames, benches and the old board fence.

What was seen, and when. No photo, logo or slogan is part of the model:

| Source | Date | Shows |
|---|---|---|
| DOP20 | 19 August 2025 | Yards, paths, roofs, canopies, sand pits, solar panels. Everything on the ground was traced on it |
| Merkur, [porch](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/am-standort-der-mittelschule-geretsried-plant-lernzentrum-fuer-alle-altersklassen-92159165.html) | published March 2023 | Mittelschule from the street: ochre, lilac white, windows in threes, the leaning glass with its brim |
| Merkur, [front](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/ungebetener-gast-in-karl-lederer-grundschule-polizei-ermittelt-92237735.html) and [yard](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/sportentwicklung-geretsried-bekommt-aufgabenzettel-91204426.html) | published April 2023 and December 2021 | Grundschule: white bands, yellow lines, red slab, glass, board, stones, stands. The yard with its red sports hall, climbing frames and low walls |
| [Town, news](https://www.geretsried.de/aktuelles) | August 2025 | Yellow wing, ochre link with three leaning windows and round hall of the Mittelschule |
| [Town, afternoon care](https://www.geretsried.de/mittagsbetreuung-karl-lederer-grundschule), [ALHO](https://www.alho.com/de/referenzen/aufstockung-der-karl-lederer-grundschule/) | April 2021, plan of the second storey, 13 August 2025 | The blue house on all sides and its new upper floor with gallery and blinds |
| [Grundschule](https://gs-karl-lederer.de/aktion-brotzeit/) | uploaded December 2020 | The canteen: glass below weathered boards, a deck |
| [Merkur](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/geretsried-lueftungsanlage-fuer-isardamm-grundschule-90999191.html), [town](https://www.geretsried.de/schulen-in-geretsried) | published September 2021, undated | Entrance of the Isardammschule: zinc edge, blue posts, yellow doors with round windows, glass front, small windows framed in blue and yellow |
| [Town, afternoon care](https://www.geretsried.de/Mittagsbetreuung%20Isardamm-Grundschule), [architects](https://brueckner-architekten.de/portfolio/migs) | June 2020, June 2022 | South wing with its white gable, stairs and slope of sheets, the timber house with red fields, benches |
| [Merkur](https://www.merkur.de/lokales/bad-toelz/schulen-sparen-massiv-an-energie-sanierungen-zahlen-sich-aus-93769090.html) and [Gelbes Blatt](https://www.dasgelbeblatt.de/lokales/bad-toelz-wolfratshausen/planung-just-in-time-geretsrieder-turnhallen-sanierung-steigt-in-bundesfoerderprogramm-ein-94154330.html), [school](https://www.franz-marc-schule.de/) | published 2019 to June 2025, February 2026 | Franz-Marc-Schule before, during and after its renovation: white slabs, dark windows, glass canopy, name in three colours, the old hall with its walk |
| [Merkur](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/waldorf-kita-waechst-und-bekommt-eigenes-gebaeude-90175146.html), [school](https://www.waldorfschule-isartal.de/schule/) | published January 2021, uploaded 2019 and 2020 | Waldorfschule: three storeys, ribbons of five windows, gables, roof light, entrance, board fence |
| Street View | July 2022, September 2023 on Isardamm | Red hall, canteen and stands of the Grundschule, the timber house and the gables on Isardamm, the corner of Blumenstraße |
| Apple Look Around | undated | Waldorfschule from Malvenweg, Franz-Marc-Schule through its gate before the north wing grew |

- Walls, roofs and heights are surveyed, with two exceptions that `RAISED` in `survey/buildings.py` lists: the blue house got its second storey in 2025 and the north wing of the Franz-Marc-Schule in 2021 or 2022, after the survey.
  How much was added is read from the plan of the town, and from the photo, where the wing is as high as the main house.
- The survey makes the Isardammschule about a quarter higher than its photographs suggest. Its storeys were stretched to fit the surveyed eaves, so there is more white above the upper windows than in reality.
- The glass porch of the Mittelschule and the walk in front of the hall of the Franz-Marc-Schule are upright boxes in the survey. They are left out and built by hand.
- The hall of the Franz-Marc-Schule is shown as in the photo of February 2026. The district planned to renovate it during 2026, no picture of that was found. The low building of grey containers in the photo published in June 2025 is gone in DOP20 and is left out. The long hall with red tiles beside the school stands where the map of 2010 had a court. Only a corner of it is
  visible in one photo, so all of its walls are an estimate.
- Estimated: the old sports hall of the Mittelschule, the sports hall below the green roof, the north side of the main house and the inner court of the Grundschule, the sports hall and the house behind it at the Isardammschule, the south and east sides of the
  Franz-Marc-Schule, the low hall behind the Waldorfschule, the kind of each climbing frame, tables, benches, lamps, how many bicycles there are, and which windows are lit at night.
- The signs FRANZ-MARC-SCHULE, FREIE WALDORFSCHULE ISARTAL and KARL-LEDERER-GRUNDSCHULE repeat the real words in plain letters. Emblems beside them are left out. The Isardammschule shows no name in any photo and has none here.

## Landmarks

The places people know the town by, listed in [issue #21](https://github.com/alexanderop/geretsried-blood/issues/21). Walls, roofs and heights are surveyed unless the table says otherwise. Windows, doors,
domes, graves, tracks and signs are parts that `survey/landmarks.py` puts on them, from `src/data/towns/geretsried-landmarks.json`. `engine/landmarks.blood` builds the parts.
Everything on the ground was traced on DOP20 (19 August 2025). No photo or logo is part of the model.

| Place | What was seen, and where |
|---|---|
| [Nikolauskapelle](https://alexanderop.github.io/geretsried-blood/#place=nikolauskapelle) | All sides, on Commons: [from the road](https://commons.wikimedia.org/wiki/File:Geretsried_St._Nikolaus_GO-1.jpg), [from the meadow](https://commons.wikimedia.org/wiki/File:Geretsried_St._Nikolaus_GO-2.jpg) (2012) |
| [St. Benedikt](https://alexanderop.github.io/geretsried-blood/#place=st-benedikt) | [Choir and tower](https://commons.wikimedia.org/wiki/File:St._Benedikt_(Gelting)_1.jpg), [west side](https://commons.wikimedia.org/wiki/File:St._Benedikt_(Gelting)_2.jpg) (2020) |
| [Old centre of Gelting](https://alexanderop.github.io/geretsried-blood/#place=dorfkern-gelting) with the [smithy](https://alexanderop.github.io/geretsried-blood/#place=alte-schmiede) | The [listed houses](https://commons.wikimedia.org/wiki/Category:Cultural_heritage_monuments_in_Geretsried) at Herrnhauser Straße 2, 4, 5 and 6, Buchberger Straße 1, Siedlungstraße 1 and Am Haken 12, smithy and maypole (2011 to 2024) |
| [Petruskirche](https://alexanderop.github.io/geretsried-blood/#place=petruskirche) | Roof, posts, tower and part of the glass in Street View (September 2023) |
| [Maria Hilf](https://alexanderop.github.io/geretsried-blood/#place=maria-hilf) | Tower with its clock, entrance, round and square windows in Street View (July 2022) |
| [Hl. Familie](https://alexanderop.github.io/geretsried-blood/#place=hl-familie) | [One front](https://commons.wikimedia.org/wiki/File:Geretsried-Gartenberg,_Heilige_Familie_(1).jpg) (June 2021) |
| [Versöhnungskirche](https://alexanderop.github.io/geretsried-blood/#place=versoehnungskirche) | Entrance, canopy and belfry in the [Sonntagsblatt](https://sonntagsblatt.de/artikel/evangelische-versoehnungskirche-geretsried-wird-verkauft) (October 2023), shingles in Street View |
| [Blauer Bunker](https://alexanderop.github.io/geretsried-blood/#place=blauer-bunker) | Beam, walls and the open middle in two [undated photographs](https://www.thirdreichruins.com/misc_sites7.htm), the view to the ice rink in the [town's brochure](https://www.geretsried.de/user_uploads/de/tourismus/weiterfuehrende-tipps/links/geretsried-entdecken.pdf), page 8 |
| [Museum](https://alexanderop.github.io/geretsried-blood/#place=museum-der-stadt-geretsried) | [Boards](https://commons.wikimedia.org/wiki/File:Museum_Geretsried_2.jpg) and [street side](https://commons.wikimedia.org/wiki/File:Museum_Geretsried_3.jpg) (March 2023), the red stele in the brochure |
| [Alf Lechner's house](https://alexanderop.github.io/geretsried-blood/#place=alf-lechner-haus) | Only the aerial photo and the words of the [list of monuments](https://geodaten.bayern.de/denkmal_static_data/externe_denkmalliste/pdf/denkmalliste_merge_173126.pdf), whose map shows where it is. Trees hide it from the street |
| [Gut Schwaigwall](https://alexanderop.github.io/geretsried-blood/#place=gut-schwaigwall) | [From the air](https://commons.wikimedia.org/wiki/File:Gut_Schwaigwall.jpg) (April 2017), [garden side](https://commons.wikimedia.org/wiki/File:Schwaigwall-GO-2.jpg) (2010) |
| [St. Anna-Kapelle](https://alexanderop.github.io/geretsried-blood/#place=st-anna-kapelle) | [Two sides and the turret](https://commons.wikimedia.org/wiki/File:Annakapelle_Buchberg_(Geretsried).jpg) (October 2020) |
| [Fire service school](https://alexanderop.github.io/geretsried-blood/#place=staatliche-feuerwehrschule-geretsried) | Main building and entrance on [Commons](https://commons.wikimedia.org/wiki/Category:Staatliche_Feuerwehrschule_Geretsried) (2005 to 2012). The state building office shows the [seminar building](https://www.bauministerium.bayern.de/assets/stmi/projektdatenbank/11_staatlicherhochbau_bauprojekte_stbawm_feuerwehrschule_geretsried.pdf), the [warehouse](https://bauministerium.bayern.de/assets/stmi/projektdatenbank/iia1_staatlicherhochbau_bauprojekte_stbawm_lagerhaus_mit_rampe.pdf) and the [tunnel](https://bauministerium.bayern.de/assets/stmi/projektdatenbank/iia1_staatlicherhochbau_bauprojekte_stbawm_zugdemonstrationsanlage.pdf). Tracks and the names of the buildings are from OpenStreetMap |
| [Geothermal plant](https://alexanderop.github.io/geretsried-blood/#place=geothermie-geretsried) | From the air in [ingenieur.de](https://www.ingenieur.de/?p=31630) (published October 2026) and [Canary Media](https://www.canarymedia.com/articles/geothermal/eavor-is-about-to-bring-its-first-of-a-kind-geothermal-project-online) |
| [OPUS.G](https://alexanderop.github.io/geretsried-blood/#place=opus-g) | A court on a [press photo](https://stmb.bayern.de/med/pressemitteilungen/pressearchiv/2025/90b/index.php) (2025), renderings and the [plan](https://www.opusg.de/) of the builder |
| [Waldfriedhof](https://alexanderop.github.io/geretsried-blood/#place=waldfriedhof-geretsried) | Only the aerial photo. Bell tower with its height, memorials and the fields of graves are from OpenStreetMap |
| [Hinterhalt](https://alexanderop.github.io/geretsried-blood/#place=kulturbuehne-hinterhalt) | The upper windows and the roof in Street View (September 2023) |

Newer than the survey, or missing in it:

- The geothermal plant. In [autumn 2026](https://www.zfk.de/energie/waerme/eavor-geothermie-geretsried-loop-bohranlagen-abzug) the drilling rigs were taken away, so the two drilling sites are empty. No picture of them without rigs was found: that the tanks and a few containers are still there is a guess.
- OPUS.G, of which only the first part (SILVA) is built here. According to the builder the second part is to be ready at the end of 2027 and the third had not begun, so the ground there stays the building site of the aerial photo.
  Wasserplatz and Stadtplatz can be found but are marked as planned. The blocks were traced on DOP20. How many storeys each has was judged by its shade.
- The long building in the west of the fire service school, of which DOP20 shows the building site. Its height and windows are estimated.
- The bunker and the bell tower of the cemetery. The canopy of the Versöhnungskirche, which the survey took for a house, is built by hand.

Changed: the survey makes the Hinterhalt twice as high as its shade in DOP20 and Street View suggest, so its heights are halved (`SHRUNK` in `survey/buildings.py`).

Estimated:

- Every side that no picture shows. That is the garden side of Petruskirche and Maria Hilf, three of the four fronts of Hl. Familie, the back of the Versöhnungskirche and of most farmhouses, and all of Wolfratshauser Straße 4.
- Size and place of all windows, which were judged by eye. The size of the bunker, and which way it faces.
- Everything about the windows of Alf Lechner's house and the shapes of steel in its yard, which stand for sculptures and copy none.
- At Schwaigwall the frames painted around the windows. The list mentions painted fronts, no picture shows them close up.
- At the fire service school the gates and windows of the halls, and which wagons stand where.
- Each single grave: rows, stones and flowers are put on the mapped fields by a rule and carry no names. The urn walls stand in the fields whose number ends with a U. Their look, and the look of bell tower and memorials, are guesses.
- The graffiti in the bunker are free shapes. So are the trade signs on the maypole.

**Churches** have a rule of their own: none gets the windows of a house, a front door with steps, bins or a chimney. One that nobody has looked at, such as the Christuskirche, gets tall windows with round tops and a door from `plain_church()`.

To add a landmark, give it an entry under `sites`. The head of `survey/landmarks.py` explains the keys, and each function in `engine/landmarks.blood` its four numbers. An entry under `places` puts it into the search.
The volkshochschule, animal shelter, Ochsenklavier, Bauer Kompressoren, Rudolf Chemie, Stadtwerke, recycling centres, THW and Bauhof are only there.
Not on the map are the Tattenkofener Brücke and the Bibisee, which lie on tiles that do not exist yet.

## What runs where

- Blood 0.0.25 compiled to freestanding Wasm generates static and moving triangle
  buffers, the ambient shade and streetlight texture, and both camera matrices.
- WebGL 2 draws the scene with GLSL ES shaders. `light.glsl` holds one sun, sky, shadow
  and tone curve shared by all of them. Trees, cars, people and produce are instanced:
  Blood builds each mesh once and writes one row per copy. The scene is drawn in
  linear light, then `contact.frag` darkens creases and `post.frag` adds glow,
  exposure and a slight miniature blur in the overview. Close views stay sharp. The JavaScript adapter owns DOM input, frame timing, data
  loading, GPU calls and the FPS counter.
- The model consists of 142 square tiles of 440 m on the surveyed ground, the first centred near the Rathaus.
  Building shapes, road paths and tree positions are cropped from the parent map.
  Buildings that cross the edge of the map are cut open there, like a section model. Facades, colors,
  lights, vegetation styling and moving cars are illustrative. Cars, riders and walkers follow a
  timetable that is worked out in advance and repeats every ten minutes (see [Traffic](#traffic)).
- FPS counts submitted animation frames over roughly one second. It is refresh-rate
  limited and does not measure GPU time. Compare identical scenes and pixel sizes.

## Rebuild

The repository includes its own Geretsried town snapshot and place index in
`src/data/towns/`. No other checkout, network service or API key is needed
to run the bundled map. The initial data came from isartal-3d at 3b28d17.

Use Python 3, [uv](https://docs.astral.sh/uv/), pnpm, Blood 0.0.25 and an LLVM-compatible wasm-ld (tested with
LLD 22.1.8 and 23.1.8). `build.sh` takes the first linker that starts, from `.cache/` or the path. Set BLOOD_WASM_LD to use another one.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm check
```

The check lints the code, runs Blood tests, crops the district, compiles the engine, plans the traffic, bundles the
offline file, compares the geometry with its snapshot, checks that everything stands on the ground, plays the traffic scenes, follows the traffic, checks the weather, tests the search and visits every flight, control and lighting at desktop and phone widths.
It takes about three minutes on a Mac with 12 cores, and about six if the traffic has to be planned again.

`tools/check.mjs` lists the steps with those they need. Steps that do not need each other run at the same time, on all cores but two (`tools/steps.mjs`, which the
quick check uses as well). A step that fails does not stop the others: only what needs it is left out, and the reports of all failures come at the end. The parts of
`smoke.mjs` that measure frames per second, the slowest frame and blinking names run last and one at a time, so leave the computer alone meanwhile.
Each step also runs by itself, such as `node smoke.mjs views-390` or `node traffic.test.mjs buses`.

Run `pnpm test` to test what is already built. While you work, use the [quick check](#quick-check).
`crop.py` skips its work when its code, `names.json`, the town snapshot and its own results are the same (`survey/stamp.py`), and so does the planner, see [Traffic](#traffic).

`pnpm lint` alone takes a few seconds. It fails on mistakes, on code that nothing uses, and on functions that are too large:

| Language | Linter | Limit per function |
|---|---|---|
| JavaScript | oxlint, `.oxlintrc.json` | complexity 20, 80 lines |
| Python | ruff, `ruff.toml`, and vulture for unused functions | complexity 10, 30 statements |
| Blood | `blood lint`, every note counts | |

Some older files have a higher limit of their own in the first two files. Lower it when one is split. `tools/lint.mjs` checks
the notes of Blood, and that every export is imported somewhere. The first run downloads ruff and vulture.

### Quick check

`pnpm quick` checks a district of up to nine tiles around the centre, `pnpm quick 2,2` one around another tile. It looks at what differs from the last commit
and runs only what that can have broken, several steps at a time:

| Changed | Runs besides the linters | Time |
|---|---|---|
| Documents, tools that are run by hand | nothing | 1 s |
| Page (`host/`, `index.html`, `style.css`) | search, labels, bundle, browser | 5 s |
| Shaders | browser, for `light.glsl` also the weather | 6 s |
| Traffic | scenes, crossings, a plan for the district, the rules of `traffic.test.mjs` | 30 s |
| Engine | build, its tests, geometry, ground, street life, browser, and as for traffic. A plan only if something else is in the way | 11 to 30 s |
| Survey and town data | crop, geometry, ground, browser, plan and rules likewise | 20 to 40 s |
| `names.json`, or a file it does not know | everything, as with `--all` | 40 s |

These are the tests of `pnpm test`. `tools/district.mjs` only lets them, and the planner, see a shorter `tiles.json`, and sends what they write to `.cache/district/`.
The files of the town stay as they are, except `city.wasm` after a change of the engine. At the end it names what it skipped. The browser step is short: it starts the page at both widths,
searches, zooms, plays and saves two pictures. If the model is meant to change, `--accept` lists the changed parts instead of failing.

A district is not the town. It has its own traffic, which ends at its edge, so only the full check knows the real timetables, long bus lines, queues of the whole B11, the other tiles, the
search index, `Geretsried.html`, and all flights, controls and lightings. In the districts 4,4 and 3,5 one rule for buses fails even without a change. `pnpm quick` says so.

## Growing the map

The map is made of tiles, 440 × 440 m each, counted east and south from the Rathaus square.
Tile 0,0 is the reference district with everything built by hand. All tiles share its
coordinates: its origin is 54 m east and 253 m north of the town origin, and the axes point
east and south. The town snapshot already covers all of Geretsried.

| Area | Tiles | Added with |
|---|---|---|
| Centre: Rathaus, Karl-Lederer-Platz, B11 junction | 0,0 | |
| Around the centre: homes, halls, fields, the wooded slope | the eight tiles from -1,-1 to 1,1 | #2 to #4 |
| North: Gartenberg, the industrial area, the Isar, the farms at the B11 | -3,-5 -2,-5 -3,-4 0,-4 1,-4 -3,-3 -1,-3 0,-3 1,-3 2,-3 3,-3 -1,-2 0,-2 1,-2 2,-2 | #8 |
| Gaps beside it, so that the river, the B11 and the forest go on: fewer than 5 houses each | -1,-5 -2,-4 -1,-4 2,-4 -2,-3 3,-2 | #8 |
| East and south-east: homes between the Isar and the B11, stadium, schools, ice rink, forest cemetery, the first houses of Stein, and Schwaigwall in the west | 2,-1 2,0 2,1 -5,2 -3,2 -2,2 1,2 2,2 3,2 -2,3 1,3 2,3 3,3 | #9 |
| Gaps beside it, so that the Isar, the large field at the B11, the ice rink and the road to Schwaigwall go on: fewer than 5 houses each | 3,-1 3,0 3,1 -1,2 0,2 -1,3 0,3 -4,2 | #9 |
| South: Stein, Steiner Ring and the industrial area along Sudetenstraße | 1,4 2,4 3,4 4,4 5,4 6,4 7,4 2,5 3,5 4,5 5,5 6,5 7,5 2,6 3,6 4,6 5,6 6,6 2,7 3,7 9,7 2,8 3,8 | #10 |
| Edges of the southern neighbourhoods and the forest between them and tile 9,7 | 0,4 1,5 1,6 1,7 4,3 6,7 7,6 8,6 8,7 | #10 |
| West: Gelting and its industrial area, Buchberg, the farms along the Loisach and the canal | -7,-7 -8,-6 -7,-6 -6,-6 -8,-5 -7,-5 -6,-5 -4,-5 -8,-4 -7,-4 -6,-4 -5,-4 -4,-4 -9,-3 -8,-3 -6,-3 -5,-3 -4,-3 -10,-2 -9,-2 -7,-2 -6,-2 -5,-2 -4,-2 -9,-1 -7,-1 -6,-1 -9,0 -8,0 -7,0 -6,0 -9,1 -8,1 -5,1 -8,3 -7,3 | #11 |
| Fields and forest between them and the centre: fewer than 5 houses each | -5,-5 -7,-3 -8,-2 -3,-2 -2,-2 -8,-1 -5,-1 -4,-1 -3,-1 -2,-1 -5,0 -4,0 -3,0 -2,0 -7,1 -6,1 -4,1 -3,1 -2,1 -8,2 -7,2 -6,2 -6,3 | #11 |

On the full map, search for [Stein](https://alexanderop.github.io/geretsried-blood/#district=stein)
or [Steiner Ring](https://alexanderop.github.io/geretsried-blood/#street=steiner-ring).
The 32 new tiles add 3,688 surveyed buildings, counting each building only once. Nine tiles
with fewer than five buildings each keep houses, paths and woodland together at the edges.

On the full map, search for [Gelting](https://alexanderop.github.io/geretsried-blood/#district=gelting)
or the [Loisach](https://alexanderop.github.io/geretsried-blood/#district=loisach). The 59 western tiles add 1,859 surveyed buildings.
With them every tile that has at least five houses is on the map: 11,171 of the 11,196 buildings in the survey.

The survey ends at the edge of the town. Of Wolfratshausen in the north and of the upper part of Buchberg on tile -10,-2 only the photo
is there, without walls and roofs. `tools/woods.py` plants 509 trees beyond the survey where the photo shows crowns,
most of them in the wood above Buchberg. Their height, kind and exact place are invented.

The files of tile 2,1 are `tiles/2_1.bin` (survey), `.jpg` (photo), `.traffic.bin` (timetable), `.far.bin` and `far_2_1.webp` (distant
version), `ground_2_1.webp` (ground map) and, where it has shops, `.svg`. Those of the centre are `district.bin`, `aerial.jpg`,
`traffic.bin`, `ground.webp` and `laeden.svg`.

To add tiles, for example 2,1 and 3,1:

```sh
pnpm tile 2 1 3 1
```

This downloads the aerial photos and the mapped paths, adds the tiles to `names.json`, crops the survey, maps the
ground and plants the gardens (also of the tiles beside them, because both depend on their surroundings), makes the distant
versions, plans the traffic of the whole map again and updates the geometry snapshot. It needs a network connection,
[uv](https://docs.astral.sh/uv/) and Pillow. 21 tiles took twelve minutes, half of it for the traffic. The command can be repeated after a failure.
Then run `pnpm check`, compare the new tiles and their borders with the aerial photo and extend the table above.
The single steps are listed in `tools/add.py`.

The map need not be a rectangle, but it may be at most 32 tiles wide and deep. A tile may have up to 52,428 survey records;
the fullest one today has 26,641.

`Geretsried.html` contains the centre only. The ground heights of all tiles are in one file, `heights.bin`, which
`Geretsried.html` contains as well.

Neighbouring tiles must agree along their border. `crop.py` therefore looks at a whole house on
both tiles, even if each keeps only its own part, and `tools/ground.py` judges a tile together with a
strip of its neighbours.

Outside the Rathaus, the [Alm](#königsdorfer-alm), [Am Stern](#am-stern), [Königsberger Weg 4](#königsberger-weg-4), the [sports grounds](#sports-grounds), the [schools](#school-campus) and the [landmarks](#landmarks), the ground, buildings, roofs, roads, trees and paths are surveyed or mapped.
Shop names come from OpenStreetMap. Plaster colours, windows, doors, balconies, hedges, fences, parked cars,
street lamps and traffic are invented by rule. Hedges, fences and cars at the kerb only appear within 30 m of a house (`beside_house` in `names.json`). Every street
has slab pavements, also where the real one runs through fields or forest without any. This also goes for the lamps along the B11 outside the town and for all other
schools and halls, which get the same windows as houses. The survey holds fewer trees than the real forest
has, and the forest floor is drawn as grass.

The survey saw the crowns of trees. Where that puts a trunk in the middle of a street or path, `crop.py`
moves it to the edge.

- `crop.py` extracts the survey, one file per tile, in the steps listed at its top. The steps are in `survey/`. Each gets the tile it
  works on (`tile.py`), which holds the records so far and knows its edges, houses and streets. What all tiles share is read once (`town.py`).

  | Module | Owns |
  |---|---|
  | `ground.py` | Ground heights and `heights.bin` |
  | `buildings.py`, `houses.py` | The surveyed buildings; their walls, roof edges and chimneys on a tile |
  | `facades.py` | Plaster, patterns and railings of single houses, by survey number |
  | `fittings.py` | Doors, garage doors and balconies |
  | `streets.py`, `signals.py`, `parking.py` | Streets and paths, traffic lights, cars at the kerb |
  | `stops.py` | Bus stops: sign, timetable, shelter or bench, and the bays on the B11 |
  | `planting.py` | Water, trees and gardens |
  | `shops.py` | Shop signs and their atlas |
  | `alm.py` | Königsdorfer Alm in the clearing south of Stein |
  | `rows.py` | Colours and fronts of the houses around Königsberger Weg 4 |
  | `stern.py` | The car parks, fronts and signs at Am Stern and Edeka, and the plants around Königsberger Weg 4 |
  | `sports.py` | [Sports grounds](#sports-grounds): the rule for all of them, what was traced at the stadium, the ice rink and the courts |
  | `schools.py` | [School campus](#school-campus): yards, canopies, stairs, bicycles and signs |
  | `landmarks.py` | [Landmarks](#landmarks): churches, monuments, farms and works, with whatever hangs on their walls and stands around them |
  | `labels.py` | Rank, course and opening hours for the [names](#names-on-the-model), called by `places.py` |
  | `centre.py` | Everything that is special about tile 0,0. It matches the Rathaus through its place ID |
  | `flocks.py` | Where birds circle, and how high |
  | `files.py` | File names of the tiles, and `tiles.json` |
  | `shapes.py` | Geometry of walls, roofs and lines |
- `places.py` writes the search index for `crop.py`, see [Search](#search).
- `tools/add.py` adds tiles. It calls `tools/tile.py`, which downloads what a new tile needs, and the other tools.
  `tools/roads.py` downloads the streets of the whole town, `tools/buses.py` its bus lines and stops, `tools/sports.py` its sports grounds.
- `tools/far.mjs` writes the distant version of every tile, `sh build.sh` runs it. `tools/far.py` makes its photo. Run
  that again when roads, paths or a photo change. Where a front is built by hand, the distant mesh keeps the plain surveyed wall (`far_wall` in `names.json`). In the distant mesh, each triangle corner
  refers back to a vertex by its index relative to the next unused vertex. Distances below 255
  take one byte. Larger distances use 255 followed by a little-endian 16-bit value.
- `engine/engine.blood` owns lighting and mesh generation.
- `engine/square.blood` owns the handmade details around Karl-Lederer-Platz.
- `engine/junction.blood` owns the B11 junction: paint, signals, signs and the signal plan.
- `engine/models.blood` owns the tree, car and fruit meshes and the row format, `engine/bus.blood` the mesh of the buses.
- `traffic/` plans the traffic, see [Traffic](#traffic). `engine/traffic.blood` reads the timetables and owns
  the Böhmwiese car park.
- `engine/paths.blood` owns foot and cycle paths, pavements, guard rails, hedges and bicycles.
- `engine/details.blood` owns doors, balconies, street furniture, solar rows, dormers, the
  water basin and the paving bands of the new centre.
- `engine/weather.blood` owns the birds and says which chimneys smoke, see [Wind, clouds, birds and smoke](#wind-clouds-birds-and-smoke).
- `engine/relief.blood` owns the ground heights and puts everything on them.
- `engine/camera.blood` owns the camera, flights and clearance over roofs and slopes. A long flight rises, travels and descends;
  over 6 km it takes five seconds. A short one stays low.
- `laeden.svg` and `tiles/*.svg` hold the shop names of one tile each. `crop.py` generates them from the place index. They are loaded with
  the detail of the tile, which may have up to 64 shops.
- `boards.svg` holds the destination boards of the buses, one row of 128 by 18 light dots per line.
- `verkehr.svg` holds the traffic sign atlas, five by five cells in the order used by `signs()`.
- `smoke.*` draw the smoke of the chimneys. `model.*` and `figure.vert` shade the instanced meshes, `sky.*` the sky and horizon.
- `city.frag`, `city.vert` and `tower.svg` define materials and the clock face.
- `host.js` starts the page and runs the frame loop. In `host/`, `stream.js` decides what is loaded, `levels.js` holds the
  detail for each distance, `renderer.js` the drawing passes, `controls.js` mouse, touch and keys, `panel.js` the buttons,
  `search.js` the search field and `find.js` what matches. `labels.js` puts the names on the model. `gpu.js` holds WebGL helpers.
- `world.js` puts together everything on the tiles. `tiles.js` holds the list of tiles and dissolves one version into the next, `versions.js` builds
  the versions from their files, `sharpness.js` picks how sharp a photo is, `light.js` the light on the ground, `chores.js` spreads uploads over the
  frames and `roofs.js` keeps the camera out of the houses. `meshes.js` lists the meshes that are drawn many times, `figures.js` reads the
  people, `still.js` sorts plants, parked cars and market goods by distance, and `moving.js` cars, people, bicycles and signals.
- The versions of a tree are listed once, in `TREES` in `levels.js`. `meshes.js` says which mesh each species has for them.
- The page runs two copies of the engine. `engine.js` owns the one for camera and traffic, `mason.js` the one that builds
  tiles. `crew.js` runs the second in a worker, or on the page itself in `Geretsried.html`. `far.js` reads distant versions.
- `host/assets.js` lists every file the page loads. `bundle.mjs` embeds the same list. It joins the
  modules into one scope: use plain named imports, and give top-level names only once.

## Search

Type a street, a place, a kind of place or an address, or pick a district from the list. Upper and lower case, ä, ae or a,
ß or ss, Straße or str., hyphens, spaces and small slips make no difference. Kinds are found in English and German. Arrow keys
choose, Enter flies there, Escape closes. The address bar then holds a link to the result, such as
[#street=fasanenweg](https://alexanderop.github.io/geretsried-blood/#street=fasanenweg), `#place=edeka` or `#district=gartenberg`.

`crop.py` writes the index each time it runs, so new tiles bring their streets and places along. Only what lies on a tile is in it.
A district appears once the tile with its name on the town map exists. The town data has nine: six districts and villages and
three waters. All nine are on the map, with 210 streets and 459 places.

| File | Contents | Size, compressed |
|---|---|---|
| `places.json` | The whole map, loaded after the first view | 36 KB |
| `places.centre.json` | The centre alone, inside `Geretsried.html` | 4 KB |

`places.py` also chooses the view of each result. It tries several directions and takes one where no house or tree stands in the
way. A shop is seen from the wall with its sign, a church or school as a whole, a street along its length. In narrow yards a roof can still cover a part.

- Street names come from `geretsried-roads.json`. Squares and tracks that are missing there, such as Johannisplatz and Am Forst, come from
  labels of the town map. Only single points of them are known, so their middle is approximate.
- Places, kinds and addresses are from OpenStreetMap, read on 23 December 2026, the [landmarks](#landmarks) on 29 December. There are no single house numbers: with a number the
  search finds the street and the places at that address.
- Where two streets share a name, the nearest district name tells them apart. The data has no district borders.

`find.test.mjs` tests matching, order and both files.

## Sights

The button **Sights** shows 27 well-known places in five groups, each with a picture and a few words. A click flies there. On a wide page the list stays open beside the model, so that
one can go from one to the next. On a narrow one it covers the lower part of the page and closes, and opens again where it was.

- `sights.json` holds the choice: the title of each group, and for each sight the ID of its place in `places.json`, a short name and a line about it. Which places are in it is a judgement.
- `node tools/sights.mjs` takes the pictures from the model, `node tools/sights.mjs st-benedikt` a single one. Run it when a building looks different or its view in `places.py` has changed. All of them are 0.4 MB, loaded when the list is first opened.
- `host/sights.js` draws the list. `Geretsried.html` contains the sights of the centre only.

## Names on the model

Each distance answers one question: which district, which street, which shop. What counts is how many metres one point of the page
covers where the name stands (`NAMES` in `host/levels.js`):

| A point covers | Shown |
|---|---|
| more than 2 m | Districts and villages, rivers, the B11 |
| 0.6 to 2 m | Also main streets and landmarks. Districts step back |
| less than 0.6 m | All streets, and places with icon and name. No districts. From 0.3 m on also bus stops, playgrounds and the like as icons |
| less than 0.15 m | A second line with the kind of each place |
| less than 0.045 m | Only the icon where the sign of the shop faces the camera and can be read |

Click or tap a place for its kind, address and opening hours. With the keyboard, Tab leads from the model to the names, the arrow keys from one
to the next, Enter opens the card and Escape closes it. The names let the pointer through, so dragging and double-clicking work as on the model.

- At most 40 names are shown, 15 on a narrow page. Where two would overlap, the higher rank stays, and a place may keep its icon alone.
  A place behind a house is a faint icon. `covered()` in `engine/camera.blood` finds out, from the roof heights around the camera.
- The rank is a rule in `survey/labels.py`: the class of a street, and for places the kind and the size of the building, shared by all who are in it.
- From OpenStreetMap: names, kinds, addresses and opening hours (places read on 23 December 2026) and the course of the streets. Hours can be out of date, and
  remarks in them stay in German. The course of a river is the middle between its mapped banks.
- A district is only a point in the data. Its name marks the middle and says nothing about borders. House numbers are not in the data.
- The icons in `host/icons.js` are own drawings.

`places.py` writes all this into the search index, so new tiles bring their names along. `host/choice.js` decides what could stand where, `labels.js`
keeps what fits, `layer.js` draws it as elements of the page and `card.js` shows the card. While the camera stands still nothing is computed.
`labels.test.mjs` tests opening hours, overlaps and names along streets. `smoke.mjs` checks the names at three distances.

## Traffic

`node traffic/build.mjs` plans every journey in advance and writes one timetable per tile. `sh build.sh` runs it
after the engine is compiled. It plans again only if the planner would see something else: `traffic/facts.mjs` hashes the code in `traffic/`, the map files and what
`survey.mjs` takes from the engine, such as walls, lamp posts, parked cars and streets. A new colour needs 8 seconds for this comparison and no plan. The engine only looks up where everyone is at a given
second. The same moment always looks the same, and nothing is simulated while you watch.

1. `roads.mjs` builds lanes and turns from the streets in `src/data/towns/geretsried-roads.json`. One-way streets, speed
   limits, turn restrictions, stop and give-way signs come from OpenStreetMap, the widths from the drawn
   streets. A lane goes round whatever stands in it, such as a parked car. A turn that would hit something or
   cross the pavement is not used.
2. The B11 junction, the square, the garage ramp and the car park have several lanes that no map describes.
   They are traced in `geretsried-lanes.json` and replace the mapped streets there.
3. The main roads are one simulation, see [Main roads](#main-roads). All buses and all cars that drive through on the B11 or turn at the junction in
   the centre move on together, tick by tick. Then `plan.mjs` adds everyone else, one after the other: customers, those who only pass through the
   town, residents, and the quiet streets last. `timetable.mjs` finds for each one a drive that keeps clear of everyone planned before. It may wait only
   where the rules allow it: at a red light, at a stop or give-way sign, before a street of higher rank, for traffic from the right between equal
   streets, for oncoming traffic when turning left, behind a bus that stands in the lane, and in a queue. It may also drop back behind a slower car.
4. Riders and walkers come after the cars. `paths.mjs` looks for nearby exits along mapped paths,
   pavements and quiet streets. Where the edge is too far away, people take shorter circuits and turn
   round. The planner discards routes too long for ten minutes before working out speeds and waits.
5. `people.mjs` chooses one departure. At each kerb it looks up the first gap long enough to reach the
   other side, allowing for the time to get moving. It builds the ten-minute calendar from the fixed car
   positions the first time someone needs that crossing, separately for bicycles and pedestrians.
   If a gap would take more than 40 seconds to arrive, the planner tries another route.
6. Walkers keep about half a metre right of the middle, with up to 8 cm of variation where space allows.
   The planner indexes stretches of up to four metres and stationary waits by place and time. Only people
   nearby at the same time need checking against one another. Two can wait side by side, but a second
   person cannot take the same spot. Shared lanes and driveways also get a check against nearby cars.
   Everyone goes round the people of the staged scenes (`staged()` in `survey.mjs`).
7. Each step has a position along the path, a start time, a duration and a pose. Moving steps follow a
   speed curve. Waiting steps hold the same position at zero speed. Blood holds the stride or
   pedals and cues a glance at the crossing without adding a field to the timetable. `write.mjs` cuts the
   journeys at tile borders as it does for cars.

`tuning.mjs` holds the numbers: how cars, riders and walkers move, and how many there are. `report.mjs` prints the progress.
The order of the steps is at the end of `plan.mjs`. Whoever has the fewest options is planned first.

Nobody appears or vanishes in view, except customers at their car or in the door of a shop, and passengers inside a bus. Journeys begin and end at the edge of the map or on the garage ramp.
Residents live in the model: their car stands in front of the garage, backs out, runs an errand and comes
home. That is also how dead ends get their traffic, since a car could not turn there. A path that leads nowhere
gets walkers who turn round.

Each timetable holds all that happens on its own tile. At a border the next tile takes over at exactly the same moment.
Where the map ends, the car drives on over the edge of the model.
So the centre works alone, and only tiles with detail cost time. The plan itself is made for the whole
map: with a new tile, journeys change everywhere.

Some streets at the edge of the town are missing in the survey. `crop.py` draws them from OpenStreetMap, with a guessed width. The survey
counts road bridges and footbridges as buildings. They are left out, and both ways cross on the ground. `buildings.py` knows a footbridge as a low building where a path crosses water.

Mapped: streets, paths, one-way streets, speed limits, signs, turn restrictions and which junctions have signals
(read on 26 December 2026). Invented: the number of cars, all journeys, who lives where, and the posts and the plan
of the signals outside the centre, with a main and a side phase in the 60 seconds of the B11. The mapped speed
limits are driven at 92 %. Simplified: drivers do not stop for people at zebra crossings, there are no
lorries and nobody overtakes anyone but a bus in a bay, and private roads, yards and service roads stay empty, except the car parks at [Am Stern](#am-stern). Some short dead ends have no usable
drive and therefore no cars. A few mapped paths stay empty because a surveyed wall stands on them.

`traffic.test.mjs` follows everyone through a whole timetable, on all tiles and in the centre alone. Nobody may
appear, vanish or jump. Cars may not touch each other, parked cars, walls, trees or furniture, or
pass a red light, and nobody on a path may be run over.
Several workers (`tools/traffic-follow.mjs`) each follow a part of the timetable, 20 to 155 seconds long. Each begins ten steps early without counting them, so that it knows where everyone was.
The test then puts the parts together in their order. `CORES=1 node traffic.test.mjs` does it with one worker and has to give the same numbers.

`people.test.mjs` checks crossing gaps at the timetable boundary, the 40-second limit,
side-by-side waits, overtaking on a shared path, and that passengers of a bus go round the cars that stand in the drives of residents.

### Scenes

A scene is a tiny world with a few cars and mostly one bus. `pnpm scene` plays all of them in about a second, `pnpm scene bus-in-lane` only one.
There is one line per rule with the measured value, and after a `FAIL` when, where (x, z) and who. A mistake ends the command with exit code 1. `pnpm test` runs them too.
`pnpm scene bus-in-lane --picture` also draws six moments from above as an SVG and prints its path. If a rule failed with a place, they are the seconds around it.

| Scene | Expected |
|---|---|
| `bus-in-bay` | Cars pass at their own pace, and one of them lets the bus out |
| `bus-in-lane` | A queue forms behind the bus and dissolves |
| `red-light` | Nobody passes on red, and the queue leaves on green |
| `tight-turn` | 12 m of bus get round a corner between walls |
| `tile-border` | Cars and a standing bus are on exactly one of two tiles at every moment |

Only the world is small, the code is that of the town: `mainroads.mjs` plans, `write.mjs` cuts the timetables, and `city.wasm` says where everyone is. So build the engine first if you changed it.
`tools/scene-world.mjs` hands the world to `survey.mjs` in place of the files of the town, `tools/scene-play.mjs` plays it, and `tools/rules.mjs` holds the rules and their limits.
`traffic.test.mjs` takes its limits from there as well.

To write one, add `scenes/<name>.mjs`. It holds data only:

```js
export default {
  about:'A bus stands in the lane. A queue forms behind it and dissolves.',
  // Columns and rows of 440 m. The first reaches from -220 to 220.
  tiles:[[0,0],[1,0]],
  // One lane to the east. It begins and ends at least 12 m outside the tiles. bay: metres beside the lane. A light would be light:{at:350,group:0}.
  street:{from:-232,to:672,cars:90,stops:[{at:300,bay:0,hold:20}]},
  // seed:3 chooses when everyone sets off.
  expect:{queue:{least:2},leaves:8},
  // The part that the picture shows.
  look:{at:[270,0],wide:150,high:14}
}
```

For a bend or a junction give `roads`, `walls`, `stops` and `cars` per entry instead of `street`, as in `tight-turn`. Then lanes, turns and the line of the bus come from `roads.mjs` and
`buses.mjs`. Use a tile far from the centre, where the engine draws nothing built by hand. Signals and signs are not possible there yet.

The rules for everyone always apply: no contact, no jump, nobody missing or there twice, braking, red lights, standing without a reason, the start of the next timetable, doors,
the same result twice. `expect` adds what is special: `leaves` (seconds until a bus that is ready gets away, needed with every stop), `passing`, `queue`, `released`, `handover`, `turned` and `wrap`.
A new expectation is a function in `tools/rules.mjs`. Before you trust a new scene, break the code on purpose and see it fail.

Scenes do not know the real streets. They have no riders, walkers, passengers, parked cars or residents, so follow a district with `pnpm quick` as well, and the whole town once at the end.

### Main roads

Before, every car reserved its whole trip in advance, and one trip was copied into all ten minutes. A bus comes only once in ten minutes, so it
broke the copies, and cars that found no way round it were left out. Now nobody reserves anything. `mainroads.mjs` chooses who drives where and when they set off,
and `stream.mjs` lets them all drive at once, in steps of 0.2 seconds:

- **Following.** Everyone keeps so much distance that he could stop if the one in front braked as hard as he can himself (the model of Gipps, 1981). Unlike models that
  only steer towards a distance it cannot lead to a collision, and nobody has to brake harder than he likes.
- **Priority** (`priority.mjs`). Everyone tells the places ahead when he will be there. Whoever has to give way goes when the gap is long enough, and with a shorter one after
  waiting for a while. A stretch that two ways cross can be taken by one side only, and only by someone who can leave it again, so nobody blocks a crossing. The same
  holds in a street that is too narrow for a bus and a car. A roundabout is never filled up completely.
- **Buses.** A bus is one of them and waits in the same queues. A car behind one that stands in its lane waits. One in a bay leaves the lane free. When it wants to
  leave, whoever can still stop lets it in, as drivers in Germany must (StVO § 20). It never leaves a stop before its time, so delays do not grow.
- **The end of the timetable.** Signals repeat every minute, departures and buses every ten. So after a few rounds of ten minutes the traffic
  repeats as well. The planner stops when everyone is within a thousandth of a millimetre of where he was a round before, and takes the last round. If it does not
  settle, or if two would touch or someone would brake with more than 3 m/s², it leaves out some cars and goes on. In the present plan nobody had to be left out.

`crossings.mjs` finds the places where two ways touch, `prepare.mjs` the lines at which one waits. On the B11 a car needs about 8½ minutes from one edge of the map to the
other, 7.4 km. With an empty road and green lights it would be 7½. The corners of the mapped B11 are now rounded as far as the lane allows. Before, every car braked to 25 km/h at some of them.

Simplified: there are no lanes for turning left except in the centre, so no car turns left off the B11 elsewhere at rush hour unless it finds a gap without waiting. Cars come onto the map in
groups, as if from a light in the next town. All numbers are in `tuning.mjs`.

### Buses

Lines 310, 370, 374, 378 and the express bus X970 run, all but the 310 as in the regional network of the MVV. Each has one bus every ten minutes, because the timetable repeats after that
time. A trip takes longer than that (96 minutes for the 310, there and back), so several buses of a line are on the way at once.

- **Mapped**, from OpenStreetMap, read on 28 December 2026 with `tools/buses.py`: the course of the lines, 92 stops on the map with the side of the street, shelters and
  benches, and the bay for buses at the Schulzentrum. They are in `src/data/towns/geretsried-buses.json`. The names and the order of the stops agree with the
  [MVV network map](https://www.mvv-muenchen.de/fileadmin/mediapool/downloads/plaene/netzplaene/2027/2026_12_layout_Netz_Wolfr_Geretsried_SCREEN.pdf) of December 2026.
  That the stops on the B11 have bays is seen in DOP20, also at the Rathaus, where they are traced in `geretsried-lanes.json`.
- **Invented**: all times, how long a bus stands (12 to 20 seconds, longer if it is early), the passengers, the size of the bays, which side of the sign the shelter is on, and which line has which colours.
  Also the way between the edge of the map and a stop where a line begins or ends in the town: the 370 to Wolfratshausen begins in Stein, the 378 ends there, and the 310 stays in the town.
  Its bus comes in at the south, turns round at Erikaweg and leaves in the south again.
- **Not running**: 371, 376 and 379 mostly share the streets of the 370 and the 378. All of them are in the data. Which lines run is `BUS_LINES` in `tuning.mjs`.
- One stop in OpenStreetMap has neither a name nor a line and is left out. The planner puts 89 of the 92 on a lane. Förderschule and both stops at Achmühle
  lie at drives or side roads that are not among its streets. The five lines call at 84 of them. The rest are both at Verdiweg and Föhrenwaldstraße, where none of the lines stops,
  and two more at the Schulzentrum.

`buses.mjs` puts each stop on the nearest lane that has it on its right, and looks for the quickest way from stop to stop along the mapped course. Then it bends that way
like a rod: a bus of 12 m needs a radius of about 8 m, so it swings out before a tight corner. It keeps its body clear of everything that
stands there and its wheels on the asphalt, except for up to 45 cm at a few corners. At a stop it pulls over to the kerb. If a turn remains impossible, it is closed and the way goes round it. A line that finds no way does not run, and the planner says so.
Turns of less than 8 m remain at some sharp corners, because the survey draws them without a rounded kerb.

At a stop the doors open when the bus stands and close before it leaves. `boarding.mjs` plans the passengers: everyone gets off at the rear door, goes for a walk on the pavement nearby, comes back, waits at the
stop and gets on the next bus at the front door. So as many get on as get off, and nobody appears in view. Two to six wait where there is room.
Where a pavement is narrow or missing it can be one or nobody. Whoever waits stands clear of every
car that will pass or turn into a drive there (`PASSENGER` in `tuning.mjs`). 

`engine/bus.blood` builds the bus and `bus()` in `model.frag` paints it. There are two versions of the colours of the MVV, green, white and blue, and the newer navy and lime. The vehicle is generic: no make, logo or slogan. The boards
are drawn dot by dot by `tools/boards.py` into `boards.svg`. Run it again after `tools/buses.py`.
`survey/stops.py` places sign, timetable, shelter and bench, draws the bays on the B11 and keeps parked cars 17 m away. Where a shelter finds no room beside houses, trees and paths
(Johannisplatz, one at Waldfriedhof, and Alleebüchelweg in Gelting) it is left out. In the centre and at Am Stern signs and shelters were built by hand already.

These photographs were looked at only, none is in the repository. They were taken elsewhere in the MVV area. The town shows a bus in green, white and blue
on its [page about the X970](https://www.geretsried.de/expressbus). Which colours each line has today is not known.

| Seen | Photograph |
|---|---|
| Green, white and blue, front and doors | [MVV regional bus, 2015](https://commons.wikimedia.org/wiki/File:MVV-Citaro-Regionalbus_2.jpeg), Aisano, CC BY-SA 3.0 |
| Green, white and blue, left side | [Markt Schwaben, 2019](https://commons.wikimedia.org/wiki/File:EBE-LA_27.jpg), German Perfectionist, CC BY-SA 4.0 |
| Navy and lime, front and doors | [Munich, 2024](https://commons.wikimedia.org/wiki/File:M%C3%BCnchen,_MVV-Bus_auf_Linie_204,_1.jpeg), Renardo la vulpo, CC BY-SA 4.0 |
| Navy and lime with open doors at a stop | [Freising, 2024](https://commons.wikimedia.org/wiki/File:Freising,_MVV-Bus_auf_Linie_635_am_Bahnhof,_2.jpeg), Renardo la vulpo, CC BY-SA 4.0 |

### Planning time

With Node 26.15.1 on 27 December 2026, a fresh plan for 51 tiles took 45 seconds including writing
the files. The cars took the first 30 seconds. Limiting only the length of walks took 85 seconds
for the same map. The original planner took about eight minutes in [issue #20](https://github.com/alexanderop/geretsried-blood/issues/20).

That 51-tile plan had 562 riders and 743 walkers, counting a person who makes several laps once.
Of 999 mapped sections longer than eight metres, 46 saw nobody. To time a fresh run even when the
files are up to date, use `time node traffic/plan.mjs`.

With Stein included, the 83-tile planner reached the end of path planning in 78 seconds,
before writing the timetables. It assigned 865 riders and 1,099 walkers. Of 1,405 mapped
sections longer than eight metres, 67 saw nobody.

With the west, 142 tiles take 213 seconds to the same point: 1,033 riders, 1,194 walkers, and 84 of 1,641 sections without anyone.

Before the buses a whole run for 142 tiles, timed with `time node traffic/plan.mjs` on 28 December 2026, took 208 seconds, and with three bus lines 285.
With five lines and the main roads as one simulation it takes 166. The simulation needs 27 of them, about 3 for every ten minutes of traffic, and settles after 6 or 7 rounds. The rest
goes to those who are planned one after the other: residents 34 seconds, side streets 25, customers 30, passengers 8, riders and walkers 25.

| Cars in ten minutes, straight on through the junction in the centre | |
|---|---|
| Before the buses | 160 |
| With three lines, planned as reservations | 118 |
| With five lines, simulated | 200, all that are asked for (`share` in `geretsried-lanes.json`) |

A new plan gives the cars other numbers. `life.test.mjs` then asks for another car for the shuttle scene (`shuttle` and `shuttleStart` in `names.json`).

## Hills and slopes

The survey has a ground height every 20 m, rounded to 10 cm. Some tiles in the west, north and south reach up to 330 m beyond it.
There `geretsried-rim.json` goes on with heights from the same terrain model ([DGM1](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1),
CC BY 4.0), which `tools/rim.py` fetched once. Compared with it the survey is within 30 cm on half of its edge. `crop.py` writes the heights of the map to
`heights.bin`, measured from the Rathaus square. Between them the ground is two flat triangles per
cell. The steepest part is the wooded slope west of the B11.

Everything is built as if the ground were level at height 0, and is put on the ground in one place,
`engine/relief.blood`:

- Roads, paths, paint, fences and street furniture follow the ground. Their triangles are cut where the
  ground bends, so that a road neither floats nor sinks.
- A house stays level. It is dug in by about 40 cm at most and shows its foundation on the lower side.
- Cars, bicycles, people and plants get the height below them. Cars and bicycles tilt with the slope.
- Colours and patterns in the shaders use the height above the ground, so they look the same everywhere.

`height()` in `relief.blood`, `ground()` in `light.glsl` and `Ground.at()` in `survey/ground.py` must stay the same.

The survey flight saw the new centre as a building site, with a pit 3 m deep and a heap of soil 5 m high.
There and around the Rathaus the heights are not surveyed: the ground runs evenly between the heights around
the two areas listed under `levelled` in `names.json`. This concerns 48 of the 40,000 heights.
Cuttings, walls and kerbs finer than 20 m are missing. Which side of a house is dug in is a rule, not a survey.

`relief.test.mjs` compares the slopes with the survey and measures cars, people, plants, surfaces, walls and
the borders between tiles against the ground.

## Wind, clouds, birds and smoke

All of it is invented. No weather, bird or chimney was observed; only the trees, roofs and rivers they belong to are surveyed or mapped,
and where the chimneys stand is a rule. Everything depends on the place on the map and on the shared clock alone. So new tiles have it at
once, no tile border can show, the same second always looks the same, and Pause and reduced motion stop it.

- **Wind** blows to the east-north-east. `wind()` in `light.glsl` gives its strength at a place: a slow wave over the map with gusts of about
  75 × 190 m in it, which travel at 11 m/s. Trees, hedges, bushes and grass all use it, so a gust crosses a meadow and then reaches the trees behind it.
  A crown bends by the square of its height, the foot of the trunk stays where it is, and conifers bend half as far. The pass for the
  shadows runs the same `model.vert`. From where a pixel covers 0.35 m to 0.7 m the bending fades out (`SWAY` in `host/levels.js`). Further away
  a gust is a paler band over grass and crowns (`sheen()`), because leaves and blades turn their light side up.
- **Shadows of clouds** are soft noise that drifts at 6.5 m/s. `sunlight()` takes at most 35 % off the sun by day and 16 % at dusk. There are none at night, and the photo of the sky does not move.
- **Birds** circle in 29 flocks of 7 to 11: rooks over houses, gulls over the Isar, the Loisach and the canal. `survey/flocks.py` gives every
  two by two tiles at most one, where a tile has 40 houses or 6,000 m² of water, and writes it into `tiles.json` with the height of the highest roof and
  tree below. They fly at least 8 m above that, and not at night. `engine/weather.blood` works out their way. They are drawn up to 800 m away, where at most
  60 can be in view, and dissolve before a pixel covers 0.4 m. They cast no shadow.
- **Smoke** rises from about one house in eight, chosen by the seed that also decides on its plaster. `smoke.vert` moves 18 soft cards per chimney,
  strongest at dusk. It dissolves before a pixel covers 0.22 m.

The clock of the weather starts again every hour (`weather.loop` in `names.json`). Everything in it repeats a whole number of times in that
hour, so nothing jumps, and the numbers stay small enough for the shaders however long the page is open.

`weather.test.mjs` runs the shader code on the graphics card and looks for edges between tiles, for jumps in time and at the 35 %. It also checks the
heights of the birds, their number and the share of chimneys. `smoke.mjs` compares pictures of the same second.

## Water

`land.py` reads rivers, brooks and ponds from the town snapshot, where they were mapped in OpenStreetMap, and `crop.py` cuts them into
triangles. They are drawn as the material `river` close up and in the distant version. The Isar, the Loisach, the
Loisach-Isar canal and the lakes are all there.

- Mapped: the course. Surveyed: the height. The water lies on the surveyed ground, so it climbs a little at steep banks.
- The Isar has moved since it was mapped, by up to about 40 m. Where it flows in the photo but not on the map, the ground shows the photo.
- From the photo: gravel banks, shallows and the tint. Where the river was low on the day of the photo, gravel shows through the water.
- The photo shows the canal around Gelting drained for repairs. That part is drawn full, as the material `canal`, in the colour that the
  canal has further south (`DRAINED` in `survey/planting.py`). The bare banks beside it are from the photo.
- Invented: waves, and the way they drift. They do not follow the current.
- Trees that would stand in the water are moved to the bank, or left out if they stand far from it.
- Streets and paths run over it at ground level. There are no bridges with a height of their own.

## Ground

From above the ground shows the aerial photo. Close up its 20 cm pixels are too coarse, and the cars
and shadows in it look wrong. There `city.frag` draws clean materials instead (`underfoot()`), and
`ground.webp` says which: red lawn, green gravel or soil, blue slabs, black asphalt or concrete.
`tools/ground.py` derives this map from the photo and cuts out everything the engine builds.
Large pale areas far from houses count as fields. They are marked as loose ground, and `city.frag`
gives them the colours of the photo.
It can mistake one surface for another, mostly below trees. Run it again when roads or houses change.

`grass.vert` spreads blades over the lawns near the camera. Trees within 70 m get finer foliage.
Bushes, dustbins, clothes lines, garden tables, weeds, cracks and daisies are invented.

## What is loaded when

The page never loads the whole town in detail. Every tile has three versions:

| Version | Contents | Size | Loaded |
|---|---|---|---|
| Ground | Surveyed ground in 8 × 8 average colours of the photo | part of `heights.bin` and `tiles.json` | for all tiles, before the first picture |
| Distant | Walls and roofs, trees, light of the street lamps (`tiles/*.far.bin`), photo of 275 × 275 pixels with the roads painted on it (`tiles/far_*.webp`) | 4 to 199 KB, 41 KB on average over the town | for all tiles, those near the centre first |
| Detail | Everything else: `tiles/*.bin`, photo, ground map, timetable | 0.7 to 2.6 MB | near the camera only |

1. The first picture shows the centre in detail. If that takes longer than four seconds, it starts with the ground.
2. The distant versions of all other tiles follow. Then the camera steps back to show the whole map.
3. A tile gets its detail when a pixel covers less than one metre of it, the nearest tiles first. At most 16 tiles have it at
   a time, 9 on touch screens. Beyond 1.25 m per pixel, or when others need the room, it is removed from memory.
   During a flight only the place where it ends is loaded, not what lies on the way.
4. One version dissolves into the next within 0.7 seconds. With reduced motion it is replaced at once.

A download that fails, or from which nothing arrives for 20 seconds, is tried again after 2, 4, 8 and then every 30 seconds.
Files that did arrive are kept. Until then the tile keeps the version it has, so the ground never has a hole.

The first view loads the program, figures, textures, centre and distant tiles.
For the estimates from 83 tiles on, each response was counted at the smaller of its original and gzip sizes.

| Map | First view, compressed | Earlier builds |
|---|---|---|
| 9 tiles | 4.8 MB | 13.6 MB |
| 30 tiles | 5.6 MB | |
| 51 tiles | 6.2 MB | |
| 83 tiles with Stein | 7.8 MB (12.0 MB uncompressed) | |
| 142 tiles with Gelting and Buchberg | 9.0 MB (13.9 MB uncompressed) | |
| 96 tiles, trial with the survey of the whole town | 4.86 MB | about 100 MB |

Building a tile happens in a worker (`host/worker.js`) and never holds up a frame. Photos and meshes go to the
graphics card in pieces of at most 3 MB per frame. Lamp light is baked per tile, with 512 cells along each side, and once
for the whole map at a quarter of that. The grid of roof heights, which keeps the camera out of the houses, covers nine tiles around it.

Cars and people exist only on tiles with detail. They fade out before a pixel covers a metre. On a road that leads to
a tile whose detail is still on its way, they fade over the last 25 metres.

`document.body` tells outside checks how far things are: `data-tiles` is the number of tiles on screen, set once all have
been tried, `data-detail` how many have their detail, and `data-loading` is 0 when nothing more is coming for the present view.

`host/levels.js` holds these limits.

## Detail and distance

What counts is how many metres one pixel covers. `host/levels.js` holds the limits:

| Distance | What is drawn |
|---|---|
| Near | Everything |
| A pixel covers 0.2 to 0.4 m | Smoke goes first, then the birds |
| Middle, a pixel covers 0.4 m | Buildings, roofs, chimneys, lamps, simpler trees, cars and people, photo at half size. No bushes, bicycles, fruit or parts thinner than 20 cm |
| A pixel covers 0.6 m | Trees as closed crowns without single leaves. Cars and people fade out until it covers 1 m |
| Far, a pixel covers 1 m | The distant version: plain building blocks and trees on a small photo |
| A pixel covers 2 m | Tree crowns with half the triangles |
| A pixel covers 8 m | No more trees, only those in the photo |

`sorted()` in `engine.blood` puts the triangles of a tile in this order, so a distant tile draws
only the beginning of its mesh. Nothing switches at once: parts dissolve pixel by pixel over a range
of distances (`dissolve()` in `light.glsl`). Trees, cars and people take turns, one copy after another.
A larger photo is loaded onto the graphics card before it is needed and removed when it is not. Only the nearest nine tiles
have it, four on touch screens.

## Shared numbers

`names.json` holds the numbers that several languages use: the tile size and list, levelled areas, surface
materials, survey records, meshes that are drawn many times (`forms`), street furniture and the signal plan. `names.py` turns it into `engine/names.blood`,
`names.glsl` and `host/names.js`. `crop.py` and the tools read it directly. A material called
`fence` is `MAT_FENCE` in Blood and GLSL, a record `tree` is `REC_TREE`, or `R.tree` in Python, and a form `spruce`
is `FORM_SPRUCE` in Blood and `FORMS.spruce` in the host.

To add a material, give it a free number in `names.json`, use it in the engine and describe
its look in `city.frag`.

`geometry.test.mjs` compares everything the engine generates with `geometry.snapshot.json`. It
fails when the model changes, when a surface has a number without a name and when a name is
not used. After an intended change run `node geometry.test.mjs --update` and commit the snapshot.
Shaders are not covered: compare the screenshots of `smoke.mjs`.

Roads and traffic rules © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under ODbL. Ground heights, buildings and tree survey derived from
[Bayerische Vermessungsverwaltung](https://geodaten.bayern.de/opengeodata/),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Data cropped,
reprojected to local coordinates, simplified and styled for this simulation.

## Exploring Karl-Lederer-Platz

The market runs as a staged scene in every
lighting preset, including a fictional night version with festoon lights. The
[city's market notice](https://www.geretsried.de/de/news/gruener-markt-in-geretsried---ab-november-2020-zurueck-auf-dem-karl-lederer-platz--4603)
describes the actual Tuesday morning market. The twelve stalls and 58 animated
visitors are invented. The [city's fountain announcement](https://www.geretsried.de/de/news/die-neue-mitte-waechst-weiter-brunnen-fuer-den-karl-lederer-platz-6408)
describes five granite elements. The [December 2020 bulletin, p. 3](https://www.geretsried.de/user_uploads/de/rathaus/veroeffentlichungen/stadtblatt-geretsriederleben/stadtblatt-2020_12.pdf#page=3)
describes how the three water carriers are arranged. Their geometry and positions
are approximate. The [Rathaus reference photograph](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/rathaus-umbau-in-geretsried-mehr-arbeitsplaetze-und-ein-modernes-arbeitsumfeld-93660492.html)
informed the custom tower drawing and shutters. The clock advances one simulated minute every two seconds from the selected lighting preset.

The aerial ground and roof textures of all tiles are 440 m crops of
[Bavarian DOP20](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dop20rgb),
© Bayerische Vermessungsverwaltung, CC BY 4.0, 20 cm per pixel, converted to JPEG and
relit in the shader. Shadows and vehicles in the photograph can be visible underneath
the simulated scene.

## Photo materials

These files are prepared once and committed. Rebuilding them needs Blender, NumPy and
Pillow. The normal build does not.

| File | Made by | Source |
|---|---|---|
| `aerial.jpg` | `tools/materials.py` | DOP20 tile [32684_5305](https://download1.bayernwolke.de/a/dop20/data/32684_5305.tif) as `town20.tif` |
| `tiles/*.jpg` | `tools/tile.py` | DOP20 from the [map service](https://geoservices.bayern.de/od/wms/dop/v1/dop20) of the Bayerische Vermessungsverwaltung, read on 25–27 December 2026 |
| `src/data/towns/geretsried-woods.json` | `tools/woods.py` | Trees beyond the survey, derived from the DOP20 photos |
| `tiles/far_*.webp` | `tools/far.py` | The DOP20 photos at an eighth of their size, with roads and paths painted on them |
| `ground.webp`, `tiles/ground_*.webp` | `tools/ground.py` | Derived from the DOP20 photos and the engine's own mesh |
| `materials.jpg` | `tools/materials.py` | Poly Haven clean_asphalt, leafy_grass, ceramic_roof_01, painted_plaster_wall, concrete_floor_worn_001, rectangular_paving (CC0), in `tex/` |
| `sky.jpg` | `tools/materials.py` | Poly Haven kloofendal_48d_partly_cloudy_puresky (CC0), in `sky/` |
| `leaves.webp` | `tools/leaves.py`, then `tools/materials.py` | Poly Haven tree_small_02 and fir_tree_01 (CC0), in `mod/` |
| `verkehr.svg` | `tools/verkehr.py` | Own drawings of German traffic signs |
| `people.bin` | `tools/people.py` | [MakeHuman](https://github.com/makehumancommunity/makehuman) body, rig and shape targets (CC0) |

The walk uses standard joint angles, and riders reach for pedals and handlebars. No
person was recorded. Faces,
clothes, car bodies, number plates, tree species, interiors and the horizon with the
Alps are invented. The cars are generic and do not copy a manufacturer's model.

## References for the square

The tower and roof follow the survey. The façade bays, arches, vents, gutters,
planters, bicycle racks, lamps and water channel are hand-modelled approximations.
Visual references include September 2023 Street View at
[8 Karl-Lederer-Platz](https://www.google.com/maps/@?api=1&map_action=pano&pano=4MYqDA-I8mL2zLtrR9zNhA&heading=300&pitch=3)
and [2 Graslitzer Straße](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.8745185,11.4655046&heading=267&pitch=4).
The [view towards the square](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87430,11.46533&heading=42&pitch=4)
informed the glass-fronted blocks. The adjoining streets and façades remain
simplified. No Street View pixels are bundled or fetched by the application.

## Market

The market is a simulation. The German signs, vendors, produce and awnings
illustrate the market and do not identify actual traders.

## B11 junction

[Fly to the B11 junction](https://alexanderop.github.io/geretsried-blood/#junction).
Cars brake, queue and pull away with the lights. Left turns from the B11 have their
own green arrow. Cars entering and leaving the square use the underground car park ramp.

What comes from data, read from OpenStreetMap on 25 December 2026:

- the [signals at the junction](https://www.openstreetmap.org/node/586017) and the three
  flashing beacons on Egerlandstraße
- turn lanes, one-way streets, speed limits and the banned right turn onto the B11
- the stop and give-way signs, marked crossings, bus stops, pedestrian and shared streets

Stop lines, lane lines, arrows and islands are traced from the DOP40 aerial above.

The masts follow Street View images of
[August 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87388,11.46478&heading=75&pitch=-4):
arched steel masts on both B11 approaches and over the exit from the square. The
triangular island is built as in the state building office plan printed in the town's
[traffic statement of 20 May 2019](https://www.geretsried.de/user_uploads/de/bauen-verkehr-umwelt/bauleitplanung/bebauungsplaene/bp-115.8/verkehrliche_stellungnahme_ausfahrt_klp_1-0.pdf),
which newer satellite images show completed. Lane lines still come from DOP20.

What is invented: the 60 second signal plan, vehicle types, the exact position of most
sign posts and the text on the direction boards and street name plates.
Signs were placed where a mapped rule implies one and do not record a site survey.
They are simplified drawings of the German StVO designs. Do not use them for navigation.

## References for realism

- Traffic volume: the town's [mobility plan](https://www.geretsried.de/user_uploads/de/bauen-verkehr-umwelt/verkehr/mobiliaetskonzept/Mobilitaetskonzept%20Stadt%20Geretsried.pdf)
  reports about 37,000 vehicles a day on the B11, counted in September 2019. That is
  roughly 26 per minute on average. The simulation sends 18 a minute through the
  junction, because a bus on the B11 leaves a gap in front of it. The report does not say where on the B11 the count took place.
- Buildings: photographs in the [2025 development study](https://www.geretsried.de/user_uploads/de/bauen-verkehr-umwelt/stadtentwicklung/Integriertes-staedtebauliches-Entwicklungskonzept/Integriertes-staedtebauliches-Entwicklungskonzept-mit-Vorbereitenden-Untersuchung-2025.pdf)
  (pp. 40, 54, 60, 64 and 80) informed the white parapet balconies of PulsG, the plaster
  colours, the concrete ramp walls and the disc-shaped street lamps. Other houses get a colour
  at random unless listed below.
- Rathaus: [photograph on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Geretsried-Gartenberg_Town-Hall_2007.jpg).
- Shops: names and positions from OpenStreetMap. Signs hang on the nearest wall of the
  right building, so an entrance can be on another side. Lettering is plain, without logos.
- Böhmwiese car park: rows from the aerial. Occupancy is invented.

The photographs and plans are references only. None are bundled.

## Foot and cycle paths

`src/data/towns/geretsried-paths.json` holds the foot and cycle paths, tracks and steps from
OpenStreetMap, read on 25–27 December 2026. `crop.py` turns them into strips of asphalt,
slabs or gravel. Underpasses are left out. Path widths are estimates.

The path beside the B11 follows a
[Street View image of September 2023](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87404,11.46440&heading=300&pitch=-5):
pale asphalt between grass strips, a clipped hedge and fence, guard rails on both sides
of the road and lamps behind the path. Where the rails end in the north is a guess. Slab pavements with granite kerbs follow
[Graslitzer Straße](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87505,11.46405&heading=235&pitch=-4).
These images are references only. No Google imagery is stored in this repository.

Pavements on other streets, chimney positions, the painted bicycles, hedge lengths and
all riders and walkers are invented.

## Details from Street View and satellite images

These were compared with Google Street View (September 2023) and Google's satellite images
on 26 December 2026. They were looked at only. No Google image, texture or coordinate file
is stored or loaded.

| Place | Followed from the images |
|---|---|
| [Egerlandstraße 64](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87541,11.46686&heading=35) | Aldi block with shifted loggias and green glass rails, canopy, water basin with stepping discs, bicycle hoops, tubs |
| [Same place, looking south-west](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87541,11.46686&heading=215) | Sparkasse in long bricks on black glass, C&A block with ribbon windows and green glass floor, pale aggregate paving with granite bands |
| [Egerlandstraße 74](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87582,11.46611&heading=300) | Gabled row with blue balconies, slate-grey traffic island |
| [Martin-Luther-Weg 2](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87414,11.46632&heading=330) | PulsG with its blank base, gallery and dark loggias |
| [Martin-Luther-Weg 7](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87369,11.46706&heading=60) | Beige panelled blocks with balconies, clipped hedges, hydrant |
| [Graslitzer Straße 12](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87524,11.46387&heading=30) | Panelled houses with a white bay, door and balcony, cars at the kerb |
| [Karl-Lederer-Platz](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.8741,11.46518&heading=20) | Rathaus windows on all sides, white plaster, pines by the B11 |

Roadway and walking area around Karl-Lederer-Platz follow the granite gutters visible in DOP20:
grey concrete between the gutters is for cars, the pale paving outside is for people. The
street from the crossing to Egerlandstraße is a pedestrian zone with cycling allowed
([OpenStreetMap](https://www.openstreetmap.org/way/566440192)). Concrete changes to asphalt
on Martin-Luther-Weg at the end of the yellow house. The gutters beside Egerlandstraße
and along the pedestrian zone are simplified to straight lines.

Measured or mapped: bins, bicycle stands, hydrants, bollards, letterbox, ticket machines,
granite blocks, the bronze gorilla and other street furniture from OpenStreetMap
(`geretsried-details.json`); parked cars, solar rows and the Rathaus dormers traced from DOP20.
Kerbside cars are moved up to a metre so that traffic can pass.

Invented or estimated: the block at Karl-Lederer-Platz 7 (outline from OpenStreetMap and the
satellite image, height and windows guessed), house doors, garage doors, canopies, which side
has balconies on some houses, garden hedges, fences, bushes and furniture (`tools/gardens.py` puts them where the
aerial is green), playground equipment, cafe tables and curtains.
