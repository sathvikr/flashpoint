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
  ['battle.js', 'controls.js', 'netcode.js', 'session.js']
    .map((file) => readFileSync(join(__dirname, '..', file), 'utf8'))
    .join('\n') + '\n({ DuelSession, keyboard: controls[0] })',
);

function client(server, seat, fighter, runtime = {}) {
  // Each player owns a separate game runtime and a native WebSocket.
  const { DuelSession, keyboard } = gameScript.runInNewContext({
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
  const peer = { games: [], ends: 0, failures: [], keyboard };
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
    assert.equal(games.at(-1).mirrorUpdate, true);
    assert.equal(games.at(-1).kamuiUpdate, true);
    assert.equal(games.at(-1).smartRaijin, true);
    assert.equal(games.at(-1).raijinRoutes, true);
    assert.equal(games.at(-1).forestLine, true);
    assert.equal(games.at(-1).flashDance, true);
    assert.equal(games.at(-1).guardKit, true);
    assert.equal(games.at(-1).escapeKit, true);
    assert.equal(games.at(-1).arcDash, true);
    assert.equal(games.at(-1).flashPriority, true);
    assert.equal(games.at(-1).balance318, true);
    assert.equal(session.limboKit, true);
    assert.equal(games.at(-1).limboFour, true);
    assert.equal(games.at(-1).limboCombat, true);
    assert.equal(games.at(-1).limboHalfDamage, true);
    assert.equal(games.at(-1).majesticWave, true);
    assert.equal(games.at(-1).stablePhysics, true);
    assert.equal(games.at(-1).limboPressure, true);
    assert.equal(session.chakraDash, true);
    assert.equal(games.at(-1).chakraDash, true);
    assert.equal(session.zigzagRetreat, true);
    assert.equal(session.sixPaths, true);
    assert.equal(games.at(-1).sixPaths, true);
    assert.equal(session.comboDash, true);
    assert.equal(games.at(-1).comboDash, true);
    assert.equal(session.doubleCharge, true);
    assert.equal(games.at(-1).doubleCharge, true);
    assert.equal(games.at(-1).stormKit, true);
    assert.equal(games.at(-1).specialTiers, true);
    assert.equal(session.spatialKit, true);
    assert.equal(games.at(-1).spatialKit, true);
    assert.equal(session.instantBarrier, true);
    assert.equal(games.at(-1).instantBarrier, true);
    assert.equal(session.fullBarrier, true);
    assert.equal(games.at(-1).fullBarrier, true);
    assert.equal(session.chronos, true);
    assert.equal(games.at(-1).chronos, true);
    assert.equal(session.foldKit, true);
    assert.equal(games.at(-1).foldKit, true);
    assert.equal(session.prismKit, true);
    assert.equal(games.at(-1).prismKit, true);
    assert.equal(session.finaleKit, true);
    assert.equal(games.at(-1).finaleKit, true);
    assert.equal(session.longStamina, true);
    assert.equal(games.at(-1).longStamina, true);
    assert.equal(games.at(-1).spatialRecall, true);
    assert.equal(games.at(-1).zigzagRetreat, true);
    assert.equal(session.fighterCount, 6);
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
  // The deployed room relay caps each WebSocket message at 1024 bytes.
  assert.ok(Buffer.byteLength(JSON.stringify({ ...hello, seed: 0xffffffff })) <= 1024);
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

async function throughCheckpoint(peers, checkpoint, controls) {
  const end = checkpoint + 10;
  await until(
    peers,
    'combat checkpoint ' + checkpoint,
    () => peers.every(({ session: s }) => s.match.frame === end && s.match.lastCheck >= checkpoint),
    () => {
      for (const { session: s } of peers) {
        const frame = s.match.frame;
        if (frame < end) s.tick(() => controls(s.seat, frame));
      }
    },
  );
  sameGame(peers);
}

function throughSecondCheckpoint(peers, controls) {
  return throughCheckpoint(peers, 120, controls);
}

async function whisGuestReplay(t, controls, legacy = false) {
  const peers = await pair(t, 0);
  await start(peers, 1);
  for (const { games } of peers) {
    const game = games[0];
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    if (legacy) game.chronos = false;
  }
  await throughSecondCheckpoint(peers, controls);
  return peers[0].games[0].p;
}

test('a guest reverses the opening hit, counters and cages the host across two checkpoints', async (t) => {
  const peers = await pair(t, 0);
  await start(peers, 1);
  for (const { games: [game] } of peers) {
    assert.equal(game.chronos, true);
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
  }
  await throughSecondCheckpoint(peers, (seat, frame) => ({
    walk: true,
    depth: !seat && frame > 63 ? 1 : 0,
    press: seat ? ({ 9: 'step', 30: 'jab', 57: 'fan' }[frame] || '') : frame === 0 ? 'jab' : '',
  }));
  for (const { games: [game] } of peers) {
    const [host, guest] = game.p;
    assert.equal(guest.hp, 99.34);
    assert.ok(host.hp < 100);
    assert.ok(game.prism && game.prism.age > 30);
    assert.ok(Math.abs(game.prism.x - host.x) <= game.prism.radius + 0.001);
  }
});

test('3.36 one Angel Barrier breaks a guest out of a combo and blocks the follow-ups', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    press: seat ? (frame === 10 ? 'step' : '') : [0, 12, 24, 36, 48, 60].includes(frame) ? 'jab' : '',
  }), true);
  assert.equal(minato.hp, 100);
  assert.equal(whis.hp, 98.68, 'only the opening jab lands');
  assert.equal(whis.stun, 0);
  assert.ok(whis.barrier > 0 && whis.barrier < 12, 'hits neither consume nor refresh the shield');
  assert.equal(whis.barrierCD, 0);
});

test('a Whis guest drops a guarding host through both gates across a checkpoint', async (t) => {
  const peers = await pair(t, 0);
  await start(peers, 1);
  for (const { games: [game] } of peers) {
    game.intro = 0;
    game.p[0].x = -75;
    game.p[1].x = 75;
  }
  const inGate = new Set();
  await throughSecondCheckpoint(peers, (seat, frame) => {
    const victim = peers[seat].games[0].p[0];
    if (victim.mode === 'caught' && victim.y > 400) inGate.add(seat);
    return { walk: true, guard: seat === 0, press: seat && frame === 24 ? 'grab' : '' };
  });
  assert.equal(inGate.size, 2);
  assert.equal(peers[0].games[0].p[0].hp, 93);
});

test('Down during hit stun cannot shorten the Whis guest’s seven-hit counter', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    depth: seat && frame >= 30 && frame < 49 ? 1 : 0,
    press: !seat && [0, 12, 24].includes(frame) ? 'jab' : '',
  }));
  assert.equal(whis.hp, 95.6);
  assert.equal(whis.instinctHits, 3);
  assert.equal(minato.hp, 100);
});

test('both peers see a Whis guest counter the seventh actual hit', async (t) => {
  const [minato, whis] = await whisGuestReplay(t, (seat, frame) => ({
    walk: true,
    press: !seat && [0, 12, 24, 36, 48, 60, 72].includes(frame) ? 'jab' : '',
  }));
  assert.equal(whis.hp, 91.72);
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
  test('a distant double charges the real Itachi in seat ' + itachi, async (t) => {
    const peers = await pair(t, itachi ? 0 : 3, doubleRuntime);
    peers[1].session.rival = itachi ? 3 : 0;
    await start(peers, 1);
    for (const {
      games: [game],
    } of peers) {
      game.intro = 0;
      game.p[0].x = game.p[0].lastX = -950;
      game.p[1].x = game.p[1].lastX = 950;
    }
    let first, projected;
    await throughSecondCheckpoint(peers, (seat, frame) => {
      if (seat !== itachi) return { walk: true };
      const {
        keyboard,
        games: [game],
      } = peers[seat];
      const actor = game.p[seat];
      if (!frame) keyboard.down('KeyE', actor, 'KeyE', frame);
      if (frame === 40) {
        assert.equal(actor.mode, 'charge');
        first = actor.veil.energy;
        projected = actor.energy;
      }
      if (frame === 100) {
        assert.equal(actor.mode, 'charge');
        // One second at full rate on the projection and half rate less E on the caster.
        assert.ok(Math.abs(actor.energy - projected - 20) < 1e-6);
        assert.ok(Math.abs(actor.veil.energy - first - 8.5) < 1e-6);
        keyboard.up('KeyE');
      }
      return keyboard.read(1, frame);
    });
    for (const {
      games: [game],
    } of peers) {
      const actor = game.p[itachi];
      assert.equal(actor.veil, null);
      assert.ok(actor.energy > 60 && actor.energy < 63, 'retained the real gain on release');
      assert.equal(actor.x, itachi ? 950 : -950);
      assert.equal(game.p[1 - itachi].hp, 100);
    }
  });

  test('Itachi’s attacking double stays in sync as ' + (itachi ? 'guest' : 'host'), async (t) => {
    const peers = await pair(t, itachi ? 0 : 3, doubleRuntime);
    peers[1].session.rival = itachi ? 3 : 0;
    await start(peers, 1);
    for (const {
      games: [game],
    } of peers) {
      game.intro = 0;
      game.p[0].x = game.p[0].lastX = -260;
      game.p[1].x = game.p[1].lastX = 260;
    }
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
  test('legacy rules: only the rival sees a Sasuke ' + (sasuke ? 'guest' : 'host') + ' phantom', async (t) => {
    const peers = await pair(t, sasuke ? 0 : 2);
    peers[1].session.rival = sasuke ? 2 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.stormKit = false;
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

function startWhisString(game, seat) {
  game.intro = 0;
  game.p[0].x = -65;
  game.p[1].x = 65;
  for (let frame = 0; frame < 120; frame++) {
    const jab = frame < 8 * 13 && frame % 13 === 0;
    game.tick(game.p.map((f, i) => ({ walk: true, press: jab && i === seat ? 'jab' : '' })));
  }
}

test('a guest’s connected finisher stays in sync through playback and recovery', async (t) => {
  const peers = await pair(t, 0);
  await start(peers, 1);
  // Start both peers at the final staff strikes so the real room channel
  // crosses one checkpoint during playback and another after recovery.
  for (const { games: [game] } of peers) startWhisString(game, 1);
  for (const checkpoint of [60, 120]) {
    await throughCheckpoint(peers, checkpoint, () => ({ walk: true }));
    for (const { games: [game] } of peers) {
      assert.equal(game.p[0].hp, 86.66);
      if (checkpoint === 60) assert.equal(game.finale?.attacker, 1);
      else {
        assert.equal(game.finale, null);
        assert.equal(game.p[1].mode, 'idle', 'Whis can act after his eleven-hit finisher');
      }
    }
  }
});

test('3.40 rooms keep the finisher and the earlier fatigue threshold in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 1);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { longStamina, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(longStamina, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.finaleKit, true);
    assert.equal(game.longStamina, false);
    startWhisString(game, seat);
    for (let i = 1; i <= 130; i++) {
      game.tick([{ walk: true }, { walk: true }]);
      if (i === 70) assert.equal(game.finale?.attacker, 1);
    }
    assert.equal(game.p[1 - seat].hp, 86.66);
    assert.equal(game.p[seat].mode, 'tired');
  }
});

test('3.39 rooms keep Prism Cage but omit the finisher pause in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 1);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { finaleKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(finaleKit, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.prismKit, true);
    assert.equal(game.finaleKit, false);
    assert.equal(game.longStamina, false);
    startWhisString(game, seat);
    for (let frame = 0; frame < 90; ++frame) {
      game.tick([{ walk: true }, { walk: true }]);
      assert.ok(!game.finale);
    }
    assert.equal(game.p[1 - seat].hp, 86.66);
  }
});

test('3.38 rooms keep movement-only cages, including the old teleport constraint', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 1);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { prismKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(prismKit, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.ok(game.spatialRecall);
    assert.equal(game.prismKit, false);
    assert.equal(game.finaleKit, false);
    game.intro = 0;
    const foe = game.p[1 - seat], w = game.p[seat];
    foe.x = 0;
    w.x = 800;
    game.prism = { x: 0, z: 0, radius: 370, age: 4, life: 176 };
    game.shoot(foe, w, 'shot');
    for (let i = 0; i < 22; i++) game.projectiles();
    assert.ok(w.hp < 100);
    foe.tagged = true;
    game.blink(foe, -980);
    game.confine(foe);
    assert.equal(foe.x, -370);
  }
});

test('3.37 peers keep Whis’s self-teleport and instant recall in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 1);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { foldKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(foldKit, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.timeKit, true);
    assert.equal(session.foldKit, false);
    assert.equal(game.foldKit, false);
    assert.equal(game.spatialRecall, false);
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    const whis = game.p[seat], rival = game.p[1 - seat];
    const stages = [];
    for (let frame = 0; frame < 140; frame++) {
      const from = whis.x;
      const jab = frame < 8 * 13 && frame % 13 === 0;
      game.tick(game.p.map((f) => ({ walk: true, press: jab && f === whis ? 'jab' : '' })));
      for (const fx of game.fx) {
        if (fx.t || !['whisPortal', 'whisRecall'].includes(fx.type)) continue;
        stages.push(fx.stage);
        if (fx.type === 'whisPortal') {
          assert.equal(fx.x, from);
          assert.ok((from - rival.x) * (whis.x - rival.x) < 0);
        } else {
          assert.equal(rival.x, fx.toX);
          assert.ok(Math.abs(fx.x - fx.toX) > 36);
        }
      }
    }
    assert.deepEqual(stages, [0, 1, 2, 3]);
  }
});

test('3.36 peers keep the full barrier without enabling time techniques', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 1);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { chronos, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(chronos, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    assert.equal(games[0].fullBarrier, true);
    assert.equal(games[0].chronos, false);
    assert.equal(session.foldKit, false);
    assert.equal(games[0].spatialRecall, false);
  }
});

for (const version of ['3.34', '3.35']) {
  test(version + ' peers keep single-hit Angel Barrier in either seat', (t) => {
    for (const seat of [0, 1]) {
      const { session, sent, games } = captureHello(t, seat, 1);
      session.receive(JSON.stringify({ ...sent[0], at: 1 }));
      const { fullBarrier, ...previous } = sent.find((m) => m.t === 'hello');
      assert.equal(fullBarrier, true);
      if (version === '3.34') delete previous.instantBarrier;
      session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
      session.ready();
      session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
      const [game] = games;
      assert.equal(game.spatialKit, true);
      assert.equal(game.instantBarrier, version === '3.35');
      assert.equal(game.fullBarrier, false);
      game.intro = 0;
      game.p[0].x = -65;
      game.p[1].x = 65;
      const whis = game.p[seat];
      game.tick(game.p.map((f) => ({ press: f.id === 1 ? 'step' : 'jab' })));
      assert.equal(whis.barrier, 120);
      assert.equal(whis.barrierCD, version === '3.35' ? 0 : 360);
      for (let i = 0; i < 10 && whis.barrier; i++) game.tick([{}, {}]);
      assert.equal(whis.hp, 100);
      assert.equal(whis.barrier, 0);
      game.tick(game.p.map((f) => ({ press: f.id === 1 ? 'step' : '' })));
      assert.equal(whis.barrier, version === '3.35' ? 120 : 0);
    }
  });
}

test('3.33 rooms keep the wide Inferno and current costs in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 2);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { spatialKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(spatialKit, true);
    session.receive(JSON.stringify({ ...previous, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const [game] = games;
    assert.equal(game.specialTiers, true);
    assert.equal(session.spatialKit, false);
    assert.equal(session.instantBarrier, false);
    assert.equal(session.fullBarrier, false);
    assert.equal(game.spatialKit, false);
    game.intro = 0;
    game.tick(game.p.map((f) => ({ press: f.id === 2 ? 'super' : '' })));
    assert.equal(game.p[seat].energy, 20);
    for (let i = 0; i < 20 && !game.shots.length; i++) game.tick([{}, {}]);
    assert.equal(game.shots[0]?.type, 'majestic');
  }
});

test('3.32 rooms keep prior special costs for both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 2);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { specialTiers, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(specialTiers, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.stormKit, true);
    assert.equal(game.specialTiers, false);
    assert.equal(game.spatialKit, false);
    game.intro = 0;
    game.tick(game.p.map((f) => ({ press: f.id === 2 ? 'super' : '' })));
    assert.equal(game.p[seat].mode, 'inferno');
    assert.equal(game.p[seat].energy, 0);
  }
});

test('3.31 rooms keep Sasuke’s gaze and contact-only combos', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games } = captureHello(t, seat, 2);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { stormKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(stormKit, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.stormKit, false);
    assert.equal(game.specialTiers, false);
    assert.equal(game.spatialKit, false);
    assert.equal(game.doubleCharge, true);
    game.intro = 0;
    game.tick(game.p.map((f) => ({ press: f.id === 2 ? 'nova' : '' })));
    assert.equal(game.p[seat].mode, 'nova');
  }
});

for (const sasuke of [0, 1]) {
  test('Chibaku Tensei on a real room channel, seat ' + sasuke, async (t) => {
    const peers = await pair(t, sasuke ? 0 : 2);
    peers[1].session.rival = sasuke ? 2 : 0;
    await start(peers, 1);
    for (const { games: [game] } of peers) {
      game.intro = 0;
      game.p[0].x = -255;
      game.p[1].x = 255;
      game.p[sasuke].energy = 100;
    }
    await throughSecondCheckpoint(peers, (seat, frame) => ({
      walk: true,
      press: seat === sasuke && frame === 0 ? 'nova' : '',
    }));
    for (const { games: [game] } of peers) {
      assert.ok(game.planetAge > 90 && game.planetAge < 120);
      assert.equal(game.p[1 - sasuke].hp, 86);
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

for (const seat of [0, 1]) {
  const role = seat ? 'guest' : 'host';
  test('a phase fighter ' + role + ' sends a compatible ID to 3.6.2 and earlier', (t) => {
    for (const wantHello of [true, false]) {
      const { session, sent, failures, games } = captureHello(t, seat, 4);
      assert.equal(sent[0].phaseKit, true);
      if (wantHello) session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello }));
      session.receive(
        JSON.stringify({
          t: 'hello',
          v: 8,
          seat: 1 - seat,
          fighter: 2,
          seed: 4,
          revealCast: wantHello,
        }),
      );
      const hello = sent.filter((m) => m.t === 'hello');
      assert.equal(hello.length, 1);
      assert.equal(hello[0].fighter, 0);
      assert.equal(session.phaseKit, false);
      assert.equal(session.phaseFallback, true);
      session.ready();
      session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
      assert.deepEqual(failures, []);
      assert.deepEqual(
        Array.from(games[0].p, (f) => f.id),
        seat ? [2, 0] : [0, 2],
      );
    }
  });

  test('the ' + role + ' can phase and release into a live combo across a room code', async (t) => {
    const peers = await pair(t, seat ? 0 : 4);
    peers[1].session.rival = seat ? 4 : 0;
    await start(peers, 1);
    for (const { games, session } of peers) {
      assert.equal(session.phaseKit, true);
      const game = games[0];
      game.intro = 0;
      game.p[0].x = -65;
      game.p[1].x = 65;
      assert.equal(game.p[seat].id, 4);
    }
    let phased = false;
    await throughSecondCheckpoint(peers, (side, frame) => {
      if (side !== seat) return { walk: true };
      const game = peers[side].games[0];
      if (frame === 13) {
        phased = game.p[side].phaseTicks > 0;
        assert.equal(game.p[1 - side].hp, 100, 'the opening feint dealt damage');
      }
      return {
        walk: true,
        guard: frame < 13,
        press: [0, 12, 24, 36].includes(frame) ? 'jab' : '',
      };
    });
    assert.ok(phased);
    for (const { games } of peers) {
      assert.equal(games[0].p[seat].phaseTicks, 0);
      assert.ok(games[0].p[1 - seat].hp < 100);
    }
  });
}

test('older peers cannot inject a fifth fighter at hello or ready', (t) => {
  const { session, failures } = captureHello(t, 0, 1);
  const old = { t: 'hello', v: 8, seat: 1, seed: 0, fighter: 4 };
  session.receive(JSON.stringify(old));
  assert.deepEqual(failures, ['Both players need the same game version.']);
  const valid = captureHello(t, 0, 1);
  valid.session.receive(JSON.stringify({ ...old, fighter: 0 }));
  valid.session.ready();
  valid.session.receive(JSON.stringify({ t: 'ready', rival: 4, id: 1 }));
  assert.deepEqual(valid.failures, ['Invalid fighter.']);
  assert.equal(valid.games.length, 0);
});

test('3.18 clients never receive the sixth fighter ID, even on the first hello', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, failures, games } = captureHello(t, seat, 5);
    assert.equal(sent[0].limboKit, true);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { limboKit, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(limboKit, true);
    assert.equal(previous.fighter, 0);
    session.receive(JSON.stringify({ ...previous, fighter: 2, seat: 1 - seat }));
    assert.equal(session.limboFallback, true);
    assert.equal(session.fighterCount, 5);
    assert.equal(session.validFighter(4), true);
    assert.equal(session.validFighter(5), false);
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
    assert.deepEqual(failures, []);
    assert.deepEqual(
      Array.from(games[0].p, (f) => f.id),
      seat ? [2, 0] : [0, 2],
    );
    assert.equal(games[0].balance318, true);
    assert.equal(games[0].limboFour, false);
    assert.equal(games[0].limboCombat, false);
    assert.equal(games[0].limboHalfDamage, false);
    assert.equal(games[0].majesticWave, false);
    for (const f of games[0].p) assert.ok(!('limbo' in f));
  }
});

for (const [version, count, combat] of [
  ['3.19', 2, false],
  ['3.20', 4, false],
  ['3.21', 4, true],
]) {
  const rules = combat ? '1 HP shadow combos' : count + ' jab-only shadows';
  test(version + ' rooms keep ' + rules + ' in either seat', (t) => {
    for (const seat of [0, 1]) {
      const { session, sent, failures, games } = captureHello(t, seat, 5);
      session.receive(JSON.stringify({ ...sent[0], at: 1 }));
      const { limboHalfDamage, ...previous } = sent.find((m) => m.t === 'hello');
      assert.equal(limboHalfDamage, true);
      // Even if advertised, wave collision requires all preceding rules.
      assert.equal(previous.majesticWave, true);
      assert.equal(previous.limboCombat, true);
      assert.equal(previous.limboFour, true);
      if (!combat) delete previous.limboCombat;
      if (count === 2) delete previous.limboFour;
      assert.equal(previous.fighter, 5);
      session.receive(JSON.stringify({ ...previous, fighter: 2, seat: 1 - seat }));
      assert.equal(session.fighterCount, 6);
      session.ready();
      session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
      assert.deepEqual(failures, []);
      const game = games[0];
      const madara = game.p[seat], rival = game.p[1 - seat];
      assert.equal(madara.id, 5);
      assert.equal(game.limboFour, count === 4);
      assert.equal(game.limboCombat, combat);
      assert.equal(game.limboHalfDamage, false);
      assert.equal(game.majesticWave, false);
      game.summonLimbo(madara);
      assert.equal(madara.limbo.length, count);
      game.intro = 0;
      game.netSeed = 319;
      for (let frame = 0; frame < 600 && rival.hp === 100; frame++) game.tick([{}, {}]);
      assert.equal(rival.hp, combat ? 99 : 99.34);
    }
  });
}

test('3.29 rooms keep Itachi’s opening dash at long range in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 3);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { doubleCharge, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(doubleCharge, true);
    session.receive(JSON.stringify({ ...previous, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    const [game] = games;
    assert.equal(game.comboDash, true);
    assert.equal(game.doubleCharge, false);
    game.intro = 0;
    game.p[0].x = game.p[0].lastX = -950;
    game.p[1].x = game.p[1].lastX = 950;
    game.tick(game.p.map((_, i) => ({ guard: i === seat, walk: true })));
    assert.equal(game.p[seat].mode, 'dash');
    assert.deepEqual(failures, []);
  }
});

test('3.28 rooms keep double-tap dash commands without the new combo restart', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures, keyboard } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { comboDash, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(comboDash, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    const [b] = games;
    assert.equal(b.sixPaths, true);
    assert.equal(b.comboDash, false);
    assert.equal(b.doubleCharge, false);
    const tap = (key, frame) => {
      keyboard.down(
        key,
        b.p[seat],
        key,
        frame,
        1,
        b.gravityKit,
        b.mirrorUpdate,
        b.guardKit,
        b.comboDash,
      );
      keyboard.up(key);
    };
    tap('KeyM', 0);
    tap('KeyK', 2);
    assert.equal(keyboard.read(1, 2).press, 'jump');
    tap('KeyM', 40);
    tap('KeyM', 44);
    tap('KeyK', 47);
    assert.equal(keyboard.read(1, 47).press, 'chakraDash');
    assert.deepEqual(failures, []);
  }
});

test('3.27 rooms retain zigzag retreats and use earlier grabs and Madara specials', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { sixPaths, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(sixPaths, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    const [b] = games;
    assert.equal(b.zigzagRetreat, true);
    assert.equal(b.sixPaths, false);
    assert.equal(b.comboDash, false);
    assert.deepEqual(failures, []);
  }
});

test('3.26 rooms send legacy inputs and retain the straight charged retreat in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { zigzagRetreat, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(zigzagRetreat, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    const [b] = games;
    assert.equal(b.chakraDash, true);
    assert.equal(b.zigzagRetreat, false);
    b.intro = 0;
    const f = b.p[seat];
    const start = f.x;
    session.tick(() => ({ walk: true }));
    session.tick(() => ({ walk: true, chargeReady: true }));
    session.tick(() => ({ walk: true, press: 'chakraRetreat' }));
    const inputs = sent.filter((p) => p.t === 'input').map((p) => p.v);
    assert.equal(inputs.length, 3);
    assert.equal(inputs[0], inputs[1]);
    assert.equal(inputs[2], 3170 + 22 * 2 + 1);
    for (let tick = 0; tick < 15; tick++) {
      b.tick(b.p.map((p) => (p === f && !tick ? { press: 'chakraRetreat' } : {})));
      assert.equal(f.z, 0);
    }
    assert.equal(f.mode, 'idle');
    assert.ok(Math.abs(Math.abs(f.x - start) - 788.8) < 0.01);
    assert.deepEqual(failures, []);
  }
});

test('3.25 rooms retain four-second Push and fall back to jump on both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { chakraDash, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(chakraDash, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    const [b] = games;
    assert.equal(b.limboPressure, true);
    assert.equal(b.chakraDash, false);
    assert.equal(b.zigzagRetreat, false);
    b.intro = 0;
    const m = b.p[seat];
    m.set('hit');
    m.stun = 8;
    b.tick(b.p.map((f) => (f === m ? { press: 'step' } : {})));
    assert.equal(m.pushCD, 240);
    for (const press of ['jump', 'chakraDash', 'chakraRetreat'])
      session.tick(() => ({ press, walk: true, dir: 1 }));
    const inputs = sent.filter((p) => p.t === 'input').map((p) => p.v);
    assert.equal(inputs.length, 3);
    assert.deepEqual(inputs, [inputs[0], inputs[0], inputs[0]]);
    assert.deepEqual(failures, []);
  }
});

test('3.24 rooms retain the original shadow pursuit and no Push in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { limboPressure, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(limboPressure, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    assert.deepEqual(failures, []);
    const [b] = games;
    assert.equal(b.stablePhysics, true);
    assert.equal(b.limboPressure, false);
    assert.equal(b.chakraDash, false);
    const m = b.p[seat];
    b.intro = 0;
    m.set('hit');
    m.stun = 8;
    b.tick(b.p.map((f) => (f === m ? { press: 'step' } : {})));
    assert.equal(m.stun, 7);
    assert.equal(m.notice, 'NO SHADOW');
  }
});

test('3.23 peers keep the original movement math and fire wave for either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, games, failures } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { stablePhysics, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(stablePhysics, true);
    session.receive(JSON.stringify({ ...previous, fighter: 4, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 4 }));
    assert.deepEqual(failures, []);
    const [b] = games;
    assert.equal(b.majesticWave, true);
    assert.equal(b.stablePhysics, false);
    const m = b.p[seat],
      obito = b.p[1 - seat];
    b.summonLimbo(m);
    const shadow = m.limbo[2];
    shadow.x = obito.x + 1e-13;
    shadow.z = obito.z + 110;
    b.startLimboStrike(shadow, obito, 'jab');
    assert.equal(shadow.face, -1);
  }
});

test('3.22 rooms retain half-damage shadows and the single fireball in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, sent, failures, games } = captureHello(t, seat, 5);
    session.receive(JSON.stringify({ ...sent[0], at: 1 }));
    const { majesticWave, ...previous } = sent.find((m) => m.t === 'hello');
    assert.equal(majesticWave, true);
    session.receive(JSON.stringify({ ...previous, fighter: 2, seat: 1 - seat }));
    assert.equal(session.majesticWave, false);
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 2 }));
    assert.deepEqual(failures, []);
    const game = games[0];
    assert.equal(game.limboHalfDamage, true);
    assert.equal(game.majesticWave, false);
    game.shoot(game.p[seat], game.p[1 - seat], 'super');
    assert.equal(game.shots.length, 1);
    assert.equal(game.shots[0].type, 'vortex');
  }
});

test('hello and ready both require the sixth fighter capability', (t) => {
  const old = { t: 'hello', v: 8, seat: 1, seed: 0, phaseKit: true, fighter: 5 };
  const invalid = captureHello(t, 0, 1);
  invalid.session.receive(JSON.stringify(old));
  assert.deepEqual(invalid.failures, ['Both players need the same game version.']);
  const valid = captureHello(t, 0, 1);
  valid.session.receive(JSON.stringify({ ...old, fighter: 0 }));
  valid.session.ready();
  valid.session.receive(JSON.stringify({ t: 'ready', rival: 5, id: 1 }));
  assert.deepEqual(valid.failures, ['Invalid fighter.']);
  assert.equal(valid.games.length, 0);
});

test('both WebSocket peers see double taps before a homing dash and a zigzag retreat', async (t) => {
  const peers = await pair(t, 0);
  await start(peers, 1);
  for (const {
    games: [b],
  } of peers) {
    b.intro = 0;
    b.p[0].x = b.p[0].lastX = -420;
    b.p[1].x = b.p[1].lastX = 420;
    for (const f of b.p) f.energy = 100;
  }
  let gap;
  const sawRivalAura = [false, false];
  const sawRetreatTurn = [false, false];
  await throughSecondCheckpoint(peers, (seat, frame) => {
    const {
      keyboard,
      games: [b],
    } = peers[seat];
    sawRivalAura[seat] ||= !!b.p[1 - seat].chargeReady;
    sawRetreatTurn[seat] ||= Math.abs(b.p[1].z) > 60;
    const elapsed = frame - (seat ? 60 : 0);
    if (seat && elapsed === 0) gap = b.distance(...b.p);
    const tap = (key) => {
      keyboard.down(key, b.p[seat], key, frame);
      keyboard.up(key);
    };
    if (elapsed === 0 || elapsed === 4) tap('KeyM');
    if (elapsed === 14) {
      const modifier = seat ? 'KeyS' : 'KeyA';
      keyboard.down(modifier, b.p[seat], modifier, frame);
      tap('KeyK');
      keyboard.up(modifier);
    }
    return keyboard.read(1, frame);
  });
  assert.ok(gap < 500, 'host closed in despite A');
  assert.deepEqual(sawRivalAura, [true, true]);
  assert.deepEqual(sawRetreatTurn, [true, true]);
  for (const {
    games: [b],
  } of peers) {
    assert.ok(b.p[1].x > 1400, 'guest reached the rear boundary');
    assert.ok(b.p.every((f) => !f.chargeReady && f.energy === 90));
  }
});

for (const owner of [0, 1]) {
  test('one M+K follows Minato’s S+U escape online in seat ' + owner, async (t) => {
    const peers = await pair(t, owner ? 0 : 4);
    peers[1].session.rival = owner ? 4 : 0;
    await start(peers, 1);
    for (const {
      games: [b],
    } of peers) {
      b.intro = 0;
      b.p[0].x = b.p[0].lastX = -65;
      b.p[1].x = b.p[1].lastX = 65;
      b.p[owner].energy = 100;
      b.anchors.push({
        owner: b.p[1 - owner],
        x: owner ? 920 : -920,
        z: 500,
        born: 0,
        life: 1200,
      });
    }
    let priorHealth;
    await throughSecondCheckpoint(peers, (seat, frame) => {
      const {
        keyboard,
        games: [b],
      } = peers[seat];
      const fighter = b.p[seat];
      const chord = (...keys) => {
        for (const key of keys) keyboard.down(key, fighter, key, frame);
        for (const key of keys) keyboard.up(key);
      };
      if (seat === owner) {
        if ([0, 8, 16, 24, 42].includes(frame)) chord('KeyJ');
        if (frame === 41) {
          priorHealth = b.p[1 - owner].hp;
          assert.ok(priorHealth < 100);
          chord('KeyM', 'KeyK');
        }
      } else if (frame === 41) chord('KeyS', 'KeyU');
      const input = keyboard.read(1, frame);
      if (frame === 41) assert.equal(input.press, seat === owner ? 'chakraDash' : 'groundWarp');
      return input;
    });
    for (const {
      games: [b],
    } of peers) {
      assert.equal(b.anchors.length, 0);
      assert.ok(b.p[owner].z > 300);
      assert.ok(b.p[1 - owner].hp < priorHealth);
    }
  });

  test('a real S+U tap breaks Obito’s combo online in seat ' + owner, async (t) => {
    const peers = await pair(t, owner ? 4 : 5);
    peers[1].session.rival = owner ? 5 : 4;
    await start(peers, 1);
    for (const {
      games: [b],
    } of peers) {
      b.intro = 0;
      b.p[0].x = b.p[0].lastX = -65;
      b.p[1].x = b.p[1].lastX = 65;
    }
    let pushed = false;
    await throughSecondCheckpoint(peers, (seat, frame) => {
      if (peers[seat].games[0].p[owner].pushCD > 0) pushed = true;
      if (seat !== owner) return { press: frame % 6 === 0 && frame < 30 ? 'jab' : '' };
      if (frame !== 11) return {};
      const {
        keyboard,
        games: [b],
      } = peers[seat];
      const m = b.p[seat];
      assert.ok(m.stun > 0);
      for (const key of ['KeyS', 'KeyU']) keyboard.down(key, m, key, frame);
      const input = keyboard.read();
      for (const key of ['KeyS', 'KeyU']) keyboard.up(key);
      return input;
    });
    for (const {
      games: [b],
    } of peers) {
      assert.ok(pushed);
      assert.equal(b.p[owner].pushCD, 0);
      assert.equal(b.p[1 - owner].hp, 100);
      assert.ok(b.distance(...b.p) > 370);
    }
  });

  test('Limbo and Kamui share the same positions with Madara in seat ' + owner, async (t) => {
    const math = Object.create(Math);
    math.hypot = (x, z, y = 0) => Math.sqrt(x * x + z * z + y * y);
    const peers = await pair(t, owner ? 4 : 5, { Math: math });
    peers[1].session.rival = owner ? 5 : 4;
    await start(peers, 1);
    for (const {
      games: [b],
    } of peers) {
      b.intro = 0;
      b.p[1].z = b.p[1].lastZ = 26;
    }
    await throughSecondCheckpoint(peers, (seat, frame) =>
      seat === owner ? { press: frame === 0 ? 'fan' : '' } : { press: frame === 95 ? 'step' : '' },
    );
    for (const {
      games: [b],
    } of peers) {
      assert.equal(b.p[owner].limbo.length, 4);
      assert.ok(b.p[1 - owner].riftEscape > 0);
    }
  });

  test(
    'Madara catches a sidestep with the flame wave as ' + (owner ? 'guest' : 'host'),
    async (t) => {
      const peers = await pair(t, owner ? 2 : 5);
      peers[1].session.rival = owner ? 5 : 2;
      await start(peers, 1);
      for (const { games } of peers) {
        const b = games[0];
        b.intro = 0;
        b.p[0].x = b.p[0].lastX = -780;
        b.p[1].x = b.p[1].lastX = 780;
      }
      await throughSecondCheckpoint(peers, (seat, frame) =>
        seat === owner
          ? { press: frame ? '' : 'super' }
          : { walk: true, dir: frame >= 56 && frame < 90 ? 1 : 0 },
      );
      for (const { games } of peers) {
        const rival = games[0].p[1 - owner];
        assert.ok(Math.abs(rival.z) > 200);
        assert.equal(rival.hp, 92.72);
      }
    },
  );
  test('summon four Limbo shadows and swap online as ' + (owner ? 'guest' : 'host'), async (t) => {
    const peers = await pair(t, owner ? 2 : 5);
    peers[1].session.rival = owner ? 5 : 2;
    await start(peers, 1);
    for (const { games } of peers) {
      const b = games[0];
      b.intro = 0;
      assert.equal(b.p[owner].id, 5);
      b.p[owner].energy = 100;
      assert.equal(b.p[1 - owner].id, 2);
    }
    let swapped = false;
    await throughSecondCheckpoint(peers, (seat, frame) => {
      if (seat !== owner) return {};
      const { keyboard, games } = peers[seat];
      const actor = games[0].p[seat];
      if (actor.shiftCD > 0) swapped = true;
      if (frame !== 0 && frame !== 68) return {};
      if (frame === 68) assert.equal(actor.limbo.length, 4);
      const keys = [frame ? 'KeyS' : 'KeyW', 'KeyU'];
      for (const key of keys) keyboard.down(key, actor, key, frame);
      const input = keyboard.read();
      for (const key of keys) keyboard.up(key);
      assert.equal(input.press, frame ? 'step' : 'fan');
      return input;
    });
    assert.ok(swapped);
    for (const { games } of peers) assert.equal(games[0].p[owner].limbo.length, 4);
  });
}

test('realm entry suspends planted weapons on both peers until the guest returns', async (t) => {
  const peers = await pair(t, 0);
  peers[1].session.rival = 4;
  await start(peers, 1);
  for (const { games } of peers) {
    const game = games[0];
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    game.plant({ owner: game.p[0], x: 745, z: 47 });
  }
  let seen = 0;
  await throughSecondCheckpoint(peers, (seat, frame) => {
    const game = peers[seat].games[0];
    if (frame === 66) {
      assert.ok(game.realm > 840 && game.realm <= 900);
      assert.equal(game.anchors.length, 0);
      assert.equal(game.outside.anchors.length, 1);
      seen++;
    }
    return { walk: true, press: seat && (frame === 0 || frame === 74) ? 'barrage' : '' };
  });
  assert.equal(seen, 2);
  for (const { games } of peers) {
    const game = games[0];
    assert.equal(game.realm, 0);
    assert.ok(game.p[1].kamuiCD > 0);
    assert.equal(game.anchors.length, 1);
    assert.equal(game.anchors[0].owner, game.p[0]);
    assert.ok(game.anchors[0].life > 1700);
  }
});

test('room-code Kamui dodges the second hit for either player', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 0 : 4);
    peers[1].session.rival = seat ? 4 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const b = games[0];
      assert.equal(b.phaseOnHit, true);
      b.intro = 0;
      b.p[0].x = -65;
      b.p[1].x = 65;
    }
    await throughSecondCheckpoint(peers, (side, t) => ({
      walk: true,
      guard: side === seat && t >= 6 && t < 27,
      press: side !== seat && (t === 0 || t === 6) ? 'jab' : '',
    }));
    for (const { games } of peers) assert.equal(games[0].p[seat].hp, 98.68);
  }
});

test('original 3.7 clients keep the original hit-stun rule online', (t) => {
  const { session, games, failures } = captureHello(t, 0, 4);
  session.receive(
    JSON.stringify({
      t: 'hello',
      v: 8,
      seat: 1,
      fighter: 0,
      seed: 7,
      phaseKit: true,
      revealCast: true,
    }),
  );
  session.ready();
  session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
  assert.deepEqual(failures, []);
  const b = games[0];
  assert.equal(b.phaseOnHit, false);
  b.intro = 0;
  b.p[0].x = -65;
  b.p[1].x = 65;
  for (let i = 0; i < 22; i++)
    b.tick([{ guard: i >= 6 }, { press: i === 0 || i === 6 ? 'jab' : '' }]);
  assert.equal(b.p[0].phaseTicks, 0);
  assert.equal(b.p[0].hp, 96.92);
});

test('3.7.1 rooms keep the false pause and stationary charge in both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 3);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { mirrorUpdate, ...hello } = sent.find((m) => m.t === 'hello');
    assert.equal(mirrorUpdate, true);
    session.receive(JSON.stringify({ ...hello, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    assert.deepEqual(failures, []);
    const b = games[0];
    assert.equal(b.phaseOnHit, true);
    assert.equal(b.mirrorUpdate, false);
    assert.equal(b.kamuiUpdate, false);
    b.intro = 0;
    const itachi = b.p[seat],
      opponent = b.p[1 - seat];
    const tick = (a, d) => b.tick(seat ? [d, a] : [a, d]);
    for (let i = 0; i < 40; i++) tick({ walk: true, charge: true, dir: 1 }, {});
    assert.equal(itachi.energy, 50);
    b.p[0].x = -65;
    b.p[1].x = 65;
    itachi.z = 0;
    for (let i = 0; i < 15; i++)
      tick({ press: i === 6 ? 'eyeCounter' : '' }, { press: i ? '' : 'jab' });
    assert.ok(opponent.mindPause && !b.mirror);
  }
});

test('both room-code players see the queued strike hit its owner and can charge on the move', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 0 : 3);
    peers[1].session.rival = seat ? 3 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const b = games[0];
      b.intro = 0;
      b.p[0].x = -65;
      b.p[1].x = 65;
    }
    let seen = 0;
    const charging = [];
    await throughSecondCheckpoint(peers, (i, frame) => {
      const { games, keyboard } = peers[i];
      const b = games[0];
      const press = (key) =>
        keyboard.down(key, b.p[i], key, frame, 1, b.gravityKit, b.mirrorUpdate);
      if (i !== seat && (frame === 24 || frame === 30)) {
        press('KeyJ');
        keyboard.up('KeyJ');
      }
      // Both online seats use the primary keyboard. Tap W+U on the
      // displayed impact, then hold D and M together after the recoil.
      if (i === seat && frame === 33) {
        press('KeyW');
        press('KeyU');
        keyboard.up('KeyU');
        keyboard.up('KeyW');
      }
      if (i === seat && frame === 86) {
        press('KeyD');
        press('KeyM');
      }
      if (frame === 120) {
        const { x, z, energy, mode } = b.p[seat];
        assert.equal(mode, 'charge');
        charging[i] = { x, z, energy };
      }
      if (frame === 60) {
        assert.equal(b.mirror.target, b.p[1 - seat]);
        assert.equal(b.mirror.copy.id, 0);
        assert.equal(b.p[seat].hp, 98.68);
        assert.equal(b.p[1 - seat].hp, 99.12);
        seen++;
      }
      return keyboard.read();
    });
    assert.equal(seen, 2);
    for (const [i, { games }] of peers.entries()) {
      const b = games[0],
        itachi = b.p[seat];
      assert.ok(!b.mirror);
      // A sidestep can cross world zero. Measure displacement during the
      // same ten frames in which the meter actually increases.
      const from = charging[i];
      assert.ok(Math.hypot(itachi.x - from.x, itachi.z - from.z) > 65);
      assert.ok(Math.abs(itachi.energy - from.energy - 10 / 3) < 0.002);
      assert.equal(itachi.mode, 'charge');
    }
  }
});

test('3.8 rooms keep 8s shared Kamui, 42-tick escape, capped E and moving charge', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 4);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { kamuiUpdate, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(kamuiUpdate, true);
    session.receive(JSON.stringify({ ...older, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    assert.deepEqual(failures, []);
    const game = games[0];
    assert.equal(game.kamuiUpdate, false);
    assert.equal(game.mirrorUpdate, true);
    const tick = (input = {}) => game.tick(seat ? [{}, input] : [input, {}]);
    game.intro = 0;
    const obito = game.p[seat];
    for (let i = 0; i < 45; i++) tick({ walk: true, charge: true, dir: 1 });
    assert.ok(Math.abs(obito.energy - 60) < 0.002 && Math.abs(obito.z) > 10);
    for (let i = 0; i < 300; i++) tick({ guard: true });
    assert.equal(obito.phaseTicks, 300);
    tick({ guard: true });
    assert.equal(obito.phaseTicks, 0);
    tick({ press: 'step' });
    assert.equal(obito.riftEscape, 42);
    for (let i = 0; i < 42; i++) tick();
    assert.equal(obito.riftEscape, 0);
    assert.ok(!obito.kamuiCD);
    game.reset();
    game.intro = 0;
    game.p[0].x = -65;
    game.p[1].x = 65;
    tick({ press: 'barrage' });
    for (let i = 0; i < 30 && !game.realm; i++) tick();
    assert.equal(game.realm, 480);
    for (let i = 0; i < 30; i++) tick(); // Finish the absorb combo before charging.
    game.p[seat].energy = 0;
    for (let i = 0; i < 45; i++) tick({ charge: true });
    assert.ok(Math.abs(game.p[seat].energy - 10) < 0.002);
  }
});

test('S+U works for host and guest, leaves kunai active and shares cooldown with W+I', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 0 : 4);
    peers[1].session.rival = seat ? 4 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const b = games[0];
      b.intro = 0;
      b.p[seat].energy = 20;
      b.p[0].x = -65;
      b.p[1].x = 65;
      b.plant({ owner: b.p[1 - seat], x: 500, z: 220 });
    }
    let visits = 0;
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { games, keyboard } = peers[side];
      const b = games[0],
        obito = b.p[seat];
      if (side === seat && [0, 96, 105].includes(frame)) {
        const chord = frame === 105 ? ['KeyW', 'KeyI'] : ['KeyS', 'KeyU'];
        for (const code of chord) keyboard.down(code, obito, code, frame);
        for (const code of chord) keyboard.up(code);
      }
      if (side === seat && frame === 1) keyboard.down('KeyM', obito, 'KeyM', frame);
      if (side === seat && frame === 67) keyboard.up('KeyM');
      if (frame === 75) {
        assert.ok(obito.riftEscape > 200);
        assert.equal(obito.energy, 100);
        assert.equal(b.realm, 0);
        assert.equal(b.outside, null);
        assert.equal(b.anchors[0].life, 1800 - 75);
        visits++;
      }
      return keyboard.read();
    });
    assert.equal(visits, 2);
    for (const { games } of peers) {
      const b = games[0],
        obito = b.p[seat];
      assert.equal(obito.riftEscape, 0);
      assert.equal(b.realm, 0);
      assert.equal(obito.energy, 100);
      assert.equal(obito.kamuiCD, 66);
    }
  }
});

test('3.9 rooms preserve seeded random kunai selection for both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { smartRaijin, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(smartRaijin, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    assert.deepEqual(failures, []);
    const game = games[0];
    assert.equal(game.kamuiUpdate, true);
    assert.equal(game.smartRaijin, false);
    assert.equal(game.raijinRoutes, false);
    game.intro = 0;
    const owner = game.p[seat];
    owner.x = -500;
    game.p[1 - seat].x = 500;
    game.plant({ id: 0, owner, x: -860, z: 0 });
    game.plant({ id: 0, owner, x: 610, z: 0 });
    // Seed 1 picks the first blade, even though the second is behind Whis.
    game.netSeed = 1;
    const input = { press: 'step', walk: true, dir: 0 };
    game.tick(seat ? [{}, input] : [input, {}]);
    assert.equal(owner.x, -860);
    assert.equal(game.anchors[0].x, 610);
  }
});

test('S+U defaults to the farthest safe point for both host and guest even at a distance', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 1 : 0);
    await start(peers, 1);
    const sign = seat ? -1 : 1;
    for (const { games } of peers) {
      const game = games[0],
        owner = game.p[seat];
      game.intro = 0;
      owner.x = -500 * sign;
      game.p[1 - seat].x = 500 * sign;
      for (const x of [-860, 390, 610]) game.plant({ id: 0, owner, x: x * sign, z: 0 });
    }
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { games, keyboard } = peers[side];
      if (side === seat && frame === 12) {
        for (const key of ['KeyS', 'KeyU']) keyboard.down(key, games[0].p[seat], key, frame);
        for (const key of ['KeyU', 'KeyS']) keyboard.up(key);
      }
      return keyboard.read();
    });
    for (const { games } of peers) {
      const game = games[0];
      assert.equal(game.p[seat].x, -860 * sign);
      assert.deepEqual(
        Array.from(game.anchors, (p) => p.x * sign),
        [390, 610],
      );
    }
  }
});

test('3.10 rooms keep smart S+U, require a mark for W+I and W+L, and leave kunai alone on I', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { raijinRoutes, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(raijinRoutes, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    assert.deepEqual(failures, []);
    const game = games[0];
    assert.equal(game.smartRaijin, true);
    assert.equal(game.raijinRoutes, false);
    game.intro = 0;
    const owner = game.p[seat];
    const tick = (press = '') => {
      const input = { press, walk: true, dir: 0 };
      game.tick(seat ? [{}, input] : [input, {}]);
    };
    game.plant({ id: 0, owner, x: 0, z: 500 });
    for (const move of ['barrage', 'chase']) {
      tick(move);
      assert.equal(owner.mode, 'idle');
      assert.equal(owner.energy, 50);
      assert.equal(owner.cd, 0);
    }
    tick('super');
    for (let n = 0; n < 100; n++) tick();
    assert.equal(game.anchors.length, 1);
    assert.equal(owner.energy, 0);
    assert.equal(owner.z, 0);
  }
});

test('a 3.12 peer keeps the kunai Rasengan path and receives its original W+I input', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, keyboard, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { flashDance, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(flashDance, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0];
    assert.equal(b.forestLine, true);
    assert.equal(b.flashDance, false);
    b.intro = 0;
    for (const z of [-405, 425]) b.plant({ id: 0, owner: b.p[seat], x: 0, z });
    for (const code of ['KeyW', 'KeyI']) keyboard.down(code, b.p[seat]);
    for (let i = 0; i < 8; i++) session.tick(() => keyboard.read());
    assert.deepEqual(failures, []);
    const packets = sent.filter((m) => m.t === 'input' && m.v !== undefined);
    // 19 ordinary commands per held state. Keep Up + walk, omit the
    // negotiated dance flag, and only transmit the press once.
    assert.equal(packets.length, 8);
    assert.equal(packets[0].v, 19 * 19 + 10);
    assert.ok(packets.slice(1).every((p) => p.v === 19 * 19));
    assert.equal(b.p[seat].mode, 'super');
    for (let i = 0; i < 120; i++) b.tick([{}, {}]);
    assert.equal(b.anchors.length, 0);
    assert.equal(b.p[seat].energy, 0);
  }
});

test('held keyboard W+I makes three slashes for 9 Chakra in either online seat', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 1 : 0);
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.intro = 0;
      const sign = seat ? -1 : 1;
      game.p[seat].x = -520 * sign;
      game.p[1 - seat].x = 520 * sign;
      for (const x of [-1150, -825, -90])
        game.plant({ id: 0, owner: game.p[seat], x: x * sign, z: 0 });
    }
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { games, keyboard } = peers[side];
      if (side === seat && frame === 0) {
        for (const key of ['KeyW', 'KeyI']) keyboard.down(key, games[0].p[seat], key, frame);
      }
      if (side === seat && frame === 85) {
        for (const key of ['KeyI', 'KeyW']) keyboard.up(key);
      }
      return keyboard.read();
    });
    for (const { games } of peers) {
      const game = games[0];
      assert.equal(game.anchors.length, 0);
      assert.equal(game.p[seat].energy, 41);
      assert.equal(game.p[1 - seat].hp, 91);
      assert.ok(!game.p[seat].dance);
    }
  }
});

test('3.11 rooms keep the original short-range Forest Eruption for both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 4);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { forestLine, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(forestLine, true);
    session.receive(JSON.stringify({ ...older, fighter: 0, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 0 }));
    assert.deepEqual(failures, []);
    const game = games[0];
    assert.equal(game.raijinRoutes, true);
    assert.equal(game.forestLine, false);
    game.intro = 0;
    game.p[seat].energy = 75;
    game.p[0].x = -1200;
    game.p[1].x = 1200;
    const inputs = [{}, {}];
    inputs[seat] = { press: 'nova' };
    game.tick(inputs);
    assert.equal(game.cut, 38);
    for (let n = 0; n < 95; n++) game.tick([{}, {}]);
    assert.equal(game.p[seat].energy, 0);
    assert.equal(game.p[1 - seat].hp, 100);
  }
});

test('keyboard S+I deals 10 damage across the arena as host or guest', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 0 : 4);
    peers[1].session.rival = seat ? 4 : 0;
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.intro = 0;
      game.p[seat].energy = 50;
      game.p[0].x = -1200;
      game.p[1].x = 1200;
      game.p[0].z = -480;
      game.p[1].z = 480;
    }
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { games, keyboard } = peers[side];
      if (side === seat && frame === 0) {
        for (const key of ['KeyS', 'KeyI']) keyboard.down(key, games[0].p[seat], key, frame);
        for (const key of ['KeyI', 'KeyS']) keyboard.up(key);
      }
      return keyboard.read();
    });
    for (const { games } of peers) {
      const game = games[0];
      assert.equal(game.p[seat].energy, 0);
      assert.equal(game.p[1 - seat].hp, 90);
    }
  }
});

test('both room seats can dash safely into a guard and grab through it with E+J', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, 2);
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.intro = 0;
      game.p[0].x = -200;
      game.p[1].x = 200;
    }
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { keyboard, games } = peers[side];
      const f = games[0].p[side];
      if (frame === 0) keyboard.down('KeyE', f);
      if (side === seat) {
        if (frame === 3) keyboard.down('KeyW', f);
        if (frame === 4) keyboard.up('KeyW');
        if (frame === 31) keyboard.down('KeyJ', f);
        if (frame === 32) keyboard.up('KeyJ');
      }
      return keyboard.read();
    });
    for (const { games } of peers) {
      const game = games[0];
      assert.equal(game.p[1 - seat].hp, 93);
      assert.equal(game.beat.attack, 'throw');
      assert.equal(game.beat.attacker, game.p[seat].id);
    }
  }
});

test('3.13 rooms keep walking guard, classic guard damage and checksum-compatible meter notices', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, keyboard, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { guardKit, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(guardKit, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0],
      m = b.p[seat];
    assert.ok(b.flashDance && !b.guardKit);
    assert.equal(b.needMeter(m, 50), 'NEED 50 KI');
    b.intro = 0;
    for (const key of ['KeyE', 'KeyD', 'KeyJ'])
      keyboard.down(key, m, key, 0, 1, b.gravityKit, b.mirrorUpdate, b.guardKit);
    for (let i = 0; i < 9; i++) session.tick(() => keyboard.read());
    assert.deepEqual(failures, []);
    assert.equal(m.mode, 'guard');
    assert.ok(m.guard > 0);
    assert.ok(sent.filter((p) => p.t === 'input').every((p) => p.v < 19 * 72));
  }
});

test('both seats can place a seal, take a hit and escape to it with keyboard S+U', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 2 : 0);
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      assert.ok(game.escapeKit);
      game.intro = 0;
      game.p[0].x = -400;
      game.p[1].x = 400;
    }
    let escaped = false;
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { keyboard, games } = peers[side];
      const actor = games[0].p[side];
      function tap(...codes) {
        for (const key of codes) keyboard.down(key, actor, key, frame);
        for (const key of codes.reverse()) keyboard.up(key);
      }
      if (side === seat) {
        if (frame === 0) tap('KeyS', 'KeyU');
        if (frame === 16) tap('KeyL');
        if (frame === 34) keyboard.down('KeyW', actor, 'KeyW', frame);
        if (frame === 62) keyboard.up('KeyW');
        if (actor.mode === 'hit' && !escaped) {
          tap('KeyD', 'KeyS', 'KeyU');
          escaped = true;
        }
      } else if (frame === 66 || frame === 75) tap('KeyJ');
      return keyboard.read();
    });
    assert.ok(escaped);
    for (const { games } of peers) {
      const m = games[0].p[seat];
      assert.ok(m.hp < 100 && m.groundSeal && !m.stun);
      assert.equal(m.x, seat ? 400 : -400);
      assert.equal(m.x, m.groundSeal.x);
      assert.equal(m.z, m.groundSeal.z);
    }
  }
});

test('3.14 opponents keep guard dashes and the earlier Minato rules in either seat', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { escapeKit, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(escapeKit, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0];
    assert.ok(b.guardKit && !b.escapeKit);
    b.intro = 0;
    const inputs = [{}, {}];
    inputs[seat] = { press: 'step' };
    b.tick(inputs);
    assert.ok(!b.p[seat].groundSeal);
    assert.deepEqual(failures, []);
  }
});

test('guarded cross-ups and the follow-up grab agree in both online seats', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, 2);
    await start(peers, 1);
    for (const { games } of peers) {
      const game = games[0];
      game.intro = 0;
      assert.ok(game.arcDash);
      game.p[0].x = -320;
      game.p[1].x = 320;
    }
    const positions = [];
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { keyboard, games } = peers[side];
      const actor = games[0].p[side];
      if (!frame) keyboard.down('KeyE', actor);
      if (side === seat) {
        if (frame === 4) keyboard.down('KeyD', actor);
        if (frame === 6) keyboard.up('KeyD');
        if (frame === 36) keyboard.down('KeyJ', actor);
        if (frame === 37) keyboard.up('KeyJ');
      }
      if (frame === 35) positions[side] = games[0].p[seat].x;
      return keyboard.read();
    });
    for (const { games } of peers) {
      const game = games[0];
      assert.ok(positions.every((x) => x * (seat ? -1 : 1) > 420));
      assert.equal(game.p[1 - seat].hp, 93);
    }
  }
});
test('3.15 rooms keep the short straight guard step for both seats', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { arcDash, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(arcDash, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0];
    assert.ok(b.escapeKit && !b.arcDash);
    b.intro = 0;
    const inputs = [{}, {}];
    const actor = b.p[seat],
      x = actor.x;
    for (let i = 0; i <= 14; i++) {
      inputs[seat] = { dir: i ? 0 : 1, walk: true, guard: true, press: i ? '' : 'guardDash' };
      b.tick(inputs);
      assert.ok(!actor.flashStep);
    }
    assert.equal(actor.mode, 'guard');
    assert.ok(actor.z > 300 && actor.z < 360 && actor.x === x);
    assert.deepEqual(failures, []);
  }
});

test('simultaneous W+I wins from either room seat against a protected special or wood spikes', async (t) => {
  for (const seat of [0, 1]) {
    const peers = await pair(t, seat ? 4 : 0);
    await start(peers, 1);
    for (const { games } of peers) {
      const b = games[0],
        m = b.p[seat];
      assert.ok(b.flashPriority);
      b.intro = 0;
      b.p[0].x = -65;
      b.p[1].x = 65;
      b.plant({ id: 0, owner: m, x: m.x, z: 0 });
    }
    await throughSecondCheckpoint(peers, (side, frame) => {
      const { keyboard, games } = peers[side];
      const chord = side === seat ? ['KeyW', 'KeyI'] : seat ? ['KeyS', 'KeyI'] : ['KeyI'];
      if (frame === 0) for (const key of chord) keyboard.down(key, games[0].p[side], key, frame);
      if (frame === 56) for (const key of chord) keyboard.up(key);
      return keyboard.read();
    });
    for (const { games } of peers) {
      const b = games[0];
      assert.equal(b.p[seat].hp, 100);
      assert.equal(b.p[1 - seat].hp, 97);
      assert.equal(b.anchors.length, 0);
    }
  }
});

test('3.17 peers keep Flash Dance priority without retrying a dodged blade or taxing Whis', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { balance318, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(balance318, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0],
      m = b.p[seat],
      whis = b.p[1 - seat];
    assert.ok(b.flashPriority && !b.balance318);
    assert.equal(b.instinctLimit(whis), 5);
    b.intro = 0;
    b.p[0].x = -65;
    b.p[1].x = 65;
    b.plant({ id: 0, owner: m, x: m.x, z: 0 });
    for (let i = 0; i < 25; i++) {
      const inputs = [{ dance: true, press: i ? '' : 'barrage' }, { guard: true }];
      b.tick(seat ? inputs.reverse() : inputs);
      if (m.dance) assert.ok(!('anchor' in m.dance));
    }
    assert.equal(b.anchors.length, 0);
    assert.equal(whis.hp, 100);
    assert.ok(whis.energy > 49);
    assert.deepEqual(failures, []);
  }
});

test('3.16 rooms still allow a jab to interrupt a visible W+I approach', (t) => {
  for (const seat of [0, 1]) {
    const { session, games, sent, failures } = captureHello(t, seat, 0);
    session.receive(JSON.stringify({ t: 'ping', at: 1, wantHello: true, phaseKit: true }));
    const { flashPriority, ...older } = sent.find((m) => m.t === 'hello');
    assert.equal(flashPriority, true);
    session.receive(JSON.stringify({ ...older, fighter: 1, seat: 1 - seat }));
    session.ready();
    session.receive(JSON.stringify({ t: 'ready', id: 1, rival: 1 }));
    const b = games[0],
      m = b.p[seat];
    assert.ok(b.arcDash && !b.flashPriority && !b.balance318);
    b.intro = 0;
    b.p[0].x = -65;
    b.p[1].x = 65;
    b.plant({ id: 0, owner: m, x: m.x, z: 0 });
    for (let i = 0; i < 12; i++) {
      const inputs = [{ dance: true, press: i ? '' : 'barrage' }, { press: i ? '' : 'jab' }];
      b.tick(seat ? inputs.reverse() : inputs);
    }
    assert.ok(m.hp < 100);
    assert.deepEqual(failures, []);
  }
});
