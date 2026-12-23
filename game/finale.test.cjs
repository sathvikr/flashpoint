'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { Battle, NetMatch, names } = vm.runInNewContext(
  ['battle', 'netcode'].map((name) => readFileSync(__dirname + '/' + name + '.js', 'utf8'))
    .join('\n') + '\n;({ Battle, NetMatch, names })',
  { Sound: { play() {} } },
);

function duel(id, seat = 0, opponent = id ? 0 : 2) {
  const b = new Battle(3, seat ? opponent : id, 1, true, seat ? id : opponent);
  b.localSeat = seat;
  b.netSeed = 340;
  b.intro = 0;
  b.p[0].x = -65;
  b.p[1].x = 65;
  const hero = b.p[seat], target = b.p[1 - seat];
  function tick(press = '', response = {}) {
    const inputs = [{ dir: 0, depth: 0, press }, { dir: 0, depth: 0, press: '', ...response }];
    b.tick(seat ? inputs.reverse() : inputs);
  }
  function chain(branch = 'jab', response = {}, taps = id === 3 ? 7 : 8) {
    const fork = id === 3 ? 3 : 4;
    for (let n = 0; n < 220 && !b.finale; n++) {
      const tap = n / 13;
      tick(Number.isInteger(tap) && tap < taps ? (tap === fork ? branch : 'jab') : '', response);
    }
  }
  return { b, hero, target, tick, chain };
}

for (let id = 0; id < 6; id++) {
  for (const seat of [0, 1]) {
    test(names[id] + ' P' + (seat + 1) + ' confirms straight, rising and low finishes exactly once', () => {
      for (const [key, route] of [['jab', 'neutral'], ['rise', 'up'], ['heavy', 'down']]) {
        const { b, hero, target, chain, tick } = duel(id, seat);
        chain(key);
        assert.equal(b.finale?.attacker, id);
        assert.equal(b.finale.target, target.id);
        assert.equal(b.finale.route, route);
        assert.equal(b.finale.ko, false);
        assert.ok(hero.combo >= 10);
        const { time, clock } = b;
        const hp = target.hp;
        const first = b.finale;
        for (let i = 0; i < 44; i++) {
          assert.equal(b.finale.age, i);
          tick(i < 30 ? 'nova' : '');
          assert.equal(b.clock, clock);
          assert.equal(b.time, time);
          assert.equal(target.hp, hp);
        }
        assert.equal(first.age, 0, 'snapshot was mutated');
        assert.equal(b.finale, null);
        for (let i = 0; i < 50; i++) {
          tick();
          assert.equal(b.finale, null);
          assert.notEqual(hero.mode, 'tired');
          assert.equal(target.hp, hp);
        }
        assert.ok(b.clock < clock);
      }
    });
  }

  test(names[id] + ' knockout shows the attacker, awards one point and returns to round two', () => {
    const { b, target, tick } = duel(id);
    target.hp = 0.5;
    tick('jab');
    for (let i = 0; i < 14 && !b.ending; i++) tick();
    assert.equal(b.finale?.attacker, id);
    assert.equal(b.finale.ko, true);
    for (let i = 0; i < 44; i++) {
      tick();
      assert.equal(b.ending, 1);
      assert.equal(b.score[0], 1);
    }
    for (let i = 0; i < 111; i++) tick();
    assert.equal(b.finale, null);
    assert.equal(b.round, 2);
    assert.equal(b.score[0], 1);
  });
}
test('No insert for an opener, a whiff, a block, a double, Kamui or an old room', () => {
  for (const scenario of ['opener', 'whiff', 'guard', 'double', 'phase', 'legacy']) {
    const { b, hero, target, chain } = duel(1, 0, scenario === 'double' ? 3 : scenario === 'phase' ? 4 : 0);
    if (scenario === 'legacy') b.finaleKit = false;
    if (scenario === 'whiff') {
      hero.x = -1300;
      target.x = 1300;
    }
    chain('jab', { guard: ['guard', 'double', 'phase'].includes(scenario) }, scenario === 'opener' ? 4 : 8);
    assert.equal(b.finale, null, scenario);
    if (scenario === 'legacy') assert.ok(target.hp < 90);
    if (scenario === 'opener') assert.ok(target.hp < 100);
  }
});
test('Rollback revisits contact and recoil without repeating damage or losing a frame', () => {
  const { b, tick, chain } = duel(5, 1);
  const net = new NetMatch({ battle: b, seat: 1, seed: 340 });
  chain();
  for (let i = 0; i < 14; i++) tick();
  const snap = net.snapshot();
  const replay = () => {
    const checks = [];
    for (let i = 0; i < 60; i++) {
      tick();
      checks.push(net.checksum());
    }
    return checks;
  };
  const first = replay();
  net.restore(snap);
  assert.equal(b.finale.age, 14);
  assert.deepEqual(replay(), first);
});
