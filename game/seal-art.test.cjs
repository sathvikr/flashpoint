'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const runtime = vm.createContext({
  Sound: { play() {} },
  document: { querySelector: () => ({ getContext: () => ({}) }) },
});
runtime.window = runtime;
for (const file of ['three.min', 'battle', 'paint', 'effects', 'arena']) {
  vm.runInContext(readFileSync(join(__dirname, file + '.js'), 'utf8'), runtime);
}
const { THREE, makeEffects3D, soloView } = runtime;
const Battle = vm.runInContext('Battle', runtime);

function stage(seat = 0, rival = 4) {
  const b = new Battle(3, seat ? rival : 0, 1, true, seat ? 0 : rival);
  b.intro = 0;
  b.localSeat = seat;
  b.time = 235;
  const scene = new THREE.Scene();
  const rigs = [];
  for (const f of b.p) {
    const root = new THREE.Group();
    root.visible = false;
    rigs[f.id] = { root };
  }
  const fx = makeEffects3D(scene, new THREE.PerspectiveCamera(), rigs);
  const m = b.p[seat],
    opponent = b.p[1 - seat];
  m.groundSeal = Object.freeze({ x: 286, z: -143, y: 0, born: b.time, seal: true });
  function draw(view = b) {
    fx.update(view, view.time);
    return scene.children.filter(
      (item) => item.visible && item.name === 'Flying Raijin ground seal',
    );
  }
  return { b, m, opponent, draw };
}

test('the stamp persists independently of weapons and replays the same landing flash after rollback', () => {
  for (const seat of [0, 1]) {
    const { b, m, draw } = stage(seat);
    const [seal] = draw();
    assert.ok(seal.material.depthTest && !seal.material.depthWrite);
    assert.equal(seal.position.x, 2);
    assert.equal(seal.position.z, -1);
    assert.equal(seal.material.uniforms.stamp.value, 1);
    const open = seal.scale.x;
    b.time += 2400;
    m.x = -750;
    m.z = 41;
    assert.equal(draw()[0], seal);
    assert.equal(seal.position.x, 2);
    assert.equal(seal.position.z, -1);
    assert.equal(seal.material.uniforms.stamp.value, 0);
    assert.ok(seal.scale.x < open);
    b.time = m.groundSeal.born;
    draw();
    assert.equal(seal.scale.x, open);
    assert.equal(b.anchors.length, 0);
    delete m.groundSeal;
    assert.equal(draw().length, 0);
  }
});

test('solo Kamui leaves the seal visible only to the fighter on the outside', () => {
  for (const seat of [0, 1]) {
    const { b, opponent, draw } = stage(seat);
    opponent.riftAxis = { x: 1, z: 0, face: opponent.side };
    opponent.riftEscape = 240;
    assert.equal(draw(soloView(b, opponent, seat, true)).length, 1);
    assert.equal(draw(soloView(b, opponent, 1 - seat, true)).length, 0);
    assert.equal(draw(soloView(b, opponent, seat, true)).length, 1);
  }
});

test('mirror copies never duplicate a seal and a private Tsukuyomi view hides the arena mark', () => {
  const { b, m, opponent, draw } = stage(0, 3);
  b.castMirror(opponent, m);
  assert.equal(draw().length, 1);
  b.mirror = null;
  b.fx = [];
  m.tsuku = 90;
  assert.equal(draw().length, 0);
  b.localSeat = 1;
  assert.equal(draw().length, 1);
  b.ending = 1;
  assert.equal(draw().length, 0);
});

test('a seal in shared Kamui does not replace or overlay the original arena stamp', () => {
  const { b, opponent, m, draw } = stage();
  const [seal] = draw();
  b.shiftRealm(opponent, m, true);
  assert.equal(draw().length, 0);
  b.tick([{ walk: true, press: 'step', depth: 1 }, {}]);
  assert.ok(m.groundSeal);
  const [inside] = draw();
  assert.equal(inside, seal);
  assert.equal(inside.position.x, m.groundSeal.x / 143);
  assert.notEqual(inside.position.x, 2);
  b.shiftRealm(opponent, m, false);
  assert.equal(draw()[0].position.x, 2);
});
