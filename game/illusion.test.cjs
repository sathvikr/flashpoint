'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Run the real combat and HUD code. Record the labels and positional sounds
// each seat gets without requiring a browser or drawing portraits in Node.
function match(owner, opponent = 0, gamepad = false) {
  const labels = [],
    sounds = [];
  let guardWidth;
  const pen = new Proxy(
    { fillText: (s) => labels.push(s) },
    {
      get: (target, key) => target[key] ?? (() => pen),
    },
  );
  const canvas = () => ({ getContext: () => pen });
  const runtime = vm.createContext({
    document: { querySelector: canvas, createElement: canvas },
    Path2D: class {},
    pads: { active: [gamepad, gamepad] },
    Sound: { play: (...args) => sounds.push(args) },
  });
  for (const name of ['battle.js', 'paint.js', 'gauges.js'])
    vm.runInContext(readFileSync(join(__dirname, name), 'utf8'), runtime, { filename: name });
  const ribbon = runtime.duelRibbon;
  runtime.duelRibbon = (x, y, w, ...rest) => {
    if (x === 86 && y === 73) guardWidth = w;
    ribbon(x, y, w, ...rest);
  };
  const Battle = vm.runInContext('Battle', runtime);
  const b = new Battle(3, owner ? opponent : 3, 1, true, owner ? 3 : opponent);
  b.localSeat = 1 - owner;
  b.netSeed = 1234;
  b.intro = 0;
  b.p[0].x = -68;
  b.p[1].x = 68;
  const itachi = b.p[owner];
  function hud(seat, kind = 3, index = owner) {
    const view = Object.assign(Object.create(b), { localSeat: seat, kind });
    assert.equal(view.showTruth(itachi), kind === 3 && owner === seat);
    labels.length = 0;
    runtime.duelSide(view, b.p[index], index, 0.5);
    return labels.slice();
  }
  function advance(input = {}, press = '') {
    const inputs = [
      { walk: true, dir: 0, depth: 0, ...input },
      { walk: true, dir: 0, depth: 0, press },
    ];
    b.tick(owner ? inputs.reverse() : inputs);
    // Follow both apparent positions and the camera through impact and recoil.
    return structuredClone({
      actors: b.p.map((f) => [f.x, f.y, f.z, f.face, f.mode, f.hp, f.energy, f.stun]),
      axis: b.axis,
      focus: b.focus,
      zoom: b.zoom,
      fx: b.fx,
      sounds,
    });
  }
  return { b, itachi, rival: b.p[1 - owner], hud, advance, guardWidth: () => guardWidth };
}

for (const owner of [0, 1]) {
  const side = owner ? 1 : -1;
  test('P' + (owner + 1) + ' Itachi retreats visibly with S alone', () => {
    const { advance, itachi } = match(owner);
    for (let i = 0; i < 32; i++) advance({ depth: 1 });
    assert.equal(itachi.veil, null);
    assert.ok(itachi.backpedal && itachi.x * side > 200);
  });
  for (const [key, direction] of Object.entries({
    S: { depth: 1 },
    W: { depth: -1 },
    A: { dir: -1 },
    D: { dir: 1 },
  })) {
    test(`P${owner + 1} E+${key} hides Itachi’s movement and meters through a hit`, () => {
      const normal = match(owner);
      const { advance, hud, itachi } = match(owner);
      for (let i = 0; i < 48; i++) {
        const jab = i === 14 ? 'jab' : '';
        assert.deepEqual(
          advance({ guard: true, ...direction }, jab),
          normal.advance({}, jab),
          'tick ' + i,
        );
        if ([0, 23, 47].includes(i)) {
          assert.deepEqual(hud(1 - owner), normal.hud(1 - owner));
          assert.deepEqual(hud(owner, 1), normal.hud(owner, 1));
        }
      }
      const real = itachi.veil;
      assert.ok(real && real.hp === 100 && real.energy < 50);
      assert.ok(itachi.hp < 100 && itachi.energy > 50);
      if (key === 'S') assert.ok(real.x * side > 200);
      else if (key === 'W') assert.ok(real.x * side < -100);
      else assert.ok(Math.abs(real.z) > 40);
      const privateLabels = hud(owner);
      assert.ok(privateLabels.includes('100 HP'));
      assert.ok(privateLabels.includes('CHAKRA ' + Math.floor(real.energy)));
      advance();
      assert.equal(itachi.veil, null);
      assert.deepEqual(
        [itachi.x, itachi.z, itachi.hp, itachi.energy],
        [real.x, real.z, real.hp, real.energy],
      );
      const revealed = hud(1 - owner);
      assert.ok(revealed.includes('100 HP'));
      assert.ok(revealed.includes('CHAKRA ' + Math.floor(real.energy)));
    });
  }
}

test('the false pause keeps its genjutsu countdown private to the caster', () => {
  for (const owner of [0, 1]) {
    const { hud, rival } = match(owner);
    rival.mindPause = 12;
    const seesTimer = (viewer, kind) =>
      hud(viewer, kind, 1 - owner).some((s) => s.startsWith('GENJUTSU '));
    assert.equal(seesTimer(owner, 3), true);
    assert.equal(seesTimer(1 - owner, 3), false);
    assert.equal(seesTimer(owner, 1), false);
  }
});

test('gamepad move prompts match the directional chords for both online seats', () => {
  for (const owner of [0, 1]) {
    const { itachi, rival, hud } = match(owner, 1, true);
    const labels = () => hud(owner).join(' ');
    assert.match(labels(), /↑\+Y\s+TSUKUYOMI/);
    itachi.set('hit');
    itachi.stun = 10;
    assert.match(labels(), /↑\+X\s+COUNTER/);
    itachi.set('idle');
    itachi.stun = 0;
    itachi.flight = 1;
    assert.match(labels(), /↓\+X\s+LAND/);
    rival.energy = 90;
    assert.ok(hud(1 - owner, 3, 1 - owner).includes('↓+Y'));
    const other = match(owner, 2, true);
    const sasuke = () => other.hud(1 - owner, 3, 1 - owner);
    assert.ok(sasuke().includes('↓+Y'));
    other.rival.energy = 75;
    assert.ok(sasuke().includes('↑+RB'));
    other.rival.energy = 25;
    assert.ok(sasuke().includes('↓+RB'));
    other.rival.energy = 50;
    other.rival.storm = 90;
    assert.ok(sasuke().includes('↑+X'));
  }
});

test('Rinnegan replaces Itachi’s illusion prompts and cooldown with his real guard', () => {
  for (const owner of [0, 1]) {
    const sasuke = 1 - owner;
    const { b, itachi, rival, hud, guardWidth } = match(owner, 2);
    itachi.guard = 15;
    assert.match(hud(owner).join(' '), /E\s+GUARD/);
    assert.equal(guardWidth(), 96);
    assert.ok(hud(owner, 1).includes((owner ? '0' : 'E') + '  GUARD'));
    assert.ok(hud(sasuke).includes('GUARD'));
    assert.ok(hud(sasuke, 3, sasuke).includes('RINNEGAN'));
    assert.ok(hud(owner, 1, sasuke).includes('RINNEGAN'));
    assert.doesNotMatch(hud(owner).join(' '), /TSUKUYOMI|DOUBLE/);
    assert.match(match(owner, 2, true).hud(owner).join(' '), /RT\s+GUARD/);
    itachi.set('hit');
    itachi.stun = 10;
    assert.doesNotMatch(hud(owner).join(' '), /COUNTER|E\s+GUARD/);
    assert.ok(hud(owner).includes('S+U'));
    const duringCombo = hud(sasuke, 3, sasuke);
    assert.ok(duringCombo.includes('SWAP') && !duringCombo.includes('RINNEGAN'));
    rival.swapCD = 26;
    assert.ok(hud(sasuke, 3, sasuke).includes('RINNEGAN'));
    b.rinneganSight = false;
    assert.match(hud(owner).join(' '), /W\+U\s+COUNTER/);
    assert.equal(guardWidth(), 128);
    assert.ok(!hud(sasuke, 3, sasuke).includes('RINNEGAN'));
  }
});
