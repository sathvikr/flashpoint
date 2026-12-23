'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8'));
const { Battle, FightControls, keys } = vm.runInNewContext(source.join('\n') + '\n;({ Battle, FightControls, keys })', {
  Sound: { play() {} },
  Math: Object.assign(Object.create(Math), { random: () => 0.1 }),
});

function duel(seat) {
  const game = new Battle(3, seat ? 2 : 3, 1, true, seat ? 3 : 2);
  game.netSeed = 113;
  game.localSeat = 1 - seat;
  game.intro = 0;
  game.p[0].x = -66;
  game.p[1].x = 66;
  const itachi = game.p[seat];
  const sasuke = game.p[1 - seat];
  function tick(input = {}, other = {}) {
    const commands = [input, other].map((f) => ({ walk: true, dir: 0, depth: 0, press: '', ...f }));
    game.tick(seat ? commands.reverse() : commands);
  }
  return { game, itachi, sasuke, tick };
}

for (const seat of [0, 1]) {
  test(
    'Suppressed Itachi P' + (seat + 1) + ' keeps ordinary guard until the seal expires',
    () => {
      const { game, tick, itachi } = duel(seat);
      itachi.suppressed = 80;
      for (let i = 0; i < 10; i++) tick({ guard: true, dir: 1 });
      assert.equal(itachi.mode, 'guard');
      assert.equal(itachi.veil, null);
      assert.ok(itachi.z > 0);
      assert.equal(itachi.energy, 50);
      itachi.guard = 59;
      tick({ guard: true }, { press: 'jab' });
      for (let i = 0; i < 20 && !itachi.stun; i++) tick({ guard: true });
      assert.equal(itachi.mode, 'hit');
      assert.ok(itachi.hp < 100);
      const hp = itachi.hp;
      for (let i = 0; i < 90; i++) tick();
      assert.equal(itachi.hp, hp);
      tick({ guard: true });
      assert.ok(itachi.veil);
    },
  );

  test(
    'P' + (seat + 1) + ' double takes the swap, rift and flames even on the E activation tick',
    () => {
      const { game, itachi, sasuke, tick } = duel(seat);
      const side = seat ? 1 : -1;
      itachi.x = 155 * side;
      sasuke.x = -itachi.x;
      tick({ guard: true }, { press: 'step' });
      assert.equal(itachi.x, -155 * side);
      assert.equal(sasuke.x, 155 * side);
      assert.equal(itachi.veil.x, 155 * side);
      game.blackFire(itachi);
      for (let i = 0; i < 32; i++) tick({ guard: true, dir: 1 });
      assert.ok(itachi.hp < 100);
      const { x, z } = itachi.veil;
      for (let i = 0; i < 10 && itachi.veil; i++) tick();
      assert.equal(itachi.veil, null);
      assert.deepEqual([itachi.hp, itachi.x, itachi.z], [100, x, z]);
    },
  );

  test('P' + (seat + 1) + ' can split and cast even if a room lacks the Q escape', () => {
    const { game, itachi, sasuke, tick } = duel(seat);
    game.specialTiers = false;
    game.rinneganBreak = false;
    game.revealCast = false;
    itachi.energy = 100;
    tick({ guard: true });
    assert.ok(itachi.veil);
    tick();
    tick({ press: 'barrage' });
    for (let i = 0; i < 22 && !sasuke.tsuku; i++) tick();
    assert.equal(sasuke.tsuku, 180);
    assert.ok(!game.canBreakTsuku(sasuke));
  });

  for (const hold of [false, true]) {
    test('online Itachi P' + (seat + 1) + ' can cast during a frozen jab with E ' +
      (hold ? 'held' : 'released'), () => {
      const { game, itachi, sasuke, tick } = duel(seat);
      game.localSeat = seat;
      itachi.energy = 99;
      const pad = new FightControls(keys[0]);
      pad.down('KeyE', itachi);
      tick(pad.read(), { press: 'jab' });
      for (let i = 0; i < 15 && !game.stop; i++) tick(pad.read());
      assert.ok(itachi.veil && itachi.hp < 100 && game.stop > 1);
      const { x, z, energy } = itachi.veil;
      if (!hold) pad.up('KeyE');
      pad.down('KeyW', itachi);
      pad.down('KeyI', itachi);
      pad.up('KeyI');
      pad.up('KeyW');
      tick(pad.read());
      while (game.stop) tick(pad.read());
      tick(pad.read());
      assert.equal(itachi.veil, null);
      assert.equal(itachi.mode, 'barrage');
      assert.deepEqual([itachi.x, itachi.z, itachi.hp, itachi.energy], [x, z, 100, energy - 30]);
      for (let i = 0; i < 30 && !sasuke.tsuku; i++) tick(pad.read());
      assert.equal(sasuke.tsuku, 180);
      tick(pad.read(), { press: 'breakTsuku' });
      assert.equal(sasuke.tsuku, 0);
      assert.equal(itachi.veil, null);
      pad.up('KeyE');
      tick(pad.read());
      pad.down('KeyE', itachi);
      tick(pad.read());
      assert.ok(itachi.veil, 'eye recovery must not disable E');
    });
  }

  test('P' + (seat + 1) + ' an unavailable W+I keeps the active double while E is held', () => {
    for (const eyeCD of [0, 120]) {
      const { itachi, sasuke, tick } = duel(seat);
      itachi.energy = eyeCD ? 99 : 30;
      itachi.eyeCD = eyeCD;
      tick({ guard: true });
      tick({ guard: true, press: 'barrage' });
      assert.ok(itachi.veil);
      assert.equal(sasuke.tsuku, 0);
      tick();
      assert.equal(itachi.mode, 'idle');
    }
  });

  test(
    'P' + (seat + 1) + ' legacy room lets Sasuke resist the false pause',
    () => {
      for (const press of ['fan', 'eyeCounter']) {
        const { game, itachi, sasuke, tick } = duel(seat);
        game.mirrorUpdate = false;
        tick({}, { press: 'jab' });
        for (let i = 0; i < 16 && !itachi.stun; i++) tick();
        assert.ok(game.stop && itachi.stun);
        const chakra = itachi.energy;
        tick({ press }, { press: 'jab' });
        while (game.stop) tick();
        tick();
        assert.equal(sasuke.mindPause, 0);
        assert.equal(sasuke.combo, 1);
        assert.ok(itachi.stun);
        assert.equal(itachi.energy, chakra);
        assert.match(itachi.notice, /RINNEGAN/);
        assert.ok(!game.fx.some((e) => e.type === 'illusion'));
        tick({ press: 'step' });
        assert.ok(itachi.flight && !itachi.stun);
        assert.equal(itachi.energy, chakra - 20);
      }
    },
  );
}

test('CPU Itachi can cast Tsukuyomi and use the mirror to escape Sasuke’s combo', () => {
  const { game, itachi, sasuke } = duel(1);
  itachi.energy = 30; // Tsukuyomi is available, but Susanoo needs 50.
  assert.equal(game.ai(itachi, sasuke).press, 'barrage');
  itachi.set('hit');
  itachi.stun = 6;
  sasuke.combo = 3;
  assert.equal(game.ai(itachi, sasuke).press, 'eyeCounter');
  game.mirrorUpdate = false;
  assert.equal(game.ai(itachi, sasuke).press, 'step');
});

test('an earlier online build keeps all three genjutsu in the Sasuke matchup', () => {
  const { game, itachi, sasuke, tick } = duel(0);
  game.specialTiers = false;
  game.mirrorUpdate = false;
  game.rinneganSight = false;
  game.rinneganBreak = false;
  itachi.energy = 100;
  tick({ guard: true });
  assert.ok(itachi.veil);
  tick();
  const energy = itachi.energy;
  tick({ press: 'barrage' });
  assert.equal(itachi.energy, energy - 50);
  for (let i = 0; i < 20 && !sasuke.tsuku; i++) tick();
  assert.equal(sasuke.tsuku, 180);
  game.reset();
  game.intro = 0;
  const [a, b] = game.p;
  a.x = -66;
  b.x = 66;
  a.set('hit');
  a.stun = 8;
  tick({ press: 'eyeCounter' });
  assert.equal(b.mindPause, 18);
  assert.equal(a.energy, 35);
});

for (const seat of [0, 1]) {
  const name = 'Itachi P' + (seat + 1);
  test(name + ' stays visible to Sasuke while the CPU double deals only apparent damage', () => {
    const { game, itachi, sasuke, tick } = duel(seat);
    const side = seat ? 1 : -1;
    itachi.x = side * 300;
    sasuke.x = -itachi.x;
    tick({ guard: true, depth: 1 });
    assert.equal(itachi.mode, 'dash');
    assert.equal(game.showTruth(itachi), true);
    assert.ok(itachi.veil.x * side > 300);
    for (let i = 0; i < 145 && itachi.combo === 0; i++) tick({ guard: true, dir: 1 });
    assert.ok(itachi.combo === 1 && sasuke.illusionDamage > 0);
    assert.equal(sasuke.hp, 100);
    assert.equal(itachi.veil.hp, 100);
    assert.ok(itachi.veil.energy < 50);
    const { x, z } = itachi.veil,
      hp = sasuke.hp;
    for (let i = 0; i < 20 && itachi.veil; i++) tick();
    assert.equal(itachi.veil, null);
    assert.deepEqual([itachi.x, itachi.z, sasuke.hp], [x, z, hp]);
    assert.equal(sasuke.illusionDamage, undefined);
  });
  test(name + ' casts for 30 chakra and Sasuke needs a fresh Q to regain control', () => {
    const { game, itachi, sasuke, tick } = duel(seat);
    const key = { press: 'breakTsuku' };
    tick({ press: 'barrage' }, key);
    for (let i = 0; i < 36 && !sasuke.tsuku; i++) tick();
    assert.equal(sasuke.tsuku, 180);
    assert.equal(sasuke.hp, 100);
    assert.equal(itachi.energy, 20);
    assert.ok(game.canBreakTsuku(sasuke));
    tick(key, { press: 'jab', dir: 1 });
    assert.equal(sasuke.tsuku, 179);
    assert.equal(sasuke.z, 0);
    tick({ press: 'jab' });
    for (let i = 0; i < 18 && sasuke.hp === 100; i++) tick();
    const hp = sasuke.hp,
      cd = itachi.eyeCD;
    assert.ok(hp < 100 && cd > 0);
    sasuke.energy = 0;
    tick({}, { ...key, dir: 1 });
    assert.equal(sasuke.tsuku, 0);
    assert.ok(!game.canBreakTsuku(sasuke));
    assert.ok(sasuke.z > 0);
    assert.equal(sasuke.hp, hp);
    assert.equal(sasuke.energy, 0);
    assert.equal(itachi.eyeCD, cd - 1);
    assert.ok(!sasuke.ttl && !sasuke.stun);
    tick({}, key);
    assert.ok(!sasuke.ttl && !sasuke.move);
    tick({}, { press: 'jab' });
    assert.equal(sasuke.mode, 'jab');
  });
  test(name + ' traps Sasuke for all 180 ticks without Q, including through hit-stop', () => {
    const { sasuke, tick, game } = duel(seat);
    tick({ press: 'barrage' });
    for (let i = 0; i < 36 && !sasuke.tsuku; i++) tick();
    game.stop = 5;
    for (let n = 180; n > 0; n--) {
      assert.equal(sasuke.tsuku, n);
      tick({}, { dir: 1, press: 'step' });
    }
    assert.equal(sasuke.tsuku, 0);
    assert.equal(sasuke.z, 0);
    assert.equal(sasuke.hp, 100);
    assert.equal(sasuke.cancelDir, null);
    assert.equal(sasuke.ttl, 0);
  });
  test(
    name +
      ' permits Q on the first captive tick even during a cut and preserves a successful guard',
    () => {
      const { game, itachi, sasuke, tick } = duel(seat);
      tick({ press: 'barrage' });
      for (let i = 0; i < 35 && !sasuke.tsuku; i++) tick();
      assert.ok(sasuke.tsuku);
      game.cut = 5;
      tick({}, { press: 'breakTsuku' });
      assert.equal(sasuke.tsuku, 0);
      assert.equal(game.cut, 4);
      assert.equal(sasuke.hp, 100);
      const guarded = duel(seat);
      for (let i = 0; i < 28; i++)
        guarded.tick({ press: i === 0 ? 'barrage' : '' }, { guard: true });
      assert.equal(guarded.sasuke.tsuku, 0);
      assert.equal(guarded.sasuke.mode, 'guard');
      assert.equal(guarded.itachi.eyeCD, 0);
    },
  );
}

test('only Sasuke can break Tsukuyomi and Rinnegan sight only reveals the double to Sasuke', () => {
  for (const rival of [0, 1]) {
    const g = new Battle(3, 3, 1, true, rival);
    g.localSeat = 1;
    g.netSeed = 7;
    g.intro = 0;
    g.p[0].x = -65;
    g.p[1].x = 65;
    const tick = (p, q) => g.tick([p, q].map((press) => ({ dir: 0, depth: 0, press })));
    assert.equal(g.showTruth(g.p[0]), false);
    tick('barrage');
    for (let i = 0; i < 30 && !g.p[1].tsuku; i++) tick();
    assert.equal(g.p[1].tsuku, 180);
    tick('', 'breakTsuku');
    assert.equal(g.p[1].tsuku, 179);
  }
});

test('CPU Sasuke reacts later on lower difficulties, with no automatic immunity', () => {
  for (const [level, delay] of [120, 75, 36].entries()) {
    const { game, itachi, sasuke, tick } = duel(0);
    game.kind = 0;
    game.level = level;
    game.strike(itachi, sasuke, [0, 0, 0, 0, 0], 'barrage');
    for (let i = 0; i < delay; i++) tick({}, { press: 'breakTsuku' });
    assert.equal(sasuke.tsuku, 180 - delay);
    tick();
    assert.equal(sasuke.tsuku, 0);
  }
});

test('Absolute Suppression requires a confirmed cast and revealing cannot restore an expired effect', () => {
  const { game, itachi, sasuke, tick } = duel(0);
  itachi.genjutsu = 4;
  for (let i = 0; i < 6; i++) tick({ guard: true });
  assert.ok(itachi.veil && !itachi.genjutsu);
  tick();
  assert.ok(!itachi.veil && !itachi.genjutsu);
  tick({ guard: true });
  assert.ok(itachi.veil);
  game.trapInGenjutsu(sasuke, itachi);
  assert.ok(itachi.veil);
  for (let i = 0; i < 5 && game.stop; i++) tick({ guard: true });
  tick({ guard: true }, { press: 'shot' });
  assert.ok(itachi.suppressed && !itachi.veil && !itachi.genjutsu);
});
