'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
context.window = context;
for (const name of ['three.min', 'battle', 'susanoo'])
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), context);
const { THREE: T, makeSusanoo } = context;
const Battle = vm.runInContext('Battle', context);

function duel(id, seat = 0) {
  const b = new Battle(3, seat ? 0 : id, 1, true, seat ? id : 0);
  b.sixPaths = true;
  b.intro = 0;
  const f = b.p[seat],
    target = b.p[1 - seat];
  f.face = seat ? -1 : 1;
  const scene = new T.Scene();
  const rigs = [];
  for (const actor of b.p) rigs[actor.id] = { root: new T.Group() };
  const camera = new T.PerspectiveCamera();
  camera.position.set(1, 1.5, 5);
  const update = makeSusanoo(scene, rigs, camera);
  function draw(t, sub = 0) {
    f.t = target.t = t;
    b.time = 90 + t;
    update(b, b.time + sub);
    scene.updateMatrixWorld(true);
    return scene.children.find((c) => c.visible);
  }
  return { b, f, target, rigs, draw };
}

// Apply the actual skinning palette to each visible vertex in the depth batch.
function bounds(root, onlySword = false) {
  assert.ok(root, 'no guardian rendered');
  const { geometry, material } = root.children[0];
  const { position, jointTone } = geometry.attributes;
  const { start, count } = geometry.drawRange;
  const pose = material.uniforms.pose.value;
  const result = new T.Box3();
  const matrix = new T.Matrix4(),
    point = new T.Vector3();
  const end = Math.min(geometry.index.count, start + count);
  for (let i = start; i < end; i++) {
    const index = geometry.index.getX(i);
    if (onlySword && jointTone.getY(index) !== 7) continue;
    matrix.fromArray(pose, jointTone.getX(index) * 16);
    point.fromBufferAttribute(position, index).applyMatrix4(matrix).applyMatrix4(root.matrixWorld);
    result.expandByPoint(point);
  }
  assert.ok([...result.min.toArray(), ...result.max.toArray()].every(Number.isFinite));
  return result;
}

for (const seat of [0, 1]) {
  test('the skeletal grip follows the lifted victim and releases in seat ' + seat, () => {
    const { b, f, target, rigs, draw } = duel(2, seat);
    f.set('throw');
    target.set('caught');
    target.thrower = 2;
    const body = rigs[0].root;
    body.position.x = (f.face * 206) / 143;
    const chest = new T.Group();
    chest.position.y = 1.37;
    body.add(chest);
    rigs[0].bones = { chest };
    const low = bounds(draw(24));
    body.position.y = 0.55;
    const high = bounds(draw(24));
    assert.ok(high.max.y > low.max.y + 0.45);
    assert.ok(high.containsPoint(new T.Vector3(body.position.x, 1.6, 0)));
    assert.ok(high.min.z < -0.22 && high.max.z > 0.22);
    chest.position.y -= 0.12;
    assert.ok(bounds(draw(24)).max.y < high.max.y - 0.1, 'grip follows the chest in recoil');
    const tight = bounds(draw(39));
    assert.ok(tight.containsPoint(new T.Vector3(body.position.x, 1.6, 0)));
    assert.ok(tight.max.y < 2.48, 'mask or torso intruded on the grab');
    b.sixPaths = false;
    assert.equal(draw(24), undefined);
    b.sixPaths = true;
    f.set('idle');
    assert.equal(draw(46), undefined);
    f.set('susanoo');
    assert.ok(bounds(draw(20)).max.y > 3, 'regular guardian still appears');
  });

  test('Madara raises a full guardian and cleaves along the locked aim in seat ' + seat, () => {
    const { b, f, draw, rigs } = duel(5, seat);
    f.set('barrage');
    f.cleave = true;
    f.aim = { x: 0, z: 1 };
    const high = bounds(draw(16), true);
    assert.ok(high.max.y > 9);
    const mid = bounds(draw(20), true);
    assert.ok(bounds(draw(20, 0.5), true).max.y < mid.max.y, 'interpolated descent');
    b.stop = 1;
    assert.ok(bounds(draw(20, 0.5), true).equals(mid), 'hitstop freezes the sword');
    b.stop = 0;
    const root = draw(24);
    assert.ok(bounds(root).max.y > 6);
    const impact = bounds(root, true);
    assert.ok((seat ? -impact.min.z : impact.max.z) > 8);
    assert.ok(impact.min.y < 0.75);
    b.axis = { x: -1, z: 0 };
    assert.ok(bounds(draw(24), true).equals(impact), 'the blade must not retarget');
    const trail = root.children.find((child) => child.material.uniforms.pressure);
    const positions = trail.geometry.attributes.position.array.slice();
    assert.ok(trail.visible && positions.every(Number.isFinite));
    draw(42);
    assert.equal(trail.visible, false);
    assert.ok(bounds(draw(24), true).equals(impact), 'rollback must reproduce the same blade');
    assert.deepEqual(trail.geometry.attributes.position.array, positions);
    b.sixPaths = false;
    assert.equal(draw(24), undefined);
    b.sixPaths = true;
    rigs[5].root.visible = false;
    assert.equal(draw(24), undefined);
    rigs[5].root.visible = true;
    f.set('hit');
    assert.equal(draw(24), undefined);
  });
}
