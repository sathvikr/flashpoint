'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Walk the production skeleton and cloth without a WebGL context. The
// battle tests alone won't catch an invalid bone disappearing at runtime.
const brush = new Proxy({}, { get: () => () => brush });
const runtime = vm.createContext({
  Math,
  Sound: { play() {} },
  Path2D: class {},
  document: { createElement: () => ({ getContext: () => brush }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'rig', 'heads', 'motion', 'direction']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const { Battle, kits, specials, footwork } = vm.runInContext(
  '({Battle,kits,specials,footwork})',
  runtime,
);
const { THREE, makeFighter3D, poseFighter, makeDirector } = runtime;
const rigs = [0, 1, 2, 3, 4, 5].map((id) => {
  const r = makeFighter3D(id);
  r.head = runtime.makeHead3D(id);
  r.bones.head.add(r.head);
  if (id === 1) r.root.scale.setScalar(1.08);
  return r;
});
const V = THREE.Vector3;
function animate(b, f, time, dt, reset) {
  const r = rigs[f.id];
  r.root.position.set(f.x, f.y, f.z).divideScalar(143);
  poseFighter(r, f, b, time, dt, reset);
  r.head.emote(f, time, b);
  for (const bone of Object.values(r.bones)) {
    assert.ok(
      bone.matrixWorld.elements.every(Number.isFinite),
      'Invalid ' + bone.name + ' for fighter ' + f.id + ' in ' + f.mode + ' at ' + time,
    );
  }
  const prop = r.kunai || r.sword || r.staff;
  assert.ok(
    f.id === 4 ? !prop : prop.matrixWorld.elements.every(Number.isFinite),
    'Invalid weapon transform in ' + f.mode,
  );
  return r;
}
for (const id of [0, 1, 2, 3, 4, 5]) {
  test(
    'Fighter ' + id + ' keeps a complete skeleton through moves, transitions and portraits',
    () => {
      const b = new Battle(1, id, 1, true);
      const f = b.p[0];
      b.intro = 0;
      b.action = f;
      let time = 0;
      const frame = (dt = 1) => {
        time += dt;
        b.time = Math.floor(time);
        animate(b, f, time, dt, time === dt);
      };
      b.portrait = f.portrait = true;
      frame();
      b.portrait = f.portrait = false;
      for (const mode of [
        'idle',
        'run',
        'dash',
        'jump',
        'guard',
        'charge',
        'hit',
        'down',
        ...Object.keys(kits[id]),
      ]) {
        f.set(mode);
        if (specials.includes(mode)) {
          for (b.cut = 38; b.cut > 0; b.cut -= 2) frame(2);
        }
        const end = f.move?.[2] ?? 36;
        for (let i = 0; i <= end; i += 1.5) {
          f.t = Math.floor(i);
          f.stride = (time * 0.04) % 1;
          f.strideStep = 0.04;
          f.dodge = mode === 'guard' ? Math.max(0, 14 - f.t) : 0;
          if (mode === 'barrage') f.slice = Math.min(3, Math.floor(i / 11));
          frame(1.5);
        }
      }
    },
  );
  test('Fighter ' + id + ' holds each support foot on the floor during sustained travel', () => {
    const b = new Battle(1, id, 1, true);
    b.intro = 0;
    const f = b.p[0];
    let samples = 0;
    const last = {};
    for (let i = 0; i < 66; i++) {
      b.tick([{ dir: 1 }, { dir: 0 }]);
      const r = animate(b, f, b.time, 1, i === 0);
      for (const side of ['L', 'R']) {
        const gait = f[footwork];
        // animate() is sampling the start of this tick at subframe zero.
        const phase = (1 + gait.phase - gait.step + (side === 'L' ? 0 : 0.5)) % 1;
        const foot = r.bones['foot' + side].getWorldPosition(new V());
        if (i > 10 && gait.run === 1 && phase > 0.022 && phase < 0.28) {
          assert.ok(Math.abs(foot.y - 0.08 * r.root.scale.y) < 0.004, 'ankle at ' + foot.y);
          if (last[side]) {
            assert.ok(
              foot.distanceTo(last[side]) < 0.009,
              'skated ' + foot.distanceTo(last[side]) + 'm',
            );
            samples++;
          }
          last[side] = foot;
        } else last[side] = null;
      }
    }
    assert.ok(samples >= 7);
  });
  test('Fighter ' + id + ' steps under a moving charge while keeping the charging pose', () => {
    const b = new Battle(1, id, 1, true);
    b.intro = 0;
    const f = b.p[0];
    const heights = [];
    for (let i = 0; i < 52; i++) {
      b.tick([{ walk: true, dir: -1, charge: true }, { dir: 0 }]);
      const r = animate(b, f, b.time, 1, i === 0);
      assert.equal(f.mode, 'charge');
      if (i > 18) heights.push(r.bones.footL.getWorldPosition(new V()).y);
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.08);
    const { chest, handL } = rigs[id].bones;
    const handAtChest = () => chest.worldToLocal(handL.getWorldPosition(new V()));
    const hold = handAtChest();
    for (let i = 0; i < 24; i++) {
      b.tick([{ walk: true, dir: 0, charge: true }, { dir: 0 }]);
      animate(b, f, b.time, 1, false);
    }
    assert.ok(hold.distanceTo(handAtChest()) < 0.04);
  });
  test('Fighter ' + id + ' decelerates into jab range without pushing or running in place', () => {
    const b = new Battle(2, id, 1, true, (id + 1) % 4);
    b.intro = 0;
    const [f, other] = b.p;
    const startX = other.x;
    let steps = 0,
      fullSpeed = 0;
    for (let tick = 0; tick < 150; tick++) {
      b.tick([{ dir: 1 }, { dir: 0 }]);
      const r = animate(b, f, b.time + 0.999, 1, tick === 0);
      const gait = f[footwork];
      const distance = Math.hypot(other.x - f.x, other.z - f.z);
      if (gait.run === 1) fullSpeed++;
      if (gait.step > gait.phase % 0.5) steps++;
      assert.equal(other.x, startX);
      if (distance < 145) assert.ok(gait.run < 0.2);
      if (id === 2) {
        const tip = new V(0, 0.864, 0).applyMatrix4(r.sword.matrixWorld);
        const hand = r.bones.handR.getWorldPosition(new V());
        assert.ok(
          tip.y >= -0.003 && tip.y < hand.y,
          'sword should trail below the hand at ' + tick,
        );
      }
      if (tick > 130) {
        assert.ok(Math.abs(distance - 110) < 0.45);
        assert.equal(gait.step, 0);
        assert.equal(gait.shuffle, 0);
        assert.equal(gait.run, 0);
      }
    }
    assert.ok(fullSpeed > 50 && steps >= 4 && steps <= 7);
    const health = other.hp;
    for (let tick = 0; tick < 14; tick++)
      b.tick([{ dir: 1, press: tick === 0 ? 'jab' : '' }, { dir: 0 }]);
    assert.ok(other.hp < health);
  });
}
test('Each fighter plants the free hand to rise and stays down after a knockout', () => {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    for (const dt of [1, 0.5]) {
      const b = new Battle(1, id, 1, true),
        f = b.p[0];
      b.intro = 0;
      f.set('down');
      let fixed;
      for (let i = 0; i < 42; i += dt) {
        b.time = f.t = Math.floor(i);
        const r = animate(b, f, i, dt, !i);
        if (i < 27) continue;
        const palm = r.bones[id === 1 ? 'handR' : 'handL'];
        const wrist = palm.getWorldPosition(new V());
        if (i >= 32 && i <= 33) {
          assert.ok(Math.abs(wrist.y - 0.039 * r.root.scale.y) < 0.001);
          if (fixed) assert.ok(wrist.distanceTo(fixed) < 0.001);
          fixed = wrist;
        }
        for (const side of ['L', 'R']) {
          const height = (joint, y, z) =>
            new V(0, y, z).applyMatrix4(r.bones[joint + side].matrixWorld).y;
          const lowest = Math.min(
            height('hand', -0.12, 0.016),
            height('foot', -0.076, -0.05),
            height('foot', -0.076, 0.19),
          );
          assert.ok(
            lowest > -0.012,
            'fighter ' + id + ' at ' + i + ' ' + side + ' below ground by ' + -lowest,
          );
        }
      }
      f.t = 48;
      f.hp = 0;
      const prone = animate(b, f, 48, 1, true);
      assert.ok(prone.bones.head.getWorldPosition(new V()).y < 0.28);
    }
  }
});
test('Obito keeps his recessed eye framed through the opening and holds the mask rigid', () => {
  const b = new Battle(1, 4, 1, true, 3);
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const direct = makeDirector(camera);
  const mask = rigs[4].head.getObjectByName('Spiral mask');
  const eye = rigs[4].head.getObjectByName('Recessed eye');
  assert.ok(mask && eye && !mask.morphTargetInfluences);
  const center = new V().fromBufferAttribute(eye.geometry.attributes.position, 0);
  assert.ok(center.x < -0.04 && center.z > 0.09);
  for (let t = 0; t < 29; t++) {
    b.time = t;
    b.intro = 99 - t;
    for (const f of b.p) animate(b, f, t, 1, !t);
    direct(b, rigs, t, 1, !t, false);
    camera.updateMatrixWorld();
    const pos = eye.localToWorld(center.clone()).project(camera);
    assert.ok(Math.abs(pos.x) < 0.85 && Math.abs(pos.y) < 0.86 && pos.z < 1);
  }
});

test('Obito materializes between chain contacts without resetting a limb or exposing the feint', () => {
  const b = new Battle(1, 4, 1, true, 3);
  b.intro = 0;
  const [f, rival] = b.p;
  f.x = -60;
  rival.x = 60;
  f.set('chain');
  f.route = 'neutral';
  f.stage = 0;
  const sample = (phased) => {
    const path = [];
    for (let t = 0; t < f.move[2]; t++) {
      b.time = f.t = t;
      f.phaseTicks = phased && t <= f.move[0] ? t + 1 : 0;
      const r = animate(b, f, t, 1, !t);
      for (const joint of ['head', 'handL', 'handR', 'footR'])
        path.push(...r.bones[joint].matrixWorld.elements);
    }
    return path;
  };
  assert.deepEqual(sample(true), sample(false));
});

test('Unmasked entrances frame the face, open the eyelids and animate the jaw with its ink', () => {
  for (const id of [0, 1, 2, 3]) {
    const b = new Battle(0, id, 1, true, (id + 1) % 4);
    const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
    const direct = makeDirector(camera);
    const r = rigs[id],
      face = r.head.getObjectByName('Face');
    const frames = new Set();
    const jaws = r.head.children.filter((m) => m.morphTargetDictionary?.jaw !== undefined);
    assert.ok(jaws.length >= 2);
    for (let t = 0; t < 58; t++) {
      b.time = t;
      b.intro = 99 - t;
      for (const f of b.p) animate(b, f, t, 1, !t);
      direct(b, rigs, t, 1, !t, false);
      camera.updateMatrixWorld();
      const seat = t < 29 ? 0 : 1;
      const pos = rigs[b.p[seat].id].bones.head.getWorldPosition(new V()).project(camera);
      assert.ok(
        Math.abs(pos.x) < 0.75 && Math.abs(pos.y) < 0.76 && pos.z < 1,
        'face outside frame ' + id + ' ' + t + ' ' + pos.toArray(),
      );
      if (!seat) frames.add(face.geometry);
    }
    assert.ok(!frames.has(undefined) && frames.size >= 3);
    const f = b.p[0];
    f.set(id === 2 ? 'susanoo' : id === 3 ? 'nova' : 'super');
    if (id === 3) f.t = 19; // The eye technique is silent. The sword release is voiced.
    b.intro = 0;
    b.cut = 8;
    b.action = f;
    animate(b, f, 58, 1, false);
    const weights = jaws.map((m) => m.morphTargetInfluences[m.morphTargetDictionary.jaw]);
    assert.ok(weights.every((w) => w === weights[0] && w > 0.1 && w <= 1));
  }
});

test('staff plants on idle and sword clears the floor through a run, strafe, retreat and turn', () => {
  for (const id of [1, 2]) {
    const b = new Battle(2, id, 1, true, (id + 1) % 4);
    b.intro = 0;
    const [actor] = b.p;
    let previous;
    for (let n = 0; n < 214; n++) {
      const dir = n >= 64 && n < 93 ? 1 : n >= 131 && n < 147 ? -1 : 0;
      const depth = n >= 25 && n < 64 ? -1 : n >= 93 && n < 131 ? 1 : n >= 147 && n < 180 ? -1 : 0;
      b.tick([{ walk: true, dir, depth }, { dir: 0 }]);
      const r = animate(b, actor, b.time + 0.999, 1, !n);
      if (id === 1) {
        const base = new V(0, -0.944, 0).applyMatrix4(r.staff.matrixWorld);
        assert.ok(base.y >= 0, 'staff pierced the ground on ' + n);
        if (n < 24 || n > 204)
          assert.ok(Math.abs(base.y - 0.002) < 0.001, 'floating staff on ' + n + ' at ' + base.y);
      } else {
        // Outer corner of the tip, slightly offset from the centre line.
        const tip = new V(-0.015, 0.864, 0).applyMatrix4(r.sword.matrixWorld);
        assert.ok(tip.y > 0.004, 'blade pierced the ground on ' + n);
        if (actor[footwork].speed > 0.85) assert.ok(tip.y > 0.109, 'running blade dragged at ' + n);
        const axis = new V(0, 1, 0).transformDirection(r.sword.matrixWorld);
        if (previous) assert.ok(axis.dot(previous) > 0.4, 'sword spun on ' + n);
        previous = axis;
      }
    }
  }
});

test('each victory pose stays finite and returns to neutral when a new round starts', () => {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    const b = new Battle(2, id, 1, true, (id + 1) % 4);
    b.arrived = 0;
    b.intro = 0;
    const f = b.p[0];
    b.portrait = b.victory = f.portrait = f.victory = true;
    for (let frame = 0; frame < 85; frame++) {
      b.time = f.t = frame;
      animate(b, f, frame, 1, !frame);
    }
    const clean = new Battle(2, id, 1, true, (id + 1) % 4);
    clean.intro = 0;
    const ready = animate(clean, clean.p[0], 0, 1, true);
    assert.ok(ready.bones.head.getWorldPosition(new V()).y > 1.3);
  }
});

test('Sasuke keeps his sword through close-range Tsukuyomi, Q release and an immediate jab', () => {
  const b = new Battle(1, 2, 1, true, 3);
  b.intro = 0;
  const [sasuke, itachi] = b.p;
  sasuke.x = -66;
  itachi.x = 66;
  const frame = (press = '', enemy = '') => {
    b.tick([
      { dir: 0, press },
      { dir: 0, press: enemy },
    ]);
    return animate(b, sasuke, b.time, 1, b.time === 1);
  };
  frame('', 'barrage');
  for (let i = 1; i < 43; i++) frame();
  assert.ok(sasuke.tsuku);
  frame('breakTsuku');
  assert.equal(sasuke.tsuku, 0);
  frame('jab');
  assert.equal(sasuke.mode, 'jab');
  for (let i = 0; i < 14; i++) frame();
  assert.ok(itachi.hp < 100);
});
