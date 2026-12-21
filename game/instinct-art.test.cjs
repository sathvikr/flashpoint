'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ getContext: () => brush });
const runtime = vm.createContext({
  Path2D: class {},
  Sound: { play() {} },
  document: { createElement: canvas, querySelector: canvas },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'paint', 'rig', 'motion', 'effects', 'arena']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const { THREE, makeFighter3D, poseFighter, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);

test('Whis slips both ways and opens his palm on contact before a buffered jab', () => {
  const rig = makeFighter3D(1);
  rig.root.scale.setScalar(1.08);
  for (const side of [-1, 1]) {
    const b = new Battle(1, 1, 1, true, 0);
    b.intro = 0;
    const [w, foe] = b.p;
    w.x = -63;
    foe.x = 63;
    const local = (bone) => rig.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    const hand = [],
      head = [];
    w.set('riposte');
    w.dodgeSide = side;
    const contact = w.contactTick;
    for (let t = 0; t <= 11; t++) {
      if (t === 10) w.set('jab');
      w.t = t < 10 ? t : t - 10;
      w.z = side * Math.min(t, contact) * 8;
      w.dodge = 14 - t;
      b.orient();
      b.time = t;
      rig.root.position.set(w.x, w.y, w.z).divideScalar(143);
      poseFighter(rig, w, b, t, 1, !t);
      hand.push(local(rig.bones.handR));
      head.push(local(rig.bones.head));
    }
    assert.ok(head[2].y < head[0].y - 0.08);
    assert.ok(head[2].x * side < -0.09);
    assert.ok(hand[contact].z > hand[2].z + 0.42);
    assert.ok(hand[contact].z > hand[10].z + 0.18);
    assert.ok(hand[9].distanceTo(hand[10]) < 0.3);
  }
});

test('A distant air counter reaches an aerial target on its damage tick and then fades out', () => {
  const b = new Battle(1, 1, 1, true, 0);
  b.intro = 0;
  const [w, foe] = b.p;
  const rig = makeFighter3D(1);
  const target = new THREE.Group();
  target.visible = false;
  foe.y = 179;
  target.position.set(foe.x, foe.y, foe.z).divideScalar(143);
  rig.root.position.set(w.x, w.y, w.z).divideScalar(143);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const fx = makeEffects3D(scene, camera, [{ root: target }, rig]);
  const wake = scene.children.find((m) => m.geometry?.attributes.color);
  w.set('riposte');
  for (let t = 0; t <= 11; t++) {
    w.t = b.time = t;
    poseFighter(rig, w, b, t, 1, t === 0);
    fx.update(b, t);
    if (t === w.contactTick - 1 || t === w.contactTick) {
      assert.equal(wake.visible, true);
      const attr = wake.geometry.attributes.position;
      const count = attr.updateRanges[0].count / 3;
      let maxX = -Infinity,
        maxY = -Infinity;
      for (let i = 0; i < count; i++) {
        maxX = Math.max(maxX, attr.getX(i));
        maxY = Math.max(maxY, attr.getY(i));
      }
      if (t < w.contactTick) assert.ok(maxX < target.position.x - 0.28);
      else {
        assert.ok(maxX >= target.position.x);
        assert.ok(maxY > target.position.y + 1);
      }
    }
  }
  assert.equal(wake.visible, false);

  // The actual contact spark must reach the same chest as the wave.
  w.t = b.time = w.contactTick;
  poseFighter(rig, w, b, b.time, 1, true);
  b.strike(w, foe, w.move, w.mode);
  fx.update(b, b.time);
  assert.ok(fx.spark.intensity > 0);
  assert.ok(Math.abs(fx.spark.position.x - target.position.x) < 0.3);
  assert.ok(fx.spark.position.y > target.position.y + 1);
});
