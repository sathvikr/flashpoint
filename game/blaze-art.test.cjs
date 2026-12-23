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
for (const file of ['three.min', 'battle', 'paint', 'effects', 'arena', 'susanoo']) {
  vm.runInContext(readFileSync(join(__dirname, file + '.js'), 'utf8'), runtime);
}
const { THREE: T, makeEffects3D } = runtime;
const { Battle, PRISON_RADIUS } = vm.runInContext('({ Battle, PRISON_RADIUS })', runtime);

function stage() {
  const b = new Battle(3, 2, 1, true, 0);
  const [f, rival] = b.p;
  b.intro = 0;
  f.x = -590;
  rival.x = 590;
  b.orient();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(1, 2, 6);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const rigs = [];
  for (const actor of b.p) {
    const root = new T.Group();
    root.position.x = actor.x / 143;
    const bones = { head: new T.Group(), handL: new T.Group(), handR: new T.Group() };
    const sword = new T.Group();
    sword.position.set(0.3, 0.85, 0);
    sword.rotation.z = -Math.PI / 2;
    root.add(...Object.values(bones), sword);
    rigs[actor.id] = { root, bones, sword };
  }
  const fx = makeEffects3D(scene, camera, rigs);
  const draw = (t) => {
    f.t = t;
    b.time = 200 + t;
    for (const rig of Object.values(rigs)) rig.root.updateMatrixWorld(true);
    fx.update(b, b.time);
  };
  const visible = (name) => scene.children.find((m) => m.name === name && m.visible);
  function flames() {
    const mesh = visible('Amaterasu');
    assert.ok(mesh?.geometry.drawRange.count);
    const vertices = mesh.geometry.attributes.position;
    const points = vertices.array.subarray(0, vertices.updateRanges[0].count);
    assert.ok(points.every(Number.isFinite));
    return new T.Box3().setFromArray(points);
  }
  return { b, f, rigs, draw, visible, flames };
}

test('a missed combo trails the actual blade and raises only a partial guardian', () => {
  const { f, rigs, draw, visible, flames } = stage();
  f.set('jab');
  draw(f.contactTick);
  const near = flames();
  assert.ok(near.max.x < 0, 'flame stayed away from the distant target');
  rigs[2].sword.position.y += 0.8;
  draw(f.contactTick);
  assert.ok(flames().max.y > near.max.y + 0.7);
  f.set('chain');
  f.stage = 1;
  f.route = 'neutral';
  draw(f.contactTick);
  flames();
  const guardian = visible('Susanoo').children[0].geometry;
  const partial = guardian.drawRange.count;
  assert.ok(partial > 0 && guardian.drawRange.start > 0);
  f.set('susanoo');
  draw(19);
  assert.ok(guardian.drawRange.count > partial);
  assert.equal(guardian.drawRange.start, 0);
  f.set('idle');
  draw(50);
  assert.equal(visible('Amaterasu'), undefined);
  assert.equal(visible('Susanoo'), undefined);
});

test('Inferno twists along the shot axis and collapses at contact without opening into a wall', () => {
  const { b, f, draw, visible, flames } = stage();
  const jet = {
    type: 'dragon',
    owner: f,
    id: 2,
    mode: 'inferno',
    age: 18,
    x: 0,
    y: 164,
    z: 0,
    vx: 31,
    vy: 0,
    vz: 0,
  };
  b.shots.push(jet);
  draw(30);
  const shape = visible('Inferno breath');
  assert.ok(shape);
  assert.equal(visible('Majestic Destroyer Flame'), undefined);
  const first = flames();
  const width = first.getSize(new T.Vector3());
  assert.ok(width.x > 3 && width.z < 3.8);

  jet.age = 37;
  jet.x = 589;
  draw(49);
  assert.equal(visible('Inferno breath'), shape);
  const late = flames();
  const size = late.getSize(new T.Vector3());
  assert.ok(size.x > 5 && size.z < 3.8);
  const length = shape.material.uniforms.tail.value;
  b.breakWave(b.shots.pop());
  draw(49);
  assert.ok(flames().equals(late), 'the wake carries on the exact spiral');
  b.fx.at(-1).t = 7;
  draw(56);
  assert.ok(shape.material.uniforms.tail.value < length);
  b.fx.at(-1).t = 16;
  draw(65);
  assert.equal(visible('Inferno breath'), undefined);
  assert.equal(visible('Amaterasu'), undefined);

  b.shots.push({ ...jet, vx: 0, vz: -31, vy: -2 });
  draw(49);
  const turned = flames().getSize(new T.Vector3());
  assert.ok(turned.z > 5 && turned.x < 3.8);
});

test('legacy rooms still show the spreading inferno on both sides of contact', () => {
  const { b, f, draw, visible, flames } = stage();
  const wave = {
    type: 'majestic',
    owner: f,
    id: 2,
    mode: 'inferno',
    x: 100,
    y: 164,
    z: 100,
    vx: 31,
    vy: 0,
    vz: 0,
    age: 3,
  };
  b.shots.push(wave);
  draw(3);
  const early = flames();
  wave.age = 18;
  draw(18);
  const late = flames();
  assert.ok(late.getSize(new T.Vector3()).z > early.getSize(new T.Vector3()).z * 2);
  b.breakWave(b.shots.pop());
  draw(18);
  assert.ok(flames().equals(late));
  b.fx.length = 0;
  b.shots.push({ ...wave, mode: 'super', id: 5 });
  draw(18);
  assert.equal(visible('Amaterasu'), undefined);
});

test('the gravity warning stays at the aimed capture radius, then yields to the film', () => {
  const { b, f, draw, visible } = stage();
  f.set('prison');
  f.focusPoint = { x: 256, z: -218 };
  draw(5);
  const marker = visible('Gravity warning');
  assert.equal(marker.scale.x, PRISON_RADIUS / 143);
  assert.equal(marker.position.x, 256 / 143);
  assert.equal(marker.position.z, -218 / 143);
  const start = visible('satellite').position.y;
  draw(19);
  assert.ok(visible('satellite').position.y > start);
  b.planetAge = 0;
  draw(21);
  assert.equal(visible('Gravity warning'), undefined);
  assert.equal(visible('satellite'), undefined);
  b.planetAge = null;
  draw(5);
  assert.equal(visible('satellite').position.y, start);
  draw(34);
  assert.equal(visible('Gravity warning'), undefined);
});
