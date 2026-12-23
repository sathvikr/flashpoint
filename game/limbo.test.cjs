'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const { Battle, FightControls, keys, separation } = vm.runInNewContext(
  ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8')).join('\n') +
    '\n;({ Battle, FightControls, keys, separation })',
  { Sound: { play() {} } },
);
function duel(seat = 0, id = 0, gap = 850, kind = 3) {
  const b = new Battle(kind, seat ? id : 5, 1, true, seat ? 5 : id);
  b.localSeat = seat;
  b.netSeed = 319;
  b.intro = 0;
  const m = b.p[seat],
    r = b.p[1 - seat];
  m.x = m.lastX = ((seat ? 1 : -1) * gap) / 2;
  r.x = r.lastX = -m.x;
  const tick = (me = '', them = '') => {
    const inputs = [me, them].map((v) => ({
      dir: 0,
      depth: 0,
      walk: true,
      ...(typeof v === 'string' ? { press: v } : v),
    }));
    b.tick(seat ? inputs.reverse() : inputs);
  };
  const wait = (n, me, them) => {
    for (let t = 0; t < n; t++) tick(me, them);
  };
  const until = (done, n = 120, me, them) => {
    for (let i = 0; i < n && !done(); i++) tick(me, them);
    assert.ok(done(), 'timed out: ' + done + ' in ' + m.mode + ' vs ' + r.mode);
  };
  const summon = () => {
    tick('fan');
    until(() => m.limbo.length);
    until(() => m.mode === 'idle');
  };
  return { b, m, r, tick, wait, until, summon };
}

const guard = { guard: true };
const point = ({ x, z }) => [x, z];
function madaraDamage(seat, mode, combo) {
  const { b, m, r } = duel(seat);
  m.set(mode);
  m.combo = combo;
  b.strike(m, r, m.move, mode);
  return 100 - r.hp;
}
function closeIn(m, r) {
  r.x = r.lastX = m.x + m.face * 130;
  r.z = r.lastZ = m.z;
}

for (const seat of [0, 1]) {
  const label = 'Madara P' + (seat + 1) + ' ';
  test(
    label + 'summons on frame ten, gets twelve seconds of shadows, then a six second cooldown',
    () => {
      const { m, r, b, tick, wait } = duel(seat, 0, 580);
      tick('fan');
      assert.equal(m.energy, 25);
      wait(9);
      assert.equal(m.limbo.length, 0);
      tick();
      assert.equal(m.limbo.length, 4);
      assert.equal(new Set(m.limbo.map((s) => point(s).join())).size, 4);
      assert.equal(b.shots.length, 0);
      // Block the shadows to count live frames without hit-stop.
      wait(20, '', guard);
      tick('fan', guard);
      assert.equal(m.energy, 25);
      assert.equal(m.notice, 'LIMBO ACTIVE');
      wait(697, '', guard);
      assert.ok(m.limbo.length === 4 && m.limbo.every((s) => s.life === 1));
      assert.equal(r.hp, 100);
      assert.equal(r.guard, 0);
      tick('', guard);
      assert.equal(m.limbo.length, 0);
      assert.equal(m.limboCD, 360);
      wait(358);
      tick('fan');
      assert.equal(m.notice, 'LIMBO RECHARGING');
      assert.equal(m.energy, 25);
      tick('fan');
      assert.equal(m.energy, 0);
      wait(10);
      assert.equal(m.limbo.length, 4);
      b.reset();
      assert.equal(b.p[seat].limbo.length, 0);
      assert.equal(b.p[seat].limboCD, 0);
    },
  );
  test(label + 'can have the summon interrupted before any shadow appears', () => {
    const { m, r, tick, wait } = duel(seat, 0, 130);
    tick('fan', 'jab');
    wait(5);
    assert.equal(m.mode, 'hit');
    wait(40);
    assert.equal(m.limbo.length, 0);
    assert.equal(m.limboCD, 0);
    assert.equal(r.hp, 100);
    tick('fan');
    wait(10);
    assert.equal(m.limbo.length, 4);
  });
  test(label + 'breaks a queued combo during hit-stop without shadows or damage', () => {
    const { b, m, r, tick, wait, until } = duel(seat, 0, 130);
    m.limboCD = 330;
    tick('', 'jab');
    until(() => m.stun);
    tick('', 'jab');
    until(() => r.combo === 2);
    assert.ok(b.stop > 0);
    const { hp, energy } = m;
    const pad = new FightControls(keys[seat]);
    pad.down(keys[seat][3], m, 'back', b.time);
    pad.down(keys[seat][7], m, 'technique', b.time);
    tick(pad.read(), 'jab');
    wait(b.stop);
    assert.equal(m.energy, energy);
    tick();
    assert.equal(m.mode, 'repulse');
    assert.equal(m.stun, 0);
    assert.ok(m.inv >= 16);
    assert.equal(m.energy, energy - 15);
    assert.equal(m.pushCD, 60);
    assert.equal(m.shiftCD, 0);
    assert.equal(m.limbo.length, 0);
    assert.ok(m.limboCD > 0);
    assert.equal(r.link, 0);
    assert.equal(r.combo, 0);
    assert.equal(m.combo, 0);
    assert.ok(b.fx.some((fx) => fx.type === 'repulse'));
    wait(23, '', 'jab');
    assert.ok(separation(m, r) > 380);
    assert.equal(m.hp, hp);
    assert.equal(r.hp, 100);
    assert.equal(m.energy, energy - 15);
  });

  test(label + 'stops a held Flash Dance after the first cut', () => {
    const { b, m, r, tick, wait, until } = duel(seat, 0, 800);
    for (const x of [-1260, -780, 275]) b.plant({ x: x * r.side, z: 0, id: 0, owner: r });
    const held = { dance: true, depth: -1 };
    tick('', { ...held, press: 'barrage' });
    until(() => m.hp < 100, 60, '', held);
    assert.equal(m.hp, 97);
    assert.ok(r.dance);
    tick('step', held);
    wait(45, '', held);
    assert.equal(m.hp, 97);
    assert.ok(!r.dance);
    assert.equal(r.combo, 0);
    assert.equal(b.anchors.length, 2);
    assert.equal(r.hp, 100);
  });

  test(label + 'can push out of block stun even against a wall', () => {
    const { b, m, r, tick, wait, until } = duel(seat, 0, 130);
    r.x = r.lastX = seat ? -1480 : 1480;
    m.x = m.lastX = r.x - m.face * 130;
    tick(guard, 'jab');
    until(() => m.stun, 30, guard);
    assert.equal(m.mode, 'guard');
    tick({ press: 'step', guard: true });
    wait(b.stop);
    tick();
    assert.equal(m.mode, 'repulse');
    wait(14);
    assert.ok(separation(m, r) > 345);
    assert.equal(r.hp, 100);
  });

  test(
    label + 'breaks a distant Universal Pull without hitting Sasuke from across the stage',
    () => {
      const { m, r, tick, wait, until } = duel(seat, 2, 680);
      tick('', 'fan');
      until(() => m.stun);
      assert.equal(r.mode, 'pull');
      const from = point(m),
        there = point(r);
      tick('step');
      wait(21);
      assert.equal(m.stun, 0);
      assert.equal(m.energy, 35);
      assert.deepEqual(point(m), from);
      assert.deepEqual(point(r), there);
      assert.equal(r.hp, 100);
    },
  );

  test(label + 'can repel the next combo on tick 60, or 240 in a 3.25 room', () => {
    for (const cooldown of [60, 240]) {
      const { b, m, tick, wait } = duel(seat, 4, 210);
      if (cooldown === 240) b.chakraDash = false;
      function caught() {
        m.set('hit');
        m.stun = 10;
        tick('step');
      }
      caught();
      assert.equal(m.mode, 'repulse');
      wait(cooldown - 2);
      caught();
      assert.equal(m.mode, 'hit');
      assert.equal(m.energy, 35);
      caught();
      assert.equal(m.mode, 'repulse');
      assert.equal(m.energy, 20);
    }
  });

  test(label + 'keeps Push and Shift independent and respects meter, cooldown and state', () => {
    const { b, m, r, tick, wait } = duel(seat, 4, 210);
    function caught() {
      m.set('hit');
      m.stun = 10;
      tick('step');
    }
    m.energy = 14;
    caught();
    assert.equal(m.stun, 9);
    assert.equal(m.energy, 14);
    assert.equal(m.notice, 'NEED 15 CHAKRA');
    m.energy = 15;
    m.suppressed = 15;
    caught();
    assert.equal(m.energy, 15);
    m.suppressed = 0;
    m.set('down');
    m.stun = 10;
    tick('step');
    assert.equal(m.energy, 15);
    b.limboPressure = false;
    caught();
    assert.equal(m.stun, 9);
    assert.equal(m.notice, 'NO SHADOW');
    b.limboPressure = true;
    caught();
    assert.equal(m.energy, 0);
    assert.equal(m.stun, 0);
    wait(22);
    m.energy = 50;
    caught();
    assert.equal(m.energy, 50);
    assert.equal(m.stun, 9);
    assert.equal(m.notice, 'PUSH RECHARGING');
    b.summonLimbo(m);
    caught();
    assert.equal(m.mode, 'step');
    assert.equal(m.energy, 45);
    assert.ok(m.pushCD > 0);
    caught();
    assert.equal(m.notice, 'SHIFT RECHARGING');
    assert.equal(m.energy, 45);
    m.limbo = [];
    wait(m.pushCD - 1);
    caught();
    assert.equal(m.mode, 'repulse');
    assert.equal(m.energy, 30);
    assert.equal(r.hp, 100);
  });

  test(label + 'cannot use a missing or unaffordable shadow', () => {
    const { m, tick, wait, summon } = duel(seat);
    tick('step');
    assert.equal(m.energy, 50);
    assert.equal(m.shiftCD, 0);
    assert.match(m.notice, /PUSH.*HIT/);
    m.energy = 24;
    tick('fan');
    wait(15);
    assert.equal(m.limbo.length, 0);
    assert.equal(m.energy, 24);
    m.energy = 29;
    summon();
    const old = point(m);
    tick('step');
    assert.equal(m.energy, 4);
    assert.deepEqual(point(m), old);
    assert.equal(m.shiftCD, 0);
    m.energy = 5;
    tick('step');
    assert.equal(m.energy, 0);
    assert.equal(m.shiftCD, 90);
  });

  for (const near of [false, true]) {
    test(
      label +
        'swaps both positions using the ' +
        (near ? 'farthest shadow up close' : 'nearest shadow from range'),
      () => {
        const { b, m, r, tick, wait, summon } = duel(seat, 0, 1200);
        summon();
        if (near) closeIn(m, r);
        const sorted = [...m.limbo].sort(
          (u, v) => separation(u, r) - separation(v, r),
        );
        const shadow = near ? sorted.at(-1) : sorted[0];
        assert.equal(b.limboTarget(m, r), shadow);
        const from = point(m),
          to = point(shadow);
        tick('step');
        assert.deepEqual(point(m), to);
        assert.deepEqual(point(shadow), from);
        assert.equal(m.limbo.length, 4);
        assert.equal(m.energy, 20);
        assert.equal(m.shiftCD, 90);
        assert.ok(m.hidden && m.inv);
        wait(88, '', guard);
        tick('step', guard);
        assert.equal(m.energy, 20);
        assert.equal(m.shiftCD, 1);
        tick('step', guard);
        assert.equal(m.energy, 15);
        assert.equal(m.shiftCD, 90);
      },
    );
  }

  for (const reverse of [false, true]) {
    test(
      label +
        'buffers ' +
        (reverse ? 'U then S' : 'S then U') +
        ' during hit-stop to escape a real combo',
      () => {
        const { b, m, r, tick, wait, until, summon } = duel(seat, 0, 1200);
        summon();
        closeIn(m, r);
        tick('', 'jab');
        until(() => m.stun);
        tick('', 'jab');
        until(() => r.combo === 2);
        assert.ok(b.stop >= 2 && m.stun > 0);
        const { hp, energy } = m;
        const farthest = [...m.limbo].sort((u, v) => separation(v, r) - separation(u, r))[0];
        const from = point(m),
          to = point(farthest);
        const pad = new FightControls(keys[seat]);
        const chord = reverse ? [7, 3] : [3, 7];
        pad.down(keys[seat][chord[0]], m, 'first', b.time);
        tick(pad.read(), 'jab');
        pad.down(keys[seat][chord[1]], m, 'second', b.time);
        const input = pad.read();
        assert.equal(input.press, 'step');
        tick(input);
        pad.up('first');
        pad.up('second');
        wait(b.stop);
        assert.equal(m.energy, energy);
        tick(pad.read());
        assert.equal(m.mode, 'step');
        assert.equal(m.energy, energy - 5);
        assert.equal(m.stun, 0);
        assert.equal(r.link, 0);
        assert.equal(r.combo, 0);
        assert.deepEqual(point(m), to);
        assert.deepEqual(point(farthest), from);
        wait(24, pad.read());
        assert.equal(m.hp, hp);
        assert.equal(m.energy, energy - 5);
        assert.equal(b.shots.length, 0);
      },
    );
  }

  test(label + 'three shadows can attack together while the reserve stays available for Shift', () => {
    for (const corner of [false, true]) {
      const { m, r, b, tick } = duel(seat, 0, 660);
      if (corner) {
        r.x = r.lastX = seat ? -1480 : 1480;
        m.x = m.lastX = r.x - (seat ? -220 : 220);
        m.z = m.lastZ = r.z = r.lastZ = seat ? -960 : 960;
        b.orient();
      }
      tick('fan', guard);
      for (let frame = 0; frame < 25; frame++) tick('', guard);
      const [lead, reserve, left, right] = m.limbo;
      let together = false;
      for (let frame = 0; frame < 680; frame++) {
        tick('', guard);
        assert.ok(['idle', 'run'].includes(reserve.mode));
        const attacks = ['jab', 'kick', 'cross', 'finish', 'heavy'];
        if ([lead, left, right].every((s) => attacks.includes(s.mode))) {
          together = true;
          assert.ok(separation(reserve, r) > 350);
          assert.ok(separation(lead, left) > 50 && separation(lead, right) > 50);
          assert.ok(separation(left, right) > 50);
        }
      }
      assert.ok(together);
      assert.equal(r.hp, 100);
      assert.equal(r.guard, 0);
    }
  });

  test(label + 'pursues a moving rival faster while keeping the same shadow back for Shift', () => {
    function chase(enabled) {
      const { b, m, r, wait, summon } = duel(seat, 0, 834);
      b.limboCombat = enabled;
      summon();
      wait(12, '', guard);
      wait(20, '', { dir: 1, guard: true });
      wait(33, '', guard);
      const [lead, reserve] = m.limbo;
      return { gap: separation(lead, r), escape: point(reserve) };
    }
    const original = chase(false);
    const current = chase(true);
    assert.ok(current.gap < original.gap - 20);
    assert.deepEqual(current.escape, original.escape);
  });

  test(
    label + '3.20 shadows keep the slow, avoidable jab and original damage',
    () => {
      for (const response of ['idle', 'strafe', 'guard', 'hit', 'jump', 'phase']) {
        const { m, r, b, tick, wait, until, summon } = duel(
          seat,
          response === 'phase' ? 4 : 0,
          660,
        );
        b.limboCombat = false;
        summon();
        const s = m.limbo[0];
        until(() => s.mode === 'jab', 200);
        const aim = [s.ax, s.az];
        const action = response === 'strafe' ? { dir: 1 } : response === 'jump' ? 'jump' : '';
        tick('', action);
        wait(10, '', response === 'strafe' ? action : '');
        assert.equal(r.hp, 100);
        if (response === 'hit') {
          r.set('hit');
          r.stun = 9;
        }
        tick(
          '',
          response === 'guard' || response === 'phase'
            ? guard
            : response === 'strafe'
              ? action
              : '',
        );
        assert.deepEqual([s.ax, s.az], aim);
        assert.equal(s.t, 12);
        assert.equal(m.energy, 25);
        if (response === 'idle') {
          assert.equal(r.hp, 99.34);
          assert.equal(r.stun, 6);
          assert.equal(b.beat.attack, 'limbo');
          assert.equal(b.stop, 2);
          assert.ok(!m.connected && !m.pressure);
        } else {
          assert.equal(r.hp, 100, response);
          assert.equal(b.stop, 0);
          if (response === 'hit') assert.equal(r.stun, 8);
          if (response === 'guard') assert.equal(r.guard, 0);
        }
      }
    },
  );

  test(label + 'shadows halve the matching Madara hit, including long combo scaling', () => {
    for (const mode of ['jab', 'kick', 'cross', 'finish', 'heavy']) {
      for (const combo of [0, 6, 10]) {
        const { b, m, r } = duel(seat);
        b.summonLimbo(m);
        const s = m.limbo[0];
        s.x = r.x - m.face * 110;
        s.z = r.z;
        b.startLimboStrike(s, r, mode);
        m.combo = combo;
        assert.ok(b.limboContact(m, r, s, 150));
        // HP is stored to the nearest hundredth, even for odd hundredths.
        const half = madaraDamage(seat, mode, combo) / 2;
        assert.ok(Math.abs(100 - r.hp - half) <= 0.005001, mode + ' at combo ' + combo);
      }
    }
  });

  test(label + '3.21 rooms keep the flat 1 HP hit even for a heavy attack', () => {
    const { b, m, r } = duel(seat);
    b.limboHalfDamage = false;
    b.summonLimbo(m);
    const s = m.limbo[0];
    s.x = r.x - m.face * 110;
    s.z = r.z;
    b.startLimboStrike(s, r, 'heavy');
    m.combo = 10;
    assert.ok(b.limboContact(m, r, s, 150));
    assert.equal(r.hp, 99);
  });

  test(label + 'Normal CPU shadows dash, confirm four lights and mix in heavies', () => {
    const { b, m, r, tick, summon } = duel(seat, 0, 1200);
    summon();
    const contacts = new Set();
    const modes = m.limbo.map(() => []);
    let lastHit = -Infinity;
    for (let t = 0; t < 960 && m.limbo.length; t++) {
      const hp = r.hp;
      const alreadyHit = new Set(m.limbo.filter((s) => s.connected));
      tick();
      for (const [i, s] of m.limbo.entries()) {
        if (modes[i].at(-1) !== s.mode) modes[i].push(s.mode);
        if (s.mode === 'dash' && !s.t)
          assert.ok(Math.hypot(s.x - s.lastX, s.z - s.lastZ) > 40);
      }
      if (hp === r.hp) continue;
      const damage = +(hp - r.hp).toFixed(2);
      assert.equal(b.beat.attack, 'limbo');
      assert.equal(r.stun, 4);
      assert.ok(b.time - lastHit >= 14);
      lastHit = b.time;
      const landed = m.limbo.filter((s) => s.connected && !alreadyHit.has(s));
      assert.equal(landed.length, 1);
      const mode = landed[0].mode;
      const half = madaraDamage(seat, mode, m.combo - 1) / 2;
      assert.ok(Math.abs(damage - half) <= 0.005001, mode);
      contacts.add(mode);
    }
    assert.ok(modes.some((list) => list.includes('dash')));
    assert.ok(modes.some((list) => list.join(' ').includes('jab kick cross finish')));
    assert.ok(modes[1].every((mode) => ['idle', 'run'].includes(mode)));
    for (const move of ['jab', 'kick', 'cross', 'finish', 'heavy']) assert.ok(contacts.has(move), move);
    assert.equal(m.energy, 25);
    assert.ok(!m.connected && !m.pressure);
  });

  test(label + 'legacy rooms can rush alone or send three shadows to flank while one stays back during Limbo Assault', () => {
    for (const active of [false, true]) {
      const { m, r, b, tick, wait, until } = duel(seat, 0, 580);
      b.sixPaths = b.specialTiers = false;
      // Count only Assault hits, without a free attack during summon recovery.
      if (active) b.summonLimbo(m);
      tick('barrage');
      assert.equal(m.energy, 0);
      until(() => m.t === 8);
      if (active) {
        const [lead, reserve, left, right] = m.limbo;
        assert.ok([lead, left, right].every((s) => s.mode === 'jab' && separation(s, r) < 125));
        assert.ok((left.z - r.z) * (right.z - r.z) < 0);
        assert.ok(reserve.mode !== 'jab' && separation(reserve, r) > 350);
      } else assert.equal(m.limbo.length, 0);
      until(() => r.mode === 'down');
      assert.equal(b.beat.attack, 'barrage');
      assert.equal(m.t, 19);
      assert.equal(m.combo, active ? 2 : 1);
      assert.equal(r.hp, active ? 92.23 : 93);
      wait(54);
      assert.equal(r.hp, active ? 92.23 : 93);
    }
  });
  test(label + 'fires one Truth-Seeking Orb or Majestic Flame across the arena', () => {
    for (const move of ['shot', 'super']) {
      const { m, r, b, tick, wait, until } = duel(seat, 0, 1100);
      tick(move);
      until(() => b.shots.length);
      assert.equal(m.energy, move === 'shot' ? 50 : 20);
      assert.equal(b.shots.length, 1);
      assert.equal(b.shots[0].mode, move);
      assert.equal(b.shots[0].owner, m);
      assert.ok(Number.isFinite(b.shots[0].vx));
      until(() => r.hp < 100);
      wait(48);
      assert.equal(r.hp, move === 'shot' ? 98.46 : 92.72);
      assert.equal(b.shots.length, 0);
      assert.equal(b.anchors.length, 0);
    }
  });
  test(label + 'the first flame frame covers point-blank range', () => {
    const { b, m, r } = duel(seat, 0, 0);
    b.shoot(m, r, 'super');
    b.projectiles();
    assert.equal(r.hp, 92.72);
    assert.equal(b.shots.length, 0);
  });
  test(label + 'Majestic Destroyer Flame fans out along its release heading and hits once', () => {
    for (const [range, sidestep, hp] of [
      [210, 700, 100], // Still narrow at the caster.
      [1050, 700, 92.72],
      [1050, 990, 100], // Beyond the fully spread wing.
    ]) {
      const { m, r, b, tick, wait, until } = duel(seat, 0, range);
      m.z = m.lastZ = r.z = r.lastZ = -100;
      tick('super');
      until(() => b.shots.length);
      assert.equal(b.shots[0].type, 'majestic');
      r.z = r.lastZ = m.z + sidestep;
      wait(110);
      assert.equal(r.hp, hp);
      assert.equal(b.shots.length, 0);
    }
  });
  test(
    label + 'Majestic Flame sweeps a diagonal wing while older rooms retain the fireball',
    () => {
      for (const wave of [true, false]) {
        const { m, r, b, wait } = duel(seat, 0, 630);
        b.majesticWave = wave;
        m.z = m.lastZ = -420;
        r.z = r.lastZ = 420;
        b.shoot(m, r, 'super');
        assert.equal(b.shots[0].type, wave ? 'majestic' : 'vortex');
        // A 500-unit sidestep perpendicular to the original 630 by 840 line.
        r.x = r.lastX = r.x - m.face * 400;
        r.z = r.lastZ = 720;
        wait(90);
        assert.equal(r.hp, wave ? 92.72 : 100);
      }
    },
  );
  test(label + 'Majestic Flame wings respect guard, Ultra Instinct and barrier reflection', () => {
    for (const defense of ['guard', 'instinct', 'barrier']) {
      const { m, r, b, until, wait } = duel(seat, defense === 'guard' ? 0 : 1, 1050);
      b.shoot(m, r, 'super');
      r.z = r.lastZ = 500;
      if (defense === 'barrier') {
        r.barrier = 120;
        until(() => b.shots[0]?.owner === r);
        assert.ok(r.barrier > 0 && r.barrier < 120);
        assert.equal(b.shots[0].mode, 'shot');
        assert.equal(b.shots[0].type, undefined);
        assert.deepEqual(point(b.shots[0]), point(r));
      } else if (defense === 'instinct') {
        until(() => r.dodge > 0, 60, '', guard);
        assert.ok(b.shots[0].evaded);
      } else until(() => !b.shots.length, 60, '', guard);
      wait(60);
      assert.equal(r.hp, defense === 'guard' ? 98.6 : 100);
    }
  });
  test(label + 'legacy rooms lock Heavenfall to the original position, allowing a dash out', () => {
    for (const dodge of [false, true]) {
      const { m, r, b, tick, wait, until } = duel(seat, 0, 2400);
      b.sixPaths = false;
      const target = point(r);
      tick('nova');
      assert.equal(m.energy, 0);
      assert.deepEqual(point(m.focusPoint), target);
      until(() => !b.cut);
      tick('', dodge ? 'dash' : '');
      wait(26);
      assert.equal(m.t, 27);
      assert.deepEqual(point(m.focusPoint), target);
      assert.equal(r.hp, 100);
      tick();
      assert.equal(r.hp, dodge ? 100 : 90.48);
      wait(45);
      assert.equal(r.hp, dodge ? 100 : 90.48);
    }
  });

  test(label + 'loses all shadows to Whis’s rewind and must wait to resummon', () => {
    const { m, r, b, tick, until, summon } = duel(seat, 1);
    summon();
    r.energy = 90;
    tick('step', 'nova');
    assert.ok(b.rewind);
    assert.equal(m.limbo.length, 0);
    assert.equal(m.limboCD, 360);
    assert.equal(m.energy, 25);
    until(() => !b.rewind);
    tick('fan');
    assert.equal(m.energy, 25);
    assert.equal(m.limbo.length, 0);
    assert.equal(m.notice, 'LIMBO RECHARGING');
  });
  test(label + 'cannot summon, shift, assault or land shadow hits under Suppression', () => {
    const { b, m, r, tick, wait, until } = duel(seat, 2, 580);
    b.stormKit = false; // Pre-3.32 Suppression.
    // Start these defenses on the summon frame so a faster shadow
    // cannot interrupt the test before the protection is active.
    m.energy = 75;
    b.summonLimbo(m);
    tick('', 'nova');
    until(() => m.genjutsu);
    tick('', 'shot');
    until(() => m.suppressed);
    const life = m.limbo[0].life;
    wait(28);
    for (const key of ['step', 'barrage', 'fan']) {
      tick(key);
      assert.equal(m.notice, 'SUPPRESSED');
      assert.equal(m.mode, 'idle');
    }
    wait(120);
    assert.ok(m.suppressed > 0);
    assert.equal(m.limbo[0].life, life - 151);
    assert.equal(m.energy, 75);
    assert.equal(r.hp, 100);
    assert.equal(m.shiftCD, 0);
    until(() => !m.suppressed);
    tick('step');
    assert.equal(m.energy, 70);
    assert.equal(m.shiftCD, 90);
  });
  test(label + 'cannot shift or get free shadow hits while trapped in Tsukuyomi', () => {
    const { b, m, r, tick, wait, until } = duel(seat, 3, 580);
    m.energy = 25;
    b.summonLimbo(m);
    tick('', 'barrage');
    until(() => m.tsuku);
    const life = m.limbo[0].life;
    tick('step');
    wait(155);
    assert.ok(m.tsuku);
    assert.equal(m.energy, 25);
    assert.equal(m.shiftCD, 0);
    assert.equal(r.hp, 100);
    assert.ok(m.limbo[0].life < life);
    until(() => !m.tsuku);
    tick();
    assert.equal(m.shiftCD, 0);
  });
  test(label + 'cannot strike across Kamui or shift out of the shared dimension', () => {
    for (const solo of [false, true]) {
      const { m, r, b, tick, wait, until } = duel(seat, 4, 580);
      m.energy = 25;
      b.summonLimbo(m);
      if (!solo) closeIn(m, r);
      tick('', solo ? 'step' : 'barrage');
      until(() => (solo ? r.riftEscape : b.realm));
      const life = m.limbo[0].life;
      wait(140);
      assert.ok(solo ? r.riftEscape : b.realm);
      assert.equal(r.hp, 100);
      assert.equal(m.limbo[0].life, life - 140);
      if (!solo) {
        tick('step');
        assert.equal(m.shiftCD, 0);
        assert.equal(m.energy, 25);
        assert.equal(m.notice, 'OUTSIDE KAMUI');
      }
    }
  });
}

test('CPU Madara summons four shadows from range in Single Battle', () => {
  const { m, wait } = duel(1, 0, 1200, 0);
  wait(11);
  assert.equal(m.mode, 'fan');
  assert.equal(m.energy, 25);
  assert.equal(m.limbo.length, 4);
});

test('3.19 peers retain two shadows that take turns every three seconds', () => {
  for (const seat of [0, 1]) {
    const { b, m, r, tick, until } = duel(seat, 0, 130);
    b.limboFour = b.limboCombat = false;
    tick('fan');
    until(() => m.limbo.length === 2);
    for (let turn = 0; turn < 4; turn++) {
      const remaining = 720 - 180 * turn - 165;
      until(() => m.limbo[0].life <= remaining, 200);
      assert.ok(separation(m.limbo[turn % 2], r) < 165);
      assert.ok(separation(m.limbo[1 - turn % 2], r) > 350);
    }
    assert.ok(r.hp >= 96 && r.hp < 100);
  }
});
