'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
  Sound: { play() {} },
});

const guard = { guard: true };
const dance = { press: 'barrage', dance: true, depth: -1 };
const hold = { dance: true, depth: -1 };

function duel(left, right, gap = 130, legacy = false) {
  const game = new Battle(1, left, 1, true, right);
  if (legacy) game.balance318 = false;
  game.intro = 0;
  game.netSeed = 318;
  const [a, b] = game.p;
  a.x = -gap / 2;
  b.x = gap / 2;
  const tick = (p = {}, q = {}) =>
    game.tick(
      [p, q].map((v) => ({
        dir: 0,
        depth: 0,
        walk: true,
        ...(typeof v === 'string' ? { press: v } : v),
      })),
    );
  const until = (done, p, q) => {
    for (let i = 0; i < 100 && !done(); i++) tick(p, q);
    assert.ok(done(), 'timed out in ' + a.mode + ' vs ' + b.mode);
  };
  const plant = (x = b.x - 110) => game.plant({ id: a.id, owner: a, x, z: 0 });
  return { game, a, b, tick, until, plant };
}

for (const legacy of [false, true]) {
  const version = legacy ? '3.17 room • ' : '3.18 • ';
  test(version + 'Minato keeps the same five-blade startup and recovers on the right frame', () => {
    const { game, a, tick, until } = duel(0, 3, 1980, legacy);
    tick('fan');
    until(() => game.shots.length);
    assert.equal(a.t, 11);
    assert.equal(game.shots.length, 5);
    until(() => a.t === (legacy ? 38 : 31));
    assert.equal(a.mode, 'fan');
    tick();
    assert.equal(a.mode, 'idle');
  });

  test(version + 'Whis interrupts a real J string on the threshold hit and ripostes once', () => {
    const { a, b, tick, until } = duel(0, 1, 130, legacy);
    let contacts = 0;
    for (let i = 0; i < 100 && b.mode !== 'riposte'; i++) {
      const before = b.hp;
      tick(i % 12 === 0 ? 'jab' : '');
      if (b.hp < before) contacts++;
    }
    assert.equal(b.mode, 'riposte');
    assert.equal(contacts, legacy ? 4 : 6);
    assert.equal(b.instinctHits, 0);
    assert.ok(a.broken);
    until(() => a.hp < 100);
    assert.equal(a.hp, legacy ? 97.36 : 98.46);
  });

  test(version + 'Sasuke pays five Chakra for a swap with one delayed aftercut', () => {
    const { game, a, b, tick, until } = duel(2, 0, 570, legacy);
    tick('step');
    assert.equal(a.energy, 45);
    assert.equal(a.swapCD, 90);
    assert.equal(b.hp, 100);
    until(() => b.hp < 100);
    assert.equal(game.beat.attack, 'rift');
    until(() => !game.zones.length);
    assert.equal(b.hp, legacy ? 98.46 : 97.91);
  });

  test(version + 'Itachi lands both hits of his J opener', () => {
    const { a, b, tick, until } = duel(3, 0, 130, legacy);
    tick('jab');
    until(() => b.hp < 100);
    assert.equal(b.hp, legacy ? 98.68 : 98.24);
    tick('jab');
    until(() => a.combo === 2);
    assert.equal(a.mode, 'kick');
    assert.equal(b.hp, legacy ? 96.92 : 96.04);
  });

  test(version + 'Mirror redirects a Flash Dance slash into real self-damage only', () => {
    const { a, b, game, plant, tick, until } = duel(0, 3, 800, legacy);
    plant();
    tick(dance);
    until(() => a.t === 4, hold);
    tick(hold, 'eyeCounter');
    assert.equal(game.mirror.left, 47);
    until(() => a.hp < 100, hold);
    assert.equal(a.hp, legacy ? 97 : 98.5);
    assert.equal(b.hp, 100);
    assert.equal(b.energy, 35);
    assert.equal(game.anchors.length, 0, 'a hit on Mirror is distinct from hitting the E double');
  });

  test(version + 'Forest Eruption retains its startup, range and 75 Chakra cost', () => {
    const { a, b, tick, until, game } = duel(4, 0, 1980, legacy);
    game.specialTiers = false;
    a.energy = 100;
    tick('nova');
    until(() => b.hp < 100);
    assert.equal(a.t, 9);
    assert.equal(a.energy, 25);
    assert.equal(b.hp, legacy ? 85 : 90);
  });

  test(version + 'Obito pays once per phase, even when re-entering immediately', () => {
    const { a, tick } = duel(4, 0, 130, legacy);
    for (let i = 0; i < 60; i++) tick(guard);
    assert.equal(a.phaseTicks, 60);
    assert.equal(a.energy, legacy ? 48.5 : 45.5);
    tick();
    tick(guard);
    assert.equal(a.phaseTicks, 1);
    assert.equal(a.energy, legacy ? 48.475 : 42.475);
  });

  test(
    version + 'a buffered phase escape uses the hit-stun price instead of the neutral price',
    () => {
      const { b, tick, until } = duel(0, 4, 130, legacy);
      tick('jab');
      until(() => b.mode === 'hit');
      const before = Math.round(b.energy * 600);
      tick({}, guard);
      until(() => b.phaseTicks, {}, guard);
      assert.equal(b.stun, 0);
      assert.equal(before - Math.round(b.energy * 600), (legacy ? 0 : 8 * 600) + 15);
      tick({}, guard);
      assert.equal(before - Math.round(b.energy * 600), (legacy ? 0 : 8 * 600) + 30);
    },
  );
}

for (const [id, name, energy] of [
  [1, 'Ultra Instinct', 29.8],
  [3, 'the E double', 37.75],
  [4, 'Kamui', 34.75],
]) {
  test(
    'Flash Dance pressures ' + name + ' and returns the spent kunai with its original lifespan',
    () => {
      const { game, a, b, tick, until, plant } = duel(0, id, 800);
      plant();
      const blade = game.anchors[0];
      blade.life = 300;
      tick(dance, guard);
      assert.equal(game.anchors.length, 0);
      until(() => a.t === 9, hold, guard);
      assert.equal(a.energy, 47);
      const real = b.veil || b;
      assert.equal(real.hp, 100);
      assert.equal(+real.energy.toFixed(3), energy);
      assert.equal(game.anchors.length, 1);
      const retry = game.anchors[0];
      assert.equal(retry.owner, a);
      assert.equal(retry.x, blade.x);
      assert.ok(retry.retried);
      assert.ok(retry.life > 0 && retry.life < 300);
    },
  );
}

test('each kunai gets just one retry, including continuous W+I against a phased target', () => {
  const { game, a, b, tick, plant } = duel(0, 4, 800);
  b.energy = 100;
  plant(290);
  plant(-735);
  tick(dance, guard);
  for (let i = 1; i < 40; i++) tick(hold, guard);
  // Far blade, retry of the far blade, then the near blade's finishing spin.
  assert.equal(a.energy, 41);
  assert.equal(b.energy, 100 - 3 - 40 * 0.025 - 3 * 12);
  assert.equal(game.anchors.length, 1);
  assert.equal(game.anchors[0].x, 290);
  assert.ok(game.anchors[0].retried);
});

test('a normal block cannot refund a blade or drain Chakra', () => {
  const { game, b, tick, until, plant } = duel(0, 2, 800);
  plant();
  tick(dance, guard);
  until(() => b.hp < 100, hold, guard);
  assert.ok(b.energy >= 50);
  assert.equal(game.anchors.length, 0);
});

test('Whis pays for one fresh dodge even if overlapping contacts arrive together', () => {
  const { game, a, b, tick } = duel(0, 1);
  tick({}, guard);
  const before = b.energy;
  assert.equal(game.defendWhis(a, b, null, 1), 'dodge');
  assert.equal(game.defendWhis(a, b, null, 1), 'dodge');
  assert.equal(b.energy, before - 8);
});

test('Obito cannot buy a mid-hit escape with just the neutral entry cost', () => {
  const { game, b, tick, until } = duel(0, 4);
  tick('jab');
  until(() => b.mode === 'hit');
  b.energy = 4;
  until(() => game.stop === 0, {}, guard);
  tick({}, guard);
  assert.equal(b.mode, 'hit');
  assert.ok(b.stun > 0 && !b.phaseTicks);
  assert.equal(b.energy, 4);
});

test('a 3.17 dodge neither refunds a blade nor charges extra Ki', () => {
  const { game, a, b, tick, until, plant } = duel(0, 1, 800, true);
  plant();
  tick(dance, guard);
  until(() => a.t === 9, hold, guard);
  assert.ok(b.dodge);
  assert.equal(b.energy, 49.8);
  assert.equal(game.anchors.length, 0);
});
