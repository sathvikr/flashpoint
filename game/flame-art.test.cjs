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
const { Battle, fieldRadius } = vm.runInContext('({ Battle, fieldRadius })', runtime);

function stage() {
  const b = new Battle(3, 2, 1, true, 3);
  b.intro = 0;
  b.netSeed = 331;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 1, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [];
  for (const f of b.p) {
    const root = new THREE.Group();
    root.visible = false;
    rigs[f.id] = { root };
  }
  const fx = makeEffects3D(scene, camera, rigs);
  const draw = (time) => {
    b.time = Math.floor(time);
    fx.update(b, time);
    return scene.getObjectByName('Amaterasu');
  };
  return { b, draw, scene };
}

function inspect(ink) {
  const {
    attributes: { position, ink: pen },
    index,
    drawRange,
  } = ink.geometry;
  const count = position.updateRanges[0].count / 3;
  assert.ok(count < position.count);
  const vertices = position.array.slice(0, count * 3);
  assert.ok(vertices.every(Number.isFinite));
  assert.equal(pen.updateRanges[0].count, count * 4);
  assert.equal(index.updateRanges[0].count, drawRange.count);
  for (let i = 0; i < drawRange.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 2);
    assert.ok(a < b && b < count);
    assert.ok(pen.getY(a) < pen.getY(b), 'an index bridged separate flame tips');
  }
  const box = new THREE.Box3().setFromArray(vertices);
  return { vertices, box };
}

test('Sasuke’s fire has a fixed footprint, moving tips and no lingering geometry after removal', () => {
  const { b, draw, scene } = stage();
  b.blackFire({ x: 286, z: -143 });
  const zone = b.zones[0];
  zone.age = 55;
  const before = JSON.stringify(zone);
  const ink = draw(55);
  const { vertices, box } = inspect(ink);
  const pool = scene.getObjectByName('Amaterasu field');
  assert.equal(pool.scale.x, fieldRadius / 143);
  assert.equal(pool.position.x, 2);
  assert.equal(pool.position.z, -1);
  assert.ok(box.min.x < 1.4 && box.max.x > 2.6 && box.max.y > 0.7);
  assert.notDeepEqual(inspect(draw(55.5)).vertices, vertices);
  assert.deepEqual(inspect(draw(55)).vertices, vertices);
  assert.equal(JSON.stringify(zone), before);
  b.zones.length = 0;
  draw(56);
  assert.equal(ink.visible, false);
  assert.equal(ink.geometry.drawRange.count, 0);
  assert.equal(pool.visible, false);
});

test('Itachi’s black flames taper behind the shot in either direction and along the camera', () => {
  const { b, draw } = stage();
  for (const [vx, vz] of [
    [26, 0],
    [-26, 0],
    [0, 26],
    [0, -26],
  ]) {
    const shot = { id: 3, mode: 'blackfire', x: 0, y: 143, z: 0, vx, vz, vy: 0, age: 17 };
    b.shots = [shot];
    const { box } = inspect(draw(18));
    const along = vx ? 'x' : 'z';
    assert.ok((vx + vz > 0 ? -box.min[along] : box.max[along]) > 2.8);
    assert.ok((vx + vz > 0 ? box.max[along] : -box.min[along]) < 0.95);
  }
  b.shots = [];
  assert.equal(draw(20).visible, false);
});

test('Amaterasu bursts peel outward, replay on rollback, and share one batch under overlapping casts', () => {
  const { b, draw, scene } = stage();
  const hit = b.effect('blazeBurst', 0, 106, 1, '#000', 1, 29, 0);
  const at = (age) => {
    hit.t = age;
    return inspect(draw(age));
  };
  const start = at(1);
  const full = at(13);
  assert.ok(full.box.max.x > start.box.max.x + 0.4);
  assert.deepEqual(at(1).vertices, start.vertices);
  b.blackFire({ x: 0, z: 0 });
  b.blackFire({ x: 240, z: 100 }, 3);
  b.blackFire({ x: 200, z: 240, illusory: true }, 3);
  for (const zone of b.zones) zone.age = 8;
  const combined = at(13);
  assert.ok(combined.box.max.x > 2);
  assert.equal(scene.children.filter((m) => m.name === 'Amaterasu' && m.visible).length, 1);
  b.zones = [];
  hit.t = 29;
  assert.equal(draw(29).visible, false);
});
