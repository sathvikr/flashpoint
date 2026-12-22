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
for (const name of ['three.min', 'battle', 'paint', 'rig', 'heads', 'motion', 'effects', 'arena']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
}
const { THREE, makeFighter3D, poseFighter, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);
const V = THREE.Vector3;

function stage(id) {
  const b = new Battle(3, id, 1, true, 0);
  b.intro = 0;
  b.sixPaths = true;
  const [f, rival] = b.p;
  rival.x = rival.z = f.z = 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 2, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [];
  for (const actor of b.p) rigs[actor.id] = makeFighter3D(actor.id);
  const fx = makeEffects3D(scene, camera, rigs);
  const strokes = scene.children.find((m) => m.geometry?.attributes.color);
  function draw(mode, t, gap, height = 0) {
    f.set(mode);
    rival.set(mode === 'throw' ? 'caught' : 'idle');
    rival.thrower = id;
    f.t = rival.t = t;
    f.x = -gap;
    rival.y = height;
    b.orient();
    f.face = b.direction(f, rival);
    rival.face = -f.face;
    f.throwCrossed = rival.throwCrossed = gap < 0;
    for (const actor of b.p) {
      const rig = rigs[actor.id];
      rig.root.position.set(actor.x, actor.y, actor.z).divideScalar(143);
      rig.root.visible = !(actor === f && mode === 'throw' && id === 3 && t >= 10 && t <= 25);
      poseFighter(rig, actor, b, b.time, 1, true);
    }
    fx.update(b, b.time + 0.25);
    if (!strokes.visible) return [];
    const attr = strokes.geometry.attributes.position;
    const xyz = attr.array.slice(0, attr.updateRanges[0].count);
    assert.ok(xyz.every(Number.isFinite));
    return xyz;
  }
  return { b, scene, draw, rig: rigs[id], rival: rigs[0] };
}

test('Universal Pull follows Madara’s left hand, reaches the victim and bursts on release', () => {
  const { b, draw, scene, rig } = stage(5);
  const windup = draw('grab', 8, 615);
  const core = scene.getObjectByName('Gravity core');
  assert.ok(core.visible);
  const cone = draw('throw', 4, 557);
  assert.ok(cone.length > windup.length);
  assert.ok(core.position.distanceTo(rig.bones.handL.getWorldPosition(new V())) < 0.2);
  assert.ok(Math.max(...cone.filter((v, i) => i % 3 === 0)) > -0.3);
  const hold = draw('throw', 32, 150, 30);
  const burst = draw('throw', 40, 150, 30);
  assert.ok(burst.length > hold.length);
  b.sixPaths = false;
  draw('throw', 8, 350);
  assert.ok(!core.visible);
});

test('Itachi’s birds encircle the target continuously across the hidden side switch', () => {
  const { b, draw } = stage(3);
  const feathers = draw('grab', 8, 155);
  const before = draw('throw', 17, 144);
  const after = draw('throw', 18, -144);
  assert.ok(before.length > feathers.length * 2);
  assert.equal(after.length, before.length);
  const depth = after.filter((v, i) => i % 3 === 2);
  assert.ok(Math.min(...depth) < -0.6 && Math.max(...depth) > 0.6);
  // Loose feathers at the end of the batch respawn as they fade out.
  const birds = after.slice(0, -feathers.length);
  assert.ok(birds.every((v, i) => Math.abs(v - before[i]) < 0.7));
  assert.ok(draw('throw', 42, -144).length < after.length);
  b.sixPaths = false;
  assert.equal(draw('throw', 17, 144).length, 0);
});

test('Obito’s chain extends from his right wrist and wraps the raised torso only on contact', () => {
  const { b, draw, scene, rig, rival } = stage(4);
  draw('grab', 9, 580);
  const links = scene.getObjectByName('Binding links');
  const link = (j) => {
    const m = new THREE.Matrix4();
    links.getMatrixAt(j, m);
    assert.ok(m.elements.every(Number.isFinite));
    return new V().setFromMatrixPosition(m);
  };
  assert.ok(links.visible);
  assert.ok(link(links.count - 1).x < -1);
  draw('grab', 24, 580);
  assert.ok(!links.visible);
  draw('throw', 25, 165, 114);
  assert.ok(links.visible && links.count > 45);
  assert.ok(link(0).distanceTo(rig.bones.handR.getWorldPosition(new V())) < 0.1);
  const chest = rival.bones.chest.getWorldPosition(new V());
  const wrap = Array.from({ length: 43 }, (_, j) => link(links.count - j - 1).sub(chest));
  assert.ok(wrap.every((p) => p.length() < 0.5));
  assert.ok(wrap.some((p) => p.z > 0.2) && wrap.some((p) => p.z < -0.2));
  draw('throw', 44, 165);
  assert.ok(links.count < 20);
  b.sixPaths = false;
  draw('throw', 25, 165, 114);
  assert.ok(!links.visible);
});
