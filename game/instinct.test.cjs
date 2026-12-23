'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const source = ['battle', 'controls', 'training']
  .map((name) => readFileSync(__dirname + '/' + name + '.js', 'utf8'))
  .join('\n');

function duel(seat = 0, rival = 0, gap = 130, kind = 1) {
  const page = vm.runInNewContext(
    source +
      `
    let battle;
    ({ Battle, controls, practice, setBattle(value){battle=value;} })
  `,
    { Sound: { play() {} } },
  );
  const game = new page.Battle(kind, seat ? rival : 1, 1, true, seat ? 1 : rival);
  page.setBattle(game);
  game.intro = 0;
  const w = game.p[seat],
    attacker = game.p[1 - seat];
  w.x = seat ? gap / 2 : -gap / 2;
  attacker.x = -w.x;
  const control = page.controls[seat];
  const tick = (press = '', whis = control.read()) => {
    const cmds = [whis, { dir: 0, depth: 0, walk: true, press }];
    game.tick(seat ? cmds.reverse() : cmds);
  };
  const wait = (condition, limit = 210) => {
    for (let i = 0; i < limit && !condition(); i++) tick();
    assert.ok(condition(), String(condition));
  };
  return { game, w, attacker, tick, wait, control, practice: page.practice };
}

function duel317(...args) {
  const d = duel(...args);
  d.game.balance318 = false;
  return d;
}

// The previous playtest counted evades and used a shorter threshold on retreat.
function previousDuel(...args) {
  const d = duel317(...args);
  d.game.duelUpdate = false;
  d.game.instinctEvades = true;
  return d;
}

for (const seat of [0, 1]) {
  const who = 'P' + (seat + 1) + ' Whis ';
  const back = seat ? 'ArrowDown' : 'KeyS';
  for (const [hold, setup, threshold, expectedHp] of [
    [false, duel, 7, 91.72],
    [true, duel, 7, 91.72],
    [false, duel317, 5, 93.4],
    [true, duel317, 5, 93.4],
    [true, previousDuel, 3, 96.92],
  ]) {
    test(
      who +
        (setup === duel ? '' : 'in a legacy room ') +
        'slips hit ' +
        threshold +
        (hold ? ' while holding back' : '') +
        ' during Minato’s combo, then links the counter into J',
      () => {
        const { game, w, attacker, tick, wait, control } = setup(seat);
        const taps = Array.from({ length: threshold }, (_, i) => i * 12);
        for (let t = 0; t < 95 && w.mode !== 'riposte'; t++) {
          if (hold && t === 25) {
            assert.equal(w.mode, 'hit');
            control.down(back, w);
          }
          tick(taps.includes(t) ? 'jab' : '');
        }
        assert.equal(w.mode, 'riposte');
        assert.equal(w.hp, expectedHp);
        assert.equal(w.instinctHits, 0);
        assert.equal(!!w.instinctDown, setup === previousDuel);
        assert.equal(w.stun, 0);
        assert.ok(w.dodge && w.inv && attacker.broken && !attacker.combo);
        assert.ok(game.fx.some((e) => e.type === 'dodge'));
        control.up(back);
        wait(() => w.t === 3);
        control.down(seat ? 'Digit1' : 'KeyJ', w);
        wait(() => w.combo === 1);
        assert.equal(game.beat.attack, 'riposte');
        assert.equal(w.t, 5);
        assert.equal(attacker.hp, setup === duel ? 98.46 : 97.36);
        wait(() => w.combo === 2);
        assert.equal(game.beat.attack, 'jab');
      },
    );
  }

  for (const quick of [false, true]) {
    test(
      who +
        'in a legacy room counts hits and dodges together, counters on attack ' +
        (quick ? '3 with E + S' : '5 with E') +
        ' and resumes guard',
      () => {
        const { w, attacker, tick, wait, control } = previousDuel(seat);
        tick('jab');
        wait(() => w.hp < 100);
        const hp = w.hp;
        control.down(seat ? 'Digit0' : 'KeyE', w);
        wait(() => w.mode === 'guard' && attacker.mode === 'idle');
        for (let n = 2; n < (quick ? 3 : 5); n++) {
          tick('jab');
          wait(() => w.dodge);
          wait(() => !w.dodge && attacker.mode === 'idle');
          assert.equal(w.instinctHits, n);
        }
        if (quick) control.down(back, w);
        tick('jab');
        wait(() => w.mode === 'riposte');
        if (quick) control.up(back);
        wait(() => attacker.hp < 100 && w.mode === 'guard');
        assert.equal(w.hp, hp);
        assert.equal(w.instinctHits, 0);
      },
    );
  }

  test(
    who + 'keeps progress between exchanges and during a retreat, then resets for the new round',
    () => {
      const { game, w, tick, control, wait, attacker } = duel(seat, 0, 880);
      for (let n = 1; n <= 7; n++) {
        // A short hold that ends before the third shot cannot trigger an early counter.
        if (n === 3) control.down(back, w);
        tick('shot');
        if (n === 3) {
          const from = w.x;
          for (let j = 0; j < 8; j++) tick();
          assert.ok(Math.abs(w.x) > Math.abs(from));
          control.up(back);
        }
        if (n === 7) {
          wait(() => w.mode === 'riposte');
          assert.ok(game.shots[0].evaded);
          wait(() => attacker.hp < 100);
          assert.equal(w.instinctHits, 0);
        } else {
          wait(() => w.instinctHits === n);
          wait(() => !w.stun && !attacker.link && !game.shots.length);
        }
      }
      game.reset();
      game.intro = 0;
      tick();
      assert.equal(game.p[seat].instinctHits, 0);
      assert.equal(game.p[seat].mode, 'idle');
    },
  );

  test(
    who + 'waits for the seventh contact at zero Ki without firing on the retreat key alone',
    () => {
      const { w, control, tick, wait } = duel(seat, 2, 520);
      w.instinctHits = 6;
      w.energy = 0;
      control.down(back, w);
      for (let i = 0; i < 12; i++) tick();
      assert.equal(w.mode, 'run');
      assert.equal(w.instinctHits, 6);
      tick('shot');
      wait(() => w.mode === 'riposte');
      assert.equal(w.energy, 0);
      assert.equal(w.hp, 100);
      assert.equal(w.instinctHits, 0);
    },
  );

  test(who + 'replaces a simultaneous attack with one counter and avoids lethal damage', () => {
    const { w, attacker, tick, wait } = duel(seat);
    w.hp = 0.1;
    w.instinctHits = 6;
    tick('jab', { dir: 0, press: 'jab' });
    wait(() => w.mode === 'riposte');
    assert.equal(attacker.hp, 100);
    assert.equal(w.hp, 0.1);
    wait(() => w.mode === 'idle');
    assert.equal(attacker.hp, 98.46);
  });

  test(who + 'can punish the protected opening of either four-hit barrage', () => {
    for (const rival of [0, 2]) {
      const { w, attacker, tick, wait } = duel(seat, rival);
      w.instinctHits = 6;
      w.mark = !rival;
      tick('barrage');
      wait(() => w.mode === 'riposte');
      wait(() => attacker.hp < 100);
      wait(() => w.mode === 'idle' && attacker.mode === 'idle');
      assert.equal(w.hp, 100);
      assert.equal(attacker.hp, 98.46);
      assert.equal(w.instinctHits, 0);
    }
  });
}

test('Legacy rooms count a close whiff only on the final active frame', () => {
  const { w, attacker, tick, wait } = previousDuel(0, 0, 220);
  w.instinctHits = 4;
  tick('jab');
  wait(() => attacker.t === attacker.move[1] - 1);
  assert.equal(w.instinctHits, 4);
  tick();
  assert.equal(w.mode, 'riposte');
  wait(() => attacker.hp < 100);
  assert.equal(w.instinctHits, 0);
  assert.equal(w.hp, 100);
});

test('A jab that connects on its final frame counts once as a hit', () => {
  const { w, attacker, tick, wait } = duel(0, 0, 187);
  tick('jab');
  wait(() => w.hp < 100);
  assert.equal(attacker.t, attacker.move[1]);
  wait(() => attacker.mode === 'idle');
  assert.equal(w.instinctHits, 1);
});

for (const legacy of [false, true]) {
  test(
    (legacy ? 'Original rooms' : 'Current rules') +
      ' preserve a ready ' +
      (legacy ? 'fifth' : 'seventh') +
      ' counter through E and a close miss',
    () => {
      const { game, w, attacker, control, tick, wait } = duel();
      if (legacy) {
        game.balance318 = false;
        game.duelUpdate = false;
        game.instinctEvades = false;
      }
      w.instinctHits = legacy ? 4 : 6;
      control.down('KeyE', w);
      tick('jab');
      wait(() => w.dodge);
      wait(() => attacker.mode === 'idle');
      control.up('KeyE');
      attacker.x = w.x + 220;
      tick('jab');
      wait(() => attacker.mode === 'idle');
      assert.equal(w.instinctHits, legacy ? 4 : 6);
      assert.equal(w.hp, 100);
      attacker.x = w.x + 130;
      tick('jab');
      wait(() => w.mode === 'riposte');
      wait(() => attacker.hp < 100);
      assert.equal(w.instinctHits, 0);
    },
  );
}

test('Absorbing, missing at a distance and marking cannot fill or spend the counter', () => {
  const { game, w, attacker, tick, wait } = duel();
  game.chronos = false; // Legacy shield interactions.
  w.instinctHits = 6;
  tick('shot');
  wait(() => w.mark);
  wait(() => attacker.mode === 'idle');
  tick('heavy', { dir: 0, press: 'step' });
  assert.ok(w.barrier);
  wait(() => !w.barrier);
  wait(() => attacker.mode === 'idle');
  attacker.x = 770;
  tick('jab');
  wait(() => attacker.mode === 'idle');
  assert.equal(w.instinctHits, 6);
  assert.equal(w.hp, 100);
  assert.equal(game.p[1].hp, 100);
});

test('The first Amaterasu contact counts, but standing in lingering fire never builds the meter', () => {
  const { w, game, tick } = duel(0, 2, 620);
  tick('amaterasu');
  for (let n = 0; n < 130; n++) tick();
  assert.ok(w.hp < 97.8 && game.zones.length);
  assert.equal(w.instinctHits, 1);
});

test('The passive respects Tsukuyomi and false pause, and cannot rescue a KO', () => {
  for (const lock of ['tsuku', 'mindPause']) {
    const { w, game, attacker, tick } = duel(1, 3);
    w.instinctHits = 6;
    w[lock] = 16;
    tick('jab');
    for (let n = 0; n < 7; n++) tick();
    assert.ok(w.hp < 100 && w.instinctHits === 6 && attacker.hp === 100);
    assert.ok(!game.ending);
  }
  const { w, game, tick } = duel();
  w.hp = 0.1;
  w.instinctHits = 5;
  tick('jab');
  for (let n = 0; n < 30; n++) tick();
  assert.ok(game.ending && w.hp === 0 && w.mode !== 'riposte');
});

test('Training switches the Whis dummy directly between seventh-hit counters and passive', () => {
  for (const cycles of [0, 1, 2]) {
    const { game, w, tick, attacker, practice } = duel(1, 0, 130, 2);
    for (let i = 0; i < cycles; i++) assert.ok(practice.input('KeyC'));
    let best = 0;
    for (let t = 0; t < 180; t++) {
      tick(t % 12 === 0 && t < 96 ? 'jab' : '');
      best = Math.max(best, attacker.combo);
    }
    if (cycles === 1) assert.ok(best >= 7 && !game.instinctCounter);
    else assert.ok(best === 6 && game.instinctCounter && attacker.hp < 100);
    assert.ok(!w.instinctDown);
  }
});

test('A narrowly missed kunai plants without triggering a ready counter', () => {
  for (const seat of [0, 1]) {
    const { game, w, attacker, tick, wait } = duel(seat, 0, 640);
    w.instinctHits = 6;
    tick('shot');
    wait(() => game.shots.length);
    w.z = 94;
    wait(() => game.anchors.length);
    assert.equal(game.anchors[0].owner, attacker);
    assert.equal(w.hp, 100);
    assert.equal(attacker.hp, 100);
    assert.equal(w.instinctHits, 6);
  }
});

test('In legacy rooms a narrowly missed kunai can trigger the fifth counter and still plant', () => {
  for (const seat of [0, 1]) {
    const { game, w, attacker, tick, wait } = previousDuel(seat, 0, 640);
    w.instinctHits = 4;
    tick('shot');
    wait(() => game.shots.length);
    w.z = 94;
    wait(() => w.mode === 'riposte');
    assert.ok(game.shots[0].evaded);
    assert.equal(w.hp, 100);
    assert.equal(w.instinctHits, 0);
    wait(() => attacker.hp < 100 && game.anchors.length);
    assert.equal(game.anchors[0].owner, attacker);
    assert.equal(w.instinctHits, 0);
  }
});

test('Only legacy rules award meter for a close passing blade', () => {
  for (const [offset, setup, expected] of [
    [94, previousDuel, 1],
    [320, previousDuel, 0],
    [94, duel, 0],
  ]) {
    const { game, w, tick, wait } = setup(0, 2, 620);
    tick('shot');
    wait(() => game.shots.length);
    w.z = offset;
    wait(() => game.anchors.length);
    assert.equal(w.hp, 100);
    assert.equal(w.instinctHits, expected);
  }
});

for (const legacy of [false, true]) {
  test(
    legacy
      ? 'Legacy rooms count a spread through E once and leave five warp points'
      : 'E dodges the full spread, preserving all five warp points without filling the meter',
    () => {
      const { game, w, tick, wait, control } = legacy ? previousDuel(0, 0, 260) : duel(0, 0, 260);
      control.down('KeyE', w);
      tick('fan');
      wait(() => game.anchors.length === 5);
      assert.equal(w.hp, 100);
      assert.equal(w.instinctHits, legacy ? 1 : 0);
    },
  );
}

test('In legacy rooms keeping E held through the counter protects Whis immediately after its slip', () => {
  const { w, attacker, tick, wait, control, game } = previousDuel();
  control.down('KeyE', w);
  w.instinctHits = 4;
  tick('jab');
  wait(() => w.mode === 'riposte' && w.t === 9);
  game.shoot(attacker, w, 'shot');
  tick();
  assert.equal(w.mode, 'guard');
  wait(() => game.anchors.length);
  assert.equal(w.hp, 100);
  assert.equal(w.instinctHits, 1);
});

for (const legacy of [false, true]) {
  test(
    legacy
      ? 'Legacy dash evades can trigger a counter'
      : 'Dashing through a live swing preserves the seventh counter',
    () => {
      const { w, attacker, tick, wait } = legacy ? previousDuel(0, 0, 130) : duel(0, 0, 130);
      w.instinctHits = legacy ? 4 : 6;
      tick('jab');
      wait(() => attacker.t === 4);
      tick('', { dir: -1, depth: 0, walk: true, press: 'dash' });
      assert.equal(w.mode, 'dash');
      if (legacy) {
        wait(() => w.mode === 'riposte');
        wait(() => attacker.hp < 100);
      } else {
        wait(() => attacker.mode === 'idle');
        assert.equal(attacker.hp, 100);
      }
      assert.equal(w.hp, 100);
      assert.equal(w.instinctHits, legacy ? 0 : 6);
    },
  );

  test(
    legacy
      ? 'Legacy rooms count skirting Amaterasu once'
      : 'Skirting Amaterasu never fills the meter',
    () => {
      const { game, w, tick } = legacy ? previousDuel(1, 2, 590) : duel(1, 2, 590);
      game.blackFire({ x: w.x - 170, z: w.z });
      for (let n = 0; n < 100; n++) tick();
      assert.equal(w.hp, 100);
      assert.equal(w.instinctHits, legacy ? 1 : 0);
      assert.equal(game.zones.length, 1);
    },
  );
}
