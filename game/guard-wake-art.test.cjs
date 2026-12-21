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
for (const file of ['three.min', 'battle', 'paint', 'effects', 'arena']) {
  vm.runInContext(readFileSync(join(__dirname, file + '.js'), 'utf8'), runtime);
}
const { THREE, makeEffects3D } = runtime;
const Battle = vm.runInContext('Battle', runtime);

function stage(seat) {
  const b = new Battle(3, seat ? 2 : 0, 1, true, seat ? 0 : 2);
  b.intro = 0;
  b.localSeat = seat;
  const scene = new THREE.Scene();
  const rigs = [];
  for (const f of b.p) rigs[f.id] = { root: { visible: false } };
  const fx = makeEffects3D(scene, new THREE.PerspectiveCamera(), rigs);
  const light = scene.children.find((m) => m.isPointLight);
  const strokes = scene.children.find((m) => m.geometry?.attributes.color);
  const side = b.p[seat].side;
  // A half circle of known radius makes a straight chord easy to detect.
  const e = b.effect('flashDash', -286 * side, 125, side, '#ffbf38', 1, 28, 0);
  e.guarded = true;
  e.path = Object.freeze(
    Array.from({ length: 16 }, (_, i) => {
      const a = (Math.PI * (i + 1)) / 16;
      return Object.freeze({ x: -286 * side * Math.cos(a), z: 286 * side * Math.sin(a) });
    }),
  );
  function draw(t) {
    b.time = e.t = Math.floor(t);
    fx.update(b, t);
    if (!strokes.visible) return [];
    const g = strokes.geometry;
    const { array } = g.attributes.position;
    const last = g.index.array[g.drawRange.count - 1];
    return array.slice(0, (last + 1) * 3);
  }
  return { b, e, light, draw };
}

test('the golden wake follows the arc in both directions even on a skipped or replayed frame', () => {
  for (const seat of [0, 1]) {
    const { e, draw, light } = stage(seat);
    const first = draw(14.5);
    assert.ok(first.length > 0);
    const a = e.path[13],
      b = e.path[14];
    assert.ok(Math.abs(light.position.x - (a.x + b.x) / 286) < 1e-6);
    assert.ok(Math.abs(light.position.z - (a.z + b.z) / 286) < 1e-6);
    for (let i = 0; i < first.length; i += 3)
      assert.ok(Math.hypot(first[i], first[i + 2]) > 1.2, 'streak crossed the centre');
    draw(5);
    draw(21);
    assert.deepEqual(draw(14.5), first);
    assert.equal(draw(27).length, 0);
  }
});

test('a cancelled guard dash stops at the last recorded point, including during hit-stop', () => {
  const { b, e, light, draw } = stage(0);
  e.path = e.path.slice(0, 7);
  b.stop = 3;
  const frozen = draw(6);
  assert.deepEqual(draw(6.84), frozen);
  b.stop = 0;
  b.p[0].x = 1200;
  draw(8);
  assert.ok(Math.abs(light.position.x - e.path[6].x / 143) < 1e-6);
  assert.ok(Math.abs(light.position.z - e.path[6].z / 143) < 1e-6);
  assert.equal(draw(18).length, 0);
});
