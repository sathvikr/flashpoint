'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(__dirname + '/battle.js', 'utf8');
const Battle = require('node:vm').runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const duel = (id = 3, rival = 0, d = 135) => {
  const g = new Battle(1, id, 1, true, rival);
  g.intro = 0;
  const [a, b] = g.p;
  a.x = -d / 2;
  b.x = d / 2;
  const tick = (p = {}, q = {}) =>
    g.tick(
      [p, q].map((cmd) => ({
        dir: 0,
        depth: 0,
        press: '',
        ...(typeof cmd === 'string' ? { press: cmd } : cmd),
      })),
    );
  const wait = (n, p, q) => {
    while (n--) tick(p, q);
  };
  return { g, a, b, tick, wait };
};
test('guarded backsteps and defensive costs', () => {
  for (let id = 0; id < 4; id++) {
    const { a, wait } = duel(id, id === 0 ? 1 : 0);
    wait(60, { guard: true, walk: true, depth: 1 });
    const f = a.veil || a;
    assert.ok(f.x < -250 && f.stride > 0 && f.backpedal);
    assert.ok(Math.abs(f.energy - [50, 48.8, 50, 48.5][id]) < 0.0001);
  }
});
test('charge starts after 15 ticks, stops on movement, caps, and cannot stack with defense', () => {
  const { a, wait } = duel(1);
  wait(15, { charge: true });
  assert.equal(a.energy, 50);
  wait(60, { charge: true });
  assert.ok(Math.abs(a.energy - 70) < 1e-6);
  wait(8, { charge: true, dir: 1 });
  assert.ok(Math.abs(a.energy - 70) < 1e-6);
  wait(200, { charge: true });
  assert.equal(a.energy, 100);
  wait(60, { charge: true, guard: true });
  assert.ok(Math.abs(a.energy - 98.8) < 1e-5);
});
test('false hits, palm mark and knockback stay on the double', () => {
  const { a, b, g, wait, tick } = duel();
  const cover = { guard: true, walk: true, depth: -1 };
  tick(cover, 'shot');
  wait(23, cover);
  assert.equal(a.mark, true);
  tick(cover, 'jab');
  wait(11, cover);
  assert.ok(a.hp < 100);
  assert.equal(a.veil.hp, 100);
  assert.ok(a.veil.x > b.x);
  const saved = a.veil.x;
  tick();
  wait(3);
  assert.equal(a.veil, null);
  assert.equal(a.hp, 100);
  assert.equal(a.mark, false);
  assert.ok(Math.abs(a.x - saved) < 8);
});
test('Tsukuyomi holds exactly three seconds, cannot inflict any damage itself or be extended by impacts', () => {
  for (const strike of [false, true]) {
    const { g, a, b, tick, wait } = duel(3, 1);
    b.energy = 100;
    tick('barrage');
    for (let i = 0; i < 100 && !b.tsuku; i++) tick();
    assert.equal(b.tsuku, 180);
    assert.equal(b.hp, 100);
    assert.equal(a.combo, 0);
    const x = b.x;
    for (let n = 0; n < 180; n++) {
      assert.equal(b.tsuku, 180 - n);
      tick(strike && n % 13 === 0 ? 'jab' : '', 'nova');
      assert.equal(b.x, x);
      assert.ok(!g.rewind);
    }
    assert.equal(b.tsuku, 0);
    assert.equal(b.stun, 0);
    assert.ok(strike ? b.hp < 100 && b.hp >= 82 : b.hp === 100);
    tick('', 'nova');
    assert.ok(g.rewind);
  }
});
test('crow escape button toggles only once and can fly through a rival', () => {
  const { a, b, tick, wait } = duel();
  tick('step');
  assert.equal(a.energy, 30);
  wait(20, { depth: -1, walk: true });
  assert.ok(a.flight > 0 && a.x > b.x);
  tick('step');
  wait(13);
  assert.ok(!a.flight && a.mode === 'idle');
});
for (let id = 0; id < 4; id++)
  for (const [input, route] of [
    ['jab', 'neutral'],
    ['rise', 'up'],
    ['heavy', 'down'],
  ]) {
    test('extended ' + route + ' combo for roster slot ' + id, () => {
      for (const spacing of [8, 13, 19])
        for (const second of [false, true]) {
          const other = id ? 0 : 1;
          const { g, tick } = second ? duel(other, id) : duel(id, other);
          const [a, b] = second ? [g.p[1], g.p[0]] : g.p;
          a.energy = 0;
          const count = id === 3 ? 3 : 4;
          let hits = 0,
            seen = false,
            peak = 0;
          const taps = [...Array(count).fill('jab'), input, 'jab', 'jab', 'jab'];
          for (let t = 0; t < 220; t++) {
            const hp = b.hp;
            const key = t % spacing === 0 ? taps.shift() || '' : '';
            if (second) tick('', key);
            else tick(key);
            peak = Math.max(peak, a.combo);
            if (b.hp < hp) hits++;
            seen ||= a.route === route;
          }
          assert.ok(
            seen && hits >= 9 && b.hp >= 84 && b.hp <= 88,
            'hits ' + hits + ' hp ' + b.hp + ' route ' + a.route,
          );
          assert.equal(peak, hits);
          assert.ok(a.energy <= 15);
        }
    });
  }

test('new casts reset steering after a crossing and E can be re-pressed after a single release', () => {
  const { a, b, tick, wait } = duel();
  const cover = { walk: true, depth: -1, guard: true };
  wait(32, cover);
  tick();
  const start = a.x;
  assert.ok(start > b.x);
  wait(4, cover);
  assert.ok(a.veil.x < start);
  tick();
  tick('step');
  wait(22, { walk: true, depth: -1 });
  tick('step');
  wait(13);
  assert.ok(a.x < b.x);
  const landing = a.x;
  tick('step');
  wait(5, { walk: true, depth: -1 });
  assert.ok(a.x > landing);
});
test('eye glint and sword sweep miss a sidestep but connect against a stationary rival', () => {
  for (const key of ['barrage', 'nova'])
    for (const sidestep of [true, false]) {
      const { a, b, tick, wait } = duel(3, 0, 400);
      a.energy = 75;
      const input = { walk: true, dir: sidestep ? 1 : 0 };
      tick(key, input);
      wait(65, '', input);
      if (key === 'barrage') assert.equal(!!b.tsuku, !sidestep);
      else assert.equal(b.hp < 90, !sidestep);
    }
});
test('simultaneous eye capture and heavy strike resolve identically from either seat', () => {
  for (const second of [true, false]) {
    const { g, tick, wait } = second ? duel(0, 3) : duel();
    const [caster, captive] = second ? [g.p[1], g.p[0]] : g.p;
    if (second) tick('heavy', 'barrage');
    else tick('barrage', 'heavy');
    wait(14);
    assert.equal(caster.hp, 100);
    assert.equal(captive.tsuku, 180);
    assert.equal(caster.stun, 0);
    assert.equal(g.stop, 0);
  }
});
test('a lethal hit on the double cannot end the round or change a preexisting seal', () => {
  const { g, a, b, tick, wait } = duel();
  a.hp = 4;
  a.mark = true;
  b.hp = 3;
  const cover = { guard: true, walk: true, depth: -1 };
  tick(cover, 'super');
  wait(80, cover);
  assert.ok(a.veil);
  assert.equal(a.hp, 1);
  assert.equal(a.veil.hp, 4);
  assert.equal(b.energy, 0);
  assert.ok(!g.ending);
  g.clock = 1;
  tick(cover);
  assert.equal(a.hp, 4);
  assert.ok(a.mark);
  assert.equal(g.win, 0);
});
test('zero chakra ends a stance and paid flight needs exactly 20 even during hit stun', () => {
  for (const e of [19, 20]) {
    const { g, a, tick, wait } = duel();
    tick('', 'jab');
    wait(6);
    a.energy = e;
    assert.ok(a.stun);
    tick('step');
    wait(4);
    assert.equal(!!a.flight, e === 20);
    if (e === 20) {
      assert.equal(a.energy, 0);
      wait(31);
      assert.ok(!a.flight);
    }
  }
  for (const id of [1, 3]) {
    const { a, wait, tick } = duel(id);
    a.energy = id === 1 ? 12 : 15;
    wait(600, { guard: true, walk: true });
    assert.equal((a.veil || a).energy, 0);
    tick({ guard: true, walk: true });
    assert.ok(!a.veil && a.mode !== 'guard');
  }
});
test('air knockdown and Air Fireball are free, distinct endings and cannot create a flame trap', () => {
  for (const key of ['shot', 'jab']) {
    const { g, a, b, tick } = duel();
    a.energy = 0;
    const keys = ['rise', 'jump', 'jab', 'jab', 'jab', key];
    let finish = '',
      peak = 0;
    for (let t = 0; t < 175; t++) {
      tick(t % 13 === 0 ? keys.shift() || '' : '');
      if (a.finisher) finish = a.route;
      peak = Math.max(peak, a.combo);
    }
    assert.equal(finish, key === 'shot' ? 'flame' : 'air');
    assert.equal(peak, 7);
    assert.equal(g.zones.length, 0);
    assert.ok(!a.storm);
    assert.equal(b.y, 0);
  }
});
test('Amaterasu spends 25 and its lingering fire is a separate hazard', () => {
  const { a, b, g, tick, wait } = duel(3, 0, 430);
  tick('super');
  assert.equal(a.energy, 25);
  wait(34);
  assert.ok(b.hp < 100);
  assert.equal(g.zones.length, 1);
  const before = b.hp;
  wait(90);
  assert.ok(b.hp < before);
  assert.equal(g.zones.length, 0);
});
test('a swap, rift and fire can harm the double but cannot move the real Itachi', () => {
  const { a, b, g, tick, wait } = duel(3, 2, 310);
  const cover = { walk: true, guard: true };
  const home = a.x;
  tick(cover, 'step');
  assert.ok(a.x > 0);
  g.blackFire(a);
  wait(32, cover);
  assert.ok(a.hp < 100);
  assert.equal(a.veil.x, home);
  tick();
  // The rival now occupies the hidden position. Each fighter is pushed half a body width.
  assert.ok(Math.abs(a.x - home) <= 42.5);
  assert.equal(a.hp, 100);
  assert.equal(b.energy, 30);
});
test('rewind uses the hidden walk and dispels the active genjutsu', () => {
  const { a, b, g, tick, wait } = duel(3, 1);
  const cover = { walk: true, depth: -1, guard: true };
  wait(41, cover);
  const hiddenX = a.veil.x;
  wait(180, { guard: true, walk: true, dir: 1 });
  b.energy = 90;
  tick(cover, 'nova');
  assert.ok(g.rewind && !a.veil);
  wait(65);
  assert.ok(!g.rewind);
  assert.equal(a.x, hiddenX);
});
test('a planted blade escapes a branched attack before the rear strike can retarget', () => {
  const { a, b, g, tick } = duel();
  g.anchors.push({ owner: b, life: 360, x: 1300, y: 0, z: 0 });
  const taps = ['jab', 'jab', 'jab', 'heavy', 'jab', 'jab', 'jab'];
  let hp;
  for (let t = 0; t < 175; t++) {
    const escape = hp == null && a.mode === 'chain' && a.stage === 1 && a.connected;
    if (escape) hp = b.hp;
    tick(t % 13 === 0 ? taps.shift() || '' : '', escape ? 'step' : '');
  }
  assert.ok(hp < 100);
  assert.equal(hp, b.hp);
  assert.equal(g.anchors.length, 0);
  assert.ok(Math.abs(a.x - b.x) > 800);
});
test('attacks, fire and assists share the same damage ceiling until control returns', () => {
  for (const captive of [false, true]) {
    const { a, b, g } = duel();
    if (captive) b.tsuku = 180;
    for (let i = 0; i < 30; i++) {
      g.strike(a, b, [0, 0, 0, 0, 18], i % 2 ? 'blaze' : 'jab');
    }
    assert.equal(b.hp, captive ? 82 : 78);
    assert.equal(a.energy, captive ? 50 : 65);
  }
});
test('a captured airborne rival stays suspended through a hazard and regains control on release', () => {
  const { a, b, g, tick, wait } = duel();
  tick('barrage');
  wait(12);
  b.y = 62;
  wait(2);
  assert.equal(b.tsuku, 180);
  const y = b.y;
  g.blackFire(b, 3);
  wait(90, '', 'jump');
  assert.equal(b.y, y);
  assert.equal(b.tsuku, 90);
  assert.ok(b.hp < 100);
  wait(90);
  tick('', 'jump');
  assert.ok(b.y > y);
});
