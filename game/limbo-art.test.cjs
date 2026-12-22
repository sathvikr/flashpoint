'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// The live rigs, effects and camera run without a window or GPU.
const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ getContext: () => brush, before() {}, setAttribute() {} });
const runtime = vm.createContext({
  Path2D: class {},
  Sound: { play() {} },
  document: { createElement: canvas, querySelector: canvas },
  flashpointWidth: 1280,
  makeComposite: () => () => {},
  makeWorld3D: () => () => {},
  addEventListener() {},
});
runtime.window = runtime;
for (const name of [
  'three.min',
  'battle',
  'paint',
  'rig',
  'heads',
  'motion',
  'direction',
  'susanoo',
  'effects',
  'lighting',
  'arena',
]) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
runtime.THREE.WebGLRenderer = class {
  constructor({ canvas }) {
    this.domElement = canvas;
    this.shadowMap = {};
  }
  setSize() {}
};
const { Battle, Stage, limboView } = vm.runInContext('({ Battle, Stage, limboView })', runtime);

function duel(opponent, seat = 0, kind = 3) {
  const b = new Battle(kind, seat ? opponent : 5, 1, true, seat ? 5 : opponent);
  b.localSeat = seat;
  b.intro = 0;
  b.time = 150;
  const owner = b.p[seat];
  const rival = b.p[1 - seat];
  const tick = (press = '') => {
    const input = [{ dir: 0, press }, { dir: 0 }];
    b.tick(seat ? input.reverse() : input);
  };
  return { b, owner, rival, tick };
}
function visible() {
  return Stage.view.rigs.limbo.filter((rig) => rig.root.visible);
}
function validView() {
  const { camera, rigs } = Stage.view;
  for (const matrix of [camera.projectionMatrix, camera.matrixWorld]) {
    assert.ok(matrix.elements.every(Number.isFinite), 'invalid camera');
  }
  for (const rig of [rigs[5], ...visible()]) {
    for (const bone of Object.values(rig.bones)) {
      assert.ok(bone.matrixWorld.elements.every(Number.isFinite), bone.name);
    }
  }
}

test('Only Madara and Sasuke see Limbo online. Only Madara sees the selected swap target.', () => {
  for (const seat of [0, 1]) {
    for (const id of [0, 1, 2, 3, 4]) {
      const { b, owner, rival } = duel(id, seat);
      b.summonLimbo(owner, rival);
      const snapshot = JSON.stringify(owner.limbo);
      for (const viewer of [seat, 1 - seat, seat]) {
        b.localSeat = viewer;
        const sees = viewer === seat || id === 2;
        assert.equal(!!limboView(b), sees);
        Stage.draw(b);
        assert.equal(visible().length, sees ? 4 : 0);
        assert.equal(visible().filter((r) => r.own.value).length, viewer === seat ? 1 : 0);
        if (viewer === seat) {
          assert.equal(visible().find((r) => r.own.value).source, b.limboTarget(owner, rival));
        }
        assert.ok(Stage.view.rigs[5].root.visible && !Stage.view.rigs.extra.root.visible);
        validView();
      }
      assert.equal(JSON.stringify(owner.limbo), snapshot, 'rendering changed the match');
      owner.limbo = [];
      Stage.draw(b);
      assert.equal(visible().length, 0);
    }
  }
});

test('Couch vision requires Sasuke. Solo battles and training use human vision.', () => {
  for (const kind of [0, 1, 2]) {
    for (const id of [0, 2]) {
      for (const seat of [0, 1]) {
        const { b, owner, rival } = duel(id, seat, kind);
        b.localSeat = 0;
        b.summonLimbo(owner, rival);
        Stage.draw(b);
        assert.equal(visible().length, id === 2 || (!seat && kind !== 1) ? 4 : 0);
        if (kind === 1) assert.ok(visible().every((r) => !r.own.value));
        for (const flag of ['ending', 'portrait', 'film', 'cut', 'solo', 'realm', 'rewind']) {
          assert.equal(limboView({ ...b, [flag]: true }), null);
        }
      }
    }
  }
});

test('Limbo depth passes stay paired through crossovers and switching between four and two shadows', () => {
  for (const count of [4, 2, 4]) {
    const { b, owner, rival } = duel(2);
    b.limboFour = count === 4;
    b.summonLimbo(owner, rival);
    for (const line of [1, 0, -1]) {
      // Exchange positions, with one frame where every shadow overlaps.
      for (const [i, shade] of owner.limbo.entries()) {
        shade.x = shade.lastX = line * (i - 1.5) * 150;
        shade.z = shade.lastZ = line * (i - 1.5) * 180;
      }
      b.time++;
      Stage.draw(b);
      const shadows = visible();
      assert.equal(shadows.length, count);
      for (const [i, rig] of shadows.entries()) {
        assert.equal(rig.source, owner.limbo[i]);
        assert.equal(!!rig.own.value, rig.source === b.limboTarget(owner, rival));
      }
      let last = 4;
      for (const rig of shadows.sort((a, b) => b.viewDepth - a.viewDepth)) {
        const depth = rig.surfaces.filter((m) => !m.material.colorWrite);
        const color = rig.surfaces.filter((m) => m.material.colorWrite);
        assert.ok(depth.length && color.length);
        assert.ok(depth.every((m) => m.renderOrder > last && m.renderOrder < color[0].renderOrder));
        assert.ok(color.every((m) => m.renderOrder === color[0].renderOrder && m.renderOrder < 5));
        last = color[0].renderOrder;
      }
    }
  }
});

test('Shadows have their own poses and materials but leave no contact decals or cast shadows', () => {
  const { b, owner, rival, tick } = duel(2);
  tick('fan');
  for (let i = 0; i < 42; i++) {
    tick();
    Stage.draw(b, 0.4);
  }
  const shadows = visible();
  assert.equal(shadows.length, 4);
  const main = Stage.view.rigs[5];
  assert.equal(new Set(shadows.map((rig) => rig.bones.footL)).size, 4);
  for (const rig of shadows) {
    assert.notEqual(rig.bones.head, main.bones.head);
    assert.ok(!rig.shadow && !rig.contact && !rig.orbs?.visible);
    assert.ok(rig.fade.value > 0 && rig.fade.value < 1);
    assert.ok(!rig.root.getObjectByName('Cast shadow'));
    rig.root.traverse((m) => {
      if (!m.isMesh) return;
      assert.ok(!m.castShadow && !m.receiveShadow && m.material.transparent);
    });
    assert.notEqual(
      rig.root.getObjectByName('cel colors').material,
      main.root.getObjectByName('cel colors').material,
    );
  }
  const chosen = shadows.find((r) => r.own.value);
  const before = [owner.x, owner.z];
  const landing = b.limboTarget(owner, rival);
  const expected = [landing.x, landing.z];
  assert.ok(b.shiftLimbo(owner, rival));
  assert.deepEqual([owner.x, owner.z], expected);
  Stage.draw(b, 0.25);
  validView();
  assert.ok(Math.abs(chosen.root.position.x * 143 - before[0]) < 0.001);
  assert.ok(Math.abs(chosen.root.position.z * 143 - before[1]) < 0.001);
  for (let i = 0; i < 12; i++) {
    tick();
    Stage.draw(b, 0.6);
    validView();
  }
  assert.ok(main.root.visible);
  assert.ok(visible().every((r) => !r.own.value));
});

test('Limbo dashes and strikes blend on the same frames as Madara, even after rollback', () => {
  const { b, owner, rival } = duel(2);
  b.limboCombat = true;
  b.summonLimbo(owner, rival);
  const before = owner.limbo[0];
  owner.axis = { x: 0.6, z: 0.8 };
  for (const mode of ['dash', 'jab', 'kick', 'cross', 'finish', 'heavy']) {
    owner.set(mode);
    owner.travelYaw = mode === 'dash' ? Math.atan2(0.6, 0.8) : null;
    const contact = mode === 'dash' ? 6 : owner.contactTick;
    for (const t of [0, 2, contact, contact + 2]) {
      const elapsed = Math.max(1, t - owner.t);
      b.time += elapsed;
      owner.t = t;
      // Four dash steps can fall between two drawn frames. Interpolate
      // just the final step, using the same continuous pose as the owner.
      const speed = mode === 'dash' && t ? 46 : 0;
      owner.x += elapsed * 0.6 * speed;
      owner.z += elapsed * 0.8 * speed;
      owner.lastX = owner.x - 0.6 * speed;
      owner.lastZ = owner.z - 0.8 * speed;
      // Rollback reconstructs the simulation object, not the skeleton.
      const { x, z, lastX, lastZ, face } = owner;
      owner.limbo[0] = { ...before, mode, x, z, lastX, lastZ, face, ax: 0.6, az: 0.8, t };
      Stage.draw(b, 0.4);
      const [shade] = visible();
      const main = Stage.view.rigs[5];
      assert.equal(shade.puppet.t, t);
      assert.equal(shade.lastMode, mode);
      assert.ok(shade.root.position.distanceTo(main.root.position) < 1e-6, mode);
      for (const key of ['chest', 'upperArmR', 'thighR', 'shinR']) {
        assert.ok(
          shade.bones[key].quaternion.angleTo(main.bones[key].quaternion) < 1e-5,
          mode + ' ' + t + ' ' + key,
        );
      }
      validView();
    }
  }
});

test('Legacy Limbo and coordinated Assault still reach full extension on tick twelve', () => {
  const { b, owner, rival } = duel(2);
  b.summonLimbo(owner, rival);
  for (const combat of [false, true]) {
    b.limboCombat = combat;
    Object.assign(owner.limbo[0], { mode: 'jab', t: 12, assault: combat });
    b.time++;
    Stage.draw(b);
    const { puppet } = visible()[0];
    assert.equal(puppet.t, puppet.contactTick);
  }
});

test('Heavenfall casts a falling rock and debris at its locked target even if the rival escapes', () => {
  const { b, owner, rival } = duel(0);
  const { x, z } = rival;
  owner.set('nova');
  owner.focusPoint = { x, z };
  rival.x += 440;
  let lastY = Infinity;
  for (const t of [12, 21, 26, 28]) {
    owner.t = t;
    b.time = 150 + t;
    Stage.draw(b);
    validView();
    const rock = Stage.view.scene.getObjectByName('Heavenfall');
    assert.ok(rock?.visible && rock.position.y < lastY);
    lastY = rock.position.y;
    assert.ok(Math.abs(rock.position.x * 143 - x) < 0.001);
    assert.ok(Math.abs(rock.position.z * 143 - z) < 0.001);
  }
  owner.t = 35;
  Stage.draw(b);
  assert.ok(!Stage.view.scene.getObjectByName('Heavenfall').visible);
  assert.ok(
    Stage.view.scene.children.some((m) => m.visible && m.isInstancedMesh && m.count === 33),
  );
});

test('A hidden shadow cannot move another player’s camera or change their controls', () => {
  function shot(x, z, mode) {
    const { b, owner, rival } = duel(0);
    b.localSeat = 1;
    b.summonLimbo(owner, rival);
    Object.assign(owner.limbo[0], { x, z, lastX: x, lastZ: z, mode, t: 4 });
    Stage.draw(b);
    assert.equal(visible().length, 0);
    const { camera } = Stage.view;
    return [...camera.matrixWorld.elements, camera.fov, Stage.strafeSign(b, false, 1)];
  }
  const left = shot(-1400, 910, 'dash');
  const right = shot(1300, -810, 'cross');
  assert.ok(left.every((n, i) => Math.abs(n - right[i]) < 1e-9));
});

test('The two flame rolls follow the shot, survive impact and clear after the burnoff', () => {
  const { b, owner, rival, tick } = duel(2);
  owner.x = owner.lastX = -620;
  rival.x = rival.lastX = 620;
  const rolls = () =>
    Stage.view.scene.children.filter((m) => m.visible && m.name === 'Majestic Destroyer Flame');
  b.shoot(owner, rival, 'super');
  let lastWidth = 0;
  for (let i = 0; i < 30; i++) {
    tick();
    if (![1, 11, 26].includes(i)) continue;
    Stage.draw(b, 0.5);
    validView();
    assert.equal(rolls().length, 2);
    const [outer, inner] = rolls();
    const size = outer.material.uniforms.size.value;
    assert.ok(size.x > lastWidth && size.y > 0 && size.z > 0);
    assert.ok(size.equals(inner.material.uniforms.size.value));
    assert.ok(outer.position.equals(inner.position));
    assert.equal(outer.position.x, (b.shots[0].x + b.shots[0].vx * 0.5) / 143);
    lastWidth = size.x;
  }
  for (let n = 0; n < 20 && b.shots.length; n++) tick();
  assert.ok(b.fx.some((e) => e.type === 'majesticWake'));
  Stage.draw(b);
  assert.equal(rolls().length, 2);
  for (let n = 0; n < 50; n++) tick();
  Stage.draw(b);
  assert.equal(rolls().length, 0);
  b.majesticWave = false;
  b.shoot(owner, rival, 'super');
  Stage.draw(b);
  assert.equal(rolls().length, 0);
});

test('Guard throw, move cut-ins and both menu views keep the sixth rig and camera finite', () => {
  for (const victory of [false, true]) {
    Stage.portrait(5, 125.3, victory);
    validView();
    assert.ok(Stage.view.rigs[5].root.visible);
    assert.equal(visible().length, 0);
  }
  for (const move of ['throw', 'barrage', 'super', 'nova']) {
    const { b, owner, rival } = duel(2);
    b.summonLimbo(owner, rival);
    owner.set(move);
    if (move === 'throw') rival.set('caught');
    if (move === 'nova') owner.focusPoint = { x: rival.x, z: rival.z };
    b.action = owner;
    if (move !== 'throw') {
      b.cut = 12;
      Stage.draw(b, 0.2);
      validView();
      assert.equal(visible().length, 0);
      b.cut = 0;
    }
    for (const t of [2, 12, 16, 19, 31]) {
      owner.t = rival.t = t;
      b.time = 160 + t;
      if (move === 'barrage') {
        if (t === 12) {
          owner.t = 8;
          b.limboAssault(owner, rival);
          owner.t = t;
        }
        b.advanceLimbo(owner, rival);
      }
      Stage.draw(b, 0.3);
      validView();
      for (const rig of visible()) assert.ok(!rig.orbs.visible);
    }
  }
});
