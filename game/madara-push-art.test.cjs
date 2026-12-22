'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ getContext: () => brush });
const runtime = vm.createContext({
  Path2D: class {},
  Sound: { play() {} },
  document: { createElement: canvas, querySelector: canvas },
});
runtime.window = runtime;
for (const file of ['three.min', 'battle', 'paint', 'rig', 'motion', 'effects', 'arena']) {
  vm.runInContext(readFileSync(join(__dirname, file + '.js'), 'utf8'), runtime);
}
const { THREE, makeFighter3D, poseFighter, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);

test('Almighty Push extends the free palm and settles back into a staff stance', () => {
  const b = new Battle(3, 5, 1, true, 4);
  b.intro = 0;
  const [f, rival] = b.p;
  const rig = makeFighter3D(5);
  f.x = f.lastX = -65;
  rival.x = rival.lastX = 65;
  f.set('hit');
  f.stun = 10;
  const palm = [];
  for (let t = 0; t <= 16; t++) {
    b.tick([{ dir: 0, press: t ? '' : 'step' }, { dir: 0 }]);
    rig.root.position.set(f.x, f.y, f.z).divideScalar(143);
    poseFighter(rig, f, b, b.time, 1, t === 0);
    const hand = rig.bones.handL.getWorldPosition(new THREE.Vector3());
    palm.push(rig.root.worldToLocal(hand));
    assert.ok(rig.staff.matrixWorld.elements.every(Number.isFinite));
  }
  assert.ok(palm[4].z > palm[0].z + 0.28);
  assert.ok(palm[7].z > palm[15].z + 0.28);
  assert.ok(palm[15].distanceTo(palm[16]) < 0.1);
});

test('the pressure front expands from the cast site, replays identically and dissipates', () => {
  const b = new Battle(3, 4, 1, true, 5);
  b.intro = 0;
  const scene = new THREE.Scene();
  const rigs = [];
  for (const f of b.p) rigs[f.id] = { root: { visible: false } };
  const fx = makeEffects3D(scene, new THREE.PerspectiveCamera(), rigs);
  const strokes = scene.children.find((m) => m.geometry?.attributes.color);
  const f = b.p[1];
  f.x = f.lastX = 286;
  f.z = f.lastZ = -143;
  f.set('hit');
  f.stun = 10;
  b.tick([{ dir: 0 }, { dir: 0, press: 'step' }]);
  const e = b.fx.find((piece) => piece.type === 'repulse');
  assert.ok(e);
  function draw(t) {
    e.t = Math.floor(t);
    b.time = e.born + e.t;
    fx.update(b, e.born + t);
    if (!strokes.visible) return [];
    const g = strokes.geometry;
    const last = g.index.array[g.drawRange.count - 1];
    return g.attributes.position.array.slice(0, (last + 1) * 3);
  }
  function radius(points) {
    let r = 0;
    for (let i = 0; i < points.length; i += 3)
      r = Math.max(r, Math.hypot(points[i] - 2, points[i + 2] + 1));
    return r;
  }
  const early = draw(1.5);
  const mid = draw(6);
  const front = draw(12);
  assert.ok(radius(early) > 0 && radius(early) < radius(mid));
  assert.ok(radius(mid) < radius(front));
  assert.ok(radius(front) > 2.8 && radius(front) < 3.6);
  assert.deepEqual(draw(22), []);
  assert.deepEqual(draw(6), mid);
});
