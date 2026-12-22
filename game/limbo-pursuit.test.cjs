'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, movement } = vm.runInNewContext(
  readFileSync(__dirname + '/battle.js', 'utf8') + '\n;({ Battle, movement })',
  { Sound: { play() {} } },
);

function chase(seat, enabled = true) {
  const b = new Battle(3, seat ? 0 : 5, 1, true, seat ? 5 : 0);
  b.intro = 0;
  b.localSeat = seat;
  b.netSeed = 319;
  b.limboPressure = enabled;
  const m = b.p[seat],
    rival = b.p[1 - seat];
  m.x = m.lastX = seat ? 1000 : -1000;
  rival.x = rival.lastX = seat ? -200 : 200;
  const tick = (opponent = {}) => b.tick(seat ? [opponent, {}] : [{}, opponent]);
  b.summonLimbo(m);
  const [front, reserve, left, right] = m.limbo;
  return { b, rival, tick, reserve, attackers: [front, left, right] };
}

for (const seat of [0, 1]) {
  test('All three shadows sprint on summon and catch a runner in seat ' + (1 - seat), () => {
    const { b, rival, tick, reserve, attackers } = chase(seat);
    const retreat = { walk: true, depth: 1 };
    tick(retreat);
    for (const s of attackers) {
      assert.equal(s.mode, 'dash');
      assert.ok(Math.abs(b.distance(s, { x: s.lastX, z: s.lastZ }) - movement[5].dash) < 1e-8);
    }
    const close = new Set();
    for (let t = 1; t <= 48; t++) {
      tick(retreat);
      for (const s of attackers) if (b.distance(s, rival) <= 160) close.add(s);
      assert.ok(['idle', 'run'].includes(reserve.mode));
    }
    assert.equal(close.size, 3);
    assert.ok(rival.hp < 100);
    assert.ok(Math.abs(rival.x) < 1400);
  });

  test(
    'Shadows turn in pursuit and dash again when a fighter escapes in seat ' + (1 - seat),
    () => {
      const { b, rival, tick, attackers } = chase(seat);
      const block = { guard: true };
      for (let i = 0; i < 5; i++) tick(block);
      rival.z = rival.lastZ = 790;
      tick(block);
      for (const s of attackers) assert.ok(s.z > s.lastZ);
      for (let i = 0; i < 7; i++) tick(block);
      rival.x = rival.lastX = seat ? -1200 : 1200;
      const dashed = new Set();
      for (let i = 0; i < 10; i++) {
        tick(block);
        for (const s of attackers) if (s.mode === 'dash' && s.t === 0) dashed.add(s);
      }
      assert.equal(dashed.size, 3);
      for (let i = 0; i < 70; i++) tick(block);
      for (const s of attackers) assert.ok(b.distance(s, rival) < 180);
      assert.equal(rival.hp, 100);
      assert.equal(rival.guard, 0);
    },
  );
}

test('Earlier rooms keep the original delayed approach', () => {
  const { attackers, tick } = chase(0, false);
  for (let i = 0; i < 9; i++) tick();
  for (const s of attackers) assert.equal(s.mode, 'run');
  tick();
  assert.equal(attackers[0].mode, 'dash');
  assert.equal(attackers[1].mode, 'run');
});
