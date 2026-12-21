'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
function effectsRuntime() {
  const runtime = vm.createContext({
    Sound: { play() {} },
    document: { querySelector: () => ({ getContext: () => ({}) }) },
  });
  runtime.window = runtime;
  for (const name of ['three.min', 'battle', 'paint', 'effects', 'arena']) {
    const code = readFileSync(join(__dirname, name + '.js'), 'utf8');
    vm.runInContext(code, runtime, { filename: name + '.js' });
  }
  return runtime;
}

test('stacked kunai share a marker until the last blade fades or Whis rewinds', () => {
  const runtime = effectsRuntime();
  const { THREE, makeEffects3D } = runtime;
  const b = vm.runInContext('new Battle(1, 0, 1, true, 1)', runtime);
  b.intro = 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 3, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const kunai = new THREE.Group();
  kunai.name = 'Thunder kunai';
  const fx = makeEffects3D(scene, camera, [
    { kunai, root: { visible: false } },
    { root: { visible: false } },
  ]);
  const blades = () => {
    fx.update(b, b.time);
    return scene.children.filter((m) => m.name === kunai.name && m.visible);
  };
  b.plant({ owner: b.p[0], x: 0, z: 0 });
  const landing = blades()[0].scale.x;
  const advance = (n) => {
    for (let i = 0; i < n; i++) b.tick([{ dir: 0 }, { dir: 0 }]);
  };
  advance(30);
  const settled = blades()[0].scale.x;
  assert.ok(landing > settled);
  for (const x of [0, 0, 45, 150]) b.plant({ owner: b.p[0], x, z: 0 });
  advance(30 * 60 - 30 - 60);
  assert.equal(b.anchors.length, 5);
  assert.equal(blades().length, 3);
  assert.equal(blades()[0].scale.x, settled);
  advance(60);
  assert.equal(b.anchors.length, 4);
  assert.equal(blades().length, 3);
  advance(29);
  assert.ok(blades().every((blade) => blade.scale.x < settled));
  advance(1);
  assert.equal(blades().length, 0);
  b.plant({ owner: b.p[0], x: 0, z: 0 });
  assert.equal(blades().length, 1);
  b.p[1].energy = 90;
  b.tick([{ dir: 0 }, { dir: 0, press: 'nova' }]);
  advance(100);
  assert.equal(blades().length, 0);
});

test('Rasengan Drop renders its ground burst and the strike on a concealed double', () => {
  const runtime = effectsRuntime();
  const { THREE, makeEffects3D } = runtime;
  const b = vm.runInContext('new Battle(3, 3, 1, true, 0)', runtime);
  b.intro = 0;
  b.localSeat = 0;
  b.p[0].x = -68;
  b.p[1].x = 68;
  const rigs = [0, 1, 2, 3, 4, 3].map(() => ({ root: { visible: false } }));
  const fx = makeEffects3D(new THREE.Scene(), new THREE.PerspectiveCamera(), rigs);
  b.p[0].mark = true;
  for (let i = 0; i < 120 && !(b.p[1].mode === 'nova' && b.p[1].t === 20); i++) {
    b.tick([
      { dir: 1, depth: 0, guard: true, walk: true },
      { dir: 0, depth: 0, walk: true, press: i === 0 ? 'nova' : '' },
    ]);
  }
  assert.equal(b.p[1].mode, 'nova');
  assert.equal(b.p[1].t, 20);
  assert.ok(b.p[0].veil && b.p[0].hp < 100);
  assert.equal(b.fx.filter((e) => e.type === 'hit').length, 2);
  fx.update(b, b.time + 0.5);
});

test('one failed render leaves a scheduled frame, active controls and a clean HUD', () => {
  const source = readFileSync(join(__dirname, 'game.js'), 'utf8');
  let next,
    frames = 0,
    ticks = 0,
    resets = 0;
  const context = vm.createContext({
    requestAnimationFrame(cb) {
      next = cb;
    },
    tick() {
      ticks++;
    },
    play() {
      if (++frames === 1) throw Error('bad effect');
    },
    screenName: 'fight',
    battle: { p: [] },
    menuTicks: 30,
    c: {
      setTransform() {},
      reset() {
        resets++;
      },
    },
    surface: {},
    Sound: {},
    Stage: { view: {} },
    regions: [],
  });
  const run = vm.runInContext(
    source.slice(source.indexOf('let prev ='), source.indexOf('const lettering')) + '\nloop',
    context,
  );
  assert.throws(() => run(100), /bad effect/);
  assert.equal(typeof next, 'function');
  next(117);
  assert.equal(frames, 2);
  assert.equal(ticks, 1);
  assert.equal(resets, 1);
});
