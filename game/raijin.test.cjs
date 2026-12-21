'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
  Sound: { play() {} },
});

function duel(seat = 0, rival = 2) {
  const b = new Battle(3, seat ? rival : 0, 1, true, seat ? 0 : rival);
  b.localSeat = seat;
  b.netSeed = 32761;
  b.intro = 0;
  const m = b.p[seat],
    r = b.p[1 - seat],
    side = m.side;
  m.x = -400 * side;
  r.x = 400 * side;
  const plant = (x, z = 0, owner = m) => {
    b.plant({ x: x * side, z, owner, id: owner.id, shuriken: owner.id === 2 });
    return b.anchors.at(-1);
  };
  const tick = (press = '', dir = 0) => {
    const inputs = [
      { dir, walk: true, press },
      { dir: 0, walk: true },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  return { b, m, r, plant, tick, side };
}
for (const seat of [0, 1]) {
  const tag = 'P' + (seat + 1) + ' ';
  test(
    tag + 'S+U closes the gap behind a distant rival and consumes only the highlighted kunai',
    () => {
      const { b, m, r, plant, tick } = duel(seat);
      const front = plant(290),
        far = plant(-1210),
        rear = plant(522, 12);
      const before = JSON.stringify(b);
      for (let i = 0; i < 15; i++) assert.equal(b.raijinPreview(m), rear);
      assert.equal(JSON.stringify(b), before);
      tick('step');
      assert.equal(m.x, rear.x);
      assert.equal(m.z, rear.z);
      assert.ok(m.hidden && !r.mark);
      assert.deepEqual([...b.anchors], [front, far]);
    },
  );
  test(
    tag +
      'escape during impact avoids incoming fire and ignores a mark, airborne kunai and enemy blades',
    () => {
      const { b, m, r, plant, tick, side } = duel(seat);
      r.x = -278 * side;
      r.mark = true;
      r.set('jab');
      r.link = 27;
      m.set('hit');
      m.stun = 12;
      b.stop = 3;
      plant(-130);
      plant(1000, 300);
      b.blackFire({ x: 1000 * side, z: 300 });
      plant(1200);
      const safe = plant(-1080, 580);
      plant(1410, -900, r);
      b.shoot(m, r, 'shot');
      // Put an even farther live kunai beyond the rival, clear of the jab.
      b.shots[0].x = 1310 * side;
      b.shots.push({
        owner: r,
        id: r.id,
        x: 860 * side,
        z: 0,
        y: 142,
        vx: 34 * side,
        vz: 0,
        vy: 0,
        age: 0,
        mode: 'shot',
        plantAt: 80,
      });
      assert.equal(b.raijinPreview(m), safe);
      tick('groundWarp');
      for (let i = 0; i < 7 && !m.hidden; i++) tick();
      assert.equal(m.x, safe.x);
      assert.equal(m.z, safe.z);
      assert.ok(!m.stun && !r.link && r.mark);
      assert.ok(!b.anchors.includes(safe));
      assert.ok(b.shots.some((s) => s.owner === m));
    },
  );
  test(
    tag + 'offensive cancel keeps Minato in reach, while a hostile dash makes him retreat',
    () => {
      for (const escape of [false, true]) {
        const { b, m, r, plant, tick, side } = duel(seat);
        r.x = -260 * side;
        const back = plant(-145),
          far = plant(1050);
        if (escape) {
          r.set('dash');
          r.vx = -44 * side;
        } else {
          r.set('hit');
          r.stun = 12;
          m.link = 29;
          b.shoot(m, r, 'shot');
        }
        const chosen = escape ? far : back;
        assert.equal(b.raijinPreview(m), chosen);
        tick('step');
        assert.equal(m.x, chosen.x);
      }
    },
  );
  test(
    tag + 'manual aim still works across a rotated arena and a safe single throw keeps priority',
    () => {
      const { b, m, r, plant, side } = duel(seat);
      m.x = r.x = 0;
      m.z = -400 * side;
      r.z = 400 * side;
      b.orient();
      const back = plant(60, 505 * side),
        front = plant(-310, 240 * side);
      assert.equal(b.raijinPreview(m), back);
      assert.equal(b.raijinPreview(m, -side), front);
      assert.equal(b.raijinPreview(m, side), back);
      b.shoot(m, r, 'shot');
      assert.equal(b.raijinPreview(m), b.shots[0]);
      m.suppressed = 80;
      assert.equal(b.raijinPreview(m), null);
    },
  );
}
test('a safe grounded choice wins over a single throw crossing black fire, and A/D can override it', () => {
  const { b, m, r, plant } = duel();
  const rear = plant(512);
  b.shoot(m, r, 'shot');
  const shot = b.shots[0];
  shot.x = 40;
  b.blackFire(shot);
  assert.equal(b.raijinPreview(m), rear);
  assert.equal(b.raijinPreview(m, -1), shot);
  b.zones.length = 0;
  assert.equal(b.raijinPreview(m), shot);
});
test('an opponent in solo Kamui cannot be located by teleport preview', () => {
  const { b, m, r, plant } = duel(0, 4);
  plant(-900);
  const rear = plant(519);
  b.riftStep(r, m, { press: 'step' });
  r.x = -780;
  assert.equal(b.raijinPreview(m), rear);
});
test('an automatic escape respects the depth axis and never teleports to a shuriken', () => {
  const { b, m, r, plant } = duel();
  plant(1390, 850, r);
  plant(-55);
  const far = plant(275, 940);
  m.set('hit');
  m.stun = 9;
  assert.equal(b.raijinPreview(m), far);
});
test('the final planted kunai remains a valid escape even if every landing is dangerous', () => {
  const { b, m, plant, tick } = duel();
  const only = plant(740, 440);
  b.blackFire(only);
  m.set('hit');
  m.stun = 12;
  assert.equal(b.raijinPreview(m), only);
  tick('groundWarp');
  assert.equal(m.x, only.x);
  assert.equal(b.anchors.length, 0);
});
test('decoys stay believable and Mirror Genjutsu cannot reveal the hidden caster', () => {
  const { b, m, r, plant } = duel();
  plant(-1210);
  m.falseSecurity = 150;
  const ghost = { x: 526, z: 0, decoy: true };
  m.falseBlades = [ghost];
  assert.equal(b.raijinPreview(m), ghost);
  const d = duel(0, 3);
  d.b.castMirror(d.r, d.m);
  const target = d.b.mirror.copy;
  const visible = d.plant(target.x + 125);
  d.plant(960);
  d.r.x = 840;
  assert.equal(d.b.raijinPreview(d.m), visible);
});
test('a legacy ruleset keeps its seeded roll, and preview never consumes one', () => {
  const { b, m, plant } = duel();
  b.smartRaijin = false;
  const one = plant(278);
  plant(510);
  let rolls = 0;
  b.roll = () => {
    rolls++;
    return 0;
  };
  assert.equal(b.raijinPreview(m), null);
  assert.equal(rolls, 0);
  assert.equal(b.bladeTarget(m), one);
  assert.equal(rolls, 1);
});
