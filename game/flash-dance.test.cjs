'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
  Sound: { play() {} },
});

const held = { dance: true, depth: -1 };
const start = { ...held, press: 'barrage' };
function duel(seat = 0, rival = 2) {
  const b = new Battle(3, seat ? rival : 0, 1, true, seat ? 0 : rival);
  b.localSeat = seat;
  b.intro = 0;
  b.netSeed = 313;
  const m = b.p[seat],
    r = b.p[1 - seat];
  m.energy = 100;
  m.x = -400 * m.side;
  r.x = 400 * m.side;
  const plant = (x, z = 0, owner = m) => {
    b.plant({ x: x * m.side, z, owner, id: owner.id, shuriken: owner.id === 2 });
    return b.anchors.at(-1);
  };
  const tick = (me = held, them = {}) => {
    const inputs = [
      { dir: 0, walk: true, ...me },
      { dir: 0, walk: true, ...them },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  const until = (done, me, them) => {
    for (let i = 0; i < 90 && !done(); i++) tick(me, them);
    assert.ok(done(), 'timed out in ' + m.mode + ' vs ' + r.mode);
  };
  return { b, m, r, plant, tick, until };
}

// One close landing and two remote ones. Every pass must get back
// into range even though two of the three blades are far from the rival.
function firstHit(seat = 0) {
  const d = duel(seat);
  d.plant(-1260, 330);
  d.plant(-780, -450);
  d.plant(275);
  d.tick(start);
  d.until(() => d.r.hp < 100);
  assert.equal(d.r.hp, 98);
  assert.ok(d.b.stop > 0);
  return d;
}

for (const seat of [0, 1]) {
  const tag = 'Minato P' + (seat + 1) + ' • ';
  test(tag + 'holds W+I through two returns and a spinning finish, spending 3 Ki per blade', () => {
    const { b, m, r, plant, tick, until } = duel(seat);
    const hub = plant(275);
    plant(-1050, 480);
    const shuriken = plant(405, 0, r);
    plant(-720, -610);
    m.energy = 9;
    tick(start);
    assert.equal(m.mode, 'dance');
    assert.equal(b.cut, 0);
    for (const [pass, hp] of [98, 96, 92].entries()) {
      until(() => r.hp <= hp);
      assert.equal(r.hp, hp);
      assert.equal(m.combo, pass + 1);
      assert.equal(m.energy, 6 - 3 * pass);
      assert.equal(b.anchors.length, 3 - pass);
      assert.equal(b.anchors.includes(hub), pass < 2);
      assert.equal(r.mark, false);
    }
    assert.equal(r.mode, 'down');
    assert.deepEqual([...b.anchors], [shuriken]);
    until(() => m.mode !== 'dance', {});
    assert.ok(!m.dance);
  });

  test(tag + 'a mark anchors the return even when all planted blades are remote', () => {
    for (const marked of [false, true]) {
      const { b, m, r, plant, tick, until } = duel(seat);
      r.mark = marked;
      plant(-1280);
      plant(-990);
      tick(start);
      until(() => m.mode !== 'dance');
      assert.equal(b.anchors.length, 0);
      assert.equal(r.hp, marked ? 94 : 100);
      assert.equal(r.mark, marked);
      assert.equal(m.energy, 94);
    }
  });

  test(
    tag + 'Sasuke can break the dance on its first hit without losing the remaining blades',
    () => {
      const { b, m, r, tick, until } = firstHit(seat);
      const rest = [...b.anchors];
      tick(held, { press: 'step' });
      until(() => r.mode === 'step');
      assert.ok(r.swapCD > 0);
      for (let i = 0; i < 50; i++) tick();
      assert.equal(r.hp, 98);
      assert.deepEqual([...b.anchors], rest);
      assert.ok(!m.dance);
    },
  );
}

test('a moving rival changes the reserved kunai between passes', () => {
  const { b, r, until } = firstHit();
  const next = b.anchors.find((p) => p.x < 0);
  // Reposition the target by a full arena lane between the two attacks.
  r.x = next.x + 130;
  r.z = next.z;
  r.vx = r.vz = 0;
  until(() => b.anchors.length === 1);
  assert.equal(b.anchors[0], next);
  until(() => r.hp < 98);
  assert.equal(r.hp, 96);
});

test('tapping W+I or releasing during impact finishes only the paid pass', () => {
  for (const release of ['tap', 'hit-stop']) {
    const { b, m, r, plant, tick } = release === 'tap' ? duel() : firstHit();
    if (release === 'tap') {
      plant(-1170);
      plant(-650, 580);
      plant(275);
      tick({ press: 'barrage' });
    }
    for (let i = 0; i < 55; i++) tick({});
    assert.equal(r.hp, 98);
    assert.equal(m.energy, 97);
    assert.equal(b.anchors.length, 2);
    assert.ok(!m.dance);
  }
});

test('insufficient Ki never consumes the next blade or grants a free hit', () => {
  for (const energy of [2, 5]) {
    const { b, m, r, tick, plant } = duel();
    m.energy = energy;
    plant(-1100);
    plant(275);
    tick(start);
    for (let i = 0; i < 65; i++) tick();
    assert.equal(b.anchors.length, energy === 2 ? 2 : 1);
    assert.equal(m.energy, 2);
    assert.equal(r.hp, energy === 2 ? 100 : 98);
    assert.ok(!m.dance);
  }
});

test('an airborne kunai and enemy shuriken cannot start the dance', () => {
  const { b, m, r, tick, plant } = duel();
  const enemy = plant(340, 0, r);
  b.shoot(m, r, 'shot');
  tick(start);
  assert.notEqual(m.mode, 'dance');
  assert.equal(m.energy, 100);
  assert.deepEqual([...b.anchors], [enemy]);
  assert.equal(b.shots.length, 1);
});

test('J during hit-stop links to melee with W held or released', () => {
  for (const input of [{ press: 'jab' }, { ...held, press: 'rise' }]) {
    const { b, m, r, tick, until } = firstHit();
    tick(input);
    until(() => r.hp < 98, {});
    assert.equal(m.mode, 'jab');
    assert.equal(m.combo, 2);
    assert.equal(b.anchors.length, 2);
  }
});

test('I after the first slash pays for the Rasengan without routing to another blade', () => {
  const { b, m, r, tick, until } = firstHit();
  tick({ press: 'super' });
  until(() => m.mode === 'super', {});
  assert.equal(m.energy, 47);
  until(() => r.hp < 98, {});
  assert.equal(r.mode, 'down');
  assert.equal(m.combo, 2);
  assert.equal(b.anchors.length, 2);
});

test('S+U during hit-stop escapes to a chosen planted blade and stops the dance', () => {
  const { b, m, r, tick, until } = firstHit();
  const escape = b.anchors.find((p) => p.x < 0);
  tick({ press: 'step', dir: -1, depth: 1 });
  until(() => m.mode === 'dash', {});
  assert.equal(m.x, escape.x);
  assert.equal(m.z, escape.z);
  for (let i = 0; i < 40; i++) tick({});
  assert.ok(!b.anchors.includes(escape));
  assert.equal(b.anchors.length, 1);
  assert.equal(m.energy, 97);
  assert.equal(r.hp, 98);
});

test('a real W+U spread fuels four slashes, with protection only during each blink', () => {
  const { b, m, r, tick, until } = duel();
  tick({ press: 'fan' });
  until(() => m.mode === 'idle' && !m.link && b.anchors.length === 4, {});
  const hp = r.hp;
  tick(start);
  for (let i = 0; i < 90 && m.mode === 'dance'; i++) {
    assert.equal(!!m.inv, !!m.hidden);
    tick();
  }
  assert.equal(b.anchors.length, 0);
  assert.equal(m.combo, 4);
  assert.equal(r.hp, hp - 10);
  assert.equal(m.energy, 88);
});

test('an expired return blade cannot grant a free warp to an unmarked rival', () => {
  const { b, m, r, tick, plant } = duel();
  const away = plant(-1200);
  plant(275).life = 4;
  tick(start);
  for (let i = 0; i < 45; i++) tick({});
  assert.equal(b.anchors.length, 0);
  assert.equal(m.x, away.x);
  assert.equal(r.hp, 100);
  assert.ok(!m.dance);
});
