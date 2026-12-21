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

function stage() {
  const b = new Battle(1, 2, 1, true, 0);
  b.intro = 0;
  b.gravityKit = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 3, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [0, 1, 2, 3].map(() => ({ root: new THREE.Group() }));
  for (const { root } of rigs) root.visible = false;
  rigs[0].kunai = new THREE.Group();
  rigs[0].kunai.name = 'Thunder kunai';
  const fx = makeEffects3D(scene, camera, rigs);
  const render = () => fx.update(b, b.time + 0.5);
  const visible = (name) => scene.children.filter((m) => m.name === name && m.visible);
  return { b, rigs, render, visible };
}

test('Universal Pull reaches the opponent on contact and retracts into the sword opener', () => {
  const { b, rigs, render, visible } = stage();
  const f = b.p[0];
  const rig = (rigs[2] = makeFighter3D(2));
  rig.root.position.set(f.x, f.y, f.z).divideScalar(143);
  const hands = [];
  for (let t = 0; t <= 23; t++) {
    if (t === 0) f.set('pull');
    if (t === 21) f.set('jab');
    b.time = t;
    f.t = t < 21 ? t : t - 21;
    f.connected = t >= 9 && t < 21;
    poseFighter(rig, f, b, t, 1, t === 0);
    render();
    const palm = rig.bones.handL.getWorldPosition(new THREE.Vector3());
    hands.push(rig.root.worldToLocal(palm));
    if (t === 9) assert.equal(visible('Gravity core').length, 1);
    if (t >= 21) assert.equal(visible('Gravity core').length, 0);
  }
  assert.ok(hands[9].z > hands[2].z + 0.25);
  assert.ok(hands[9].z > hands[18].z + 0.25);
  assert.ok(hands[20].distanceTo(hands[21]) < 0.12);
});

test('only the charged shuriken becomes a blue planted blade beside a kunai', () => {
  const { b, render, visible } = stage();
  const shot = { id: 2, shuriken: true, x: 0, y: 143, z: 0, vx: 16, vy: 0, vz: 0, age: 4 };
  b.shots = [shot, { ...shot, id: 3 }, { ...shot, shuriken: false }];
  render();
  const star = visible('Lightning shuriken')[0];
  assert.equal(visible('Lightning shuriken').length, 1);
  assert.equal(star.position.x, 8 / 143);
  b.shots = [];
  b.anchors = b.p.map((owner) => ({ owner, x: 0, z: 0, born: 0, life: 420 }));
  render();
  assert.equal(visible('Lightning shuriken').length, 1);
  assert.equal(visible('Thunder kunai').length, 1);
  assert.ok(star.position.y < 0.2);
  b.anchors = [];
  render();
  assert.equal(visible('Lightning shuriken').length, 0);
});

test('swap rings nest on shared targets, track flight and clear on release', () => {
  const { b, render, visible } = stage();
  const target = { x: 143, z: 0 };
  const preview = { self: target, rival: target };
  runtime.swapPreview = () => preview;
  render();
  const own = visible('Self swap')[0];
  const foe = visible('Rival swap')[0];
  assert.ok(own.position.equals(foe.position));
  assert.ok(own.scale.x < foe.scale.x);
  preview.rival = { x: -143, y: 143, z: 0, vx: 24, vy: 1, vz: 0 };
  render();
  assert.equal(own.position.x, 1);
  assert.equal(foe.position.x, -131 / 143);
  assert.ok(foe.position.y > 1);
  runtime.swapPreview = () => null;
  render();
  assert.equal(own.visible || foe.visible, false);
  delete runtime.swapPreview;
});
