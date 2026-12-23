'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(__dirname + '/battle.js', 'utf8');
const Battle = require('node:vm').runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const duel = (id = 3, rival = 0, d = 135) => {
  const g = new Battle(1, id, 1, true, rival);
  // Repeat the same double decisions for scripted contacts and crossovers.
  if (id === 3) g.netSeed = 1;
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
  // Hit-stop freezes both movement and chakra drain during the double's combos.
  const live = (n, p, q) => {
    const end = g.clock - n;
    for (let i = 0; i < n * 3 + 120 && g.clock > end; i++) tick(p, q);
    assert.equal(g.clock, end);
    for (let i = 0; i < 60 && g.stop; i++) tick(p, q);
  };
  return { g, a, b, tick, wait, live };
};
test('guarded backsteps and defensive costs', () => {
  for (let id = 0; id < 4; id++) {
    const { a, live } = duel(id, id === 0 ? 1 : 0);
    live(60, { guard: true, walk: true, depth: 1 });
    const f = a.veil || a;
    assert.ok(f.x < -250 && f.stride > 0 && f.backpedal);
    assert.ok(Math.abs(f.energy - [50, 48.8, 50, 48.5][id]) < 0.0001);
  }
});
test('charging through a sidestep, diagonal and retreat keeps normal movement and gain for all five fighters', () => {
  for (let id = 0; id < 5; id++) {
    const charging = duel(id, id === 0 ? 1 : 0, 900);
    const running = duel(id, id === 0 ? 1 : 0, 900);
    for (let t = 0; t < 93; t++) {
      const move = {
        walk: true,
        dir: t < 36 ? 1 : 0,
        depth: t < 25 ? 0 : t < 60 ? -1 : 1,
      };
      running.tick(move);
      charging.tick({ ...move, charge: t >= 12 && t < 87 });
      const { a } = charging;
      assert.equal(a.x, running.a.x);
      assert.equal(a.z, running.a.z);
      assert.equal(a.mode, t >= 12 && t < 87 ? 'charge' : 'run');
      assert.equal(a.energy, (150 + Math.min(60, Math.max(0, t - 26))) / 3);
    }
  }
});
test('moving charge keeps its warmup across stops, caps on the run and gives way to guard and attacks', () => {
  const { a, tick, wait } = duel(1, 0, 900);
  const move = { charge: true, walk: true, dir: -1 };
  wait(10, move);
  wait(5, { charge: true });
  assert.equal(a.energy, 50);
  wait(15, move);
  assert.equal(a.energy, 55);
  a.energy = 99.9;
  const previousZ = a.z;
  tick(move);
  assert.equal(a.energy, 100);
  assert.equal(a.mode, 'run');
  assert.ok(a.z < previousZ);
  wait(60, { ...move, guard: true });
  assert.equal(a.mode, 'guard');
  assert.equal(a.energy, 98.8);
  tick({ ...move, press: 'jab' });
  assert.equal(a.mode, 'jab');
});
test('older rooms still stop charging on movement', () => {
  const { a, g, wait } = duel(1);
  g.mirrorUpdate = false;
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
  const { a, b, wait, tick } = duel(3, 0, 105);
  const cover = { guard: true, walk: true, depth: -1 };
  tick(cover, 'jab');
  wait(11, cover);
  tick(cover, 'shot');
  wait(20, cover);
  assert.equal(a.mark, true);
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
          // A passive opponent lets us measure the full route. Whis would counter hit five.
          const other = id ? 0 : 2;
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
  const { a, b, tick, wait, live } = duel();
  const cover = { walk: true, depth: -1, guard: true };
  live(32, cover);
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
  assert.equal(b.energy, 20);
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
    const { a, live } = duel(id);
    a.energy = id === 1 ? 12 : 15;
    live(600, { guard: true, walk: true });
    assert.equal((a.veil || a).energy, 0);
    live(1, { guard: true, walk: true });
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
test('Amaterasu spends 30 and its lingering fire is a separate hazard', () => {
  const { a, b, g, tick, wait } = duel(3, 0, 430);
  tick('super');
  assert.equal(a.energy, 20);
  wait(34);
  assert.ok(b.hp < 100);
  assert.equal(g.zones.length, 1);
  const before = b.hp;
  wait(90);
  assert.ok(b.hp < before);
  assert.equal(g.zones.length, 0);
});
test('legacy rooms let a swap, rift and fire hit the double without moving Itachi', () => {
  const { a, b, g, tick, wait } = duel(3, 2, 310);
  g.rinneganSight = g.gravityKit = false;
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
  const { a, b, g, tick, wait, live } = duel(3, 1);
  const cover = { walk: true, depth: -1, guard: true };
  live(41, cover);
  const hiddenX = a.veil.x;
  live(180, { guard: true, walk: true, dir: 1 });
  b.energy = 90;
  tick(cover, 'nova');
  assert.ok(g.rewind && !a.veil);
  wait(65);
  assert.ok(!g.rewind);
  assert.equal(a.x, hiddenX);
});
test('a planted blade escapes a branched attack before the rear strike can retarget', () => {
  const { a, b, g, tick } = duel();
  g.plant({ owner: b, x: 1300, z: 0 });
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
  assert.equal(b.x, 1300);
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

test('Legacy rooms: W+U breaks hit stun on either side, locks only the attacker for 0.3 seconds (18 ticks)', () => {
  for (const seat of [0, 1])
    for (const rival of [0, 1]) {
      const { g, tick } = seat ? duel(rival, 3) : duel(3, rival);
      g.mirrorUpdate = false;
      const caster = g.p[seat],
        victim = g.p[1 - seat];
      const play = (itachi = '', other = '') => (seat ? tick(other, itachi) : tick(itachi, other));
      victim.energy = 100;
      play('', 'jab');
      for (let i = 0; i < 25 && !caster.stun; i++) play();
      assert.ok(g.stop && caster.stun);
      const costBefore = caster.energy,
        hp = victim.hp;
      play('fan', 'jab');
      while (g.stop) play();
      play();
      assert.equal(caster.stun, 0);
      assert.equal(caster.energy, costBefore - 15);
      assert.equal(victim.combo, 0);
      assert.equal(victim.tsuku, 0);
      assert.equal(victim.hp, hp);
      const [x, z] = [victim.x, victim.z],
        start = caster.x;
      for (let i = 0; i < 18; i++) {
        assert.equal(victim.mindPause, 18 - i);
        play(
          { walk: true, depth: 1 },
          { walk: true, dir: 1, guard: true, press: rival === 1 ? 'nova' : 'jab' },
        );
        assert.equal(victim.x, x);
        assert.equal(victim.z, z);
        assert.ok(!g.rewind && !victim.move && !victim.ttl);
      }
      assert.ok(Math.abs(caster.x - start) > 100);
      assert.equal(victim.mindPause, 0);
      play('', 'jab');
      assert.equal(victim.mode, 'jab');
    }
});

test('Legacy rooms: the pause illusion uses Tsukuyomi range, has its own cost and never queues a spread', () => {
  for (const reason of ['range', 'energy', 'down', 'veil', 'expired', 'tsuku', 'in range']) {
    const { a, b, tick, wait, g } = duel(3, 0, reason === 'range' ? 699 : 698);
    g.mirrorUpdate = false;
    a.set(reason === 'down' ? 'down' : 'hit');
    a.stun = 10;
    if (reason === 'energy') a.energy = 14;
    if (reason === 'in range') {
      a.eyeCD = 38;
      a.energy = 15;
    }
    if (reason === 'veil') g.conceal(a);
    if (reason === 'expired') {
      a.set('idle');
      a.stun = 0;
    }
    if (reason === 'tsuku') a.tsuku = 90;
    const costBefore = a.energy;
    tick('eyeCounter');
    const active = reason === 'in range';
    assert.equal(b.mindPause, active ? 18 : 0, reason);
    assert.equal(a.energy, costBefore - (active ? 15 : 0), reason);
    wait(40);
    assert.equal(b.tsuku, 0);
    assert.notEqual(a.mode, 'fan');
  }
});

test('Legacy rooms: CPU loses 18 ticks of control and a punish can cause independent hit stun', () => {
  for (const punish of [false, true]) {
    const { a, b, g, tick, wait } = duel();
    g.kind = 0;
    g.mirrorUpdate = false;
    g.ai = () => ({ press: 'jab', dir: 0 });
    for (let i = 0; i < 30 && !a.stun; i++) tick();
    tick('eyeCounter');
    for (let i = 0; i < 10 && !b.mindPause; i++) tick();
    assert.equal(b.mindPause, 18);
    tick(punish ? 'jab' : '');
    wait(16);
    assert.equal(b.mindPause, 1);
    assert.equal(b.hp < 100, punish);
    tick();
    assert.equal(b.mindPause, 0);
    assert.equal(b.ttl, 0);
    if (punish) {
      assert.ok(b.stun > 0, 'ending the illusion must preserve hit stun');
      wait(b.stun);
    }
    tick();
    assert.equal(b.mode, 'jab');
  }
});

test('Legacy rooms: a final-tick W+U reaches Itachi over the three-frame online delay only', () => {
  for (const delay of [3, 4]) {
    const { a, b, tick, g, wait } = duel(3, 0);
    g.kind = 3;
    g.mirrorUpdate = false;
    g.netSeed = 18;
    tick('', 'jab');
    for (let i = 0; i < 45 && a.stun !== 1; i++) tick();
    assert.equal(a.stun, 1);
    wait(delay);
    tick('eyeCounter');
    assert.equal(b.mindPause, delay === 3 ? 18 : 0);
    assert.notEqual(a.mode, 'fan');
  }
});

test('CPU Itachi can spend his last 15 chakra on the counter without needing crow energy', () => {
  const { a, b, g } = duel();
  g.level = 5; // Make the defensive choice deterministic.
  a.set('hit');
  a.stun = 6;
  a.energy = 15;
  b.combo = 3;
  assert.equal(g.ai(a, b).press, 'eyeCounter');
});
