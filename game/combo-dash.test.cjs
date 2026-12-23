'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys, names } = vm.runInNewContext(
  ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8')).join('\n') +
    '\n;({ Battle, FightControls, keys, names })',
  { Sound: { play() {} } },
);

function exchange(id, seat, rival = id === 0 ? 2 : 0, guard = false) {
  const b = new Battle(1, seat ? rival : id, 1, true, seat ? id : rival);
  b.intro = 0;
  const a = b.p[seat],
    r = b.p[1 - seat];
  a.x = a.lastX = seat ? 65 : -65;
  r.x = r.lastX = -a.x;
  const pad = new FightControls(keys[seat]);
  const tap = (n) => {
    const code = keys[seat][n];
    pad.down(code, a, code, b.time);
    pad.up(code);
  };
  const tick = (press = '', other = '') => {
    if (press === 'chase') {
      tap(11);
      tap(5);
    } else if (press === 'jab') tap(4);
    const inputs = [pad.read(1, b.time), { walk: true, guard, press: other }];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  const until = (condition, limit = 60) => {
    for (let t = 0; t < limit && !condition(); t++) tick();
    assert.ok(
      condition(),
      names[id] + ' ' + condition + ' at ' + a.mode + ' ' + a.t + ' vs ' + r.mode,
    );
  };
  const string = (contacts) => {
    for (let t = 0; t < 150 && !(a.pressure >= contacts); t++) tick(t % 10 ? '' : 'jab');
    assert.ok(a.pressure >= contacts, names[id] + ' string did not reach ' + contacts);
  };
  return { b, a, r, tick, until, string };
}

for (const seat of [0, 1]) {
  for (const guard of [false, true]) {
    test(
      'P' + (seat + 1) + ' restarts every fighter’s long string on ' + (guard ? 'block' : 'hit'),
      () => {
        for (let id = 0; id < 6; id++) {
          const { b, a, r, tick, string, until } = exchange(id, seat, id ? 0 : 2, guard);
          string(7);
          const energy = a.energy,
            hits = a.combo,
            exposure = r.exposure;
          tick('chase');
          tick('jab');
          until(() => a.chakraRush === 1, 10);
          assert.equal(a.energy, energy - 10);
          assert.equal(a.combo, hits);
          assert.equal(r.exposure, exposure);
          assert.ok(!a.pressure && !a.route && !a.finisher);
          until(() => a.mode === 'jab' && a.connected, 21);
          assert.equal(a.pressure, 1);
          assert.equal(a.combo, guard ? 0 : hits + 1);
          assert.ok(b.distance(a, r) <= 180);
          until(() => a.mode === 'idle', 42);
        }
      },
    );
  }

  test('P' + (seat + 1) + ' chases a kunai warp before, during or after the dash input', () => {
    for (const timing of ['early', 'same', 'late', 'launched']) {
      const { b, a, r, tick, until, string } = exchange(4, seat);
      // A diagonal, full-arena escape behind the attacker takes longer
      // than the standard input buffer. A stale jab must not fire first.
      a.x = a.lastX = seat ? -1250 : 1250;
      r.x = r.lastX = seat ? -1380 : 1380;
      b.orient();
      b.anchors.push({ owner: r, x: -a.x, z: 870, life: 900 });
      string(1);
      const energy = a.energy,
        hp = r.hp;
      if (timing === 'early') {
        tick('chase');
        tick('jab');
        tick('', 'groundWarp');
      } else if (timing === 'same') {
        tick('chase', 'groundWarp');
        tick('jab');
      } else if (timing === 'late') {
        tick('', 'groundWarp');
        until(() => r.tagged);
        tick('chase');
        tick('jab');
      } else {
        tick('chase');
        until(() => a.chakraRush === 1);
        tick('jab');
        tick('', 'groundWarp');
      }
      until(() => a.chakraRush === 1 && b.distance(a, r) > 2000, 8);
      assert.equal(a.energy, energy - 10);
      assert.equal(b.anchors.length, 0);
      until(() => r.hp < hp, 48);
      assert.equal(a.mode, 'jab');
      assert.ok(b.distance(a, r) <= 160);
    }
  });

  test('P' + (seat + 1) + ' can pay for another reset after a new hit during dash cooldown', () => {
    const { a, tick, string, until } = exchange(5, seat);
    string(1);
    for (let i = 0; i < 2; i++) {
      const energy = a.energy;
      tick('chase');
      tick('jab');
      until(() => a.chakraRush === 1, 8);
      assert.equal(a.energy, energy - 10);
      until(() => a.mode === 'jab' && a.connected, 20);
      assert.ok(a.cd > 0);
    }
  });
}

test('a refused cancel cannot clear fatigue, buy a free dash or fire later', () => {
  const { a, tick, string, until } = exchange(4, 0);
  // Continue from seven earlier contacts without a neutral break.
  a.pressure = 7;
  a.pressureGap = 0;
  string(14);
  a.energy = 9;
  tick('chase');
  until(() => a.notice === 'NEED 10 CHAKRA', 8);
  assert.ok(a.pressure >= 14);
  a.energy = 50;
  until(() => a.mode === 'tired');
  tick('chase');
  until(() => a.mode === 'idle');
  tick();
  assert.equal(a.mode, 'idle');
  assert.equal(a.energy, 50);
});

test('3.28 rules preserve fatigue on a dash during a long chain', () => {
  const { a, b, tick, string, until } = exchange(4, 0);
  b.comboDash = false;
  string(7);
  const energy = a.energy;
  tick('chase');
  until(() => a.chakraRush === 1, 20);
  assert.equal(a.energy, energy - 10);
  assert.ok(a.pressure >= 7);
});

for (const seat of [0, 1]) {
  for (const [rival, escape] of [
    [2, 'selfSwap'],
    [2, 'rivalSwap'],
    [5, 'step'],
  ]) {
    test(
      'P' + (seat + 1) + ' tracks ' + names[rival] + ' ' + escape + ' on the live combat axis',
      () => {
        for (const afterLaunch of [false, true]) {
          const { b, r, a, tick, string, until } = exchange(4, seat, rival);
          string(2);
          if (rival === 5) {
            b.summonLimbo(r);
            r.limbo[1].x = -1190;
            r.limbo[1].z = -750;
            for (const s of r.limbo) s.wait = 90;
          } else {
            b.anchors.push({ owner: r, shuriken: true, x: 1260, z: 880, life: 300 });
          }
          const hp = r.hp,
            meter = a.energy;
          tick('chase', afterLaunch ? '' : escape);
          tick('jab');
          if (afterLaunch) {
            until(() => a.chakraRush === 1, 8);
            tick('', escape);
          }
          until(() => a.chakraRush === 1 && b.distance(a, r) > 1000, 8);
          assert.equal(a.energy, meter - 10);
          until(() => a.mode === 'jab', 35);
          assert.ok(b.distance(a, r) < 160);
          until(() => r.hp < hp, 8);
        }
      },
    );
  }
}

test('a stun from Almighty Push still interrupts the pursuit', () => {
  const { a, r, tick, string, until } = exchange(4, 0, 5);
  string(1);
  const meter = a.energy;
  tick('chase', 'step');
  until(() => r.mode === 'repulse');
  assert.equal(a.mode, 'hit');
  assert.equal(a.energy, meter);
  until(() => !a.stun);
  tick();
  assert.equal(a.energy, meter);
  assert.ok(!a.chakraRush);
});
