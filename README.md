# Geretsried Blood

[Explore Geretsried in 3D](https://alexanderop.github.io/geretsried-blood/)

Open **Geretsried.html** in a WebGL 2 browser. It contains the release Wasm, shaders,
district data and browser host. It works offline. For local development run `pnpm dev` and open
[the source version](http://127.0.0.1:14583/).

Drag or use arrows to orbit. Shift-drag to pan. Scroll, pinch or use +/- to zoom.
A two-finger gesture also pans. Reset restores the orbit. Pause freezes traffic and
the camera. Reduced motion starts paused. Day, dusk and night are artistic presets.

## What runs where

- Blood 0.0.19 compiled to freestanding Wasm generates static and moving triangle
  buffers, the ambient shade and streetlight texture, and both camera matrices.
- WebGL 2 renders the geometry with GLSL ES shaders, a cached 2048² directional
  shadow map and two scene draws per ordinary frame. Market walk redraws the shadow map for moving people. The JavaScript adapter owns
  DOM input, frame timing, data loading, GPU calls and the FPS counter.
- The model is a 440 m square centred near the Rathaus with flattened ground.
  Building shapes, road paths and tree positions are cropped from the parent map.
  The crop excludes buildings crossing the edge. Facades, colors, lights, vegetation
  styling and moving cars are illustrative. Cars follow independent road segments,
  without junction logic, collision avoidance or claims of real traffic.
- FPS counts submitted animation frames over roughly one second. It is refresh-rate
  limited and does not measure GPU time. Compare identical scenes and pixel sizes.

## Rebuild

The repository includes its own Geretsried town snapshot and place index in
`src/data/towns/`. No other checkout, network service or API key is needed
to run the bundled map. The initial data came from isartal-3d at 3b28d17.

Use Python 3, pnpm, Blood 0.0.19 and an LLVM-compatible wasm-ld (tested with
LLD 22.1.8). Set BLOOD_WASM_LD to the absolute linker path if needed.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm check
```

The check runs Blood tests, crops the district, compiles the engine, bundles the
offline file and visits all five camera presets at desktop and phone widths.
Run `pnpm test` to test the prebuilt HTML alone.

## Growing the map

Keep the district as the reference view. The town snapshot already covers the
rest of Geretsried. The aerial texture covers only the current square. Add new
areas as neighbouring tiles with their own imagery and shared world coordinates.
The existing district origin is 54 m east and 253 m north of the town origin.
The crop uses east and south as its horizontal axes.

- `crop.py` extracts the survey. It matches the Rathaus through its place ID.
- `engine/engine.blood` owns the camera, traffic, lighting and mesh generation.
- `engine/square.blood` owns the handmade details around Karl-Lederer-Platz.
- `city.frag`, `city.vert` and `tower.svg` define materials and the clock face.
- `host.js` connects the browser to the engine. Check its buffer limits and
  the shader bounds before increasing coverage.

Roads © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under ODbL. Buildings and tree survey derived from
[Bayerische Vermessungsverwaltung](https://geodaten.bayern.de/opengeodata/),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Data cropped,
reprojected to local coordinates, simplified and styled for this simulation.

## Exploring Karl-Lederer-Platz

Choose Rathaus or Grüner Markt for a guided camera move. Paused and reduced-motion
views cut directly to the destination. The market runs as a staged scene in every
lighting preset, including a fictional night version with festoon lights. The
[city's market notice](https://www.geretsried.de/de/news/gruener-markt-in-geretsried---ab-november-2020-zurueck-auf-dem-karl-lederer-platz--4603)
describes the actual Tuesday morning market. The twelve stalls and 58 animated
visitors are invented. The [city's fountain announcement](https://www.geretsried.de/de/news/die-neue-mitte-waechst-weiter-brunnen-fuer-den-karl-lederer-platz-6408)
describes five granite elements. The [December 2020 bulletin, p. 3](https://www.geretsried.de/user_uploads/de/rathaus/veroeffentlichungen/stadtblatt-geretsriederleben/stadtblatt-2020_12.pdf#page=3)
describes how the three water carriers are arranged. Their geometry and positions
are approximate. The [Rathaus reference photograph](https://www.merkur.de/lokales/wolfratshausen/geretsried-ort46843/rathaus-umbau-in-geretsried-mehr-arbeitsplaetze-und-ein-modernes-arbeitsumfeld-93660492.html)
informed the custom tower drawing and shutters. The clock advances one simulated minute every two seconds from the selected lighting preset.

The aerial ground and roof texture is a 440 m crop of
[Bavarian DOP40](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dop40),
© Bayerische Vermessungsverwaltung, CC BY 4.0, converted to JPEG and color graded
in the shader. Shadows and vehicles in the photograph can be visible underneath
the simulated scene. To regenerate the texture on macOS, download
[tile 32684_5305](https://download1.bayernwolke.de/a/dop40/data/32684_5305.tif)
as town.tif and run the following command before bundling.

```sh
sips -s format jpeg -s formatOptions 91 --cropToHeightWidth 1100 1100 \
  --cropOffset 1242 235 town.tif --out aerial.jpg
```

## Street-level reference

Open [Street level](https://alexanderop.github.io/geretsried-blood/#street)
for a perspective view of the Rathaus from the square. Drag or use arrow keys to
look around, scroll or pinch to zoom. This is a fixed viewpoint in the simulated
scene. Return to District for the aerial orbit.

The tower and roof follow the survey. The façade bays, arches, vents, gutters,
planters, bicycle racks, lamps and water channel are hand-modelled approximations.
Visual references include September 2023 Street View at
[8 Karl-Lederer-Platz](https://www.google.com/maps/@?api=1&map_action=pano&pano=4MYqDA-I8mL2zLtrR9zNhA&heading=300&pitch=3)
and [2 Graslitzer Straße](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.8745185,11.4655046&heading=267&pitch=4).
The [view towards the square](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=47.87430,11.46533&heading=42&pitch=4)
informed the glass-fronted blocks. The adjoining streets and façades remain
simplified. No Street View pixels are bundled or fetched by the application.

## Market walk

[Walk through the Grüner Markt](https://alexanderop.github.io/geretsried-blood/#market).
The camera travels 31 metres along the aisle and turns towards a stall. Drag
to look around or scroll to zoom. Moving the slider pauses the scene. Press Play
to continue, or select Market walk again to return to the first stall.

The market is a simulation. The German signs, vendors, produce and awnings
illustrate the market and do not identify actual traders. The camera path and
shoppers use separate lanes. The route runs once per selection. The shoppers
continue walking after the camera reaches the last stall.
