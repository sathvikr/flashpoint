# Flashpoint for Mac

**[Download Flashpoint 3.4.1 for Mac](https://github.com/sathvikr/flashpoint/releases/download/v3.4.1/Flashpoint-Mac.zip)** · [Play guide](Play-Guide.txt) · [SHA-256 checksum](SHA256SUMS)

A fan-made 3D fighting game featuring Minato, Whis, Rinnegan Sasuke and Itachi. Play against the CPU, practice in Training or challenge a friend locally or online.

## Cypress Falls playtest

The [source build](#build-from-source) adds Cypress Falls and keeps Fire Court available in the Arena row. It includes new character rigs, combat animation, camera work, controller support and a full-resolution HUD. The download above and ZIP at the repository root are the published 3.4.1 release.

In Training, use **G** to cycle through half, quarter and full speed. **Space** freezes or resumes, **.** steps one frame, **H** toggles the HUD and **V** resets the fighters. The [playtest guide](game/Play%20Guide.txt) covers controllers and combos.

## What’s new in 3.4.1

- As Itachi, press **W+U** during hit stun to break a nearby attacker’s combo for **15 chakra**. They see the ordinary pause menu for **0.8 seconds** while you can move or strike. Only you see the genjutsu timer online.
- The CPU takes the same stun. In Local Versus, player two uses **Up+4** and the illusion appears on the stunned player’s side.
- Outside hit stun, **W+U** still throws shuriken. **W+I** remains Tsukuyomi.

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

Versions 3.4 and 3.4.1 work together online. Both players should use 3.4.1 for the updated pause effect. Choose **Online Versus**. One player creates a room and shares the six-character code privately. The other selects **Join Room** and enters the code. Pick different fighters and press **Ready** on both Macs.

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
