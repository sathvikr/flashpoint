'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'battle.js'), 'utf8');
const Battle = vm.runInNewContext(source + '\nBattle', { Sound: { play() {} } });
const input = (press = '', dir = 0) => ({ dir, guard: false, press });

// Play through the public tick loop. Give the same fighter either controller,
// and mirror stage distances so a positive offset always means "forward".
function duel(id, seat, distance = 120, center = 0) {
  const game = new Battle(1, seat ? 1 - id : id, 1);
  game.intro = 0;
  const a = game.p[seat];
  const b = game.p[1 - seat];
  const forward = seat ? -1 : 1;
  a.x = forward * (center - distance / 2);
  b.x = forward * (center + distance / 2);
  const gap = () => (b.x - a.x) * forward;
  const hits = [];

  function tick(press = '', dir = 0) {
    const hp = b.hp;
    const controls = [input(), input()];
    controls[seat] = input(press, dir * forward);
    game.tick(controls);
    if (b.hp < hp) hits.push({ gap: gap(), attackerY: a.y, targetY: b.y });
    for (const fighter of game.p) {
      assert.ok(Math.abs(fighter.x) <= 1480 && fighter.y >= 0, 'fighter left stage');
      const visibleX = fighter.hidden ? fighter.screenX : fighter.x;
      const reach = Math.abs(visibleX - game.focus) + 228;
      assert.ok(reach * game.zoom + game.shake <= 640, 'camera cropped a fighter');
      assert.ok(fighter.energy >= 0 && fighter.energy <= 100, 'invalid energy');
      assert.ok(Number.isInteger(fighter.pose) && fighter.pose >= 0 && fighter.pose < 32);
    }
  }
  function wait(ticks) {
    for (let t = 0; t < ticks; t++) tick();
  }
  function until(condition, message, limit = 100) {
    for (let t = 0; t < limit && !condition(); t++) tick();
    assert.ok(condition(), message);
  }
  return { game, a, b, forward, gap, hits, tick, wait, until };
}

for (const rival of [0, 2]) {
  const name = rival === 0 ? 'Minato' : 'Sasuke';
  for (const seat of [0, 1]) {
    const matchup = 'Whis P' + (seat + 1) + ' vs ' + name;
    const race = () => {
      const game = new Battle(1, seat ? rival : 1, 1, true, seat ? 1 : rival);
      game.intro = 0;
      return game;
    };

    test(matchup + ' runs and strafes 20% faster, including on diagonals', () => {
      for (const [dir, depth] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
      ]) {
        const g = race();
        const stride = [0, 0];
        for (let i = 0; i < 24; i++) {
          const before = g.p.map(({ x, z }) => ({ x, z }));
          g.tick([
            { dir, depth },
            { dir, depth },
          ]);
          g.p.forEach((f, n) => {
            stride[n] += Math.hypot(f.x - before[n].x, f.z - before[n].z);
          });
        }
        assert.ok(Math.abs(stride[seat] / stride[1 - seat] - 1.2) < 0.001);
      }
    });

    test(matchup + ' dashes and retreats farther in the same time', () => {
      for (const press of ['dash', 'evade']) {
        const g = race();
        const start = g.p.map((f) => f.x);
        // Both travel outwards, so neither an opponent nor a wall limits the dash.
        g.tick([input(press, -1), input(press, 1)]);
        for (let i = 0; i < 11; i++) {
          for (const f of g.p) {
            assert.equal(f.mode, 'dash');
            assert.equal(f.inv, Math.max(0, 8 - i));
            assert.equal(f.cd, 28 - i);
          }
          g.tick([input(), input()]);
        }
        const dist = g.p.map((f, n) => Math.abs(f.x - start[n]));
        assert.ok(g.p.every((f) => f.mode === 'idle'));
        assert.equal(dist[seat], press === 'dash' ? 616 : 440);
        assert.equal(dist[1 - seat], press === 'evade' ? 374 : rival === 0 ? 528 : 484);
      }
    });
  }
}

for (const id of [0, 1]) {
  for (const seat of [0, 1]) {
    const name = (id ? 'Whis' : 'Minato') + ' P' + (seat + 1);
    const setup = (distance, center) => duel(id, seat, distance, center);

    test(name + ' covers long distances in either dash direction', () => {
      for (const direction of [1, -1]) {
        const { a, forward, tick, wait } = direction === 1 ? setup(850) : setup(300, 210);
        const start = a.x;
        tick('dash', direction);
        wait(24);
        const travelled = (a.x - start) * forward * direction;
        assert.ok(travelled >= (id ? 390 : 420), 'dash travelled ' + travelled);
      }
    });

    test(name + ' uses a mark or advances continuously and evades away', () => {
      const chase = setup(590);
      if (!id) chase.b.mark = true;
      chase.tick('chase');
      chase.wait(25);
      if (!id) {
        assert.ok(chase.gap() < 0 && chase.gap() > -240);
        assert.equal(chase.b.mark, true);
        assert.equal(chase.a.face, -chase.forward);
      } else {
        assert.ok(chase.gap() > 0 && chase.gap() < 200);
        assert.equal(chase.a.face, chase.forward);
      }
      const evade = setup(130);
      evade.tick('evade');
      evade.wait(25);
      assert.ok(evade.gap() > 270, 'evade did not create space');
    });

    test(name + ' moves safely at both walls', () => {
      for (const [action, center] of [
        ['chase', 1305],
        ['evade', -1305],
      ]) {
        const { a, b, tick, wait } = setup(350, center);
        if (!id && action === 'chase') b.mark = true;
        tick(action);
        wait(38);
        assert.ok(Math.abs(a.x - b.x) >= 80, 'fighters still overlap at wall');
        assert.equal(a.face, Math.sign(b.x - a.x));
      }
    });

    test(name + ' uses a travelling projectile and a ranged spread', () => {
      for (const move of ['shot', 'fan']) {
        const { game, tick, hits, until, gap } = setup(530);
        if (id === 1 && move === 'fan') game.chronos = false; // 3.36 orb spread.
        tick(move);
        assert.equal(hits.length, 0, move + ' dealt instant damage');
        until(() => game.shots.length > 0, move + ' never left the hand');
        const trajectories = new Set(game.shots.map((shot) => Math.atan2(shot.vz, shot.vx)));
        assert.equal(trajectories.size, move === 'fan' ? (id ? 3 : 5) : 1);
        until(() => hits.length > 0, move + ' missed a stationary opponent');
        assert.ok(gap() > 300, move + ' should work without closing the gap');
      }
    });

    if (id === 0) {
      test(name + ' stamps a mark on contact and confirms into a warp slash', () => {
        const { a, b, game, hits, tick, until } = setup(163);
        tick('shot');
        assert.equal(a.mode, 'tag');
        assert.equal(b.mark, false);
        until(() => b.mark, 'palm missed');
        assert.equal(game.shots.length, 0);
        assert.equal(game.anchors.length, 0);
        assert.equal(b.hp, 100);
        assert.equal(a.energy, 50);
        assert.equal(a.combo, 0);
        assert.equal(b.mark, true);
        assert.ok(game.fx.some((f) => f.type === 'seal'));
        tick('shot');
        until(() => hits.length === 1, 'missing follow-up slash');
        assert.equal(b.hp, 96.92);
        assert.ok(hits[0].gap < 0);
        assert.equal(b.mark, true);
      });
      test(name + ' a distant shot never grants access to an enemy warp', () => {
        const { a, b, tick, until, gap, hits, wait } = setup(1020);
        tick('shot');
        until(() => hits.length === 1, 'kunai missed');
        assert.equal(b.mark, false);
        const before = gap();
        tick('chase');
        wait(24);
        assert.equal(a.hidden, 0);
        assert.ok(gap() > 400 && gap() < before - 200, 'ordinary dash, no warp');
        tick('shot');
        until(() => hits.length === 2, 'second kunai missed');
        assert.ok(gap() > 400);
        assert.equal(b.mark, false);
      });
    }

    test(name + ' uses a marked Rasengan or 3.36 barrier at a wall', () => {
      const { game, a, b, hits, tick, until } = setup(680, 1140);
      if (id) {
        game.chronos = false;
        const x = a.x;
        tick('step');
        assert.equal(a.barrier, 120);
        until(() => a.mode === 'idle', 'barrier stuck');
        assert.equal(a.x, x);
        assert.equal(b.hp, 100);
        return;
      }
      b.mark = true;
      tick('super');
      until(() => hits.length > 0, 'teleport attack missed at the wall');
      assert.ok(Math.abs(hits[0].gap) < 260);
    });

    test(name + ' can hit across the whole stage', () => {
      for (const move of ['shot', 'fan', 'assist', 'super', 'barrage', ...(!id ? ['nova'] : [])]) {
        const { game, b, hits, tick, until, wait } = setup(2960);
        if (id === 1 && move === 'fan') game.chronos = false;
        if (!id && ['super', 'barrage', 'nova'].includes(move)) b.mark = true;
        wait(1);
        tick(move);
        until(() => hits.length > 0, move + ' failed at maximum distance', 175);
        wait(60);
      }
    });

    test(name + ' assist attacks from range and cannot be repeated during cooldown', () => {
      const { a, game, hits, tick, until, wait } = setup(500);
      tick('assist');
      assert.ok(a.assistCD >= 359 && a.assistCD <= 360);
      assert.ok(game.shots.some((shot) => shot.assist));
      until(() => hits.length > 0, 'echo did not hit');
      wait(50);
      const hpEvents = hits.length;
      const remaining = a.assistCD;
      assert.ok(remaining > 0);
      tick('assist');
      wait(70);
      assert.equal(hits.length, hpEvents, 'assist fired twice');
      assert.ok(a.assistCD < remaining, 'cooldown restarted prematurely');
      until(() => a.assistCD === 0, 'cooldown failed to expire', 360);
      tick('assist');
      assert.ok(a.assistCD >= 359, 'assist never became available again');
    });

    test(name + ' chains four attack taps through a finisher and knockback', () => {
      const { a, b, hits, tick, until } = setup();
      for (let i = 1; i <= 4; i++) {
        tick('jab');
        until(() => hits.length >= i, 'chain dropped at hit ' + i, 45);
        assert.equal(a.combo, i);
      }
      assert.equal(hits[2].gap < 0, !id, 'only Minato crosses behind on hit three');
      until(() => b.y > 0, 'finisher failed to launch');
    });

    test(name + ' launches, jumps after the target and connects in midair', () => {
      const { game, hits, tick, until, a, b } = setup();
      // Whis's five-button launcher belongs to 3.36 and earlier rooms.
      if (id === 1) game.chronos = false;
      for (const i of [1, 2]) {
        tick('jab');
        until(() => hits.length === i, 'air juggle dropped at hit ' + i);
      }
      tick('rise');
      until(() => hits.length === 3, 'launcher missed');
      tick('jump');
      until(() => a.y > 30 && b.y > 30, 'could not follow launcher into the air');
      tick('jab');
      until(() => hits.length >= 4, 'air follow-up missed');
      assert.ok(hits[3].attackerY > 0 && hits[3].targetY > 0);
      assert.equal(a.combo, 4);
    });

    test(name + ' jumps a second time while airborne and lands', () => {
      const { a, tick, until, wait } = setup(550);
      tick('jump');
      until(() => a.y > 0 && a.vy < 0, 'first jump did not reach apex');
      const height = a.y;
      tick('jump');
      wait(3);
      assert.ok(a.y > height, 'second jump did not regain altitude');
      until(() => a.vy < 0, 'second jump did not reach apex');
      const peak = a.y;
      tick('jump');
      wait(3);
      assert.ok(a.y < peak, 'a third airborne jump should not be possible');
      until(() => a.y === 0, 'fighter failed to land');
    });

    for (const move of ['super', 'barrage', 'nova']) {
      const cost = move === 'nova' ? 50 : 30;
      test(name + ' spends ' + cost + ' energy on ' + move + ' with its prerequisites', () => {
        const low = setup();
        const prepare = ({ a, b }) => {
          if (!id && move !== 'super') b.mark = true;
          a.energy = cost;
          if (id && move === 'nova') a.hp = 84;
        };
        prepare(low);
        low.a.energy = cost - 1;
        low.tick(move);
        low.wait(145);
        assert.equal(low.hits.length, 0, 'insufficient meter still inflicted damage');
        assert.equal(low.a.energy, cost - 1);
        const active = setup();
        prepare(active);
        const { a, b, tick, hits, until, wait } = active;
        tick(move);
        if (id && move === 'nova') {
          assert.equal(a.energy, 0);
          assert.equal(a.hp, 84);
          assert.ok(active.game.rewind);
          wait(120);
          assert.equal(b.hp, 100);
          assert.equal(hits.length, 0);
          return;
        }
        assert.equal(a.energy, 0, 'incorrect activation cost');
        if (move === 'nova') until(() => a.y > 150, 'nova never rose above the target');
        until(() => hits.length >= (move === 'barrage' ? 4 : 1), 'missing ' + move + ' hit', 180);
        wait(120);
        assert.equal(a.y, 0, 'fighter never landed');
      });
    }
  }
}

test('Opening, run speed, wall-to-wall framing and warp recovery', () => {
  const game = new Battle(1, 0, 1);
  const [a, b] = game.p;
  assert.equal(a.x, -417);
  assert.equal(b.x, 417);
  assert.equal(game.zoom, 0.73);
  game.intro = 0;
  for (let i = 0; i < 200; i++) {
    const before = game.zoom;
    game.tick([input('', -1), input('', 1)]);
    if (i === 59) {
      assert.ok(a.x < -840 && b.x > 810, 'run across the wider arena is too slow');
    }
    assert.ok(Math.abs(before - game.zoom) < 0.02, 'camera jumped while running');
    for (const fighter of game.p) {
      assert.ok((Math.abs(fighter.x - game.focus) + 228) * game.zoom < 616);
    }
  }
  assert.equal(a.x, -1480);
  assert.equal(b.x, 1480);
  assert.ok(game.zoom > 0.35 && game.zoom < 0.37);
  b.mark = true;
  game.tick([input('chase'), input()]);
  for (let i = 0; i < 90; i++) {
    const before = game.focus;
    game.tick([input(), input()]);
    assert.ok(Math.abs(before - game.focus) * game.zoom < 70, 'camera jumped after teleport');
  }
  assert.ok(Math.abs(game.zoom - 0.85) < 0.005);
  assert.ok(game.focus > 1000);
  game.tick([input('heavy'), input()]);
  for (let i = 0; i < 35; i++) game.tick([input(), input()]);
  assert.ok(game.zoom > 0.98 && game.zoom <= 1.02, 'heavy strike did not pull camera in');
});

test('A retreating dash moves continuously and eases the camera', () => {
  const { game, tick } = duel(0, 0, 834);
  for (let i = 0; i < 8; i++) {
    const before = game.focus;
    tick(i === 0 ? 'dash' : '', -1);
    assert.equal(game.p[0].hidden, 0);
    assert.ok(Math.abs(game.focus - before) * game.zoom < 80);
  }
});

test('Two quick U presses from round start throw two separate kunai', () => {
  const { tick, hits, wait } = duel(0, 0, 834);
  tick('shot');
  wait(6);
  tick('shot');
  wait(62);
  assert.equal(hits.length, 2);
  assert.ok(hits.every((hit) => hit.gap > 800));
});

for (const id of [0, 1]) {
  test('Tightly spaced button taps retain order through hit-stop for fighter ' + id, () => {
    for (const route of [
      ['jab', 'jab', 'jab', 'jab'],
      ['jab', 'jab', 'rise', 'jump', 'jab'],
    ]) {
      const { game, tick, wait, hits } = duel(id, 0, 130);
      if (id === 1 && route.includes('rise')) game.chronos = false;
      for (const button of route) {
        tick(button);
        wait(7);
      }
      wait(70);
      assert.equal(hits.length, 4);
      if (route.includes('rise')) assert.ok(hits[3].targetY > 0);
    }
  });
}
