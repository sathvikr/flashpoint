'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { Battle, FightControls, keys, NetMatch } = vm.runInNewContext(
  ['battle', 'controls', 'netcode']
    .map((name) => readFileSync(__dirname + '/' + name + '.js', 'utf8'))
    .join('\n') + '\n;({ Battle, FightControls, keys, NetMatch })',
  { Sound: { play() {} } },
);

function spar(seat, gap = 130, opponent = 0) {
  const game = new Battle(3, seat ? opponent : 1, 1, true, seat ? 1 : opponent);
  game.localSeat = seat;
  game.intro = 0;
  game.netSeed = 1903;
  game.chronos = true;
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const whis = game.p[seat],
    rival = game.p[1 - seat];
  const pad = new FightControls(keys[seat]);
  const down = (i) => pad.down(keys[seat][i], whis);
  const up = (i) => pad.up(keys[seat][i]);
  const tick = (tap = false, response = {}) => {
    if (tap) {
      down(4);
      up(4);
    }
    const mine = NetMatch.unpack(NetMatch.pack(pad.read()));
    const theirs = { dir: 0, depth: 0, press: '', ...response };
    game.tick(seat ? [theirs, mine] : [mine, theirs]);
  };
  return { game, whis, rival, down, up, tick };
}

for (const seat of [0, 1]) {
  for (const [key, modifier, route] of [
    ['J', null, 'neutral'],
    ['W+J', 2, 'up'],
    ['S+J', 3, 'down'],
  ]) {
    test('P' + (seat + 1) + ' Whis ' + key + ' sends the rival through two portals and visibly reverses both launches', () => {
      for (const interval of [7, 13, 19]) {
        const { game, whis, rival, down, up, tick } = spar(seat);
        const events = new Set();
        let spot, entrance, hand, reversals = 0, returns = 0;
        // Held from startup, released after the opener, or changed midway.
        for (let t = 0; t < 245 && whis.combo < 11; t++) {
          if (modifier && t === (interval === 19 ? 2 * interval : 0)) down(modifier);
          if (modifier && interval === 13 && t === 1) up(modifier);
          const oldX = whis.x;
          tick(t % interval === 0 && t < 8 * interval);
          assert.ok(Math.abs(whis.x - oldX) < 33, 'Whis never blinks across the arena');
          if (game.staffRecall) {
            const { path, t: age, duration } = game.staffRecall;
            assert.equal(duration, 15);
            if (!age) {
              assert.ok(path.length >= 9);
              const horizontal = Math.abs(path[0].x - path.at(-1).x);
              const vertical = path[0].y - path.at(-1).y;
              if (route === 'up') {
                assert.ok(vertical > 135 && horizontal < 105, 'rewind steep launcher');
              } else if (route === 'down') {
                assert.ok(horizontal > 320 && path.every((p) => p.y < 45), 'rewind low skip');
              } else assert.ok(horizontal > 196);
              hand = whis.x;
              returns++;
            } else {
              assert.equal(whis.x, hand);
              assert.ok(Math.abs(rival.x - spot[0]) < Math.abs(rival.lastX - spot[0]));
              reversals++;
            }
          }
          if (whis.mode === 'chain' && whis.stage % 2 === 0 && whis.t === 4) {
            assert.ok((entrance - whis.x) * (rival.x - whis.x) < 0);
          }
          for (const fx of game.fx) {
            if (!['whisPortal', 'whisRecall'].includes(fx.type) || events.has(fx)) continue;
            events.add(fx);
            assert.equal(fx.route, route);
            if (fx.type === 'whisPortal') {
              assert.equal(fx.targetId, rival.id);
              entrance = fx.x;
              assert.ok((fx.x - whis.x) * (fx.toX - whis.x) < 0);
            } else {
              assert.deepEqual([fx.toX, fx.toY, fx.toZ], spot);
              assert.ok(Math.abs(fx.x - fx.toX) > 36);
            }
          }
          if (whis.recallPoint) {
            const { x, y, z } = whis.recallPoint;
            spot = [x, y + 99, z];
          }
        }
        assert.deepEqual([...events].map((fx) => fx.stage), [0, 1, 2, 3]);
        assert.equal(returns, 2);
        assert.equal(reversals, 28);
        assert.equal(whis.combo, 11);
        assert.equal(rival.mode, 'down');
        if (route === 'up') assert.ok(rival.vy > 14);
        if (route === 'down') assert.ok(rival.y > 60 && rival.vy < -20);
        if (route === 'neutral') assert.ok(Math.abs(rival.vx) > 20);
      }
    });
  }
  test('P' + (seat + 1) + ' Whis juggles on W, slides on S and can change direction after the launch', () => {
    const health = new Set();
    for (const route of ['up', 'down', 'switch', 'legacy']) {
      const { game, whis, rival, tick, down, up } = spar(seat);
      if (route === 'legacy') game.prismKit = false;
      down(route === 'down' ? 3 : 2);
      const hits = [];
      const exits = new Set();
      for (let t = 0; t < 215 && whis.combo < 11; t++) {
        if (route === 'switch' && t === 30) {
          up(2);
          down(3);
        }
        tick(t % 10 === 0 && t < 80);
        if (whis.combo > hits.length) {
          hits.push({ x: Math.abs(rival.x), y: rival.y, vy: rival.vy, staff: rival.reaction.staffRoute });
        }
        for (const fx of game.fx) if (fx.type === 'whisPortal') exits.add(fx);
      }
      assert.equal(hits.length, 11);
      assert.equal(exits.size, 2);
      health.add(rival.hp);
      if (route === 'legacy') {
        assert.equal(hits[3].y, 0);
        assert.ok(hits.every((hit) => !hit.staff));
        continue;
      }
      if (route === 'down') {
        assert.ok(hits.slice(0, 4).every((hit) => hit.y === 0));
        assert.ok(hits[3].x - hits[1].x > 150);
      } else {
        assert.ok(hits[1].vy > 10 && hits[2].y > 90 && hits[3].y > hits[2].y);
      }
      if (route === 'up') {
        assert.ok([...exits].every((gate) => gate.toY - 99 < 35));
        assert.ok(hits[10].vy > 18);
      } else {
        assert.ok([...exits].every((gate) => gate.toY - 99 > 160));
        for (const n of [4, 8]) {
          assert.equal(hits[n].staff, 'down');
          assert.ok(hits[n].vy < -30 && hits[n + 1].y === 0 && hits[n + 1].vy > 0);
        }
        assert.equal(game.finale?.route, 'down');
        for (let i = 0; i < 44; i++) tick();
        assert.equal(game.finale, null);
        let slams = 0;
        for (let i = 0; i < 24; i++) {
          tick();
          slams += game.fx.filter((e) => e.type === 'whisSlam' && e.t === 0).length;
        }
        assert.equal(rival.y, 0);
        assert.equal(slams, 1);
      }
    }
    assert.equal(health.size, 1, 'same full-combo damage as 3.38');
  });
  test('P' + (seat + 1) + ' Whis rewinds the visible double without dragging the hidden Itachi', () => {
    const { game, whis, rival, tick } = spar(seat, 130, 3);
    let recalls = 0;
    for (let t = 0; t < 215 && whis.combo < 11; t++) {
      tick(t % 10 === 0 && t < 80, { guard: true });
      if (game.staffRecall?.t === 0) {
        recalls++;
        const { path } = game.staffRecall;
        assert.equal(path[0].x, rival.x);
        assert.ok(Math.abs(path.at(-1).x - rival.x) > 196);
        assert.equal(game.history.at(-1).x, rival.veil.x);
      }
    }
    assert.equal(whis.combo, 11);
    assert.equal(recalls, 2);
    assert.equal(rival.veil.hp, 100);
  });
  test('P' + (seat + 1) + ' Minato can buffer Escape Flash during the visible rewind', () => {
    const { game, rival, tick } = spar(seat);
    const anchor = { x: 1110, z: 535, owner: rival, life: 1000 };
    game.anchors.push(anchor);
    for (let t = 0; t < 130 && !game.staffRecall; t++) tick(t % 10 === 0 && t < 80);
    assert.ok(game.staffRecall);
    const hp = rival.hp;
    tick(false, { press: 'step' });
    for (let i = 0; i < 30; i++) tick();
    assert.equal(game.staffRecall, null);
    assert.equal(rival.hp, hp);
    assert.deepEqual([rival.x, rival.z], [anchor.x, anchor.z]);
  });
  test('P' + (seat + 1) + ' Whis cannot pull Minato back from a combo escape', () => {
    const { game, whis, rival, down, tick } = spar(seat);
    const anchor = { x: 1110, z: 535, owner: rival, life: 1000 };
    game.anchors.push(anchor);
    down(3);
    for (let t = 0; t < 130 && whis.combo < 6; t++) tick(t % 10 === 0);
    assert.ok(whis.recallPoint);
    const hp = rival.hp;
    tick(false, { press: 'step' });
    for (let t = 0; t < 32; t++) {
      tick();
      assert.ok(!game.fx.some((e) => e.type === 'whisRecall'));
    }
    assert.equal(whis.combo, 0);
    assert.equal(rival.hp, hp);
    assert.deepEqual([rival.x, rival.z], [anchor.x, anchor.z]);
  });
}

test('single-controller training plays back both returns without dummy inputs', () => {
  const game = new Battle(2, 1, 1, true, 0);
  game.intro = 0;
  game.p[0].x = -65;
  game.p[1].x = 65;
  let recalls = 0;
  for (let t = 0; t < 215 && game.p[0].combo < 11; t++) {
    game.tick([{ dir: 0, depth: 0, press: t % 10 === 0 && t < 80 ? 'jab' : '' }]);
    if (game.staffRecall?.t === 0) recalls++;
  }
  assert.equal(recalls, 2);
  assert.equal(game.p[0].combo, 11);
});

test('directional staff whiffs do not summon portals, recall a distant rival or finish', () => {
  for (const modifier of [2, 3]) {
    const { game, whis, rival, down, up, tick } = spar(0, 1800);
    down(modifier);
    for (let t = 0; t < 170; t++) {
      tick(t % 10 === 0 && t < 80);
      if (t === 70) up(modifier);
      assert.ok(!whis.finisher && !whis.recallPoint);
      assert.ok(!game.fx.some((e) => e.type === 'whisPortal' || e.type === 'whisRecall'));
    }
    assert.equal(rival.hp, 100);
    assert.ok(game.distance(whis, rival) > 1200);
  }
});

test('older rules and the exhibition preserve the single heavy and rising strikes', () => {
  for (const [modifier, move] of [[2, 'rise'], [3, 'heavy']]) {
    for (const film of [true, false]) {
      const { game, whis, down, tick } = spar(0);
      game.chronos = game.film = film;
      down(modifier);
      tick(true);
      assert.equal(whis.mode, move);
    }
  }
});
