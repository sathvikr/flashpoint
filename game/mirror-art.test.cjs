'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Exercise the live staging and camera, replacing only the display and scenery.
const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ getContext: () => brush, before() {}, setAttribute() {} });
const runtime = vm.createContext({
  Path2D: class {},
  Sound: { play() {} },
  document: { createElement: canvas, querySelector: canvas },
  flashpointWidth: 1280,
  makeComposite: () => () => {},
  makeWorld3D: () => () => {},
  addEventListener() {},
});
runtime.window = runtime;
for (const name of [
  'three.min',
  'battle',
  'paint',
  'rig',
  'heads',
  'motion',
  'direction',
  'susanoo',
  'effects',
  'lighting',
  'arena',
]) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
runtime.THREE.WebGLRenderer = class {
  constructor({ canvas }) {
    this.domElement = canvas;
    this.shadowMap = {};
  }
  setSize() {}
};
const { Battle, Actor, Stage } = vm.runInContext('({Battle, Actor, Stage})', runtime);
const { Vector3 } = runtime.THREE;

for (const [id, move] of [
  [0, 'tag'],
  [1, 'cross'],
  [2, 'heavy'],
  [4, 'heavy'],
]) {
  test('Mirror stages both bodies independently for fighter ' + id + ' in both views', () => {
    const b = new Battle(3, id, 1, true, 3);
    b.time = 210;
    b.intro = 0;
    const [target, caster] = b.p;
    target.x = -130;
    caster.x = 220;
    caster.z = -165;
    b.orient();
    const copy = new Actor(id, 24, -1);
    copy.set('hit');
    copy.flash = 5;
    copy.t = 2;
    copy.reaction = { attacker: id, attack: move, x: 1, z: 0 };
    target.set(move);
    target.t = target.contactTick;
    b.mirror = { target, caster, copy, left: 28, axis: { x: 1, z: 0 } };
    const saved = JSON.stringify(b.mirror);
    for (const seat of [0, 1]) {
      b.localSeat = seat;
      Stage.draw(b);
      const { rigs, camera } = Stage.view;
      const reflection = rigs.mirror;
      assert.ok(reflection.root.visible && rigs[id].root.visible);
      assert.equal(rigs[3].root.visible, seat === 1);
      assert.equal(rigs[3].shadow.visible, seat === 1);
      if (seat === 0) assert.ok(rigs[3].contact.every(({ spot }) => !spot.visible));
      assert.ok(!rigs.extra.root.visible);
      assert.notEqual(reflection.bones.head, rigs[id].bones.head);
      if (id !== 4)
        assert.notEqual(
          reflection.head.getObjectByName('Face').material,
          rigs[id].head.getObjectByName('Face').material,
        );
      assert.ok(reflection.doubleRim.value > 0);
      assert.equal(rigs[id].doubleRim, undefined);
      assert.ok(Math.abs(reflection.root.position.x - copy.x / 143) < 1e-5);
      for (const r of [rigs[3], rigs[id], reflection].filter((r) => r.root.visible)) {
        const head = r.bones.head.getWorldPosition(new Vector3()).project(camera);
        assert.ok(Math.abs(head.x) < 1 && Math.abs(head.y) < 1);
      }
    }
    assert.equal(JSON.stringify(b.mirror), saved);
    const reflection = Stage.view.rigs.mirror;
    // A correction replaces the snapshot actor, not its skeleton.
    b.mirror.copy = new Actor(id, 12, -1);
    b.time++;
    Stage.draw(b);
    assert.equal(Stage.view.rigs.mirror, reflection);
    assert.ok(Math.abs(reflection.root.position.x - 12 / 143) < 1e-5);
    b.localSeat = 0;
    Stage.draw(b);
    assert.ok(!Stage.view.rigs[3].root.visible);
    b.mirror = null;
    Stage.draw(b);
    assert.ok(Stage.view.rigs[3].root.visible && Stage.view.rigs[3].shadow.visible);
    assert.equal(Stage.view.rigs.mirror, null);
    assert.ok(!reflection.root.visible && !reflection.shadow.visible);
    assert.ok(reflection.contact.every(({ spot }) => !spot.visible));
  });
}

test('A visible W+U target never exposes Itachi’s hidden E body to the attacker', () => {
  const b = new Battle(3, 3, 1, true, 0);
  b.intro = 0;
  b.time = 210;
  const [caster, target] = b.p;
  caster.x = -66;
  target.x = 66;
  b.orient();
  b.castMirror(caster, target);
  b.conceal(caster);
  caster.veil.x -= 185;
  for (const seat of [1, 0, 1]) {
    b.localSeat = seat;
    Stage.draw(b, 0.5);
    const { rigs } = Stage.view;
    assert.equal(rigs.extra.root.visible, seat === 0);
    assert.ok(rigs[0].root.visible && rigs.mirror.root.visible);
    assert.equal(rigs[3].root.visible, seat === 0);
  }
  const reflection = Stage.view.rigs.mirror;
  b.endMirror();
  Stage.draw(b);
  assert.equal(reflection.root.visible, false);
  assert.equal(Stage.view.rigs.extra.root.visible, false);
  assert.equal(Stage.view.rigs[3].root.visible, true);
});

test('CPU matches, online seats and couch play hide Itachi and his combo clone on the victim’s screen', () => {
  for (const [kind, seat, casterSeat, concealed] of [
    [0, 0, 1, true],
    [0, 0, 0, false],
    [1, 0, 0, true],
    [1, 0, 1, true],
    [2, 0, 0, false],
    [3, 0, 1, true],
    [3, 1, 0, true],
    [3, 1, 1, false],
    [3, 0, 0, false],
  ]) {
    const b = new Battle(kind, casterSeat ? 2 : 3, 1, true, casterSeat ? 3 : 2);
    b.localSeat = seat;
    b.intro = 0;
    b.time = 245;
    const caster = b.p[casterSeat],
      target = b.p[1 - casterSeat];
    b.castMirror(caster, target);
    caster.set('chain');
    caster.route = 'neutral';
    caster.stage = 0;
    Stage.draw(b);
    const { rigs } = Stage.view;
    assert.ok(rigs[2].root.visible && rigs.mirror.root.visible);
    for (const rig of [rigs[3], rigs.extra]) {
      assert.equal(rig.root.visible, !concealed);
      assert.equal(rig.shadow.visible, !concealed);
      if (concealed) assert.ok(rig.contact.every(({ spot }) => !spot.visible));
    }
    b.endMirror();
    Stage.draw(b);
    assert.ok(rigs[3].root.visible && rigs.extra.root.visible && !rigs.mirror);
  }
});

test('Sasuke cannot see through the mirror with Rinnegan or track the hidden body through the camera', () => {
  const composition = (x, z) => {
    const b = new Battle(3, 3, 1, true, 2);
    b.localSeat = 1;
    b.intro = 0;
    b.time = 336;
    const [caster, target] = b.p;
    caster.x = -155;
    target.x = 155;
    b.castMirror(caster, target);
    b.conceal(caster);
    caster.veil.x = x + 25;
    caster.lastX = caster.x = x;
    caster.lastZ = caster.z = z;
    b.orient();
    Stage.draw(b);
    const { rigs, camera } = Stage.view;
    assert.ok(!rigs[3].root.visible && !rigs.extra.root.visible);
    assert.ok(rigs.mirror.root.visible && rigs[2].root.visible);
    return [...camera.matrixWorld.elements, camera.fov];
  };
  const left = composition(-1080, 350),
    right = composition(1180, -600);
  assert.ok(left.every((n, i) => Math.abs(n - right[i]) < 1e-9));
});

test('The long-range counter separates the two heads in either online camera', () => {
  for (const seat of [0, 1]) {
    const b = new Battle(3, 0, 1, true, 3);
    b.localSeat = seat;
    b.intro = 0;
    b.time = 400;
    const [target, caster] = b.p;
    target.x = -1200;
    caster.x = 1200;
    Stage.draw(b);
    b.castMirror(caster, target);
    for (let i = 0; i < 5; i++) {
      b.time += 5;
      Stage.draw(b);
    }
    const { rigs, camera } = Stage.view;
    const project = (r) => r.bones.head.getWorldPosition(new Vector3()).project(camera).x;
    const gap = Math.abs(project(rigs[0]) - project(rigs.mirror));
    assert.ok(gap > 0.02, 'Overlapping heads for seat ' + seat);
  }
});
