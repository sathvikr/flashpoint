'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, 'battle.js'), 'utf8');
const Battle = vm.runInNewContext(code + '\nBattle', { Sound: { play() {} } });
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `expected ${expected}, got ${actual}`);
const gap = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

// Run two human players through the real tick loop. Keep attack timings
// identical across rotations, including the combo buffer and hit-stop.
function match(id = 0, seat = 0, dx = 834, dz = 0, rival = 1 - id) {
  const game = new Battle(1, seat ? rival : id, 1, false, seat ? id : rival);
  game.intro = 0;
  const [left, right] = game.p;
  left.x = -dx / 2;
  left.z = -dz / 2;
  right.x = dx / 2;
  right.z = dz / 2;
  const a = game.p[seat],
    b = game.p[1 - seat];
  const tick = (attack = {}, target = {}) => {
    const controls = [
      { dir: 0, ...attack },
      { dir: 0, ...target },
    ];
    game.tick(seat ? controls.reverse() : controls);
    for (const actor of game.p) {
      assert.ok(Math.abs(actor.x) <= 1480 && Math.abs(actor.z) <= 960, 'outside arena');
      assert.ok(actor.y >= 0 && actor.y <= 201, 'invalid elevation');
    }
    near(Math.hypot(game.axis.x, game.axis.z), 1);
  };
  function until(ready, limit = 120) {
    for (let n = 0; n < limit && !ready(); n++) tick();
    assert.ok(ready(), 'condition not reached after ' + limit + ' ticks');
  }
  return { game, a, b, tick, until };
}

test('continuous strafing orbits both ways without flipping the signed fight axis', () => {
  for (const depth of [-1, 1]) {
    const { game, a, b, tick } = match(0, 0, 260, 0);
    let rotation = 0;
    for (let i = 0; i < 290; i++) {
      const last = game.axis;
      tick({ depth });
      const axis = game.axis;
      const dot = last.x * axis.x + last.z * axis.z;
      assert.ok(dot > 0.99, 'camera axis snapped during the orbit');
      rotation += Math.atan2(last.x * axis.z - last.z * axis.x, dot);
      near((b.x - a.x) / gap(a, b), axis.x);
      near((b.z - a.z) / gap(a, b), axis.z);
      assert.equal(a.face, 1);
      assert.equal(b.face, -1);
    }
    assert.ok(-depth * rotation > 2 * Math.PI, 'never completed the orbit');
    assert.equal(a.mode, 'run');
    near(b.x, 130);
    near(b.z, 0);
  }
});

test('both forward input and melee range honor depth when world X is identical', () => {
  const { a, b, tick, until } = match(0, 0, 0, 400);
  tick({ press: 'jab' });
  until(() => a.mode === 'idle');
  assert.equal(b.hp, 100);
  const start = a.z;
  for (let i = 0; i < 22; i++) tick({ dir: 1 });
  assert.ok(a.z > start + 120, 'forward failed to close the gap');
  near(a.x, 0);
  near(b.x, 0);
});

for (const id of [0, 1]) {
  const name = id ? 'Whis' : 'Minato';
  test(name + ' projectiles travel along their initial line and can be sidestepped', () => {
    for (const [dx, dz] of [
      [0, 834],
      [500, -700],
    ]) {
      for (const depth of [0, -1, 1]) {
        const { a, b, game, tick, until } = match(id, 1, dx, dz);
        tick({ press: 'shot' });
        until(() => game.shots.length);
        const s = game.shots[0],
          { vx, vz } = s;
        near(vx * dz - vz * dx, 0);
        assert.ok(vx * dx + vz * dz < 0, 'P2 fired away from P1');
        const target = { x: b.x, z: b.z };
        for (let i = 0; i < 140 && game.shots.length; i++) {
          tick({}, { depth });
          near(s.vx, vx);
          near(s.vz, vz);
        }
        assert.equal(game.shots.length, 0);
        if (depth) {
          assert.ok(gap(target, b) > 55, 'sidestep did not clear the shot');
          assert.equal(b.hp, 100);
          assert.equal(b.mark, false);
        } else {
          assert.equal(b.hp, 98.46);
          assert.equal(b.mark, false);
        }
        assert.equal(a.hp, 100);
      }
    }
  });

  test(name + ' melee chain and launch work from either side at any heading', () => {
    for (const seat of [0, 1]) {
      for (const [dx, dz] of [
        [0, 120],
        [72, -96],
      ]) {
        const { a, b, tick, until } = match(id, seat, dx, dz);
        const signedDistance = () =>
          (((b.x - a.x) * dx + (b.z - a.z) * dz) * (seat ? -1 : 1)) / 120;
        for (let hit = 1; hit <= 4; hit++) {
          tick({ press: 'jab' });
          until(() => a.combo === hit, 46);
          near((b.x - a.x) * dz - (b.z - a.z) * dx, 0);
          assert.equal(Math.sign(signedDistance()), !id && hit === 3 ? -1 : 1);
        }
        const before = signedDistance();
        until(() => b.airborne && signedDistance() > before);
        assert.ok(signedDistance() > before, 'knockback moved the wrong way');
        assert.equal(b.hp, 93.4);
      }
    }
  });

  test(name + ' uses a marked warp or a continuous dash on a rotated axis', () => {
    for (const seat of [0, 1]) {
      // Start beyond dash range so player collision cannot shorten the measurement.
      const { a, b, game, tick, until } = match(id, seat, 540, -720);
      const from = { x: a.x, z: a.z };
      if (!id) b.mark = true;
      tick({ press: 'chase' });
      const blink = game.fx.find((f) => f.type === 'blink');
      if (id) {
        assert.ok(!blink && !a.hidden);
        near(gap(from, a), 56);
        until(() => a.mode === 'idle');
        near(gap(from, a), 56 * 11);
        assert.equal(b.face, -a.face);
        continue;
      }
      assert.equal(b.mark, !id);
      assert.ok(a.hidden && blink);
      near(blink.x, from.x);
      near(blink.z, from.z);
      near(blink.toX, a.x);
      near(blink.toZ, a.z);
      near(a.x - b.x, (seat ? -1 : 1) * 124 * 0.6);
      near(a.z - b.z, (seat ? -1 : 1) * 124 * -0.8);
      near(game.axis.x, 0.6);
      near(game.axis.z, -0.8);
      until(() => !a.hidden);
      assert.equal(a.face, seat ? 1 : -1);
      assert.equal(b.face, -a.face);
    }
  });

  test(name + ' stops at both depth walls and lands inside the arena on a corner chase', () => {
    for (const side of [-1, 1]) {
      const run = match(id);
      for (let i = 0; i < 240; i++) run.tick({ depth: side }, { depth: side });
      near(run.a.z, 960 * side);
      near(run.b.z, 960 * side);
      const { a, b, tick, until } = match(id, 0, 2960, 1920 * side);
      if (!id) b.mark = true;
      tick({ press: 'chase' });
      until(() => a.mode === 'idle');
      if (id) {
        near(gap(a, b), Math.hypot(2960, 1920) - 56 * 11);
        a.x = b.x - 90;
        a.z = b.z - 72 * side;
      }
      assert.ok(a.x < b.x && side * a.z < 960);
      if (!id) near(gap(a, b), 124);
      tick({ press: 'heavy' });
      until(() => b.hp < 100);
      for (let i = 0; i < 70; i++) tick();
      near(b.x, 1480);
      near(b.z, side * 960);
    }
  });

  test(name + ' assist aims from its actual origin when one wall clips the echo', () => {
    for (const [x, z] of [
      [-1480, 0],
      [0, -960],
    ]) {
      const { a, b, tick } = match(id);
      Object.assign(a, { x, z });
      Object.assign(b, { x: x + 680, z: z + 680 });
      tick({ press: 'assist' });
      for (let i = 0; i < 60 && b.hp === 100; i++) tick();
      assert.equal(b.hp, 98.68, 'assist missed at wall ' + [x, z]);
    }
  });

  test(name + ' ranged moves can reach a stationary opponent in the opposite corner', () => {
    for (const press of ['shot', 'fan', 'assist']) {
      const { game, b, tick } = match(id, 0, 2960, 1920);
      if (id === 1 && press === 'fan') game.chronos = false; // 3.36 orb spread.
      tick({ press });
      for (let i = 0; i < 165 && b.hp === 100; i++) tick();
      assert.ok(b.hp < 100, press + ' expired before traversing the diagonal');
    }
  });
}

test('Whis can place the prism at the opposite corner without landing a projectile', () => {
  for (const seat of [0, 1]) {
    const { game, b, tick, until } = match(1, seat, 2960, 1920);
    tick({ press: 'fan' });
    until(() => game.prism);
    near(game.prism.x, b.x);
    near(game.prism.z, b.z);
    assert.equal(game.shots.length, 0);
    assert.equal(b.hp, 100);
  }
});

test('Minato retains the mark on a teleport after the target has moved in depth', () => {
  const { a, b, tick, until } = match(0, 0, 150);
  tick({ press: 'shot' });
  until(() => b.mark);
  until(() => b.stun === 0 && a.mode === 'idle');
  for (let j = 0; j < 17; j++) tick({}, { depth: 1 });
  assert.ok(b.z > 80);
  tick({ press: 'chase' });
  assert.ok(a.hidden);
  assert.ok(a.z > b.z && a.x > b.x, 'warp failed to track the marked target');
  assert.equal(b.mark, true);
  assert.equal(b.hp, 100);
});

test('Whis beam keeps its cast direction when a target strafes during startup', () => {
  for (const depth of [0, 1]) {
    const { a, b, game, tick, until } = match(1, 0, 480, 640);
    tick({ press: 'super' });
    until(() => game.cut === 0);
    for (let i = 0; i < 18; i++) tick({}, { depth });
    const beam = game.fx.find((f) => f.type === 'beam');
    assert.ok(beam);
    near(beam.axis.x, 0.6);
    near(beam.axis.z, 0.8);
    near(beam.x - a.x, 72);
    near(beam.z - a.z, 96);
    assert.equal(b.hp, depth ? 100 : 92.72);
  }
});

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' can confirm a palm seal into a continuous seven-hit Yellow Flash',
    () => {
      for (const [x, z, tx, tz] of [
        [-417, 0, 417, 0],
        [120, -460, 120, 374],
        [740, 960, 1480, 960],
        [-700, -860, -1480, -900],
      ]) {
        // Use Sasuke to see the entire route without an automatic counter.
        const { game, a, b, tick, until } = match(0, seat, 834, 0, 2);
        const range = Math.hypot(x - tx, z - tz);
        a.x = tx + ((x - tx) * 130) / range;
        a.z = tz + ((z - tz) * 130) / range;
        b.x = tx;
        b.z = tz;
        tick({ press: 'shot' });
        until(() => b.mark);
        const sequence = ['jab', 'jab', 'jab', 'barrage'];
        const warps = new Set();
        let peak = 0;
        for (let i = 0; i < 180; i++) {
          tick({ press: i % 12 === 0 ? sequence[i / 12] : '' });
          assert.equal(game.cut, 0, 'charge interrupted the confirmed cancel');
          for (const e of game.fx) if (e.attack === 'barrage' && e.type === 'blink') warps.add(e);
          peak = Math.max(peak, a.combo);
        }
        assert.equal(peak, 7);
        assert.equal(b.hp, 87.21);
        assert.equal(warps.size, 4);
        const route = [...warps];
        assert(route.at(-1).toY > route[1].toY + 80, 'missing high entry');
        assert(
          route.some((w) => Math.abs(w.toZ - w.z) > 38),
          'missing depth in the flash route',
        );
        assert(a.energy < 100 && a.energy >= 0);
      }
    },
  );
}
