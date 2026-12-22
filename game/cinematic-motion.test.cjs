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
const { THREE, makeFighter3D, poseFighter } = runtime;
const rigs = [];
function pose(actor, battle, reset) {
  const rig = (rigs[actor.id] ??= makeFighter3D(actor.id));
  rig.root.position.set(actor.x, actor.y, actor.z).divideScalar(143);
  poseFighter(rig, actor, battle, battle.time, 1, reset);
  const local = (bone) => rig.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  const bones = rig.bones;
  return {
    left: local(bones.handL),
    right: local(bones.handR),
    head: local(bones.head),
    hips: local(bones.hips),
    curl: -bones.index.rotation.z,
  };
}

// Sample motion independently of the battle's root translations.
function poses(id, move = 'throw') {
  const battle = new Battle(3, id, 1, true, 0);
  battle.intro = 0;
  battle.sixPaths = true;
  const [f, victim] = battle.p;
  f.x = -[0, 0, 206, 145, 165, 150][id];
  f.z = victim.z = victim.x = 0;
  battle.orient();
  f.set(move);
  if (move === 'throw') {
    victim.set('caught');
    victim.thrower = id;
  }
  const length = move === 'throw' ? 46 : move === 'barrage' ? 53 : 80;
  return Array.from({ length }, (_, t) => {
    f.t = victim.t = t;
    battle.time = t + 210;
    const sample = pose(f, battle, !t);
    if (move === 'throw') sample.victim = pose(victim, battle, !t);
    return sample;
  });
}

test('Sasuke closes his free hand in two stages as the victim buckles', () => {
  const p = poses(2);
  assert.ok(p[21].left.y > p[0].left.y + 0.12);
  assert.ok(p[21].curl < 0.1 && p[30].curl > 0.85 && p[44].curl > p[30].curl + 0.1);
  assert.ok(p[30].victim.head.y < p[21].victim.head.y - 0.08);
  assert.ok(p[44].victim.head.y < p[30].victim.head.y - 0.07);
  for (const frame of p) assert.ok(frame.right.z < 0.15, 'sword remains behind the grab');
});

test('Itachi reforms with the striking hand drawn back and cuts after the flock', () => {
  const p = poses(3);
  assert.ok(p[4].curl < 0.1 && p[4].left.y > 1.26);
  assert.ok(p[18].victim.head.y < p[4].victim.head.y - 0.1);
  assert.ok(p[36].left.z < -0.2 && p[44].left.z > 0.75);
});

test('Obito pulls the chain above his shoulder and slams the target at tick 40', () => {
  const p = poses(4);
  assert.ok(p[0].right.z > 0.75 && p[25].right.z < 0.2);
  assert.ok(p[29].right.y > p[29].head.y);
  assert.ok(p[40].right.y < p[29].right.y - 0.7);
  assert.ok(p[40].victim.hips.y < p[29].victim.hips.y - 0.35);
});

test('Madara draws his palm in for Universal Pull and opens it for the blast', () => {
  const p = poses(5);
  assert.ok(p[0].left.z > 0.75 && p[18].left.z < 0.2 && p[44].left.z > 0.8);
  assert.ok(p[0].curl < 0.1 && p[18].curl > 0.65 && p[44].curl < 0.1);
});

test('Madara leads the overhead cleave with his body and locks the aim at tick 14', () => {
  const p = poses(5, 'barrage');
  assert.ok(p[16].left.y > p[16].head.y);
  assert.ok(p[24].left.y < p[16].left.y - 1.1);
  assert.ok(p[52].hips.y > p[24].hips.y + 0.21);
  const b = new Battle(3, 5, 1, true, 0);
  b.intro = 0;
  b.sixPaths = true;
  b.axis = { x: 1, z: 0 };
  const f = b.p[0];
  f.set('barrage');
  f.aim = { x: 0, z: 1 };
  f.t = 13;
  pose(f, b, true);
  assert.ok(Math.abs(Math.sin(rigs[5].root.rotation.y)) > 0.99);
  f.t = 14;
  pose(f, b, true);
  assert.ok(Math.abs(Math.cos(rigs[5].root.rotation.y)) > 0.99);
});

test('each meteor gets a distinct, progressively stronger downbeat', () => {
  const p = poses(5, 'nova');
  for (const t of [28, 41, 54]) {
    assert.ok(p[t - 7].left.y > 1.9);
    assert.ok(p[t].left.y < p[t - 7].left.y - 0.7);
  }
  assert.ok(p[28].left.y > p[41].left.y && p[41].left.y > p[54].left.y);
});
