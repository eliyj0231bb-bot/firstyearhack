# City viewer — 2 km around KCL Strand

A browser game and 3D sightseeing viewer covering the real streets within 2 km of King's College London's Strand campus. Both use the same Three.js city and run without a build step.

## Run it

Run `npm start` from the repository root and open <http://localhost:8080>.

### Windows desktop edition

Run `dist/Strand-City-Viewer-x64.exe` to play in a dedicated window. The portable EXE bundles the browser engine, game files and rendering libraries. It starts its own server on port 18180 and stops it when the game window closes. Desktop saves are stored in the app profile. To use the phone controllers, connect both devices to the same LAN and allow the desktop app through the Windows private-network firewall if prompted.

Build the portable EXE from the repository root:

```sh
npm --prefix desktop ci
npm --prefix desktop run build:win
```

### Test in the browser, then package

The web and desktop editions share the same game source. Keep `city-viewer`:
the EXE build copies it and bundles Electron and the rendering libraries.
Use Node.js 22 or later and install the pinned desktop dependencies once with
`npm --prefix desktop ci`. For normal development run:

```sh
npm test
npm run test:browser
```

The browser check uses installed Edge, Chrome or Chromium, an isolated temporary
profile and a loopback server with the local Three.js dependency. Set `CITY_BROWSER`
to the browser executable path if automatic detection fails. It tests the actual
Waterloo scene: automatic cruise, a real W key event followed by more than 80 m of
driving past the finish, three vehicle sizes entering and leaving both ends, bridge
collisions, ghost-road fading and reversing away from a blocked exit. Physics steps
use a fixed timestep so rendering speed does not determine the driving-test timeout.
It saves a rendered screenshot in the printed temporary profile directory. This
focused regression does not replace manual checks of all modes, phones or controls.

After the checks pass, run `npm --prefix desktop run build:win` once for the release.
Desktop-specific changes also need a short check of that EXE's startup, bundled
offline assets, saved-game persistence, mouse capture and shutdown. A browser pass
alone cannot verify these Electron features. Restricted execution environments may
still request permission to start a browser or access its local test service; using
the web workflow reduces repeated game-EXE launches without changing permissions.

On Windows, double-click `start-game.cmd` in the repository root to start the server and open the game automatically. Keep its console window open while playing. Opening `index.html` directly with a `file://` address cannot run the game's ES modules; that page shows launcher instructions instead of a loading bar.

The opening cover stays visible while the shared map loads. Once it is ready, the main menu offers **Street Missions** and **Sightseeing**. Choosing a mode starts its population and player systems using the already loaded map. Street Missions opens at the Strand car and includes deliveries, police pursuits, time travel and local split screen. Sightseeing opens in Orbit mode and includes Walk, Fly and traffic driving, including bicycles.

Press **Esc** or click **Menu** to pause. The pause menu offers Resume, Settings, Main menu and Exit game. Settings contains the shortcuts, language, time and display controls. Sightseeing also has Places and View controls there. Exit stops the current session and shows the exit screen in a normal browser tab.

**Shortcuts:** in Esc → Settings → Shortcuts, click a binding and press its replacement. Conflicts are rejected, Esc cancels capture, and Reset shortcuts restores defaults. Bindings apply to movement, gameplay actions and P2, and persist in this browser. Esc always opens the pause menu.

Choose **Street Missions** to see New game, any saved run with its date and progress, and Resume when a Street session is already open. Resume returns to the same world immediately. New game starts a fresh Street run, and loading a saved run skips the intro. Sightseeing keeps its own launcher entry and save. Both the launcher and the Esc menu offer **Delete saved game** with confirmation. Deleting the active session's save keeps the session open and disables autosaving for it until you choose Save game again. Returning to the launcher pauses the world while keeping phone pairing alive. Saves belong to the current browser and origin (use the same address and port).

The first visit needs internet access for Three.js and the QR code library on jsDelivr. Menus default to English on each visit. The **中文** button in the launcher and Settings switches the language for the current visit, and `?lang=zh` explicitly opens in Chinese.

## Controls

| Key | Mode | |
|---|---|---|
| 1 | Orbit | left drag rotate · right drag pan · wheel zoom · WASD move · Q/E turn |
| 2 | Walk | click to lock the mouse · WASD walk · Shift jog · Space jump |
| 3 | Fly | WASD move · Space/E up · C/Q down · Shift faster · wheel speed |
| 4 | Drive or ride the nearest available vehicle | W cruise · Left Shift accelerate · S brake or reverse · A/D steer · Space drift or brake on a bicycle · X handbrake · V change vehicle · C chase/first-person camera · R back on the road |
| 5 | Street vehicle | Enter the selected nearby vehicle · W cruise · Left Shift accelerate · S brake or reverse · A/D steer · Space drift or brake on a bicycle · X handbrake · V chase/overhead |
| F | Street vehicle interaction | Get out, or enter the selected accessible vehicle within 6 m of its body |
| G / H or mouse wheel | Street vehicle selection | Previous / next nearby vehicle while on foot |
| J | Street item | Use the equipped item (P1) |

In single-viewport driving, click the game view to lock the mouse, then move it to look around. The third-person chase camera follows close behind the vehicle and eases back toward its heading after about 1.25 seconds of mouse inactivity. Press Y to toggle steering assist. It starts off. When enabled, hold W to steer toward the recent mouse view. A/D takes priority. Esc releases the mouse and opens Pause. Hold the left mouse button and drag if the browser prevents locking.

Holding W builds up to a steady 36 km/h in a car or about 16 km/h on a bicycle. Hold Left Shift to accelerate past cruise speed. If you release Left Shift while holding W, the vehicle slows smoothly to the cruise speed.

Regular steering is limited more at higher speeds and on longer vehicles. Hold Space with a steering key while driving a car forward above about 13 km/h to drift with less grip and a faster turn. Use X for the handbrake. On a bicycle, Space brakes. P2 holds Right Shift with the arrow keys to drift.

On foot with keyboard and mouse in third person, W/S moves forward and back, A/D turns the player, and the mouse orbits the close camera. Y toggles steering assist. With assist enabled, holding W walks toward the recent mouse view. A/D takes priority. The camera eases back behind the player when the mouse rests. Use the bracket keys to adjust the follow distance or V to change perspective.

### Sightseeing routes

The route editor is open when Sightseeing starts. Choose **Walk to edit** to record ground points or **Fly to edit** for aerial points. Press **M** to record your position in either mode. In flight, **H** switches avatar visibility. The point list supports numeric edits, ordering, and removal. Select one of three long routes and press **Load route** to generate it: **Thames skyline** (about 3.3 km, Westminster to the City), **Historic Strand** (about 3.5 km, Piccadilly through the Strand to the City), or **London grand tour** (about 6.8 km, Bloomsbury via St Paul's, the Eye and Westminster to Lambeth). Each preset's ground endpoints are separated by at least two thirds of the 4 km map diameter after road snapping. The former short Waterloo sample is no longer offered. Your saved custom draft remains available until you load a preset or clear it. Important shortcut hints appear by default. They can be turned off in **Esc → Settings → Shortcuts**.

**Generate road** builds a translucent two-lane road and saves it separately from draft point edits. It stays visible while exploring and grows fainter as you move away. Ground lights mark the approaches and any parts of the route that follow existing roads. Drive through either ground entrance to join the route, then continue onto ordinary roads at the other end. You can also steer off a level side where there is space. Your current vehicle and speed carry through both transitions. The drive panel replaces the editor while you're on the route.

The starting and finishing points snap to the map surface. Intermediate points retain their height where the road has clearance. The later section rises where the road crosses itself, and ramps lift the road over buildings. **Drive route** starts at the first point, and **Auto cruise** follows the current direction until the next endpoint. Driving input takes over from automatic cruise. On raised sections, side-wall contact briefly reduces speed and turns the car back toward the road. The Sightseeing save includes the active route and distance traveled.

Click the **Start** or **Finish** label in the scene, or use the matching buttons in the route panel or Settings to jump there. The editor jumps above the selected point in Fly. While driving, the car jumps to the endpoint and stops.

Hold **Left Alt** to temporarily free a locked mouse while the game keeps running. Release the key to resume mouse look. The shortcut is editable in **Esc → Settings → Shortcuts**.

In Street Missions, the 1997 boot and opening swoop end at the orange Strand car. Press a key to skip the intro or open `?skipIntro=1`. Press B or use the split-screen toggle in Settings for two cars. P1 uses WASD, and P2 uses the arrow keys with Right Ctrl for the handbrake. Entering Walk ends the two-car session. In Sightseeing Walk, V switches between first and third person. Press A on a gamepad or select **Add bot** under Settings for up to four walking views.

While walking in Street Missions, nearby cars, taxis, vans, buses and bicycles appear in a small bubble beside the character. The range is 6 m from the vehicle's body; vehicles behind walls or outside the playable area are excluded. G/H and the mouse wheel choose a candidate, and F enters it. The range is checked again on entry, so moving traffic cannot be selected from far away. F gets out into a clear space beside the vehicle. Previously used vehicles stay parked and can be entered again. The selected model, paint and parked vehicles are included in the Street save. These desktop shortcuts remain editable in Settings; phone controls are unchanged.

The playable cyclist uses the protagonist's model, with hands posed to the steering bar and feet posed to the pedals. See the [character, vehicle and street study](assets/reference/README.md) for the visual reference.

Deliveries take place within 750 m of KCL. Reach the orange pickup marker, then the blue drop-off before time expires. Either driver can complete a delivery. Up to three patrol cars chase the drivers along the streets. Use the red phone box with E (Enter for P2), or press R in the Strand car or on foot, to travel between 2026 and 1997.

In Street Missions, open **Esc → Settings → Phone controllers**, or press **P**. Put both phones on the same Wi-Fi as the computer. Scan the **P1** code on one phone and the **P2** code on the other. Each phone controls its own car, and connecting P2 enables split screen. The controller's scanner and in-game feedback follow the paired player. Returning to the launcher keeps pairing alive; switching mode or exiting ends both connections.

The first mission is the Exam Paper Heist. Collect the papers at Bush House, lose the patrol, and deliver them to Somerset House. Dispatch gives spoken directions at each stage. Open `?demo=1` to show phone settings after the intro. Press K for a spoken incident report. The report can use Snowflake when configured and has a local fallback.

T runs/pauses time, U hides the UI, and clicking the minimap moves you there.

Teal dots on the minimap mark shared bicycle stations. Select a station in Orbit or Walk mode, then enter Drive near an available bicycle to ride it. Switch back to Walk to dismount. A shared bicycle docks in a free slot when you dismount within about three metres of one.

**Look:** the default "London mood" is a low overcast sky, silver haze, soft shadows, rain-wet roads and pavements with puddles that reflect the sky, light drizzle (toggle "Drizzle"), and a muted cool colour grade that keeps reds (buses, phone boxes, post boxes) vivid. At night the clouds glow sodium-brown and shopfronts light up. Switch to "Natural" in the Display panel for a physical sky.

You can use `?play=street` or `?play=sightseeing` to bypass the main menu. Sightseeing accepts `?mode=walk|fly|drive`, `?car=cab|car|routemaster|van|bus|bike`, and `?at=51.5113,-0.1198`. Both modes accept `?time=21.5`, `?look=natural|london` and `?lang=zh|en`.

## What is real and what is generated

- **Real (OpenStreetMap):** street layout and names, one-way streets, bus lanes, building footprints and heights/storeys where tagged, the Thames, bridges, rail viaducts, parks, street trees, and the positions of traffic lights, crossings, bus stops, phone boxes, post boxes, benches and Tube entrances.
- **Modelled geometry** includes facades for terraces, warehouses, Art Deco and finned curtain walls, along with mansard, gabled and hipped roofs. Original map footprints guide the building geometry, with heights estimated where OSM has none. Traffic includes hatchbacks, saloons, estate cars, taxis, vans, two styles of double-decker and bicycles. Seven pedestrian profiles vary by age, clothing, build and walking pace.
- **Photographed materials** cover asphalt, paving, masonry, sloped roof tiles, timber, grass, bark and denim. Normal maps add small-scale relief as the light moves. A real London HDR panorama supplies daytime reflections on paint, chrome and glass. The images ship with the game. [Asset credits and jacket texture prompt](assets/surfaces/README.md)
- **Close character art** uses textured faces, separate eyes, articulated hands and skin-deformed clothing. Players keep the detailed rig while walking and cycling. Nearby pedestrians enter the detailed level at 11 m and leave it at 14 m. At most twelve pedestrians and three ambient riders use the detailed rigs. Distant pedestrians use the instanced crowd. [Character asset credits](assets/characters/README.md)

The Places menu frames the detailed landmark models. Elizabeth Tower's four dials follow the viewer clock, and Somerset House's courtyard fountains animate in close views. Architectural references include [UK Parliament](https://virtualtours-assets.parliament.uk/elizabeth-tower/index.html), [St Paul's Cathedral](https://www.stpauls.co.uk/wren-office-drawings), [Somerset House](https://www.somersethouse.org.uk/venue-hire/our-spaces/the-edmond-j-safra-fountain-court), and the Historic England listings for [Bush House](https://historicengland.org.uk/listing/the-list/list-entry/1066492) and the [Royal Courts of Justice](https://historicengland.org.uk/listing/the-list/list-entry/1264258).

## Collisions and modding

Building walls (from the OSM footprints), Thames embankments, bridge parapets and railway viaduct walls are stored as line segments. Trees, posts, docks, street furniture and viaduct piers use circles. Walking, driving and cycling use the same collision world. Each car, bus and bicycle has a footprint that turns with it. The player and AI traffic check the full motion to the next position against those footprints and static obstacles. Traffic follows the road network on the left and yields to red lights and occupied space.

Pedestrians have circular footprints. A player or vehicle can push them sideways into clear space. If neither side is clear, the mover stops at contact. After a brief stumble, pedestrians walk back to their routes once the way is clear. Bicycle crashes slow the rider without raising the Street Missions wanted level. Ambient vehicles are recycled only when both the old and new positions are outside every active camera and away from the players. Walking and driving share the road surface height. Kerbs are chamfered and lowered near marked crossings, and both bus designs have dual rear tyres.

Run all regression tests from the repository root with `npm test`. The suite covers game and controller script parsing, collision, pairing, saves, shortcuts, nearby vehicles and the solo driving camera.

A racing or game mod can use the world through `window.CityWorld`. It is available after the page fires the `cityworld-ready` event. Coordinates are metres, with x pointing east and z pointing south from the Strand campus.

```js
window.addEventListener('cityworld-ready', () => {
  const W = window.CityWorld;
  const start = W.latLonToWorld(51.5113, -0.1198);   // -> {x, z}
  W.spawnCar(start.x, start.z);                      // switch to Drive mode at that point
  const stop = W.onUpdate(dt => {                    // called every frame
    const hit = W.collideCircle(W.player.x, W.player.z, 1.0); // {x, z, hit, nx, nz, depth}
    if (hit.hit) console.log('bump!', hit.depth);
  });
});
```

| Member | What it does |
|---|---|
| `collideCircle(x, z, r)` | Push a circle out of all static solids; returns the corrected position and contact normal |
| `raycast(x0, z0, x1, z1)` | Distance to the first wall along a line (`Infinity` if clear) |
| `addCircle(x, z, r)` / `addSegment(ax, az, bx, bz)` | Add your own solid props or barriers (e.g. race track walls, cones) |
| `nearestRoad(x, z, maxDist)` | Closest road point, direction, width, name, type, one-way flag |
| `isWater(x, z)` / `isBuilding(x, z)` | Quick map tests (about 1 m resolution) |
| `traffic()` / `pedestrians()` | Current positions of vehicles and people, including vehicle type and pedestrian style |
| `bikeStations()` | Shared bicycle station locations, slots and availability |
| `player` | The driven car: `x, z, yaw, vx, vz, kind` |
| `spawnCar(x, z)`, `setMode(name)` | Place the player car / switch camera mode |
| `onUpdate(fn)` | Per-frame callback `fn(dt)`; returns a function that removes it |
| `scene`, `camera`, `renderer`, `THREE` | The underlying Three.js objects for adding your own meshes |

## Files

- `index.html` — the viewer
- `city-models.js` — vehicle, rider and pedestrian geometry
- `city-traffic.js` — vehicle footprints, collision queries and motion checks
- `city-landmarks.js` — landmark geometry and animations
- `city-data.js` — processed OSM data (~5.5 MB)
- `serve.js` — tiny static server
- `tools/` — scripts to rebuild `city-data.js`

## Rebuilding the data

```
node tools/fetch-osm.js
node tools/process-osm.js city-data.js tools/osm-raw/q1.json tools/osm-raw/q2.json tools/osm-raw/q3.json tools/osm-raw/q4.json tools/osm-raw/q5.json tools/osm-raw/q6.json tools/osm-raw/q7.json tools/osm-raw/q8.json
```

`fetch-osm.js` downloads about 60 MB from the public Overpass API (retrying across mirrors when busy) into `tools/osm-raw/`, which git ignores. The centre point and radius are set at the top of `process-osm.js`.

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
