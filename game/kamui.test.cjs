'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');

const { Battle, FightControls, keys, NetMatch } = vm.runInNewContext(
  ['battle.js', 'controls.js', 'netcode.js']
    .map((f) => readFileSync(__dirname + '/' + f, 'utf8'))
    .join('\n') + '\n;({ Battle, FightControls, keys, NetMatch })',
  { Sound: { play() {} } },
);
function duel(id = 0, seat = 0, gap = 130) {
  const b = new Battle(3, seat ? id : 4, 1, true, seat ? 4 : id);
  b.localSeat = seat;
  b.netSeed = 45322;
  b.guardSpacing = true;
  b.intro = 0;
  const o = b.p[seat],
    target = b.p[1 - seat];
  o.x = (-(1 - seat * 2) * gap) / 2;
  target.x = -o.x;
  o.energy = 100;
  const tick = (me = {}, them = {}) => {
    const inputs = [
      { dir: 0, walk: true, ...me },
      { dir: 0, walk: true, ...them },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  const advance = (n, me, them) => {
    for (let i = 0; i < n; i++) tick(me, them);
  };
  return { b, o, target, tick, advance };
}
for (const seat of [0, 1]) {
  test('Obito P' + (seat + 1) + ' can release E inside a buffered eight-input string', () => {
    const { b, o, target, tick } = duel(0, seat);
    const pad = new FightControls(keys[seat]);
    const [guard, jab] = seat ? ['Digit0', 'Digit1'] : ['KeyE', 'KeyJ'];
    // Start an attack before phasing. E first now requests a throw.
    const strikes = [];
    for (let i = 0; i < 145; i++) {
      if (i < 88 && i % 11 === 0) {
        pad.down(jab, o);
        pad.up(jab);
        if (!i) pad.down(guard, o);
      }
      // Release during the fourth punch's startup, after it has been selected.
      if (i === 38) {
        assert.equal(o.mode, 'finish');
        assert.equal(target.hp, 100);
        assert.equal(target.energy, 50);
        assert.equal(o.combo, 0);
        assert.equal(b.stop, 0);
        pad.up(guard);
      }
      const hp = target.hp;
      tick(pad.read());
      if (hp !== target.hp) strikes.push([o.mode, o.stage, o.slice]);
    }
    assert.equal(strikes[0][0], 'finish');
    assert.equal(strikes.length, 8);
    assert.deepEqual(strikes.at(-1), ['chain', 3, 0]);
    assert.ok(target.hp < 92);
  });

  test(
    'Obito P' + (seat + 1) + ' can materialize between two strikes in the same animation',
    () => {
      const { b, o, target, tick } = duel(1, seat);
      o.set('chain');
      o.route = 'neutral';
      o.t = 5;
      tick({ guard: true });
      assert.ok(o.used && o.feint && !o.connected);
      assert.equal(target.hp, 100);
      assert.equal(target.instinctHits, 0);
      tick();
      assert.equal(o.phaseTicks, 0);
      tick({ guard: true });
      assert.equal(o.phaseTicks, 1);
      tick();
      assert.equal(o.slice, 1);
      assert.ok(o.connected && target.hp < 100 && b.stop > 0);
      assert.equal(target.instinctHits, 1);
    },
  );

  test(
    'E passes through bodies, punches, seals and throws without damage or recoil in seat ' + seat,
    () => {
      const { b, o, target, tick, advance } = duel(0, seat);
      tick({ guard: true }, { press: 'shot' });
      advance(27, { guard: true });
      assert.equal(o.mark, false);
      assert.ok(b.fx.every((e) => e.type !== 'seal'));
      tick({ guard: true }, { press: 'jab' });
      advance(6, { guard: true });
      assert.ok(b.fx.some((e) => e.type === 'phase'));
      assert.equal(o.hp, 100);
      assert.equal(o.stun, 0);
      assert.equal(target.combo, 0);
      advance(42, { guard: true, depth: -1 });
      assert.ok((o.x - target.x) * (seat ? -1 : 1) > 40);
      tick({ guard: true }, { press: 'shot' });
      advance(22, { guard: true });
      assert.equal(o.hp, 100);
      assert.equal(b.anchors.length, 1);
    },
  );

  test('S+U escapes queued hit-stop, allows steering and returns early in seat ' + seat, () => {
    const { b, o, target, tick, advance } = duel(0, seat);
    tick({}, { press: 'jab' });
    advance(5);
    assert.ok(o.stun && b.stop);
    tick({ press: 'step' }, { press: 'jab' });
    advance(b.stop + 1);
    assert.equal(o.stun, 0);
    assert.equal(o.riftEscape, 300);
    assert.equal(target.link, 0);
    assert.equal(o.energy, 80);
    advance(10, { dir: 1 });
    assert.ok(Math.abs(o.z) > 50);
    tick({ press: 'step' });
    assert.equal(o.riftEscape, 0);
    assert.equal(o.kamuiCD, 11);
    assert.equal(o.energy, 80);
  });

  test('Kamui lets Sasuke swap locations and Itachi land Tsukuyomi in seat ' + seat, () => {
    const { o, target, tick } = duel(2, seat);
    o.set('jab');
    tick({ guard: true }, { press: 'step' });
    assert.ok(o.phaseTicks && o.mode === 'jab' && (o.x - target.x) * (seat ? -1 : 1) > 0);
    const d = duel(3, seat);
    d.tick({ guard: true }, { press: 'barrage' });
    d.advance(14, { guard: true });
    assert.equal(d.o.tsuku, 180);
    assert.equal(d.o.phaseTicks, 0);
  });
}
test('E charges entry once per hold, drains past five seconds and has no cooldown', () => {
  const { o, advance, tick } = duel();
  advance(1200, { guard: true, charge: true });
  assert.equal(o.phaseTicks, 1200);
  assert.equal(o.energy, 67);
  tick();
  tick({ guard: true });
  assert.equal(o.phaseTicks, 1);
  assert.equal(o.energy, 63.975);
  o.energy = 0;
  tick({ guard: true });
  assert.equal(o.phaseTicks, 0);
});
test('projectiles thrown under E remain feints after release', () => {
  for (const press of ['shot', 'super', 'assist']) {
    const { b, target, tick, advance } = duel(1, 0, 770);
    tick({ press, guard: true });
    advance(13, { guard: true });
    assert.equal(b.shots.length, 1);
    assert.ok(b.shots[0].feint);
    advance(37);
    assert.equal(target.hp, 100);
    assert.equal(target.instinctHits, 0);
  }
});
test('absorption is physical, can be guarded and fails while phased', () => {
  for (const block of [true, false]) {
    const { b, o, tick, advance } = duel();
    tick({ press: 'barrage', guard: !block }, { guard: block });
    advance(17, { guard: !block }, { guard: block });
    assert.equal(b.realm, 0);
    assert.equal(o.energy, block ? 70 : 70 - 3 - 18 * 0.025);
  }
});
test('the dimension lasts 900 combat frames, stores weapons, halves costs and supports early return', () => {
  for (const early of [false, true]) {
    const { b, o, target, tick, advance } = duel();
    b.plant({ owner: target, x: -702, z: 284 });
    tick({ press: 'barrage' });
    advance(11);
    assert.equal(b.realm, 900);
    assert.equal(b.anchors.length, 0);
    assert.equal(o.energy, 70);
    const stored = b.outside.anchors[0].life;
    tick({ press: 'fan' });
    assert.equal(o.energy, 62.5);
    advance(15);
    assert.ok(o.x > target.x);
    if (early) tick({ press: 'barrage' });
    else {
      advance(883);
      assert.equal(b.realm, 1);
      tick();
    }
    assert.equal(b.realm, 0);
    assert.equal(o.energy, 62.5);
    assert.equal(b.anchors.length, 1);
    assert.equal(b.anchors[0].owner, target);
    assert.equal(b.anchors[0].life, stored);
    assert.equal(b.outside, null);
    assert.equal(o.kamuiCD, early ? 17 : 900);
  }
});
test('Whis rewind cuts a solo trip short and charges only the time spent inside', () => {
  for (const seat of [0, 1]) {
    const { b, o, target, tick, advance } = duel(1, seat);
    target.energy = 100;
    advance(180);
    tick({ press: 'step' });
    advance(44, { dir: 1 });
    tick({}, { press: 'nova' });
    assert.ok(b.rewind);
    assert.equal(o.riftEscape, 0);
    assert.equal(o.kamuiCD, 45);
    assert.ok(!o.riftAxis && !o.riftOrigin);
  }
});
test('Whis rewind ends a shared trip and applies a proportional cooldown', () => {
  const { b, o, target, tick, advance } = duel(1);
  target.energy = 100;
  const start = o.x;
  advance(180);
  tick({ press: 'barrage' });
  advance(11);
  assert.ok(b.realm);
  tick({ press: 'step' });
  tick({}, { press: 'nova' });
  assert.equal(b.realm, 0);
  assert.equal(o.riftEscape, 0);
  assert.ok(b.rewind);
  assert.equal(o.kamuiCD, 2);
  advance(63);
  assert.equal(o.x, start);
});
test('delayed restore cannot age a suspended field or mutate the saved weapon', () => {
  const { b, target, tick, advance } = duel();
  b.plant({ owner: target, x: 329, z: 140 });
  const net = new NetMatch({ battle: b, seat: 0, seed: 1, send() {}, fail: assert.fail });
  tick({ press: 'barrage' });
  advance(11);
  const before = net.snapshot();
  const life = b.outside.anchors[0].life;
  const hash = net.checksum();
  tick({ press: 'barrage' });
  advance(20);
  assert.ok(b.anchors[0].life < life);
  net.restore(before);
  assert.equal(net.checksum(), hash);
  assert.equal(b.outside.anchors[0].life, life);
});
test('launcher chains into an aerial dive and the chain pulls a rival down', () => {
  const { o, target, tick } = duel();
  const route = new Set();
  for (let t = 0; t <= 85; t++) {
    tick({ press: t === 0 ? 'rise' : t % 11 === 0 && t <= 44 ? 'jab' : '' });
    route.add(o.mode);
  }
  assert.deepEqual([...route], ['rise', 'air', 'arc', 'wheel', 'dive']);
  assert.ok(target.hp < 95);
  const d = duel(0, 0, 310);
  d.tick({ press: 'heavy' });
  d.advance(34);
  assert.ok(d.target.hp < 100 && d.target.x < 85 && d.target.y === 0);
});

test('a marked Minato can chase on release, but cannot follow a hidden S+U escape', () => {
  const { o, target, tick, advance } = duel(0, 1, 650);
  o.mark = true;
  tick({ guard: true });
  tick({ press: 'step' }, { press: 'chase' });
  assert.ok(o.riftEscape && !target.hidden);
  advance(300);
  tick({ guard: true });
  tick({}, { press: 'chase' });
  assert.equal(o.phaseTicks, 0);
  assert.ok(target.hidden && target.x > o.x && o.mark);
});

test('the field boost is local to Obito and ends on return', () => {
  const { b, o, target, tick } = duel(0, 0, 800);
  b.shiftRealm(o, target, true);
  tick({ depth: 1 }, { depth: 1 });
  assert.ok(Math.abs(o.vx / target.vx + 1.25) < 1e-6);
  b.shiftRealm(o, target, false);
  o.drift = target.drift = null;
  tick({ depth: 1 }, { depth: 1 });
  assert.ok(Math.abs(o.vx + target.vx) < 1e-6);
});

test('fireball and forest attacks connect once and reward only solid strikes', () => {
  for (const [press, cost] of [['nova', 50], ['super', 30], ['shot', 0]]) {
    for (const guard of [false, true]) {
      const { b, o, target, tick, advance } = duel(0, 0, 355);
      tick({ guard, press });
      if (press === 'nova') assert.equal(b.cut, 0);
      advance(95, { guard });
      assert.equal(target.hp < 100, !guard);
      if (press === 'nova' && !guard) assert.equal(target.hp, 90);
      else assert.ok(target.hp > 87);
      const phaseCost = guard ? 3 + 96 * 0.025 : 0;
      assert.equal(o.energy, 100 - cost - phaseCost);
    }
  }
});

for (const seat of [0, 1]) {
  test(
    'Obito P' + (seat + 1) + ' tracks a moving jump across the arena and hits once on tick nine',
    () => {
      const { b, o, target, tick, advance } = duel(0, seat, 2700);
      o.z = -840;
      target.z = 840;
      tick({ press: 'nova' }, { press: 'jump' });
      assert.equal(o.energy, 50);
      assert.equal(b.cut, 0);
      const start = o.focusPoint;
      advance(8, {}, { dir: 1 });
      assert.equal(target.hp, 100);
      assert.ok(target.y > 0);
      assert.notEqual(o.focusPoint.line.z, start.line.z);
      assert.equal(o.focusPoint.x, target.x);
      assert.equal(o.focusPoint.z, target.z);
      tick({}, { dir: 1 });
      assert.equal(o.t, 9);
      assert.equal(target.hp, 90);
      assert.equal(o.combo, 1);
      advance(55);
      assert.equal(o.mode, 'idle');
      assert.equal(target.hp, 90);
    },
  );
}

test('Forest Eruption locks to the floor on impact and covers the whole lane behind Obito', () => {
  const { o, target, tick, advance } = duel(0, 0, 1800);
  target.inv = 13;
  tick({ press: 'nova' });
  advance(9);
  const roots = o.focusPoint;
  assert.equal(target.hp, 100);
  target.inv = 0;
  target.z = 210;
  tick();
  assert.equal(target.hp, 100);
  assert.equal(o.focusPoint, roots);
  target.x = -1450;
  target.z = 30;
  tick();
  assert.equal(target.hp, 90);
  assert.equal(o.focusPoint, roots);
});

test('Forest Eruption respects chakra, Kamui pricing, blocking and Ultra Instinct', () => {
  const d = duel(0, 0, 1600);
  d.o.energy = 49;
  d.tick({ press: 'nova' });
  assert.equal(d.o.energy, 49);
  assert.notEqual(d.o.mode, 'nova');
  d.b.realm = 160;
  d.tick({ press: 'nova' });
  assert.equal(d.o.energy, 24);
  d.advance(45, {}, { guard: true });
  assert.equal(d.target.hp, 98.6);
  const w = duel(1, 1, 1600);
  w.tick({ press: 'nova' }, { guard: true });
  w.advance(45, {}, { guard: true });
  assert.equal(w.target.hp, 100);
});

test('a 3.11 room keeps the stationary Forest Eruption and original damage', () => {
  for (const gap of [360, 1650]) {
    const { b, o, target, tick, advance } = duel(0, 0, gap);
    b.specialTiers = false;
    b.forestLine = false;
    tick({ press: 'nova' });
    assert.equal(b.cut, 38);
    assert.equal(o.energy, 25);
    assert.equal(b.action, o);
    assert.equal(o.move[0], 20);
    assert.equal(o.focusPoint.line, undefined);
    advance(105);
    assert.equal(target.hp, gap === 360 ? 89.36 : 100);
  }
});

test('a new E cancels incoming damage after a solid hit and before the next jab', () => {
  const { o, target, tick, advance } = duel();
  tick({ press: 'jab' });
  advance(5);
  const realHP = target.hp;
  assert.ok(realHP < 100);
  tick({ guard: true, press: 'jab' });
  advance(19, { guard: true });
  assert.equal(o.mode, 'kick');
  assert.ok(o.feint && o.phaseTicks);
  assert.equal(target.hp, realHP);
});

test('Obito keeps normal guard under active suppression and regains Kamui when it ends', () => {
  const { o, tick } = duel(2);
  o.suppressed = 2;
  tick({ guard: true });
  assert.equal(o.mode, 'guard');
  assert.equal(o.phaseTicks, 0);
  tick({ press: 'fan' });
  assert.equal(o.energy, 100);
  tick({ guard: true });
  assert.equal(o.phaseTicks, 1);
});

for (const seat of [0, 1]) {
  test('P' + (seat + 1) + ' can phase between an incoming jab and queued kick', () => {
    const { b, o, target, tick, advance } = duel(0, seat);
    const pad = new FightControls(keys[seat]);
    const key = seat ? 'Digit0' : 'KeyE';
    tick({}, { press: 'jab' });
    advance(5);
    const hp = o.hp;
    assert.ok(hp < 100 && o.stun && b.stop);
    pad.down(key, o);
    tick(pad.read(), { press: 'jab' });
    advance(b.stop, pad.read());
    tick(pad.read());
    assert.equal(o.phaseTicks, 1);
    assert.equal(o.stun, 0);
    assert.equal(o.mode, 'idle');
    assert.equal(o.energy, 91.975);
    assert.equal(o.riftEscape, 0);
    advance(12, pad.read());
    assert.equal(target.mode, 'kick');
    assert.ok(b.fx.some((e) => e.type === 'phase'));
    assert.equal(o.hp, hp);
    pad.up(key);
    tick(pad.read());
    assert.equal(o.phaseTicks, 0);
  });

  test('P' + (seat + 1) + ' can move immediately when phasing out of a launch', () => {
    const { b, o, tick, advance } = duel(0, seat);
    tick({}, { press: 'rise' });
    advance(7);
    advance(b.stop + 3);
    const hp = o.hp;
    assert.ok(o.stun && o.y > 0);
    tick({ guard: true, dir: 1 });
    assert.ok(o.phaseTicks && !o.stun && o.mode === 'jump' && o.z !== 0);
    assert.ok(o.vy <= 0 && o.hp === hp);
  });
}

test('a short E tap in hit-stop reaches one live frame, then releases', () => {
  const { b, o, tick, advance } = duel();
  tick({}, { press: 'jab' });
  advance(5);
  tick({ guard: true });
  advance(b.stop);
  tick();
  assert.equal(o.phaseTicks, 1);
  assert.equal(o.stun, 0);
  tick();
  assert.equal(o.phaseTicks, 0);
  assert.equal(o.energy, 91.975);
});

test('E keeps the 20 chakra S+U escape available when both arrive during a hit', () => {
  const { b, o, target, tick, advance } = duel();
  tick({}, { press: 'jab' });
  advance(5);
  o.energy = 20;
  tick({ guard: true, press: 'step' });
  advance(b.stop + 1, { guard: true });
  assert.equal(o.riftEscape, 300);
  assert.equal(o.energy, 0);
  assert.equal(target.link, 0);
});

test('E cannot cancel knockdown, suppression, an empty meter or the initial genjutsu trap', () => {
  for (const cause of ['down', 'suppression', 'empty', 'trap']) {
    const { b, o, target, tick, advance } = duel(2);
    if (cause === 'trap') b.trapInGenjutsu(target, o);
    else {
      o.set(cause === 'down' ? 'down' : 'hit');
      o.stun = 15;
      if (cause === 'suppression') o.suppressed = 15;
      if (cause === 'empty') o.energy = 0;
    }
    advance(b.stop);
    const stun = o.stun;
    tick({ guard: true });
    assert.equal(o.stun, stun - 1, cause);
    assert.equal(o.phaseTicks, 0, cause);
  }
});

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' charges rapidly only as Obito in either dimension, moving or still',
    () => {
      for (const trip of ['solo', 'shared', 'outside']) {
        const { b, o, target, tick, advance } = duel(0, seat, 800);
        if (trip === 'shared') b.shiftRealm(o, target, true);
        if (trip === 'solo') tick({ press: 'step' });
        const z = o.z;
        o.energy = target.energy = 0;
        const moving = { charge: true, dir: 1 };
        const still = { charge: true };
        advance(6, moving, still);
        assert.equal(o.energy, 0);
        advance(30, moving, still);
        assert.equal(o.energy, trip === 'outside' ? 7 : 50);
        assert.ok(Math.abs(o.z - z) > 120);
        assert.equal(target.energy, 7);
        advance(30, still, moving);
        assert.equal(o.energy, trip === 'outside' ? 17 : 100);
        assert.equal(target.energy, 17);
        if (trip === 'outside') continue;
        tick({ press: trip === 'solo' ? 'step' : 'barrage' });
        assert.ok(!o.riftEscape && !b.realm);
        o.energy = 0;
        advance(66, still, moving);
        assert.equal(o.energy, 17);
      }
    },
  );
  test(
    'P' +
      (seat + 1) +
      ' solo lasts five seconds, leaves outside weapons active, then locks only travel',
    () => {
      const { b, o, target, tick, advance } = duel(0, seat, 550);
      b.plant({ owner: target, x: -276, z: 334 });
      const life = b.anchors[0].life;
      tick({ press: 'step' });
      assert.ok(o.riftAxis && o.riftOrigin);
      assert.equal(o.riftEscape, 300);
      assert.equal(o.energy, 80);
      assert.equal(b.realm, 0);
      assert.equal(b.outside, null);
      advance(159, { press: 'jab' }, { press: 'jab' });
      // Stop swinging before the return so later hit-stop cannot pause recovery.
      advance(140, { press: 'jab' });
      assert.equal(o.riftEscape, 1);
      assert.equal(b.anchors[0].life, life - 300);
      assert.equal(o.hp, 100);
      assert.equal(target.hp, 100);
      tick();
      assert.equal(o.riftEscape, 0);
      assert.equal(o.kamuiCD, 300);
      assert.ok(!o.riftAxis && !o.riftOrigin);
      tick({ press: 'step' });
      tick({ press: 'barrage' });
      assert.equal(o.energy, 80);
      assert.equal(o.mode, 'idle');
      tick({ guard: true });
      assert.equal(o.phaseTicks, 1);
      tick({ press: 'fan' });
      assert.equal(o.mode, 'fan');
      assert.ok(Math.abs(o.energy - 61.975) < 1e-6);
      advance(295);
      assert.equal(o.kamuiCD, 1);
      tick({ press: 'step' });
      assert.equal(o.riftEscape, 300);
    },
  );
  test(
    'P' + (seat + 1) + ' solo does not reveal movement through heading, incoming shots or steering',
    () => {
      const results = [];
      for (const dir of [-1, 1]) {
        const { b, o, target, tick, advance } = duel(0, seat, 800);
        tick({ press: 'step' });
        advance(50, { dir }, { depth: -1 });
        tick({ dir }, { press: 'shot' });
        advance(8, { dir });
        const { vx, vy, vz } = b.shots[0];
        results.push([b.axis.x, b.axis.z, target.x, target.z, target.face, vx, vy, vz]);
        assert.ok(Math.abs(o.z) > 320);
      }
      assert.deepEqual(results[0], results[1]);
    },
  );
}
test('W+I and S+U share recovery proportional to the actual visit, with no stacked trips', () => {
  const { b, o, target, tick, advance } = duel();
  tick({ press: 'barrage' });
  advance(11);
  tick({ press: 'step' });
  assert.equal(b.realm, 899);
  assert.equal(o.energy, 70);
  assert.equal(o.riftEscape, 0);
  advance(118);
  tick({ press: 'barrage' });
  assert.equal(o.kamuiCD, 120);
  tick({ press: 'step' });
  assert.equal(o.energy, 70);
  assert.equal(o.riftEscape, 0);
  advance(118);
  tick({ press: 'step' });
  assert.equal(o.riftEscape, 300);
  advance(59);
  tick({ press: 'step' });
  assert.equal(o.kamuiCD, 60);
  o.energy = 100;
  tick({ press: 'barrage' });
  assert.equal(o.energy, 100);
  assert.equal(o.mode, 'idle');
  advance(58);
  tick({ press: 'barrage' });
  assert.equal(o.mode, 'absorb');
  assert.equal(o.energy, 70);
  b.reset();
  assert.ok(!b.p[0].kamuiCD && !b.p[0].riftEscape && !b.realm);
});
test('a blocked or missed W+I never locks S+U, and a failed S+U cannot block E', () => {
  for (const distance of [136, 1200]) {
    const { b, o, tick, advance } = duel(0, 0, distance);
    tick({ press: 'barrage' }, { guard: true });
    advance(35, {}, { guard: true });
    assert.ok(!b.realm && !o.kamuiCD);
    tick({ press: 'step' });
    assert.equal(o.riftEscape, 300);
    advance(30);
    tick({ press: 'step' });
    o.set('hit');
    o.stun = 15;
    tick({ press: 'step', guard: true });
    assert.ok(!o.stun && o.phaseTicks && !o.riftEscape);
  }
});
