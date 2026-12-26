'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Use the game's offline library and bone transforms without a GPU. The
// cloth texture doesn't affect the positions checked by these tests.
const brush = new Proxy({}, { get: () => () => {} });
const runtime = vm.createContext({
  Sound: { play() {} },
  Path2D: class {},
  document: { createElement: () => ({ getContext: () => brush }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'rig', 'motion', 'direction']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const Battle = vm.runInContext('Battle', runtime);
const { THREE, makeDirector, makeFighter3D, poseFighter } = runtime;
const fighters = [0, 1].map((id) => {
  const rig = makeFighter3D(id);
  rig.root.scale.setScalar(id ? 1.08 : 1);
  rig.updateCloth = () => {};
  return rig;
});
function setup() {
  const b = new Battle(1, 0, 1);
  b.intro = 0;
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const frame = makeDirector(camera);
  function advance(input = {}, second = {}) {
    b.tick([
      { dir: 0, ...input },
      { dir: 0, ...second },
    ]);
    for (const f of b.p) {
      const rig = fighters[f.id];
      rig.root.position.set(f.x, f.y, f.z).divideScalar(143);
      const pose = !f.id && b.rewind && !b.cut ? b.rewind.pose : f;
      poseFighter(rig, pose, b, b.time, 1, b.time === 1);
    }
    frame(b, fighters, b.time, 1, b.time === 1, false);
    assert(camera.position.toArray().every(Number.isFinite));
    if (!b.cut && !b.impactSide) {
      for (const f of b.p) {
        if (f.hidden) continue;
        for (const part of ['head', 'footL', 'footR']) {
          const v = fighters[f.id].bones[part]
            .getWorldPosition(new THREE.Vector3())
            .project(camera);
          assert(
            Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1,
            part + ' left the frame at tick ' + b.time,
          );
        }
      }
    }
  }
  return { b, camera, advance };
}
test('Both fighters have weighted skinned geometry and a connected wrist chain', () => {
  for (const { root, bones } of fighters) {
    const body = root.children.find((mesh) => mesh.isSkinnedMesh);
    assert(body && body.skeleton.bones.includes(bones.head));
    assert.equal(bones.handR.parent, bones.foreArmR);
    assert.equal(bones.foreArmR.parent, bones.upperArmR);
    assert.equal(bones.upperArmR.parent, bones.chest);
    const weights = body.geometry.attributes.skinWeight;
    for (let i = 0; i < weights.count; i += 11) {
      const sum = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      assert(Math.abs(sum - 1) < 0.0001);
    }
  }
});
test('The camera follows strafing through a full orbit', () => {
  const { b, camera, advance } = setup();
  b.p[0].x = -128;
  b.p[1].x = 128;
  // Let the opening camera move finish before measuring player-driven yaw.
  for (let i = 0; i < 100; i++) advance();
  let previous,
    angle = 0;
  for (let i = 0; i < 270; i++) {
    advance({ depth: 1 });
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (previous) angle += Math.atan2(dir.x * previous.z - dir.z * previous.x, dir.dot(previous));
    previous = dir;
  }
  assert(Math.abs(angle) > 2 * Math.PI);
});
test('Framing survives corner-to-corner retreats, cross-ups and jumping', () => {
  const { b, advance } = setup();
  b.p[0].x = -1480;
  b.p[0].z = -960;
  b.p[1].x = 1480;
  b.p[1].z = 960;
  const events = { 112: 'chase', 136: 'jump', 164: 'evade', 208: 'chase', 249: 'evade' };
  for (let i = 0; i < 310; i++) {
    if (events[i] === 'chase') b.p[1].mark = true;
    advance({ press: events[i] });
  }
});
test('Rasengan keeps camera and wrist motion during contact and wind-up', () => {
  const { b, camera, advance } = setup();
  b.p[1].mark = true;
  const wrist = fighters[0].bones.handR;
  const frames = { charge: [], strike: [] };
  for (let i = 0; i < 130; i++) {
    advance({ press: i === 2 ? 'super' : '' });
    const section = b.cut ? frames.charge : b.impactSide ? frames.strike : null;
    if (section)
      section.push({
        camera: camera.position.clone(),
        hand: wrist.getWorldPosition(new THREE.Vector3()),
      });
  }
  for (const group of Object.values(frames)) {
    assert(group.length >= 24);
    assert(group[0].camera.distanceTo(group.at(-1).camera) > 0.6);
    assert(group[0].hand.distanceTo(group.at(-1).hand) > 0.038);
  }
});

test('Yellow Flash follows the four strike directions and lands the defender on the ground', () => {
  const { b, camera, advance } = setup();
  for (let n = 0; n < 106; n++) advance();
  b.p[1].mark = true;
  const angles = [],
    heights = [],
    directions = [];
  for (let i = 0; i < 175 + 44; i++) {
    const held = !!b.finale;
    advance({ press: i === 0 ? 'barrage' : '' });
    if (!held && b.beat?.at === b.time) {
      const v = camera.getWorldDirection(new THREE.Vector3());
      angles.push(Math.atan2(v.x, v.z));
      heights.push(b.p[0].y);
      directions.push(b.axis);
    }
    if (b.p[1].mode === 'down' && b.p[1].t >= 34) {
      for (const foot of ['footL', 'footR']) {
        const y = fighters[1].bones[foot].getWorldPosition(new THREE.Vector3()).y;
        assert(y > 0.005, 'ankle below turf during landing');
      }
    }
  }
  assert.equal(angles.length, 4);
  assert(heights[1] > heights[0] && heights[3] > heights[2] + 35);
  for (let i = 1; i < angles.length; i++) {
    const d = angles[i] - angles[i - 1];
    const angle = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    assert(angle > 0.22 && angle < 1.6, 'camera failed to rotate smoothly with the next strike');
    const a = directions[i],
      b = directions[i - 1];
    assert(a.x * b.x + a.z * b.z < 0.91);
  }
});

for (const [move, name] of [['nova', 'Temporal Do-Over'], ['step', 'Reprise']]) {
  test(name + ' replays Minato’s guard dash and keeps the next Rasengan in frame', () => {
    const { b, camera, advance } = setup();
    const [minato, whis] = b.p;
    minato.energy = whis.energy = 100;
    let replayed = 0, closeups = 0;
    for (let i = 0; i < 220; i++) {
      const dash = i >= 20 && i < 42;
      if (i === 50) whis.hp = 95; // Reprise needs recent damage.
      advance(
        { walk: true, guard: dash, dir: dash ? 1 : 0, press: i === 20 ? 'guardDash' : i === 135 ? 'super' : '' },
        { press: i === 53 ? move : '' },
      );
      if (b.rewind && !b.cut && b.rewind.pose.mode === 'guardDash') {
        const pose = b.rewind.pose;
        assert.ok(pose.stepLane?.arc && pose.stepLane.turn);
        assert.ok(Number.isFinite(pose.drift?.x) && Number.isFinite(pose.drift?.z));
        assert.ok(Number.isFinite(pose.lastX) && Number.isFinite(pose.lastZ));
        replayed++;
      }
      if (b.cut && b.action === minato && minato.mode === 'super') closeups++;
      for (const part of ['head', 'handR', 'footL', 'footR'])
        assert.ok(fighters[0].bones[part].matrixWorld.elements.every(Number.isFinite), part + ' at ' + i);
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));
    }
    assert.ok(replayed > 0 && closeups > 0);
    assert.equal(minato.mode, 'idle');
  });
}

test('Rewinding across Whis preserves camera direction and frames the landing', () => {
  const exhibition = vm.runInContext(
    readFileSync(join(__dirname, 'cinema.js'), 'utf8') + '\nexhibition',
    runtime,
  );
  const { b, camera, advance } = setup();
  b.film = true;
  b.p.forEach((f) => (f.energy = 100));
  let previous,
    frames = 0;
  const poses = new Set();
  for (let t = -82; t <= 412; t++) {
    advance(...exhibition(t));
    if (!b.rewind || b.cut) continue;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (previous) assert(previous.dot(dir) > 0.98, 'camera snapped during the reversal');
    previous = dir;
    poses.add(b.rewind.pose.mode);
    frames++;
  }
  assert.equal(frames, 24);
  assert.ok(poses.has('dash') && poses.has('barrage'));
  const project = (rig) => rig.bones.head.getWorldPosition(new THREE.Vector3()).project(camera);
  const [m, w] = fighters.map(project);
  assert.ok(m.x - w.x > 0.22, 'Whis obscured Minato or the controls flipped across the landing');
});

test('Minato’s live portrait keeps the grip, blade and hair clear of the controls while breathing', () => {
  const rig = fighters[0];
  const b = new Battle(2, 0, 1, true);
  b.portrait = true;
  b.intro = 0;
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const frame = makeDirector(camera);
  const project = (joint, x, y, z = 0) => {
    const p = joint.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
    return { x: 640 * (1 + p.x), y: 360 * (1 - p.y) };
  };
  // Sample the independent camera orbit and body rhythms together. These
  // coordinates use the HUD's 1280 x 720 space at every display resolution.
  let previous;
  for (let t = 0; t < 1400; t++) {
    b.time = b.p[0].t = t;
    for (const f of b.p) {
      const model = fighters[f.id];
      model.root.position.set(f.x, f.y, f.z).divideScalar(143);
      poseFighter(model, f, b, t, 1, t === 0);
    }
    frame(b, fighters, t, 1, t === 0, true);
    const { kunai, bones } = rig;
    for (const [x, y] of [
      [0, -0.185],
      [-0.118, 0.176],
      [0.118, 0.176],
      [0, 0.305],
    ]) {
      const p = project(kunai, x, y);
      assert(
        p.x > 547 && p.x < 1280 && p.y > 0 && p.y < 546,
        'weapon overlapped the menu or nameplate',
      );
    }
    const grip = project(bones.handR, 0, -0.075);
    const top = project(bones.head, -0.013, 0.23, 0.024);
    assert(top.y > 12 && top.y < 125 && top.x > 850, 'cropped crown or incorrect lens');
    if (previous)
      assert(Math.hypot(grip.x - previous.x, grip.y - previous.y) < 1.5, 'wrist jumped');
    previous = grip;
  }
});

for (const id of [0, 1]) {
  const name = id ? 'Whis' : 'Minato';
  const travel = (dx = 820, dz = 0) => {
    const game = new Battle(1, id, 1, true);
    game.intro = 0;
    const f = game.p[0],
      other = game.p[1],
      rig = fighters[id];
    f.x = -dx / 2;
    f.z = -dz / 2;
    other.x = dx / 2;
    other.z = dz / 2;
    function tick(dir = 0, depth = 0, press = '') {
      game.tick([{ dir, depth, press }, { dir: 0 }]);
      rig.root.position.set(f.x, f.y, f.z).divideScalar(143);
      poseFighter(rig, f, game, game.time + 0.5, 1, game.time === 1);
      const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.quaternion);
      const alignment = (x, z) => (heading.x * x + heading.z * z) / Math.hypot(x, z);
      return {
        travel: alignment(f.x - f.lastX, f.z - f.lastZ),
        aim: alignment(other.x - f.x, other.z - f.z),
      };
    }
    return { game, f, other, tick, rig };
  };
  test(name + ' keeps the rival in sight while reversing footwork and attacking', () => {
    for (const [dx, dz] of [
      [820, 0],
      [-820, 0],
      [100, 790],
    ]) {
      const { tick, f, rig } = travel(dx, dz);
      tick();
      for (const dir of [-1, 1, -1]) {
        const lift = [0, 0];
        for (let i = 0; i < 42; i++) {
          const pose = tick(dir);
          if (i < 9) continue;
          assert.ok(pose.aim > 0.993, 'lost lock on during reversal');
          assert.ok(Math.abs(pose.travel) > 0.99 && f.strideStep > 0, 'footwork lost the axis');
          for (const [j, key] of ['footL', 'footR'].entries()) {
            const y = rig.bones[key].getWorldPosition(new THREE.Vector3()).y;
            assert.ok(y > 0.025, 'ankle through floor');
            lift[j] = Math.max(lift[j], y);
          }
        }
        assert.ok(
          lift.every((value) => value > 0.16),
          'both legs need a swing phase',
        );
      }
      tick(0, 0, 'jab');
      for (let i = 1; i <= 9; i++) {
        const frame = tick();
        if (i >= 5) assert.ok(frame.aim > 0.99, 'strike still facing away at contact');
      }
      assert.equal(f.mode, 'jab');
    }
  });
  test(
    name +
      ' tracks the opponent during diagonal steps, stops stepping at a wall and turns back at rest',
    () => {
      const { tick, f } = travel();
      for (let i = 0; i < 38; i++) {
        const pose = tick(-1, 1);
        if (i > 10) {
          assert.ok(pose.aim > 0.99);
          assert.ok(pose.travel < -0.5 && pose.travel > -0.9);
        }
      }
      f.x = -1480;
      f.z = -960;
      for (let i = 0; i < 7; i++) tick(-1);
      const phase = f.stride;
      for (let i = 0; i < 25; i++) tick(-1);
      assert.equal(f.stride, phase);
      for (let i = 0; i < 12; i++) tick();
      assert.ok(tick().aim > 0.999);
    },
  );
}

test('the revealed Itachi faces the current rival as both move around the arena', () => {
  const rig = makeFighter3D(3);
  rig.updateCloth = () => {};
  const b = new Battle(3, 3, 1, true, 0);
  b.intro = 0;
  b.netSeed = 19;
  b.localSeat = 0;
  const [f, foe] = b.p;
  f.x = -75;
  foe.x = 75;
  for (let i = 0; i < 142; i++) {
    b.tick([
      { dir: 1, depth: 0, guard: i < 20, walk: true },
      { dir: 0, depth: 0, walk: true },
    ]);
    rig.root.position.set(f.x / 143, 0, f.z / 143);
    poseFighter(rig, f, b, b.time, 1, !i);
    if (i > 31) {
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.quaternion);
      const toward = new THREE.Vector3(foe.x - f.x, 0, foe.z - f.z).normalize();
      assert.ok(forward.dot(toward) > 0.99, 'tracking a stale private target at frame ' + i);
    }
  }
});

test('full-court retreats leave room below both fighters through each cut', () => {
  for (const seat of [0, 1]) {
    const { b, camera, advance } = setup();
    b.kind = 3;
    b.localSeat = seat;
    b.netSeed = 327;
    b.p[seat].x = 640;
    b.p[1 - seat].x = 925;
    for (let n = 0; n < 105; n++) advance();
    const input = { press: 'chakraRetreat', walk: true };
    advance(seat ? {} : input, seat ? input : {});
    const actor = b.p[seat];
    assert.ok(actor.retreatPath);
    for (let i = 0; i < 60 && actor.retreatPath; i++) {
      const floor = fighters[seat].root.position.clone().project(camera);
      assert.ok(floor.y > -0.83, 'low ground ' + floor.y + ' on tick ' + actor.t);
      for (const foot of ['footL', 'footR']) {
        const footBone = fighters[seat].bones[foot];
        const toe = new THREE.Vector3(0, -0.075, 0.19)
          .applyMatrix4(footBone.matrixWorld)
          .project(camera);
        assert.ok(toe.y > -0.93, 'low toe ' + toe.y + ' on tick ' + actor.t);
      }
      advance();
    }
  }
});
