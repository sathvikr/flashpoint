'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Pose the real rigs and their weapon trails. Only the paint surface is
// replaced so no graphics device is required to run the test.
const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ width: 1280, getContext: () => brush });
const runtime = vm.createContext({
  Sound: { play() {} },
  Path2D: class {},
  document: { createElement: canvas, querySelector: canvas },
});
runtime.window = runtime;
for (const name of [
  'three.min',
  'battle',
  'paint',
  'rig',
  'motion',
  'direction',
  'effects',
  'arena',
]) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
}
const Battle = vm.runInContext('Battle', runtime);
const { THREE, makeDirector, makeFighter3D, poseFighter, makeEffects3D } = runtime;
const rigs = [0, 1].map((id) => makeFighter3D(id));
const V = THREE.Vector3;

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' keeps the defender framed and connects all four Flash Dance cuts',
    () => {
      for (const marked of [false, true]) {
        const b = new Battle(3, seat ? 1 : 0, 1, true, seat ? 0 : 1);
        b.intro = 0;
        b.time = 200;
        b.localSeat = seat;
        b.netSeed = 313;
        const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
        const direct = makeDirector(camera);
        const scene = new THREE.Scene();
        const fx = makeEffects3D(scene, camera, rigs);
        const m = b.p[seat],
          r = b.p[1 - seat];
        m.x = -120 * m.side;
        r.x = 120 * m.side;
        r.mark = marked;
        m.energy = 100;
        // The remote blades alternate between opposite corners. The near
        // blade pulls each strike back onto the defender without a seal.
        for (const [x, z] of [
          [-1470, 956],
          [1380, -820],
          [-1340, 720],
          [-8, 0],
        ])
          b.plant({ id: 0, owner: m, x: x * m.side, z });
        const contacts = [];
        for (let i = -6; i < 76; i++) {
          const before = r.hp;
          const inputs = [
            {
              dir: 0,
              walk: true,
              dance: i >= 0,
              depth: i >= 0 ? -1 : 0,
              press: i === 0 ? 'barrage' : '',
            },
            { dir: 0, walk: true },
          ];
          b.tick(seat ? inputs.reverse() : inputs);
          for (const f of b.p) {
            const rig = rigs[f.id];
            rig.root.visible = !f.hidden;
            rig.root.position.set(f.x, f.y, f.z).divideScalar(143);
            poseFighter(rig, f, b, b.time, 1, i === -6);
          }
          const eye = camera.position.clone();
          const angle = camera.quaternion.clone();
          direct(b, rigs, b.time, 1, i === -6, false);
          fx.update(b, b.time);
          fx.overlay(b, b.time);
          if (i < 0) continue;
          assert.ok(eye.distanceTo(camera.position) < 1.2, 'camera chased the remote blade');
          assert.ok(angle.angleTo(camera.quaternion) < 0.2, 'camera reversed on a cross-up');
          const head = rigs[1].bones.head.getWorldPosition(new V()).project(camera);
          assert.ok(Math.abs(head.x) < 1 && Math.abs(head.y) < 1 && Math.abs(head.z) < 1);
          if (r.hp === before) continue;
          contacts.push(m.slice);
          assert.equal(m.mode, 'dance');
          assert.ok(rigs[0].root.visible && rigs[0].kunai.visible);
          const tip = new V(0, 0.281, 0)
            .applyMatrix4(rigs[0].kunai.matrixWorld)
            .sub(rigs[1].root.position);
          assert.ok(
            Math.hypot(tip.x, tip.z) < 0.28 && tip.y > 0.85 && tip.y < 1.52,
            'kunai missed the torso on slash ' + m.slice,
          );
        }
        assert.deepEqual(contacts, [0, 1, 2, 3]);
      }
    },
  );
}
