'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const Battle = vm.runInNewContext(readFileSync(join(__dirname, 'battle.js'), 'utf8') + '\nBattle', {
  Sound: { play() {} },
  Math: Object.assign(Object.create(Math), { random: () => 0.81 }),
});

function duel(seat, rival, gap = 130, kind = 1) {
  const game = new Battle(kind, seat ? rival : 2, 1, true, seat ? 2 : rival);
  game.intro = 0;
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const tick = (attack = '', other = '', guard = false, block = false) => {
    const controls = [
      { dir: 0, press: attack, guard: block },
      { dir: 0, press: other, guard },
    ];
    game.tick(seat ? controls.reverse() : controls);
  };
  const until = (condition) => {
    for (let i = 0; i < 300 && !condition(); i++) tick();
    assert.ok(condition(), String(condition));
  };
  return { game, s: game.p[seat], target: game.p[1 - seat], tick, until };
}

test('each pairing persists on reset and rejects invalid or duplicate fighters', () => {
  for (const a of [0, 1, 2, 3, 4, 5])
    for (const b of [0, 1, 2, 3, 4, 5]) {
      if (a === b) {
        assert.throws(() => new Battle(1, a, 1, true, b), /distinct/);
        continue;
      }
      const game = new Battle(1, a, 1, true, b);
      game.reset();
      assert.deepEqual([game.p[0].id, game.p[1].id, game.rival], [a, b, b]);
    }
  for (const id of [-1, '1', 6, 0.5])
    assert.throws(() => new Battle(1, 2, 1, true, id), /distinct/);
  assert.equal(new Battle(1, 2, 1, true).rival, 0);
});

test('Legacy genjutsu slows CPU decisions but never alters human movement', () => {
  for (const kind of [0, 1, 3]) {
    const normal = duel(0, 0, 520, kind),
      affected = duel(0, 0, 520, kind);
    normal.game.genjutsuKit = affected.game.genjutsuKit = false;
    affected.target.illusion = 180;
    for (const duel of [normal, affected]) duel.game.tick([{ dir: 0 }, { dir: -1, depth: 1 }]);
    assert.equal(affected.target.wait - normal.target.wait, kind === 0 ? 12 : 0);
    assert.deepEqual([affected.target.x, affected.target.z], [normal.target.x, normal.target.z]);
    if (kind !== 0) assert.notEqual(affected.target.x, 260);
  }
});

for (const seat of [0, 1]) {
  const player = 'Sasuke P' + (seat + 1);
  test(
    player +
      ' • swap exchanges both positions, respects cost and cooldown, and never plants a blade',
    () => {
      const { game, s, target, tick, until } = duel(seat, 0, 560);
      s.z = -230;
      target.z = 90;
      const start = [s.x, s.z, target.x, target.z];
      tick('step');
      assert.deepEqual([target.x, target.z, s.x, s.z], start);
      assert.equal(game.fx.filter((f) => f.type === 'swap').length, 2);
      assert.equal(s.energy, 45);
      assert.equal(s.swapCD, 90);
      tick('step');
      assert.equal(s.energy, 45);
      until(() => !s.swapCD);
      s.energy = 4;
      tick('step');
      assert.equal(s.swapCD, 0);
      s.energy = 5;
      tick('step');
      assert.equal(s.energy, 0);
      assert.deepEqual([s.x, s.z, target.x, target.z], start);
      assert.equal(game.anchors.length, 0);
    },
  );
  test(
    player + ' • swap breaks hit stun or cancels an attack from hit-stop, but not a knockdown',
    () => {
      for (const [attack, other] of [
        ['jab', ''],
        ['', 'jab'],
        ['', 'heavy'],
      ]) {
        const { game, s, target, tick, until } = duel(seat, 0);
        tick(attack, other);
        until(() => game.stop);
        const before = s.x;
        tick('step');
        until(() => !game.stop);
        tick();
        if (other === 'heavy') {
          assert.equal(s.mode, 'down');
          assert.equal(s.swapCD, 0);
        } else {
          assert.equal(s.mode, 'step');
          assert.equal(Math.sign(s.x), -Math.sign(before));
          assert.equal(s.stun, 0);
          assert.equal(target.combo, 0);
        }
      }
    },
  );
  test(
    player + ' • normal guard, ordinary chase and ranged weapons have no Whis or Minato abilities',
    () => {
      const block = duel(seat, 0);
      for (let i = 0; i < 10; i++) block.tick('', i ? '' : 'jab', false, true);
      assert.ok(block.s.guard > 0 && !block.s.dodge && block.s.hp === 100);
      const chase = duel(seat, 1, 740);
      chase.tick('chase');
      assert.equal(chase.s.mode, 'dash');
      assert.ok(!chase.s.hidden && !chase.s.flashStep);
      for (const attack of ['shot', 'fan']) {
        const { game, target, tick, until } = duel(seat, 0, 520);
        game.gravityKit = false; // Prior builds retain the original spread.
        tick(attack);
        until(() => game.shots.length);
        assert.equal(game.shots.length, attack === 'shot' ? 1 : 3);
        until(() => game.shots.length === 0);
        assert.ok(target.hp < 100 && !target.mark && game.anchors.length === 0);
      }
    },
  );
  for (const rival of [0, 1]) {
    const pair = player + ' vs ' + ['Minato', 'Whis'][rival];
    test(pair + ' • sword chain, Chidori rush, and four swap contacts connect', () => {
      const chain = duel(seat, rival);
      for (let i = 0; i < 80; i++) chain.tick([0, 8, 24, 43].includes(i) ? 'jab' : '');
      assert.equal(chain.target.hp, 93.4);
      for (const attack of ['super', 'barrage']) {
        const { game, s, target, tick, until } = duel(seat, rival, 834);
        game.stormKit = false; // Original Sasuke inputs in older rooms.
        tick(attack);
        assert.equal(s.energy, 0);
        const combo = attack === 'super' ? 1 : 4;
        until(() => game.fx.some((f) => f.type === (combo === 1 ? 'lightning' : 'swap')));
        until(() => s.combo === combo);
        assert.equal(target.hp, combo === 1 ? 92.16 : 91.32);
        assert.equal(s.swapCD, 0);
      }
    });
    test(
      pair + ' • Legacy genjutsu lasts three live seconds and can miss, be guarded or evaded',
      () => {
        for (const [gap, guard] of [
          [440, true],
          [800, false],
        ]) {
          const d = duel(seat, rival, gap);
          d.game.stormKit = false; // Original Sasuke inputs in older rooms.
          d.game.genjutsuKit = false;
          for (let i = 0; i < 100; i++) d.tick(i ? '' : 'nova', '', guard);
          assert.equal(d.target.illusion, 0);
          assert.equal(d.target.hp, 100);
        }
        const { game, target, tick, until } = duel(seat, rival, 440);
        game.stormKit = false; // Original Sasuke inputs in older rooms.
        game.genjutsuKit = false;
        tick('nova');
        until(() => target.illusion);
        assert.equal(target.illusion, 180);
        assert.equal(target.mode, 'hit');
        assert.ok(game.fx.some((f) => f.type === 'illusion' && f.targetId === rival));
        const clock = game.clock;
        until(() => !target.illusion);
        assert.equal(clock - game.clock, 180);
      },
    );
  }
  test(player + ' • Whis rewinds Sasuke, cancels his shot and clears Genjutsu', () => {
    const { game, s, target, tick, until } = duel(seat, 1, 440);
    game.chronos = false;
    game.stormKit = false; // Original Sasuke inputs in older rooms.
    s.energy = target.energy = 100;
    const start = s.x;
    tick('nova');
    until(() => target.genjutsu);
    until(() => s.mode === 'idle');
    tick('nova');
    assert.ok(target.falseSecurity);
    tick('step');
    until(() => s.mode === 'idle');
    assert.equal(target.hp, 97.91, 'Only the delayed swap slash deals damage');
    const hpBeforeRewind = target.hp;
    tick('shot');
    until(() => game.shots.length);
    assert.notEqual(s.x, start);
    tick('', 'nova');
    assert.equal(game.rewind.pose.id, 2);
    assert.equal(game.shots.length, 0);
    assert.ok(!target.falseSecurity && !target.genjutsu);
    until(() => !game.rewind);
    assert.equal(s.x, start);
    assert.equal(target.hp, hpBeforeRewind);
  });
}

for (const seat of [0, 1]) {
  const player = 'Sasuke P' + (seat + 1);
  function chain(d, keys, interval = 12) {
    for (let i = 0; i <= interval * (keys.length - 1); i++) {
      d.tick(
        i % interval ? '' : { j: 'jab', w: 'rise', s: 'heavy', k: 'jump' }[keys[i / interval]],
      );
    }
  }
  for (const [keys, last, hp, hits] of [
    ['jjjjjjjj', 'burial', 87.55, 10],
    ['jjjjwjjj', 'fireball', 87.14, 10],
    ['jjjjsjjj', 'planet', 86.54, 10],
    ['wjjjj', 'dive', 91.64, 5],
    ['kjjjj', 'dive', 93.4, 4],
  ])
    test(player + ' • ' + keys + ' finishes with ' + last, () => {
      for (const delay of [8, 14, 19]) {
        const d = duel(seat, 0, 142);
        chain(d, keys, delay);
        d.until(() => d.game.beat?.attack === last);
        assert.equal(d.target.hp, hp);
        assert.equal(d.s.combo, hits);
        assert.equal(d.target.mode, 'down');
        assert.equal(d.game.zones.length, last === 'burial' ? 1 : 0);
        assert.equal(d.s.storm > 0, last === 'fireball');
      }
    });

  test(
    player + ' • swap interrupts a swing and pursues an airborne target from either wall',
    () => {
      const close = duel(seat, 0, 142);
      close.tick('', 'heavy');
      close.tick('step');
      assert.equal(close.target.mode, 'hit');
      close.until(() => close.target.hp < 100);
      assert.equal(close.game.beat.attack, 'rift');
      for (const air of [false, true]) {
        const d = duel(seat, 0, 2960);
        if (air) {
          d.tick('', 'jump');
          for (let i = 0; i < 9; i++) d.tick();
        }
        d.tick('step');
        for (let i = 0; i < 7; i++) d.tick();
        chain(d, 'jjj', 10);
        d.until(() => d.game.beat?.attack === 'cross');
        assert.equal(d.s.combo, 4);
        assert.ok(Math.abs(d.s.x - d.target.x) < 180);
      }
    },
  );
  test(player + ' • a pursuit tap during hit-stop is retained', () => {
    const d = duel(seat, 0);
    d.tick('', 'jab');
    d.until(() => d.game.stop);
    d.tick('step');
    d.tick('jab');
    d.until(() => d.game.beat?.attacker === 2 && d.game.beat.attack === 'jab');
    assert.equal(d.s.combo, 2);
  });
  test(player + ' • swap cut can be guarded, dodged or escaped by moving', () => {
    for (const rival of [0, 1]) {
      const d = duel(seat, rival, 480);
      d.tick('step');
      for (let i = 0; i < 19; i++) d.tick('', '', true);
      assert.equal(d.target.hp, 100);
      assert.equal(d.game.zones.length, 0);
      if (rival) assert.ok(d.target.dodge > 0);
    }
    const d = duel(seat, 0, 900);
    d.tick('step');
    d.tick('', 'dash');
    for (let i = 0; i < 21; i++) d.tick();
    assert.equal(d.target.hp, 100);
  });
  test(player + ' • Amaterasu occupies a fixed location, can be swapped onto and erased', () => {
    const d = duel(seat, 1, 570);
    d.tick('amaterasu');
    assert.equal(d.s.energy, 25);
    d.until(() => d.game.zones.length);
    assert.equal(d.target.hp, 97.8);
    const fire = d.game.zones[0];
    d.until(() => d.s.mode === 'idle');
    d.s.x = fire.x;
    d.target.x = seat ? 500 : -500;
    d.until(() => !fire.wait);
    assert.equal(d.s.hp, 100);
    d.tick('step');
    assert.equal(d.s.energy, 20);
    assert.equal(d.target.hp, 96.7);
    assert.equal(d.game.zones.length, 2);
    d.target.energy = 90;
    d.tick('', 'nova');
    d.until(() => d.game.rewind);
    assert.equal(d.game.zones.length, 0);
    d.until(() => !d.game.rewind);
    assert.equal(d.target.hp, 100, 'rewind restores the recent burn damage');
  });
  test(player + ' • fire expires after five live seconds and never hits its caster', () => {
    const d = duel(seat, 0, 660);
    d.tick('amaterasu');
    d.until(() => d.game.zones.length);
    d.s.x = d.game.zones[0].x;
    d.target.x = seat ? 600 : -600;
    while (d.game.zones.length && d.game.zones[0].age < 300) d.tick();
    assert.equal(d.game.zones[0].age, 300);
    d.tick();
    assert.equal(d.game.zones.length, 0);
    assert.equal(d.s.hp, 100);
  });
  test(player + ' • Susanoo spends 75 Ki, has two hit windows, and whiffs at long distance', () => {
    const d = duel(seat, 0, 748);
    d.game.stormKit = false; // Original Sasuke inputs in older rooms.
    d.s.energy = 74;
    d.tick('susanoo');
    assert.equal(d.s.energy, 74);
    assert.equal(d.game.cut, 0);
    d.s.energy = 75;
    d.tick('susanoo');
    assert.equal(d.s.energy, 0);
    d.until(() => d.s.combo === 1);
    assert.equal(d.target.hp, 96.92);
    d.until(() => d.s.combo === 2);
    assert.equal(d.target.hp, 90.48);
    assert.equal(d.target.mode, 'down');
    const far = duel(seat, 0, 1850);
    far.game.stormKit = false; // Original Sasuke inputs in older rooms.
    far.s.energy = 100;
    far.tick('susanoo');
    far.until(() => far.s.mode === 'idle');
    assert.equal(far.target.hp, 100);
  });
  test(player + ' • Great Fire Assault primes E+O once and leaves W+U on Pull', () => {
    const d = duel(seat, 0, 150);
    chain(d, 'jjjjwjjj');
    d.until(() => d.s.storm);
    const meter = d.s.energy;
    d.until(() => d.target.mode === 'idle');
    assert.equal(d.s.mode, 'tired');
    d.tick('kirin');
    assert.equal(d.s.energy, meter);
    d.until(() => d.s.mode === 'idle');
    assert.ok(d.s.storm);
    d.tick('kirin');
    assert.equal(d.s.mode, 'kirin');
    assert.equal(d.s.storm, 0);
    assert.equal(d.s.energy, meter - 50);
    d.until(() => d.game.beat?.attack === 'kirin');
    assert.equal(d.target.hp, 77.34);
    d.until(() => d.s.mode === 'idle');
    d.s.energy = 15;
    d.tick('fan');
    assert.equal(d.s.mode, 'pull');
  });
  test(player + ' • Kirin uses its original target and can be sidestepped', () => {
    const d = duel(seat, 0, 410);
    d.s.storm = 300;
    d.tick('kirin');
    d.until(() => !d.game.cut);
    for (let i = 0; i < 45; i++) {
      const cmds = [{ dir: 0 }, { dir: 0, depth: 1 }];
      d.game.tick(seat ? cmds.reverse() : cmds);
    }
    assert.equal(d.target.hp, 100);
  });
}

function caught(seat, rival, gap = 400) {
  const d = duel(seat, rival, gap);
  d.game.stormKit = false; // Original Sasuke inputs in older rooms.
  d.tick('nova');
  d.until(() => d.target.genjutsu);
  assert.equal(d.target.hp, 100);
  assert.equal(d.s.energy, 0);
  assert.equal(d.target.genjutsu, 360);
  return d;
}
function choose(d, key, status) {
  // Tap in the four-frame flash before recovery. No need to hold the key.
  d.tick(key);
  d.until(() => !!d.target[status]);
  assert.ok(!d.target.genjutsu);
  assert.equal(d.s.energy, 0);
}

for (const seat of [0, 1]) {
  const name = 'Sasuke P' + (seat + 1);
  test(
    name + ' • the gaze costs 50 once, misses out of range and respects guard and Instinct',
    () => {
      for (const rival of [0, 1, 3]) {
        for (const [gap, guard] of [
          [800, false],
          [440, true],
        ]) {
          const d = duel(seat, rival, gap);
          d.game.stormKit = false; // Original Sasuke inputs in older rooms.
          // An active double fights back. Use an actual guard here and
          // cover the new attacking double separately in rinnegan.test.
          if (rival === 3 && guard) d.target.suppressed = 180;
          for (let i = 0; i < 110; i++) d.tick(i ? '' : 'nova', '', guard);
          assert.equal(d.s.energy, 0);
          assert.ok(!d.target.genjutsu && !d.target.illusion);
          assert.equal(d.target.hp, 100);
        }
      }
      const { game, target, tick } = caught(seat, 0);
      const start = game.clock;
      while (game.stop) tick();
      for (let i = 0; i < 359; i++) tick();
      assert.equal(target.genjutsu, 1);
      tick();
      assert.ok(!target.genjutsu);
      assert.equal(start - game.clock, 360);
      tick('shot');
      assert.ok(!target.suppressed);
      assert.equal(game.p[seat].mode, 'shot');
    },
  );
  test(
    name +
      ' • phantom leaves real health alone, holds the victim for 72 ticks and never buffers their attack',
    () => {
      const d = caught(seat, 3);
      const { game, s, target, tick } = d;
      choose(d, 'jab', 'phantom');
      const start = target.x;
      assert.equal(target.phantom, 72);
      const from = s.x;
      for (let i = 0; i < 72; i++) {
        const cmd = [
          { dir: 0, depth: -1, walk: true, press: '' },
          { dir: 1, walk: true, press: 'jab' },
        ];
        game.tick(seat ? cmd.reverse() : cmd);
        assert.equal(target.hp, 100);
        assert.equal(target.x, start);
        assert.equal(target.ttl, 0);
      }
      assert.notEqual(s.x, from);
      assert.ok(!target.phantom && !target.phantomAxis);
      tick();
      assert.equal(target.mode, 'idle');
      tick('', 'jab');
      assert.equal(target.mode, 'jab');
    },
  );
  test(name + ' • the first real hit breaks Phantom and starts an ordinary combo', () => {
    const d = caught(seat, 0, 120);
    choose(d, 'jab', 'phantom');
    d.tick('jab');
    d.until(() => d.target.hp < 100);
    assert.equal(d.s.combo, 1);
    assert.equal(d.target.hp, 98.68);
    assert.equal(d.target.mode, 'hit');
    assert.ok(!d.target.phantom);
  });
  test(
    name + ' • False Security does not grant energy, and breaks on an unaffordable technique',
    () => {
      for (const [rival, energy, move] of [
        [3, 10, 'step'],
        [3, 60, 'nova'],
        [1, 80, 'nova'],
        [0, 34, 'super'],
      ]) {
        const d = caught(seat, rival);
        d.target.energy = energy;
        choose(d, 'nova', 'falseSecurity');
        assert.equal(d.target.falseSecurity, 360);
        d.until(() => d.target.mode === 'idle');
        d.tick('', move);
        assert.equal(d.target.energy, energy);
        assert.ok(!d.target.falseSecurity && !d.game.rewind && !d.target.flight);
        assert.equal(d.target.notice, 'ILLUSION BROKEN');
      }
    },
  );
  test(name + ' • expired kunai are false destinations, never swap targets or real escapes', () => {
    const d = duel(seat, 0, 440);
    const { game, target, tick, s, until } = d;
    game.stormKit = false; // Original Sasuke inputs in older rooms.
    game.anchors.push({ owner: target, x: 680, z: 20, born: 0, life: 1 });
    tick('nova');
    until(() => target.genjutsu);
    choose(d, 'nova', 'falseSecurity');
    assert.equal(target.falseBlades.length, 1);
    assert.equal(game.anchors.length, 0);
    assert.ok(!game.swapTarget(s, target, 'selfSwap'));
    until(() => target.mode === 'idle');
    const start = target.x;
    tick('', 'step');
    assert.equal(target.x, start);
    assert.ok(!target.falseSecurity && !target.falseBlades && !target.hidden);
    assert.equal(target.notice, 'ILLUSION BROKEN');
  });
  test(
    name +
      ' • Whis gets a false ready light, the next punch reveals it and only the real seventh counters',
    () => {
      const d = caught(seat, 1, 130);
      choose(d, 'nova', 'falseSecurity');
      const { target, tick, until } = d;
      target.instinctHits = 5;
      until(() => target.mode === 'idle');
      tick('jab');
      until(() => target.hp < 100);
      assert.equal(target.instinctHits, 6);
      assert.ok(!target.falseSecurity);
      tick('jab');
      until(() => target.mode === 'riposte');
      assert.equal(target.instinctHits, 0);
    },
  );
  test(
    name +
      ' • suppression prevents all Minato warps, preserves the mark and blades and allows a normal dash',
    () => {
      const d = caught(seat, 0);
      const { game, target, s, tick, until } = d;
      s.mark = true;
      target.energy = 100;
      game.anchors.push({ owner: target, x: 560, z: 20, life: 420, born: 0 });
      choose(d, 'shot', 'suppressed');
      assert.equal(target.suppressed, 240);
      until(() => target.mode === 'idle');
      const x = target.x;
      for (const key of ['chase', 'step', 'groundWarp', 'nova', 'barrage']) {
        tick('', key);
        assert.equal(target.x, x);
        assert.equal(target.energy, 100);
        assert.ok(!target.tagged);
      }
      tick('', 'dash');
      assert.equal(target.mode, 'dash');
      assert.equal(game.anchors.length, 1);
      assert.ok(s.mark);
      until(() => !target.suppressed);
      tick('', 'step');
      assert.equal(target.x, 560);
      assert.equal(game.anchors.length, 0);
    },
  );
  test(
    name + ' • suppressed Whis blocks conventionally with no Ki drain and keeps his saved counter',
    () => {
      const d = caught(seat, 1, 125);
      const { target, tick, until } = d;
      target.instinctHits = 4;
      choose(d, 'shot', 'suppressed');
      until(() => target.mode === 'idle');
      const energy = target.energy;
      for (let i = 0; i < 12; i++) tick(i ? '' : 'jab', '', true);
      assert.equal(target.mode, 'guard');
      assert.ok(target.guard > 0);
      assert.equal(target.energy, energy);
      assert.equal(target.dodge, 0);
      assert.equal(target.instinctHits, 4);
      assert.equal(target.hp, 100);
      target.energy = 90;
      tick('', 'nova');
      assert.ok(d.game.rewind && !target.suppressed);
    },
  );
  test(
    name +
      ' • suppression ends active crow flight, blocks re-entry and leaves Itachi free to fight',
    () => {
      const d = caught(seat, 3);
      const { target, tick, until } = d;
      until(() => target.mode === 'idle');
      tick('', 'step');
      assert.ok(target.flight);
      tick('shot');
      assert.ok(target.suppressed && !target.flight);
      const energy = target.energy;
      tick('', 'step');
      assert.ok(!target.flight);
      tick('', '', true);
      assert.equal(target.mode, 'guard');
      assert.equal(target.energy, energy);
      tick('', 'jab');
      assert.equal(target.mode, 'jab');
      until(() => !target.suppressed);
      tick('', 'step');
      assert.ok(target.flight);
    },
  );
}
