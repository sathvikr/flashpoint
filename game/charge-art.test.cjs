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

test('the second charge tap immediately surges twice, even at full meter after release', () => {
  for (const id of [0, 2, 3, 4, 5]) {
    const { b, rigs, scene, draw, visible } = stage(id);
    for (const f of b.p) {
      f.set('charge');
      f.t = 14;
    }
    draw();
    const normal = visible('Charge plume').map((p) => p.scale.y);
    const normalFloor = visible('Charge footprint').map((p) => p.scale.x);
    const surge = (age, mode) => {
      for (const f of b.p) {
        f.set(mode);
        f.energy = 100;
        f.chargeReady = age;
        f.y = mode === 'jump' ? 89 : 0;
        rigs[f.id].root.position.set(age / 5, f.y / 143, f.side * 1.2);
      }
      b.time = age;
      draw();
      const flames = visible('Charge plume');
      assert.equal(flames.length, 2);
      for (const [i, flame] of flames.entries()) {
        assert.ok(flame.position.equals(rigs[b.p[i].id].root.position));
        assert.equal(flame.material.uniforms.divine.value, i === 1);
        assert.ok(flame.material.uniforms.heat.value >= 1);
        assert.ok(flame.scale.y > normal[i] * 1.1);
      }
      return flames.map((p) => p.scale.y);
    };
    const first = surge(1, 'charge');
    for (const [i, floor] of visible('Charge footprint').entries())
      assert.ok(floor.scale.x > normalFloor[i] * 1.25);
    const allocated = scene.children.length;
    const between = surge(4, 'idle');
    const second = surge(7, 'run');
    for (const i of [0, 1]) {
      assert.ok(first[i] > between[i] && second[i] > between[i]);
    }
    surge(19, 'jump');
    assert.equal(visible('Charge footprint').length, 0);
    assert.equal(scene.children.length, allocated);
    rigs[id].root.visible = false;
    delete b.p[1].chargeReady;
    draw();
    assert.equal(visible('Charge plume').length, 0);
  }
});

test('an immediate M M K adds a short launch burst to a moving fighter or Minato’s flash', () => {
  for (const id of [0, 2]) {
    const { b, rigs, scene, draw } = stage(id);
    const f = b.p[0];
    f.set('dash');
    const flash = !id && b.effect('flashDash', f.x, 125, 1, '#fff', 1, 16, f.z);
    const strokes = scene.children.find((m) => m.geometry?.attributes.color);
    const count = (t, charged) => {
      b.time = f.t = t;
      if (flash) {
        flash.t = t;
        flash.chakraRush = charged;
        rigs[0].root.visible = !f.flashStep;
      }
      f.chakraRush = charged ? 1 : undefined;
      draw();
      return strokes.geometry.drawRange.count;
    };
    assert.ok(count(2, true) > count(2, false));
    assert.equal(count(15, true), count(15, false));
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

test('a charged retreat leaves a continuous fading ribbon through the actual turns', () => {
  for (const id of [0, 5]) {
    const { b, scene, rigs, draw } = stage(id);
    const f = b.p[0];
    f.x = 640;
    b.p[1].x = 900;
    const path = [];
    const strokes = scene.children.find((m) => m.geometry?.attributes.color);
    for (let t = 0; t < 60; t++) {
      b.tick([{ press: t ? '' : 'chakraRetreat', dir: 0, walk: true }, { dir: 0 }]);
      rigs[id].root.position.set(f.x, f.y, f.z).divideScalar(143);
      rigs[id].root.visible = !f.flashStep;
      if (f.mode === 'dash') path.push([f.x, f.z]);
      const wake = b.fx.find((e) => e.zigzag);
      if (t < 14) {
        assert.ok(wake);
        assert.deepEqual(
          Array.from(wake.path, (v) => [v.x, v.z]),
          path,
        );
        draw();
        const vertices = () => (strokes.visible ? strokes.geometry.drawRange.count : 0);
        const visible = vertices();
        b.fx = b.fx.filter((e) => e !== wake);
        draw();
        if (t >= 2) assert.ok(visible > vertices(), 'missing trail for ' + id + ' at ' + t);
        b.fx.push(wake);
      }
    }
    assert.ok(path.length > 18);
    assert.ok(!b.fx.some((e) => e.zigzag));
  }
});
