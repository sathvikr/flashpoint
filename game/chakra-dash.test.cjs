'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys } = vm.runInNewContext(
  ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8')).join('\n') +
    '\n;({ Battle, FightControls, keys })',
  { Sound: { play() {} } },
);

function arena(id, seat = 0, x = 600, z = 350) {
  const opponent = (id + 1) % 6;
  const game = new Battle(1, seat ? opponent : id, 1, true, seat ? id : opponent);
  game.intro = 0;
  const f = game.p[seat],
    rival = game.p[1 - seat];
  // Start on crossed sides, off the camera's original axis.
  f.x = f.lastX = seat ? -x : x;
  f.z = f.lastZ = seat ? -z : z;
  rival.x = rival.lastX = -f.x;
  rival.z = rival.lastZ = -f.z;
  game.orient();
  const map = keys[seat],
    controls = new FightControls(map);
  const tick = (other = {}) => {
    const inputs = [
      controls.read(1, game.time),
      { dir: 0, depth: 0, walk: true, press: '', ...other },
    ];
    game.tick(seat ? inputs.reverse() : inputs);
  };
  const down = (i) => controls.down(map[i], f, map[i], game.time);
  const tap = (i) => {
    down(i);
    controls.up(map[i]);
  };
  function start(...directions) {
    directions.forEach(down);
    down(11);
    tick();
    tap(5);
    tick();
    controls.up(map[11]);
    assert.equal(f.mode, 'dash');
    assert.equal(f.y, 0);
  }
  const gap = () => Math.hypot(f.x - rival.x, f.z - rival.z);
  return { game, f, rival, tick, start, tap, gap, controls, down };
}

for (const seat of [0, 1]) {
  for (let id = 0; id < 6; id++) {
    const label = 'P' + (seat + 1) + ' fighter ' + id;
    test(label + ' closes to striking distance even with sideways or forward input', () => {
      for (const movement of [[], [0], [1], [2], [1, 2]]) {
        const { f, rival, tick, start, gap } = arena(id, seat);
        if (!id) rival.mark = true;
        start(...movement);
        assert.equal(f.energy, 40);
        assert.equal(f.tagged, false);
        let distance = gap();
        assert.ok(distance > 1200, 'dash travels through space');
        for (let t = 0; t < 24 && f.mode === 'dash'; t++) {
          tick();
          if (f.mode === 'dash') assert.ok(gap() <= distance + 0.01);
          distance = gap();
        }
        assert.notEqual(f.mode, 'dash');
        assert.ok(distance >= 84 && distance <= 140, 'final gap ' + distance);
        assert.equal(f.energy, 40);
        assert.equal(f.hp, 100);
        assert.equal(rival.hp, 100);
      }
    });
    test(label + ' retreats on Down+Jump even when strafing', () => {
      const { f, start, gap, tick } = arena(id, seat, 110, 50);
      start(3, 0);
      for (let t = 0; t < 48 && f.mode === 'dash'; t++) tick();
      assert.notEqual(f.mode, 'dash');
      assert.ok(gap() > 1500, 'retreat reaches the back boundary');
      assert.ok(Math.abs(f.x) > 1470);
      assert.equal(f.energy, 40);
    });
  }
}

test('tracks a moving rival across the arena and chains into a buffered jab', () => {
  const { f, rival, start, gap, tick, tap } = arena(5, 0, 1450, 915);
  start(0);
  for (let t = 0; t < 42 && gap() > 320; t++) tick({ dir: 1 });
  assert.ok(gap() <= 320);
  tap(4);
  for (let t = 0; t < 16; t++) tick();
  assert.ok(rival.hp < 100);
  assert.equal(f.chakraRush, undefined);
});

test('a dash needs ten meter and cannot fire later after a refused input', () => {
  for (const id of [1, 4]) {
    const { f, tap, tick } = arena(id);
    f.energy = 9;
    tap(11);
    tap(11);
    tap(5);
    tick();
    assert.equal(f.energy, 9);
    assert.equal(f.notice, id === 1 ? 'NEED 10 KI' : 'NEED 10 CHAKRA');
    f.energy = 50;
    tick();
    assert.equal(f.mode, 'idle');
  }
});

test('K after the tap window jumps and a normal L after interruption keeps its original range', () => {
  const { f, start, tick, tap, gap } = arena(2);
  start();
  f.set('hit');
  f.stun = 28;
  f.vx = 0;
  for (let t = 0; t < 29; t++) tick();
  const before = gap();
  tap(6);
  for (let t = 0; t < 12; t++) tick();
  assert.ok(Math.abs(before - gap() - 484) < 1);
  tap(11);
  for (let t = 0; t < 25; t++) tick();
  tap(5);
  tick();
  assert.equal(f.mode, 'jump');
  assert.equal(f.energy, 40);
});

test('a second charge tap primes the aura even with a full bar, without spending meter', () => {
  const { f, tap, tick } = arena(1);
  f.energy = 100;
  tap(11);
  tick();
  assert.equal(f.chargeReady, undefined);
  tap(11);
  tick();
  assert.equal(f.chargeReady, 1);
  for (let i = 0; i < 24; i++) tick();
  assert.equal(f.chargeReady, 25);
  tick();
  assert.equal(f.chargeReady, undefined);
  assert.equal(f.energy, 100);
});

function traceRetreat(id, seat, from, target, legacy = false) {
  const { game, f, rival, tick, tap, controls, down } = arena(id, seat);
  game.zigzagRetreat = !legacy;
  [f.x, f.z] = from;
  [rival.x, rival.z] = target;
  game.orient();
  tap(11);
  tap(11);
  // Press the action while Down is held, then release all keys before landing.
  down(3);
  tap(5);
  tick();
  controls.up(keys[seat][3]);
  assert.equal(f.mode, 'dash');
  const path = [from];
  while (f.mode === 'dash' && path.length < 60) {
    assert.ok(Math.abs(f.x) <= 1480 && Math.abs(f.z) <= 960);
    path.push([f.x, f.z]);
    tick({ dir: legacy ? 0 : 1 });
  }
  assert.equal(f.mode, 'idle');
  assert.equal(f.energy, 40);
  assert.equal(f.retreatPath, undefined);
  const landing = [f.x, f.z];
  tick();
  assert.deepEqual([f.x, f.z], landing, 'no sideways slide after the last cut');
  return path;
}

test('charged retreat makes four alternating cuts and lands at the rear wall in either seat', () => {
  for (const seat of [0, 1]) {
    const side = seat ? 1 : -1;
    const path = traceRetreat(2, seat, [80 * side, 0], [-80 * side, 0]);
    const turns = [];
    for (let i = 1; i < path.length - 1; i++) {
      const [x, z] = path[i];
      assert.ok((x - path[i - 1][0]) * side > 0, 'every leg retreats');
      if ((z - path[i - 1][1]) * (path[i + 1][1] - z) < 0) turns.push(z);
    }
    assert.deepEqual(turns.map(Math.sign), [side, -side, side, -side]);
    assert.ok(Math.abs(turns[0]) > 240 && Math.abs(turns[3]) > 85);
    assert.ok(Math.abs(turns[0]) > Math.abs(turns[3]));
    assert.ok(Math.abs(path.at(-1)[0] - 1480 * side) < 0.01);
    assert.ok(Math.abs(path.at(-1)[1]) < 0.01);
  }
});

test('depth, diagonal and pinned starts all reach an edge without clipping or stalling', () => {
  for (const [start, foe] of [
    [
      [0, 80],
      [0, -80],
    ],
    [
      [-1150, -720],
      [-1320, -830],
    ],
    [
      [1450, 200],
      [1280, 200],
    ],
    [
      [1480, 960],
      [1300, 780],
    ],
    [
      [0, -960],
      [-130, -960],
    ],
  ]) {
    const path = traceRetreat(0, 0, start, foe);
    const [x, z] = path.at(-1);
    assert.ok(Math.max(Math.abs(x) / 1480, Math.abs(z) / 960) > 0.999);
    assert.ok(Math.hypot(start[0] - x, start[1] - z) > 750);
    for (let i = 1; i < path.length; i++) {
      const travel = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      assert.ok(travel > 1 && travel < 180, 'continuous movement, step ' + travel);
    }
  }
});

test('3.26 rooms retain the short straight charged retreat', () => {
  const path = traceRetreat(2, 0, [-80, 0], [80, 0], true);
  assert.equal(path.length, 15);
  assert.ok(path.every(([, z]) => Math.abs(z) < 0.01));
  assert.ok(path.at(-1)[0] > -900);
});
