'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8'));
const { Battle, FightControls, keys } = vm.runInNewContext(
  source.join('\n') + '\n;({ Battle, FightControls, keys })',
  {
    Sound: { play() {} },
    Math: Object.assign(Object.create(Math), { random: () => 0.1 }),
  },
);
function duel(id = 0, seat = 0, distance = 130) {
  const g = new Battle(1, seat ? id : 3, 1, true, seat ? 3 : id);
  g.intro = 0;
  g.netSeed = 55;
  const a = g.p[seat],
    b = g.p[1 - seat];
  a.x = (-distance * a.side) / 2;
  b.x = -a.x;
  const tick = (p = {}, q = {}) => {
    const cmds = [p, q].map((v) => ({
      dir: 0,
      depth: 0,
      press: '',
      ...(typeof v === 'string' ? { press: v } : v),
    }));
    g.tick(seat ? cmds.reverse() : cmds);
  };
  const wait = (n, ...cmds) => {
    while (n--) tick(...cmds);
  };
  const chord = (up = 7, legacy = false) => {
    const pad = new FightControls(keys[seat]);
    for (const k of [2, up]) pad.down(keys[seat][k], a, keys[seat][k], 0, 1, true, !legacy);
    for (const k of [2, up]) pad.up(keys[seat][k]);
    return pad.read();
  };
  return { g, a, b, tick, wait, chord };
}
for (const seat of [0, 1]) {
  test('P' + (seat + 1) + ' has distinct mirror and ricochet inputs with old room support', () => {
    const { g, a, tick, chord } = duel(0, seat);
    assert.equal(chord().press, 'eyeCounter');
    assert.equal(chord(7, true).press, 'fan');
    assert.equal(chord(9).press, 'fan');
    tick(chord(9));
    assert.equal(a.mode, 'fan');
    assert.equal(g.mirror, null);
  });
  for (const id of [0, 1, 2, 4]) {
    test(
      'P' + (seat + 1) + ' redirects a buffered combo from fighter ' + id + ' during hit-stop',
      () => {
        const { g, a, b, tick, chord } = duel(id, seat);
        tick('', 'jab');
        for (let t = 0; t < 16 && !a.stun; t++) tick();
        assert.ok(g.stop && a.stun);
        const { energy, hp } = a;
        tick(chord(), 'jab');
        for (let t = 0; t < 12 && !g.mirror; t++) tick();
        assert.ok(g.mirror);
        assert.equal(g.mirror.copy.id, id);
        assert.equal(g.mirror.target, b);
        assert.equal(g.mirror.caster, a);
        assert.equal(a.energy, energy - 15);
        assert.equal(a.stun, 0);
        assert.equal(b.mindPause, 0);
        const pos = a.z;
        for (let t = 0; t < 27 && b.hp === 100; t++) tick({ dir: 1, walk: true });
        assert.ok(g.mirror && b.hp < 100 && !b.stun);
        assert.equal(b.mode, 'kick');
        assert.equal(b.hp, +(100 - b.move[4] * 0.22 * 0.5).toFixed(2));
        assert.equal(a.hp, hp);
        assert.notEqual(pos, a.z);
        assert.ok(g.mirror.copy.stun);
        for (let i = 0; i < 48 && g.mirror?.left > 1; i++) tick();
        assert.equal(b.stun, 0);
        tick();
        assert.ok(!g.mirror && b.stun && b.mode === 'hit' && b.vx);
        assert.equal(a.hp, hp);
      },
    );
  }
}
test('48 ticks, no stacking, no automatic attack, no free stun, no cooldown', () => {
  for (const cmd of [{}, { guard: true }, { charge: true }]) {
    const { a, b, g, tick, wait, chord } = duel(2, 0, 2700);
    tick(chord(), cmd);
    const first = g.mirror;
    assert.ok(first && Math.hypot(b.x - first.copy.x, b.z - first.copy.z) < 180);
    wait(46, 'eyeCounter', cmd);
    assert.equal(g.mirror, first);
    assert.equal(first.left, 1);
    assert.equal(a.energy, 35);
    tick('', cmd);
    assert.equal(g.mirror, null);
    assert.equal(b.hp, 100);
    assert.equal(b.stun, 0);
    if (cmd.charge) assert.ok(b.energy > 50);
    tick('eyeCounter');
    assert.equal(a.energy, 20);
    assert.ok(g.mirror);
    g.reset();
    assert.equal(g.mirror, null);
  }
});
test('a distant shot is intercepted on its actual trajectory and takes real HP once', () => {
  for (const id of [0, 1, 2, 4]) {
    const { g, a, b, tick, wait } = duel(id, 0, 2300);
    g.shoot(b, a, 'shot');
    const damage = g.shots[0].damage;
    wait(10);
    a.z = 120;
    tick('eyeCounter');
    wait(15);
    assert.equal(g.shots.length, 0);
    assert.equal(a.hp, 100);
    assert.equal(b.hp, +(100 - damage * 0.22 * 0.5).toFixed(2));
    assert.equal(b.stun, 0);
    assert.equal(b.illusionDamage, undefined);
    wait(32);
    assert.ok(b.stun && !g.mirror);
  }
});
test('dash stops at the copy even at full range and a follow-up strike hits it', () => {
  const { g, a, b, tick, wait } = duel(0, 0, 2600);
  tick('', 'dash');
  tick('eyeCounter');
  wait(11);
  assert.ok(Math.abs(b.x - g.mirror.copy.x) <= 155 && b.x > g.mirror.copy.x);
  tick('', 'jab');
  wait(9);
  assert.ok(b.hp < 100);
  assert.equal(a.hp, 100);
});
test('Itachi can punish an idle player while the copy is active', () => {
  const { a, b, tick, wait, g } = duel(2);
  tick('eyeCounter');
  tick('jab');
  wait(10);
  assert.ok(g.mirror && b.hp < 100 && a.connected);
  assert.equal(g.mirror.recoil, null);
});
test('a committed Rasengan launches its owner only at expiry', () => {
  const { g, a, b, tick } = duel();
  tick('', 'super');
  while (g.cut) tick();
  tick('eyeCounter');
  for (let i = 0; i < 30 && b.hp === 100; i++) tick();
  assert.ok(b.hp < 100 && !b.stun && g.mirror);
  for (let i = 0; i < 48 && g.mirror; i++) tick();
  assert.equal(b.mode, 'down');
  assert.ok(b.vy > 0);
  assert.ok(b.vx * g.axis.x - b.vz * g.axis.z > 25, 'launch back along the original world axis');
  assert.equal(a.hp, 100);
});
test('a lethal reflection resolves the round once, and rewind clears an active mirror', () => {
  const { g, a, b, tick, wait } = duel(1);
  b.energy = 100;
  tick('eyeCounter');
  tick('', 'nova');
  assert.ok(g.rewind && !g.mirror);
  g.reset();
  g.intro = 0;
  g.p[1].hp = 0.5;
  tick('eyeCounter', 'jab');
  wait(20);
  assert.equal(g.p[1].hp, 0);
  assert.equal(g.win, 0);
  assert.equal(g.score[0], 1);
  assert.ok(!g.mirror && g.ending);
});
test('insufficient chakra, down, crow flight, suppression and captivity reject the cast', () => {
  for (const state of [
    { energy: 14 },
    { mode: 'down', stun: 15 },
    { flight: 10 },
    { suppressed: 10 },
    { tsuku: 30 },
    { phantom: 22 },
  ]) {
    const { a, g, tick } = duel();
    Object.assign(a, state);
    const before = a.energy;
    tick('eyeCounter');
    assert.equal(a.energy, before);
    assert.equal(g.mirror, null);
  }
});
test('repeated attacks keep the chain going and apply the last strike once', () => {
  const { g, a, b, tick } = duel();
  for (let t = 0; t < 62; t++) {
    tick(t === 6 ? 'eyeCounter' : { walk: true, dir: 1 }, t % 6 === 0 ? 'jab' : '');
    if (g.mirror) assert.equal(b.stun, 0);
    if (t > 20 && !g.mirror) break;
  }
  assert.equal(b.hp, 97.36);
  assert.equal(a.hp, 98.68);
  assert.equal(b.stun, 24);
  assert.equal(b.reaction.attack, 'finish');
  assert.equal(b.ttl, 0);
});
test('no special cut-in steals the mirror window, no contact through a phased fist', () => {
  const { g, b, tick, wait } = duel(1);
  tick('eyeCounter', 'super');
  assert.equal(g.cut, 0);
  wait(47);
  assert.ok(!g.mirror && b.hp < 100 && b.stun);
  const x = duel(4);
  x.tick('eyeCounter', { guard: true, press: 'jab' });
  x.wait(47, '', { guard: true });
  assert.equal(x.b.hp, 100);
  assert.equal(x.b.stun, 0);
});
