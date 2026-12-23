'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const source = (file) => readFileSync(join(__dirname, file), 'utf8');
const Battle = vm.runInNewContext(source('battle.js') + '\nBattle', { Sound: { play() {} } });

function duel(seat = 0, gap = 834, kind = 1) {
  const game = new Battle(kind, seat, 1, true);
  game.intro = 0;
  const minato = game.p[seat],
    whis = game.p[1 - seat];
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const tick = (minatoKey = '', whisKey = '', guard = false, dir = 0) => {
    const controls = [
      { dir, press: minatoKey },
      { dir: 0, press: whisKey, guard },
    ];
    game.tick(seat ? controls.reverse() : controls);
  };
  const run = (n, guard = false) => {
    for (let i = 0; i < n; i++) tick('', '', guard);
  };
  const wait = (fn) => {
    for (let i = 0; i < 300; i++) {
      if (fn()) return;
      tick();
    }
    assert.fail('Timeout waiting for ' + fn);
  };
  return { game, m: minato, w: whis, tick, run, wait };
}

// Older rooms still use Angel Barrier and the three-orb fan.
function legacyDuel(...args) {
  const match = duel(...args);
  match.game.chronos = false;
  return match;
}

for (const seat of [0, 1]) {
  const player = 'Minato P' + (seat + 1);
  test(
    player + ' • Ultra Instinct handles basics, guard breaks, shots, assists and marked cross-ups',
    () => {
      for (const attack of [
        'jab',
        'rise',
        'heavy',
        'shot',
        'fan',
        'assist',
        'step',
        'super',
        'barrage',
        'nova',
      ]) {
        const { tick, run, w, m } = duel(
          seat,
          ['jab', 'rise', 'heavy', 'step'].includes(attack) ? 120 : 834,
        );
        const marked = ['step', 'super', 'barrage', 'nova'].includes(attack);
        w.mark = marked;
        tick(attack === 'step' ? 'shot' : attack, '', true);
        let dodged = false;
        for (let i = 0; i < 160; i++) {
          tick('', '', true);
          if (w.dodge) dodged = true;
          assert.equal(w.hp, 100, attack);
          assert.equal(w.guard, 0, attack);
          assert.equal(w.mark, marked, attack);
          assert.equal(m.combo, 0, attack);
        }
        assert.ok(dodged, attack);
        run(300, true);
        assert.equal(w.mode, 'guard');
      }
    },
  );
  test(player + ' • only a clean palm marks and a blocked attempt never throws a blade', () => {
    for (const counter of ['stance', 'barrier', 'retreat']) {
      const { game, m, w, tick, run } = duel(seat, 160);
      if (counter === 'barrier') game.chronos = false;
      tick(
        'shot',
        counter === 'barrier' ? 'step' : counter === 'retreat' ? 'evade' : '',
        counter === 'stance',
      );
      assert.equal(m.mode, 'tag');
      run(24, counter === 'stance');
      assert.equal(w.mark, false, counter);
      assert.equal(m.tagged, false, counter);
      assert.equal(game.shots.length + game.anchors.length, 0);
      assert.equal(w.hp, 100);
    }
  });
  test(player + ' • kunai, assists and melee cannot erase a seal', () => {
    for (const press of ['shot', 'fan', 'assist', 'jab', 'rise', 'heavy']) {
      const { w, tick, wait } = duel(seat, ['jab', 'rise', 'heavy'].includes(press) ? 120 : 640);
      w.mark = true;
      tick(press);
      wait(() => w.hp < 100);
      assert.equal(w.mark, true, press);
    }
  });
  test(
    player + ' • cross-ups only follow connected melee and never require or spend a mark',
    () => {
      for (const initial of [false, true]) {
        const { m, w, game, tick, wait } = duel(seat, 130);
        w.mark = initial;
        for (let i = 1; i <= 4; i++) {
          tick('jab');
          wait(() => m.combo === i);
          if (i === 3) assert.ok((w.x - m.x) * (seat ? -1 : 1) < 0);
        }
        assert.equal(w.mark, initial);
        assert.ok(game.fx.some((x) => x.type === 'blink' && x.attack === 'finish'));
      }
      const blocked = duel(seat, 115);
      // Misses now advance the string. Give Whis enough Ki to evade all
      // seven swings so this still tests cross-ups, not Ki exhaustion.
      blocked.w.energy = 100;
      for (let i = 0; i < 80; i++) {
        blocked.tick(i % 10 === 0 ? 'jab' : '', '', true);
        assert.equal(blocked.m.hidden, 0);
        assert.equal(blocked.m.tagged, false);
      }
      assert.equal(blocked.w.hp, 100);
    },
  );
  test(
    player + ' • Minato vanishes into a moving flash for seven frames during dash and retreat',
    () => {
      for (const action of ['dash', 'evade']) {
        const { game, m, w, tick } = duel(seat);
        tick(action, action);
        const effects = game.fx.filter((x) => x.type === 'flashDash');
        assert.equal(effects.length, 1);
        assert.equal(effects[0].x, m.lastX);
        for (let i = 0; i < 10; i++) {
          assert.equal(m.hidden, 0);
          assert.equal(m.flashStep, i > 0 && i < 8);
          assert.equal(w.flashStep, false);
          assert.equal(m.tagged, false);
          assert.ok(!game.fx.some((x) => x.type === 'blink'));
          tick();
        }
      }
    },
  );
  test(player + ' • a held stance cannot call assists or interrupt attack recovery', () => {
    const { game, tick, m, w, run } = duel(seat, 120);
    tick('', 'assist', true);
    assert.equal(game.shots.length, 0);
    assert.equal(w.assistCD, 0);
    // A slow projectile startup gives the jab a clean hit from either seat.
    tick('jab', 'shot');
    run(8, true);
    assert.equal(w.hp, 98.68);
    assert.equal(m.combo, 1);
    assert.equal(w.mark, false);
  });
  test(
    player + ' • barrier reflects a blade during an attack and never leaves a warp point',
    () => {
      const { game, tick, m, w, run, wait } = legacyDuel(seat);
      tick('shot', 'step');
      run(19);
      tick('', 'jab');
      wait(() => game.shots.some((s) => s.owner === w));
      assert.equal(w.mode, 'jab');
      assert.ok(w.barrier > 0);
      assert.equal(w.hp, 100);
      assert.equal(w.mark, false);
      tick('step');
      assert.equal(m.hidden, 0);
      wait(() => m.hp < 100);
      assert.equal(m.hp, 98.46);
      assert.equal(game.shots.length + game.anchors.length, 0);
    },
  );
  test(player + ' • an active barrier cannot stack or refresh, but expiry allows a free recast', () => {
    const { tick, w, run } = legacyDuel(seat);
    w.energy = 0;
    tick('', 'step');
    assert.equal(w.barrier, 120);
    assert.equal(w.barrierCD, 0);
    run(38);
    tick('', 'step');
    assert.equal(w.barrier, 81);
    run(81);
    assert.equal(w.barrier, 0);
    tick('', 'step');
    assert.equal(w.barrier, 120);
    assert.equal(w.barrierCD, 0);
    assert.equal(w.energy, 0);
  });
  test(player + ' • one barrier reflects two successive kunai without a second cast', () => {
    const { game, tick, m, w, wait } = legacyDuel(seat, 640);
    for (let i = 0; i < 2; i++) {
      const hp = m.hp;
      tick('shot', i ? '' : 'step');
      wait(() => game.shots.some((s) => s.owner === w));
      wait(() => m.hp < hp);
      assert.ok(w.barrier > 0);
      assert.equal(w.hp, 100);
      assert.equal(game.anchors.length, 0);
      wait(() => m.mode === 'idle');
    }
    assert.equal(m.hp, 96.92);
  });
  test(player + ' • 3.35 allows a new barrier on the first tick after a reflection', () => {
    const { game, tick, w, wait } = legacyDuel(seat);
    game.fullBarrier = false;
    tick('shot', 'step');
    wait(() => game.shots.some((shot) => shot.owner === w));
    assert.equal(w.barrier, 0);
    assert.equal(w.barrierCD, 0);
    tick('', 'step');
    assert.equal(w.barrier, 120);
    assert.equal(w.noticeTime, 0);
    assert.equal(w.hp, 100);
  });
  test(player + ' • 3.34 still requires a recharge after reflecting a kunai', () => {
    const { game, tick, w, wait, run } = legacyDuel(seat);
    game.fullBarrier = false;
    game.instantBarrier = false;
    tick('shot', 'step');
    wait(() => game.shots.some((shot) => shot.owner === w));
    tick('', 'step');
    assert.equal(w.barrier, 0);
    assert.match(w.notice, /RECHARGING/);
    run(360);
    tick('', 'step');
    assert.equal(w.barrier, 120);
    assert.equal(w.barrierCD, 360);
  });
  test(player + ' • 3.35 still permits recasts during the original barrier animation', () => {
    const { game, tick, w, wait } = legacyDuel(seat, 120);
    game.fullBarrier = false;
    tick('jab', 'step');
    assert.equal(w.barrier, 120);
    wait(() => !w.barrier);
    assert.equal(w.mode, 'step');
    const frame = w.t;
    assert.ok(frame > 0 && frame < 18);
    tick('', 'step');
    assert.equal(w.barrier, 120);
    assert.equal(w.barrierCD, 0);
    assert.equal(w.t, frame + 1, 'recasting must not restart the animation');
    assert.equal(w.hp, 100);
    tick('', 'step');
    assert.equal(w.barrier, 119, 'an active shield cannot refresh during the same animation');
  });
  test(player + ' • barrier denies a jab and a palm mark, then expires on schedule', () => {
    const { tick, m, w, run } = legacyDuel(seat, 120);
    tick('jab', 'step');
    run(19);
    assert.equal(w.barrier, 101);
    assert.equal(m.combo, 0);
    tick('shot');
    assert.equal(m.mode, 'tag');
    run(18);
    assert.equal(w.hp, 100);
    assert.equal(w.mark, false);
    assert.equal(w.barrier, 82);
    run(82);
    assert.equal(w.barrier, 0);
    // Two deflections pushed Minato back. Step into palm range to try again.
    for (let i = 0; i < 10; i++) tick('', '', false, seat ? -1 : 1);
    tick('shot');
    run(18);
    assert.ok(w.mark);
  });
  test(player + ' • Temporal Do-Over clears a seal at full health and permits a fresh tag', () => {
    const { game, m, w, tick, wait, run } = duel(seat, 130);
    tick('shot');
    wait(() => w.mark);
    assert.equal(w.hp, 100);
    w.energy = 50;
    tick('', 'nova');
    wait(() => game.rewind);
    assert.equal(w.mark, false);
    assert.equal(w.energy, 0);
    assert.equal(w.hp, 100);
    assert.ok(!w.mark && !game.anchors.length && !game.shots.some((s) => !s.id));
    assert.ok(!game.fx.some((e) => e.type === 'seal'));
    assert.match(w.notice, /SEAL CLEARED/);
    run(84);
    tick('chase');
    assert.equal(m.hidden, 0);
    assert.equal(m.mode, 'dash');
    wait(() => m.mode === 'idle');
    tick('shot');
    wait(() => w.mark);
    w.energy = 100;
    tick('', 'nova');
    wait(() => game.rewind);
    assert.equal(w.mark, false);
    assert.equal(w.energy, 50);
  });
  test(player + ' • low Ki leaves the field intact and does not queue a future cast', () => {
    const { game, w, tick, run } = duel(seat);
    w.energy = 0;
    tick('', 'nova');
    assert.equal(w.energy, 0);
    assert.equal(game.rewind, null);
    tick('fan');
    run(12);
    w.energy = 49;
    tick('', 'nova');
    assert.equal(w.energy, 49);
    assert.equal(w.notice, 'NEED 50 KI');
    assert.equal(game.shots.length, 5);
    w.energy = 100;
    run(20);
    assert.equal(game.rewind, null);
    assert.equal(w.energy, 100);
  });
  test(
    player + ' • rewind removes planted and airborne blades and echo shots, preserving Whis orbs',
    () => {
      const { game, w, m, tick, run, wait } = duel(seat);
      tick('fan');
      run(55, true);
      assert.ok(game.anchors.length >= 4);
      assert.equal(w.hp, 100);
      tick('shot', 'assist');
      run(7);
      tick('assist');
      assert.ok(game.shots.some((s) => s.owner === m && s.assist));
      assert.ok(game.shots.some((s) => s.owner === m && !s.assist));
      const orb = game.shots.find((s) => s.owner === w);
      assert.ok(orb);
      w.energy = 50;
      const cleared = game.anchors.length + game.shots.length - 1;
      tick('', 'nova');
      wait(() => game.rewind);
      assert.equal(game.shots.length, 1);
      assert.equal(game.shots[0], orb);
      assert.equal(game.anchors.length, 0);
      assert.ok(!w.mark && !game.anchors.length && !game.shots.some((s) => !s.id));
      assert.equal(game.fx.filter((e) => e.type === 'unseal').length, cleared);
      run(120);
      assert.equal(w.hp, 100);
      assert.equal(game.anchors.length, 0);
      assert.equal(game.shots.length, 0);
    },
  );
  test(player + ' • a kunai by itself is enough for a full-health rewind', () => {
    const { game, w, tick, run } = duel(seat);
    tick('shot');
    run(10);
    assert.equal(game.shots.length, 1);
    w.energy = 50;
    tick('', 'nova');
    assert.ok(game.rewind);
    assert.equal(game.shots.length, 0);
    assert.equal(w.energy, 0);
    assert.equal(w.hp, 100);
    assert.ok(!w.notice.includes('+0'));
  });
  test(player + ' • reverse playback freezes friendly orbs and resumes them after the cast', () => {
    const { game, w, tick, wait, run } = duel(seat);
    tick('', 'shot');
    wait(() => game.shots.length > 0);
    const orb = game.shots[0],
      start = orb.x;
    w.energy = 100;
    tick('', 'nova');
    run(62);
    assert.equal(game.rewind, null);
    assert.equal(orb.x, start);
    assert.equal(w.energy, 50);
    tick();
    assert.notEqual(orb.x, start);
  });
  test(player + ' • no free warps from dashes, specials or missing blades', () => {
    for (const input of ['dash', 'evade', 'chase', 'barrage', 'nova', 'step', 'super']) {
      const { tick, m, w } = duel(seat);
      tick(input, 'chase');
      for (let i = 0; i < 100; i++) {
        assert.equal(m.hidden + w.hidden, 0, input);
        if (input === 'dash')
          assert.ok((w.x - m.x) * (seat ? -1 : 1) > 0, 'head-on dashes must not cross');
        assert.ok(Math.abs(m.x - m.lastX) < 60, input);
        assert.ok(Math.abs(w.x - w.lastX) < 60, input);
        tick();
      }
      assert.equal(m.energy, input === 'super' ? 20 : 50, input);
    }
  });
  test(
    player + ' • one palm lasts the entire round, across consecutive warps and the next special',
    () => {
      const { game, m, w, tick, wait, run } = duel(seat, 130);
      tick('shot');
      wait(() => w.mark);
      run(1800);
      assert.equal(w.mark, true);
      const before = m.energy;
      tick('chase');
      for (let i = 0; i < 8; i++) {
        assert.equal(m.hidden, 3);
        assert.equal(m.cd, 0);
        assert.equal(m.flashStep, false);
        assert.equal(w.mark, true);
        const side = Math.sign(m.x - w.x);
        tick('chase');
        run(2);
        assert.equal(Math.sign(m.x - w.x), -side);
      }
      assert.equal(m.energy, before);
      run(10);
      tick('barrage');
      wait(() => m.combo === 4);
      assert.equal(w.mark, true);
      assert.equal(w.hp, 91.32);
      assert.equal(m.energy, before - 30);
      // Simulate the end-of-round countdown and check the next pair of actors.
      game.clock = 1;
      wait(() => game.round === 2);
      assert.equal(game.p[1 - seat].mark, false);
      assert.equal(game.p[seat].cd, 0);
    },
  );
  test(player + ' • marked warps bypass and preserve a running dash cooldown', () => {
    const { game, m, w, tick, wait, run } = duel(seat, 150);
    tick('shot');
    wait(() => w.mark);
    run(25);
    tick('evade');
    assert.equal(m.cd, 28);
    run(10);
    assert.ok(Math.abs(m.x - w.x) > 420);
    tick('chase');
    assert.equal(m.hidden, 3);
    assert.equal(m.cd, 17);
    run(3);
    tick('chase');
    assert.equal(m.hidden, 3);
    assert.equal(m.cd, 13);
    assert.equal(w.mark, true);
    assert.equal(game.shots.length, 0);
    assert.ok(Math.abs(m.x - w.x) <= 125);
  });
  test(
    player + ' • marked close U slashes, distant U still throws, and no warp eats the seal',
    () => {
      const { game, m, w, tick, wait, run } = duel(seat, 150);
      tick('shot');
      wait(() => w.mark);
      run(310);
      tick('shot');
      assert.equal(m.mode, 'step');
      wait(() => w.hp === 96.92);
      assert.equal(w.mark, true);
      run(42);
      tick('evade');
      run(12);
      tick('shot');
      assert.equal(m.mode, 'shot');
      wait(() => game.shots.length === 1);
      tick('step');
      assert.ok(m.hidden);
      assert.equal(game.shots.length, 0);
      assert.equal(w.mark, true);
      run(12);
      tick('step');
      assert.ok(m.groundSeal);
      assert.equal(w.hp, 96.92);
      assert.equal(w.mark, true);
    },
  );
  test(player + ' • U then S+U intercepts the moving kunai ahead of old anchors', () => {
    const { game, tick, m, w, run } = duel(seat);
    tick('fan');
    run(55, true);
    const count = game.anchors.length;
    assert.ok(count >= 4);
    tick('shot');
    run(13);
    const s = game.shots[0];
    assert.equal(s.mode, 'shot');
    assert.ok(s.y > 105);
    tick('step');
    assert.ok(m.hidden);
    assert.equal(m.x, s.x);
    assert.equal(m.z, s.z);
    assert.equal(m.y, s.y - 105);
    assert.equal(w.mark, false);
    assert.equal(game.shots.length, 0);
    assert.equal(game.anchors.length, count);
  });
  test(player + ' • moving sideways never steers S+U off the safest distant blade', () => {
    for (const dir of [-1, 0, 1]) {
      const { game, tick, run, w, m } = duel(seat);
      tick('fan');
      run(11);
      assert.equal(game.shots.length, 5);
      assert.equal(new Set(game.shots.map((s) => s.vz)).size, 5);
      run(43);
      assert.equal(game.anchors.length, 4);
      assert.equal(w.mark, false);
      const anchors = Array.from(game.anchors);
      const chosen = game.raijinPreview(m);
      tick('step', '', false, dir);
      const used = anchors.find((p) => m.x === p.x && m.z === p.z);
      assert.ok(used);
      assert.equal(used, chosen);
      assert.deepEqual(
        [...game.anchors],
        anchors.filter((p) => p !== used),
      );
      assert.equal(w.mark, false);
      run(7 * 60);
      assert.equal(game.anchors.length, 3);
      run(23 * 60);
      assert.equal(game.anchors.length, 0);
      assert.equal(w.mark, false);
    }
  });
  for (const legacy of [false, true]) {
    const seconds = legacy ? 7 : 30;
    test(
      player +
        ' • a missed throw lasts ' +
        seconds +
        ' active seconds from landing' +
        (legacy ? ' in legacy rooms' : ''),
      () => {
        const { game, m, tick, run } = duel(seat);
        if (legacy) game.duelUpdate = false;
        tick('shot', '', true);
        for (let i = 0; i < 60 && !game.anchors.length; i++) tick('', '', true);
        assert.equal(game.anchors.length, 1);
        const blade = game.anchors[0];
        game.stop = 5;
        game.cut = 8;
        run(13);
        assert.equal(blade.life, seconds * 60);
        run(seconds * 60 - 1);
        assert.equal(game.bladeTarget(m, true), blade);
        tick();
        assert.equal(game.anchors.length, 0);
        assert.equal(game.bladeTarget(m, true), null);
      },
    );
  }
  test(player + ' • fresh blades cannot carry over to the next round', () => {
    const { game, m, tick, run } = duel(seat);
    game.plant({ owner: m, x: 810, z: 130 });
    game.clock = 1;
    tick();
    assert.equal(game.anchors.length, 0);
    run(112);
    assert.equal(game.round, 2);
    assert.equal(game.anchors.length, 0);
  });
  test(player + ' • six overlapping spreads keep all 24 blades until Whis rewinds', () => {
    const { game, m, w, tick, run } = duel(seat);
    const positions = [];
    for (let i = 0; i < 6; i++) {
      tick('fan');
      run(75);
      assert.equal(game.anchors.length, 4 * (i + 1));
      const current = game.anchors.map(({ x, z }) => [x, z]);
      assert.deepEqual([...current.slice(0, positions.length)], positions);
      positions.push(...current.slice(positions.length));
    }
    assert.equal(game.anchors.length, 24);
    w.energy = 50;
    tick('', 'nova');
    assert.ok(game.rewind);
    assert.equal(game.anchors.length, 0);
    run(90);
    assert.equal(game.bladeTarget(m, true), null);
    // The six earlier direct contacts still count after rewinding the
    // field. Whis slips the seventh, so even the centre kunai now plants.
    assert.equal(w.instinctHits, 6);
    tick('fan');
    run(75);
    assert.equal(game.anchors.length, 5);
    assert.equal(w.instinctHits, 0);
    assert.ok(m.hp < 100);
  });
  test(player + ' • a crowded field clears in one rewind without flooding the effect pool', () => {
    const { game, m, w, tick, run } = duel(seat);
    for (let i = 0; i < 400; i++) {
      game.plant({ owner: m, x: (i % 20) * 75 - 750, z: Math.floor(i / 20) * 75 - 750 });
    }
    run(10 * 60);
    assert.equal(game.anchors.length, 400);
    w.energy = 50;
    tick('', 'nova');
    assert.ok(game.rewind);
    assert.equal(game.anchors.length, 0);
    assert.ok(game.fx.length < 100);
    run(110);
    assert.equal(game.fx.length, 0);
  });
  test(player + ' • stacked blades expire and are consumed independently', () => {
    const { game, m, tick, run } = duel(seat);
    const landing = { owner: m, x: 840, z: 180 };
    game.plant(landing);
    run(30);
    game.plant(landing);
    game.plant(landing);
    assert.equal(game.anchors.length, 3);
    const first = game.anchors[0];
    run(30 * 60 - 30);
    assert.equal(game.anchors.length, 2);
    assert.ok(!game.anchors.includes(first));
    tick('step');
    assert.deepEqual([m.x, m.z], [landing.x, landing.z]);
    assert.equal(game.anchors.length, 1);
    run(29);
    assert.equal(game.anchors.length, 0);
  });
  test(
    player + ' • three light orbs and a stationary four-hit pillar that Minato can escape',
    () => {
      const { game, tick, run } = legacyDuel(seat);
      tick('', 'fan');
      run(11);
      assert.equal(game.shots.length, 3);
      for (const evade of [true, false]) {
        const { tick, run, m, w, wait } = duel(seat);
        tick('', 'barrage');
        const x = m.x;
        if (evade) tick('dash');
        run(103);
        assert.equal(x, w.focusPoint.x);
        assert.equal(w.combo, evade ? 0 : 4);
        assert.equal(m.hp, evade ? 100 : 91.32);
      }
    },
  );
}

test('Training refills Ki immediately after playback for another drill', () => {
  const { game, w, tick, run } = duel(1, 834, 2);
  game.requestShot();
  run(10);
  for (let i = 0; i < 2; i++) {
    tick('', 'nova');
    assert.ok(game.rewind);
    assert.equal(w.energy, 50);
    run(63);
    assert.equal(game.rewind, null);
    assert.equal(w.energy, 100);
    assert.equal(w.hp, 100);
  }
});
test('T requests one dummy shot in Training, damage and recovery reset for the next drill', () => {
  const { game, w, tick, run, wait } = duel(1, 834, 2);
  game.requestShot();
  run(50, true);
  assert.equal(w.hp, 100);
  game.requestShot();
  wait(() => w.hp === 98.46 && !w.stun);
  tick('', 'nova');
  assert.ok(game.rewind);
  assert.equal(w.hp, 100, 'Temporal Do-Over recovers the recent hit before the training reset');
  run(245);
  assert.equal(w.hp, 100);
  assert.equal(game.rewind, null);
  assert.equal(w.energy, 100);
  game.requestShot();
  run(50);
  assert.equal(w.hp, 98.46);
  run(180);
  assert.equal(w.hp, 100);
  const versus = duel();
  versus.game.requestShot();
  versus.run(65);
  assert.equal(versus.m.hp, 100);
});

test('Exhibition uses legal inputs and demonstrates both kits without refused commands', () => {
  const sequence = vm.runInNewContext(source('cinema.js') + '\nexhibition');
  const { game, m, w } = duel();
  game.film = true;
  m.energy = w.energy = 100;
  const repeatWarps = new Set();
  let peak = 0,
    staff = 0,
    reflected = false,
    dodged = false;
  for (let t = -82; t <= 918; t++) {
    game.tick(sequence(t));
    // The same shield reflects the opening blade and the center of the fan,
    // keeping Minato's later seven-hit sequence separate from the fan.
    if (t === 154) {
      assert.ok(w.barrier > 0);
      assert.equal(w.hp, 100);
      assert.equal(m.combo, 0);
    }
    if (t >= 190) assert.equal(w.mark, t < 345 || t >= 806);
    // The first dodged kunai and three flanking blades are still planted.
    if (t === 344) assert.equal(game.anchors.length, 4);
    if (t === 345) {
      assert.ok(game.rewind);
      assert.equal(w.energy, 50);
      assert.ok(!w.mark && !game.anchors.length && !game.shots.some((s) => !s.id));
      assert.equal(game.fx.filter((e) => e.type === 'unseal').length, 5);
    }
    if (t >= 690)
      for (const e of game.fx) if (e.type === 'blink' && e.attack === 'dash') repeatWarps.add(e);
    peak = Math.max(peak, m.combo);
    if (w.mode === 'finish') staff = Math.max(staff, w.combo);
    reflected ||= game.shots.some((s) => s.owner === w);
    dodged ||= !!w.dodge;
    assert.ok(!m.noticeTime || m.notice.startsWith('+'), m.notice + ' at ' + t);
    assert.ok(!w.noticeTime || w.notice === 'SEAL + KUNAI CLEARED', w.notice + ' at ' + t);
  }
  assert.ok(dodged && reflected && !game.rewind);
  assert.equal(repeatWarps.size, 3);
  assert.deepEqual([peak, staff, m.hp, w.hp], [7, 4, 83.18, 79.37]);
});
