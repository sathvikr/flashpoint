'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Run the real combat and HUD code. Record the labels and positional sounds
// each seat gets without requiring a browser or drawing portraits in Node.
function match(owner, opponent = 0, gamepad = false, swapPreview) {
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
    swapPreview,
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
    const both = opponent === 2 && b.rinneganSight;
    assert.equal(view.showTruth(itachi), both || (kind === 3 && owner === seat));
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
        const jab = i === 0 ? 'jab' : '';
        assert.deepEqual(
          advance({ guard: true, ...direction }, jab),
          normal.advance({ guard: true }, jab),
          'tick ' + i,
        );
        if ([0, 23, 47].includes(i)) {
          assert.deepEqual(hud(1 - owner), normal.hud(1 - owner));
          assert.deepEqual(hud(owner, 1), normal.hud(owner, 1));
        }
      }
      const real = itachi.veil;
      assert.ok(real && real.hp === 100 && real.energy < 50);
      // The double can spend its own chakra on a counterattack.
      assert.ok(itachi.hp < 100 && itachi.energy !== real.energy);
      assert.ok(hud(1 - owner).includes('CHAKRA ' + Math.floor(itachi.energy)));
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
    assert.match(labels(), /↑\+X\s+MIRROR/);
    itachi.set('idle');
    itachi.stun = 0;
    itachi.flight = 1;
    assert.match(labels(), /↓\+X\s+LAND/);
    rival.energy = 90;
    assert.ok(hud(1 - owner, 3, 1 - owner).includes('↓+Y'));
    const other = match(owner, 2, true);
    const sasuke = () => other.hud(1 - owner, 3, 1 - owner);
    other.rival.energy = 30;
    assert.ok(sasuke().includes('↑+Y') && sasuke().includes('SUSANOO'));
    other.rival.energy = 50;
    assert.ok(sasuke().includes('↓+Y') && sasuke().includes('CHIBAKU'));
    other.rival.energy = 75;
    other.b.stormKit = false;
    assert.ok(sasuke().includes('↑+RB'));
    other.rival.energy = 50;
    assert.ok(sasuke().includes('↓+Y') && sasuke().includes('GENJUTSU'));
    other.b.stormKit = true;
    other.rival.energy = 25;
    assert.ok(sasuke().includes('↓+RB'));
    other.rival.energy = 15;
    assert.ok(sasuke().includes('↑+X'));
    other.rival.energy = 50;
    other.rival.storm = 90;
    assert.ok(sasuke().includes('RT+RB'));
    other.b.gravityKit = false;
    assert.ok(sasuke().includes('↑+X'));
  }
});

test('Rinnegan shows true HP, the double and Tsukuyomi recovery to both sides', () => {
  for (const owner of [0, 1]) {
    const sasuke = 1 - owner;
    const { itachi, hud, guardWidth, advance } = match(owner, 2);
    assert.match(hud(owner).join(' '), /W\+I +TSUKUYOMI/);
    assert.equal(guardWidth(), 128);
    assert.ok(hud(owner, 1).includes((owner ? '↑+5' : 'W+I') + '  TSUKUYOMI'));
    assert.ok(hud(sasuke, 3, sasuke).includes('RINNEGAN'));
    itachi.eyeCD = 180;
    for (let i = 0; i < 15; i++) advance({ guard: true, depth: 1 }, i === 0 ? 'jab' : '');
    assert.ok(itachi.veil && itachi.hp < itachi.veil.hp);
    for (const labels of [hud(owner), hud(sasuke), hud(sasuke, 1)]) {
      assert.ok(labels.includes('100 HP'));
      assert.ok(labels.includes('DOUBLE   ' + Math.ceil(itachi.hp) + ' HP'));
      assert.ok(labels.includes('CHAKRA ' + Math.floor(itachi.veil.energy)));
      assert.match(labels.join(' '), /EYE RECOVERY/);
      assert.doesNotMatch(labels.join(' '), /COUNTER|GUARD/);
    }
    assert.ok(guardWidth() > 64 && guardWidth() < 128);
    assert.ok(hud(sasuke, 3, sasuke).includes('SWAP'));
    advance();
    assert.doesNotMatch(hud(sasuke).join(' '), /DOUBLE/);
    itachi.set('hit');
    itachi.stun = 10;
    assert.ok(hud(owner).includes('S+U'));
    assert.match(hud(owner).join(' '), /W\+U\s+MIRROR/);
  }
});

test('Sasuke never replaces the eye meter with guard and Itachi sees the actual cast requirements', () => {
  for (const owner of [0, 1]) {
    const sasuke = 1 - owner;
    const { b, itachi, rival, hud, guardWidth } = match(owner, 2);
    b.rinneganBreak = false;
    b.mirrorUpdate = false;
    itachi.guard = 15;
    assert.match(hud(owner).join(' '), /W\+I +TSUKUYOMI/);
    assert.equal(guardWidth(), 128);
    assert.ok(hud(owner, 1).includes((owner ? '↑+5' : 'W+I') + '  TSUKUYOMI'));
    assert.ok(hud(sasuke, 3, sasuke).includes('RINNEGAN'));
    const pad = match(owner, 2, true);
    assert.match(pad.hud(owner).join(' '), /↑\+Y +TSUKUYOMI/);
    rival.x *= 14;
    assert.ok(hud(owner).includes('MOVE CLOSER'));
    rival.x /= 14;
    itachi.energy = 29.975;
    assert.ok(hud(owner).includes('TSUKUYOMI  29/30'));
    itachi.energy = 30;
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

test('Tsukuyomi shows BREAK only to the trapped Sasuke and switches back immediately', () => {
  for (const owner of [0, 1]) {
    const sasuke = 1 - owner;
    const { rival, advance, hud } = match(owner, 2);
    const labels = () => hud(sasuke, 3, sasuke).join(' ');
    assert.doesNotMatch(labels(), /BREAK/);
    advance({ press: 'barrage' });
    for (let i = 0; i < 35 && !rival.tsuku; i++) advance();
    assert.equal(rival.tsuku, 180);
    assert.match(labels(), /Q BREAK TSUKUYOMI +3.0s/);
    assert.doesNotMatch(hud(owner, 3, sasuke).join(' '), /BREAK/);
    assert.match(hud(sasuke, 1, sasuke).join(' '), sasuke ? /8 BREAK/ : /Q BREAK/);
    advance({}, 'breakTsuku');
    assert.doesNotMatch(labels(), /BREAK|TSUKUYOMI +[0-9]/);
    assert.match(labels(), /RINNEGAN/);
  }
});

test('Sasuke shows the negotiated swap price, Pull follow-up and Kirin key', () => {
  const { b, rival, hud } = match(1, 2);
  const labels = () => hud(0, 3, 0);
  rival.energy = 4;
  assert.ok(labels().includes('SWAP  4/5'));
  rival.energy = 5;
  assert.ok(labels().includes('S+U'));
  rival.energy = 15;
  assert.ok(labels().includes('W+U') && labels().includes('PULL'));
  rival.set('pull');
  rival.connected = true;
  assert.match(labels().join(' '), /J +STRIKE/);
  rival.set('idle');
  rival.energy = 50;
  rival.storm = 120;
  assert.ok(labels().includes('E+O'));
  b.gravityKit = false;
  assert.ok(labels().includes('W+U'));
  rival.energy = 19;
  assert.ok(labels().includes('SWAP  19/20'));
});

test('Both seats get their own object swap inputs in hit stun, only while available', () => {
  for (const gamepad of [false, true]) {
    for (const owner of [0, 1]) {
      const preview = { self: {}, rival: {} };
      const { b, rival, hud } = match(owner, 2, gamepad, () => preview);
      const seat = 1 - owner;
      const labels = (viewer = seat, kind = 3) => hud(viewer, kind, seat).join(' ');
      rival.energy = 5;
      rival.set('hit');
      rival.stun = 10;
      assert.match(labels(), gamepad ? /RT\+X +SELF.*RT\+Y +RIVAL/ : /E\+U +SELF.*E\+I +RIVAL/);
      assert.doesNotMatch(labels(owner), /SELF|E\+I|RT\+Y/);
      if (seat === 1 && !gamepad) assert.match(labels(seat, 1), /0\+4 +SELF.*0\+5 +RIVAL/);
      preview.self = null;
      assert.doesNotMatch(labels(), /SELF/);
      assert.match(labels(), /RIVAL/);
      rival.swapCD = 60;
      assert.doesNotMatch(labels(), /RIVAL/);
      rival.swapCD = 0;
      preview.rival = null;
      assert.match(labels(), /ESCAPE/);
      rival.energy = 4;
      assert.doesNotMatch(labels(), /ESCAPE/);
    }
  }
});

test('Crow flight leaves only Sasuke’s self swap available', () => {
  const { itachi, hud } = match(1, 2, false, () => ({ self: {}, rival: null }));
  itachi.flight = true;
  const labels = hud(0, 3, 0);
  assert.ok(!labels.includes('S+U'));
  assert.match(labels.join(' '), /E\+U +SELF/);
});

test('Only a planted kunai counts towards Minato’s combo escape', () => {
  const { b, itachi, rival, hud } = match(0);
  rival.set('hit');
  rival.stun = 10;
  b.anchors.push({ owner: itachi });
  const labels = () => hud(1, 3, 1);
  assert.ok(labels().includes('×0') && !labels().includes('ESCAPE'));
  b.anchors.push({ owner: rival });
  assert.ok(labels().includes('×1') && labels().includes('ESCAPE'));
});

test('Whis shows both players the next automatic counter without hiding his other defenses', () => {
  for (const owner of [0, 1]) {
    const { b, rival, hud } = match(owner, 1);
    const seat = 1 - owner;
    const labels = (viewer = seat, kind = 3) => hud(viewer, kind, seat).join(' ');
    b.instinctCounter = true;
    assert.match(labels(), /COUNTER +0\/7/);
    rival.instinctHits = 2;
    rival.set('hit');
    rival.stun = 10;
    rival.energy = 95;
    assert.match(labels(), /COUNTER +2\/7/);
    rival.instinctDown = true;
    for (const viewer of [seat, owner]) assert.match(labels(viewer), /COUNTER +2\/7/);
    assert.match(labels(), /REPRISE/);
    assert.doesNotMatch(labels(), /BARRIER/);
    b.chronos = false;
    b.balance318 = false;
    assert.match(labels(), /COUNTER +2\/5/);
    b.duelUpdate = false;
    assert.match(labels(), /COUNTER +2\/3/);
    assert.match(labels(owner), /COUNTER +2\/3/);
    assert.match(labels(seat, 1), /COUNTER +2\/3/);
    assert.match(labels(), /ESCAPE/);
    assert.match(labels(), /REWIND/);
    assert.match(labels(), /BARRIER/);
    rival.instinctHits = 4;
    assert.match(labels(), /COUNTER +NEXT/);
    assert.doesNotMatch(labels(), /4\/3/);
    b.duelUpdate = true;
    rival.instinctDown = false;
    assert.match(labels(), /COUNTER +4\/5/);
    rival.mindPause = 8;
    assert.doesNotMatch(labels(), /COUNTER/);
    rival.mindPause = 0;
    rival.tsuku = 120;
    assert.doesNotMatch(labels(), /COUNTER/);
    rival.tsuku = 0;
    rival.illusion = 60;
    assert.match(labels(), /GENJUTSU/);
    assert.match(labels(), /COUNTER +4\/5/);
    rival.set('riposte');
    assert.match(labels(), /COUNTER!/);
    b.instinctCounter = false;
    assert.doesNotMatch(labels(), /COUNTER/);
  }
});

test('Mirror shows the same countdown and real HP loss to both seats, then clears', () => {
  for (const owner of [0, 1]) {
    const { advance, hud, b, rival } = match(owner, 2);
    advance({ press: 'eyeCounter' }, 'jab');
    for (const viewer of [0, 1]) assert.ok(hud(viewer, 3, 1 - owner).includes('MIRROR  0.8s'));
    for (let i = 0; i < 12; i++) advance();
    assert.ok(rival.hp < 100 && !rival.stun);
    for (const viewer of [0, 1])
      assert.ok(hud(viewer, 3, 1 - owner).includes(Math.ceil(rival.hp) + ' HP'));
    for (let i = 0; i < 35; i++) advance();
    assert.equal(b.mirror, null);
    assert.doesNotMatch(hud(owner, 3, 1 - owner).join(' '), /MIRROR/);
  }
});
