'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// The marker uses the real controls and projection. Only the paint surface
// is replaced so the test can inspect where the first stroke is anchored.
const positions = [];
const brush = new Proxy(
  {
    translate(x, y) {
      positions.push([x, y]);
    },
  },
  { get: (obj, key) => obj[key] ?? (() => brush) },
);
const canvas = { width: 1280, style: {}, getContext: () => brush };
const runtime = vm.createContext({
  document: { querySelector: () => canvas, createElement: () => canvas },
  Sound: { play() {} },
  flashpointWidth: 1280,
  addEventListener() {},
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'paint', 'effects', 'arena', 'controls', 'game']) {
  const source = readFileSync(join(__dirname, name + '.js'), 'utf8').split('const lettering =')[0];
  vm.runInContext(source, runtime, { filename: name + '.js' });
}
const { THREE, makeEffects3D } = runtime;
const { start, Stage, controls, keys } = vm.runInContext(
  `({
    Stage, controls, keys,
    start(mode, seat) {
      clearControls();
      kind = mode;
      battle = new Battle(mode, seat ? 2 : 0, 1, true, seat ? 0 : 2);
      battle.localSeat = mode === 3 ? seat : 0;
      battle.intro = 0;
      battle.time = 500;
      battle.netSeed = 432;
      return battle;
    }
  })`,
  runtime,
);
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
camera.position.set(0, 0, 5);
camera.updateMatrixWorld();
const fx = makeEffects3D(new THREE.Scene(), camera, []);
function draw(b) {
  positions.length = 0;
  fx.overlay(b, b.time + 0.5);
  return positions[0] ?? null;
}

test('legacy E previews follow the original directional S+U controls in both seats', () => {
  for (const mode of [0, 1, 2, 3])
    for (const seat of [0, 1]) {
      const b = start(mode, seat);
      b.escapeKit = false;
      const i = mode === 1 ? seat : 0;
      const m = b.p[seat];
      const control = controls[i];
      const key = (j) => control.down(keys[i][j], m, keys[i][j], 1, -1);
      Stage.strafeSign = (_, guard, index) => {
        assert.ok(guard);
        assert.equal(index, i);
        return -1;
      };
      let direction;
      b.raijinPreview = (f, dir) => {
        assert.equal(f, m);
        direction = dir;
        return { x: 0, z: 0 };
      };
      assert.equal(draw(b), null);
      key(10);
      if (seat && (mode === 0 || mode === 2)) {
        assert.equal(draw(b), null);
        continue;
      }
      assert.ok(draw(b));
      assert.equal(direction, 0);
      for (const button of [0, 1]) {
        key(button);
        assert.ok(draw(b));
        key(3);
        key(7);
        const command = control.read(-1);
        assert.equal(command.press, 'step');
        assert.equal(command.dir, direction);
        control.up(keys[i][button]);
        control.up(keys[i][7]);
        control.up(keys[i][3]);
      }
      if (mode === 3) {
        b.localSeat = 1 - seat;
        assert.equal(draw(b), null);
      }
      control.up(keys[i][10]);
      assert.equal(draw(b), null);
    }
});

test('both seats preview the automatic S+U landing even while dashing under guard', () => {
  for (const mode of [0, 1, 2, 3]) {
    for (const seat of [0, 1]) {
      const b = start(mode, seat);
      const i = mode === 1 ? seat : 0;
      const f = b.p[seat];
      const control = controls[i];
      control.down(keys[i][10], f);
      const seal = (f.groundSeal = { x: 20, y: 0, z: 20, seal: true, born: b.time });
      b.raijinPreview = (actor, dir) => {
        assert.equal(actor, f);
        assert.equal(dir, 0);
        return seal;
      };
      Stage.strafeSign = () => assert.fail('lateral input steered a new escape');
      for (const key of keys[i].slice(0, 2)) {
        control.down(key, f);
        assert.equal(runtime.kunaiPreview(b), seat && (mode === 0 || mode === 2) ? null : seal);
        control.up(key);
      }
      if (mode === 3) {
        b.localSeat = 1 - seat;
        assert.equal(runtime.kunaiPreview(b), null);
      }
    }
  }
});

test('an airborne preview tracks the kunai and a distant escape points along the edge', () => {
  const b = start(3, 0);
  controls[0].down('KeyE', b.p[0]);
  const blade = { x: 0, y: 0, z: 0, vx: 24, vy: 4, vz: 0 };
  b.raijinPreview = () => blade;
  const k = (360 * camera.projectionMatrix.elements[5]) / 5;
  const [x, y] = draw(b);
  assert.ok(Math.abs(x - (640 + (12 * k) / 143)) < 1e-6);
  assert.ok(Math.abs(y - (360 - (2 * k) / 143)) < 1e-6);
  b.stop = 4;
  assert.deepEqual(draw(b), [640, 360]);
  b.stop = 0;
  blade.x = 1380;
  const [right] = draw(b);
  assert.ok(right > 1150 && right < 1280);
  blade.x = -1380;
  const [left] = draw(b);
  assert.ok(left > 0 && left < 130);
  blade.z = 1200;
  const [behind, row] = draw(b);
  assert.ok(behind > 0 && behind < 640 && row > 360 && row < 720);
  b.raijinPreview = () => null;
  assert.equal(draw(b), null);
});

test('holding E selects the real warp point, including planted-only and illusion rules, without rolling', () => {
  const b = start(3, 0);
  const [m, foe] = b.p;
  m.x = -170;
  foe.x = 80;
  b.plant({ owner: m, x: 190, z: 0 });
  b.plant({ owner: m, x: -370, z: 0 });
  controls[0].down('KeyE', m);
  const seed = b.netSeed;
  assert.equal(runtime.kunaiPreview(b), b.anchors[1]);
  b.shots.push({ owner: m, mode: 'shot', x: -30, y: 130, z: 0, vx: 25, vy: 0, vz: 0 });
  // The throw only takes priority once the rival is out of pressure range.
  assert.equal(runtime.kunaiPreview(b), b.anchors[1]);
  foe.x = 310;
  assert.equal(runtime.kunaiPreview(b), b.shots[0]);
  m.set('hit');
  m.stun = 8;
  assert.equal(runtime.kunaiPreview(b), b.anchors[1]);
  b.anchors = [];
  assert.equal(runtime.kunaiPreview(b), null);
  m.falseSecurity = 90;
  m.falseBlades = [{ x: 440, z: 0, decoy: true }];
  assert.equal(runtime.kunaiPreview(b), m.falseBlades[0]);
  m.suppressed = 90;
  assert.equal(runtime.kunaiPreview(b), null);
  m.suppressed = 0;
  b.smartRaijin = false;
  assert.equal(runtime.kunaiPreview(b), null);
  assert.equal(b.netSeed, seed);
});
