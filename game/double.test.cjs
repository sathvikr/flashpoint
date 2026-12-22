'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(__dirname + '/battle.js', 'utf8');
const Battle = require('node:vm').runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const retreat = { guard: true, depth: 1 };
function match(seat, id = 0, gap = 650) {
  const game = new Battle(3, seat ? id : 3, 1, true, seat ? 3 : id);
  game.netSeed = 123;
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
  const label = 'P' + (seat + 1) + ' ';
  test(label + 'double rushes in while Itachi retreats, then disappears during hit-stop', () => {
    const { game, itachi, rival, tick, until } = match(seat, 0, 480);
    itachi.z = 180;
    rival.z = -180;
    const start = itachi.x;
    tick();
    assert.equal(itachi.mode, 'dash');
    assert.ok(Math.abs(itachi.veil.x) > Math.abs(start));
    until(() => rival.illusionDamage > 0);
    assert.ok(game.stop > 0 && itachi.veil && rival.mode !== 'idle');
    assert.equal(rival.hp, 100);
    const { x, z, energy } = itachi.veil;
    tick({});
    until(() => !itachi.veil, {});
    assert.deepEqual([itachi.x, itachi.z, itachi.energy], [x, z, energy]);
    assert.deepEqual([itachi.combo, itachi.link, itachi.gained], [0, 0, 0]);
    assert.equal(itachi.move, undefined);
    assert.equal(rival.illusionDamage, undefined);
    assert.equal(rival.hp, 100);
  });
  test(label + 'Normal double confirms a full chain with normal-looking damage on any difficulty', () => {
    const sequences = [];
    for (const level of [0, 1, 2]) {
      const { game, itachi, rival, tick } = match(seat, 0, 135);
      game.level = level;
      const hits = [];
      for (let i = 0; i < 150; i++) {
        const before = rival.illusionDamage;
        tick();
        if (before !== rival.illusionDamage) hits.push([i, itachi.mode, rival.illusionDamage]);
        assert.equal(rival.hp, 100);
        assert.equal(rival.energy, 50);
        assert.equal(rival.exposure, 0);
        assert.equal(rival.tsuku, 0);
      }
      assert.deepEqual(hits.slice(0, 3).map(([, move]) => move), ['jab', 'kick', 'cross']);
      assert.equal(hits[0][2], 1.76);
      assert.ok(hits.some(([, move]) => move === 'chain'));
      sequences.push(hits);
    }
    assert.deepEqual(sequences[0], sequences[1]);
    assert.deepEqual(sequences[2], sequences[1]);
  });
  test(label + 'damage in both directions disappears when the caster switches to crows', () => {
    const { itachi, rival, tick, until } = match(seat);
    tick(retreat, { press: 'shot' });
    until(() => itachi.hp < 100);
    assert.equal(itachi.mode, 'hit');
    assert.equal(itachi.veil.hp, 100);
    until(() => rival.illusionDamage > 0);
    const saved = itachi.veil.energy;
    tick({ press: 'step', depth: 1, guard: true });
    until(() => itachi.flight, {});
    assert.equal(itachi.veil, null);
    assert.equal(itachi.hp, 100);
    assert.ok(Math.abs(itachi.energy - (saved - 20)) < 0.01);
    assert.equal(rival.hp, 100);
    assert.equal(rival.illusionDamage, undefined);
  });
  test(label + 'the double cannot KO a rival or steal a timeout', () => {
    const { game, itachi, rival, until } = match(seat, 0, 135);
    rival.hp = rival.red = 1;
    itachi.hp = 0.5;
    game.clock = 108;
    until(() => rival.illusionDamage > 1);
    assert.equal(rival.hp, 1);
    assert.equal(game.ending, 0);
    until(() => game.ending);
    assert.equal(game.win, 1 - seat);
    assert.equal(rival.hp, 1);
    assert.equal(rival.illusionDamage, undefined);
    assert.equal(itachi.veil, null);
  });
  test(label + 'Ultra Instinct still dodges and counters the double', () => {
    const { itachi, rival, tick, until } = match(seat, 1, 135);
    for (let i = 0; i < 130; i++) tick(retreat, { guard: true });
    assert.equal(rival.hp, 100);
    assert.equal(rival.illusionDamage, undefined);
    assert.equal(rival.instinctHits, 0);
    rival.instinctHits = 4;
    until(() => rival.mode === 'riposte');
    assert.equal(itachi.veil.hp, 100);
    assert.equal(rival.instinctHits, 0);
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
  game.roll = (n) => n * 0.4;
  itachi.defend = 100;
  itachi.wait = 150;
  tick({});
  assert.ok(itachi.veil);
  until(() => itachi.combo === 1, {});
  assert.ok(itachi.veil && rival.hp === 100 && rival.illusionDamage > 0);
  until(() => !itachi.veil, {});
  assert.equal(itachi.defend, 0);
  tick({});
  assert.equal(itachi.veil, null);
});
test('only the double’s projectiles and flames vanish, even if a real shot lands during E', () => {
  const { game, itachi, rival } = match(0, 0, 135);
  const real = match(0, 0, 135);
  real.game.shoot(real.itachi, real.rival, 'shot');
  real.game.projectiles();
  assert.ok(real.rival.hp < 100);
  game.shoot(itachi, rival, 'shot');
  game.blackFire(rival, 3);
  game.conceal(itachi);
  game.projectiles();
  assert.equal(rival.hp, real.rival.hp);
  game.shoot(itachi, rival, 'blackfire');
  game.projectiles();
  assert.ok(rival.illusionDamage > 0);
  assert.equal(game.zones.length, 2);
  const flame = game.zones.find((z) => z.illusory);
  flame.wait = 0;
  const before = rival.illusionDamage;
  game.hazards();
  assert.ok(rival.illusionDamage > before);
  assert.equal(rival.hp, real.rival.hp);
  assert.equal(rival.energy, real.rival.energy);
  game.shoot(itachi, rival, 'fan');
  game.reveal(itachi, rival);
  assert.equal(game.shots.length, 0);
  assert.equal(game.zones.length, 1);
  assert.equal(game.zones[0].illusory, undefined);
  assert.equal(rival.illusionDamage, undefined);
  assert.equal(rival.hp, real.rival.hp);
  game.zones[0].wait = 0;
  game.hazards();
  assert.ok(rival.hp < real.rival.hp);
});

test('exhaustion, suppression and rewind discard projected hits and lingering attacks', () => {
  for (const id of [0, 1, 2]) {
    const { game, itachi, rival, tick } = match(0, id, 140);
    tick();
    game.strike(itachi, rival, [0, 0, 0, 0, 6], 'jab');
    game.shoot(itachi, rival, 'blackfire');
    game.blackFire(game.shots[0], 3);
    assert.ok(rival.illusionDamage > 0);
    assert.ok(game.zones.length && game.shots.length);
    if (id === 0) {
      itachi.veil.energy = 0;
      for (let n = 0; n < 8 && itachi.veil; n++) tick();
    } else if (id === 1) {
      rival.energy = 100;
      game.temporalDoOver(rival, itachi);
    } else game.chooseGenjutsu(rival, itachi, 'shot');
    assert.equal(itachi.veil, null);
    assert.equal(rival.hp, 100);
    assert.equal(rival.illusionDamage, undefined);
    assert.equal(game.shots.length + game.zones.length, 0);
  }
});

test('reflected shuriken cannot leave phantom HP on the real Itachi', () => {
  for (const lands of [true, false]) {
    const { game, itachi, rival } = match(0, 1, 135);
    game.conceal(itachi);
    game.shoot(itachi, rival, 'shot');
    game.raiseBarrier(rival);
    game.projectiles();
    assert.equal(game.shots[0].owner, rival);
    if (lands) {
      for (let i = 0; i < 5; i++) game.projectiles();
      assert.ok(itachi.hp < 100);
    }
    game.reveal(itachi, rival);
    assert.equal(game.shots.length, 0);
    assert.equal(itachi.hp, 100);
    assert.equal(itachi.illusionDamage, undefined);
  }
});

for (const seat of [0, 1]) {
  const label = 'P' + (seat + 1) + ' ';
  test(label + 'a distant double charges normally and returns half to the moving caster', () => {
    const { game, itachi, rival, tick } = match(seat, 0, 1000);
    const start = itachi.x;
    for (let t = 0; t < 15; t++) tick({ guard: true, depth: -1 });
    assert.equal(itachi.mode, 'charge');
    assert.equal(itachi.energy, 50);
    const real = itachi.veil;
    assert.equal(real.energy, 50 - 15 * 0.025);
    for (let t = 0; t < 60; t++) tick({ guard: true, depth: -1 });
    assert.equal(itachi.x, start);
    assert.equal(itachi.energy, 70);
    assert.equal(real.energy, 50 + 10 - 75 * 0.025);
    assert.ok(game.distance(real, rival) < 600, 'hidden movement does not trigger the dash');
    tick({});
    assert.equal(itachi.veil, null);
    assert.equal(itachi.energy, real.energy);
    assert.equal(itachi.x, real.x);
  });
  test(label + 'double switches from charge to an opening dash within reach, then charges again', () => {
    const { game, itachi, rival, tick, until } = match(seat, 0, 667);
    for (let i = 0; i < 40; i++) tick();
    assert.equal(itachi.mode, 'charge');
    const before = itachi.veil.energy;
    rival.x = itachi.x + (seat ? -666 : 666);
    tick();
    assert.equal(itachi.mode, 'dash');
    assert.equal(itachi.veil.energy, (Math.round(before * 600) - 15) / 600);
    until(() => rival.illusionDamage > 0);
    assert.equal(rival.hp, 100);
    rival.x = seat ? -1400 : 1400;
    until(() => itachi.mode === 'charge');
    assert.ok(game.distance(itachi, rival) > 666);
  });
}

test('a full projected bar never cuts off real gain and neither meter overflows', () => {
  const { itachi, rival, tick } = match(0, 0, 1800);
  itachi.energy = 85;
  for (let t = 0; t < 75; t++) tick();
  assert.equal(itachi.energy, 100);
  assert.equal(itachi.veil.energy, 85 + 10 - 75 * 0.025);
  for (let t = 0; t < 140; t++) tick();
  assert.equal(itachi.energy, 100);
  assert.equal(itachi.veil.energy, 100);
  assert.equal(itachi.mode, 'charge');
  assert.equal(rival.hp, 100);
  tick({});
  assert.equal(itachi.energy, 100);
});

test('hitting the charging double interrupts the transfer without damaging the caster', () => {
  const { itachi, tick, until } = match(0, 0, 970);
  for (let i = 0; i < 25; i++) tick();
  assert.equal(itachi.mode, 'charge');
  tick(retreat, { press: 'shot' });
  until(() => itachi.stun > 0);
  const energy = itachi.veil.energy;
  until(() => itachi.mode === 'charge');
  assert.ok(itachi.veil.energy < energy);
  assert.equal(itachi.veil.hp, 100);
  assert.ok(itachi.hp < 100);
});

test('older rooms still dash at long range', () => {
  const { game, itachi, tick } = match(0, 0, 1700);
  game.doubleCharge = false;
  tick();
  assert.equal(itachi.mode, 'dash');
  assert.equal(itachi.veil.energy, 49.975);
});
