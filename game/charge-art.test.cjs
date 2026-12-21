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
const Battle = vm.runInContext('Battle', runtime);

function stage(id = 0) {
  const b = new Battle(3, id, 1, true, 1);
  b.intro = 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(1, 2, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [];
  for (const f of b.p) {
    const root = new THREE.Group();
    const chest = new THREE.Group();
    chest.position.y = 1.19;
    root.add(chest);
    rigs[f.id] = { root, bones: { chest } };
  }
  const fx = makeEffects3D(scene, camera, rigs);
  const draw = () => fx.update(b, b.time);
  const visible = (name) => scene.children.filter((m) => m.name === name && m.visible);
  return { b, rigs, scene, draw, visible };
}

test('chakra and Ki envelop moving fighters, wind up, then clear on hide or release', () => {
  for (const id of [0, 2, 3, 4]) {
    const { b, rigs, scene, draw, visible } = stage(id);
    for (const f of b.p) f.set('charge');
    draw();
    const [a, w] = visible('Charge plume');
    const [floor, glow] = visible('Charge footprint');
    assert.equal(a.material.uniforms.divine.value, false);
    assert.equal(w.material.uniforms.divine.value, true);
    assert.notEqual(
      floor.material.uniforms.tint.value.getHex(),
      glow.material.uniforms.tint.value.getHex(),
    );
    assert.ok(a.material.uniforms.heat.value < 0.1);
    const allocated = scene.children.length;
    for (const t of [12, 29, 84, 120]) {
      b.time = t;
      for (const f of b.p) {
        f.t = t;
        rigs[f.id].root.position.set(f.side * 1.2, 0, t / 60);
      }
      draw();
      assert.ok(a.position.equals(rigs[id].root.position));
      assert.ok(w.position.equals(rigs[1].root.position));
      assert.equal(floor.position.x, a.position.x);
      assert.equal(glow.position.z, w.position.z);
      assert.equal(a.material.uniforms.heat.value, 1);
      assert.ok(a.scale.y > 2 && w.scale.y > a.scale.y);
      assert.equal(scene.children.length, allocated);
    }
    b.p[0].set('run');
    rigs[1].root.visible = false;
    draw();
    assert.equal(visible('Charge plume').length, 0);
    assert.equal(visible('Charge footprint').length, 0);
  }
});

test('the same shield covers the dash and the stationary guard', () => {
  for (const id of [0, 2]) {
    const { b, rigs, scene, draw } = stage(id);
    const f = b.p[0];
    f.set('guard');
    draw();
    const shell = scene.children.find((m) => m.visible && m.geometry?.type === 'SphereGeometry');
    assert.ok(shell);
    f.set('guardDash');
    rigs[id].root.position.x += 0.7;
    draw();
    assert.ok(shell.visible);
    assert.equal(shell.position.x, rigs[id].root.position.x);
    f.set('run');
    draw();
    assert.equal(shell.visible, false);
  }
});

test('Minato’s grab blade leaves the hand, tracks the caught chest until the blink, or flies past', () => {
  const { b, rigs, draw, visible } = stage();
  const [f, rival] = b.p;
  const kunai = (rigs[0].kunai = new THREE.Group());
  kunai.name = 'Thunder kunai';
  kunai.position.set(0.57, 1.28, 0);
  rigs[0].root.add(kunai);
  rigs[1].root.position.x = 1.93;
  const at = (t) => {
    f.t = b.time = t;
    draw();
    return visible(kunai.name)[0];
  };
  f.set('grab');
  assert.equal(at(5), undefined);
  assert.ok(at(6).position.equals(kunai.position));
  const flight = at(8).position.x;
  assert.ok(flight > kunai.position.x && flight < rigs[1].root.position.x);
  f.set('throw');
  rival.set('caught');
  const height = at(0).position.y;
  rigs[1].bones.chest.position.y += 0.12;
  assert.ok(Math.abs(at(17).position.y - height - 0.12) < 1e-5);
  assert.equal(at(18), undefined);
  f.set('grab');
  rival.set('idle');
  rigs[1].root.position.x = 7;
  assert.ok(at(15).position.x > at(10).position.x);
  assert.equal(at(18), undefined);
  assert.equal(b.shots.length + b.anchors.length, 0);
});
