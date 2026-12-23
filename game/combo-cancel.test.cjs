'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const source = readFileSync(join(__dirname, 'battle.js'), 'utf8');
const Battle = vm.runInNewContext(source + '\nBattle', { Sound: { play() {} } });

function duel(seat, gap = 120) {
  const game = new Battle(1, seat, 1, true);
  game.intro = 0;
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const m = game.p[seat],
    w = game.p[1 - seat];
  function tick(minato = '', whis = '', dir = 0) {
    const inputs = [
      { press: minato, dir },
      { press: whis, dir: 0 },
    ];
    game.tick(seat ? inputs.reverse() : inputs);
  }
  function until(condition, dir = 0) {
    for (let i = 0; i < 180 && !condition(); i++) tick('', '', dir);
    assert.ok(condition(), 'Timed out waiting for ' + condition);
  }
  // A single tap in hit-stop must resolve by the first unfrozen tick.
  function cancel(...input) {
    assert.ok(game.stop > 0);
    tick(...input);
    until(() => !game.stop);
    tick();
  }
  function mark() {
    tick('shot');
    until(() => w.mark && m.mode === 'idle');
  }
  return { game, m, w, tick, until, cancel, mark };
}

// Plant the flanking blades with a real fan. Let that combo expire, then
// walk into palm range so the next jab starts a fresh one-hit combo.
function planted(seat) {
  const d = duel(seat, 834);
  d.tick('fan');
  d.until(() => d.game.anchors.length === 4 && !d.m.combo);
  d.until(() => Math.abs(d.m.x - d.w.x) <= 140, seat ? -1 : 1);
  d.mark();
  return d;
}

for (const seat of [0, 1]) {
  const player = 'Minato P' + (seat + 1) + ' • ';

  test(
    player + 'one ground warp cancels the opening jab or its hitstun, including queued attacks',
    () => {
      for (const attacking of [true, false]) {
        for (const command of ['step', 'chase']) {
          for (const dir of [-1, 0, 1]) {
            const { game, m, w, tick, until, cancel } = planted(seat);
            if (attacking) {
              tick('jab');
              tick('jab');
              tick('jab');
            } else tick('', 'jab');
            until(() => game.stop > 0);
            assert.equal((attacking ? m : w).combo, 1);
            if (attacking) assert.ok(m.followUps.length);
            else assert.ok(m.stun);
            tick();
            assert.ok(game.stop > 0);
            const blades = [...game.anchors];
            const score = (p) => Math.hypot(p.x - w.x, p.z - w.z);
            if (dir) cancel(command, '', dir);
            else {
              until(() => !game.stop);
              tick(command);
            }
            assert.ok(m.hidden > 0, command + ' must cancel immediately');
            const used = blades.find((p) => p.x === m.x && p.z === m.z);
            assert.ok(used && m.y === 0);
            assert.deepEqual(
              [...game.anchors],
              blades.filter((p) => p !== used),
            );
            assert.equal(score(used), Math.max(...blades.map(score)));
            assert.equal(w.mark, true);
            assert.equal(m.stun, 0);
            if (!attacking) assert.equal(w.combo, 0);
            assert.equal(m.ttl, 0);
            assert.equal(m.followUps.length, 0);
            for (let i = 0; i < 18; i++) {
              tick();
              assert.ok(!m.move, 'a queued strike fired after the warp');
            }
          }
        }
      }
    },
  );

  test(player + 'steering ignores nearer airborne blades and works without a seal', () => {
    const { game, tick, until, cancel, m, w } = duel(seat, 290);
    tick('fan');
    until(() => game.anchors.length === 4 && !m.combo);
    tick('fan');
    until(() => m.combo === 1);
    const grounded = [...game.anchors];
    assert.equal(game.shots.length, 4);
    cancel('step', '', seat ? 1 : -1);
    const used = grounded.find((p) => p.x === m.x && p.z === m.z);
    assert.ok(used);
    assert.deepEqual(
      [...game.anchors],
      grounded.filter((p) => p !== used),
    );
    assert.equal(game.shots.length, 4);
    assert.equal(w.mark, false);
  });

  test(player + 'flying fan blades cannot be used or silently reserved until landing', () => {
    for (const command of ['step', 'chase']) {
      const { game, tick, until, m } = duel(seat, 290);
      tick('fan');
      until(() => m.combo === 1);
      assert.equal(game.anchors.length, 0);
      assert.equal(game.shots.length, 4);
      tick(command);
      for (let i = 0; i < 30; i++) {
        assert.equal(m.hidden, 0, command);
        tick();
      }
      assert.equal(game.anchors.length, 4, 'all four blades should land unused');
    }
  });

  test(player + 'a seal cannot substitute for a blade or queue a slash for recovery', () => {
    for (const command of ['step', 'chase', 'shot']) {
      for (const timing of ['startup', 'contact', 'last stun tick']) {
        const { game, tick, until, m, w, mark } = duel(seat);
        mark();
        if (timing === 'last stun tick') tick('', 'jab');
        else tick('jab');
        if (timing === 'startup') tick(command);
        until(() => game.stop > 0);
        // Test the last stunned tick too, when an ordinary command buffer
        // would survive into neutral and cause a delayed teleport.
        if (timing === 'last stun tick') until(() => m.stun === 1);
        const hp = w.hp;
        if (timing !== 'startup') tick(command);
        for (let i = 0; i < 32; i++) {
          assert.equal(m.hidden, 0, command);
          assert.notEqual(m.mode, 'step', command);
          tick();
        }
        assert.equal(w.hp, hp);
        assert.equal(w.mark, true);
      }
    }
  });

  for (const legacy of [false, true]) {
    const behavior = legacy
      ? '3.34 rooms still require Whis to wait six seconds between barriers'
      : 'Whis can break hitstun again as soon as another hit gets through';
    test(player + behavior, () => {
      const { tick, until, cancel, game, m, w } = duel(seat);
      if (legacy) game.instantBarrier = false;
      tick('jab');
      until(() => game.stop > 0);
      assert.ok(w.stun > 0);
      cancel('', 'step');
      assert.equal(w.stun, 0);
      assert.equal(m.combo, 0);
      assert.equal(w.barrier, 120);
      assert.equal(w.barrierCD, legacy ? 360 : 0);
      const hp = w.hp;
      for (let i = 0; i < 24; i++) tick();
      tick('jab');
      until(() => !w.barrier);
      assert.equal(w.hp, hp);
      for (let i = 0; i < 22; i++) tick();
      tick('jab');
      until(() => w.stun > 0);
      cancel('', 'step');
      if (legacy) {
        assert.ok(w.stun > 0 && w.barrierCD > 0 && w.barrierCD < 360);
        assert.equal(w.barrier, 0);
        assert.match(w.notice, /RECHARGING/);
      } else {
        assert.equal(w.stun, 0);
        assert.equal(m.combo, 0);
        assert.equal(w.barrier, 120);
        assert.equal(w.barrierCD, 0);
        assert.equal(w.noticeTime, 0);
      }
    });
  }

  test(player + 'Whis can shield during his opening hit without losing the buffered kick', () => {
    const { game, tick, w, until, cancel } = duel(seat);
    tick('', 'jab');
    tick('', 'jab');
    until(() => w.combo === 1);
    tick();
    assert.ok(game.stop > 0);
    cancel('', 'step');
    assert.equal(w.mode, 'jab');
    assert.equal(w.barrier, 120);
    assert.equal(w.barrierCD, 0);
    until(() => w.combo === 2);
    assert.equal(w.mode, 'kick');
    assert.ok(w.barrier > 0);
  });

  test(player + 'heavy knockdowns forbid both escapes', () => {
    for (const downed of ['minato', 'whis']) {
      const { game, m, w, tick, until, cancel } = planted(seat);
      const minatoDown = downed === 'minato';
      const victim = minatoDown ? m : w;
      tick(minatoDown ? '' : 'heavy', minatoDown ? 'heavy' : '');
      until(() => victim.mode === 'down');
      cancel(minatoDown ? 'step' : '', minatoDown ? '' : 'step');
      assert.equal(victim.mode, 'down');
      assert.ok(victim.stun > 0);
      assert.equal(game.anchors.length, 4);
      assert.equal(m.hidden + w.barrier + w.barrierCD, 0);
    }
  });
}
