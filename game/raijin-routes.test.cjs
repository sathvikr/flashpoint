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

function cast(d, key) {
  const { m, r, b, tick } = d;
  // The all-blade Rasengan route belongs to the pre-Flash Dance rules.
  const legacy = key === 'barrage';
  if (legacy) {
    b.flashDance = false;
    b.specialTiers = false;
  }
  m.energy = 100;
  tick(key);
  assert.equal(m.mode, 'super');
  assert.equal(m.energy, legacy ? 50 : 70);
  const landings = [],
    strikes = [],
    damage = [];
  for (let i = 0; i < 300 && m.mode === 'super'; i++) {
    const old = r.hp;
    const t = m.t;
    tick();
    if (t !== 8 && m.t === 8 && m.hidden) landings.push([m.x, m.z]);
    if (t !== 13 && m.t === 13) strikes.push(m.raijinRoute?.index);
    if (r.hp < old) damage.push(+(old - r.hp).toFixed(2));
  }
  assert.equal(m.mode, 'idle');
  assert.ok(!m.raijinRoute);
  assert.equal(m.energy, legacy ? 50 : 70);
  return { landings, strikes, damage };
}

for (const seat of [0, 1]) {
  const tag = 'P' + (seat + 1) + ' ';
  test(
    tag + 'I chooses the closest planted kunai to the rival in 3D, with or without a mark',
    () => {
      for (const marked of [false, true]) {
        const d = duel(seat);
        const { r, b, plant, side } = d;
        r.mark = marked;
        const far = plant(-370),
          offset = plant(400, 280),
          enemy = plant(399, 0, r);
        plant(515, -40);
        const result = cast(d, 'super');
        assert.deepEqual(result.landings, [[515 * side, -40]]);
        assert.deepEqual(result.strikes, [1]);
        assert.deepEqual(result.damage, [7.84]);
        assert.deepEqual([...b.anchors], [far, offset, enemy]);
        assert.equal(r.mark, marked);
      }
    },
  );

  test(tag + '3.12 unmarked W+I visits every owned blade once and finishes with a full Rasengan', () => {
    const d = duel(seat);
    const { r, b, plant, side } = d;
    plant(290);
    plant(-800);
    const other = plant(440, 0, r);
    plant(570);
    plant(400, -240);
    const result = cast(d, 'barrage');
    assert.deepEqual(result.landings, [
      [-800 * side, 0],
      [400 * side, -240],
      [570 * side, 0],
      [290 * side, 0],
    ]);
    assert.deepEqual(result.strikes, [1, 2, 3, 4]);
    assert.deepEqual(result.damage, [1.96, 1.96, 7.84]);
    assert.equal(b.anchors.length, 1);
    assert.equal(b.anchors[0], other);
    assert.equal(r.mark, false);
    assert.equal(r.mode, 'down');
  });

  test(tag + '3.12 W+U into W+I uses the fan landings and connects from the near pair', () => {
    const d = duel(seat);
    d.tick('fan');
    for (let t = 0; t < 64; t++) d.tick();
    assert.equal(d.b.anchors.length, 4);
    const result = cast(d, 'barrage');
    assert.equal(result.landings.length, 4);
    assert.equal(result.strikes.length, 4);
    assert.equal(result.damage.length, 2);
    assert.equal(d.b.anchors.length, 0);
  });

  test(
    tag + 'an unmarked W+L matches normal dash movement and cooldown even during hit-stop',
    () => {
      for (const cd of [0, 16]) {
        const dash = duel(seat),
          chase = duel(seat);
        for (const d of [dash, chase]) {
          d.m.cd = cd;
          d.plant(500);
          d.b.stop = 2;
          d.tick(d === dash ? 'dash' : 'chase');
        }
        for (let i = 0; i < 27; i++) {
          chase.tick();
          dash.tick();
          assert.equal(chase.m.x, dash.m.x);
          assert.equal(chase.m.mode, dash.m.mode);
          assert.equal(chase.m.cd, dash.m.cd);
          assert.equal(chase.m.hidden, 0);
          assert.equal(chase.b.anchors.length, 1);
        }
      }
    },
  );

  test(tag + 'unmarked W+L does not take over S+U as a combo escape', () => {
    const { m, tick, b, plant } = duel(seat);
    plant(610);
    m.set('hit');
    m.stun = 9;
    b.stop = 2;
    tick('chase');
    tick();
    tick();
    assert.equal(m.mode, 'hit');
    assert.equal(b.anchors.length, 1);
    tick('step');
    assert.ok(m.hidden);
    assert.equal(b.anchors.length, 0);
  });
}

test('3.12 routes skip expired kunai, follow moved ones and ignore fresh landings', () => {
  const { m, b, plant, tick } = duel();
  b.flashDance = false;
  b.specialTiers = false;
  m.energy = 100;
  plant(-500);
  plant(-500);
  plant(-300).life = 15;
  const moved = plant(130);
  tick('barrage');
  const fresh = plant(200);
  moved.x = 510;
  const hops = [];
  for (let i = 0; i < 160; i++) {
    const count = b.anchors.length;
    tick();
    if (count > b.anchors.length && m.t === 8) hops.push(m.x);
  }
  assert.deepEqual(hops, [-500, -500, 510]);
  assert.deepEqual([...b.anchors], [fresh]);
});

test('a broken 3.12 route leaves all unvisited kunai in place', () => {
  const { m, b, plant, tick } = duel();
  b.flashDance = false;
  b.specialTiers = false;
  m.energy = 100;
  plant(-500);
  const second = plant(290);
  tick('barrage');
  for (let i = 0; i < 46; i++) tick();
  assert.ok(m.hidden);
  b.breakCombo(m);
  for (let i = 0; i < 80; i++) tick();
  assert.deepEqual([...b.anchors], [second]);
  assert.ok(!m.raijinRoute);
});

test('no floor blades preserves the free aim I lunge or marked warp, W+I needs a target', () => {
  for (const marked of [false, true]) {
    const d = duel();
    d.r.mark = marked;
    const result = cast(d, 'super');
    assert.equal(result.landings.length, marked ? 1 : 0);
    assert.equal(result.damage.length, marked ? 1 : 0);
  }
  const { m, b, plant, tick, r } = duel();
  m.energy = 100;
  plant(500, 0, r);
  b.shoot(m, r, 'shot');
  tick('barrage');
  assert.match(m.notice, /KUNAI/);
  assert.equal(m.energy, 100);
  assert.equal(b.anchors.length, 1);
  assert.ok(b.shots.length);
});

test('3.12 marked W+I keeps its original four strikes and leaves the floor untouched', () => {
  const { b, m, r, plant, tick } = duel();
  b.flashDance = false;
  b.specialTiers = false;
  r.mark = true;
  m.energy = 100;
  const blade = plant(570);
  tick('barrage');
  assert.equal(m.mode, 'barrage');
  assert.equal(m.energy, 50);
  for (let i = 0; i < 160; i++) tick();
  assert.ok(r.hp < 100);
  assert.deepEqual([...b.anchors], [blade]);
  assert.equal(r.mark, true);
});
