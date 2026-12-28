---
name: make-realistic
description: Rebuild one part of the Geretsried model so that it looks and works like the real place. Collects reference photos, aerial images and map data, traces the layout, builds the fronts, signs, ground and street furniture, and simulates what people and cars do there. Use when the user says "make this part more realistic", "this doesn't look like the real place", "mach das realistischer", "das sieht nicht echt aus", or names a street, square, shop or district that should match reality.
---

# Make a place realistic

The result is a place that someone who lives there recognises, with cars and people that behave as they do there.
Am Stern is the worked example. Read these before building, they show every step below:
`src/data/towns/geretsried-stern.json` (traced layout), `survey/stern.py` (clearing, bays, signs), `engine/stern.blood`
(fronts, ground, furniture), `traffic/shops.mjs` (visits), and the section "Am Stern" in `README.md`.

Do the whole job without check-ins. Ask only if two places fit the name. Names are often dictated: "Amstein" was Am Stern.
Do not commit or push unless asked.

`P` below stands for `uv run --with pillow python .agents/skills/make-realistic/scripts/place.py`.
Keep downloads and screenshots in a scratch folder outside the repository. No photo is ever committed.

## 1. Find it and look at it

1. `git status`. Read `README.md` and `AGENTS.md`.
2. `P find "am stern"` prints matching streets and places with x, z and tile. All coordinates are metres east and south of the Rathaus square.
3. Take screenshots of the present state with `look.mjs` (see step 6), from above and from eye level. They are the "before".

## 2. Collect references

Get all of these. A front that nobody has looked at is a guess.

| What | How | Gives |
|---|---|---|
| Aerial photo | `P aerial X Z SIZE out.png` | Rows, lanes, hedges, trees, roofs |
| Map data | `P osm X Z RADIUS` | Shops with positions, driveways, gates, opening hours |
| Surveyed walls | `P walls X Z RADIUS` | Building numbers, wall lines, heights |
| Street View | `scripts/streetview.sh out.png X,Z HEADING PITCH FOV` | Fronts, signs, posts, colours |
| Apple Look Around | `scripts/lookaround.sh FOLDER X,Z` | A full turn from one spot, another year than Street View, small streets too |
| Mapillary, Panoramax | mapillary.com/app, api.panoramax.xyz/api/search?bbox=west,south,east,north | Free pictures. In Geretsried Mapillary has only the larger streets, Panoramax nothing (December 2026) |
| Web | Search the shop pages, local news, charging station and city sites for photos | Entrances, names, dates |

- Street View opens a visible browser window, because a headless one stays black. Turn towards every front, then zoom in (FOV 25 to 40) on each sign. Note the month of the pictures. If it asks for cookies, refuse them.
- A single house number: the labels in Street View are only interpolated and can name the house across the street. Search the address on Google Maps, convert its coordinates, and compare with the odd and even numbers around it.
- Yards that Street View cannot reach: brighten the shadows of the aerial, and compare the satellite view of Google Maps, which has other shadows and prints the house numbers on the roofs. What somebody who lives there says counts more than a map that lacks it. Say which shapes you saw and what you took them for.
- Homes: show the building, never who lives there. No names from bells or letter boxes.
- Look at every picture yourself. List per building: storeys, what is recessed, colours, sign texts, door position, what stands in front.
- Do not work around a site that refuses access. Use another source and say what is missing.

## 3. Trace the layout

1. Choose a frame: an origin on a front and the angle of that front. `d` runs along it, `s` away from it. Put x, z and angle in `names.json` and add the name to `sites` in `names.py`.
2. `P frame X Z ANGLE D0 D1 S0 S1 out.png` gives the aerial squared up to it, with a metre grid. Read positions from it. A dark dot far from its post is the shadow of a lamp, not the lamp.
3. Write the layout as data in `src/data/towns/geretsried-<place>.json`: rows, lanes, doors, trees, hedges, signs. Connect lanes to the street nodes of `geretsried-roads.json`.

## 4. Build it

- Clear first. Trees, gardens, balconies, doors and drives that the general rules put there must go, and so must canopies that the survey took for houses.
- Replace a surveyed wall where the real front is recessed (arcade, gallery, shop window), with `open` in the layout. It then stays in the distant version only. Look at the place from 2600 m as well, there must be no hole. Never paint depth on a flat wall.
- Geometry belongs in `engine/<place>.blood`, new surfaces in `city.frag`, shared numbers in `names.json` only.
- Reuse `boxed`, `glazing`, `galleries`, `trolley_house`, `floodlight`, `planted`, `hoop`, `street_item` and the sign styles. Make a function public before you copy it.
- Many similar houses: one line each in `ROWS` of `survey/rows.py` gives doors, windows, balconies and colours. Build by hand only what is unique.
- Signs are own drawings with the real words and colours. No copied logos.
- Doors are real openings, so that people can walk through them.
- A pattern along a wall needs the exact direction of that wall: extend `turned` in `city.frag`. Directions from derivatives look like sand.
- Not every street has slab pavements. See `at_flats` for one with only a gutter, and `lawn` in `geretsried-koenigsberger.json` for grass that the photo makes look like gravel.
- Vertical things must not use a ground material (`lying` in `relief.test.mjs`).

## 5. Make it work like the real place

Ask what people do there and how they arrive: park, shop, wait for a bus, sit at a café, drop off children, load a van.
Build the complete routine, not a pose. At Am Stern: turn in, park, fetch a trolley, enter, come back with the goods, load, return the trolley, leave.

- Cars and walkers go through the planner in `traffic/`, so that nobody collides. Staged groups go in `engine/life.blood` or beside the place, as in `shop_life`.
- Plan irregular visits before the traffic of the town and check every repeated drive against them. Plan the walks after all cars.
- People keep to the edge of a lane and cross it straight. Otherwise they never find a gap.
- If too few journeys succeed, count the reasons for each failure before changing numbers.
- Extend the tests: nobody appears or vanishes in the open, walks through things or is run over.

## 6. Compare and correct

`node .agents/skills/make-realistic/scripts/look.mjs OUT '[["street",-1,X,Z,3,HEADING,PITCH,DISTANCE]]' [WIDTH] [HASH] [MODE]`

The second number is the second of the simulation, -1 for the present one. MODE is 0 day, 1 dusk, 2 night.
With heading 0 the camera stands in the south, with 1.57 in the east. `P sheet out.png a.png b.png ...` joins pictures.

1. Put each view beside its reference photo and write down every difference. Fix the largest, then look again. Expect at least three rounds.
2. Follow one person or car through the whole routine, with a picture for each stage.
3. Check day, dusk and night, and widths 1440 and 390. Lamps must light the ground.

## 7. Finish

1. Give the place a view in `VIEWS` of `places.py` (50 m or more away) and a `#life=` link in `host/panel.js` if something happens there.
2. Rerun `tools/ground.py COLUMN ROW` (with pillow, numpy and scipy) when the paving changed.
3. `README.md`: what is traced, what was seen and when, what is estimated, what is simulated, with links to the sources.
4. `sh build.sh` first, then `node geometry.test.mjs --update` (it compares with the distant version that the build makes), then `pnpm check`. It takes about three minutes, and six if the traffic has to be planned again: run it once, in the background. Until then use `pnpm quick COLUMN,ROW --accept`. All of it has to pass. Report failures as they are.
5. Tell the user the link to open, what matches now, and what is still a guess.

If the tools fail: Blood is in `~/.blood/bin`. `build.sh` finds a linker that works.
