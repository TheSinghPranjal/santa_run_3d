# Bridge protocol, version 1

Flutter and the 3D game exchange JSON text. Every message has the same shape:

```json
{ "v": 1, "type": "coinCollected", "seq": 42, "data": { "count": 3, "total": 57 } }
```

- `v`: protocol version. A message with another version is refused and answered with `error` / `version`.
- `seq`: counts up on each side. Useful in logs.
- Flutter calls `santaReceive(json)` in the page. It also accepts an array of messages.
- The page calls `SantaChannel.postMessage(text)`.

Dart side: `lib/features/gameplay/game_message.dart`, `game_controller.dart`.
JavaScript side: `game_web/src/bridge/Bridge.js`, `game_web/src/main.js`.

## Flutter to game

| Type | Data | Notes |
|---|---|---|
| `startGame` | `world, outfit, board, trail, levels, seed?` | Same seed gives the same course |
| `pauseGame`, `resumeGame`, `restartGame`, `reviveGame` | | Pausing stops the render loop |
| `showcase` | `view, world?` | Menu scene: `home`, `garage`, `board`, `trail` |
| `equip` | `outfit?, board?, trail?` | Changes the live model |
| `setControlMode` | `mode`: `finger` or `gyro` | |
| `updateGyroInput` | `x`: -1 to 1 | Filtered in Flutter; sent only when it changes |
| `touch` | `phase`: `down`, `move`, `up`; `x` in screen widths | At most one move per frame |
| `jump`, `activatePower` | | |
| `setDrift` | `on` | |
| `setSensitivity` | `value` | |
| `setCamera` | any key of `CAMERA` in config.js | |
| `setAudio` | `music, sfx, musicVolume, sfxVolume` | |
| `updateGraphicsQuality` | `quality`: `auto`, `low`, `medium`, `high` | |
| `setBackground` | `background, music?` | Stops the loop; `music: true` keeps the menu tune |
| `turntable` | `dx` | Rotates the menu camera |

## Game to Flutter

| Type | Data | How often |
|---|---|---|
| `loadProgress` | `value` 0 to 1 | While loading |
| `gameReady` | `protocol, quality` | Once |
| `gameStarted` | `world, seed` | |
| `distanceUpdated` | `distance, speed, score, coins, gifts, lives, multiplier, powers, slot` | 10 times a second |
| `coinCollected` | `count, total, combo` | Merged, at most 10 times a second |
| `giftCollected` | `kind, value, total` | |
| `powerUpCollected`, `powerStarted`, `powerEnded` | `id`, `duration` | |
| `collisionDetected` | `type, absorbed, lives` | |
| `nearMiss`, `combo`, `jump`, `ramp`, `driftEnded`, `smashed` | see source | |
| `paused`, `resumed`, `revived` | | |
| `runStatistics`, `gameOver` | full run totals; `gameOver` adds `canRevive` | |
| `qualityChanged` | `quality` | When auto quality steps down |
| `contextLost`, `contextRestored` | | The game rebuilds itself |
| `error` | `code, message?` | |
