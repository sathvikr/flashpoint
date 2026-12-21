'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
  Sound: { play() {} },
});

const held = { dance: true, depth: -1 };
const start = { ...held, press: 'barrage' };
function duel(seat = 0, rival = 2) {
  const b = new Battle(3, seat ? rival : 0, 1, true, seat ? 0 : rival);
  b.localSeat = seat;
  b.intro = 0;
  b.netSeed = 313;
  const m = b.p[seat],
    r = b.p[1 - seat];
  m.energy = 100;
  m.x = -400 * m.side;
  r.x = 400 * m.side;
  const plant = (x, z = 0, owner = m) => {
    b.plant({ x: x * m.side, z, owner, id: owner.id, shuriken: owner.id === 2 });
    return b.anchors.at(-1);
  };
  const tick = (me = held, them = {}) => {
    const inputs = [
      { dir: 0, walk: true, ...me },
      { dir: 0, walk: true, ...them },
    ];
    b.tick(seat ? inputs.reverse() : inputs);
  };
  const until = (done, me, them) => {
    for (let i = 0; i < 90 && !done(); i++) tick(me, them);
    assert.ok(done(), 'timed out in ' + m.mode + ' vs ' + r.mode);
  };
  return { b, m, r, plant, tick, until };
}

// One close landing and two remote ones. Every pass must get back
// into range even though two of the three blades are far from the rival.
function firstHit(seat = 0) {
  const d = duel(seat);
  d.plant(-1260, 330);
  d.plant(-780, -450);
  d.plant(275);
  d.tick(start);
  d.until(() => d.r.hp < 100);
  assert.equal(d.r.hp, 97);
  assert.ok(d.b.stop > 0);
  return d;
}

for (const seat of [0, 1]) {
  const tag = 'Minato P' + (seat + 1) + ' • ';
  test(
    tag + 'holds W+I through two returns and a spinning finish, spending 3 Chakra per blade',
    () => {
      const { b, m, r, plant, tick, until } = duel(seat);
      const hub = plant(275);
      plant(-1050, 480);
      const shuriken = plant(405, 0, r);
      plant(-720, -610);
      m.energy = 9;
      tick(start);
      assert.equal(m.mode, 'dance');
      assert.equal(b.cut, 0);
      for (const [pass, hp] of [97, 94, 91].entries()) {
        until(() => r.hp <= hp);
        assert.equal(r.hp, hp);
        assert.equal(m.combo, pass + 1);
        assert.equal(m.energy, 6 - 3 * pass);
        assert.equal(b.anchors.length, 3 - pass);
        assert.equal(b.anchors.includes(hub), pass < 2);
        assert.equal(r.mark, false);
      }
      assert.equal(r.mode, 'down');
      assert.deepEqual([...b.anchors], [shuriken]);
      until(() => m.mode !== 'dance', {});
      assert.ok(!m.dance);
    },
  );

  test(tag + 'a mark anchors the return even when all planted blades are remote', () => {
    for (const marked of [false, true]) {
      const { b, m, r, plant, tick, until } = duel(seat);
      r.mark = marked;
      plant(-1280);
      plant(-990);
      tick(start);
      until(() => m.mode !== 'dance');
      assert.equal(b.anchors.length, marked ? 0 : 2);
      assert.equal(r.hp, marked ? 94 : 100);
      assert.equal(r.mark, marked);
      assert.equal(m.energy, marked ? 94 : 100);
    }
  });

  test(
    tag + 'Sasuke can break the dance on its first hit without losing the remaining blades',
    () => {
      const { b, m, r, tick, until } = firstHit(seat);
      const rest = [...b.anchors];
      tick(held, { press: 'step' });
      until(() => r.mode === 'step');
      assert.ok(r.swapCD > 0);
      for (let i = 0; i < 50; i++) tick();
      assert.equal(r.hp, 97);
      assert.deepEqual([...b.anchors], rest);
      assert.ok(!m.dance);
    },
  );
}

test('a moving rival changes the reserved kunai between passes', () => {
  const { b, r, until } = firstHit();
  const next = b.anchors.find((p) => p.x < 0);
  // Reposition the target by a full arena lane between the two attacks.
  r.x = next.x + 130;
  r.z = next.z;
  r.vx = r.vz = 0;
  until(() => b.anchors.length === 1);
  assert.equal(b.anchors[0], next);
  until(() => r.hp < 97);
  assert.equal(r.hp, 94);
});

test('tapping W+I or releasing during impact finishes only the paid pass', () => {
  for (const release of ['tap', 'hit-stop']) {
    const { b, m, r, plant, tick } = release === 'tap' ? duel() : firstHit();
    if (release === 'tap') {
      plant(-1170);
      plant(-650, 580);
      plant(275);
      tick({ press: 'barrage' });
    }
    for (let i = 0; i < 55; i++) tick({});
    assert.equal(r.hp, 97);
    assert.equal(m.energy, 97);
    assert.equal(b.anchors.length, 2);
    assert.ok(!m.dance);
  }
});

test('insufficient Chakra never consumes the next blade or grants a free hit', () => {
  for (const energy of [2, 5]) {
    const { b, m, r, tick, plant } = duel();
    m.energy = energy;
    plant(-1100);
    plant(275);
    tick(start);
    for (let i = 0; i < 65; i++) tick();
    assert.equal(b.anchors.length, energy === 2 ? 2 : 1);
    assert.equal(m.energy, 2);
    assert.equal(r.hp, energy === 2 ? 100 : 97);
    assert.ok(!m.dance);
  }
});

test('an airborne kunai and enemy shuriken cannot start the dance', () => {
  const { b, m, r, tick, plant } = duel();
  const enemy = plant(340, 0, r);
  b.shoot(m, r, 'shot');
  tick(start);
  assert.notEqual(m.mode, 'dance');
  assert.equal(m.energy, 100);
  assert.deepEqual([...b.anchors], [enemy]);
  assert.equal(b.shots.length, 1);
});

test('J during hit-stop links to melee with W held or released', () => {
  for (const input of [{ press: 'jab' }, { ...held, press: 'rise' }]) {
    const { b, m, r, tick, until } = firstHit();
    tick(input);
    until(() => r.hp < 97, {});
    assert.equal(m.mode, 'jab');
    assert.equal(m.combo, 2);
    assert.equal(b.anchors.length, 2);
  }
});

test('I after the first slash pays for the Rasengan without routing to another blade', () => {
  const { b, m, r, tick, until } = firstHit();
  tick({ press: 'super' });
  until(() => m.mode === 'super', {});
  assert.equal(m.energy, 47);
  until(() => r.hp < 97, {});
  assert.equal(r.mode, 'down');
  assert.equal(m.combo, 2);
  assert.equal(b.anchors.length, 2);
});

test('S+U during hit-stop escapes to the farthest planted blade and stops the dance', () => {
  const { b, m, r, tick, until } = firstHit();
  const escape = b.anchors.find((p) => p.x < 0);
  tick({ press: 'step', dir: 1, depth: 1 });
  until(() => m.mode === 'dash', {});
  assert.equal(m.x, escape.x);
  assert.equal(m.z, escape.z);
  for (let i = 0; i < 40; i++) tick({});
  assert.ok(!b.anchors.includes(escape));
  assert.equal(b.anchors.length, 1);
  assert.equal(m.energy, 97);
  assert.equal(r.hp, 97);
});

test('a real W+U spread fuels four slashes without extending the blink timer', () => {
  const { b, m, r, tick, until } = duel();
  tick({ press: 'fan' });
  until(() => m.mode === 'idle' && !m.link && b.anchors.length === 4, {});
  const hp = r.hp;
  tick(start);
  for (let i = 0; i < 90 && m.mode === 'dance'; i++) {
    assert.equal(!!m.inv, !!m.hidden);
    tick();
  }
  assert.equal(b.anchors.length, 0);
  assert.equal(m.combo, 4);
  assert.equal(r.hp, hp - 12);
  assert.equal(m.energy, 88);
});

test('an expired return blade cannot grant a free warp to an unmarked rival', () => {
  const { b, m, r, tick, plant } = duel();
  const away = plant(-1200);
  plant(275).life = 4;
  tick(start);
  for (let i = 0; i < 45; i++) tick({});
  assert.equal(b.anchors.length, 0);
  assert.equal(m.x, away.x);
  assert.equal(r.hp, 100);
  assert.ok(!m.dance);
});

for (const seat of [0, 1]) {
  const player = 'P' + (seat + 1) + ' ';
  test(
    player + 'S+U can return to the same ground seal through two hit pauses, even while strafing',
    () => {
      const { b, m, r, plant, tick, until } = duel(seat);
      tick({ press: 'step' });
      const seal = m.groundSeal;
      assert.ok(seal && !r.mark && !b.anchors.length);
      assert.equal(seal.x, -400 * m.side);
      assert.equal(b.raijinPreview(m), null);
      const near = plant(300, 180);
      for (const dir of [-1, 1]) {
        m.x = 250 * m.side;
        m.set('hit');
        m.stun = 12;
        r.set('jab');
        r.link = 15;
        b.stop = 2;
        assert.equal(b.raijinPreview(m, dir), seal);
        tick({ press: 'groundWarp', dir });
        until(() => m.tagged, {});
        assert.equal(m.x, seal.x);
        assert.equal(m.z, seal.z);
        assert.equal(m.stun, 0);
        assert.equal(m.groundSeal, seal);
        assert.equal(b.anchors[0], near);
        until(() => m.mode === 'idle' && r.mode === 'idle', {});
      }
      m.x = 220 * m.side;
      const far = plant(-950);
      assert.equal(b.raijinPreview(m), far);
      tick({ press: 'step' });
      assert.equal(m.x, far.x);
      assert.equal(m.groundSeal, seal);
      assert.equal(b.anchors.length, 1);
    },
  );

  test(
    player + 'S+U without an escape point can palm-mark the attacker without clearing hit stun',
    () => {
      const { b, m, r, tick, until } = duel(seat);
      m.x = 245 * m.side;
      m.set('hit');
      m.stun = 15;
      r.set('jab');
      r.link = 12;
      b.stop = 2;
      tick({ press: 'groundWarp' });
      until(() => r.mark, {});
      assert.ok(m.stun > 0 && !m.groundSeal && !m.tagged);
      assert.equal(m.mode, 'hit');
      assert.equal(r.hp, 100);
      tick({ press: 'groundWarp' });
      assert.ok(m.groundSeal && r.mark && m.stun > 0);
      assert.equal(m.groundSeal.x, m.x);
    },
  );

  test(
    player + 'Flash Dance pursues across depth, keeps 3 HP per hit and saves surplus kunai',
    () => {
      const { b, m, r, tick, plant, until } = duel(seat);
      tick({ press: 'step' });
      const seal = m.groundSeal;
      for (let i = 0; i < 9; i++) plant(-140 - i * 70, 545);
      const damage = [];
      let chasing = false;
      tick(start);
      for (let i = 0; i < 240 && m.dance; i++) {
        const hp = r.hp;
        chasing ||= !!m.dance.chasing;
        tick(held, { dir: 1 });
        if (r.hp !== hp) damage.push(hp - r.hp);
      }
      assert.ok(chasing && !m.dance);
      assert.deepEqual(damage, Array(7).fill(3));
      assert.equal(m.energy, 79);
      assert.equal(b.anchors.length, 2);
      assert.equal(m.groundSeal, seal);
    },
  );
}
test('the ground seal outlasts blades, stays separate from Flash Dance and clears on rewind', () => {
  const { b, m, r, plant, tick } = duel(0, 1);
  tick({ press: 'step' });
  const seal = m.groundSeal;
  plant(-975);
  for (let i = 0; i < 1850; i++) tick({});
  assert.ok(seal && m.groundSeal === seal && !b.anchors.length);
  tick(start);
  assert.ok(!m.dance && m.energy === 100);
  r.energy = 100;
  tick({}, { press: 'nova' });
  for (let i = 0; i < 80; i++) tick({});
  assert.equal(m.groundSeal, undefined);
});

test('an unmarked rival out of chase range costs no blades or Chakra', () => {
  const { b, m, r, tick, plant } = duel();
  plant(-520);
  tick(start);
  assert.equal(m.energy, 100);
  assert.equal(b.anchors.length, 1);
  assert.ok(!m.dance && !r.mark);
  assert.equal(m.notice, 'NO KUNAI IN REACH');
});

test('pressing U just after a guarded backstep still takes the previewed escape', () => {
  const { m, plant, tick } = duel();
  const blade = plant(-1050, 300);
  tick({ guard: true, press: 'guardDash', depth: 1 });
  assert.equal(m.mode, 'guardDash');
  tick({ guard: true, press: 'step', depth: 1 });
  assert.equal(m.mode, 'dash');
  assert.equal(m.x, blade.x);
  assert.equal(m.z, blade.z);
});

test('the arena seal is restored when a separate Kamui seal disappears', () => {
  const { b, m, r, tick } = duel(0, 4);
  tick({ press: 'step' });
  const seal = m.groundSeal;
  assert.ok(seal);
  b.shiftRealm(r, m, true);
  assert.ok(!m.groundSeal);
  m.x = -150;
  tick({ press: 'step' });
  assert.equal(m.groundSeal.x, -150);
  b.shiftRealm(r, m, false);
  assert.equal(m.groundSeal, seal);
  assert.equal(b.raijinPreview(m), seal);
});

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' W+I wins attacks on startup and contact, even against protected specials',
    () => {
      for (const [id, press] of [
        [1, 'super'],
        [1, 'barrage'],
        [2, 'jab'],
        [2, 'barrage'],
        [2, 'super'],
        [2, 'fan'],
        [3, 'shot'],
        [4, 'nova'],
      ]) {
        for (const marked of [false, true]) {
          const { b, m, r, tick, plant } = duel(seat, id);
          m.x = -65 * m.side;
          r.x = -m.x;
          r.mark = marked;
          r.energy = 100;
          if (!marked) plant(-65);
          tick(start, { press });
          for (let i = 0; i < 130 && r.hp === 100 && m.hp === 100; i++) tick();
          const label = id + ' ' + press + ' vs ' + (marked ? 'Yellow Flash' : 'Flash Dance');
          assert.equal(m.hp, 100, label);
          assert.ok(r.hp < 100, label);
          assert.equal(r.inv, 0, label);
          assert.equal(m.energy, marked ? 50 : 97, label);
          if (!marked) assert.equal(r.hp, 97, label);
          assert.equal(b.anchors.length, 0);
        }
      }
    },
  );
  test(
    'P' +
      (seat + 1) +
      ' Flash Dance protects a visible lunge from an incoming projectile and a grab',
    () => {
      const { b, m, r, tick, plant, until } = duel(seat);
      plant(252);
      tick(start);
      until(() => m.t === 5);
      assert.ok(!m.inv && !m.hidden);
      r.set('grab');
      r.t = 10;
      b.tryThrow(r, m);
      assert.equal(m.mode, 'dance');
      b.shoot(r, m, 'shot');
      const shot = b.shots[0];
      Object.assign(shot, { x: m.x, z: m.z, y: 120, vx: 0, vy: 0, vz: 0 });
      b.projectiles();
      assert.ok(shot.evaded);
      until(() => r.hp < 100);
      until(() => m.mode === 'idle', {});
      assert.equal(m.hp, 100);
    },
  );
}

test('W+I bridges paid passes and ends priority on recovery, release or a breaker', () => {
  for (const stop of ['release', 'linked', 'broken', 'empty']) {
    const { b, m, r, tick, plant, until } = duel();
    plant(240);
    plant(-935);
    if (stop === 'empty') m.energy = 3;
    tick(stop === 'release' ? { press: 'barrage' } : start);
    until(() => m.t === 10, stop === 'release' ? {} : held);
    assert.ok(b.hasFlashPriority(m));
    if (stop === 'broken') b.breakCombo(m);
    tick(stop === 'release' ? {} : held);
    assert.equal(b.hasFlashPriority(m), stop === 'linked');
    b.blackFire(m);
    b.hazards();
    if (stop === 'linked') {
      assert.equal(m.hp, 100);
      until(() => r.hp === 94);
      until(() => m.t === 11);
      assert.ok(!b.hasFlashPriority(m));
    } else assert.ok(m.hp < 100);
  }
});

test('Flash Dance leaves guard, phasing and the Whis counter intact', () => {
  for (const [id, defense] of [
    [2, 'guard'],
    [4, 'phase'],
    [1, 'counter'],
    [1, 'barrier'],
    [1, 'instinct'],
  ]) {
    const { m, r, plant, tick } = duel(0, id);
    plant(245);
    if (defense === 'counter') r.instinctHits = 6;
    if (defense === 'barrier') r.barrier = 90;
    const guard = ['guard', 'phase', 'instinct'].includes(defense);
    for (let t = 0; t < 51; t++) tick(t ? held : start, { guard });
    // A blocked spinning finish still chips for 2 × 0.22 HP.
    assert.equal(r.hp, defense === 'guard' ? 99.56 : 100, defense);
    if (defense === 'counter') assert.ok(m.hp < 100 && !m.dance);
  }
});
