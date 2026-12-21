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
  for (const a of [0, 1, 2, 3])
    for (const b of [0, 1, 2, 3]) {
      if (a === b) {
        assert.throws(() => new Battle(1, a, 1, true, b), /distinct/);
        continue;
      }
      const game = new Battle(1, a, 1, true, b);
      game.reset();
      assert.deepEqual([game.p[0].id, game.p[1].id, game.rival], [a, b, b]);
    }
  for (const id of [-1, '1', 4, 0.5])
    assert.throws(() => new Battle(1, 2, 1, true, id), /distinct/);
  assert.equal(new Battle(1, 2, 1, true).rival, 0);
});

test('Genjutsu slows CPU decisions but never alters human movement', () => {
  for (const kind of [0, 1, 3]) {
    const normal = duel(0, 0, 520, kind),
      affected = duel(0, 0, 520, kind);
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
        tick(attack);
        assert.equal(s.energy, 0);
        const combo = attack === 'super' ? 1 : 4;
        until(() => game.fx.some((f) => f.type === (combo === 1 ? 'lightning' : 'swap')));
        until(() => s.combo === combo);
        assert.equal(target.hp, combo === 1 ? 92.16 : 91.32);
        assert.equal(s.swapCD, 0);
      }
    });
    test(pair + ' • Genjutsu lasts three live seconds and can miss, be guarded or evaded', () => {
      for (const [gap, guard] of [
        [440, true],
        [800, false],
      ]) {
        const d = duel(seat, rival, gap);
        for (let i = 0; i < 100; i++) d.tick(i ? '' : 'nova', '', guard);
        assert.equal(d.target.illusion, 0);
        assert.equal(d.target.hp, 100);
      }
      const { game, target, tick, until } = duel(seat, rival, 440);
      tick('nova');
      until(() => target.illusion);
      assert.equal(target.illusion, 180);
      assert.equal(target.mode, 'hit');
      assert.ok(game.fx.some((f) => f.type === 'illusion' && f.targetId === rival));
      const clock = game.clock;
      until(() => !target.illusion);
      assert.equal(clock - game.clock, 180);
    });
  }
  test(player + ' • Whis rewinds Sasuke, cancels his shot and clears Genjutsu', () => {
    const { game, s, target, tick, until } = duel(seat, 1, 440);
    s.energy = target.energy = 100;
    const start = s.x;
    tick('nova');
    until(() => target.illusion);
    until(() => s.mode === 'idle');
    tick('step');
    until(() => s.mode === 'idle');
    assert.equal(target.hp, 95.66, 'Genjutsu and the delayed swap slash both connected');
    const hpBeforeRewind = target.hp;
    tick('shot');
    until(() => game.shots.length);
    assert.notEqual(s.x, start);
    tick('', 'nova');
    assert.equal(game.rewind.pose.id, 2);
    assert.equal(game.shots.length + target.illusion, 0);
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
    assert.equal(d.target.hp, 96.7);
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
