'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const brush = new Proxy({}, { get: () => () => brush });
const runtime = vm.createContext({
  Sound: { play() {} },
  Path2D: class {},
  document: { createElement: () => ({ getContext: () => brush }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'rig', 'motion']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
}
const Battle = vm.runInContext('Battle', runtime);
const { THREE, makeFighter3D, poseFighter } = runtime;
const V = THREE.Vector3;

// Exercise the render-time pose between combat ticks. In particular a
// held direction should blend out of the landing into moving guard.
for (const id of [0, 2]) {
  test((id ? 'Sasuke' : 'Minato') + ' banks, lands low and walks out of a guarded dash', () => {
    const rig = makeFighter3D(id);
    const { head, hips, handR, footL, footR } = rig.bones;
    const feet = [footL, footR];
    const previous = feet.map((foot) => foot.quaternion.clone());
    for (const seat of [0, 1]) {
      for (const [dir, depth, range] of [
        [-1, 0, 250],
        [1, 0, 700],
        [0, -1, 700],
        [0, 1, 1050],
      ]) {
        const b = new Battle(3, seat ? 1 : id, 1, true, seat ? id : 1);
        b.intro = 0;
        b.time = 200;
        const f = b.p[seat],
          other = b.p[1 - seat];
        f.x = -f.side * range;
        other.x = 0;
        b.orient();
        for (let i = -2; i < 28; i++) {
          const keys = [
            {
              guard: true,
              walk: true,
              dir: i < 0 ? 0 : dir,
              depth: i < 0 ? 0 : depth,
              press: i === 0 ? 'guardDash' : '',
            },
            { walk: true, dir: 0 },
          ];
          b.tick(seat ? keys.reverse() : keys);
          for (const sub of [0, 0.5]) {
            rig.root.position
              .set(f.lastX, f.lastY, f.lastZ)
              .lerp(new V(f.x, f.y, f.z), sub)
              .divideScalar(143);
            poseFighter(rig, f, b, b.time + sub, 0.5, i === -2);
            if (i < 0) continue;
            const bearing = new V(b.axis.x, 0, b.axis.z).multiplyScalar(f.face);
            assert.ok(head.getWorldDirection(new V()).dot(bearing) > 0.9, 'lost sight of rival');
            for (const [j, foot] of feet.entries()) {
              if (i > 0)
                assert.ok(previous[j].angleTo(foot.quaternion) < 0.5, 'ankle snapped on tick ' + i);
              previous[j].copy(foot.quaternion);
              for (const z of [-0.05, 0.19]) {
                const sole = new V(0, -0.076, z).applyMatrix4(foot.matrixWorld);
                assert.ok(sole.y > -0.012, 'foot under stage on tick ' + i);
              }
            }
            if (i === 9) assert.ok(feet.every((v) => v.getWorldPosition(new V()).y > 0.2));
            if (i === 16) {
              assert.ok(!f.flashStep && hips.position.y < 0.65);
              assert.ok(handR.getWorldPosition(new V()).y > 1.04);
              assert.ok(feet.some((v) => v.getWorldPosition(new V()).y < 0.1));
            }
          }
        }
      }
    }
  });
}
