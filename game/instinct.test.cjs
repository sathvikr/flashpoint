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

test('Dodging, absorbing, missing and marking cannot fill or spend the counter', () => {
  const { game, w, attacker, tick, wait } = duel();
  w.instinctHits = 4;
  tick('shot');
  wait(() => w.mark);
  wait(() => attacker.mode === 'idle');
  tick('jab', { guard: true, dir: 0 });
  for (let i = 0; i < 24; i++) tick('', { guard: true, dir: 0 });
  assert.equal(w.hp, 100);
  tick('heavy', { dir: 0, press: 'step' });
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
