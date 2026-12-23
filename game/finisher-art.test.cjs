'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const brush = new Proxy({}, { get: () => () => brush });
const runtime = vm.createContext({
  Sound: { play() {} },
  document: { querySelector: () => ({ getContext: () => brush }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'paint', 'effects', 'arena'])
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime);
const { THREE: T, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);

function makeRig() {
  const root = new T.Group(), chest = new T.Group(), handR = new T.Group();
  root.add(chest, handR);
  chest.position.y = 1.2;
  handR.position.y = 1.3;
  return { root, bones: { handR, chest }, staff: handR, sword: handR };
}

test('Six distinct finisher effects lock to the staged chest and clear before combat resumes', () => {
  const rigs = Array.from({ length: 6 }, makeRig);
  const orbs = rigs[5].orbs = new T.Group();
  const geometry = new T.SphereGeometry(0.071);
  for (let i = 0; i < 6; i++) orbs.add(new T.Mesh(geometry));
  rigs[5].root.add(orbs);
  const camera = new T.PerspectiveCamera(43, 16 / 9, 0.01, 40);
  camera.position.set(2, 2, 5);
  camera.lookAt(0, 1.3, 0);
  camera.updateMatrixWorld();
  const scene = new T.Scene(), fx = makeEffects3D(scene, camera, rigs);
  const strips = scene.children.find((m) => m.geometry?.attributes.color);
  const signatures = new Set();
  for (let attacker = 0; attacker < 6; attacker++) {
    const target = (attacker + 1) % 6;
    const b = new Battle(1, attacker, 1, true, target);
    const victim = rigs[target].root;
    victim.position.set(-0.6, 0.25, 0.8);
    victim.updateMatrixWorld();
    const signature = [];
    for (const age of [1, 10.5, 18.25, 22, 24.75, 33, 42]) {
      b.finale = Object.freeze({ attacker, target, x: -0.6, z: 0.8, age, duration: 44, route: 'up' });
      fx.update(b, 100);
      fx.overlay(b, 100);
      if (attacker === 5) {
        const visible = scene.children.filter((m) => m.visible && m.geometry === geometry);
        assert.equal(visible.length, age >= 22 && age <= 32 ? 0 : 6);
      }
      if (age === 22) {
        const expected = new T.Vector3(-0.6 * 0.82, 1.57, 0.8 * 0.82);
        assert.ok(fx.spark.position.distanceTo(expected) < 1e-6);
        assert.ok(fx.spark.intensity > 2);
      }
      assert.ok(strips.visible);
      signature.push(strips.geometry.drawRange.count);
      for (const mesh of scene.children.filter((m) => m.visible)) {
        for (const attr of Object.values(mesh.geometry?.attributes || {})) {
          for (const { start, count } of attr.updateRanges) {
            assert.ok(attr.array.subarray(start, start + count).every(Number.isFinite));
          }
        }
      }
    }
    signatures.add(signature.join(','));
    delete b.finale;
    fx.update(b, 100);
    assert.equal(fx.spark.intensity, 0);
    assert.equal(scene.children.some((m) => m.isMesh && m.visible), false);
  }
  assert.equal(signatures.size, 6);
});
