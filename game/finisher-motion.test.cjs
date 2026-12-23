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
for (const name of ['three.min', 'battle', 'rig', 'motion'])
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
const Battle = vm.runInContext('Battle', runtime);
const { THREE: T, makeFighter3D, poseFighter } = runtime;

// Sample the very same points used by the cutscene trails and impact burst.
function strike(r) {
  if (r.staff) return new T.Vector3(0, 0.98, 0).applyMatrix4(r.staff.matrixWorld);
  if (r.sword) return new T.Vector3(0, 0.7, 0).applyMatrix4(r.sword.matrixWorld);
  return new T.Vector3(0, -0.074, 0.03).applyMatrix4(r.bones.handR.matrixWorld);
}

test('Every finisher hits the torso on tick 22 across an oblique axis and releases into recoil', () => {
  const rigs = Array.from({ length: 6 }, (_, id) => {
    const r = makeFighter3D(id);
    if (id === 1) r.root.scale.setScalar(1.08);
    return r;
  });
  for (let attacker = 0; attacker < 6; attacker++) {
    const target = (attacker + 1) % 6;
    const b = new Battle(1, attacker, 1, true, target);
    const axis = new T.Vector3(-0.6, 0, 0.8);
    const hero = rigs[attacker], victim = rigs[target];
    hero.root.position.set(0, 0, 0);
    victim.root.position.copy(axis).multiplyScalar(1.04);
    b.p[0].set('guard');
    b.p[1].set('down');
    function pose(age) {
      b.finale = Object.freeze({ attacker, target, age, duration: 44, x: axis.x, z: axis.z, route: 'up' });
      for (const f of b.p) poseFighter(rigs[f.id], f, b, age, 0.5, false);
      return strike(hero);
    }
    const draw = pose(12);
    let previous = draw;
    for (let t = 12.5; t < 22; t += 0.5) {
      const next = pose(t);
      assert.ok(next.distanceTo(previous) < 0.38, 'tool jumped between subframes for ' + attacker);
      previous = next;
    }
    const impact = pose(22);
    const chest = new T.Vector3(0, 0.12, 0).applyMatrix4(victim.bones.chest.matrixWorld);
    assert.ok(impact.distanceTo(chest) < 0.3, 'missed target for ' + attacker);
    assert.ok(impact.distanceTo(draw) > 0.6);
    const before = victim.bones.head.getWorldPosition(new T.Vector3());
    pose(32);
    const recoil = victim.bones.head.getWorldPosition(new T.Vector3()).sub(before);
    assert.ok(recoil.dot(axis) > 0.3);
    assert.ok(pose(44).distanceTo(impact) > 0.25);
    b.p[0].set('down');
    assert.ok(impact.distanceTo(pose(22)) < 1e-6, 'KO stance leaked into strike');
    if (hero.orbs) assert.equal(hero.orbs.visible, false);
    b.finale = null;
    b.p[0].set('idle');
    poseFighter(hero, b.p[0], b, 45, 1, true);
    if (hero.orbs) assert.ok(hero.orbs.visible);
    if (!attacker) assert.ok(hero.kunai.visible);
  }
});

test('Whis keeps his robe throughout a staff finish and while taking a finisher', () => {
  const whis = makeFighter3D(1);
  const robe = whis.root.getObjectByName('Angel robe');
  const { position, normal } = robe.geometry.attributes;
  function checkRobe(frame) {
    assert.ok(robe.visible && position.array.every(Number.isFinite), 'invalid robe on ' + frame);
    assert.ok(normal.array.every(Number.isFinite), 'invalid cloth lighting on ' + frame);
    robe.geometry.computeBoundingBox();
    assert.ok(robe.geometry.boundingBox.min.y < -0.45, 'robe does not cover the knees on ' + frame);
  }
  const b = new Battle(1, 1, 1, true, 0);
  b.intro = 0;
  const f = b.p[0];
  for (const attacker of [1, 0]) {
    f.set(attacker === 1 ? 'idle' : 'down');
    for (let age = 0; age < 44; age += 0.5) {
      b.finale = { attacker, target: 1 - attacker, age, duration: 44, x: 1, z: 0, route: 'neutral' };
      poseFighter(whis, f, b, 240 + age, 0.5, age === 0);
      checkRobe('attacker ' + attacker + ', frame ' + age);
    }
    b.finale = null;
    f.set('idle');
    poseFighter(whis, f, b, 241, 1, true);
    checkRobe('gameplay');
  }
});
