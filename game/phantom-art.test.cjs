'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const brush = new Proxy({}, { get: () => () => brush });
const canvas = () => ({ getContext: () => brush });
const runtime = vm.createContext({
  Path2D: class {},
  Sound: { play() {} },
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
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const { THREE, makeDirector, makeFighter3D, poseFighter, makeEffects3D, phantomView } = runtime;
const Battle = vm.runInContext('Battle', runtime);

const rigs = [0, 1, 2, 3].map((id) => makeFighter3D(id));
rigs[1].root.scale.setScalar(1.08);
for (const rig of rigs) rig.updateCloth = () => {};

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' sees the phantom lunge, contact and fall while Sasuke keeps his real pose',
    () => {
      for (const id of [0, 1, 3]) {
        const b = new Battle(3, seat ? 2 : id, 1, true, seat ? id : 2);
        const target = b.p[seat],
          sasuke = b.p[1 - seat];
        b.intro = 0;
        target.z = -278;
        b.chooseGenjutsu(sasuke, target, 'jab');
        // The real caster can prepare a completely different move during the illusion.
        sasuke.set('susanoo');
        b.localSeat = 1 - seat;
        assert.equal(phantomView(b), b);
        b.localSeat = seat;
        const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
        const direct = makeDirector(camera);
        const duration = target.phantom;
        assert.equal(duration, 72);
        for (const t of [0, 8, 15, 16, 20, 26, 34, 42, 47, 56, 71]) {
          sasuke.x += seat ? 3 : -3;
          b.time = 400 + t;
          target.phantom = duration - t;
          const before = JSON.stringify(b.p);
          const view = phantomView(b, 0.5);
          assert.equal(view.p[1 - seat].mode, 'super');
          for (const actor of view.p) {
            const rig = rigs[actor.id];
            rig.root.position.set(actor.x, actor.y, actor.z).divideScalar(143);
            poseFighter(rig, actor, view, view.time, 3, !t);
          }
          direct(view, rigs, view.time, 1, !t, false);
          if (t === 16 || t === 26) {
            assert.equal(view.p[seat].mode, 'hit');
            const hand = rigs[2].bones.handL.getWorldPosition(new THREE.Vector3());
            const chest = rigs[id].bones.chest.getWorldPosition(new THREE.Vector3());
            assert.ok(hand.distanceTo(chest) < 0.4, 'Chidori hand missed target');
            assert.ok(Math.abs(hand.project(camera).x) < 0.81);
          }
          if (t === 56) {
            assert.equal(view.p[seat].mode, 'down');
            assert.ok(rigs[id].bones.hips.position.y < 0.25);
          }
          assert.equal(JSON.stringify(b.p), before);
        }
        b.clearGenjutsu(target);
        assert.equal(phantomView(b), b);
        assert.equal(sasuke.mode, 'susanoo');
      }
    },
  );
}

test('Only Minato sees the false kunai, which disappear immediately on release', () => {
  const b = new Battle(3, 2, 1, true, 0);
  const [sasuke, minato] = b.p;
  b.intro = 0;
  b.time = 80;
  b.rememberBlade({ owner: minato, x: 0, z: 0 });
  b.chooseGenjutsu(sasuke, minato, 'nova');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 2, 4);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const markers = [0, 1, 2, 3].map(() => ({ root: new THREE.Group() }));
  for (const { root } of markers) root.visible = false;
  markers[0].kunai = new THREE.Group();
  markers[0].kunai.name = 'Thunder kunai';
  const fx = makeEffects3D(scene, camera, markers);
  function count(seat) {
    b.localSeat = seat;
    fx.update(b, b.time);
    assert.equal(b.anchors.length, 0);
    return scene.children.filter((obj) => obj.name === 'Thunder kunai' && obj.visible).length;
  }
  assert.equal(count(0), 0);
  assert.equal(count(1), 1);
  assert.equal(count(0), 0);
  b.clearGenjutsu(minato);
  assert.equal(count(1), 0);
});

test('Suppression replaces the Ultra Instinct pose with a braced staff guard', () => {
  const b = new Battle(1, 1, 1, true, 2);
  b.intro = 0;
  const whis = b.p[0],
    rig = rigs[1];
  whis.set('guard');
  poseFighter(rig, whis, b, 0, 1, true);
  const hip = rig.bones.hips.position.y,
    bank = rig.bank;
  whis.suppressed = 240;
  poseFighter(rig, whis, b, 1, 1, true);
  assert.ok(rig.bones.hips.position.y < hip - 0.07);
  assert.ok(Math.abs(bank - rig.bank) > 0.4);
  whis.suppressed = 0;
  poseFighter(rig, whis, b, 2, 1, true);
  assert.equal(rig.bank, bank);
});
