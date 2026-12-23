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
for (const name of ['three.min', 'battle', 'rig', 'motion']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, { filename: name });
}
const Battle = vm.runInContext('Battle', runtime);
const rig = runtime.makeFighter3D(1);
rig.root.scale.setScalar(1.08);
rig.updateCloth = () => {};
const local = (bone, y = 0) =>
  rig.root.worldToLocal(new runtime.THREE.Vector3(0, y, 0).applyMatrix4(bone.matrixWorld));

function sample(mode, { route = 'neutral', stage = 0, side = 1, legacy = false } = {}) {
  const b = new Battle(1, 1, 1, true, 0);
  b.intro = 0;
  if (legacy) b.foldKit = false;
  const [w, rival] = b.p;
  w.set(mode);
  if (mode === 'step') b.rewind = { mini: true };
  if (mode === 'guardDash') {
    w.stepLane = { arc: true, turn: side };
    w.drift = { x: 0, z: -side * 20 };
  }
  w.x = -57;
  rival.x = 57;
  rival.z = w.z = 0;
  b.orient();
  w.route = route;
  w.stage = stage;
  w.finisher = stage === 3;
  rig.root.position.set(w.x / 143, 0, 0);
  const frames = [];
  for (let t = 0; t < (w.move?.[2] ?? 22); t++) {
    w.t = b.time = t;
    runtime.poseFighter(rig, w, b, t, 1, t === 0);
    assert.ok(rig.staff.matrixWorld.elements.every(Number.isFinite));
    assert.ok(local(rig.staff, -0.944).y >= 0);
    frames.push({
      orb: local(rig.staff, 0.98),
      palm: local(rig.bones.handR),
      head: local(rig.bones.head),
    });
  }
  return frames;
}

test('The staff points at the prism on cast and circles overhead during the short rewind', () => {
  const wall = sample('fan');
  assert.ok(wall[9].orb.z > 1.5 && Math.abs(wall[9].orb.y - wall[9].head.y) < 0.2);
  const rewind = sample('step');
  assert.ok(rewind[6].orb.y > rewind[6].head.y + 0.65);
  assert.ok(rewind[3].orb.x - rewind[11].orb.x > 1);
  assert.ok(rewind[11].palm.z < rewind[0].palm.z - 0.29);
});

test('Instinct glides lean into both directions, then return upright', () => {
  for (const side of [1, -1]) {
    const glide = sample('guardDash', { side });
    assert.ok(glide[9].head.x * side > 0.17);
    assert.ok(Math.abs(glide[21].head.x) < 0.05);
  }
});

test('3.37 portal strikes still alternate hands and follow the launch direction', () => {
  for (const route of ['neutral', 'up', 'down']) {
    for (const stage of [0, 1, 2]) {
      const pair = sample('chain', { route, stage, legacy: true });
      assert.ok(pair[stage ? 6 : 10].orb.z > 1.2);
      assert.ok(pair[stage ? 10 : 6].palm.z > 0.52);
    }
    const finish = sample('chain', { route, stage: 3 });
    const before = finish[9].orb;
    const after = finish[14].orb;
    if (route === 'up') assert.ok(after.y - before.y > 0.6);
    if (route === 'down') assert.ok(before.y - after.y > 1.2);
    if (route === 'neutral') assert.ok(before.x - after.x > 0.7);
  }
});

test('3.38 Whis pivots in place and the little-finger edge lands on both chop frames', () => {
  for (const stage of [0, 2]) {
    for (const route of ['neutral', 'up', 'down']) {
      const b = new Battle(1, 1, 1, true, 0);
      const [w, rival] = b.p;
      b.prismKit = false;
      b.intro = 0;
      w.set('chain');
      Object.assign(w, { x: 0, z: 0, stage, route });
      rival.x = 117;
      rival.z = 0;
      b.orient();
      rig.root.position.set(0, 0, 0);
      for (let t = 0; t <= 11; t++) {
        if (t === 1) w.face = -1;
        if (t === 4) {
          rival.x = -117;
          rival.y = route === 'up' ? 63 : 13;
          b.orient();
        }
        w.t = b.time = t;
        const yaw = rig.root.rotation.y;
        runtime.poseFighter(rig, w, b, t, 1, !t);
        assert.equal(rig.root.position.length(), 0);
        if (t) assert.ok(Math.abs(rig.root.rotation.y - yaw) < 0.85);
        if (t !== 6 && t !== 9) continue;
        assert.ok(Math.sin(rig.root.rotation.y) < -0.98);
        const hand = rig.bones.handR.matrixWorld;
        const edge = new runtime.THREE.Vector3(0, 0, -1).transformDirection(hand);
        const contact = new runtime.THREE.Vector3(0, -0.11, -0.044).applyMatrix4(hand);
        const direction = (stage ? 1 : -1) * (t === 6 ? 1 : -1);
        assert.ok(direction * edge.y > 0.6);
        assert.ok(Math.abs(contact.x - rival.x / 143) < 0.12 && Math.abs(contact.z) < 0.12);
        assert.ok(contact.y - rival.y / 143 > 0.9 && contact.y - rival.y / 143 < 1.62);
      }
    }
  }
});

// Sample both routes at real hit frames, relative to the hip origin.
// These differences must survive removal of elevation and camera motion.
function routeContacts(press) {
  const b = new Battle(3, 1, 1, true, 0);
  const [w, rival] = b.p;
  b.intro = 0;
  w.x = -65;
  rival.x = 65;
  const contacts = [];
  for (let i = 0; i < 210 && contacts.length < 11; i++) {
    b.tick([
      { dir: 0, depth: 0, press: i < 80 && i % 10 === 0 ? press : '' },
      { dir: 0, depth: 0, press: '' },
    ]);
    rig.root.position.set(w.x / 143, w.y / 143, w.z / 143);
    runtime.poseFighter(rig, w, b, b.time, 1, !i);
    const foot = local(rig.bones.footR);
    assert.ok(foot.y * rig.root.scale.y + rig.root.position.y > 0);
    if (contacts.length < w.combo)
      contacts.push({
        palm: local(rig.bones.handR),
        orb: local(rig.staff, 0.98),
        foot,
        hip: local(rig.bones.hips),
      });
  }
  assert.equal(contacts.length, 11);
  return contacts;
}

test('W chambers a high kick while S hooks the ankle, including both portal exits', () => {
  const high = routeContacts('rise'), low = routeContacts('heavy');
  assert.ok(high[0].palm.y > low[0].palm.y + 0.28);
  for (const i of [1, 5, 9]) {
    assert.ok(high[i].foot.y > 1.06 && low[i].foot.y < 0.4);
    assert.ok(high[i].foot.z > 0.51 && low[i].foot.z > 0.51);
    assert.ok(high[i].hip.y > low[i].hip.y + 0.22);
  }
  // Alternation between the staff and free hand is inverted on each pair.
  for (const i of [4, 8]) {
    assert.ok(high[i].palm.z > 0.5 && low[i].palm.z < 0.15);
    assert.ok(low[i].orb.z > 1 && high[i].orb.z < -0.3);
  }
  assert.ok(high[2].orb.z > 1 && low[2].foot.z > 0.6);
  assert.ok(high[3].palm.y > 1.3 && low[3].orb.y < 0.41);
  assert.ok(high[6].orb.z > 1 && low[6].foot.y < 0.4);
  assert.ok(high[7].palm.z > 0.5 && low[7].orb.y < 0.41);
});

test('The staff winds backwards and the arm pulls in while the combat pose stays at tick zero', () => {
  for (const stage of [1, 3]) {
    const b = new Battle(1, 1, 1, true, 0);
    b.intro = 0;
    const w = b.p[0];
    w.set('chain');
    w.stage = stage;
    w.finisher = stage === 3;
    rig.root.position.set(w.x / 143, 0, w.z / 143);
    const orb = [], hand = [];
    for (let t = 0; t <= 15; t++) {
      b.staffRecall = t < 15 ? { t, duration: 15 } : null;
      b.time = t;
      runtime.poseFighter(rig, w, b, t, 1, !t);
      assert.equal(w.t, 0);
      orb.push(local(rig.staff, 0.98));
      hand.push(local(rig.bones.handR));
    }
    assert.ok(hand[0].z > hand[12].z + 0.38);
    assert.ok(orb[8].y > orb[0].y + 1 && orb[8].y > orb[14].y + 0.7);
    assert.ok(orb[14].distanceTo(orb[15]) < 0.22);
  }
});
