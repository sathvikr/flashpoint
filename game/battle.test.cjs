const path = require('node:path');
const vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
let seed = 0;
const math = Object.create(Math);
math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const source = fs.readFileSync(path.join(__dirname, 'battle.js'), 'utf-8');
const Sound = {
  play(name, pan = 0) {
    assert.ok(Math.abs(pan) <= 1, name + ' panned outside stereo range');
  },
};
const Battle = vm.runInNewContext(source + '\nBattle', { Math: math, Sound });
const input = (press = '', dir = 0, guard = false) => ({ press, dir, guard });
const test = (kind = 1, id = 0, level = 1, d = 150) => {
  const x = new Battle(kind, id, level);
  x.intro = 0;
  x.p[0].x = -d / 2;
  x.p[1].x = d / 2;
  return x;
};
function advance(g, n, a = input(), b = input()) {
  while (n-- > 0) g.tick([a, b]);
}
for (let char = 0; char < 2; char++) {
  // can win by a KO with every primary attack, pose survives hitstop.
  for (const move of ['jab', 'heavy', 'super', 'air']) {
    let g = test(1, char, 1, 120),
      [a, b] = g.p;
    b.hp = 1;
    if (move === 'air') {
      advance(g, 1, input('jump'));
      advance(g, 2);
      assert.ok(a.airborne);
    }
    // Whis opens the descending route with a light staff strike.
    const opening = char === 1 && move === 'heavy' ? 'jab' : move;
    advance(g, 1, input(move === 'air' ? 'jab' : move));
    for (let t = 0; t < 110 && !g.ending; t++) advance(g, 1);
    assert.ok(g.ending, move);
    assert.equal(g.win, 0);
    assert.equal(a.mode, opening);
    if (opening !== move) assert.equal(a.route, 'down');
    assert.equal(b.mode, 'down');
    assert.equal(b.hp, 0);
    assert.equal(g.finale?.ko, true);
    advance(g, g.finale.duration);
    assert.equal(g.finale, null);
    assert.equal(a.mode, opening);
    advance(g, 62);
    assert.equal(a.mode, 'idle');
    assert.equal(b.pose, 15);
    assert.ok(b.y === 0 && a.y === 0 && !a.flash && !b.flash);
    advance(g, 111 - 62);
    assert.equal(g.round, 2);
    assert.equal(g.score[0], 1);
  }
  // time up if a super starts on the last tick.
  for (let i = 0; i < 2; i++) {
    let g = test(1, char, 1, 260);
    g.clock = 1;
    g.p[1].hp = 90;
    advance(g, 1, input(i === 0 ? 'super' : ''), input(i === 1 ? 'super' : ''));
    advance(g, 38);
    assert.equal(g.clock, 1);
    advance(g, 1);
    assert.equal(g.clock, 0);
    assert.equal(g.win, 0);
    assert.ok(g.ending);
  }
  // player two can counter-super when buttons are simultaneous, or pressed during a cut-in
  for (let t of [0, 14, 37]) {
    let g = test(1, char, 1, 490),
      [a, b] = g.p;
    advance(g, 1, input('super'), input(t === 0 ? 'super' : ''));
    if (t) {
      advance(g, t - 1);
      advance(g, 1, input(), input('super'));
    }
    advance(g, 39 - t);
    assert.equal(g.action, b);
    assert.equal(b.mode, 'super');
    assert.equal(b.energy, 20);
  }
  let g = test(1, char, 1, 95),
    [a, b] = g.p;
  advance(g, 1, input('jab'), input('jab'));
  advance(g, 5);
  assert.equal(a.hp, 98.68);
  assert.equal(b.hp, 98.68);
  g = test(1, char, 1, 95);
  [a, b] = g.p;
  advance(g, 1, input('jab'));
  advance(g, 5);
  assert.equal(b.hp, 98.68);
  assert.ok(g.stop);
  advance(g, 1, input('jab'));
  advance(g, g.stop + 6);
  assert.equal(a.mode, 'kick');
  advance(g, 10);
  assert.equal(b.hp, 96.92);
  assert.equal(a.combo, 2);
  advance(g, 1, input('heavy'));
  advance(g, 30);
  assert.equal(b.hp, char === 1 ? 95.6 : 93.62);
  assert.equal(a.combo, 3);
  g = test(1, char, 1, 95);
  [a, b] = g.p;
  a.energy = 0;
  advance(g, 1, input('jab'));
  advance(g, 5);
  advance(g, 1, input('super'));
  advance(g, g.stop + 6);
  assert.equal(a.mode, 'jab');
  g = test(1, char, 1, 95);
  [a, b] = g.p;
  a.cd = 45;
  advance(g, 1, input('dash', 0, true), input('jab'));
  advance(g, 6, input('', 0, true));
  assert.equal(a.hp, 100);
  assert.equal(a.mode, 'guard');
  g = test(2, char, 1, 120);
  [a, b] = g.p;
  advance(g, 1, input('super'));
  advance(g, 133);
  assert.equal(a.energy, 100);
  assert.equal(b.hp, 100);
  assert.equal(g.clock, 5940);
  g = test(1, char, 1, 120);
  [a, b] = g.p;
  g.score[0] = 1;
  b.hp = 1;
  advance(g, 1, input('jab'));
  advance(g, 160);
  assert.equal(g.done, true);
  assert.equal(g.score[0], 2);
}
seed = 127;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
const commands = [
  'jab',
  'heavy',
  'shot',
  'fan',
  'step',
  'jump',
  'rise',
  'assist',
  'evade',
  'chase',
  'dash',
  'super',
  'nova',
  'barrage',
];
function controls() {
  return input(
    rnd() < 0.09 ? commands[Math.floor(rnd() * commands.length)] : '',
    Math.floor(rnd() * 3) - 1,
    rnd() < 0.17,
  );
}
let count = 0;
for (let i = 0; i < 75; i++) {
  let g = new Battle(i % 3, i % 2, ((i % 9) / 3) | 0);
  for (let t = 0; t < 12000 && !g.done; t++) {
    g.tick([controls(), controls()]);
    assert.ok(g.clock >= 0 && g.clock <= 5940 && g.flash >= 0 && g.fx.length < 100);
    for (let f of g.p) {
      assert.ok(
        f.energy >= 0 &&
          f.energy <= 100 &&
          f.hp >= 0 &&
          f.hp <= 100 &&
          Math.abs(f.x) <= 1480 &&
          f.y >= 0 &&
          f.y < 220,
      );
      assert.ok(f.pose >= 0 && f.pose < 32);
      const visibleX = f.hidden ? f.screenX : f.x;
      assert.ok((Math.abs(visibleX - g.focus) + 228) * g.zoom + g.shake <= 640, 'fighter cropped');
      assert.ok((f.y + (f.id ? 308 : 255)) * g.zoom <= 450.01, 'fighter touches HUD');
    }
    assert.ok(g.zoom >= 0.35 && g.zoom <= 1.02);
    assert.ok(Math.abs(g.focus) <= 1180 && Math.abs(g.focus) + 640 / g.zoom <= 1830);
    count++;
  }
}
console.log('Targeted combat checks passed, including', count, 'randomized game ticks');
