# Model realism progress

Status: **real-photo refinement in progress (2026-11-25)**. Repository `eliyj0231bb-bot/firstyearhack`. Integration branch `city-viewer`.

## Goal and acceptance

Work toward 95% visual fidelity for the buildings, street features, vehicles and close characters in Strand Theft Auto. Compare each model against dated real-world images at matched street-level and oblique views. Include a close detail view when available. Score silhouette and proportions, material and colour, close-up detail, motion or scene placement, and render consistency from 0 to 5 each. A score of 23.75/25 represents the 95% target. Mark an item unverified when references are missing. Record evidence and gaps, including differences between the modern scene and 1997. The earlier 20/25 scores are baseline visual estimates. Gameplay, collisions and stable frame time remain separate pass criteria.

## Current checkpoint

- Stage 9 (2026-11-25) indexed 898 candidate images across 31 collections and used a Strand photograph and the Historic England listing to remodel the Royal Courts of Justice entrance. The portal has layered arches and granite shafts, paired doors, an open arcade, and a gable rose window. All 26 automated tests passed. An isolated Edge render compared the old and new portals. A Three.js geometry check confirmed three batched meshes, a visible recess behind the arcade and solid supports. See [London model references](city-viewer/assets/reference/README.md) for the sources. The rest of the courts facade, the full-scene appearance and the in-game realism score still need review.
- Stage 8 (2026-11-25) replaced close characters with licensed MakeHuman face, hair, eye, hand, shoe and clothing geometry. Seven face profiles include blink motion and separate outfits or accessories. One twelve-joint rig deforms the clothes for walking, jumping and cycling. Up to twelve pedestrians and three ambient cyclists use the detailed rig near a camera. Entry is at 11 m and exit is at 14 m. The main menu still loads the shared map first, and the close art loads after mode selection. The existing rig provides a fallback if the asset is unavailable. All 26 automated tests passed. Separate Edge runs verified the Street character and second player, crowded level selection and hysteresis, the detailed Sightseeing bicycle, and missing-art fallback. The rider grip target stayed within 6 mm and pedal contact stayed on its target across twelve sampled poses. A combined debug preview run lost the WebGL context during a navigation, which the isolated runs did not reproduce. The 95% visual target needs a defined comparison standard. [Asset source and rebuild instructions](city-viewer/assets/characters/README.md)
- Stage 7 (2026-11-25) added ten photographed albedo textures, four normal maps and a London street HDR panorama for daytime vehicle reflections. Included one ImageGen ripstop tile for the jackets. The bundled assets total about 4 MB and ship with both modes. Roof UVs run along the actual slopes, roofs with incompatible footprints use a flat surface, and kerbs are bevelled and lowered at crossings. Street vehicle roots and walking feet follow the road elevation. Vehicle shells have rounded shoulders and buses have dual rear tyres. The browser wheel check measured about 4 mm maximum sampled contact error, and the protagonist landed exactly on the sampled road height. All 24 automated tests passed. Edge verified both modes, daytime and night reflections, and startup with all new texture files unavailable. See [source photographs and prompt](city-viewer/assets/surfaces/README.md) for the material sources.
- Stage 6 (2026-11-25) added confirmed deletion for each mode from the launcher and pause menu. An active session stays open after deletion, and saving it again requires an explicit Save game action. Ambient traffic recycles outside all active camera frustums and away from players. Pedestrian footprints support sideways displacement and gradual recovery. Bicycle crashes still slow the rider without adding wanted stars. All 24 automated tests passed. Edge verified both save slots and cancellation, pushing while walking and driving, obstacle impacts in a car and on a bike, and 205 traffic relocations with no visible or near-player relocations in a two-camera scenario.
- Stage 5 (2026-11-25): added native mouse lock to solo driving in both modes. Esc pauses and releases it. Street split also releases it and keeps playing. The player bicycle reuses the walking protagonist's geometry and colours. The seated rig follows the actual steering and pedal transforms. Sampled hand contact stayed within 6 mm of the grip target and shoe contact stayed on the pedal. Built-in ImageGen produced the [visual reference](city-viewer/assets/reference/README.md) used for the rain jacket, bicycle basket, estate trim, inset sash windows, landmark stone and bench timber. Edge verified locked free look, recentering, W steering, Esc, riding in both modes and returning to the walking model. All 20 automated tests passed.
- Stage 1 (2026-11-25): Street Missions now opens a save screen with New game, a dated save card with mission count and money, and Resume for a paused Street world. Browser verification covered no-save startup, Back/Esc, save card visibility, instant resume using the same world instance, and loading after a full reload.
- Stage 2 (2026-11-25): added 60 traffic slots for saloons and estate cars with distinct bodies, paint palettes and handling. Rebuilt glazing as a shared surface with seals and merged contiguous strips. Refined lamps, police strobes, door seams, bus vents and bike hardware. Edge rendered eight close models with the same draw count per model as before and unchanged wheel contact, plus both new body styles in the live city. Save regression covers both new bodies.
- Stage 3 (2026-11-25): increased simulated pedestrians from 1,500 to 1,775 and added older women, teens and street workers. Added packs, scarves and helmets, refined eyes, cuffs and sleeve joints, and revised the crowd walk and shadow shader. The crowd stays instanced, uses a 38 m detail radius and is culled against all active cameras. Edge rendered all seven close variants and the protagonist with shadows.
- Stage 4 (2026-11-25): added four facade variants within the existing wall batches and modeled hipped and gabled roofs with sloped normals. Improved Elizabeth Tower, St Paul's, Bush House, Somerset House, the Royal Courts and the London Eye. Both eras use instanced Eye capsules in the modern view and the landmark is hidden in 1997. Refined street trees, benches and telephone kiosks, and fixed the round-prop collision cases at the exact centre and across cell boundaries. Reviewed updated landmark framing and live scene placement in Edge.
- Implemented an articulated protagonist with a muted jacket, facial detail, distinct shoes and sleeves, plus displacement-driven steps, knee and ankle bends, arm swing and a jump pose.
- Implemented solo mouse-drag driving views in Street and Sightseeing, steering assistance while the forward key is held, and smooth recentering after 1.25 seconds without mouse motion.
- All 20 `npm test` cases passed. Edge verified both modes, Street's new/load/resume routes, exact collision cases, new-vehicle selection and save, the landmark shortcuts, night lighting, and restoration of the era and split-screen settings. Driving camera and protagonist motion checks also passed on the previously pushed checkpoint.
## Cloud environment

Select the connected fork `eliyj0231bb-bot/firstyearhack` and start from `city-viewer`. A fresh checkout of the fork passed the 26-test suite before this stage. The current Windows session had GitHub access. Cloud startup and scheduling remain pending because this session had no available Cloud execution target or Cloud scheduling action.

The app uses Node.js 22 or 24 without npm runtime dependencies. Run `npm test` from the repository root. Start the server with `PORT=3000 npm start` in a Linux Cloud environment where port 3000 is available. Browser checks require Chromium with WebGL and access to `cdn.jsdelivr.net` for the pinned Three.js and QR code modules. Verify HTTP 200 for the launcher and relevant assets, then open both game modes before accepting the setup.

## Recurring work and quota

The requested earliest first run is **2026-11-25 at 19:00 Europe/London**, with five hours between triggers. The account determines the quota reset. Configure this cadence when a scheduler can start Codex Cloud without the desktop running.

At each trigger, check whether the preceding run is active and skip duplicate launches. Skip when included quota is unavailable. Limit a batch to one landmark, street segment, or model family. Record changed models, reference URLs, test and comparison results, and the next unresolved item in this file. Commit each tested checkpoint on the fork so the next session can resume. End recurring work when every family satisfies the checks. Never purchase additional quota.

## Next batches

1. Finish the courts frontage and verify the entrance from the gameplay camera. Continue down the Strand through Bush House, St Mary-le-Strand and Somerset House using paired elevation and detail photographs.
2. Match Covent Garden, St Paul's, Westminster, South Bank and the bridges. Review ordinary facades, roofs, surfaces and props in the adjacent blocks.
3. Refine the bus, taxi, patrol car, bicycle and other traffic models using multiple source views. Review period vehicles and fittings separately. Compare the protagonist and near pedestrians in motion and close up, including hands, clothing and contact with pedals and ground.
4. Run both game modes and split-screen 1997 as relevant. Compare matched screenshots and measure frame times, memory and WebGL stability during normal navigation before scoring completion.

## Visual and performance review

Scores are a developer visual review of representative models. Columns follow the five criteria above. A 4 means the object reads naturally at the normal gameplay distance. A 5 would require finer real-world reference matching at close range.

| Reviewed family | Shape | Materials | Detail | Motion / placement | Consistency | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Protagonist and seven pedestrian profiles | 4 | 4 | 4 | 4 | 4 | 20/25 |
| Cars, vans, buses, patrol car and bicycle | 4 | 4 | 4 | 4 | 4 | 20/25 |
| Landmark buildings and London Eye | 4 | 4 | 4 | 4 | 4 | 20/25 |
| Ordinary facades, trees and street furniture | 4 | 4 | 4 | 4 | 4 | 20/25 |

Matched in-world samples compared against `4b76519` in Edge on this machine at 900 × 580, Fast quality, Natural lighting and bloom off. Numbers reflect headless rendering on this machine. Renderer counters are for the last draw pass rather than a sum across all split views.

| Scenario | Median frame ms, before → after | Triangles, before → after | Calls, before → after |
| --- | ---: | ---: | ---: |
| Street spawn | 50.2 → 50.0 | 12.52 M → 7.82 M | 418 → 596 |
| Street 1997 split | 101.0 → 66.8 | 12.88 M → 5.72 M | 114 → 117 |
| Sightseeing, Big Ben at night | 50.1 → 49.9 | 12.00 M → 6.61 M | 165 → 251 |

The remaining visual limits include stylized faces and cloth, inferred elevations for untagged buildings, and simplified interiors. No additional quota was purchased.
