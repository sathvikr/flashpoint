'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const brush = new Proxy({}, { get: () => () => brush });
const runtime = vm.createContext({
  document: { querySelector: () => ({ getContext: () => brush }) },
});
runtime.window = runtime;
for (const name of ['three.min', 'battle', 'paint', 'susanoo', 'planetfilm']) {
  vm.runInContext(readFileSync(join(__dirname, name + '.js'), 'utf8'), runtime, {
    filename: name + '.js',
  });
}
const { THREE: T, makePlanetFilm } = runtime;
function setup() {
  const arena = new T.Scene();
  const rigs = [0, 1, 2, 3, 4, 5].map((id) => {
    const root = new T.Group(),
      head = new T.Group(),
      shadow = new T.Group();
    shadow.name = 'Cast shadow';
    head.position.set(0.07, 1.72, 0.1);
    root.add(head, shadow);
    root.position.set(id * 2, 0.3, -1);
    root.rotation.y = id * 0.3;
    root.scale.setScalar(1 + id * 0.01);
    root.visible = id % 2 === 0;
    arena.add(root);
    return { root, head, shadow };
  });
  arena.updateMatrixWorld();
  const film = makePlanetFilm(arena, rigs);
  const order = arena.children.map((m) => m.uuid);
  const transforms = rigs.map((r) => r.root.matrixWorld.clone());
  const b = { p: [{ id: 1 }, { id: 2 }], time: 61, beat: { at: 61 } };
  function verify() {
    assert.deepEqual(
      arena.children.map((m) => m.uuid),
      order,
    );
    for (const [i, { root, shadow }] of rigs.entries()) {
      assert.equal(root.parent, arena);
      assert.equal(root.visible, i % 2 === 0);
      assert.ok(root.matrixWorld.equals(transforms[i]));
      assert.ok(shadow.visible);
    }
    assert.equal(b.beat.at, 61);
  }
  function at(t) {
    let shot;
    film(
      (scene, camera) => {
        scene.updateMatrixWorld();
        const giant = scene.getObjectByName('Winged Susanoo');
        const crust = scene.getObjectByName('Chibaku Tensei crust');
        const crown = scene.getObjectByName('Amaterasu crown');
        const meshes = [];
        scene.traverseVisible((mesh) => {
          if (mesh.isMesh) {
            meshes.push(mesh);
            assert.ok(mesh.matrixWorld.elements.every(Number.isFinite));
          }
        });
        if (t < 131) {
          const borrowed = rigs[t >= 34 && t < 74 ? 1 : 2];
          assert.ok(borrowed.root.visible);
          assert.equal(borrowed.shadow.visible, false);
        }
        shot = {
          giant: giant.visible,
          crust: meshes.includes(crust),
          crown: meshes.includes(crown),
          camera: camera.matrixWorld.toArray(),
          position: giant.visible && giant.matrixWorld.toArray(),
          joints:
            giant.visible && Array.from(giant.children[0].children[0].material.uniforms.pose.value),
          count: scene.children.length,
        };
      },
      b,
      61,
      t,
    );
    verify();
    return shot;
  }
  return { at, film, b, verify };
}
test('Chibaku Tensei gathers rocks, ignites them, cuts through and clears for the orbital blast', () => {
  const { at } = setup();
  const eye = at(28);
  assert.ok(!eye.giant && !eye.crust && !eye.crown);
  const lift = at(47);
  assert.ok(lift.crust && !lift.crown);
  const blaze = at(110);
  assert.ok(blaze.crust && blaze.crown && !blaze.giant);
  const cleave = at(177.25);
  assert.ok(cleave.giant && cleave.crust && cleave.crown);
  assert.ok(cleave.joints.every(Number.isFinite));
  const after = at(210);
  assert.ok(!after.giant && !after.crust && !after.crown);
  assert.deepEqual(at(177.25), cleave);
  assert.deepEqual(at(28), eye);
});
test('a failed cinematic render restores both arena rigs, cast shadows and original order', () => {
  const { film, b, verify } = setup();
  for (const t of [17, 40, 109]) {
    assert.throws(
      () =>
        film(
          () => {
            throw Error('unexpected render failure');
          },
          b,
          61,
          t,
        ),
      /unexpected render failure/,
    );
    verify();
  }
});
