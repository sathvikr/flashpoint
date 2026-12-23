'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const Battle = vm.runInNewContext(readFileSync(join(__dirname, 'battle.js'), 'utf8') + '\nBattle', {
  Sound: { play() {} },
  Math: Object.assign(Object.create(Math), { random: () => 0.81 }),
});

function duel(seat, rival, gap = 130, kind = 1) {
  const game = new Battle(kind, seat ? rival : 2, 1, true, seat ? 2 : rival);
  game.intro = 0;
  game.p[0].x = -gap / 2;
  game.p[1].x = gap / 2;
  const tick = (attack = '', other = '', guard = false, block = false) => {
    const controls = [
      { dir: 0, press: attack, guard: block },
      { dir: 0, press: other, guard },
    ];
    game.tick(seat ? controls.reverse() : controls);
  };
  const until = (condition) => {
    for (let i = 0; i < 300 && !condition(); i++) tick();
    assert.ok(condition(), String(condition));
  };
  return { game, s: game.p[seat], target: game.p[1 - seat], tick, until };
}

const span = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function blade(game, owner, x, z = 0) {
  game.plant({ id: owner.id, owner, x, z, shuriken: owner.id === 2 });
  return game.anchors.at(-1);
}

for (const seat of [0, 1]) {
  const side = seat ? -1 : 1;
  const label = 'P' + (seat + 1) + ' Sasuke ';
  for (const press of ['selfSwap', 'rivalSwap']) {
    test(label + press + ' breaks a multi-hit barrage during hit-stop', () => {
      const { game, s, target, tick, until } = duel(seat, 0);
      // In a 3.12 room a marked Yellow Flash leaves Minato's kunai in play.
      game.flashDance = false;
      const near = blade(game, s, -390 * side);
      const far = blade(game, target, 1190 * side, -480);
      s.mark = true;
      tick('', 'barrage');
      until(() => game.stop && target.combo === 2);
      const actor = press === 'selfSwap' ? s : target;
      const from = [actor.x, actor.z],
        hp = s.hp,
        life = far.life;
      s.energy = 5;
      tick(press, '', false, true);
      until(() => s.mode === 'step');
      assert.deepEqual([actor.x, actor.z], [1190 * side, -480]);
      assert.deepEqual([far.x, far.z], from);
      assert.equal(far.life, life - 1);
      assert.equal(far.owner, target);
      assert.equal(game.bladeTarget(target, true), far);
      assert.equal(near.owner, s);
      assert.ok(!s.stun && !target.combo && target.broken);
      assert.equal(s.energy, 0);
      assert.equal(s.swapCD, 90);
      for (let n = 0; n < 60; n++) tick();
      assert.equal(s.hp, hp);
      assert.ok(span(target, s) > 880);
    });
    test(label + press + ' cancels an offensive hit into a pursuit cut', () => {
      const { game, s, target, tick, until } = duel(seat, 0);
      const destination = blade(game, s, side * (press === 'selfSwap' ? 200 : -180));
      blade(game, target, side * 1080);
      tick('jab');
      until(() => s.combo === 1 && game.stop);
      const saved = s.energy;
      tick(press);
      tick('jab');
      until(() => s.mode === 'step');
      assert.equal(s.energy, saved - 5);
      assert.ok(span(s, target) < 280);
      assert.ok(span(destination, press === 'selfSwap' ? target : s) < 200);
      until(() => s.combo === 2);
      assert.ok(s.pursuit);
    });
  }
  test(label + 'brings Minato in with his own flying blade', () => {
    const { game, s, target, tick, until } = duel(seat, 0, 820);
    blade(game, s, 240 * side);
    tick('', 'shot');
    until(() => game.shots.length && span(s, game.shots[0]) < 185);
    const shot = game.shots[0];
    const start = target.x,
      impact = shot.x;
    tick('rivalSwap');
    assert.equal(target.x, impact);
    assert.equal(shot.x, start + shot.vx);
    assert.equal(shot.owner, target);
    assert.equal(s.x, -410 * side);
    assert.equal(s.hp, 100);
    assert.equal(s.energy, 45);
    tick('jab');
    until(() => target.hp < 100);
  });
  test(label + 'pulls an airborne target without damage and buffers three cuts', () => {
    for (const delay of [1, 8, 15, 21, 25]) {
      const { game, s, target, tick } = duel(seat, 0, 890);
      s.energy = 15;
      tick('fan', 'jump');
      assert.equal(s.energy, 0);
      assert.equal(s.mode, 'pull');
      let previous = span(s, target);
      for (let frame = 1; frame <= 70 && s.combo < 3; frame++) {
        tick([delay, delay + 10, delay + 20].includes(frame) ? 'jab' : '');
        if (frame === 9) assert.ok(target.y > 0 && s.connected);
        if (frame >= 10 && frame <= 21) {
          assert.equal(target.mode, 'hit');
          assert.equal(target.hp, 100);
          assert.ok(span(s, target) <= previous + 0.01);
          previous = span(s, target);
        }
        if (frame === 21) assert.ok(previous < 145 && target.y < 2);
      }
      assert.equal(s.combo, 3, 'jab at ' + delay);
      assert.equal(game.cut, 0);
    }
  });
  test(label + 'extends sword chains through Pull with no idle gap', () => {
    for (const cadence of [8, 12, 16]) {
      const { game, s, target, tick } = duel(seat, 0);
      const commands = ['jab', 'jab', 'fan', 'jab', 'jab', 'jab'];
      let drawn = false;
      for (let n = 0; n < 175 && s.combo < 5; n++) {
        tick(n % cadence ? '' : commands[n / cadence]);
        if (s.mode === 'pull' && s.connected) drawn = true;
        if (s.combo) assert.equal(target.mode, 'hit', 'frame ' + n + ' of ' + cadence + ' cadence');
      }
      assert.ok(drawn);
      assert.equal(s.combo, 5, 'cadence ' + cadence);
      assert.equal(game.cut, 0);
    }
  });
}

test('Shuriken land on impact and miss, expire independently, and never count for Minato', () => {
  for (const miss of [false, true]) {
    const { game, s, target, tick, until } = duel(0, 0, 570);
    tick('shot');
    until(() => game.shots.length);
    assert.ok(game.shots[0].shuriken);
    if (miss) target.z = 450;
    until(() => game.anchors.length);
    const star = game.anchors[0];
    assert.equal(target.hp === 100, miss);
    assert.equal(star.life, 420);
    assert.equal(star.owner, s);
    assert.equal(game.bladeTarget(target, true), null);
    for (let n = 0; n < 10; n++) blade(game, s, star.x);
    assert.equal(game.anchors.length, 11);
    tick('selfSwap');
    until(() => !game.stop);
    if (!s.swapCD) tick();
    assert.equal(star.life, 419);
    assert.equal(star.x, -285);
    until(() => star.life === 150);
    until(() => !game.anchors.length);
  }
});

test('An in-flight self swap leaves the spinning blade at the old position with its velocity', () => {
  const { game, s, target, tick, until } = duel(0, 0, 640);
  tick('shot');
  until(() => game.shots.length && span(target, game.shots[0]) < 240);
  const star = game.shots[0],
    from = s.x,
    to = star.x;
  tick('selfSwap');
  assert.equal(s.x, to);
  assert.equal(star.x, from + star.vx);
  assert.equal(star.owner, s);
  until(() => game.anchors.length);
  assert.equal(game.anchors[0].owner, s);
});

test('Intelligent swap chooses a trap, a safe flank, and a distant retreat as pressure changes', () => {
  const { game, s, target } = duel(0, 3, 690);
  const near = blade(game, s, s.x + 102);
  const trap = blade(game, s, s.x + 275);
  const front = blade(game, s, target.x - 112);
  const flank = blade(game, s, target.x + 145);
  const retreat = blade(game, s, -1240, 200);
  const choose = (kind = 'rivalSwap', dir = 0) => game.swapTarget(s, target, kind, dir);
  assert.equal(choose(), near);
  target.set('charge');
  game.blackFire(trap);
  assert.equal(choose(), trap);
  assert.equal(choose('selfSwap'), flank);
  game.blackFire(flank, 3);
  assert.equal(choose('selfSwap'), front);
  game.shots.push({
    owner: target,
    id: 3,
    mode: 'blackfire',
    vx: 29,
    vz: 0,
    x: front.x - 290,
    z: 0,
  });
  assert.equal(choose('selfSwap'), trap);
  assert.equal(choose('rivalSwap', 1), flank);
  assert.equal(choose('rivalSwap', -1), retreat);
  target.set('dash');
  target.vx = -40;
  assert.equal(choose(), retreat);
  assert.equal(choose('selfSwap'), retreat);
});

test('Failed and unsafe swaps leave both chakra and cooldown untouched', () => {
  const { game, s, target, tick } = duel(0, 0, 180);
  tick('rivalSwap');
  assert.equal(s.swapCD, 0);
  assert.equal(s.energy, 50);
  s.set('hit');
  s.stun = 10;
  blade(game, target, 120);
  tick('selfSwap');
  tick('rivalSwap');
  assert.equal(s.mode, 'hit');
  assert.equal(s.swapCD, 0);
  assert.equal(s.energy, 50);
  blade(game, target, 870);
  s.energy = 4;
  tick('rivalSwap');
  assert.equal(s.swapCD, 0);
  assert.equal(s.energy, 4);
  s.energy = 10;
  tick('rivalSwap');
  tick('step');
  tick('selfSwap');
  assert.equal(s.energy, 5);
  assert.equal(s.swapCD, 88);
  assert.equal(target.x, 870);
});

test('Whis bolts and Itachi shuriken work as targets, support calls and flames do not', () => {
  for (const id of [1, 3]) {
    const { game, s, target, tick, until } = duel(0, id, 600);
    if (id === 3) game.shoot(target, s, 'blackfire');
    game.shoot(target, s, 'assist');
    assert.equal(game.swapTarget(s, target, 'rivalSwap'), null);
    game.shots = [];
    tick('', 'shot');
    until(() => game.shots.length && span(game.shots[0], s) < 175);
    const shot = game.shots[0],
      x = shot.x;
    tick('rivalSwap');
    assert.equal(target.x, x);
    assert.equal(shot.owner, target);
    assert.equal(s.energy, 45);
  }
});

test('Whis reflects a spinning shuriken into an orb, and rewind clears all planted stars', () => {
  const { game, s, target, tick, until } = duel(0, 1, 700);
  game.chronos = false; // 3.36 orb reflection
  tick('shot', 'step');
  until(() => game.shots[0]?.owner === target);
  assert.ok(!game.shots[0].shuriken);
  until(() => !game.shots.length);
  assert.equal(game.anchors.length, 0);
  blade(game, s, 300);
  target.energy = 100;
  tick('selfSwap', 'nova');
  until(() => game.rewind);
  assert.equal(game.anchors.length, 0);
  until(() => !game.rewind);
  tick();
  assert.ok(!s.swapCD && !s.cancelSwap);
});

test('Pull respects reach, guard, dashes, sidesteps, Ultra Instinct and Barrier', () => {
  for (const type of ['guard', 'dash', 'range', 'strafe', 'instinct', 'barrier']) {
    const { game, s, target, tick } = duel(
      0,
      ['instinct', 'barrier'].includes(type) ? 1 : 0,
      type === 'range' ? 1040 : 520,
    );
    if (type === 'barrier') game.chronos = false;
    tick('fan', type === 'barrier' ? 'step' : '');
    for (let n = 1; n <= 12; n++) {
      game.tick([
        { dir: 0, press: '' },
        {
          walk: true,
          guard: ['guard', 'instinct'].includes(type),
          dir: type === 'strafe' ? 1 : 0,
          press: type === 'dash' && n === 4 ? 'dash' : '',
        },
      ]);
    }
    assert.ok(!s.connected && !target.stun && target.hp === 100, type);
    if (type === 'instinct') assert.ok(target.dodge);
    if (type === 'barrier') assert.equal(target.barrier, 108);
  }
});

test('A planted kunai can break Pull before the queued jab lands', () => {
  const { game, s, target, tick, until } = duel(1, 0, 640);
  blade(game, target, -1290);
  tick('fan');
  until(() => s.connected);
  tick('jab');
  tick('', 'groundWarp');
  for (let n = 0; n < 40; n++) tick();
  assert.equal(target.x, -1290);
  assert.equal(target.hp, 100);
  assert.ok(!s.combo && !target.stun);
});

test('Pull interrupts a swing on its contact tick from either seat and leaves Kirin charged', () => {
  for (const seat of [0, 1]) {
    const { s, target, tick } = duel(seat, 0);
    s.storm = 300;
    tick('fan');
    for (let n = 1; n <= 10; n++) tick('', n === 4 ? 'jab' : '');
    assert.equal(s.mode, 'pull');
    assert.ok(s.connected && s.hp === 100 && s.storm);
    assert.equal(target.mode, 'hit');
    assert.equal(s.energy, 35);
  }
});

test('Kirin requires the fireball confirm. Old rooms retain 20 Ki and the W+U trigger', () => {
  const d = duel(0, 0);
  d.tick('kirin');
  assert.equal(d.s.energy, 50);
  assert.notEqual(d.s.mode, 'kirin');
  d.game.gravityKit = false;
  d.tick('step');
  assert.equal(d.s.energy, 30);
  d.until(() => d.s.mode === 'idle');
  d.s.storm = 150;
  d.s.energy = 100;
  d.tick('fan');
  assert.equal(d.s.mode, 'kirin');
});
