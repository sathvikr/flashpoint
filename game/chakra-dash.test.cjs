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
    const inputs = [controls.read(), { dir: 0, depth: 0, walk: true, press: '', ...other }];
    game.tick(seat ? inputs.reverse() : inputs);
  };
  const down = (i) => controls.down(map[i], f, map[i], game.time);
  const tap = (i) => {
    down(i);
    controls.up(map[i]);
  };
  function start(...directions) {
    tap(11);
    tick();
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
  return { f, rival, tick, start, tap, gap };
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
      for (let t = 0; t < 20 && f.mode === 'dash'; t++) tick();
      assert.notEqual(f.mode, 'dash');
      assert.ok(gap() > 800, 'retreat clears melee and normal dash range');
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

test('M then K still jumps and a normal L after interruption keeps its original range', () => {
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
  tap(5);
  tick();
  assert.equal(f.mode, 'jump');
  assert.equal(f.energy, 40);
});
