'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const { Battle, FightControls, keys, NetMatch } = vm.runInNewContext(
  ['battle.js', 'controls.js', 'netcode.js']
    .map((name) => readFileSync(__dirname + '/' + name, 'utf8'))
    .join('\n') + '\n;({ Battle, FightControls, keys, NetMatch })',
  { Sound: { play() {} } },
);

function spar(id, seat = 0, gap = 1800) {
  const rival = id === 0 ? 1 : 0;
  const b = new Battle(3, seat ? rival : id, 1, true, seat ? id : rival);
  b.localSeat = seat;
  b.netSeed = 7141;
  b.intro = 0;
  b.p[0].x = -gap / 2;
  b.p[1].x = gap / 2;
  const a = b.p[seat],
    target = b.p[1 - seat];
  const keysHeld = new FightControls(keys[seat]);
  const tick = (jab = false) => {
    if (jab) {
      const button = seat ? 'Digit1' : 'KeyJ';
      keysHeld.down(button, a);
      keysHeld.up(button);
    }
    const commands = [keysHeld.read(), { dir: 0, depth: 0, press: '' }];
    b.tick(seat ? commands.reverse() : commands);
  };
  return { b, a, target, tick };
}

for (const [id, name] of ['Minato', 'Whis', 'Sasuke', 'Itachi', 'Obito', 'Madara'].entries()) {
  test(name + ' swings through misses with each tap, without warps, meter or finishers', () => {
    for (const seat of [0, 1]) {
      for (const interval of [6, 12, 16]) {
        const { b, a, target, tick } = spar(id, seat);
        const start = a.x;
        const stages = [];
        const taps = id === 2 || id === 3 ? 6 : 7;
        for (let i = 0; i < 170; i++) {
          tick(i % interval === 0 && i < taps * interval);
          if (a.move && !a.t) stages.push(a.mode === 'chain' ? a.stage : a.mode);
          assert.ok(!a.connected && !a.finisher && !a.tagged && !a.inv && !a.hidden);
          assert.ok(!b.stop && !b.cut && !b.beat && !a.combo && !a.link && !a.pressure);
          assert.equal(target.hp, 100);
          assert.equal(a.energy, 50);
          assert.ok(Math.abs(a.x - start) < 400);
        }
        assert.deepEqual(stages, [
          'jab',
          'kick',
          'cross',
          ...(id === 3 ? [] : ['finish']),
          0,
          1,
          ...(id === 2 ? [] : [2]),
        ]);
        assert.equal(a.mode, 'idle');
      }
    }
  });
}

test('a single J recovers without automatically advancing or connecting', () => {
  const { a, tick } = spar(0);
  tick(true);
  assert.equal(a.mode, 'jab');
  for (let i = 0; i < 32; i++) tick();
  assert.equal(a.mode, 'idle');
  assert.equal(a.combo, 0);
});

test('a rival entering the third swing takes only the real hit, enabling the next cross-up', () => {
  const { b, a, target, tick } = spar(0);
  for (let i = 0; i < 29; i++) tick(i % 9 === 0);
  assert.equal(a.mode, 'cross');
  assert.equal(a.tagged, false);
  assert.equal(target.hp, 100);
  target.x = a.x + 130;
  for (let n = 0; n < 5 && !a.combo; n++) tick();
  assert.equal(a.combo, 1);
  assert.equal(b.beat.attack, 'cross');
  for (let n = 0; n < 30 && a.combo < 2; n++) tick();
  assert.equal(a.combo, 2);
  assert.equal(b.beat.attack, 'finish');
  assert.ok(a.x > target.x);
});

test('a fully missed string cannot earn a finishing attack, even with excess taps', () => {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    const { b, a, tick } = spar(id);
    for (let i = 0; i < 145; i++) {
      tick(i < 90 && i % 8 === 0);
      assert.ok(!a.finisher && !b.cut && !b.beat && !a.pressure);
      assert.ok(!['brand', 'planet', 'snare', 'burial', 'fireball'].includes(a.mode));
      assert.equal(b.zones.length, 0);
    }
  }
});

test('older room rules still require a hit to chain J', () => {
  const { b, a, tick } = spar(0);
  b.stormKit = false;
  for (let i = 0; i < 90; i++) {
    tick(i % 10 === 0);
    assert.ok(['idle', 'jab'].includes(a.mode));
  }
});

test('a jump plus repeated J plays the aerial swings without a homing chase or dive', () => {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    const { b, a, target, tick } = spar(id);
    const start = a.x;
    const swings = [];
    b.tick([{ press: 'jump', dir: 0 }, { press: '', dir: 0 }]);
    for (let i = 0; i < 34; i++) {
      tick(i % 8 === 0);
      if (a.move && !a.t) swings.push(a.mode === 'chain' ? a.stage : a.mode);
      assert.ok(!a.finisher && !b.cut && a.mode !== 'dive');
      assert.ok(Math.abs(a.x - start) < 200);
    }
    assert.deepEqual(swings, id === 2 || id === 4 ? ['air', 'arc', 'wheel'] : ['air', 1, 2]);
    assert.equal(target.hp, 100);
    assert.equal(a.combo, 0);
  }
});

test('a return stroke can connect after a miss and unlock the full finisher on replay', () => {
  const { b, a, target, tick } = spar(2);
  const net = new NetMatch({ battle: b, seat: 0, seed: 7141, send() {}, fail: assert.fail });
  for (let i = 0; i < 90 && !(a.stage === 1 && a.t === 7); i++)
    tick(i < 48 && i % 8 === 0);
  assert.equal(a.stage, 1);
  assert.ok(a.freeSwing && !a.connected);
  const before = net.snapshot();
  const replay = net.snapshot();
  for (let n = 0; n < 8; n++) tick();
  assert.equal(target.hp, 100);
  const lateRival = (snapshot) => {
    net.restore(snapshot);
    target.x = a.x + 130;
    tick();
    tick();
    assert.equal(a.slice, 1);
    assert.equal(a.combo, 1);
    for (let n = 0; n < 65 && target.mode !== 'down'; n++) tick(n === 0 || n === 10);
    assert.equal(b.beat.attack, 'burial');
    assert.equal(target.mode, 'down');
    assert.equal(a.combo, 3);
    assert.ok(!a.freeSwing);
    return net.checksum();
  };
  assert.equal(lateRival(before), lateRival(replay));
});
