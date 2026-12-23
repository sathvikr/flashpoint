'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const source = readFileSync(join(__dirname, 'battle.js'), 'utf8');
const Battle = vm.runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const xyz = (fighter) => [fighter.x, fighter.y, fighter.z];

function duel(seat, distance = 834) {
  const game = new Battle(1, seat, 1, true);
  game.intro = 0;
  game.p[0].x = -distance / 2;
  game.p[1].x = distance / 2;
  function tick(minato = '', whis = '', dir = 0, depth = 0) {
    const inputs = [
      { press: minato, dir, depth },
      { press: whis, dir: 0, depth: 0 },
    ];
    game.tick(seat ? inputs.reverse() : inputs);
  }
  function run(count, ...inputs) {
    for (let i = 0; i < count; i++) tick(...inputs);
  }
  function until(condition, ...inputs) {
    for (let i = 0; i < 240 && !condition(); i++) tick(...inputs);
    assert.ok(condition(), 'Timed out waiting for ' + condition);
  }

  // Check the rendered trajectory through the public fighter coordinates,
  // independently of the history container or its interpolation scheme.
  function cast(minatoInput = '') {
    const m = game.p[seat],
      w = game.p[1 - seat];
    const hp = [m.hp, 100], // Every injury in these duels is within the three-second window.
      energy = w.energy,
      clock = game.clock;
    const origin = xyz(m),
      caster = xyz(w),
      stopped = game.stop > 0;
    tick(minatoInput, 'nova');
    if (stopped && !game.rewind) {
      until(() => !game.stop);
      if (!game.rewind) tick();
    }
    assert.ok(game.rewind, 'a single tap should start playback by the first unfrozen tick');
    assert.equal(w.energy, energy - 50);
    assert.equal(game.cut, 38);
    assert.deepEqual([m.hp, w.hp], hp);
    run(38);
    assert.equal(game.cut, 0);
    assert.deepEqual(xyz(m), origin, 'the cut should not consume playback frames');
    const trace = [];
    for (let i = 0; i < 24; i++) {
      assert.ok(game.rewind, 'rewind ended early on frame ' + i);
      tick();
      trace.push(xyz(m));
      assert.deepEqual(xyz(w), caster);
      assert.deepEqual([m.hp, w.hp], hp);
      assert.equal(game.clock, clock);
    }
    assert.equal(game.rewind, null);
    assert.equal(w.energy, energy - 50);
    assert.equal(m.stun + w.stun, 0);
    assert.ok(!m.move && !m.hidden, 'the interrupted attack must not resume');
    return trace;
  }
  return { game, tick, run, until, cast };
}

for (const seat of [0, 1]) {
  const name = 'Whis P' + (2 - seat) + ' • ';
  const forward = seat ? -1 : 1;

  test(name + 'retraces a turn to an airborne XYZ exactly 180 active ticks ago', () => {
    const { game, tick, run, until, cast } = duel(seat);
    const m = game.p[seat],
      w = game.p[1 - seat];
    w.energy = 100;
    run(25, '', '', forward, -1);
    tick('jump', '', forward, 1);
    run(6, '', '', forward, 1);
    const target = xyz(m),
      clock = game.clock;
    assert.ok(target[1] > 0 && target[2] < -50);

    // A missed Rasengan pauses the clock for a cut. A later kunai hit
    // adds hit-stop. Counting either pause would select a different pose.
    run(32, '', '', 0, 1);
    tick('super');
    assert.ok(game.cut);
    until(() => !game.cut && m.mode === 'idle');
    tick('shot');
    until(() => game.stop > 0);
    assert.ok(w.hp < 100);
    until(() => !game.stop);
    run(22, '', '', -forward, -1);
    until(() => clock - game.clock === 180);
    assert.ok(m.z < 0 && !m.y);
    const trace = cast();
    assert.ok(
      new Set(trace.map((p) => p.join(','))).size > 6,
      'travel skipped the intermediate poses',
    );
    assert.ok(
      trace.some(([, , z]) => z > 15),
      'a straight blend missed the turn in the path',
    );
    assert.deepEqual(xyz(m), target);
  });

  test(name + 'costs 50 on an empty field and can be earned again in the same round', () => {
    const { game, tick, until, cast } = duel(seat);
    const m = game.p[seat],
      w = game.p[1 - seat];
    w.energy = 49;
    tick('', 'nova');
    assert.equal(w.energy, 49);
    assert.ok(!game.cut && !game.rewind);
    w.energy = 50;
    tick();
    assert.equal(w.energy, 50, 'the refused tap must not auto-cast after recharging');
    cast();
    assert.equal(w.energy, 0);
    until(() => w.mode === 'idle');
    for (let i = 0; i < 28 && w.energy < 50; i++) {
      until(() => Math.abs(w.x - m.x) <= 126, '', '', forward);
      tick('', 'jab');
      until(() => w.mode === 'idle' && !m.stun);
    }
    assert.ok(w.energy >= 50 && m.hp < 100);
    cast();
    assert.equal(game.round, 1);
  });

  test(name + 'interrupts either side of an exchange without replaying queued attacks', () => {
    for (const attacking of [true, false]) {
      for (const duringStop of [true, false]) {
        const { game, run, tick, until, cast } = duel(seat, 120);
        const m = game.p[seat],
          w = game.p[1 - seat];
        w.energy = 100;
        run(3, attacking ? '' : 'jab', attacking ? 'jab' : '');
        until(() => game.stop > 0);
        if (duringStop) tick();
        else until(() => !game.stop);
        assert.equal(game.stop > 0, duringStop);
        assert.ok((attacking ? m : w).stun > 0);
        const hp = [m.hp, 100];
        cast();
        for (let i = 0; i < 42; i++) {
          tick();
          assert.deepEqual([m.hp, w.hp], hp);
          assert.ok(!m.move && (!w.move || w.mode === 'nova'));
        }
      }
    }
  });

  test(name + 'can rewind from the impact freeze, in flight or flat on the ground', () => {
    for (const phase of ['hit-stop', 'airborne', 'grounded']) {
      const { game, tick, until, cast } = duel(seat, 120);
      const m = game.p[seat],
        w = game.p[1 - seat];
      const target = xyz(m);
      w.energy = 100;
      tick('heavy');
      until(() => w.mode === 'down');
      if (phase === 'hit-stop') {
        tick();
        assert.ok(game.stop > 0);
      } else if (phase === 'airborne') {
        until(() => w.y > 30);
      } else {
        until(() => w.t >= 24 && !w.airborne);
      }
      assert.ok(w.mode === 'down' && w.hp > 0 && w.stun > 0, phase);
      cast();
      assert.deepEqual(xyz(m), target);
      assert.equal(w.mode, phase === 'airborne' ? 'jump' : 'idle');
      until(() => !w.airborne);
      assert.equal(w.mode, 'idle');
      assert.equal(w.energy, 50);
    }
  });

  test(name + 'knockdown still requires 50 Ki and cannot reserve a cast for wake-up', () => {
    const { game, tick, until, run } = duel(seat, 120);
    const w = game.p[1 - seat];
    w.energy = 44; // The incoming hit builds Ki but leaves him below the rewind cost.
    tick('heavy');
    until(() => w.mode === 'down');
    const ki = w.energy;
    assert.ok(ki < 50 && game.stop > 0);
    tick('', 'nova');
    until(() => !game.stop);
    tick();
    assert.equal(w.energy, ki);
    assert.ok(w.mode === 'down' && w.stun > 0 && !game.rewind);
    w.energy = 50;
    run(48);
    assert.equal(w.mode, 'idle');
    assert.equal(w.energy, 50);
    assert.equal(game.rewind, null);
  });

  test(name + 'a tap on the knockout freeze cannot undo either result', () => {
    for (const defeated of [seat, 1 - seat]) {
      const { game, tick, until, run } = duel(seat, 120);
      const w = game.p[1 - seat],
        victim = game.p[defeated];
      w.energy = 100;
      victim.hp = 1;
      tick(victim === w ? 'jab' : '', victim === w ? '' : 'jab');
      until(() => game.ending);
      assert.ok(game.stop > 0);
      tick('', 'nova');
      until(() => !game.stop);
      tick('', 'nova');
      run(12);
      assert.equal(game.rewind, null);
      assert.equal(w.energy, 100);
      assert.equal(victim.hp, 0);
      assert.equal(game.win, 1 - defeated);
    }
  });

  test(
    name + 'clears the palm seal, planted and flying kunai, and the active echo together',
    () => {
      const { game, tick, until, cast } = duel(seat, 130);
      const m = game.p[seat],
        w = game.p[1 - seat];
      w.energy = 100;
      tick('shot');
      until(() => w.mark && m.mode === 'idle');
      tick('evade');
      until(() => m.mode === 'idle');
      tick('fan');
      until(() => game.anchors.length >= 4 && !game.shots.length && !w.stun && m.mode === 'idle');
      tick('shot');
      until(() => game.shots.length > 0);
      tick('assist');
      assert.ok(w.mark && game.anchors.length);
      assert.ok(game.shots.some((s) => s.assist) && game.shots.some((s) => !s.assist));
      assert.ok(game.fx.some((e) => e.type === 'echo'));
      cast();
      assert.equal(w.mark, false);
      assert.equal(game.anchors.length + game.shots.length, 0);
      assert.ok(!game.fx.some((e) => e.type === 'echo' || e.type === 'seal'));
    },
  );

  test(name + 'a new round falls back to its own spawn and ignores a simultaneous attack', () => {
    const { game, run, tick, until, cast } = duel(seat);
    run(195, '', '', -forward);
    game.clock = 1;
    tick();
    until(() => game.round === 2 && !game.intro);
    const m = game.p[seat],
      w = game.p[1 - seat];
    w.energy = 100;
    const spawn = xyz(m);
    run(15, '', '', forward, 1);
    assert.notDeepEqual(xyz(m), spawn);
    const minatoEnergy = m.energy;
    cast('super');
    assert.equal(m.energy, minatoEnergy, 'the losing input must not spend meter');
    assert.deepEqual(xyz(m), spawn);
    run(30);
    assert.equal(game.shots.length, 0);
    assert.equal(w.hp, 100);
  });
}
