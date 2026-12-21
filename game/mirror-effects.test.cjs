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
const { THREE, makeEffects3D, duelFocusRig } = runtime;
const Battle = vm.runInContext('Battle', runtime);

for (const seat of [0, 1]) {
  test('Mirror hides Itachi’s footfalls and crows on seat ' + seat + ' but preserves hits', () => {
    const b = new Battle(3, seat ? 3 : 2, 1, true, seat ? 2 : 3);
    b.localSeat = seat;
    b.intro = 0;
    b.time = 210;
    const target = b.p[seat],
      caster = b.p[1 - seat];
    b.castMirror(caster, target);

    const scene = new THREE.Scene();
    // Isolate the effects batch. The two main rigs are hidden during flight,
    // and the copy continues to shed its own feathers.
    const rigs = b.p.reduce((list, f) => {
      list[f.id] = { root: new THREE.Group() };
      list[f.id].root.visible = false;
      return list;
    }, []);
    rigs.mirror = { root: new THREE.Group(), bones: { hips: new THREE.Group() }, doubleRim: {} };
    const fx = makeEffects3D(scene, new THREE.PerspectiveCamera(), rigs);
    const visible = () => {
      fx.update(b, b.time + 0.5);
      return scene.children
        .filter((m) => m.isMesh && m.visible)
        .map((m) => m.geometry.drawRange.count);
    };
    const baseline = visible();
    assert.ok(baseline.length && rigs.mirror.doubleRim.value > 0);
    assert.equal(duelFocusRig(b, rigs, caster), rigs.mirror);
    assert.equal(duelFocusRig(b, rigs, target), rigs[2]);

    b.dash(caster, target, 'dash', 0, false);
    assert.ok(b.startFlight(caster, target, {}));
    assert.deepEqual(visible(), baseline);
    b.localSeat = 1 - seat;
    assert.equal(duelFocusRig(b, rigs, caster), rigs[3]);
    assert.notDeepEqual(visible(), baseline);
    b.localSeat = seat;
    assert.deepEqual(visible(), baseline);
    b.dash(target, caster, 'dash', 0, false);
    assert.notDeepEqual(visible(), baseline);

    const hit = b.effect('hit', 143, 143, 1, '#ffb03e', 1, 15, 0);
    hit.attackerId = 3;
    hit.attack = 'jab';
    caster.set('jab');
    visible();
    assert.ok(fx.spark.intensity > 0);
    assert.deepEqual([...fx.spark.position.toArray()], [1, 1, 0]);
  });
}
