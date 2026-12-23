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
const { THREE, makeEffects3D } = runtime;
const { Battle, colors } = vm.runInContext('({ Battle, colors })', runtime);
function stage(id) {
  const b = new Battle(3, id, 1, true, 0);
  b.intro = 0;
  b.netSeed = 331;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(1, 2, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [];
  for (const f of b.p) {
    const root = new THREE.Group();
    root.position.x = f.x / 143;
    const head = new THREE.Group();
    head.position.y = 1.75;
    root.add(head);
    root.updateMatrixWorld();
    rigs[f.id] = { root, bones: { head } };
  }
  const fx = makeEffects3D(scene, camera, rigs);
  const draw = () => fx.update(b, b.time);
  const visible = (name) => scene.children.filter((m) => m.name === name && m.visible);
  return { b, draw, visible, scene };
}

test('Vortex Fireball trails its actual 3D velocity and never leaves a plume without a hit', () => {
  const { b, draw, visible } = stage(4);
  const cast = { type: 'vortex', x: 220, y: 170, z: 95, vx: -6, vy: 2, vz: 7, age: 9 };
  b.shots.push(cast);
  draw();
  const [fire] = visible('Rolling fireball');
  assert.ok(fire);
  assert.ok(fire.position.equals(new THREE.Vector3(220, 170, 95).divideScalar(143)));
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(fire.quaternion);
  assert.ok(axis.dot(new THREE.Vector3(-6, 2, 7).normalize()) > 0.999);
  assert.ok(fire.material.uniforms.tail.value > 1);
  b.shots.length = 0;
  draw();
  assert.equal(visible('Rolling fireball').length, 0);
  assert.equal(visible('Flame column').length, 0);
});

test('air and ground fire finishers expand at contact and clear, including after rollback', () => {
  for (const id of [2, 3]) {
    const { b, draw, visible, scene } = stage(id);
    const event = b.effect('fireballBurst', 330, id === 2 ? 222 : 100, 1, colors[id], 1, 27, 150);
    const at = (age) => {
      b.time = event.t = age;
      draw();
      return visible('Flame column')[0];
    };
    const column = at(1);
    assert.ok(column);
    const start = column.scale.y;
    assert.equal(column.position.x, 330 / 143);
    assert.equal(column.position.z, 150 / 143);
    at(9);
    assert.ok(column.scale.y > start * 1.6);
    const full = column.scale.clone();
    const phase = column.material.uniforms.phase.value;
    const drawCount = scene.children.length;
    at(13);
    assert.notEqual(column.material.uniforms.phase.value, phase);
    at(19);
    assert.equal(at(27), undefined);
    assert.equal(at(9), column);
    assert.ok(column.scale.equals(full));
    assert.equal(column.material.uniforms.phase.value, phase);
    assert.equal(scene.children.length, drawCount);
    assert.equal(b.zones.length, 0);
  }
});
