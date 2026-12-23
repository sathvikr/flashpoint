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
for (const name of ['three.min', 'battle', 'rig', 'motion', 'direction']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
}
const { Battle, GATE_HEIGHT } = vm.runInContext('({Battle, GATE_HEIGHT})', runtime);
const { THREE, makeDirector, makeFighter3D, poseFighter } = runtime;
const rigs = [0, 1, 2, 3, 4, 5].map((id) => {
  const r = makeFighter3D(id);
  r.root.scale.setScalar(id === 1 ? 1.08 : 1);
  r.updateCloth = () => {};
  return r;
});
const V = THREE.Vector3;
function pose(b, reset) {
  for (const f of b.p) {
    const r = rigs[f.id];
    r.root.position.set(f.x, f.y, f.z).divideScalar(143);
    poseFighter(r, f, b, b.time, 1, reset);
  }
}
function point(id) {
  const r = rigs[id];
  if (id === 0) return new V(0, 0.281, 0).applyMatrix4(r.kunai.matrixWorld);
  if (id === 1) return new V(0, 1, 0).applyMatrix4(r.staff.matrixWorld);
  if (id === 2) return new V(0, -0.177, 0).applyMatrix4(r.sword.matrixWorld);
  return r.bones[id === 3 ? 'handL' : 'handR'].getWorldPosition(new V());
}
function simulate(id, seat, getShot, distance = 155, current = false) {
  const target = id === 0 ? 2 : 0;
  const b = new Battle(3, seat ? target : id, 1, true, seat ? id : target);
  b.time = 203;
  b.sixPaths = current;
  b.intro = 0;
  b.localSeat = seat;
  const f = b.p[seat],
    r = b.p[1 - seat];
  f.x = f.lastX = -distance * f.side;
  f.z = f.lastZ = r.z = r.lastZ = r.x = r.lastX = 0;
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const frame = makeDirector(camera);
  const rig = rigs[id],
    rival = rigs[target];
  for (let i = -10; i <= 72; i++) {
    const inputs = [
      { dir: 0, walk: true, guard: i === 0, press: i === 0 ? 'grab' : '' },
      { dir: 0, walk: true },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
    pose(b, i === -10);
    const from = camera.position.clone(),
      q = camera.quaternion.clone();
    frame(b, rigs, b.time, 1, i === -10, false);
    if (i < 0) continue;
    getShot({
      f,
      r,
      b,
      rig,
      rival,
      camera,
      t: f.t,
      i,
      move: from.distanceTo(camera.position),
      angle: q.angleTo(camera.quaternion),
    });
  }
}
// A successful throw moves onto a single shared animation clock.
for (const seat of [0, 1]) {
  test('P' + (seat + 1) + ' keeps legacy throws in frame and connects every finisher', () => {
    for (const id of [0, 1, 2, 3, 4]) {
      const lens = [];
      simulate(id, seat, ({ f, r, rig, rival, camera, t, move, angle }) => {
        if (f.mode !== 'throw') return;
        lens.push(camera.fov);
        assert.equal(r.mode, 'caught');
        assert.ok(move < 0.78 && angle < 0.19, 'camera snapped on fighter ' + id + ' at ' + t);
        for (const actor of [rig, rival]) {
          const head = actor.bones.head.getWorldPosition(new V()).project(camera);
          assert.ok(Math.abs(head.x) < 0.94 && Math.abs(head.y) < 0.86 && Math.abs(head.z) < 1);
        }
        if (id === 0) {
          assert.equal(rig.kunai.visible, t >= 18);
          if (t === 25) {
            assert.ok(f.throwCrossed);
            assert.ok(
              rig.root.getWorldDirection(new V()).dot(rival.root.getWorldDirection(new V())) > 0.94,
              'the target turned to face Minato during his warp',
            );
          }
        }
        if (id === 2 && t === 16) {
          const foot = rig.bones.footR.getWorldPosition(new V()).sub(rival.root.position);
          assert.ok(
            foot.y > 0 && foot.y < 0.2 && Math.hypot(foot.x, foot.z) < 0.23,
            'sweep missed the ankle',
          );
        }
        if (t === 44) {
          const contact = point(id).distanceTo(rival.bones.chest.getWorldPosition(new V()));
          assert.ok(contact < 0.245, 'fighter ' + id + ' missed the ribs by ' + contact);
        }
      });
      assert.equal(lens.length, 46);
      assert.ok(Math.max(...lens) - Math.min(...lens) > 3, 'missing camera push on confirmed grab');
    }
  });
}

for (const seat of [0, 1]) {
  test('P' + (seat + 1) + ' frames the signature grabs from the edge of each reach', () => {
    for (const [id, distance] of [
      [2, 200],
      [3, 200],
      [4, 365],
      [5, 625],
    ]) {
      let frames = 0;
      simulate(
        id,
        seat,
        ({ f, rig, rival, camera, t, move, angle }) => {
          if (f.mode !== 'throw') return;
          frames++;
          const label = 'fighter ' + id + ' at ' + t;
          assert.ok(move < 0.88 && angle < 0.2, label + ' jumped ' + move + ' angle ' + angle);
          for (const actor of [rig, rival]) {
            if (actor === rig && id === 3 && t >= 10 && t < 26) continue;
            const head = actor.bones.head.getWorldPosition(new V()).project(camera);
            assert.ok(
              Math.abs(head.x) < 0.94 && Math.abs(head.y) < 0.92 && Math.abs(head.z) < 1,
              label + ' head ' + head.toArray(),
            );
          }
        },
        distance,
        true,
      );
      assert.equal(frames, 46);
    }
  });
}
test('missed kunai returns to the wrist and never starts a close-up', () => {
  let seen = 0;
  simulate(
    0,
    0,
    ({ f, rig, t, camera }) => {
      assert.notEqual(f.mode, 'throw');
      assert.ok(camera.fov > 42);
      if (f.mode === 'grab') {
        assert.equal(rig.kunai.visible, t < 6 || t >= 23);
        seen++;
      }
    },
    600,
  );
  assert.equal(seen, 27);
});

test('every exhausted body slumps, draws breath and recovers', () => {
  for (const id of [0, 1, 2, 3, 4]) {
    const b = new Battle(3, id, 1, true, id === 0 ? 2 : 0);
    b.intro = 0;
    const f = b.p[0],
      rig = rigs[id];
    b.rest(f);
    const height = [];
    for (let t = 0; t < 42; t++) {
      f.t = b.time = t;
      pose(b, t === 0);
      height.push(rig.bones.head.getWorldPosition(new V()).y);
    }
    assert.ok(height[9] < height[0] - 0.09);
    assert.ok(Math.max(...height.slice(9, 30)) - Math.min(...height.slice(9, 30)) > 0.043);
    assert.ok(height[41] > height[9] + 0.07);
  }
});

test('both guard steps keep the weapon high while facing the opponent', () => {
  for (const id of [0, 2])
    for (const dir of [-1, 1]) {
      const b = new Battle(3, id, 1, true, 1);
      b.intro = 0;
      const f = b.p[0],
        rig = rigs[id];
      for (let i = 0; i < 7; i++) {
        b.tick([
          { dir, depth: 0, walk: true, guard: true, press: i === 0 ? 'guardDash' : '' },
          { dir: 0, walk: true },
        ]);
        assert.equal(f.mode, 'guardDash');
        pose(b, i === 0);
      }
      const foot = rig.bones[dir > 0 ? 'footR' : 'footL'].getWorldPosition(new V());
      const hand = rig.bones.handR.getWorldPosition(new V());
      const heading = rig.root.getWorldDirection(new V());
      assert.ok(foot.y > 0.14 && hand.y > 1.06);
      assert.ok((heading.x * b.axis.x + heading.z * b.axis.z) * f.face > 0.96);
    }
});

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' follows Whis’s staff from the lower gate to the upper gate and back',
    () => {
      const heights = [];
      simulate(
        1,
        seat,
        ({ f, r, rig, camera, t, move, angle }) => {
          if (f.mode !== 'throw') return;
          assert.equal(r.mode, 'caught');
          const tip = point(1);
          heights.push(tip.y);
          const face = rig.bones.head.getWorldPosition(new V()).project(camera);
          assert.ok(Math.abs(face.x) < 0.92 && Math.abs(face.y) < 0.86);
          assert.ok(
            move < 0.9 && angle < 0.25,
            'camera jump at tick ' + t + ' ' + move + ' ' + angle,
          );
          if ((t >= 9 && t <= 15) || (t >= 24 && t <= 35)) {
            const gate = new V(r.x, t < 20 ? 0 : GATE_HEIGHT, r.z)
              .divideScalar(143)
              .project(camera);
            assert.ok(
              Math.abs(gate.x) < 0.72 && gate.y > -0.85 && gate.y < 0.69,
              'gate outside action area at tick ' + t + ' ' + gate.toArray(),
            );
          }
        },
        200,
        true,
      );
      assert.equal(heights.length, 46);
      assert.ok(Math.min(...heights.slice(6, 16)) < 0.4);
      assert.ok(Math.max(...heights.slice(20, 38)) > 2.65);
      assert.ok(Math.min(...heights.slice(41)) < 0.4);
    },
  );
}
