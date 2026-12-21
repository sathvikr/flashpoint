'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(__dirname + '/battle.js', 'utf8');
const Battle = require('node:vm').runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const retreat = { guard: true, depth: 1 };
function match(seat, id = 0, gap = 650) {
  const game = new Battle(1, seat ? id : 3, 1, true, seat ? 3 : id);
  game.intro = 0;
  const itachi = game.p[seat],
    rival = game.p[1 - seat];
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const tick = (self = retreat, foe = {}) => {
    const input = [self, foe].map((cmd) => ({ dir: 0, depth: 0, walk: true, press: '', ...cmd }));
    game.tick(seat ? input.reverse() : input);
  };
  function until(done, self = retreat, foe = {}) {
    for (let t = 0; t < 300 && !done(); t++) tick(self, foe);
    assert.ok(done(), 'condition never reached: ' + done);
  }
  return { game, itachi, rival, tick, until };
}
for (const seat of [0, 1]) {
  test(
    'P' +
      (seat + 1) +
      ' double closes across the arena and hands off its single jab during hit-stop',
    () => {
      const { game, itachi, rival, tick, until } = match(seat, 0, 1500);
      itachi.z = 640;
      rival.z = -590;
      const start = itachi.x;
      tick();
      assert.equal(itachi.mode, 'dash');
      assert.ok(Math.abs(itachi.veil.x) > Math.abs(start));
      const seen = new Set();
      for (let t = 0; t < 320 && itachi.combo === 0; t++) {
        tick(retreat, { dir: t < 95 ? 1 : 0 });
        seen.add(itachi.mode);
      }
      assert.ok(seen.has('jab'));
      for (const m of ['kick', 'cross', 'chain', 'heavy']) assert.ok(!seen.has(m), m);
      assert.equal(itachi.combo, 1);
      assert.ok(game.stop > 0 && itachi.veil && rival.hp < 100);
      assert.ok(itachi.energy > 50 && itachi.veil.energy < 50);
      const hp = rival.hp,
        { x, z, energy } = itachi.veil;
      tick({});
      until(() => !itachi.veil, {});
      assert.deepEqual([itachi.x, itachi.z, itachi.energy], [x, z, energy]);
      assert.equal(itachi.combo, 1);
      assert.equal(itachi.move, undefined);
      assert.equal(rival.hp, hp);
      for (let t = 0; t < 60; t++) tick({});
      assert.equal(itachi.combo, 0);
      assert.equal(rival.hp, hp);
    },
  );
  test(
    'P' +
      (seat + 1) +
      ' double takes a projectile, resumes attacking and can be dismissed into crows',
    () => {
      const { itachi, rival, tick, until } = match(seat);
      tick(retreat, { press: 'shot' });
      until(() => itachi.hp < 100);
      assert.equal(itachi.mode, 'hit');
      assert.equal(itachi.veil.hp, 100);
      until(() => rival.hp < 100);
      const hp = rival.hp,
        saved = itachi.veil.energy;
      tick({ press: 'step', depth: 1, guard: true });
      until(() => itachi.flight, {});
      assert.equal(itachi.veil, null);
      assert.equal(itachi.hp, 100);
      assert.ok(Math.abs(itachi.energy - (saved - 20)) < 0.01);
      assert.equal(rival.hp, hp);
    },
  );
  test('P' + (seat + 1) + ' double can score a KO but cannot hit through Ultra Instinct', () => {
    const { game, itachi, rival, until } = match(seat);
    rival.hp = 1;
    until(() => game.ending);
    assert.equal(rival.hp, 0);
    assert.equal(itachi.veil, null);
    const vsWhis = match(seat, 1);
    for (let i = 0; i < 130; i++) vsWhis.tick(retreat, { guard: true });
    assert.equal(vsWhis.rival.hp, 100);
    assert.equal(vsWhis.rival.instinctHits, 0);
    vsWhis.rival.instinctHits = 4;
    vsWhis.until(() => vsWhis.rival.mode === 'riposte');
    assert.equal(vsWhis.itachi.veil.hp, 100);
    assert.equal(vsWhis.rival.instinctHits, 0);
  });
}
test('a long cast cannot restore pre-cast hit and meter gain counters', () => {
  const { itachi, tick, until } = match(0, 0, 1500);
  itachi.combo = 2;
  itachi.link = 13;
  itachi.gained = 7;
  for (let i = 0; i < 25; i++) tick(retreat, { guard: true });
  assert.ok(itachi.veil);
  assert.equal(itachi.combo, 0);
  until(() => !itachi.veil, {});
  assert.deepEqual([itachi.combo, itachi.link, itachi.gained], [0, 0, 0]);
});
test('CPU Itachi continues his feint through hit-stop and releases it once', () => {
  const { game, itachi, rival, tick, until } = match(1, 0, 128);
  game.kind = 0;
  itachi.defend = 100;
  itachi.wait = 150;
  tick({});
  assert.ok(itachi.veil);
  until(() => itachi.combo === 1, {});
  assert.ok(itachi.veil && rival.hp < 100);
  until(() => !itachi.veil, {});
  assert.equal(itachi.defend, 0);
  tick({});
  assert.equal(itachi.veil, null);
});
test('the double hesitates, misses a retreat and leaves a full opening without chasing', () => {
  for (const seat of [0, 1]) {
    const { itachi, rival, tick } = match(seat, 0, 130);
    tick();
    for (let t = 1; t < 24; t++) {
      tick(retreat, { depth: 1 });
      assert.equal(itachi.mode, 'idle');
    }
    tick(retreat, { depth: 1 });
    assert.equal(itachi.mode, 'jab');
    for (let i = 0; i < 85; i++) {
      tick();
      assert.ok(['jab', 'idle'].includes(itachi.mode));
    }
    assert.equal(itachi.mode, 'idle');
    assert.equal(itachi.combo, 0);
    assert.equal(rival.hp, 100);
    tick({});
    assert.equal(itachi.doubleJabAt, undefined);
  }
});
test('the double uses single punches, even against a blocking opponent on Hard', () => {
  for (const guard of [false, true]) {
    const { game, itachi, rival, tick } = match(0, 0, 125);
    game.level = 2;
    const attacks = [];
    for (let t = 0; t < 375; t++) {
      tick(retreat, { guard });
      if (itachi.move && itachi.t === 0 && !game.stop) {
        assert.equal(itachi.mode, 'jab');
        attacks.push(t);
      }
      assert.ok(itachi.combo <= 1);
      if (guard) assert.equal(rival.stun > 0 && rival.mode === 'hit', false);
    }
    assert.ok(attacks.length >= 2 && attacks.length <= 4);
    for (let i = 1; i < attacks.length; i++) assert.ok(attacks[i] - attacks[i - 1] >= 114);
    if (!guard) assert.ok(rival.hp >= 94 && rival.hp < 100);
  }
});
