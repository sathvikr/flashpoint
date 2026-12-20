'use strict';
// Inputs are replayed by the live battle engine, including contact pauses,
// cloth and camera tracking. No decoded video, sprite frames or seek points.
const exhibition = (() => {
  const events = {
    10: 'shot',
    55: '-step',
    65: 'shot',
    126: 'fan',
    161: 'step',
    169: 'dash',
    181: 'shot',
    190: 'jab',
    203: 'jab',
    218: 'jab',
    232: 'barrage',
    345: '-nova',
    421: '-jab',
    432: '-jab',
    448: '-jab',
    462: '-jab',
    538: '-barrage',
    679: 'dash',
    704: 'shot',
    714: 'chase',
    720: 'chase',
    726: 'chase',
    733: 'super',
  };
  return (time) => {
    // Whis recovers enough energy for Pillar of Light while Minato regroups.
    const charging = time >= 518 && time < 615;
    if (time >= 615) time -= 97;
    const command = (!charging && events[time]) || '';
    // After Temporal Do-Over clears the first seal, close the gap on
    // foot and land a new palm before the final teleports.
    const run = time < -20 ? -1 : time < 6 ? 1 : 0;
    return [0, 1].map((i) => ({
      dir: i
        ? run
        : time === 161
          ? 1
          : (time >= 408 && time < 422) || (time >= 690 && time < 704)
            ? -1
            : run,
      depth: !i && time > -31 && time < -6 ? -1 : 0,
      charge: i === 1 && charging,
      guard: i === 1 && time >= 1 && time <= 45,
      press: command.startsWith('-') === Boolean(i) ? command.replace('-', '') : '',
    }));
  };
})();

const Film = (() => {
  let scene,
    paused = false,
    elapsed,
    subframe = 0;
  return {
    start() {
      scene = new Battle(1, 0, 1, true);
      scene.film = true;
      // The exhibition opens with both fighters ready for a full special.
      scene.p.forEach((f) => (f.energy = 100));
      scene.intro = 0;
      elapsed = -82;
      paused = false;
    },
    pause() {
      paused = true;
    },
    toggle() {
      paused = !paused;
    },
    stop() {
      scene = null;
    },
    tick() {
      if (paused || !scene) return;
      const time = elapsed++;
      scene.tick(exhibition(time));
      if (scene.ending >= 104 || elapsed > 927) back();
    },
    draw(sub) {
      if (!paused) subframe = sub;
      arena(scene, subframe);
      const fade = clamp(Math.max((-elapsed - 48) / 34, (scene.ending - 69) / 34), 0, 1);
      if (fade) rect(0, 0, 1280, 720, 'rgba(4,6,20,' + fade + ')');
      if (paused)
        hints([
          ['Space', 'Resume'],
          ['Esc', 'Back', back],
        ]);
      region(0, 0, 1280, 720, -1, () => Film.toggle());
    },
  };
})();
