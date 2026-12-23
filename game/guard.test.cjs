'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys, names } = vm.runInNewContext(
  ['battle', 'controls'].map((f) => readFileSync(__dirname + '/' + f + '.js', 'utf8')).join('\n') +
    '\n;({ Battle, FightControls, keys, names })',
  { Sound: { play() {} } },
);
const block = { guard: true, walk: true };
function duel(id, seat = 0, gap = 132, rival = id ? 0 : 2) {
  const b = new Battle(3, seat ? rival : id, 1, true, seat ? id : rival);
  b.localSeat = seat;
  b.intro = 0;
  b.guardSpacing = true;
  b.netSeed = 314;
  b.p[0].x = -gap / 2;
  b.p[1].x = gap / 2;
  const a = b.p[seat],
    r = b.p[1 - seat];
  const pad = new FightControls(keys[seat]);
  const press = (i) => pad.down(keys[seat][i], a);
  const tick = (input = pad.read(), other = {}) => b.tick(seat ? [other, input] : [input, other]);
  const wait = (count, other) => {
    for (let i = 0; i < count; i++) tick(undefined, other);
  };
  return { b, a, r, pad, press, tick, wait };
}
for (const seat of [0, 1])
  for (const id of [0, 1, 2, 3, 4]) {
    const title = names[id] + ' P' + (seat + 1) + ' ';
    test(title + 'can leave a held stance and throw a blocking opponent once', () => {
      const { b, a, r, press, tick, wait } = duel(id, seat);
      press(10);
      wait(4, block);
      press(4);
      tick(undefined, block);
      assert.equal(a.mode, 'grab');
      assert.ok(!a.veil && !a.phaseTicks);
      wait(9, block);
      assert.equal(r.mode, 'guard');
      wait(1, block);
      assert.equal(a.mode, 'throw');
      assert.equal(r.mode, 'caught');
      assert.equal(r.thrower, id);
      const clock = b.clock;
      wait(18, block);
      if (!id) {
        assert.ok(a.hidden && a.throwCrossed && r.throwCrossed);
        assert.equal(a.face, seat ? 1 : -1);
        assert.equal(r.mark, false);
        assert.equal(b.anchors.length, 0);
      }
      wait(27, block);
      assert.equal(b.clock, clock);
      assert.equal(r.hp, 100);
      wait(1, block);
      assert.equal(r.hp, 93);
      assert.equal(r.mode, 'down');
      assert.equal(b.beat.attack, 'throw');
      assert.ok(!r.throwCrossed && !a.throwCrossed);
      wait(19, block);
      assert.equal(r.hp, 93);
    });
    test(title + 'in 3.40 a full guarded string still leaves a grab opening', () => {
      const { a, b, r, tick } = duel(id, seat);
      b.longStamina = false;
      let count = 0;
      for (let t = 0; t < 190 && a.mode !== 'tired'; t++) {
        tick({ press: t < 88 && !(t % 11) ? 'jab' : '' }, block);
        count = Math.max(count, a.pressure || 0);
        assert.equal(r.mode, 'guard');
      }
      assert.ok(count >= 10);
      assert.ok(r.hp >= 99 && r.guard < 60 && r.guard >= 45);
      assert.equal(a.mode, 'tired');
      assert.equal(a.stun, 42);
      for (let t = 0; t < 12; t++)
        tick({ guard: true, press: 'jab' }, { ...block, press: t === 1 ? 'grab' : '' });
      assert.equal(a.mode, 'caught');
      assert.equal(r.mode, 'throw');
    });
    test(title + 'only takes a guard step on eligible direction edges', () => {
      for (let i = 0; i < 4; i++) {
        const { a, press, pad, tick, wait } = duel(id, seat, 800);
        press(10);
        tick();
        press(i);
        const command = pad.read();
        const eligible = [0, 1, 2].includes(id);
        assert.equal(command.press, eligible ? 'guardDash' : '');
        tick(command);
        if (!eligible) continue;
        assert.equal(a.mode, 'guardDash');
        assert.equal(a.inv, 0);
        assert.equal(pad.read().press, '');
        wait(10);
        if (i < 2) assert.ok(a.z * (i ? 1 : -1) > 220);
        wait(11);
        if (i < 2) assert.ok(a.x * a.side > 400, 'lands on the far shoulder');
        else assert.ok(i === 2 ? a.x * a.side > 265 : Math.abs(a.x) > 1050);
        wait(1);
        assert.equal(a.mode, 'guard');
      }
    });
  }
for (const seat of [0, 1]) {
  test('Whis P' + (seat + 1) + ' slips a jab mid-dash without dropping Ultra Instinct', () => {
    const { a, b, r, press, tick, wait } = duel(1, seat, 316);
    press(10);
    tick();
    press(2);
    tick(undefined, { press: 'jab' });
    wait(7);
    assert.equal(a.mode, 'guardDash');
    assert.ok(a.dodge && b.fx.some((fx) => fx.type === 'dodge'));
    assert.equal(a.guard, 0);
    assert.equal(a.hp, 100);
    assert.equal(r.combo, 0);
    assert.ok(a.energy <= 42);
    wait(15);
    assert.equal(a.mode, 'guard');
  });
  test('Whis P' + (seat + 1) + ' retains guarded walking under older rules', () => {
    const { a, b, pad, press, tick } = duel(1, seat);
    b.chronos = false;
    press(10);
    tick();
    const key = keys[seat][1];
    pad.down(key, a, key, 1, 1, b.gravityKit, b.mirrorUpdate, b.guardKit, b.comboDash, b.chronos);
    const input = pad.read();
    assert.equal(input.press, '');
    tick(input);
    assert.equal(a.mode, 'guard');
    assert.ok(a.z > 0);
  });
  test('Whis P' + (seat + 1) + ' loses the guard dash when his Ki runs out', () => {
    const { a, press, tick, wait } = duel(1, seat, 560);
    a.energy = 0.08;
    press(10);
    press(0);
    tick();
    assert.equal(a.mode, 'guardDash');
    wait(6);
    assert.equal(a.energy, 0);
    assert.ok(a.guardLatch && !a.stepLane);
    assert.notEqual(a.mode, 'guard');
  });
}
test('a jab into the front of a guarded dash is blocked and the dash ends', () => {
  const { a, r, press, tick, wait } = duel(2, 0, 316);
  press(10);
  press(2);
  tick(undefined, { press: 'jab' });
  wait(7);
  assert.equal(a.hp, 100);
  assert.ok(a.guard > 0 && !r.combo);
  assert.equal(a.mode, 'guard');
});
test('a stationary block costs nothing, breaks on repeated heavies and recovers after release', () => {
  const { a, r, press, pad, tick, wait, b } = duel(0);
  press(10);
  wait(520);
  assert.equal(a.guard, 0);
  for (let i = 0; i < 5; i++) {
    b.strike(r, a, r.move || [0, 0, 0, 0, 15, 0], 'heavy');
    if (i < 4) assert.equal(a.mode, 'guard');
  }
  assert.equal(a.mode, 'down');
  assert.equal(a.guard, 0);
  pad.up('KeyE');
  wait(60);
  a.guard = 30;
  for (let i = 0; i < 55; i++) tick();
  assert.equal(a.guard, 0);
});
test('early stops, whiffs, jump, Ultra Instinct, barrier, Kamui and doubles do not trigger a grab cut', () => {
  for (const rival of [0, 1, 2, 3, 4, 5, 6]) {
    const { a, b, r, press, tick } = duel(
      rival === 2 ? 0 : 2,
      0,
      rival === 0 ? 450 : 133,
      rival > 4 ? (rival === 5 ? 1 : 0) : rival,
    );
    if (rival === 5) r.barrier = 100;
    press(10);
    press(4);
    for (let t = 0; t < 24; t++) {
      tick(
        undefined,
        rival === 2
          ? { press: t === 0 ? 'jump' : '' }
          : rival === 6
            ? { press: !t ? 'jab' : '' }
            : rival === 5
              ? {}
              : block,
      );
      assert.notEqual(a.mode, 'throw');
      assert.notEqual(r.mode, 'caught');
      assert.notEqual(b.beat?.attack, 'throw');
    }
    if (rival === 6) assert.ok(a.hp < 100);
  }
});
test('simultaneous grabs tech and a throw KO awards exactly one round', () => {
  const { a, b, r, tick, wait } = duel(2);
  tick({ press: 'grab' }, { press: 'grab' });
  wait(30);
  assert.equal(a.hp + r.hp, 200);
  assert.ok(!b.beat);
  a.x = -64;
  r.x = 64;
  r.hp = 5;
  tick({ press: 'grab' }, block);
  wait(58, block);
  assert.equal(r.hp, 0);
  assert.equal(b.score[0], 1);
  assert.ok(b.ending);
});
test('Minato can snag from a longer range and cannot blink through a wall', () => {
  for (const id of [0, 2]) {
    const { a, r, tick, wait } = duel(id, 0, 288);
    a.x = 1190;
    r.x = 1478;
    tick({ press: 'grab' }, block);
    wait(30, block);
    assert.ok(a.x < r.x && !a.throwCrossed);
    wait(29, block);
    assert.equal(r.hp, id ? 100 : 93);
  }
});
test('three jabs never force a rest and late presses during a cinematic are discarded', () => {
  const { a, r, tick } = duel(0);
  for (let i = 0; i < 100; i++) {
    tick({ press: [0, 10, 20].includes(i) ? 'jab' : '' });
    assert.notEqual(a.mode, 'tired');
  }
  a.x = -60;
  r.x = 60;
  tick({ press: 'grab' });
  for (let i = 0; i < 60; i++) tick(a.mode === 'throw' ? { press: 'super' } : {});
  assert.equal(r.hp, 88.6);
  assert.equal(a.mode, 'idle');
});

for (const seat of [0, 1])
  for (const id of [0, 1, 2]) {
    const label = names[id] + ' P' + (seat + 1);
    test(label + ' crosses behind a moving target on either shoulder without losing guard', () => {
      for (const gap of [124, 320, 800])
        for (const dir of [-1, 1]) {
          const { b, a, r, tick, press, pad } = duel(id, seat, gap);
          press(10);
          tick();
          press(dir === 1 ? 1 : 0);
          const speeds = [];
          let flashes = 0;
          for (let i = 0; i < 22; i++) {
            const x = a.x,
              z = a.z;
            tick(undefined, { walk: true, dir: 1 });
            if (i === 0) pad.up(keys[seat][dir === 1 ? 1 : 0]);
            assert.equal(a.mode, 'guardDash');
            assert.equal(a.inv, 0);
            assert.ok(Math.hypot(a.x - r.x, a.z - r.z) >= 100);
            speeds.push(Math.hypot(a.x - x, a.z - z));
            if (i === 10) assert.ok((a.z - r.z) * dir > 190);
            if (a.flashStep) flashes++;
          }
          assert.ok(speeds[0] < speeds[6] && speeds.at(-1) < speeds.at(-6));
          assert.ok(Math.max(...speeds) < 93);
          assert.ok((a.x - r.x) * a.side > 130);
          assert.ok(Math.abs(a.z - r.z) < 13);
          assert.equal(flashes, id === 0 ? 13 : 0);
          const wake = b.fx.filter((e) => e.guarded);
          assert.equal(wake.length, id === 0 ? 1 : 0);
          if (!id) assert.equal(wake[0].path.length, 16);
          tick();
          assert.equal(a.mode, 'guard');
          press(4);
          tick(undefined, block);
          for (let i = 0; i < 11; i++) tick(undefined, block);
          assert.equal(a.mode, 'throw');
          assert.equal(r.mode, 'caught');
        }
    });
    test(
      label + ' covers more than twice the old retreat and returns to block without auto-repeating',
      () => {
        const { a, pad, press, tick, wait } = duel(id, seat, 480);
        const start = a.x;
        press(10);
        press(3);
        tick();
        wait(21);
        assert.ok(Math.abs(a.x - start) >= 680);
        assert.equal(a.hp, 100);
        wait(4);
        assert.equal(a.mode, 'guard');
        pad.up(keys[seat][3]);
        press(2);
        tick();
        assert.equal(a.mode, 'guardDash');
      },
    );
  }
test('a side dash at the stage fence takes the open shoulder', () => {
  const { a, r, press, tick, wait } = duel(0, 0, 420);
  a.z = r.z = 940;
  press(10);
  press(1);
  tick();
  assert.equal(a.stepLane.turn, 1);
  wait(10);
  assert.ok(a.z < 740 && r.z === 940);
  wait(12);
  assert.ok(a.x > r.x && a.mode === 'guard');
});
test('a guard dash does not follow a teleport across the arena', () => {
  const { a, r, press, tick, wait } = duel(0, 0, 320);
  press(10);
  press(1);
  tick();
  wait(3);
  r.x = -1250;
  wait(18);
  assert.ok(a.x > 200 && a.x < 400);
});
test('a blocked attack catches the flash and stops the guard dash', () => {
  const { b, a, r, press, tick, wait } = duel(0, 0, 240);
  press(10);
  press(1);
  tick();
  wait(3);
  assert.ok(a.flashStep);
  b.strike(r, a, [1, 2, 3, 500, 5, 0], 'jab');
  assert.ok(a.guard > 0 && !a.flashStep && !a.stepLane);
  assert.equal(a.hp, 100);
});

for (const seat of [0, 1]) {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    const title = names[id] + ' P' + (seat + 1) + ' ';
    test(title + 'can act after the full guarded string without a fatigue pause', () => {
      const { a, r, tick } = duel(id, seat);
      let peak = 0;
      for (let t = 0; t < 190; t++) {
        tick({ press: t < 88 && !(t % 11) ? 'jab' : '' }, block);
        peak = Math.max(peak, a.pressure || 0);
        assert.equal(r.mode, 'guard');
        assert.notEqual(a.mode, 'tired');
      }
      assert.ok(peak >= 10 && peak < 14);
      assert.ok(r.hp >= 99 && r.guard < 60 && r.guard >= 45);
      assert.ok(!a.pressure, 'a break clears the previous string');
      tick({ press: 'jab' }, block);
      assert.equal(a.mode, 'jab');
    });

    test(title + 'rests for 42 active ticks after sustained attacks across two strings', () => {
      const { a, r, tick } = duel(id, seat);
      a.energy = 100;
      let peak = 0;
      for (let t = 0; t < 470 && a.mode !== 'tired'; t++) {
        tick({ press: t % 11 ? '' : 'jab' });
        peak = Math.max(peak, a.pressure || 0);
      }
      assert.ok(peak >= 14);
      assert.equal(a.mode, 'tired');
      assert.ok(r.hp < 90);
      for (let t = 0; t < 42; t++) {
        assert.equal(a.mode, 'tired');
        tick({ press: t % 2 ? 'nova' : 'dash', guard: true, depth: 1, charge: true });
      }
      assert.equal(a.mode, 'idle');
      tick();
      assert.ok(!a.veil && !a.phaseTicks && !a.move);
    });
  }
}

test('fatigue starts at 14 contacts on recovery and interrupts cancels at 24', () => {
  for (const [prior, cancel, expected] of [
    [12, false, 'idle'], [13, false, 'tired'],
    [22, true, 'kick'], [23, true, 'tired'],
  ]) {
    const { a, tick } = duel(0);
    a.pressure = prior;
    a.pressureGap = 0;
    tick({ press: 'jab' });
    for (let t = 1; t <= 32 && a.mode === 'jab'; t++) {
      tick({ press: cancel && t === 5 ? 'jab' : '' });
    }
    assert.equal(a.mode, expected, 'after ' + (prior + 1) + ' contacts');
  }
});
