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

function match(seat, gap = 130, rival = 0) {
  const b = new Battle(3, seat ? rival : 1, 1, true, seat ? 1 : rival);
  b.netSeed = 191;
  b.localSeat = seat;
  b.intro = 0;
  b.p[0].x = -gap / 2;
  b.p[1].x = gap / 2;
  const w = b.p[seat], foe = b.p[1 - seat];
  const pad = new FightControls(keys[seat]);
  function tick(mine = {}, theirs = {}) {
    const data = [mine, theirs].map((input) =>
      NetMatch.unpack(NetMatch.pack({ walk: true, dir: 0, depth: 0, press: '', ...input })),
    );
    b.tick(seat ? data.reverse() : data);
  }
  function until(fn) {
    for (let i = 0; i < 240 && !fn(); i++) tick();
    assert.ok(fn(), 'Timed out waiting for ' + fn);
  }
  return { b, w, foe, tick, until, pad };
}
for (const seat of [0, 1]) {
  const label = 'P' + (seat + 1) + ' Whis ';
  test(label + 'taps S+U in hit-stop, undoes two hits and buffers a counter on the way back', () => {
    const { b, w, foe, tick, until, pad } = match(seat);
    const origin = foe.x;
    w.mark = true;
    b.anchors.push({ owner: foe, x: 713, z: 12, life: 990 });
    tick({}, { press: 'jab' });
    until(() => foe.combo === 1);
    tick({}, { press: 'jab' });
    until(() => foe.combo === 2);
    assert.ok(b.stop && w.stun);
    const loss = 100 - w.hp, ki = w.energy;
    for (const i of [4, 3, 7]) pad.down(keys[seat][i], w);
    const input = pad.read();
    assert.equal(input.press, 'step');
    tick(input, { press: 'jab' });
    until(() => b.rewind);
    assert.equal(b.rewind.mini, true);
    assert.equal(b.cut, 0);
    assert.equal(w.hp, +(100 - loss / 2).toFixed(2));
    assert.equal(w.energy, ki - 15);
    assert.equal(w.stun + foe.combo + foe.ttl + foe.followUps.length + w.barrier, 0);
    assert.ok(w.mark && b.anchors.length === 1);
    const whisAt = w.x;
    for (let i = 0; i < 16; i++) tick({ press: i === 12 ? 'heavy' : '' });
    assert.equal(b.rewind, null);
    assert.equal(w.x, whisAt);
    assert.equal(foe.x, origin);
    assert.equal(foe.stun, 22);
    assert.equal(w.inv, 14);
    tick({}, { press: 'jab' });
    assert.equal(w.mode, 'jab');
    assert.equal(w.route, 'down');
    until(() => foe.hp < 100);
    assert.equal(w.combo, 1);
    const hp = w.hp, energy = w.energy;
    tick({ press: 'step' });
    until(() => !b.stop);
    tick();
    assert.equal(b.rewind, null, 'a spent wound must not restart the rewind');
    assert.equal(w.hp, hp);
    assert.equal(w.energy, energy);
  });
  test(label + 'reverses a knockdown, leaving only the unpaid half for Do-Over', () => {
    const { b, w, foe, tick, until } = match(seat);
    w.energy = 100;
    tick({}, { press: 'heavy' });
    until(() => w.mode === 'down');
    const hurt = w.hp;
    tick({ press: 'step' });
    until(() => b.rewind);
    assert.ok(w.hp > hurt && w.hp < 100 && !w.stun);
    until(() => !b.rewind);
    const hp = foe.hp;
    tick({ press: 'nova' });
    assert.equal(w.energy, 35);
    assert.equal(w.hp, 100);
    assert.equal(foe.hp, hp);
    assert.ok(!b.rewind.mini);
  });
  test(label + 'can only rewind recent real HP loss within the window and at the correct price', () => {
    const { b, w, tick, until } = match(seat);
    w.illusionDamage = 12;
    tick({ press: 'step' });
    assert.ok(!b.rewind && w.energy === 50);
    delete w.illusionDamage;
    tick({}, { press: 'jab' });
    until(() => b.stop);
    w.energy = 14;
    tick({ press: 'step' });
    until(() => !b.stop);
    tick();
    assert.ok(!b.rewind && w.energy === 14 && w.hp < 100);
    const hurt = w.hp;
    w.energy = 100;
    for (let i = 0; i < 48; i++) tick();
    tick({ press: 'step' });
    assert.ok(!b.rewind && w.hp === hurt);
    for (let i = 0; i < 132; i++) tick();
    tick({ press: 'nova' });
    assert.equal(w.hp, hurt);
    assert.ok(b.rewind && w.energy === 50);
  });
  test(label + 'caps healing even under sustained pressure and never revives after KO', () => {
    for (const [press, amount] of [['step', 6], ['nova', 22]]) {
      const { w, tick, b } = match(seat);
      tick();
      w.hp = 40;
      tick({ press });
      assert.equal(w.hp, 40 + amount);
      b.reset();
      b.intro = 0;
      assert.equal(b.sinceRewind, 0);
      tick();
      b.p[seat].hp = 0;
      tick({ press });
      assert.ok(!b.rewind && b.ending);
    }
  });
  test(label + 'cage pins every face and corner, allows Whis through, then expires', () => {
    const { b, w, foe, tick, until } = match(seat, 660);
    tick({ press: 'fan' });
    assert.equal(w.energy, 35);
    until(() => b.prism);
    const { x, z, radius } = b.prism;
    assert.equal(x, foe.x);
    assert.equal(b.prism.life, 180);
    assert.equal(b.shots.length, 0);
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      foe.x = x + Math.cos(a) * 800;
      foe.z = z + Math.sin(a) * 800;
      w.x = x > 0 ? -1350 : 1350;
      tick();
      const span = Math.hypot(foe.x - x, foe.z - z);
      const expected = radius / (k % 2 ? Math.cos(Math.PI / 6) : 1);
      assert.ok(Math.abs(span - expected) < 0.001, 'wall ' + k);
      assert.ok(Math.abs(w.x - x) > radius);
    }
    assert.ok(b.fx.some((e) => e.type === 'prismHit'));
    until(() => w.mode === 'idle');
    tick({ press: 'fan' });
    assert.equal(w.energy, 35);
    assert.ok(b.prism.age > 10);
    until(() => b.prism.life === 1);
    foe.x = x + 610;
    tick();
    assert.equal(b.prism, null);
    assert.ok(foe.x - x > radius);
  });
  test(label + 'restores prism and active rewind during rollback without polluted timers', () => {
    const { b, w, foe, tick, until } = match(seat, 650);
    const net = new NetMatch({ battle: b, seed: 191, seat, send() {}, fail: assert.fail });
    tick({ press: 'fan' });
    until(() => b.prism);
    const snap = net.snapshot(), hash = net.checksum();
    foe.x = 1200;
    tick();
    assert.ok(b.prism.age);
    net.restore(snap);
    assert.equal(net.checksum(), hash);
    assert.equal(b.prism.age, 0);
    w.hp -= 9;
    tick({ press: 'step' });
    assert.ok(b.rewind.mini);
    const snap2 = net.snapshot();
    until(() => !b.rewind);
    const final = net.checksum();
    net.restore(snap2);
    until(() => !b.rewind);
    assert.equal(net.checksum(), final);
  });
}

// Run attacks against a live cast, including the startup and the caster's
// recovery. The guest input goes through the same packing as an online room.
function cage(seat, id = 0, gap = 800) {
  const duel = match(seat, gap, id);
  const { b, w, foe, tick, until } = duel;
  foe.x = 0;
  w.x = gap;
  b.orient();
  w.energy = foe.energy = 100;
  tick({ press: 'fan' });
  until(() => b.prism && w.mode === 'idle');
  return duel;
}
for (const seat of [0, 1]) {
  const label = 'P' + (seat + 1) + ' Prism Cage ';
  test(label + 'stops enemy fire on all faces and at corners, including offset spawns', () => {
    const { b, w, foe } = cage(seat);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6, dx = Math.cos(angle), dz = Math.sin(angle);
      const radius = b.prism.radius / (i % 2 ? Math.cos(Math.PI / 6) : 1);
      for (const offset of [0, radius - 5]) {
        Object.assign(foe, { x: offset * dx, z: offset * dz });
        Object.assign(w, { x: dx * (radius + 12), z: dz * (radius + 12) });
        b.shoot(foe, w, 'shot');
        for (let n = 0; n < 14; n++) b.projectiles();
        assert.equal(b.shots.length + b.anchors.length, 0);
        const hit = b.fx.at(-1);
        assert.ok(hit.blocked);
        assert.ok(Math.abs(Math.hypot(hit.x, hit.z) - radius) < 1e-6);
        assert.equal(w.hp, 100);
      }
    }
    assert.equal(w.instinctHits || 0, 0);
    assert.equal(foe.combo, 0);
  });
  test(label + 'opens only for Whis, including a simultaneous incoming blade', () => {
    for (const press of ['shot', 'super']) {
      const { b, w, foe, tick, until } = cage(seat);
      tick({ press });
      until(() => b.fx.some((e) => e.type === 'prismPort' && e.t >= e.lead));
      const port = b.fx.find((e) => e.type === 'prismPort');
      assert.equal(port.x, 370);
      assert.equal(port.z, 0);
      if (press === 'super') assert.equal(port.y, 212);
      b.shoot(foe, w, 'shot');
      const blade = b.shots.at(-1);
      Object.assign(blade, { x: 352, y: port.y, vx: 40 });
      tick();
      assert.ok(b.fx.some((fx) => fx.blocked));
      until(() => foe.hp < 100);
      assert.equal(w.hp, 100);
      assert.ok(b.prism);
    }
  });
  test(label + 'blocks pulls, seals, grabs, slashes, genjutsu, pillars and flames before rewards', () => {
    for (const [id, press] of [[0, 'jab'], [0, 'shot'], [2, 'fan'], [3, 'barrage'], [4, 'nova'],
      [5, 'grab'], [5, 'barrage'], [5, 'nova'], [2, 'super'], [3, 'super'], [4, 'super'], [5, 'super']]) {
      const { b, w, foe, tick } = cage(seat, id, 460);
      foe.x = 345;
      b.orient();
      tick({}, { press });
      let blocked = false;
      for (let n = 0; n < 110; n++) {
        tick();
        if (b.fx.some((fx) => fx.blocked)) blocked = true;
        assert.ok(!w.stun && !w.mark && !w.tsuku && !w.lastHit && w.mode !== 'caught');
        assert.equal(w.hp, 100);
        assert.equal(foe.combo, 0);
        assert.equal(b.zones.length, 0);
      }
      assert.ok(blocked, 'wall contact for ' + id + ' ' + press);
    }
  });
  test(label + 'keeps walking and ordinary dashes on the trapped side and allows hits inside', () => {
    for (const press of ['', 'dash', 'chakraDash', 'guardDash']) {
      const { b, foe, tick } = cage(seat);
      foe.x = 345;
      let struck = false;
      for (let t = 0; t < 60; t++) {
        tick({}, { dir: 1, guard: press === 'guardDash', press: t ? '' : press });
        if (b.fx.some((e) => e.type === 'prismHit')) struck = true;
        assert.ok(!b.prismWall(b.prism, foe));
      }
      assert.ok(struck, press || 'walk');
      assert.ok(!b.prism.outside);
    }
    const { w, tick, until } = cage(seat, 0, 125);
    tick({}, { press: 'jab' });
    until(() => w.hp < 100);
  });
  test(label + 'keeps true teleport exits, including a flash to an old anchor and Kamui', () => {
    for (const [id, press] of [[0, 'step'], [2, 'step'], [4, 'fan']]) {
      const { b, w, foe, tick } = cage(seat, id);
      if (id === 0) b.anchors.push({ x: -835, z: 121, life: 1000, owner: foe });
      const life = b.prism.life;
      tick({}, { press });
      for (let t = 1; t < 28; t++) tick();
      assert.ok(b.prism.outside && Math.abs(foe.x) > 370, 'warp ' + id);
      assert.ok(b.prism.life <= life - 20);
      if (id === 2) assert.equal(w.x, 0);
      if (id === 0) {
        assert.equal(foe.x, -835);
        b.shoot(foe, w, 'shot');
        for (let t = 0; t < 50; t++) tick();
        assert.ok(!b.shots.length && !b.anchors.length && w.hp === 100);
      }
      const sign = Math.sign(foe.x);
      foe.x = -sign * 640;
      b.confine(foe);
      assert.ok(foe.x * sign > 370);
    }
  });
  test(label + 'keeps Limbo attacks and guarded Flash Dance on the correct side', () => {
    const { b, w, tick } = cage(seat, 5, 730);
    tick({}, { press: 'fan' });
    for (let i = 0; i < 130; i++) tick();
    assert.equal(w.hp, 100);
    assert.ok(b.prism);
    const duel = cage(seat, 0, 490);
    duel.b.anchors.push({ x: 255, z: 0, owner: duel.foe, life: 500 });
    const ki = duel.w.energy;
    for (let i = 0; i < 18; i++)
      duel.tick({ guard: true }, { press: i ? '' : 'barrage', dance: true });
    assert.ok(duel.b.fx.some((e) => e.blocked));
    assert.ok(duel.w.energy >= ki - 1);
  });
}
