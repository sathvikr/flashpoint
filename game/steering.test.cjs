'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({ Sound: { play() {} } });
context.window = context;
for (const file of ['three.min', 'battle', 'direction']) {
  vm.runInContext(fs.readFileSync(__dirname + '/' + file + '.js', 'utf8'), context);
}
const Battle = vm.runInContext('Battle', context);
const { THREE, makeDirector } = context;
function match(seat = 0, id = 3, gap = 135, foe = id === 0 ? 1 : 0) {
  const b = new Battle(3, seat ? foe : id, 1, true, seat ? id : foe);
  b.localSeat = seat;
  b.netSeed = 123;
  b.intro = 0;
  b.time = 200;
  b.p[0].x = -gap / 2;
  b.p[1].x = gap / 2;
  const player = b.p[seat],
    rival = b.p[1 - seat];
  const tick = (action = {}, other = {}) => {
    const commands = [action, other].map((input) => ({
      dir: 0,
      depth: 0,
      press: '',
      walk: true,
      ...input,
    }));
    b.tick(seat ? commands.reverse() : commands);
    return player.veil || player;
  };
  return { b, player, rival, tick };
}

test('holding one lateral direction produces a straight sidestep and stops at the wall', () => {
  for (const id of [3, 0, 1, 2])
    for (const seat of [0, 1])
      for (const dir of [1, -1]) {
        const { tick, player } = match(seat, id);
        const start = player.x;
        let last = 0;
        for (let n = 0; n < 215; n++) {
          const f = tick({ dir });
          assert.ok(dir * f.z >= last - 0.001, 'sidestep reversed at tick ' + n);
          assert.ok(
            Math.abs(f.x - start) < 2,
            'lateral movement curled into an orbit at tick ' + n,
          );
          last = f.z * dir;
        }
        assert.equal(last, 960);
        assert.equal(player.strideStep, 0);
      }
});
test('D stays right through concealment, a crossing, E release and immediate reversal', () => {
  for (const seat of [1, 0])
    for (const cross of [false, true]) {
      const { b, tick: step, player, rival } = match(seat);
      const tick = (input) => {
        for (let i = 0; i < 60 && b.stop; i++) step(input);
        return step(input);
      };
      if (cross) for (let i = 0; i < 39; i++) tick({ guard: true, depth: -1 });
      let z = 0;
      for (let i = 0; i < 58; i++) {
        const f = tick({ guard: i < 23, dir: 1 });
        assert.ok(f.z > z, 'D reversed in seat ' + seat + ' at ' + i);
        z = f.z;
      }
      assert.ok(!player.veil);
      for (let i = 0; i < 10; i++) tick({ dir: -1 });
      assert.ok(player.z < z - 30);
      const gap = Math.hypot(player.x - rival.x, player.z - rival.z);
      for (let i = 0; i < 8; i++) tick({ depth: 1 });
      assert.ok(Math.hypot(player.x - rival.x, player.z - rival.z) > gap + 30);
    }
});
test('releasing a stationary double cannot resurrect the old run velocity', () => {
  const { tick, player } = match();
  for (let i = 0; i < 20; i++) tick({ dir: 1 });
  for (let i = 0; i < 90; i++) tick({ guard: true });
  const { x, z } = player.veil;
  for (let i = 0; i < 14; i++) tick();
  assert.ok(Math.hypot(player.x - x, player.z - z) < 0.01);
});
test('diagonal crow flight follows a straight course through the rival and lands facing them', () => {
  for (const seat of [0, 1]) {
    const { tick, player, rival } = match(seat);
    tick({ press: 'step', depth: 1 });
    for (let i = 0; i < 60; i++) tick({ depth: -1, dir: 1 });
    assert.ok(
      player.z > 640 && Math.abs(player.x - rival.x) > 490,
      'flock spiraled around the target',
    );
    tick({ press: 'step' });
    for (let i = 0; i < 15; i++) tick();
    const span = Math.hypot(player.x - rival.x, player.z - rival.z);
    for (let i = 0; i < 12; i++) tick({ depth: -1 });
    assert.ok(Math.hypot(player.x - rival.x, player.z - rival.z) < span - 55);
  }
});

// Drive the shipping camera from the same world-space anchors used by Stage.
function cameraMatch(seat, id = 3, gap = 135, shared = false, foe, viewer = seat) {
  const { b, tick, player, rival } = match(seat, id, gap, foe);
  b.localSeat = viewer;
  if (shared) {
    b.kind = 1;
    b.localSeat = 0;
  }
  b.guardSpacing = true;
  player.energy = rival.energy = 100;
  const rigs = Array.from({ length: 6 }, () => {
    const root = new THREE.Group(),
      bones = {};
    for (const name of ['head', 'footL', 'footR', 'handR', 'handL']) {
      const part = new THREE.Object3D();
      root.add(part);
      part.position.y = name === 'head' ? 1.65 : 0;
      bones[name] = part;
    }
    return { root, bones };
  });
  rigs.extra = rigs.pop();
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const direct = makeDirector(camera);
  let initial = true;
  function advance(input, other) {
    const before = player.veil || player;
    const start = { x: before.x, z: before.z };
    const sign = shared && seat ? direct.secondSign : direct.strafeSign;
    const laneSign = context.strafeSign(b, input.guard, sign);
    const real = tick({ ...input, dir: (input.dir || 0) * laneSign }, other);
    for (const f of b.p) rigs[f.id].root.position.set(f.x / 143, 0, f.z / 143);
    const extra = rigs.extra.root;
    extra.visible = !!player.veil && b.showTruth(player);
    if (extra.visible) extra.position.set(real.x / 143, 0, real.z / 143);
    direct(context.battleView(b), rigs, b.time, 1, initial, false);
    initial = false;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const project = (f) => new THREE.Vector3(f.x / 143, 1, f.z / 143).project(camera).x;
    return {
      right,
      laneSign,
      projectedStep: project(real) - project(start),
      gap: Math.hypot(real.x - rival.x, real.z - rival.z),
      ahead: new THREE.Vector3(rival.x - real.x, 0, rival.z - real.z)
        .normalize()
        .dot(camera.getWorldDirection(new THREE.Vector3())),
      mode: real.mode,
      z: real.z,
      center: (project(real) + project(rival)) / 2,
      subjects: extra.visible ? [real, player, rival].map(project) : [],
      x: project(real),
      eye: camera.position.clone(),
    };
  }
  return advance;
}
test('Rinnegan keeps both Itachis in frame and follows the real sidestep on a shared screen', () => {
  for (const seat of [0, 1])
    for (const dir of [-1, 1]) {
      const next = cameraMatch(seat, 3, 650, true, 2);
      for (let i = 0; i < 8; i++) next({});
      let moved = 0;
      for (let i = 0; i < 132; i++) {
        const f = next({ guard: true, dir });
        assert.equal(f.subjects.length, 3);
        assert.ok(
          f.subjects.every((x) => Math.abs(x) < 0.94),
          'lost fighter at ' + i,
        );
        assert.ok(f.projectedStep * dir >= -0.0001, 'shared sidestep reversed at ' + i);
        if (f.projectedStep * dir > 0) moved++;
      }
      assert.ok(moved > 80);
    }
});

test('online Sasuke tracks the fighting double and the retreating Itachi through release', () => {
  for (const seat of [0, 1]) {
    const next = cameraMatch(seat, 3, 650, false, 2, 1 - seat);
    for (let i = 0; i < 8; i++) next({});
    let f;
    for (let i = 0; i < 132; i++) {
      f = next({ guard: true, depth: 1 });
      assert.equal(f.subjects.length, 3);
      assert.ok(
        f.subjects.every((x) => Math.abs(x) < 0.94),
        'lost fighter at ' + i,
      );
    }
    assert.ok(Math.abs(f.subjects[0] - f.subjects[1]) > 0.5, 'double never separated');
    const released = next({});
    assert.equal(released.subjects.length, 0);
    assert.ok(released.eye.distanceTo(f.eye) < 1, 'camera snapped to the revealed body');
  }
});

test('A and D follow the rendered camera during a cross-up and attack recovery', () => {
  for (const seat of [0, 1])
    for (const shared of [false, true])
      for (const dir of [1, -1]) {
        const next = cameraMatch(seat, 2, 110, shared);
        for (let i = 0; i < 5; i++) next({});
        for (let i = 0; i < 64; i++) next({ depth: -1, dir: -dir });
        for (let i = 0; i < 22; i++) next({ press: i ? '' : 'rise' });
        let moved = 0;
        for (let i = 0; i < 56; i++) {
          const step = next({ dir });
          if (step.mode !== 'run') continue;
          assert.ok(step.projectedStep * dir > 0, 'inverted step ' + i + ' in seat ' + seat);
          moved++;
        }
        assert.ok(moved > 30);
      }
});

test('a new forward diagonal closes the gap after a long strafe, backward opens it', () => {
  for (const seat of [0, 1])
    for (const dir of [-1, 1])
      for (const depth of [-1, 1]) {
        const { player, rival, tick } = match(seat, 2, 300);
        const distance = () => Math.hypot(player.x - rival.x, player.z - rival.z);
        for (let i = 0; i < 73; i++) tick({ dir });
        for (let i = 0; i < 4; i++) tick();
        const start = distance();
        for (let i = 0; i < 10; i++) tick({ depth, dir: -depth * dir });
        assert.ok(depth * (distance() - start) > 40);
      }
});

test('the local shoulder follows W after a swap and a side dash follows the camera', () => {
  for (const seat of [0, 1])
    for (const dir of [-1, 1]) {
      const next = cameraMatch(seat, 2, 820);
      for (let t = 0; t < 15; t++) next({});
      next({ press: 'step' });
      for (let t = 0; t < 21; t++) next({});
      const start = next({ depth: -1 });
      let forward;
      for (let t = 0; t < 55; t++) forward = next({ depth: -1 });
      assert.ok(forward.gap < start.gap - 320);
      assert.ok(forward.ahead > 0.48, 'W approached from the far side of the lens');
      for (let t = 0; t < 9; t++) {
        const dash = next({ dir, press: t === 0 ? 'dash' : '' });
        assert.ok(dash.projectedStep * dir > 0);
      }
    }
});

test('movement camera frames the real owner and never rolls around the pair on a long strafe', () => {
  for (const seat of [0, 1])
    for (const guard of [true, false]) {
      const advance = cameraMatch(seat);
      let prev = advance({});
      for (let n = 0; n < 130; n++) {
        const f = advance({ guard: guard && n < 96, dir: 1 });
        assert.ok(f.right.z * f.laneSign > 0.33, 'screen right inverted on tick ' + n);
        assert.ok((f.z - prev.z) * f.right.z >= -0.001, 'D moved left on tick ' + n);
        // The first E frame cuts to the other shoulder for player two.
        if (!(seat && guard && n === 0))
          assert.ok(f.right.dot(prev.right) > 0.996, 'yaw snapped on tick ' + n);
        assert.ok(Math.abs(f.center) < 0.27, 'camera stayed on the double on tick ' + n);
        assert.ok(Math.abs(f.x) < 0.92);
        if (guard && n === 96) assert.ok(f.eye.distanceTo(prev.eye) < 0.55, 'reveal camera jumped');
        prev = f;
      }
    }
});

test('releasing E after a pass and then pressing D keeps a steady screen direction', () => {
  for (const seat of [0, 1])
    for (const delay of [0, 10, 32]) {
      const advance = cameraMatch(seat);
      let previous;
      for (let i = 0; i < 80; i++) previous = advance({ guard: true, depth: -1 });
      for (let i = 0; i < 95; i++)
        previous = advance({ guard: true }, { press: i === 2 ? 'super' : '' });
      for (let i = 0; i < delay + 60; i++) {
        const f = advance({ dir: i >= delay ? 1 : 0 });
        assert.ok(f.eye.distanceTo(previous.eye) < 0.55, 'camera snap on reveal ' + i);
        assert.ok(f.right.dot(previous.right) > 0.996, 'unexpected turn ' + i);
        if (i >= delay)
          assert.ok((f.z - previous.z) * f.right.z > 0.01, 'D went left after reveal ' + i);
        previous = f;
      }
    }
});

test('after a sidestep the resting camera stays put and the opposite key retraces the path', () => {
  const { tick, player } = match();
  const start = player.x;
  const advance = cameraMatch(0);
  for (let i = 0; i < 105; i++) {
    tick({ dir: 1 });
    advance({ dir: 1 });
  }
  const face = advance({}).right;
  for (let i = 0; i < 100; i++) {
    tick();
    advance({});
  }
  assert.ok(face.dot(advance({}).right) > 0.98, 'letting go started an orbit');
  for (let i = 0; i < 105; i++) tick({ dir: -1 });
  assert.ok(Math.abs(player.x - start) < 2 && Math.abs(player.z) < 20);
});
test('A+L and D+L dash down the same lane as a sidestep in both seats', () => {
  for (const id of [0, 1, 2, 3])
    for (const seat of [0, 1])
      for (const dir of [-1, 1]) {
        const { player, tick } = match(seat, id, 420);
        const x = player.x;
        tick({ dir, press: 'dash' });
        for (let i = 0; i < 10; i++) tick();
        assert.ok(dir * player.z > 440 && Math.abs(player.x - x) < 1);
      }
});

test('Itachi sees over his real shoulder on either side of a pass, even through a Rasengan cut and hit', () => {
  for (const seat of [0, 1])
    for (const through of [false, true]) {
      const { b, player, rival, tick } = match(seat);
      // This chain leaves a gap for Minato's buffered Rasengan to land.
      b.netSeed = 13;
      const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
      const frame = makeDirector(camera);
      const rigs = Array.from({ length: 6 }, () => ({
        root: new THREE.Group(),
        bones: Object.fromEntries(
          ['head', 'footR', 'footL', 'handR'].map((k) => [k, new THREE.Object3D()]),
        ),
      }));
      rigs.extra = rigs.pop();
      let sawCut = false,
        sawContact = false,
        resumes = false;
      for (let t = 0; t < 170; t++) {
        const real = tick(
          { guard: true, depth: t < 80 ? (through ? -1 : 1) : 0 },
          { press: t === 82 ? 'super' : '' },
        );
        for (const [slot, f] of [
          [0, rival],
          [3, player],
          ['extra', real],
        ]) {
          const r = rigs[slot];
          r.root.position.set(f.x / 143, f.y / 143, f.z / 143);
          for (const bone of Object.values(r.bones)) bone.position.copy(r.root.position);
        }
        const cut = b.cut,
          stop = b.stop;
        const view = context.battleView(b);
        assert.equal(!!view.cut || !!view.impactSide, false);
        assert.equal(b.cut, cut);
        assert.equal(b.stop, stop);
        b.localSeat = 1 - seat;
        assert.equal(context.battleView(b), b, 'changed the rival camera');
        b.localSeat = seat;
        frame(view, rigs, b.time, 1, t === 0, false);
        if (t < 70) continue;
        const at = rigs.extra.root.position;
        const forward = rigs[0].root.position.clone().sub(at).normalize();
        const behind = at.clone().sub(camera.position);
        assert.ok(
          behind.dot(forward) > 1.65,
          'camera on the wrong side on tick ' + t + ' seat ' + seat,
        );
        assert.ok(behind.length() < 5.5, 'camera still framing the double at ' + t);
        for (const r of [rigs[0], rigs.extra]) {
          const pos = r.root.position.clone();
          pos.y += 1;
          const point = pos.project(camera);
          assert.ok(Math.abs(point.x) < 0.92 && Math.abs(point.y) < 0.9, 'lost subject ' + t);
        }
        if (cut) sawCut = true;
        if (b.impactSide) sawContact = true;
        if (sawContact && !stop) resumes = true;
      }
      assert.ok(sawCut && sawContact && resumes);
    }
});
