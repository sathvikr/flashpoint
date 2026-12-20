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
function match(seat = 0, id = 3, gap = 135) {
  const foe = id === 0 ? 1 : 0;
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
      const { tick, player, rival } = match(seat);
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
function cameraMatch(seat) {
  const { b, tick, player, rival } = match(seat);
  const rigs = Array.from({ length: 5 }, () => {
    const root = new THREE.Group(),
      bones = {};
    for (const name of ['head', 'footL', 'footR']) {
      const part = new THREE.Object3D();
      root.add(part);
      part.position.y = name === 'head' ? 1.65 : 0;
      bones[name] = part;
    }
    return { root, bones };
  });
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
  const direct = makeDirector(camera);
  let initial = true;
  function advance(input) {
    const real = tick(input);
    for (const f of b.p) rigs[f.id].root.position.set(f.x / 143, 0, f.z / 143);
    const extra = rigs[4].root;
    extra.visible = !!player.veil;
    if (extra.visible) extra.position.set(real.x / 143, 0, real.z / 143);
    direct(b, rigs, b.time, 1, initial, false);
    initial = false;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const project = (f) => new THREE.Vector3(f.x / 143, 1, f.z / 143).project(camera).x;
    return {
      right,
      center: (project(real) + project(rival)) / 2,
      x: project(real),
      eye: camera.position.clone(),
    };
  }
  return advance;
}
test('movement camera frames the real owner and never rolls around the pair on a long strafe', () => {
  for (const seat of [0, 1])
    for (const guard of [true, false]) {
      const advance = cameraMatch(seat);
      let prev = advance({});
      for (let n = 0; n < 130; n++) {
        const f = advance({ guard: guard && n < 96, dir: 1 });
        assert.ok(f.right.z > 0.33, 'screen right inverted on tick ' + n);
        assert.ok(f.right.dot(prev.right) > 0.996, 'yaw snapped on tick ' + n);
        assert.ok(Math.abs(f.center) < 0.27, 'camera stayed on the double on tick ' + n);
        assert.ok(Math.abs(f.x) < 0.92);
        if (guard && n === 96) assert.ok(f.eye.distanceTo(prev.eye) < 0.55, 'reveal camera jumped');
        prev = f;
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
