'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');

const brush = new Proxy({}, { get: () => () => {} });
const context = vm.createContext({
  Sound: { play() {} },
  Path2D: class {},
  document: { createElement: () => ({ getContext: () => brush }) },
});
context.window = context;
for (const name of ['three.min', 'battle', 'rig', 'motion', 'direction'])
  vm.runInContext(readFileSync(__dirname + '/' + name + '.js', 'utf8'), context, {
    filename: name,
  });
const { Battle, ARC_TICKS } = vm.runInContext('({Battle, ARC_TICKS})', context);
const { THREE, makeDirector, makeFighter3D, poseFighter } = context;
const rigs = [];
for (const id of [0, 2]) {
  rigs[id] = makeFighter3D(id);
  rigs[id].updateCloth = () => {};
}

for (const id of [0, 2]) {
  for (const seat of [0, 1]) {
    test(
      'P' +
        (seat + 1) +
        (id ? ' Sasuke' : ' Minato') +
        ' keeps a continuous view across a guarded pass and immediate jab',
      () => {
        for (const view of [0, 1])
          for (const dir of [-1, 1]) {
            const b = new Battle(3, seat ? 2 - id : id, 1, true, seat ? id : 2 - id);
            b.intro = 0;
            b.time = 200;
            b.guardSpacing = true;
            b.localSeat = view;
            const gap = dir > 0 ? 174 : 750;
            b.p[0].x = -gap / 2;
            b.p[1].x = gap / 2;
            const f = b.p[seat],
              r = b.p[1 - seat];
            const camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.042, 240);
            const frame = makeDirector(camera);
            const v = new THREE.Vector3();
            let heading, start;
            for (let t = -10; t < ARC_TICKS + 12; t++) {
              const first = t === -10;
              const glide = t >= 0 && t < ARC_TICKS;
              const input = {
                dir: glide ? dir * heading : 0,
                walk: true,
                guard: t < ARC_TICKS,
                press: t === 0 ? 'guardDash' : t === ARC_TICKS ? 'jab' : '',
              };
              const commands = [input, { dir: 0, walk: true, depth: glide && gap > 700 ? 1 : 0 }];
              b.tick(seat ? commands.reverse() : commands);
              const pos = camera.position.clone(),
                angle = camera.quaternion.clone();
              for (const actor of b.p) {
                const rig = rigs[actor.id];
                rig.root.position.set(actor.x, actor.y, actor.z).divideScalar(143);
                poseFighter(rig, actor, b, b.time, 1, first);
              }
              frame(b, rigs, b.time, 1, first, false);
              if (t < 0) {
                heading = view === seat ? frame.strafeSign : 1;
                start = rigs[id].root.position.clone().project(camera).x;
                continue;
              }
              const at = 'view ' + view + ' frame ' + t + ' direction ' + dir;
              if (glide && view === seat) assert.equal(frame.strafeSign, heading, at);
              assert.ok(pos.distanceTo(camera.position) < 0.73, 'camera jumped ' + at);
              assert.ok(angle.angleTo(camera.quaternion) < 0.114, 'lens spun ' + at);
              for (const actor of b.p)
                for (const joint of ['head', 'footL', 'footR']) {
                  rigs[actor.id].bones[joint].getWorldPosition(v).project(camera);
                  assert.ok(
                    Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1,
                    joint + ' left frame ' + at,
                  );
                }
              if (t === ARC_TICKS - 1) {
                const end = rigs[id].root.position.clone().project(camera).x;
                const rival = rigs[r.id].root.position.clone().project(camera).x;
                assert.ok((end - rival) * start < 0, 'lost cross-up ' + at);
                assert.ok(Math.abs(end - rival) > 0.14, 'landing obscured by rival ' + at);
              }
            }
            assert.ok(r.hp < 100);
          }
      },
    );
  }
}
