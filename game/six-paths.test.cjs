'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
  Sound: { play() {} },
});
function duel(id, seat, gap, current = true) {
  const b = new Battle(3, seat ? 0 : id, 1, true, seat ? id : 0);
  b.localSeat = seat;
  b.intro = 0;
  b.netSeed = 328;
  if (!current) b.sixPaths = false;
  const a = b.p[seat],
    r = b.p[1 - seat];
  a.x = a.lastX = ((seat ? 1 : -1) * gap) / 2;
  r.x = r.lastX = -a.x;
  function step(press = '', guard = false) {
    const inputs = [
      { press, walk: true },
      { guard, walk: true },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
  }
  function until(done, guard = false) {
    for (let i = 0; i < 180 && !done(); i++) step('', guard);
    assert.ok(done(), String(done) + ' in ' + a.mode + ' at ' + a.t + ' vs ' + r.mode);
  }
  return { a, r, b, step, until };
}
for (const seat of [0, 1]) {
  const player = 'P' + (seat + 1) + ' ';
  for (const [id, art, reach] of [
    [2, 'skeletal crush', 204],
    [3, 'crow cross-up', 204],
    [4, 'chain lash', 370],
    [5, 'universal pull', 630],
  ]) {
    test(player + art + ' catches guard, moves the victim and scores one throw', () => {
      const { a, r, b, step, until } = duel(id, seat, reach - 4);
      const start = a.x;
      step('grab', true);
      until(() => a.mode === 'throw' && a.t === 25, true);
      if (id === 3) assert.ok(a.throwCrossed && (r.x - a.x) * start > 0);
      else assert.ok(r.y >= 40, 'victim lifted');
      if (id >= 4) {
        assert.ok(b.distance(a, r) < 180);
        assert.equal(start, a.x);
      }
      assert.equal(r.hp, 100);
      until(() => a.mode === 'idle', true);
      assert.equal(r.hp, 93);
      assert.equal(r.mode, 'down');
      assert.equal(r.y, 0);
      assert.ok(!a.grip);
      const miss = duel(id, seat, reach + 8);
      miss.step('grab', true);
      miss.until(() => miss.a.mode === 'idle', true);
      assert.equal(miss.r.hp, 100);
    });
  }
  test(player + 'Susanoo sword reaches down a locked lane without teleporting Madara', () => {
    for (const offset of [0, 460]) {
      const { a, r, step, until } = duel(5, seat, 1050);
      const start = a.x;
      step('barrage');
      assert.equal(a.energy, 20);
      until(() => a.t === 16);
      assert.ok(a.cleave);
      r.z = r.lastZ = offset;
      until(() => a.t === 23);
      assert.equal(r.hp, 100);
      step();
      assert.equal(r.hp, offset ? 100 : 93);
      assert.equal(a.x, start);
      until(() => a.mode === 'idle');
      assert.equal(r.hp, offset ? 100 : 93);
      assert.ok(!a.cleave);
    }
  });
  test(
    player + 'three independent Heavenfall impacts on locked positions, including partial escapes',
    () => {
      for (const escape of [0, 1, 3]) {
        const { a, r, step, until } = duel(5, seat, 1200);
        step('nova');
        assert.equal(a.meteors?.length, 3);
        assert.equal(a.energy, 0);
        const locks = JSON.stringify(a.meteors);
        for (const [i, t] of [28, 41, 54].entries()) {
          until(() => a.t === t - 1);
          if (i === escape) r.x = r.lastX = a.x;
          assert.equal(JSON.stringify(a.meteors), locks);
          step();
          assert.ok(
            Math.abs(r.hp - [100, 97.2, 94.4, 90.48][Math.min(i + 1, escape)]) < 0.001,
            'HP ' + r.hp + ' on impact ' + i,
          );
        }
        until(() => a.mode === 'idle');
        assert.ok(!a.meteors);
      }
    },
  );
  test(player + '3.27 rooms keep short grabs, Limbo Assault and single Heavenfall', () => {
    for (const press of ['grab', 'barrage', 'nova']) {
      const { a, r, step, until } = duel(5, seat, 500, false);
      step(press);
      assert.ok(!a.cleave && !a.meteors);
      until(() => a.mode === 'idle');
      assert.equal(r.hp, press === 'grab' ? 100 : press === 'nova' ? 90.48 : 93);
    }
  });
}
