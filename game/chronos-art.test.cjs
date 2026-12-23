'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const runtime = vm.createContext({
  Sound: { play() {} },
  document: { querySelector: () => ({ getContext: () => ({}) }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'paint', 'effects', 'arena'])
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime);
const { THREE: T, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);

function stage() {
  const b = new Battle(1, 1, 1, true, 0);
  b.intro = 0;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(1, 2, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rig = { root: new T.Group(), staff: new T.Group(), bones: { handR: new T.Group(), footR: new T.Group() } };
  const target = new T.Group();
  const fx = makeEffects3D(scene, camera, [{ root: target }, rig]);
  const strips = scene.children.find((m) => m.geometry?.attributes.color);
  const strokes = () => {
    if (!strips.visible) return [];
    const attr = strips.geometry.attributes.position;
    return attr.array.slice(0, attr.updateRanges[0].count);
  };
  const draw = () => {
    fx.update(b, b.time);
    return scene.children.filter((m) => m.visible && m.material?.uniforms);
  };
  return { b, draw, target, rig, strokes };
}

test('Prism panels coincide with all six collision planes and vanish in the private realm', () => {
  const { b, draw } = stage();
  b.prism = { x: 200, z: -50, radius: 370, age: 32, life: 148 };
  const hit = b.effect('prismHit', 570, 91, -1, '#fff', 1, 15, -50);
  hit.t = 5;
  const wall = draw().find((m) => m.name === 'Divine Prism');
  assert.equal(wall.material.depthWrite, false);
  assert.equal(wall.material.uniforms.pulse.value, 1 / 3);
  assert.equal(wall.material.uniforms.contact.value.x, 570 / 143);
  const attr = wall.geometry.attributes.position;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const projected = [];
    for (let i = 0; i < attr.count; i++) {
      const p = wall.localToWorld(new T.Vector3().fromBufferAttribute(attr, i));
      projected.push((p.x * 143 - 200) * Math.cos(a) + (p.z * 143 + 50) * Math.sin(a));
    }
    assert.ok(Math.abs(Math.max(...projected) - 370) < 0.001);
  }
  b.solo = b.realm = true;
  draw();
  assert.equal(wall.visible, false);
  b.solo = b.realm = false;
  b.fx.length = 0;
  assert.ok(draw().includes(wall));
  assert.equal(wall.material.uniforms.pulse.value, 1);
  b.prism = null;
  draw();
  assert.equal(wall.visible, false);
});

test('Whis portals follow both ends of a confirmed cross, then give way to rewind dials', () => {
  const { b, draw } = stage();
  b.foldKit = false;
  const fx = b.effect('whisPortal', -143, 99, 1, '#fff', 1, 16, 0);
  Object.assign(fx, { t: 4, toX: 143, toY: 99, toZ: 0, route: 'up', stage: 0 });
  const mouths = draw().filter((m) => m.material.uniforms.polarity);
  assert.equal(mouths.length, 2);
  assert.ok(mouths[0].position.x < 0 && mouths[1].position.x > 0);
  Object.assign(fx, { type: 'whisRecall', stage: 1 });
  const clocks = draw().filter((m) => m.material.uniforms.style?.value === 2);
  assert.equal(clocks.length, 2);
  assert.ok(mouths.every((m) => !m.visible));
  const initial = clocks[0].material.uniforms.phase.value;
  fx.t++;
  draw();
  assert.ok(clocks[0].material.uniforms.phase.value > initial);
  b.chronos = false;
  draw();
  assert.ok(clocks.every((m) => !m.visible));
});

test('Mini rewind contracts around Whis while the staff carries a smaller dial', () => {
  const { b, draw } = stage();
  const [w] = b.p;
  b.rewind = { mini: true, t: 4, duration: 16 };
  const fx = b.effect('rewind', w.x, 125, 1, '#fff', 1, 28, w.z);
  fx.t = 4;
  fx.mini = true;
  const clocks = draw().filter((m) => m.material.uniforms.style?.value === 2);
  assert.equal(clocks.length, 3);
  const staff = clocks.find((m) => m.scale.x < 0.5);
  assert.ok(Math.abs(staff.position.y - 0.98) < 0.001);
  const behind = clocks.find((m) => m !== staff && m.position.y > 0.5);
  const initial = behind.scale.x;
  b.rewind.t = fx.t = 10;
  draw();
  assert.ok(behind.scale.x < initial);
  b.rewind = null;
  b.fx.length = 0;
  draw();
  assert.ok(clocks.every((m) => !m.visible));
});

test('3.38 opponent enters the first gate, exits three ticks later and carries one clock back', () => {
  const { b, draw, target, strokes } = stage();
  b.prismKit = false;
  b.foldKit = true;
  const fx = b.effect('whisPortal', -143, 99, 1, '#fff', 1, 17, 0);
  Object.assign(fx, { targetId: 0, toX: 143, toY: 99, toZ: 0, route: 'down', stage: 2 });
  const gates = () => draw().filter((m) => m.material.uniforms.polarity);
  const first = gates();
  assert.equal(first.length, 1);
  assert.ok(first[0].position.x < 0);
  b.stop = 4;
  b.time += 20;
  assert.equal(gates().length, 1, 'hit-stop cannot open the second mouth');
  b.stop = 0;
  fx.t = 3;
  const pair = gates();
  assert.equal(pair.length, 2);
  assert.ok(pair[1].position.x > 0 && pair[1].scale.y > 1.5);
  fx.t = 11;
  assert.equal(gates().length, 1);
  assert.ok(gates()[0].position.x > 0);

  const path = [
    { x: -143, y: 0, z: 0 },
    { x: 0, y: 220, z: 0 },
    { x: 143, y: 0, z: 0 },
  ];
  Object.assign(fx, { type: 'whisRecall', duration: 15, life: 20, t: 3, path, stage: 3 });
  target.position.set(-0.78, 0.25, 0);
  const clocks = () => draw().filter((m) => m.material.uniforms.style?.value === 2);
  assert.equal(clocks().length, 1);
  const dial = clocks()[0];
  const previous = dial.material.uniforms.phase.value;
  const start = dial.position.clone();
  fx.t = 12;
  target.position.set(0.78, 0.25, 0);
  assert.equal(clocks()[0], dial);
  assert.ok(dial.material.uniforms.phase.value > previous);
  assert.ok(Math.abs(dial.position.x - start.x - 1.56) < 0.01);
  const points = strokes();
  assert.ok(points.every(Number.isFinite));
  const high = Math.max(...points.filter((v, i) => i % 3 === 1));
  path[1].y = 0;
  draw();
  assert.ok(
    strokes().some((v, i) => Math.abs(points[i] - v) > 1),
    'traces the recorded bend',
  );
  assert.ok(high > 1.5);
  fx.t = 20;
  assert.equal(clocks().length, 0);
});

test('Both chops come from the moving hand and fade before the next link', () => {
  const { b, rig, draw, strokes } = stage();
  b.foldKit = true;
  const whis = b.p[0];
  whis.set('chain');
  whis.route = 'neutral';
  for (const stage of [0, 2]) {
    whis.stage = stage;
    for (const t of [6, 9]) {
      whis.t = t;
      rig.bones.handR.position.x = 0;
      rig.bones.handR.updateMatrixWorld();
      draw();
      const a = strokes();
      assert.ok(a.length > 400 && a.every(Number.isFinite));
      rig.bones.handR.position.x = 1;
      rig.bones.handR.updateMatrixWorld();
      draw();
      const moved = strokes();
      assert.ok(a.every((v, i) => Math.abs(moved[i] - v - (i % 3 ? 0 : 1)) < 0.001));
    }
    whis.t = 15;
    draw();
    assert.equal(strokes().length, 0);
  }
});

test('W exits through the floor and S falls from the ceiling, then neutral uses upright gates', () => {
  const { b, draw, strokes } = stage();
  b.prismKit = true;
  const fx = b.effect('whisPortal', -143, 99, 1, '#fff', 1, 17, 0);
  Object.assign(fx, { t: 4, targetId: 0, toX: 143, toY: 121, toZ: 0, route: 'up', stage: 0 });
  const exit = () => draw().find((m) => m.material.uniforms.polarity?.value === -1);
  const direction = () => new T.Vector3(0, 0, 1).applyQuaternion(exit().quaternion).y;
  assert.ok(exit().position.y < 0.06 && direction() > 0.99);
  assert.ok(strokes().every(Number.isFinite));
  fx.route = 'down';
  fx.toY = 279;
  assert.ok(exit().position.y > 2.5 && direction() < -0.99);
  assert.ok(strokes().every(Number.isFinite));
  fx.route = 'neutral';
  assert.ok(Math.abs(direction()) < 0.25);
});

test('A rising kick paints a vertical crescent while a trip sweeps low across the floor', () => {
  const { b, draw, rig, strokes } = stage();
  b.prismKit = true;
  const w = b.p[0];
  w.set('kick');
  w.t = w.contactTick;
  rig.bones.footR.position.y = 1.34;
  rig.bones.footR.updateMatrixWorld();
  w.route = 'up';
  draw();
  const high = strokes();
  const span = (data, axis) => {
    const samples = data.filter((_, i) => i % 3 === axis);
    return Math.max(...samples) - Math.min(...samples);
  };
  assert.ok(high.length > 350 && high.every(Number.isFinite));
  assert.ok(span(high, 1) > 1 && span(high, 1) > 2 * span(high, 0));
  w.route = 'down';
  rig.bones.footR.position.y = 0.19;
  rig.bones.footR.updateMatrixWorld();
  draw();
  const low = strokes();
  assert.ok(low.length > 350 && low.every(Number.isFinite));
  assert.ok(span(low, 1) < 0.75 && span(low, 0) > 1.6 * span(low, 1));
});

test('The W finisher spirals upward and a landed S spike spreads over the tiles', () => {
  const { b, draw, strokes } = stage();
  b.prismKit = true;
  const hit = b.effect('hit', 0, 105, 1, '#fff', 1.65, 26, 0);
  b.time = hit.t = 8;
  Object.assign(hit, { attackerId: 1, attack: 'chain', staffStage: 3, staffRoute: 'up' });
  draw();
  assert.ok(strokes().some((v, i) => i % 3 === 1 && v > 2.9));
  b.fx.length = 0;
  const crash = b.effect('whisSlam', 0, 7, -1, '#fff', 1, 16, 0);
  b.time += 6;
  crash.t = 6;
  draw();
  const floor = strokes();
  assert.ok(floor.every(Number.isFinite));
  assert.ok(floor.some((v, i) => i % 3 !== 1 && v > 1.57));
  assert.ok(floor.every((v, i) => i % 3 !== 1 || v < 1.25));
  crash.t = 16;
  draw();
  assert.equal(strokes().length, 0);
});

test('An intercepted strike flashes on its panel and sends sparks back inside the prism', () => {
  const { b, draw, strokes } = stage();
  b.prismKit = true;
  const hit = b.effect('prismHit', 370, 117, -1, '#fff', 1, 15, 0);
  Object.assign(hit, { t: 5, blocked: true, wallX: 1, wallZ: 0 });
  draw();
  const x = strokes().filter((_, i) => i % 3 === 0);
  assert.ok(x.every(Number.isFinite));
  // Two rings lie on the wall. Sparks fly inward. The final large
  // glint faces the camera, so its corners can straddle the wall.
  assert.ok(x.slice(0, 28).every((v) => Math.abs(v - 370 / 143) < 0.001));
  const sparks = x.slice(28, -12);
  assert.ok(Math.max(...sparks) < 370 / 143);
  assert.ok(Math.min(...sparks) < 370 / 143 - 0.82);
  hit.outside = true;
  draw();
  assert.ok(strokes().filter((_, i) => i % 3 === 0).slice(28, -12).every((v) => v > 370 / 143));
  b.fx.length = 0;
  draw();
  assert.equal(strokes().length, 0);
});

test('The firing aperture expands on the intersected face, shuts and resets on reuse', () => {
  const { b, draw } = stage();
  b.prism = { x: 200, z: -50, radius: 370, age: 48, life: 132 };
  b.openPrism({ x: 870, y: 212, z: -50 }, { x: 0, y: 212, z: -50 });
  const port = b.fx.find((fx) => fx.type === 'prismPort');
  const iris = () => draw().find((m) => m.name === 'Divine Prism').material.uniforms.iris.value;
  assert.equal(iris().w, 0);
  port.t = 5;
  const aperture = iris();
  assert.equal(aperture.x, 570 / 143);
  assert.equal(aperture.y, 212 / 143);
  assert.equal(aperture.z, -50 / 143);
  assert.equal(aperture.w, port.size);
  port.t = port.life - 1;
  assert.ok(iris().w > 0 && iris().w < port.size / 4);
  b.fx = [];
  assert.equal(iris().w, 0);
});
