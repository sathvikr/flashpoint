'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const { Battle, FightControls, keys } = vm.runInNewContext(
  ['battle.js', 'controls.js']
    .map((file) => readFileSync(__dirname + '/' + file, 'utf8'))
    .join('\n') + '\n;({ Battle, FightControls, keys })',
  { Sound: { play() {} } },
);

function duel(id, seat, energy) {
  const opponent = id === 0 ? 1 : 0;
  const game = new Battle(3, seat ? opponent : id, 1, true, seat ? id : opponent);
  game.intro = 0;
  game.localSeat = seat;
  game.netSeed = 937;
  const actor = game.p[seat], rival = game.p[1 - seat];
  actor.energy = energy;
  if (id === 0) rival.mark = true;
  const pad = new FightControls(keys[seat]);
  function cast(buttons, hold = false) {
    for (const i of buttons) pad.down(keys[seat][i], actor);
    if (!hold) for (const i of buttons) pad.up(keys[seat][i]);
    const inputs = [pad.read(), { dir: 0, depth: 0, press: '' }];
    game.tick(seat ? inputs.reverse() : inputs);
  }
  return { game, actor, rival, cast };
}

const specials = [[8], [2, 8], [3, 8]]; // I, W+I, S+I or their P2 equivalents.
const standard = ['super', 'barrage', 'nova'];
const roster = [
  ['Minato', standard, [50, 50, 50]],
  ['Whis', standard, [50, 50, 90]],
  ['Sasuke', ['inferno', 'susanoo', 'prison'], [50, 50, 75]],
  ['Itachi', standard, [25, 50, 75]],
  ['Obito', ['super', 'absorb', 'nova'], [25, 50, 75]],
  ['Madara', standard, [50, 50, 50]],
];

for (const seat of [0, 1]) {
  for (const [id, [name, moves, previous]] of roster.entries()) {
    test(name + ' P' + (seat + 1) + ' checks and spends 30 / 30 / 50 on specials', () => {
      for (const [slot, cost] of [30, 30, 50].entries()) {
        const mode = moves[slot];
        const low = duel(id, seat, cost - 1);
        low.cast(specials[slot]);
        assert.equal(low.actor.mode, 'idle', mode);
        assert.equal(low.actor.energy, cost - 1, mode);
        assert.equal(low.actor.notice, 'NEED ' + cost + (id === 1 ? ' KI' : ' CHAKRA'), mode);

        const ready = duel(id, seat, cost);
        ready.cast(specials[slot]);
        assert.equal(ready.actor.mode, mode);
        assert.equal(ready.actor.energy, 0, mode);
        if (id === 1 && slot === 2) assert.ok(ready.game.rewind);

        const older = duel(id, seat, 100);
        older.game.specialTiers = false;
        older.cast(specials[slot]);
        assert.equal(older.actor.mode, mode);
        assert.equal(older.actor.energy, 100 - previous[slot], mode);
      }
    });
  }

  test('Obito P' + (seat + 1) + ' pays half inside Kamui and can return at zero', () => {
    for (const [slot, cost] of [[0, 15], [2, 25]]) {
      for (const energy of [cost - 1, cost]) {
        const { game, actor, rival, cast } = duel(4, seat, energy);
        game.shiftRealm(actor, rival, true);
        cast(specials[slot]);
        assert.equal(actor.mode, energy < cost ? 'idle' : standard[slot]);
        assert.equal(actor.energy, energy < cost ? energy : 0);
      }
    }
    const { game, actor, rival, cast } = duel(4, seat, 0);
    game.shiftRealm(actor, rival, true);
    cast(specials[1]);
    assert.equal(game.realm, 0);
    assert.equal(actor.energy, 0);
  });

  test('Minato P' + (seat + 1) + ' with a planted blade still starts Flash Dance at 3', () => {
    const { game, actor, rival, cast } = duel(0, seat, 3);
    game.plant({ x: rival.x, z: rival.z, id: 0, owner: actor });
    cast(specials[1], true);
    assert.equal(actor.mode, 'dance');
    assert.equal(actor.energy, 0);
  });

  test('Itachi P' + (seat + 1) + ' can spend exactly 30 on Tsukuyomi from his double', () => {
    const { game, actor, cast } = duel(3, seat, 30);
    game.conceal(actor);
    cast([10, 2, 8], true);
    assert.ok(!actor.veil);
    assert.equal(actor.mode, 'barrage');
    assert.equal(actor.energy, 0);
  });
}
