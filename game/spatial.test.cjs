'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys, GATE_HEIGHT } = vm.runInNewContext(
  ['battle.js', 'controls.js'].map((f) => readFileSync(__dirname + '/' + f, 'utf8')).join('\n') +
    '\n;({ Battle, FightControls, keys, GATE_HEIGHT })',
  { Sound: { play() {} } },
);

function duel(seat, id, gap, rival = 0) {
  const game = new Battle(3, seat ? rival : id, 1, true, seat ? id : rival);
  game.intro = 0;
  game.localSeat = seat;
  game.netSeed = 334;
  game.p[0].x = game.p[0].lastX = -gap / 2;
  game.p[1].x = game.p[1].lastX = gap / 2;
  game.orient();
  const actor = game.p[seat],
    target = game.p[1 - seat];
  actor.energy = 100;
  const pad = new FightControls(keys[seat]);
  function tick(buttons = [], guard = false) {
    for (const index of buttons) pad.down(keys[seat][index], actor);
    const inputs = [pad.read(), { walk: true, guard }];
    game.tick(seat ? inputs.reverse() : inputs);
    for (const index of buttons) pad.up(keys[seat][index]);
  }
  return { game, actor, target, tick };
}

for (const seat of [0, 1]) {
  const player = 'P' + (seat + 1) + ' ';
  test(
    player + 'can sidestep Inferno after launch while Madara and the old wave still sweep',
    () => {
      for (const [id, current, offset, hit] of [
        [2, true, 0, true],
        [2, true, 105, true],
        [2, true, 145, false],
        [2, true, 280, false],
        [5, true, 280, true],
        [2, false, 280, true],
      ]) {
        const { game, actor, target, tick } = duel(seat, id, 900);
        if (!current) game.spatialKit = false;
        const dragon = current && id === 2;
        tick([8]);
        for (let i = 0; i < 75 && !game.shots.length; i++) tick();
        assert.equal(game.shots[0]?.type, dragon ? 'dragon' : 'majestic');
        target.z = target.lastZ = offset;
        for (let i = 0; i < 80 && game.shots.length; i++) tick();
        assert.equal(game.shots.length, 0);
        assert.equal(target.hp < 100, hit, 'fighter ' + id + ' offset ' + offset);
        assert.ok(game.fx.some((fx) => fx.type === (dragon ? 'dragonWake' : 'majesticWake')));
        assert.equal(game.zones.length, hit && id === 2 ? 1 : 0);
        if (id === 2) {
          assert.equal(!!actor.storm, hit);
          assert.equal(target.hp, hit ? 92.72 : 100);
        }
      }
    },
  );

  test(player + 'blocking Inferno prevents Amaterasu and the Kirin follow-up', () => {
    const { game, actor, target, tick } = duel(seat, 2, 710);
    tick([8], true);
    for (let i = 0; i < 49; i++) tick([], true);
    assert.equal(game.shots.length, 0);
    assert.equal(game.beat.attack, 'inferno');
    assert.ok(game.beat.guard);
    assert.ok(target.hp > 92.72);
    assert.equal(game.zones.length, 0);
    assert.ok(!actor.storm);
  });

  test(player + 'Inferno reflects as a single Ki orb without leaving Amaterasu behind', () => {
    const { game, actor, target, tick } = duel(seat, 2, 710, 1);
    target.barrier = 60;
    tick([8]);
    for (let i = 0; i < 60 && game.shots[0]?.owner !== target; i++) tick();
    assert.ok(target.barrier > 0 && target.barrier < 60);
    assert.equal(game.shots.length, 1);
    const [orb] = game.shots;
    assert.equal(orb.owner, target);
    assert.equal(orb.type, undefined);
    assert.equal(orb.mode, 'shot');
    assert.equal(game.fx.filter((fx) => fx.type === 'dragonWake').length, 1);
    for (let i = 0; i < 45; i++) tick();
    assert.ok(actor.hp < 100);
    assert.equal(target.hp, 100);
    assert.equal(game.zones.length, 0);
    assert.ok(!actor.storm);
  });

  test(player + 'Whis E+J folds the guarding target through both gates before the slam', () => {
    const { game, actor, target, tick } = duel(seat, 1, 200);
    tick([10, 4], true);
    for (let i = 0; i < 10; i++) tick([], true);
    assert.equal(actor.mode, 'throw');
    assert.ok(actor.grip);
    const clock = game.clock;
    for (let frame = 1; frame < 46; frame++) {
      const previousY = target.y;
      tick([], true);
      assert.equal(game.clock, clock);
      assert.equal(target.mode, 'caught');
      assert.equal(target.hp, 100);
      if (frame < 22) assert.equal(target.y, 0);
      else if (frame <= 24) {
        assert.equal(target.y, GATE_HEIGHT);
        assert.equal(target.lastY, target.y);
      } else assert.ok(target.y > 0 && target.y < previousY);
    }
    tick([], true);
    assert.equal(target.hp, 93);
    assert.equal(target.mode, 'down');
    assert.equal(target.y, 0);
    assert.equal(game.beat.attack, 'throw');
    assert.ok(!actor.grip);
    assert.ok(game.fx.some((fx) => fx.type === 'shockwave' && fx.x === target.x));
  });

  test(player + 'Whis misses out of range and keeps his old throw in a 3.33 room', () => {
    for (const miss of [true, false]) {
      const { game, actor, target, tick } = duel(seat, 1, miss ? 212 : 200);
      if (!miss) game.spatialKit = false;
      for (let frame = 0; frame < 60; frame++) {
        tick(frame ? [] : [10, 4], true);
        assert.ok(!actor.grip);
        if (miss) assert.notEqual(target.mode, 'caught');
        if (frame === 36 && !miss) {
          assert.equal(target.mode, 'caught');
          assert.equal(target.y, 0);
          assert.ok(game.fx.some((fx) => fx.type === 'shield'));
        }
      }
      assert.equal(target.hp, miss ? 100 : 93);
    }
  });
}
