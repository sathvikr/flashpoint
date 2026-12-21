'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const pen = new Proxy({}, { get: () => () => pen });
const canvas = () => ({ getContext: () => pen, before() {}, setAttribute() {} });
const runtime = vm.createContext({
  arenaIndex: 0,
  flashpointWidth: 1280,
  addEventListener() {},
  Path2D: class {},
  Sound: { play() {} },
  document: { createElement: canvas, querySelector: canvas },
});
runtime.window = runtime;
for (const name of [
  'three.min',
  'battle',
  'paint',
  'court',
  'glen',
  'world',
  'rig',
  'heads',
  'motion',
  'direction',
  'effects',
  'lighting',
  'arena',
]) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const { THREE, makeWorld3D, makeFighter3D, poseFighter, makeEffects3D } = runtime;
const { Battle, Stage } = vm.runInContext('({Battle, Stage})', runtime);

function stage() {
  const b = new Battle(1, 4, 1, true, 0);
  b.intro = 0;
  const [f, rival] = b.p;
  f.x = -110;
  rival.x = 110;
  b.orient();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
  camera.position.set(0, 2, 5);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rig = makeFighter3D(4);
  const target = new THREE.Group();
  target.visible = false;
  target.position.x = rival.x / 143;
  rig.root.position.x = f.x / 143;
  const fx = makeEffects3D(scene, camera, [{ root: target }, null, null, null, rig]);
  const marks = scene.children.find((m) => m.geometry?.attributes.color);
  function draw() {
    poseFighter(rig, f, b, b.time, 1, true);
    fx.update(b, b.time + 0.1);
    if (!marks.visible) return;
    const attr = marks.geometry.attributes.position;
    assert.ok(attr.array.subarray(0, attr.updateRanges[0].count).every(Number.isFinite));
  }
  return { b, f, draw, scene, marks };
}

test('Both stages restore on early Kamui exit and give the private Tsukuyomi scene priority', () => {
  const scene = new THREE.Scene();
  const world = makeWorld3D(scene);
  const b = new Battle(1, 4, 1, true, 3);
  const voidStage = scene.getObjectByName('The hollow between worlds');
  const fields = ['Cypress Falls', 'Twin flame limestone court'].map((name) =>
    scene.getObjectByName(name),
  );
  const leaves = scene.getObjectByName('Drifting leaves');
  const eclipse = scene.getObjectByName('Tsukuyomi • eclipse');
  for (const i of [0, 1]) {
    runtime.arenaIndex = i;
    world(1, false, b);
    assert.ok(fields[i].visible);
    b.shiftRealm(...b.p, true);
    world(1.1, false, b);
    assert.ok(voidStage.visible && !leaves.visible && fields.every((mesh) => !mesh.visible));
    const platform = scene.getObjectByName('Sunken seal');
    assert.equal(platform.position.y + platform.geometry.parameters.height / 2, 0);
    world(1.2, false, b, b.p[0], true);
    assert.ok(!voidStage.visible && eclipse.visible);
    world(1.3, false, b);
    assert.ok(voidStage.visible && !eclipse.visible);
    b.shiftRealm(...b.p, false);
    world(1.4, false, b);
    assert.ok(!voidStage.visible && leaves.visible && fields[i].visible && !fields[1 - i].visible);
  }
});

test('E alone is invisible, contacts and both directions of a warp create temporary strokes', () => {
  const { b, f, draw, marks } = stage();
  f.phaseTicks = 20;
  draw();
  assert.equal(marks.visible, false);
  for (const type of ['phase', 'rift', 'absorb', 'unfold']) {
    const event = b.effect(type, f.x, 146, 1, '#ff8124', 1, 19, f.z);
    draw();
    assert.ok(marks.visible && marks.geometry.drawRange.count > 0);
    event.t = event.life;
    b.time += event.life;
    draw();
    assert.equal(marks.visible, false);
  }
});

test('Wood, chains and vortex fire render finite geometry and retire on the correct frame', () => {
  const { b, f, draw, scene, marks } = stage();
  const point = { x: 0, y: 145, z: 0, vx: 31, vy: 0, vz: 0, age: 10, id: 4, owner: f };
  b.shots = [
    { ...point, type: 'vortex' },
    { ...point, type: 'lance' },
  ];
  draw();
  const lance = scene.getObjectByName('Wood lance');
  assert.ok(marks.visible && lance.visible);
  b.shots = [];
  draw();
  assert.ok(!lance.visible && !marks.visible);
  for (const [mode, name, peak, done] of [
    ['heavy', 'Binding links', 11, 25],
    ['nova', 'Rising thicket', 24, 47],
  ]) {
    f.set(mode);
    f.focusPoint = { x: 145, y: 0, z: 0 };
    f.t = peak;
    draw();
    const mesh = scene.getObjectByName(name);
    assert.ok(mesh.visible && mesh.count > 0);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    f.t = done;
    draw();
    assert.equal(mesh.visible, false);
  }
});

test('Forest Eruption fills the floor edge to edge, rises above a jump and retires on recovery', () => {
  const { b, f, draw, scene } = stage();
  f.energy = 100;
  const tick = () => b.tick([{ dir: 0 }, { dir: 0 }]);
  for (const [x, z] of [
    [1480, 0],
    [0, 960],
    [1480, 960],
  ]) {
    f.x = -x;
    f.z = -z;
    const rival = b.p[1];
    rival.x = x;
    rival.z = z;
    rival.inv = 60;
    b.tick([{ dir: 0, press: 'nova' }, { dir: 0 }]);
    for (let i = 0; i < 12; i++) tick();
    draw();
    const trees = scene.getObjectByName('Rising thicket');
    assert.ok(trees.visible && trees.count > 24 && trees.count <= trees.instanceMatrix.count);
    const span = Math.hypot(x, z) / 143;
    const extents = [];
    let height = 0;
    for (let i = 0; i < trees.count; i++) {
      const pose = new THREE.Matrix4();
      trees.getMatrixAt(i, pose);
      const e = pose.elements;
      assert.ok(e.every(Number.isFinite));
      assert.ok(Math.abs(e[12]) <= 1480 / 143 + 0.001 && Math.abs(e[14]) <= 960 / 143 + 0.001);
      extents.push((e[12] * x + e[14] * z) / Math.hypot(x, z));
      height = Math.max(height, e[5]);
    }
    assert.ok(Math.min(...extents) < -span + 0.7 && Math.max(...extents) > span - 0.7);
    assert.ok(height > 5);
    for (let i = 0; i < 19; i++) tick();
    draw();
    assert.ok(!trees.visible);
    f.energy = 100;
  }
});

// Capture the live scene at presentation time. Both halves of the couch
// view share the same rigs, camera and world, so inspect each before reuse.
const passes = [];
runtime.makeComposite = (renderer) => (scene, camera, b, rigs) => {
  const local = b.p[b.localSeat ?? 0];
  const hidden = rigs[b.p[1 - (b.localSeat ?? 0)].id];
  passes.push({
    visible: Array.from(rigs, (rig, id) => (rig.root.visible ? id : -1)).filter((id) => id >= 0),
    leakedShadow: hidden.shadow.visible || hidden.contact.some(({ spot }) => spot.visible),
    inside: scene.getObjectByName('The hollow between worlds').visible,
    eye: camera.matrixWorld.toArray(),
    aim: hidden.root.position.toArray(),
    x: rigs[local.id].root.position.x,
    aspect: camera.aspect,
    pane: renderer.scissor && renderer.viewport,
    anchorCount: b.anchors.length,
    dust: b.fx.some((e) => e.type === 'dust'),
  });
};
THREE.WebGLRenderer = class {
  constructor({ canvas }) {
    this.domElement = canvas;
    this.shadowMap = {};
  }
  setSize(width, height) {
    Object.assign(this.domElement, { width, height });
  }
  setViewport(...bounds) {
    this.viewport = bounds;
  }
  setScissor(...bounds) {
    assert.deepEqual(bounds, this.viewport);
  }
  setScissorTest(enabled) {
    this.scissor = enabled;
  }
};
function drawViews(b) {
  passes.length = 0;
  Stage.draw(b, 1);
  return passes.slice();
}
function separated(kind, obitoSeat) {
  const b = new Battle(kind, obitoSeat ? 0 : 4, 1, true, obitoSeat ? 4 : 0);
  b.intro = 0;
  b.time = 175;
  b.p[1].z = 150;
  b.orient();
  const owner = b.p[obitoSeat],
    rival = b.p[1 - obitoSeat];
  b.riftStep(owner, rival, { press: 'step' });
  assert.ok(owner.riftEscape);
  b.anchors.push({ x: 110, z: 60, owner: rival, life: 84 });
  b.effect('dust', owner.x, 0, 1, '#ffffff', 1, 12, owner.z);
  return b;
}

test('S+U keeps the rival, shadows, aim and camera private for either host and in CPU play', () => {
  for (const kind of [0, 3]) {
    for (const owner of [0, 1]) {
      for (const seat of kind === 3 ? [0, 1] : [0]) {
        const b = separated(kind, owner);
        b.localSeat = seat;
        const actor = b.p[seat],
          absent = b.p[1 - seat];
        assert.equal(Stage.strafeSign(b, false, 0), actor.face);
        const [first] = drawViews(b);
        assert.deepEqual(first.visible, [actor.id]);
        assert.equal(first.inside, owner === seat);
        assert.equal(first.anchorCount, owner === seat ? 0 : 1);
        assert.equal(first.dust, false);
        assert.equal(first.leakedShadow, false);
        assert.equal(first.aspect, 16 / 9);
        const right = new THREE.Vector3().setFromMatrixColumn(Stage.view.camera.matrixWorld, 0);
        const step = b.walkVector(actor, absent, { dir: Stage.strafeSign(b, false, 0) }, 1);
        assert.ok(step.x * right.x + step.z * right.z > 0.9);
        absent.x += 300;
        absent.z -= 120;
        absent.mode = 'charge';
        const [second] = drawViews(b);
        assert.deepEqual(second.eye, first.eye);
        assert.deepEqual(second.aim, first.aim);
        actor.x -= 220;
        const [moved] = drawViews(b);
        assert.notDeepEqual(moved.eye, first.eye);
        assert.ok(Math.abs(moved.x - actor.x / 143) < 1e-6);
        assert.equal(b.realm, 0);
        assert.equal(b.p[1 - seat], absent);
      }
    }
  }
});

test('Shared play gives both pilots a camera and restores the full field on exit', () => {
  for (const kind of [1, 2]) {
    const b = separated(kind, kind % 2);
    const panes = drawViews(b);
    assert.equal(panes.length, 2);
    for (const [seat, pane] of panes.entries()) {
      const actor = b.p[seat];
      assert.deepEqual(pane.visible, [actor.id]);
      assert.deepEqual(pane.pane, [640 * seat, 0, 640, 720]);
      assert.equal(pane.aspect, 8 / 9);
      assert.equal(pane.inside, actor.id === 4);
      assert.equal(Stage.strafeSign(b, false, seat), actor.face);
    }
    b.endSolo(b.p[kind % 2]);
    const [field] = drawViews(b);
    assert.equal(field.aspect, 16 / 9);
    assert.equal(field.pane, false);
    assert.deepEqual(field.visible, [0, 4]);
    assert.equal(field.inside, false);
    b.shiftRealm(b.p[kind % 2], b.p[1 - (kind % 2)], true);
    const [both] = drawViews(b);
    assert.equal(both.inside, true);
    assert.deepEqual(both.visible, [0, 4]);
  }
});

test('The outside camera follows the real Itachi during E while Obito is away', () => {
  const b = new Battle(3, 4, 1, true, 3);
  b.intro = 0;
  b.localSeat = 1;
  const [obito, itachi] = b.p;
  b.conceal(itachi);
  b.riftStep(obito, itachi, { press: 'step' });
  itachi.veil.x -= 190;
  const [outside] = drawViews(b);
  assert.deepEqual(outside.visible, [3]);
  assert.ok(Math.abs(outside.x - itachi.veil.x / 143) < 1e-6);
  b.localSeat = 0;
  const [inside] = drawViews(b);
  assert.deepEqual(inside.visible, [4]);
});

test('A legacy escape hides Obito briefly without changing the stage or splitting the display', () => {
  const b = new Battle(1, 0, 1, true, 4);
  b.intro = 0;
  b.kamuiUpdate = false;
  b.riftStep(b.p[1], b.p[0], { press: 'step' });
  const views = drawViews(b);
  assert.equal(views.length, 1);
  assert.equal(views[0].inside, false);
  assert.equal(views[0].aspect, 16 / 9);
  assert.deepEqual(views[0].visible, [0]);
});
