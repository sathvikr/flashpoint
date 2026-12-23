'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys } = vm.runInNewContext(
  ['battle.js', 'controls.js']
    .map((file) => readFileSync(__dirname + '/' + file, 'utf8'))
    .join('\n') + '\n;({ Battle, FightControls, keys })',
  { Sound: { play() {} } },
);

function battle(seat = 0, rival = 0, gap = 520) {
  const b = new Battle(3, seat ? rival : 2, 1, true, seat ? 2 : rival);
  b.intro = 0;
  b.netSeed = 9352;
  b.guardSpacing = true;
  b.localSeat = seat;
  b.p[0].x = b.p[0].lastX = -gap / 2;
  b.p[1].x = b.p[1].lastX = gap / 2;
  b.orient();
  const a = b.p[seat], target = b.p[1 - seat];
  a.energy = 100;
  const pad = new FightControls(keys[seat]);
  const tick = (buttons = [], response = {}) => {
    for (const index of buttons) pad.down(keys[seat][index], a);
    for (const index of buttons) pad.up(keys[seat][index]);
    const inputs = [pad.read(), { dir: 0, depth: 0, press: '', ...response }];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  return { a, target, b, tick };
}

for (const seat of [0, 1]) {
  const who = 'Sasuke P' + (seat + 1);
  test(who + ' spends the listed chakra on I, W+I, S+I, W+O and S+O', () => {
    for (const [buttons, mode, chakra] of [
      [[8], 'inferno', 30], [[2, 8], 'susanoo', 30], [[3, 8], 'prison', 50],
      [[2, 9], 'super', 50], [[3, 9], 'amaterasu', 25],
    ]) {
      const ready = battle(seat);
      ready.a.energy = chakra;
      ready.tick(buttons);
      assert.equal(ready.a.mode, mode);
      assert.equal(ready.a.energy, 0);
      const low = battle(seat);
      low.a.energy = chakra - 1;
      low.tick(buttons);
      assert.equal(low.a.mode, 'idle');
      assert.equal(low.a.energy, chakra - 1);
    }
  });

  test(who + ' ignites a clean fireball hit and primes Kirin only on contact', () => {
    for (const [rival, guard, barrier] of [[0, false], [0, true], [4, true], [1, false, true]]) {
      const { a, b, target, tick } = battle(seat, rival, 710);
      if (barrier) target.barrier = 60;
      for (let i = 0; i < 75; i++) tick(i ? [] : [8], { guard });
      const clean = !guard && !barrier;
      assert.equal(!!a.storm, clean);
      assert.equal(b.zones.length, clean ? 1 : 0);
      if (clean) {
        assert.equal(b.zones[0].life, 300);
        assert.equal(target.hp, 92.72);
        tick([10, 9]);
        assert.equal(a.mode, 'kirin');
      }
      if (barrier) {
        assert.equal(target.hp, 100);
        assert.ok(a.hp < 100);
      }
    }
  });

  test(who + ' only enters Chibaku Tensei on a clean hit against the real fighter', () => {
    for (const [rival, guard, gap, escape] of [
      [0, true, 520], [0, false, 1700], [0, false, 580, true],
      [4, true, 520], [3, true, 520], [1, true, 520],
    ]) {
      const { b, target, tick } = battle(seat, rival, gap);
      for (let i = 0; i < 66; i++) {
        if (escape && i === 14) target.z += 300;
        tick(i === 2 ? [3, 8] : [], { guard });
        assert.equal(b.planetAge, null, 'rival ' + rival + ', gap ' + gap + ', guard ' + guard);
        assert.equal(b.cut, 0);
      }
      if (rival !== 3) assert.ok(target.hp >= 98.6);
    }
  });

  test(who + ' holds the arena and the round result until the last frame', () => {
    for (const hp of [100, 11]) {
      const { b, a, target, tick } = battle(seat);
      target.hp = hp;
      tick([3, 8]);
      for (let i = 0; i < 25 && b.planetAge == null; i++) tick();
      const clock = b.clock, time = b.time;
      for (let age = 0; age < 222; age++) {
        assert.equal(b.planetAge, age);
        assert.equal(target.hp, Math.max(0, hp - 14));
        assert.equal(b.ending, 0);
        assert.equal(b.clock, clock);
        assert.equal(b.time, time);
        tick([4], { press: 'jab' });
      }
      assert.equal(b.planetAge, null);
      assert.equal(!!b.ending, hp < 14);
      assert.equal(a.followUps.length, 0);
      assert.ok(target.y > 0);
      if (b.ending) assert.equal(b.win, seat);
      else {
        for (let i = 0; i < 100; i++) tick();
        assert.equal(target.hp, 86);
        assert.equal(target.y, 0);
        assert.equal(a.mode, 'idle');
      }
    }
  });
}
