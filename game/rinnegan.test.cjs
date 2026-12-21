'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const Battle = vm.runInNewContext(readFileSync(__dirname + '/battle.js', 'utf8') + '\nBattle', {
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
    'Itachi P' + (seat + 1) + ' guards in plain sight and takes lasting guard break damage',
    () => {
      const { tick, itachi } = duel(seat);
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
      for (let i = 0; i < 40; i++) tick();
      assert.equal(itachi.hp, hp);
    },
  );

  test('Amenotejikara swaps the real P' + (seat + 1) + ' Itachi through a held guard', () => {
    const { game, itachi, sasuke, tick } = duel(seat);
    const side = seat ? 1 : -1;
    itachi.x = 155 * side;
    sasuke.x = -itachi.x;
    tick({ guard: true }, { press: 'step' });
    assert.equal(itachi.x, -155 * side);
    assert.equal(sasuke.x, 155 * side);
    game.blackFire(itachi);
    for (let i = 0; i < 32; i++) tick({ guard: true });
    assert.ok(itachi.hp < 100);
    const hp = itachi.hp;
    tick();
    assert.equal(itachi.hp, hp);
    assert.ok(itachi.x * side < 0);
  });

  test(
    'Sasuke sees through P' + (seat + 1) + ' Itachi’s Tsukuyomi without locking either fighter',
    () => {
      const { itachi, sasuke, tick } = duel(seat);
      tick({ press: 'barrage' });
      for (let i = 0; i < 22; i++) tick();
      assert.equal(sasuke.tsuku, 0);
      assert.equal(itachi.energy, 50);
      assert.equal(itachi.eyeCD, 0);
      assert.match(itachi.notice, /RINNEGAN/);
      tick({ press: 'fan' }, { press: 'jab' });
      assert.equal(itachi.mode, 'fan');
      assert.equal(sasuke.mode, 'jab');
    },
  );

  test(
    'P' + (seat + 1) + ' Itachi can escape Sasuke with crows, but a false pause has no effect',
    () => {
      for (const press of ['fan', 'eyeCounter']) {
        const { game, itachi, sasuke, tick } = duel(seat);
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

test('CPU Itachi chooses Amaterasu and crow escape against the Rinnegan', () => {
  const { game, itachi, sasuke } = duel(1);
  assert.equal(game.ai(itachi, sasuke).press, 'super');
  itachi.set('hit');
  itachi.stun = 6;
  sasuke.combo = 3;
  assert.equal(game.ai(itachi, sasuke).press, 'step');
});

test('an earlier online build keeps all three genjutsu in the Sasuke matchup', () => {
  const { game, itachi, sasuke, tick } = duel(0);
  game.rinneganSight = false;
  itachi.energy = 100;
  tick({ guard: true });
  assert.ok(itachi.veil);
  tick();
  tick({ press: 'barrage' });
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
