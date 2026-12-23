// Drive the real keyboard mapping, including quick taps between ticks.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const handlers = {};
const runtime = vm.createContext({
  window: { addEventListener: (type, callback) => (handlers[type] = callback) },
  document: { querySelector: () => ({}) },
  surface: { style: {}, clientWidth: 1280 },
  devicePixelRatio: 1,
  Stage: { strafeSign: () => 1 },
  Sound: { play() {}, music() {}, unlock() {} },
  Online: { leaving: false },
});
for (const name of ['battle', 'netcode', 'controls', 'training', 'game']) {
  const js = readFileSync(join(__dirname, name + '.js'), 'utf8').split('const lettering =')[0];
  vm.runInContext(js, runtime, { filename: name + '.js' });
}
const { start, read, NetMatch } = vm.runInContext(
  `({
  NetMatch,
  start(seat, online, rival) {
    ready=true;
    kind=online?3:1;
    battle=new Battle(kind,seat?rival:0,1,true,seat?0:rival);
    battle.localSeat=seat;
    battle.intro=0;
    battle.netSeed=30;
    openScreen('fight');
    return battle;
  },
  read(i) { t++; return readControls(keys[i],i); }
})`,
  runtime,
);
const key = (code, down = true, repeat = false) =>
  handlers[down ? 'keydown' : 'keyup']({ code, repeat, preventDefault() {} });
function setup(seat, online, rival = 2) {
  const game = start(seat, online, rival);
  const m = game.p[seat],
    foe = game.p[1 - seat];
  const slot = online ? 0 : seat;
  const down = slot ? 'ArrowDown' : 'KeyS',
    use = slot ? 'Digit4' : 'KeyU';
  const tick = (player = {}, other = {}) => {
    const inputs = [player, other].map((action) => ({
      dir: 0,
      depth: 0,
      walk: true,
      press: '',
      ...action,
    }));
    game.tick(seat ? inputs.reverse() : inputs);
  };
  const sample = () => NetMatch.unpack(NetMatch.pack(read(slot)));
  tick({ press: 'fan' });
  for (let t = 0; t < 200 && (game.anchors.length !== 4 || m.combo); t++) tick();
  assert.equal(game.anchors.length, 4);
  for (let t = 0; t < 150 && Math.hypot(foe.x - m.x, foe.z - m.z) > 134; t++)
    tick({}, { depth: -1 });
  for (let t = 0; t < 20; t++) tick();
  foe.energy = 100;
  return { game, m, foe, tick, sample, down, use, slot };
}

for (const seat of [0, 1]) {
  test('P' + (seat + 1) + ' escapes the second Rinnegan hit without getting swapped back', () => {
    for (const online of [false, true])
      for (const reverse of [false, true])
        for (const gap of [0, 2]) {
          const { game, m, foe, tick, sample, down, use, slot } = setup(seat, online);
          game.stormKit = false; // Pre-3.32 Rinnegan Barrage.
          tick({}, { press: 'barrage' });
          for (let i = 0; i < 100 && foe.combo < 2; i++) tick();
          assert.ok(game.stop && m.stun && foe.combo === 2);
          const health = m.hp,
            blades = [...game.anchors];
          const delayed = Array.from({ length: online ? NetMatch.delay : 0 }, () => ({}));
          const frame = () => {
            delayed.push(sample());
            tick(delayed.shift());
          };
          if (gap) key(slot ? 'Digit0' : 'KeyE');
          key(reverse ? use : down);
          for (let i = 0; i < gap; i++) frame();
          key(reverse ? down : use);
          key(use, true, true);
          key(use, false);
          key(down, false);
          for (let i = 0; i < 7; i++) frame();
          const landing = blades.find((p) => p.x === m.x && p.z === m.z);
          assert.ok(landing, JSON.stringify({ online, reverse, gap }));
          assert.equal(m.stun, 0);
          assert.equal(foe.combo, 0);
          for (let i = 0; i < 65; i++) frame();
          assert.deepEqual([m.x, m.y, m.z], [landing.x, 0, landing.z]);
          assert.equal(m.hp, health);
          assert.deepEqual(
            [...game.anchors],
            blades.filter((p) => p !== landing),
          );
        }
  });

  test('P' + (seat + 1) + ' catches U then S during a jab and never repeats a held escape', () => {
    for (const online of [false, true]) {
      const { game, m, tick, sample, down, use } = setup(seat, online, 1);
      tick({}, { press: 'jab' });
      for (let i = 0; i < 20 && !m.stun; i++) tick();
      key(use);
      tick(sample());
      key(down);
      const blades = [...game.anchors];
      let warps = 0;
      for (let i = 0; i < 35; i++) {
        key(use, true, true);
        const hidden = m.hidden;
        tick(sample());
        if (!hidden && m.hidden) {
          warps++;
          const used = blades.find((p) => p.x === m.x && p.z === m.z);
          assert.ok(used && !game.anchors.includes(used));
        }
      }
      assert.equal(warps, 1);
      assert.equal(game.anchors.length, 3);
      assert.equal(m.stun, 0);
    }
  });

  test(
    'P' + (seat + 1) + ' late online escape cannot turn into a seal slash or in-flight warp',
    () => {
      const { game, m, foe, tick, sample, down, use } = setup(seat, true, 1);
      tick({}, { press: 'jab' });
      for (let i = 0; i < 45 && m.stun !== 1; i++) tick();
      assert.equal(m.stun, 1);
      foe.mark = true;
      game.anchors = [];
      key(down);
      key(use);
      key(use, false);
      key(down, false);
      const command = sample();
      for (let i = 0; i < NetMatch.delay; i++) tick();
      assert.equal(m.stun, 0);
      game.shoot(m, foe, 'shot');
      tick(command);
      assert.equal(m.hidden, 0);
      assert.notEqual(m.mode, 'step');
      assert.equal(m.notice, 'GROUND SEAL SET');
      assert.ok(m.groundSeal && !m.tagged && foe.mark);
    },
  );
}

test('the false pause discards actions but resumes held controls in either seat', () => {
  for (const online of [false, true]) {
    for (const seat of [0, 1]) {
      const game = start(seat, online, 3);
      const index = online ? 0 : seat;
      const [right, retreat, guard, attack] = index
        ? ['ArrowRight', 'ArrowDown', 'Digit0', 'Digit1']
        : ['KeyD', 'KeyS', 'KeyE', 'KeyJ'];
      key(right);
      key(attack);
      key(attack, false);
      game.p[seat].mindPause = 18;
      for (let frame = 0; frame < 18; frame++) {
        if (frame === 3) {
          key(guard);
          key(retreat);
          key(attack);
          key(attack, false);
        }
        if (frame === 9) key(retreat, false);
        const input = read(index);
        assert.ok(!input.dir && !input.depth && !input.guard && !input.press);
        game.tick([{ dir: 0 }, { dir: 0 }]);
      }
      const free = read(index);
      assert.equal(free.dir, 1);
      assert.ok(free.guard);
      assert.equal(free.depth, 0);
      assert.equal(free.press, '');
      key(right, false);
      key(guard, false);
      const released = read(index);
      assert.ok(!released.dir && !released.guard && !released.press);
    }
  }
});
