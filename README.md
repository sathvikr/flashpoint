# Flashpoint for Mac

**[Download Flashpoint 3.5 for Mac](https://github.com/sathvikr/flashpoint/releases/download/v3.5/Flashpoint-Mac.zip)** · [Play guide](Play-Guide.txt) · [SHA-256 checksum](SHA256SUMS)

A fan-made 3D fighting game featuring Minato, Whis, Rinnegan Sasuke and Itachi. Play against the CPU, practice in Training or challenge a friend locally or online.

## Cypress Falls playtest 3.6

The [source build](#build-from-source) adds Cypress Falls and keeps Fire Court available in the Arena row. It includes new character rigs, combat animation, camera work, controller support and a full-resolution HUD. The download above and ZIP at the repository root are the published 3.5 release.

Minato can plant any number of kunai with **W+U**. Each lasts 30 seconds from landing. **S+U** uses up the selected blade, including during a combo escape. Whis can still clear the field with Temporal Do-Over.

A/D and lateral dashes follow the camera through crossovers. W/S still close the gap or retreat. New diagonals use the opponent’s current position.

Against Itachi, **Sasuke’s Rinnegan** reveals both the real fighter and the double. The red outline marks the double. It can still hit Sasuke and absorb his attacks. Sasuke resists the false pause. If Tsukuyomi lands, tap **Q** to break free at no cost. Local Player 2 uses **8**. On a controller, click the right stick (**R3**).

Sasuke’s **W+U** spends 15 Ki on Universal Pull. Release **W** and tap **J** as the rival slides into reach. **U** leaves a shuriken on the ground for seven seconds. Hold **E** to preview targets, including enemy projectiles. **E+U** swaps you with an object and **E+I** swaps your rival with one. Try **E+I** to send an attacker away mid-combo or bring a distant rival closer. These moves and the direct **S+U** swap cost 5 Ki each and share a 1.5-second recharge. Kirin moves to **E+O** after Great Fire Assault. Online, both players need this update for these moves.

Whis automatically dodges and counters the fifth clean hit. Misses, dodges and barrier absorbs leave the count unchanged. Hold **E** for Ultra Instinct or **S** to back away. In Training, press **C** to toggle the Whis dummy’s counter.

Hold **E** as Itachi to steer his real body while a CPU-controlled double dashes in, hesitates, and throws a single jab. It leaves a long opening between punches and never chains attacks. Damage your double deals is real. Damage it takes disappears when you release **E**.

For the new Itachi vs Sasuke matchup online, both players need **3.6**. Mixed rooms use the rules both players support. An older build can restore Sasuke’s automatic immunity or leave Itachi with a stationary double.

Sasuke’s **S+I** costs 50 Ki. Land it, then choose one follow-up within six seconds. **J** shows the victim a phantom Chidori and locks them for up to 1.2 seconds. **S+I** again fakes available energy, expired kunai and Whis’s counter readiness. **U** suppresses signature abilities for four seconds. The [playtest guide](game/Play%20Guide.txt) covers matchups and controls. Both players need this update for the new choices online.

In Training, use **G** to cycle through half, quarter and full speed. **Space** freezes or resumes, **.** steps one frame, **H** toggles the HUD and **V** resets the fighters. The guide also covers controllers and combos.

## What’s new in 3.5

- Minato’s planted kunai stay on the field until the round ends or Whis uses Temporal Do-Over. Scatter blades with **W+U** and reuse them with **S+U**, even when escaping a combo. New throws leave earlier blades in place.
- Itachi’s **W+U** combo breaker now stuns a nearby opponent for **0.3 seconds** and still costs **15 chakra**. Only the opponent sees the false pause menu online. The CPU takes the same stun.

## Combat guide

- Hold **E** to defend on the move. Itachi leaves a double his rival can hit while he slips behind them. Release **E** to reveal his true position and health.
- As Itachi, tap **S+U** to enter or leave crow flight, **I** for Amaterasu, **W+I** for Tsukuyomi or **S+I** for Susanoo. Tsukuyomi holds the target for three seconds. Follow up with your own attacks to deal damage.
- All four fighters have longer, lower-damage combos. Try **J J J** with Itachi or **J J J J** with another fighter. Continue with **J**, **W+J** or **S+J**, then tap **J** three more times.
- Hold **M** while stationary to recharge. Press **R** in Training to practice with a normal energy meter.

## Start playing

1. Download the 17 MB Mac ZIP on a Mac running macOS 13 or later. Both Apple silicon and Intel are supported.
2. Double-click the ZIP in Finder, then move Flashpoint.app into Applications.
3. Open Flashpoint. Use the arrow keys and Enter to choose a mode.

This build is locally signed and has not been notarized by Apple. macOS may show a warning on first launch. Review [Apple’s guidance on downloaded apps](https://support.apple.com/en-us/102445) before deciding whether to open it.

## Play a friend online

Use the same build on both Macs to get the same moves as offline. Choose **Online Versus**. One player creates a room and shares the six-character code privately. The other selects **Join Room** and enters the code. Pick different fighters and press **Ready** on both Macs.

## Controls

Both online players use the same keys. The [play guide](Play-Guide.txt) covers local Player 2 controls and every fighter’s combos.

| Action | Keys |
| --- | --- |
| Approach or back away | W / S |
| Sidestep left or right | A / D |
| Defend while moving | Hold E |
| Charge while standing still | Hold M |
| Attack, jump, dash | J, K, L |
| Technique, special, assist | U, I, O |
| Alternate moves | Hold W or S while pressing an action key |
| Pause offline | Esc or P |
| Toggle sound | N |

Some attacks use bright flashes.

## Build from source

The [game source](game/) includes the [battle simulation](game/battle.js), 3D rigs and animation, [Swift app](game/mac/), [room server](game/relay/), and tests. Run the following commands from the repository root.

On macOS, install Apple's Command Line Tools and Python 3.9 or later. Build the universal Mac app and run its graphics and gameplay test with

```sh
python3 game/mac/build.py
dist/Flashpoint.app/Contents/MacOS/Flashpoint --smoke-test
```

The builder creates `dist/Flashpoint.app` and `dist/Flashpoint-Mac.zip`. It bundles the game assets and signs the app locally. The ZIP at the repository root remains the published release.

To build the portable version, run `python3 game/package.py`. This generates `game/scenery.js` from the terrain textures and writes `dist/Flashpoint.zip`. You can then open `game/index.html` locally. Both builds include the sound bank. Only [regenerating the audio](game/sfx.py) requires NumPy and FFmpeg.

## Review animation on Mac

The review tool drives actual Training inputs in a temporary copy of the Mac app. It saves full-resolution frames in `dist/review/`. Use `--movie` with FFmpeg installed for a silent 60 fps clip. Capture steps through every simulation frame, so use the separate smoke test above to measure real-time frame pacing.

```sh
python3 game/mac/review.py --fighter 0 --rival 1 --ticks 74 123 216 222
python3 game/mac/review.py --fighter 0 --rival 1 --routine finish --clean --movie
python3 game/mac/review.py --help
```

## Run the tests

With Node.js 22 or later and npm, run

```sh
node --test game/*.test.cjs
npm ci --prefix game/relay
npm test --prefix game/relay
```

The multiplayer tests start a temporary server on your machine. See the [relay instructions](game/relay/) to run your own server.
