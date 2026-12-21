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

for (const seat of [0, 1]) {
  const who = 'P' + (seat + 1) + ' Whis ';
  const back = seat ? 'ArrowDown' : 'KeyS';
  for (const quick of [false, true]) {
    test(
      who +
        'slips hit ' +
        (quick ? 3 : 5) +
        ' during Minato’s combo, then links the counter into J',
      () => {
        const { game, w, attacker, tick, wait, control } = duel(seat);
        const taps = [0, 12, 24, 36, 48];
        for (let t = 0; t < 95 && w.mode !== 'riposte'; t++) {
          if (quick && t === 25) {
            assert.equal(w.mode, 'hit');
            control.down(back, w);
          }
          tick(taps.includes(t) ? 'jab' : '');
        }
        assert.equal(w.mode, 'riposte');
        assert.equal(w.hp, quick ? 96.92 : 93.4);
        assert.equal(w.instinctHits, 0);
        assert.equal(w.instinctDown, quick);
        assert.equal(w.stun, 0);
        assert.ok(w.dodge && w.inv && attacker.broken && !attacker.combo);
        assert.ok(game.fx.some((e) => e.type === 'dodge'));
        control.up(back);
        wait(() => w.t === 3);
        control.down(seat ? 'Digit1' : 'KeyJ', w);
        wait(() => w.combo === 1);
        assert.equal(game.beat.attack, 'riposte');
        assert.equal(w.t, 5);
        assert.equal(attacker.hp, 97.36);
        wait(() => w.combo === 2);
        assert.equal(game.beat.attack, 'jab');
      },
    );

    test(
      who +
        'counts hits and dodges together, counters on attack ' +
        (quick ? '3 with E + S' : '5 with E') +
        ' and resumes guard',
      () => {
        const { w, attacker, tick, wait, control } = duel(seat);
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
    who + 'keeps progress between exchanges, checks S on contact, then resets for the new round',
    () => {
      const { game, w, tick, control, wait, attacker } = duel(seat, 0, 880);
      for (let n = 1; n <= 5; n++) {
        // A short hold that ends before the third shot cannot trigger an early counter.
        if (n === 3) control.down(back, w);
        tick('shot');
        if (n === 3) {
          const from = w.x;
          for (let j = 0; j < 8; j++) tick();
          assert.ok(Math.abs(w.x) > Math.abs(from));
          control.up(back);
        }
        if (n === 5) {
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
    who + 'can lower the threshold with four hits saved but never attacks on a key press alone',
    () => {
      const { w, control, tick, wait } = duel(seat, 2, 520);
      w.instinctHits = 4;
      w.energy = 0;
      control.down(back, w);
      for (let i = 0; i < 12; i++) tick();
      assert.equal(w.mode, 'run');
      assert.equal(w.instinctHits, 4);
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
    w.instinctHits = 4;
    tick('jab', { dir: 0, press: 'jab' });
    wait(() => w.mode === 'riposte');
    assert.equal(attacker.hp, 100);
    assert.equal(w.hp, 0.1);
    wait(() => w.mode === 'idle');
    assert.equal(attacker.hp, 97.36);
  });

  test(who + 'can punish the protected opening of either four-hit barrage', () => {
    for (const rival of [0, 2]) {
      const { w, attacker, tick, wait } = duel(seat, rival);
      w.instinctHits = 4;
      w.mark = !rival;
      tick('barrage');
      wait(() => w.mode === 'riposte');
      wait(() => attacker.hp < 100);
      wait(() => w.mode === 'idle' && attacker.mode === 'idle');
      assert.equal(w.hp, 100);
      assert.equal(attacker.hp, 97.36);
      assert.equal(w.instinctHits, 0);
    }
  });
}

test('A close whiff counts only on the final active frame and can trigger a counter', () => {
  const { w, attacker, tick, wait } = duel(0, 0, 220);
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

test('Older rooms keep hit-only counters even with E held or a close miss', () => {
  const { game, w, attacker, control, tick, wait } = duel();
  game.instinctEvades = false;
  w.instinctHits = 4;
  control.down('KeyE', w);
  tick('jab');
  wait(() => w.dodge);
  wait(() => attacker.mode === 'idle');
  control.up('KeyE');
  attacker.x = w.x + 220;
  tick('jab');
  wait(() => attacker.mode === 'idle');
  assert.equal(w.instinctHits, 4);
  assert.equal(w.hp, 100);
  attacker.x = w.x + 130;
  tick('jab');
  wait(() => w.mode === 'riposte');
});

test('Absorbing, missing at a distance and marking cannot fill or spend the counter', () => {
  const { game, w, attacker, tick, wait } = duel();
  w.instinctHits = 4;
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
  assert.equal(w.instinctHits, 4);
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
    w.instinctHits = 4;
    w[lock] = 16;
    tick('jab');
    for (let n = 0; n < 7; n++) tick();
    assert.ok(w.hp < 100 && w.instinctHits === 4 && attacker.hp === 100);
    assert.ok(!game.ending);
  }
  const { w, game, tick } = duel();
  w.hp = 0.1;
  w.instinctHits = 3;
  tick('jab');
  for (let n = 0; n < 30; n++) tick();
  assert.ok(game.ending && w.hp === 0 && w.mode !== 'riposte');
});

test('Training can switch the Whis dummy between five hits, three hits and passive', () => {
  for (const [cycles, peak] of [
    [0, 4],
    [1, 2],
    [2, 7],
    [3, 4],
  ]) {
    const { game, w, tick, attacker, practice } = duel(1, 0, 130, 2);
    for (let i = 0; i < cycles; i++) assert.ok(practice.input('KeyC'));
    let best = 0;
    for (let t = 0; t < 180; t++) {
      tick(t % 12 === 0 && t < 96 ? 'jab' : '');
      best = Math.max(best, attacker.combo);
    }
    if (cycles === 2) assert.ok(best >= peak && !game.instinctCounter);
    else assert.ok(best === peak && game.instinctCounter && attacker.hp < 100);
    assert.equal(w.instinctDown ?? false, cycles === 1);
  }
});

test('A narrowly missed kunai can trigger the fifth counter and still plant', () => {
  for (const seat of [0, 1]) {
    const { game, w, attacker, tick, wait } = duel(seat, 0, 640);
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

test('A passing blade only counts once and distant projectiles leave the meter alone', () => {
  for (const [offset, enabled, expected] of [
    [94, true, 1],
    [320, true, 0],
    [94, false, 0],
  ]) {
    const { game, w, tick, wait } = duel(0, 2, 620);
    game.instinctEvades = enabled;
    tick('shot');
    wait(() => game.shots.length);
    w.z = offset;
    wait(() => game.anchors.length);
    assert.equal(w.hp, 100);
    assert.equal(w.instinctHits, expected);
  }
});

test('A five-blade spread through E advances one attack and leaves five warp points', () => {
  const { game, w, tick, wait, control } = duel(0, 0, 260);
  control.down('KeyE', w);
  tick('fan');
  wait(() => game.anchors.length === 5);
  assert.equal(w.hp, 100);
  assert.equal(w.instinctHits, 1);
});

test('Keeping E held through the counter protects Whis immediately after its slip', () => {
  const { w, attacker, tick, wait, control, game } = duel();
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

test('A dash through a live swing can trigger a counter even after moving out of reach', () => {
  const { w, attacker, tick, wait } = duel(0, 0, 130);
  w.instinctHits = 4;
  tick('jab');
  wait(() => attacker.t === 4);
  tick('', { dir: -1, depth: 0, walk: true, press: 'dash' });
  assert.equal(w.mode, 'dash');
  wait(() => w.mode === 'riposte');
  wait(() => attacker.hp < 100);
  assert.equal(w.hp, 100);
  assert.equal(w.instinctHits, 0);
});

test('Skirting a new Amaterasu counts once even while the flame stays on the field', () => {
  const { game, w, tick } = duel(1, 2, 590);
  game.blackFire({ x: w.x - 170, z: w.z });
  for (let n = 0; n < 100; n++) tick();
  assert.equal(w.hp, 100);
  assert.equal(w.instinctHits, 1);
  assert.equal(game.zones.length, 1);
});
