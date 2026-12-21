'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { Script } = require('node:vm');
const { createRelay } = require('./server.cjs');

const gameScript = new Script(
  ['battle.js', 'netcode.js', 'session.js']
    .map((file) => readFileSync(join(__dirname, '..', file), 'utf8'))
    .join('\n') + '\nDuelSession',
);

function client(server, seat, fighter, runtime = {}) {
  // Each player owns a separate game runtime and a native WebSocket.
  const DuelSession = gameScript.runInNewContext({
    WebSocket,
    crypto,
    performance,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Sound: { play() {} },
    ...runtime,
  });
  const peer = { games: [], ends: 0, failures: [] };
  peer.session = new DuelSession({
    seat,
    fighter,
    server,
    onStatus(status, code) {
      peer.status = status;
      if (status === 'invite') peer.code = code;
    },
    onGame(game) {
      peer.games.push(game);
    },
    onEnd() {
      peer.ends++;
    },
    onFail(reason) {
      peer.failures.push(reason);
    },
  });
  return peer;
}

async function until(peers, description, complete, advance) {
  const deadline = performance.now() + 5000;
  while (!complete()) {
    for (const peer of peers) assert.deepEqual(peer.failures, [], description);
    assert.ok(performance.now() < deadline, 'Timed out waiting for ' + description);
    advance?.();
    await delay(1);
  }
}

async function pair(t, fighter, hostRuntime) {
  const relay = createRelay();
  const peers = [];
  t.after(async () => {
    for (const { session } of peers) session.close(false);
    await new Promise((resolve) => relay.close(resolve));
  });
  relay.listen(0, '127.0.0.1');
  await once(relay, 'listening');
  const url = 'ws://127.0.0.1:' + relay.address().port + '/v1';
  peers.push(client(url, 0, fighter, hostRuntime), client(url, 1, fighter ? 0 : 1));
  const [host, guest] = peers;
  await host.session.connect();
  await until(peers, 'room code', () => host.code);
  assert.match(host.code, /^[A-Z2-9]{6}$/);
  await guest.session.connect(host.code);
  await until(peers, 'hello exchange', () => peers.every((p) => p.status === 'ready'));
  assert.equal(guest.session.fighter, fighter);
  assert.equal(guest.session.seed, host.session.seed);
  return peers;
}

// Advance the host's heartbeat clock without waiting 15 seconds in real time.
// The guest can keep pinging even when its game loop has stopped sending input.
async function timedPair(t) {
  let now = 0,
    heartbeat;
  const peers = await pair(t, 0, {
    performance: { now: () => now },
    setInterval(fn) {
      heartbeat = fn;
      return fn;
    },
    clearInterval() {},
  });
  const host = peers[0].session;
  function advance(ms) {
    now += ms;
    host.receive(JSON.stringify({ t: 'ping', at: now }));
    heartbeat();
  }
  function stall() {
    for (let i = 0; i < 20; i++) host.tick(() => ({}));
    assert.equal(host.match.stalled, true);
  }
  return { peers, host, advance, stall };
}

async function start(peers, id) {
  const [first, second] = peers;
  first.session.ready();
  await until(peers, 'first ready', () => second.session.remoteReady);
  for (const p of peers) assert.equal(p.games.length, id - 1);
  second.session.ready();
  await until(peers, 'both ready', () => peers.every((p) => p.games.length === id));
  for (const { session, games } of peers) {
    assert.equal(session.id, id);
    assert.equal(games.at(-1).localSeat, session.seat);
    assert.equal(games.at(-1).guardSpacing, true);
    assert.equal(games.at(-1).timedKunai, true);
    assert.equal(games.at(-1).rinneganSight, true);
    assert.equal(games.at(-1).lockOnSteering, true);
    assert.equal(games.at(-1).gravityKit, true);
    assert.equal(games.at(-1).instinctCounter, true);
    assert.equal(games.at(-1).instinctEvades, true);
    assert.equal(games.at(-1).genjutsuKit, true);
    assert.equal(games.at(-1).duelUpdate, true);
    assert.equal(games.at(-1).rinneganBreak, true);
    assert.equal(games.at(-1).illusoryDouble, true);
    assert.equal(games.at(-1).revealCast, true);
    assert.equal(games.at(-1).netSeed, (session.seed + id) >>> 0);
  }
}

function sameGame([host, guest]) {
  // Compare the simulation independently of the protocol's own checksums.
  const state = (peer) => {
    const game = structuredClone(peer.games.at(-1));
    delete game.localSeat;
    return game;
  };
  assert.deepEqual(state(host), state(guest));
}

test('rejects a 3.4 peer before conflicting stun and kunai rules can desync', () => {
  const host = client('ws://127.0.0.1', 0, 1);
  host.session.receive(JSON.stringify({ t: 'hello', v: 7, seat: 1, fighter: 0, seed: 1 }));
  assert.deepEqual(host.failures, ['Both players need the same game version.']);
  assert.equal(host.games.length, 0);
  assert.equal(host.session.closed, true);
});

test('a stalled match closes after 15 seconds without remote input despite pings', async (t) => {
  const { peers, host, advance, stall } = await timedPair(t);
  advance(20000); // Waiting at fighter selection does not consume the match timeout.
  await start(peers, 1);
  stall();
  advance(14999);
  assert.equal(host.closed, false);
  advance(1);
  assert.equal(host.closed, true);
  assert.equal(peers[0].failures.length, 1);
});

test('input resumes play and gives a subsequent stall a fresh timeout', async (t) => {
  const { peers, host, advance, stall } = await timedPair(t);
  await start(peers, 1);
  stall();
  const frame = host.match.frame;
  advance(14000);
  peers[1].session.tick(() => ({}));
  await until(
    peers,
    'host resumes',
    () => host.match.frame > frame,
    () => host.tick(() => ({})),
  );
  assert.equal(host.match.stalled, false);
  stall();
  advance(14999);
  assert.equal(host.closed, false);
  advance(1);
  assert.equal(host.closed, true);
});

test('only a stalled match times out and a rematch resets the input deadline', async (t) => {
  const { peers, host, advance, stall } = await timedPair(t);
  await start(peers, 1);
  advance(20000);
  assert.equal(host.closed, false);
  // Complete the last frame of the winning round on both clients.
  for (const peer of peers) {
    peer.games[0].intro = 0;
    peer.games[0].score[0] = 2;
    peer.games[0].ending = 111;
  }
  await until(
    peers,
    'results',
    () => peers.every((p) => p.ends),
    () => {
      for (const peer of peers) peer.session.tick(() => ({}));
    },
  );
  advance(20000);
  await start(peers, 2);
  stall();
  advance(14999);
  assert.equal(host.closed, false);
  advance(1);
  assert.equal(host.closed, true);
});

test('a 3.5 peer without the spacing flag still plays with legacy collision', () => {
  const host = client('ws://127.0.0.1', 0, 1);
  host.session.receive(JSON.stringify({ t: 'hello', v: 8, seat: 1, fighter: 0, seed: 1 }));
  assert.equal(host.status, 'ready');
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
  assert.deepEqual(host.failures, []);
  assert.equal(host.games[0].guardSpacing, false);
  assert.equal(host.games[0].timedKunai, false);
  host.session.close(false);
});

test('an earlier playtest keeps reusable kunai even with current movement rules', () => {
  const host = client('ws://127.0.0.1', 0, 1);
  const hello = { t: 'hello', v: 8, seat: 1, fighter: 0, seed: 1, guardSpacing: true };
  host.session.receive(JSON.stringify(hello));
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
  const game = host.games[0];
  assert.equal(game.guardSpacing, true);
  assert.equal(game.timedKunai, false);
  game.intro = 0;
  const [whis, minato] = game.p;
  game.plant({ owner: minato, x: 420, z: 125 });
  for (let i = 0; i < 450; ++i) game.tick([{ dir: 0 }, { dir: 0 }]);
  assert.equal(game.anchors.length, 1);
  game.flyToBlade(minato, whis, game.anchors[0]);
  assert.equal(minato.x, 420);
  assert.equal(game.anchors.length, 1);
  host.session.close(false);
});

test('an older timed-kunai peer negotiates the original Sasuke matchup and steering', () => {
  const host = client('ws://127.0.0.1', 0, 3);
  const hello = {
    t: 'hello',
    v: 8,
    seat: 1,
    fighter: 2,
    seed: 4,
    guardSpacing: true,
    timedKunai: true,
  };
  host.session.receive(JSON.stringify(hello));
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
  const game = host.games[0];
  assert.equal(game.timedKunai, true);
  assert.equal(game.rinneganSight, false);
  assert.equal(game.rinneganBreak, false);
  assert.equal(game.lockOnSteering, false);
  assert.equal(game.gravityKit, false);
  game.intro = 0;
  game.tick([{ guard: true, walk: true }, {}]);
  assert.ok(game.p[0].veil);
  host.session.close(false);
});

test('a sight-only peer drops automatic immunity and cannot send object swaps', () => {
  const host = client('ws://127.0.0.1', 0, 0);
  const hello = {
    t: 'hello',
    v: 8,
    seat: 1,
    fighter: 2,
    seed: 28,
    guardSpacing: true,
    timedKunai: true,
    rinneganSight: true,
    lockOnSteering: true,
  };
  host.session.receive(JSON.stringify(hello));
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
  const game = host.games[0];
  assert.equal(game.rinneganSight, false);
  assert.equal(game.gravityKit, false);
  const NetMatch = host.session.match.constructor;
  const swap = NetMatch.pack({ press: 'rivalSwap', guard: true, walk: true });
  assert.ok(swap >= 0);
  host.session.receive(JSON.stringify({ t: 'input', id: 1, n: NetMatch.delay, v: swap }));
  assert.deepEqual(host.failures, ['The other player sent invalid match data.']);
});

test('the illusory double requires explicit support and manual Rinnegan escape', () => {
  for (const features of [
    { rinneganBreak: true }, // 3.6
    { rinneganBreak: true, illusoryDouble: 'true' },
    { illusoryDouble: true },
  ]) {
    const host = client('ws://127.0.0.1', 0, 3);
    const hello = {
      t: 'hello',
      v: 8,
      seat: 1,
      fighter: 0,
      seed: 6,
      duelUpdate: true,
      rinneganSight: true,
      ...features,
    };
    host.session.receive(JSON.stringify(hello));
    host.session.localReady = true;
    host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const game = host.games[0];
    assert.equal(game.rinneganBreak, features.rinneganBreak === true);
    assert.equal(game.illusoryDouble, false);
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    for (let n = 0; n < 75; n++) game.tick([{ guard: true, walk: true }, {}]);
    assert.ok(game.p[1].hp < 100);
    assert.equal(game.p[1].illusionDamage, undefined);
    host.session.close(false);
  }
});

function captureHello(t, seat, fighter) {
  const peer = client('ws://127.0.0.1', seat, fighter);
  const { session } = peer;
  const sent = [];
  session.link = { send: (text) => sent.push(JSON.parse(text)), close() {} };
  t.after(() => session.close(false));
  session.open();
  peer.sent = sent;
  return peer;
}

test('a marked ping sends one full hello, even on repeated requests', (t) => {
  const peer = captureHello(t, 0, 3);
  const { session, sent } = peer;
  assert.equal(sent.length, 1);
  assert.equal(sent[0].t, 'ping');
  assert.equal(sent[0].wantHello, true);
  session.receive(JSON.stringify({ t: 'ping', at: 1 }));
  assert.equal(sent[1].t, 'pong');
  const ping = JSON.stringify({ t: 'ping', at: 2, wantHello: true });
  session.receive(ping);
  const hello = sent.find((m) => m.t === 'hello');
  assert.ok(hello.rinneganSight && hello.rinneganBreak && hello.revealCast);
  session.receive(ping);
  session.receive(JSON.stringify({ ...hello, seat: 1, fighter: 2 }));
  session.receive(ping);
  assert.equal(peer.status, 'ready');
  assert.equal(sent.filter((m) => m.t === 'hello').length, 1);
  assert.deepEqual(peer.failures, []);
});

test('responding to a 3.6 or 3.6.1 hello preserves sight and Q in both seats', (t) => {
  for (const seat of [0, 1])
    for (const illusoryDouble of [false, true]) {
      const { session, games, failures, sent } = captureHello(t, seat, 3);
      session.receive(
        JSON.stringify({
          t: 'hello',
          v: 8,
          seat: 1 - seat,
          fighter: 2,
          seed: 28,
          duelUpdate: true,
          rinneganSight: true,
          rinneganBreak: true,
          ...(illusoryDouble ? { illusoryDouble } : {}),
        }),
      );
      const response = sent.find((m) => m.t === 'hello');
      assert.ok(response.rinneganSight && response.rinneganBreak);
      if (seat) session.rival = 3;
      session.ready();
      session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
      assert.deepEqual(failures, []);
      assert.ok(games[0].rinneganSight && games[0].rinneganBreak);
      assert.equal(games[0].illusoryDouble, illusoryDouble);
      assert.equal(games[0].revealCast, false);
    }
});

test('pre-3.6 sight cannot disable the double or Tsukuyomi in either seat', (t) => {
  for (const seat of [0, 1]) {
    const peer = captureHello(t, seat, 2);
    const { session, sent } = peer;
    assert.ok(!sent.some((m) => m.t === 'hello'));
    session.receive(
      JSON.stringify({
        t: 'hello',
        v: 8,
        seat: 1 - seat,
        fighter: 3,
        seed: 28,
        guardSpacing: true,
        timedKunai: true,
        rinneganSight: true,
        lockOnSteering: true,
        gravityKit: true,
        instinctCounter: true,
        instinctEvades: true,
        genjutsuKit: true,
        duelUpdate: true,
      }),
    );
    const response = sent.find((m) => m.t === 'hello');
    assert.equal(response.rinneganSight, false);
    if (seat) session.rival = 2;
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 3 }));
    const game = peer.games[0];
    assert.ok(game.duelUpdate && !game.rinneganSight);
    assert.equal(game.rinneganBreak, false);
    assert.equal(game.revealCast, false);
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    const itachi = game.p[1 - seat];
    itachi.energy = 100;
    const attack = (press, guard = false) => {
      const pair = [
        { dir: 0, walk: true },
        { dir: 0, walk: true, press, guard },
      ];
      game.tick(seat ? pair.reverse() : pair);
    };
    attack('', true);
    assert.ok(itachi.veil);
    attack('');
    attack('barrage');
    for (let n = 0; n < 30 && !game.p[seat].tsuku; n++) attack('');
    assert.equal(game.p[seat].tsuku, 180);
    session.tick(() => ({ press: 'breakTsuku', dir: 1, walk: true }));
    assert.deepEqual(peer.failures, []);
    const NetMatch = session.match.constructor;
    assert.equal(sent.at(-1).v, NetMatch.pack({ dir: 1, walk: true }));
  }
});

function legacyWhisRoom(features = {}) {
  const host = client('ws://127.0.0.1', 0, 1);
  const hello = {
    t: 'hello',
    v: 8,
    seat: 1,
    fighter: 0,
    seed: 8,
    guardSpacing: true,
    timedKunai: true,
    rinneganSight: true,
    lockOnSteering: true,
    gravityKit: true,
    ...features,
  };
  host.session.receive(JSON.stringify(hello));
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
  const game = host.games[0];
  assert.equal(game.gravityKit, true);
  assert.equal(game.instinctEvades, features.instinctEvades === true);
  assert.equal(game.duelUpdate, false);
  game.intro = 0;
  game.p[0].x = -65;
  game.p[1].x = 65;
  return { game, session: host.session };
}

test('an earlier Sasuke playtest keeps the original Whis rules and checksummed actor shape', () => {
  const { game, session } = legacyWhisRoom();
  assert.equal(game.instinctCounter, false);
  const [whis, minato] = game.p;
  for (let i = 0; i < 76; i++) {
    game.tick([
      { walk: true, dir: 0, depth: i >= 24 ? 1 : 0 },
      { walk: true, dir: 0, press: i < 60 && !(i % 12) ? 'jab' : '' },
    ]);
  }
  assert.equal(minato.combo, 6);
  assert.equal(minato.hp, 100);
  assert.ok(!('instinctDown' in whis) && !('instinctHits' in whis));
  session.close(false);
});

test('a peer with the first Whis counter counts only the clean hit after five dodges', () => {
  const { game, session } = legacyWhisRoom({ instinctCounter: true });
  assert.equal(game.instinctCounter, true);
  const [whis, minato] = game.p;
  for (let t = 0; t < 160; t++) {
    game.tick([
      { walk: true, dir: 0, depth: 0, guard: t < 136 },
      { walk: true, dir: 0, press: t % 28 === 0 ? 'jab' : '' },
    ]);
  }
  assert.equal(whis.hp, 98.68);
  assert.equal(whis.instinctHits, 1);
  assert.equal(minato.hp, 100);
  session.close(false);
});

test('a peer with the first Genjutsu kit retains quick counters and seven-second kunai', () => {
  const { game, session } = legacyWhisRoom({
    instinctCounter: true,
    instinctEvades: true,
    genjutsuKit: true,
  });
  const [whis, minato] = game.p;
  assert.equal(game.genjutsuKit, true);
  game.plant({ owner: minato, x: 700, z: 0 });
  assert.equal(game.anchors[0].life, 420);
  for (let t = 0; t < 100; t++) {
    game.tick([
      { walk: true, dir: 0, depth: t >= 58 && t < 67 ? 1 : 0, guard: true },
      { walk: true, dir: 0, press: [0, 28, 56].includes(t) ? 'jab' : '' },
    ]);
  }
  assert.equal(whis.hp, 100);
  assert.ok(minato.hp < 100);
  session.close(false);
});

test('a peer from the Whis update keeps the original three-second Sasuke illusion', () => {
  const host = client('ws://127.0.0.1', 0, 2);
  const hello = {
    t: 'hello',
    v: 8,
    seat: 1,
    fighter: 0,
    seed: 31,
    guardSpacing: true,
    timedKunai: true,
    rinneganSight: true,
    lockOnSteering: true,
    gravityKit: true,
    instinctCounter: true,
    instinctEvades: true,
  };
  host.session.receive(JSON.stringify(hello));
  host.session.localReady = true;
  host.session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
  const game = host.games[0];
  assert.equal(game.instinctEvades, true);
  assert.equal(game.genjutsuKit, false);
  assert.equal(game.duelUpdate, false);
  game.intro = 0;
  const [sasuke, minato] = game.p;
  sasuke.x = -200;
  minato.x = 200;
  for (let n = 0; n < 90 && !minato.illusion; n++)
    game.tick([{ dir: 0, press: n ? '' : 'nova' }, { dir: 0 }]);
  assert.equal(minato.hp, 97.2);
  assert.equal(minato.illusion, 180);
  assert.ok(!('genjutsu' in minato));
  host.session.close(false);
});

async function throughSecondCheckpoint(peers, controls) {
  await until(
    peers,
    'second combat checkpoint',
    () => peers.every(({ session: s }) => s.match.frame === 130 && s.match.lastCheck >= 120),
    () => {
      for (const { session: s } of peers) {
        const frame = s.match.frame;
        if (frame < 130) s.tick(() => controls(s.seat, frame));
      }
    },
  );
  sameGame(peers);
}

async function whisGuestReplay(t, controls) {
  const peers = await pair(t, 0);
  await start(peers, 1);
  for (const { games } of peers) {
    const game = games[0];
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
  }
  await throughSecondCheckpoint(peers, controls);
  return peers[0].games[0].p;
}

test('Down during hit stun cannot shorten the Whis guest’s five-hit counter', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    depth: seat && frame >= 30 && frame < 49 ? 1 : 0,
    press: !seat && [0, 12, 24].includes(frame) ? 'jab' : '',
  }));
  assert.equal(whis.hp, 95.6);
  assert.equal(whis.instinctHits, 3);
  assert.equal(minato.hp, 100);
});

test('both peers see a Whis guest counter the fifth actual hit', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    press: !seat && [0, 12, 24, 36, 48].includes(frame) ? 'jab' : '',
  }));
  assert.equal(whis.hp, 93.4);
  assert.equal(whis.instinctHits, 0);
  assert.ok(minato.hp < 100);
});

test('a Whis guest holding guard dodges five attacks without starting a counter', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    guard: seat === 1,
    press: !seat && frame % 28 === 0 ? 'jab' : '',
  }));
  assert.equal(whis.hp, 100);
  assert.equal(whis.instinctHits, 0);
  assert.equal(minato.hp, 100);
});

// Exercise the same double AI decisions each time, including on the guest.
const doubleRuntime = { crypto: { getRandomValues: (array) => array.fill(0x90234531) } };

for (const itachi of [0, 1]) {
  test('Itachi’s attacking double stays in sync as ' + (itachi ? 'guest' : 'host'), async (t) => {
    const peers = await pair(t, itachi ? 0 : 3, doubleRuntime);
    peers[1].session.rival = itachi ? 3 : 0;
    await start(peers, 1);
    for (const { games } of peers) games[0].intro = 0;
    await throughSecondCheckpoint(peers, (seat, frame) => ({
      walk: true,
      guard: seat === itachi,
      dir: seat === itachi && frame < 50 ? 1 : 0,
    }));
    for (const { games } of peers) {
      const game = games[0],
        double = game.p[itachi];
      assert.ok(double.veil && Math.abs(double.z - double.veil.z) > 90);
      assert.equal(game.showTruth(double), game.localSeat === itachi);
      assert.equal(game.p[1 - itachi].hp, 100);
      assert.ok(game.p[1 - itachi].illusionDamage > 0);
    }
  });
}

for (const sasuke of [0, 1]) {
  test(
    'Sasuke ' +
      (sasuke ? 'guest' : 'host') +
      ' sees both bodies and can break Tsukuyomi cast from concealment',
    async (t) => {
      const peers = await pair(t, sasuke ? 3 : 2, doubleRuntime);
      peers[1].session.rival = sasuke ? 2 : 3;
      await start(peers, 1);
      for (const { games } of peers) {
        const b = games[0];
        b.intro = 0;
        b.p[0].x = -70;
        b.p[1].x = 70;
        b.p[1 - sasuke].energy = 100;
      }
      let sawDouble = false,
        sawTrap = false;
      await throughSecondCheckpoint(peers, (seat, frame) => {
        if (seat === sasuke) {
          if (peers[seat].games[0].p[seat].tsuku) sawTrap = true;
          return { walk: true, press: frame === 45 ? 'breakTsuku' : '' };
        }
        if (frame === 6) sawDouble = !!peers[seat].games[0].p[seat].veil;
        return {
          walk: true,
          press: frame === 6 ? 'barrage' : '',
          guard: frame < 12 || frame >= 65,
          depth: frame >= 65 ? 1 : 0,
        };
      });
      assert.ok(sawDouble && sawTrap);
      for (const { games } of peers) {
        const game = games[0],
          itachi = game.p[1 - sasuke],
          rival = game.p[sasuke];
        assert.equal(rival.tsuku, 0);
        assert.ok(itachi.veil && game.showTruth(itachi));
        assert.equal(rival.hp, 100);
        assert.ok(rival.illusionDamage > 0);
      }
    },
  );
}

for (const sasuke of [0, 1]) {
  test('only the rival sees a Sasuke ' + (sasuke ? 'guest' : 'host') + ' phantom', async (t) => {
    const peers = await pair(t, sasuke ? 0 : 2);
    peers[1].session.rival = sasuke ? 2 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.intro = 0;
      game.p[0].x = -180;
      game.p[1].x = 180;
    }
    await throughSecondCheckpoint(peers, (seat, frame) => ({
      walk: true,
      press: seat === sasuke ? { 0: 'nova', 99: 'jab' }[frame] || '' : '',
    }));
    for (const { games } of peers) {
      const game = games[0];
      const victim = game.p[1 - sasuke];
      assert.ok(victim.phantom > 0);
      assert.equal(victim.hp, 100);
      assert.equal(game.seesDeception(victim), game.localSeat !== sasuke);
    }
  });
}

test('a Sasuke room transmits both object swaps and Kirin with their held inputs', async (t) => {
  const peers = await pair(t, 2);
  await start(peers, 1);
  const [host, guest] = peers.map((peer) => peer.session);
  const match = guest.match;
  const first = match.nextRemote;
  const inputs = ['selfSwap', 'rivalSwap', 'kirin'].map((press, i) => ({
    press,
    dir: i - 1,
    depth: 0,
    guard: true,
    walk: true,
    charge: false,
  }));
  for (const input of inputs) host.tick(() => input);
  await until(peers, 'Sasuke commands', () => match.nextRemote === first + inputs.length);
  for (const [i, input] of inputs.entries()) {
    const received = match.constructor.unpack(match.remote.get(first + i));
    assert.deepEqual({ ...received }, input);
  }
});

test('private room negotiates seats, exchanges attacks and reports a deliberate leave', async (t) => {
  const peers = await pair(t, 1);
  const [host, guest] = peers;
  await start(peers, 1);
  // Play through the normal round intro. Both projectiles launch before either lands.
  const attacks = [{ 101: 'shot' }, { 103: 'fan' }];
  await until(
    peers,
    'two attacks and two checkpoints',
    () => peers.every(({ session: s }) => s.match.frame === 150 && s.match.lastCheck >= 120),
    () => {
      for (const { session: s } of peers) {
        if (s.match.frame < 150) s.tick(() => ({ press: attacks[s.seat][s.match.frame] || '' }));
      }
    },
  );
  const game = host.games[0];
  assert.deepEqual(
    Array.from(game.p, (f) => f.id),
    [1, 0],
  );
  assert.ok(game.p.every((f) => f.hp < 100));
  assert.equal(game.anchors.length, 4);
  assert.ok(game.anchors.every((a) => a.life > 1750 && a.life <= 1800));
  sameGame(peers);
  guest.session.close();
  await until([], 'leave notification', () => host.session.closed);
  assert.deepEqual(host.failures, ['Your rival left the match.']);
  assert.deepEqual(guest.failures, []);
});

test('confirmed KO requires fresh consent to rematch and handles a lost socket', async (t) => {
  const peers = await pair(t, 0);
  const [host, guest] = peers;
  await start(peers, 1);
  // Start one jab from match point. The game handles the KO and victory animation.
  for (const peer of peers) {
    const game = peer.games[0];
    game.intro = 0;
    game.score[1] = 1;
    game.p[0].hp = 1;
    game.p[1].x = game.p[0].x + 125;
  }
  await until(
    peers,
    'confirmed result',
    () => peers.every((p) => p.ends),
    () => {
      host.session.tick(() => ({}));
      guest.session.tick(() => ({ press: guest.session.match.frame === 0 ? 'jab' : '' }));
    },
  );
  sameGame(peers);
  assert.deepEqual(Array.from(host.games[0].score), [0, 2]);
  await start([guest, host], 2);
  sameGame(peers);
  assert.deepEqual(Array.from(host.games[1].score), [0, 0]);
  for (const p of peers) assert.equal(p.ends, 1);
  // Confirm the new match accepts input on both existing connections.
  for (const p of peers) p.games[1].intro = 0;
  const startX = host.games[1].p[0].x;
  await until(
    peers,
    'rematch movement',
    () => peers.every(({ session }) => session.match.frame === 12),
    () => {
      for (const { session } of peers) {
        if (session.match.frame < 12) session.tick(() => ({ dir: session.seat ? -1 : 1 }));
      }
    },
  );
  assert.ok(guest.games[1].p[0].x > startX);
  assert.ok(host.games[1].p[1].x < -startX);
  sameGame(peers);
  host.session.link.socket.close();
  await until([], 'socket disconnect', () => peers.every((p) => p.session.closed));
  for (const p of peers) assert.deepEqual(p.failures, ['Your rival disconnected.']);
});

test('both seats negotiate the fourth fighter through room codes', async (t) => {
  const peers = await pair(t, 3);
  await start(peers, 1);
  assert.equal(peers[0].games[0].p[0].id, 3);
  sameGame(peers);
});
