# Santa Skate 3D

Endless downhill skateboarding with Santa. Flutter runs the app (menus, saves, missions, shop, tilt sensor). Three.js draws the 3D game inside it. Everything works offline.

## Run it

You need Flutter 3.32 or newer. For iPhone you also need a Mac with Xcode.

```bash
cd santa_run_3d
flutter pub get
flutter run --release       # with a phone plugged in
```

The android/ and ios/ folders are already set up. `dart tool/setup.dart --patch-only` re-applies the icon, name and portrait settings.

Build for the stores: `flutter build appbundle` (Android) or `flutter build ipa` (iOS). Set up your signing keys first.

Use a real phone. Emulators draw 3D slowly, and they have no tilt sensor.

## Where things are

| Folder | What it holds |
|---|---|
| `lib/app` | Theme, routes, app shell |
| `lib/core` | Save file, tilt sensor, menu sound, item prices (`constants/catalog.dart`) |
| `lib/features` | One folder per screen group |
| `lib/shared` | Reusable widgets and data models |
| `game_web/src` | The 3D engine |
| `game_web/src/config.js` | Every balancing number: speed, difficulty, powers, camera, worlds |
| `game_web/tools/sculpt.mjs` | Sculpts Santa, the reindeer and the snowman |
| `assets/game/index.html` | The built 3D game. Generated: do not edit by hand |
| `docs/BRIDGE.md` | Messages between Flutter and the game |

## Change the 3D game

```bash
cd game_web
npm install
npm run build      # writes ../assets/game/index.html and dist/preview.html
npm run models     # only after editing tools/sculpt.mjs
npm test
npm run bench      # frame times, draw calls and triangles in headless Chrome (add -- --world=snow --quality=low)
```

`game_web/dist/preview.html` opens in any browser, for quick tries without a phone.

If you change a power duration in `config.js`, change it in `catalog.dart` too. The shop reads its numbers from there.

## How it stays fast

- `rendering/Culler.js`: skips anything outside the view or fully hidden behind a hill.
- `rendering/Batch.js`: one draw call for all copies of a model.
- `environment/InstancePool.js`: full model, simple model, then impostor by distance (`LOD` in `config.js`).
- `environment/Impostors.js`: far trees as flat cards, photographed when a world loads.
- `game/TerrainGenerator.js`: ground occlusion, lantern light and scenery shadows baked into the ground, a few rows per frame.
- `game/EffectManager.js`: particles come from a fixed pool.
- `GameManager.#warm`: compiles every shader while loading, so nothing freezes mid-run.

## Tests

`flutter test` covers progression, saves, tilt filtering and the bridge. `npm test` covers the track, speed, jumping and powers.

## Good to know

- Leaderboard: it ranks your own best 25 runs. An online one needs a server.
- Coin shop: coins come from a free chest and from trading gifts. Real-money packs need store accounts.
- On Flutter 3.47 and later you may see a notice that Material is moving to its own package. It is harmless.
- Fonts: Lilita One and Nunito, both under the SIL Open Font License (texts in `assets/fonts`).
- Music: "Jingle Bells" (1857, public domain) and an original verse, played by the game's own synthesiser.
