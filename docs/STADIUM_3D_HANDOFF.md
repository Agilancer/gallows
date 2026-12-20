# Gallows Diamond · 3D stadium handoff for Claude Code Fable 5.2

**Status, 20 December 2026: integrated and on by default.** `src/render/park3d.js` loads the park, animates the crowd, dims and disposes; `Stage.loadStadium` in `src/render/stage.js` swaps parks and falls back to the painted board. Options has a Ballparks setting for the painted boards, and `?parks=painted` or `?parks=3d` overrides it for testing. Bench spots that clip a dugout roof are stepped clear automatically (`Park.clearSpot`). The notes below are the original brief.

This change adds art only. The live game still uses its projected WebP boards. When asked to integrate, start with Bellford behind a local switch, then test Velvet Court and Orchard Choir. The latter two have the most seats and the most geometry, respectively. All paths below are relative to the repository root.

[Compare the 12 parks](stadium-previews/parks.jpg) · [Inspect the 12 home crowds](stadium-previews/supporters.jpg) · [Asset manifest](../assets/stadiums-3d/manifest.json)

## Load one home ground

1. Keep the public call in `Director.setup` in `src/director.js`. It already passes `game.teams[1].club.key` and the field record to `Stage.loadStadium(key, field)`. Every key in `assets/stadiums/fields.json` has a matching `assets/stadiums-3d/<key>.glb`. The manifest is optional at runtime. Its `stadiums[key].file` is relative to the manifest directory.
2. Export `GLTFLoader` from `three/examples/jsm/loaders/GLTFLoader.js` in `tools/vendor.js` alongside the existing examples. Use the project's installed Three.js version. Run `npm ci` if needed, then `npm run vendor`. Commit the rebuilt `lib/vendor.js` as part of the future integration. GitHub Pages serves the bundle directly. A bare npm import in the deployed render module will fail.
3. Import that loader from `../../lib/vendor.js` in `src/render/stage.js`. Load only the selected park with a relative URL, which preserves the Pages `/gallows/` prefix. Each GLB is self-contained, including its plinth. Leave scale at 1 and position and rotation at zero. No Draco, KTX, external image, animation mixer or skeleton is required.
4. Keep the current projected board as the fallback for a missing asset, load failure or low-memory option. Make the switch atomic. A request token can discard a stale load when a new game starts. Never leave both boards visible. Retain the table, pots, radial shadow and 30-inch fence guide in `buildTable()`.
5. Move the existing call to `calibrate(field)` and the setup of `this.cal`, `this.dugout`, `this.onDeck`, `this.crowdSpots` and `clearDecals()` into common setup used by both paths. Keep the WebP-only texture download and projection mesh creation in the old branch. The coordinate calibration is still needed for bench and on-deck placements. Check the nine reserve anchors against the new roofs on both sides.
6. Keep the GLB root in a separate property, e.g. `this.parkRoot`. Existing tick code assumes `this.stad.material.uniforms` contains time, cheer and dim. That code breaks if `this.stad` becomes a glTF Group. Clear the legacy mesh and plinth references when leaving that path. Keep dimming for aim mode by multiplying saved original material colors and emissive intensities by the current dim amount. Avoid cumulative multiplication.

Minimal loader sketch for the future 3D branch, after common setup and teardown are in place

```js
const { scene: root } = await new GLTFLoader().loadAsync(
  `assets/stadiums-3d/${key}.glb`
)
const crowd = root.getObjectByName('Crowd')
const seats = crowd.userData.seats
root.traverse(o => {
  if (!o.isMesh) return
  o.receiveShadow = true
  o.castShadow = o !== crowd
  const map = o.material.map
  if (map) map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
})
this.parkRoot = root
this.scene.add(root)
```

Check whether the existing `ShadowMaterial` catcher at Y = 0.02 makes the turf too dark when the GLB receives direct shadows. Disable that extra receiver only for the 3D path if needed. GLTFLoader already interprets the base colors and color spaces. Avoid applying the old projection shader or its noise a second time.

## Coordinates and selection

The board uses the same numerical coordinates as `V(x, y, h)` in `stage.js`. One unit represents one tabletop inch here. Importers may label that unit as a meter. Keep numerical scale unchanged.

| Landmark | Three.js X | Y on play plane | Z |
| --- | ---: | ---: | ---: |
| Home | 0 | 0 | 0 |
| First | 8.49 | 0 | -8.49 |
| Second | 0 | 0 | -16.97 |
| Third | -8.49 | 0 | -8.49 |
| Mound center | 0 | 0 | -8.49 |

The bags, mound and rubber rise less than 0.02 above the turf. Keep the rules engine's ground-plane picking, flight math, foul rays and `FENCE = 30`. Outer scenery extends beyond the playable area. Do not use the decorative walls as a collision boundary. The lowest point is Y = -1.48, above the existing tabletop at -1.6.

## Model and spectator layout

| Node | Contents |
| --- | --- |
| `Diamond` | Turf, chalk, bags, raised pitcher’s mound and rubber |
| `Scenery` | Display base, bleachers, gates, club landmark, dugouts, flags and plants |
| `Crowd` | One indexed mesh and one alpha-tested material with all home supporters |

Use `root.getObjectByName(...)`. The loader may create Groups for nodes with multiple primitives. Traverse the subtree to reach their meshes. The crowd alone is a single Mesh. Its positions are already usable without animation. Each spectator has two back-to-back quads with opposite winding and a separate painted back. Keep the crowd single-sided, depth writing on, alpha test at 0.46. Forcing DoubleSide will draw faces through backs. The material includes a little emissive fill under roofs.

- `crowd.userData.seats` is an array in vertex order. Each entry contains `id` (1–12), `position` (bottom center XYZ), `size` (quad width and height) and `yaw` (radians about Y). Velvet Court has 302 seats, including the opera boxes. Each other club has 282. Read the count from the array.
- Seat i occupies eight successive vertices beginning at 8i, with four front vertices followed by four rear vertices. Each quad starts at the viewer's lower left, then lower right, upper right, upper left as seen from its own side. The two planes are offset ±0.004 along the local normal. Preserve indices, UVs and vertex order when editing. Merging or reordering vertices invalidates this layout.
- Each embedded 2048 × 1024 crowd PNG has eight columns of 256-pixel cells, of which six are used. Rows 0 and 1 are the twelve fronts, rows 2 and 3 their matching backs. The original texture coordinates are ready to use. All races have their own artwork.
- For optional tracking, the preview used `delta = atan2(camera.x - x, camera.z - z) - yaw`, then `angle = yaw + 0.49 * sin(2 * delta)`. This turns the models slightly towards the camera while retaining the rear view. The resulting forward vector is `(sin(angle), 0, cos(angle))`. A small tilt from camera elevation helps at high angles. Static cards can look thin when seen edge-on.
- For cheering, start each frame from the stored anchors or an immutable copy of the vertex buffer. Lift both faces together with a small positive bounce, phase offset by seat index, scaled by `Stage.cheer`. Update the existing position and normal buffers once per frame. Avoid 282 separate sprites. Never apply the old crowd wobble to the field, towers or roofs. For flashes, sample seat positions plus a little height.

## Switching, performance and verification

Dispose the outgoing root on stadium changes. Deduplicate geometries, materials and textures with Sets, including a texture shared between color and emission. Release ImageBitmaps when no cached asset uses them. Restore the original projection path's uniforms and catcher visibility on fallback. One file is about 6–7.7 MB on disk. GPU memory is larger after decoding. Avoid preloading all 12.

The set was checked in an offline Chrome viewer, separate from the match renderer. All 12 GLBs passed static asset validation, index and UV checks, seat and image alignment checks and the crowd visibility toggle. The validator warns about 512 × 512 tiles used on small surfaces and crests. Field maps are 2048 × 2048. There are 12–15 primitives per complete park before shadow passes. The viewer uses different lighting from the game. Match performance, mobile memory and live camera framing remain unverified.

Before making the switch default, check a home game for all clubs, the tutorial, aiming, bases with both teams present, reserve placement, close camera shots, the ball at both foul poles, and a camera orbit behind the fans. Test repeatedly starting a new match, a failed GLB request, narrow mobile landscape, and a real GitHub Pages path. Run `npm run sim` as a rules regression check. The headless simulator does not test graphics.

## Art provenance

These are original stadium models built for Gallows Diamond from the earlier tabletop park art and the game's measured base coordinates. Club-specific spectators, material studies and crest artwork were made with built-in ImageGen. The field skin combines calibrated board samples, tiled flock and clay, and rule-aligned markings. The GLBs include the only runtime assets needed for the stadiums. The JPGs in this document are review images. The current WebP asset builder does not regenerate these GLBs.
