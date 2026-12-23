'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const scripts = ['battle.js', 'netcode.js'].map((path) =>
  readFileSync(join(__dirname, path), 'utf8'),
);
const source = scripts.join('\n') + '\n;({ Battle, NetMatch })';
const seed = 0x90234532;
const idle = () => ({ dir: 0, depth: 0, guard: false, press: '' });

// Isolated pages with separate audio mixers. Randomness outside the match
// seed would allow a menu sound or a rendered particle to change combat.
function page(choice = 0, rival, mathOverrides = {}) {
  const audio = [];
  const math = Object.assign(Object.create(Math), mathOverrides);
  math.random = () => assert.fail('Unexpected global randomness during network combat');
  const { Battle, NetMatch } = vm.runInNewContext(source, {
    Math: math,
    Sound: {
      play(...event) {
        audio.push(event);
      },
    },
  });
  const battle = new Battle(3, choice, 1, true, rival);
  battle.netSeed = seed;
  return { battle, NetMatch, audio };
}

function generator(start) {
  return (n) => {
    start = (Math.imul(start, 22695477) + 1) >>> 0;
    return Math.floor((start / 4294967296) * n);
  };
}

// Deliver reliable packets in order, with different jitter in each direction,
// one longer traffic pause and occasional missed display frames on one side.
function play(choice, prepare, controls, rival, observe) {
  // A private illusion can sound different to the two players. Compare
  // each seat to its own offline audio, but require identical combat state.
  const reference = page(choice, rival),
    guest = page(choice, rival);
  prepare(reference.battle);
  prepare(guest.battle);
  guest.battle.localSeat = 1;
  const delay = reference.NetMatch.delay;
  const queues = [[], []],
    random = generator(9901);
  let clock = 0,
    stalls = 0,
    replayedRewind = false;
  const peers = [0, 1].map((seat) => {
    const p = page(choice, rival);
    prepare(p.battle);
    p.battle.localSeat = seat;
    const match = new p.NetMatch({
      seat,
      battle: p.battle,
      seed,
      fail: (message) => assert.fail(message + ' at ' + clock),
      send(packet) {
        assert.equal(packet.t, 'input');
        const wait = seat ? 5 + random(8) : 2 + random(6);
        queues[1 - seat].push({ packet: JSON.parse(JSON.stringify(packet)), at: clock + wait });
      },
    });
    return { ...p, match, reads: 0 };
  });
  const sample = (seat, n) => ({ ...idle(), ...controls(seat, n) });
  let length = 0,
    warps = 0,
    rewinds = 0;
  while (!reference.battle.done && length < 4000) {
    const b = reference.battle;
    const wasRewinding = !!b.rewind;
    const inputs = [0, 1].map((seat) => (length < delay ? idle() : sample(seat, length - delay)));
    guest.battle.tick(inputs.map((input) => ({ ...input })));
    b.tick(inputs);
    observe?.(b);
    if (b.p.some((f) => f.hidden === 3) && !b.stop) warps++;
    if (b.rewind && !wasRewinding) rewinds++;
    length++;
  }
  assert.ok(reference.battle.done, 'the scripted match must end');
  while (clock < 6000 && !peers.every((p) => p.match.done)) {
    for (const [seat, p] of peers.entries()) {
      const { battle, match } = p;
      const q = queues[seat];
      while (q.length && q[0].at <= clock && !(clock >= 40 && clock < 65)) {
        const { packet } = q.shift();
        if (packet.end) assert.equal(match.done, false);
        match.receive(packet);
      }
      if (seat && clock % 49 === 1) continue;
      const reads = p.reads,
        round = battle.round,
        roster = battle.p;
      const before = match.rollbacks;
      const advanced = match.tick(() => sample(seat, p.reads++));
      if (!advanced) assert.equal(p.reads, reads, 'lost a command to a stall');
      if (match.stalled) stalls++;
      if (match.rollbacks > before && battle.rewind?.t > 0) replayedRewind = true;
      if (round === battle.round) assert.equal(battle.p, roster, 'rollback reset the camera');
      assert.ok(match.frame - match.confirmed <= 10);
    }
    clock++;
  }
  for (const p of peers) {
    assert.ok(p.match.done);
    assert.equal(p.match.confirmed, length);
    assert.equal(p.reads, length);
    assert.ok(p.match.rollbacks > 0);
    assert.equal(p.match.frames.size, 0);
    const expected = p.match.seat ? guest.audio : reference.audio;
    assert.deepEqual(p.audio, expected, 'a predicted sound was lost or played twice');
    const { localSeat, ...state } = p.battle;
    assert.equal(localSeat, p.match.seat);
    assert.deepEqual(
      JSON.parse(JSON.stringify(state)),
      JSON.parse(JSON.stringify(reference.battle)),
    );
  }
  assert.ok(stalls > 0);
  return {
    warps,
    rewinds,
    replayedRewind,
    battle: reference.battle,
    audio: peers.map((p) => p.audio),
  };
}

for (const choice of [0, 1]) {
  test(
    'P' + (choice + 1) + ' Minato • delayed combat, blade warps and rewind match an offline replay',
    () => {
      const random = generator(4343);
      const buttons = [
        'jab',
        'shot',
        'fan',
        'chase',
        'step',
        'dash',
        'evade',
        'assist',
        'heavy',
        'jump',
        'rise',
        'super',
        'barrage',
        'nova',
      ];
      const moves = [0, 1].map(() =>
        Array.from({ length: 2100 }, () => ({
          dir: random(3) - 1,
          depth: random(3) - 1,
          guard: random(6) === 0,
          press: random(8) === 0 ? buttons[random(buttons.length)] : '',
        })),
      );
      const prepare = (b) => {
        b.intro = 0;
        b.clock = 900;
        b.p[choice].hp = 99.5;
        b.score = [1, 1];
        b.p[1 - choice].energy = 100;
      };
      const result = play(choice, prepare, (seat, t) => {
        if (t >= 260) return moves[seat][t];
        if (seat !== choice) return { press: t === 238 ? 'nova' : '' };
        return {
          dir: t > 80 && t < 110 ? (choice ? -1 : 1) : 0,
          depth: t > 200 && t < 237 ? -1 : 0,
          press: { 0: 'fan', 70: 'step', 102: 'assist', 135: 'fan', 190: 'step' }[t] || '',
        };
      });
      assert.ok(result.warps >= 2 && result.rewinds >= 1 && result.replayedRewind);
    },
  );
}

test('legacy rooms: Sasuke swaps and genjutsu replay against Whis in either seat', () => {
  for (const sasuke of [0, 1]) {
    const result = play(
      sasuke ? 1 : 2,
      (b) => {
        b.chronos = false;
        b.stormKit = false; // Replay the original Sasuke controls.
        b.genjutsuKit = false;
        b.intro = 0;
        b.clock = 365;
        b.score = [1, 1];
        b.p[0].x = -230;
        b.p[1].x = 230;
        for (const f of b.p) f.energy = 100;
      },
      (seat, t) => ({
        press:
          seat === sasuke
            ? { 0: 'nova', 99: 'step', 118: 'shot', 222: 'fan' }[t] || ''
            : t === 127
              ? 'nova'
              : '',
        depth: t > 127 ? (t % 4 < 2 ? 1 : -1) : 0,
      }),
      sasuke ? 2 : 1,
    );
    assert.equal(result.rewinds, 1);
    assert.ok(result.battle.p[1 - sasuke].hp <= 97.2);
  }
});

for (const [press, effect] of [
  ['jab', 'phantom'],
  ['nova', 'falseSecurity'],
  ['shot', 'suppressed'],
]) {
  test('Sasuke replays ' + effect + ' through delayed inputs in both seats', () => {
    for (const sasuke of [0, 1]) {
      // Minato tries to warp during the lock or, for False Security,
      // after the blade has expired and only its illusion remains.
      const warp = effect === 'falseSecurity' ? 179 : 113;
      let primed = false,
        active = false,
        decoy = false,
        broken = false;
      const { audio } = play(
        sasuke ? 0 : 2,
        (b) => {
          b.stormKit = false; // Replay the original Sasuke controls.
          b.intro = 0;
          b.clock = 210;
          b.score = [1, 1];
          b.p[0].x = -230;
          b.p[1].x = 230;
          b.p[sasuke].energy = 50;
          const minato = b.p[1 - sasuke];
          minato.hp = 99;
          b.anchors.push({ owner: minato, x: -366, z: 135, life: 121, born: 0 });
        },
        (seat, t) =>
          seat === sasuke
            ? { walk: true, press: t === 0 ? 'nova' : t === 99 ? press : '' }
            : {
                walk: true,
                // Movement packets land while a blade expires. Both sides
                // must replay the choice without planting a real replacement.
                dir: t >= 113 && t < 185 ? (t % 4 < 2 ? -1 : 1) : 0,
                press: t === warp ? 'step' : '',
              },
        sasuke ? 2 : 0,
        (b) => {
          const victim = b.p[1 - sasuke];
          primed ||= victim.genjutsu > 0;
          active ||= victim[effect] > 0;
          decoy ||= victim.falseBlades?.length > 0 && !b.anchors.length;
          broken ||= decoy && !victim.falseSecurity && !b.ending;
          assert.equal(victim.hp, 99);
          assert.ok(!victim.tagged, 'an unavailable warp must never move Minato');
        },
      );
      assert.ok(primed && active);
      assert.equal(decoy, effect === 'falseSecurity');
      assert.equal(broken, effect === 'falseSecurity');
      if (effect === 'phantom') {
        const blasts = audio.map((events) => events.filter(([sound]) => sound === 'blast').length);
        assert.equal(
          blasts[1 - sasuke],
          blasts[sasuke] + 1,
          'only the victim hears the false impact',
        );
      }
    }
  });
}

test('both peers confirm the same final frame after a round reset', () => {
  const result = play(
    0,
    (b) => {
      b.clock = 230;
    },
    (seat, t) => (seat ? { guard: t % 37 === 0 } : t % 32 === 0 ? { press: 'shot' } : {}),
  );
  assert.equal(result.battle.round, 2);
  assert.deepEqual([...result.battle.score], [2, 0]);
});

test('malformed commands, sequence gaps and invalid checkpoints terminate once', () => {
  const { battle, NetMatch } = page();
  const n = NetMatch.delay;
  for (const packet of [
    null,
    { t: 'other' },
    { t: 'input', n: n + 1, v: 0 },
    { t: 'input', n, v: -1 },
    { t: 'input', n, v: 0.5 },
    { t: 'input', n, v: 72 * NetMatch.buttons.length },
    { t: 'input', n, v: 'jab' },
    { t: 'input', check: 999, hash: 1, end: false },
  ]) {
    const errors = [];
    const match = new NetMatch({
      battle,
      seed: 0,
      seat: 0,
      send: assert.fail,
      fail: (m) => errors.push(m),
    });
    match.receive(packet);
    match.receive(packet);
    assert.equal(errors.length, 1);
    assert.equal(match.tick(assert.fail), false);
    assert.equal(match.done, false);
  }
});

test('an uncorrectable disagreement stops play at a confirmed checkpoint', () => {
  const peers = [],
    errors = [];
  for (const seat of [0, 1]) {
    const { battle, NetMatch } = page();
    battle.p[0].hp -= seat;
    peers.push(
      new NetMatch({
        battle,
        seed,
        seat,
        send: (p) => peers[1 - seat].receive(p),
        fail: (reason) => errors.push(reason),
      }),
    );
  }
  for (let i = 0; i < 72; i++) for (const p of peers) p.tick(idle);
  assert.ok(errors.some((reason) => /sync/i.test(reason)));
  assert.ok(peers.every((p) => p.failed && !p.done));
});

test('separate peers replay live Amaterasu zones, swap slashes and full Susanoo', () => {
  for (const seat of [0, 1]) {
    const result = play(
      seat ? 1 : 2,
      (b) => {
        b.intro = 0;
        b.clock = 359;
        b.score = [1, 1];
        b.p[0].x = -215;
        b.p[1].x = 215;
        b.p[seat].energy = 100;
      },
      (i, t) => ({
        press:
          i === seat
            ? { 0: 'amaterasu', 57: 'susanoo', 220: 'step' }[t] || ''
            : { 142: 'dash', 162: 'jab', 185: 'jab' }[t] || '',
      }),
      seat ? 2 : 1,
    );
    assert.ok(result.battle.p[1 - seat].hp <= 88.28);
  }
});

test('rollback reproduces Itachi walking unseen, a false hit, crow escape, charge and Tsukuyomi from both seats', () => {
  for (const seat of [0, 1]) {
    const result = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.clock = 550;
        b.score = [1, 1];
        b.p[0].x = -72;
        b.p[1].x = 72;
        b.p[seat].energy = 100;
      },
      (i, t) =>
        i === seat
          ? {
              press:
                {
                  59: 'step',
                  103: 'step',
                  200: 'barrage',
                  238: 'jab',
                  251: 'jab',
                  264: 'jab',
                  277: 'jab',
                }[t] || '',
              guard: t < 56,
              depth: t < 24 ? -1 : 0,
              dir: t >= 65 && t < 73 ? 1 : 0,
              walk: true,
              charge: t > 120 && t < 193,
            }
          : { press: { 10: 'jab', 23: 'jab', 250: 'dash' }[t] || '', walk: true },
      seat ? 3 : 0,
    );
    assert.equal(result.battle.p[seat].hp, 100);
    assert.ok(result.battle.p[1 - seat].hp < 100);
    assert.ok(result.battle.p[seat].eyeCD > 0);
  }
});

test('rollback preserves half-rate chakra when a rival dashes into the double’s range', () => {
  for (const seat of [0, 1]) {
    let charging = false,
      pursued = false;
    const { battle } = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 180;
        b.p[0].x = b.p[0].lastX = -490;
        b.p[1].x = b.p[1].lastX = 490;
        b.p[1 - seat].hp = 99;
      },
      (i, t) => ({
        walk: true,
        guard: i === seat && t < 110,
        press: i !== seat && t === 56 ? 'dash' : '',
      }),
      seat ? 3 : 0,
      (b) => {
        const double = b.p[seat];
        if (!double.veil) return;
        if (double.mode === 'charge' && double.veil.energy > 54) charging = true;
        if (charging && double.mode === 'dash') pursued = true;
      },
    );
    assert.ok(charging && pursued);
    assert.ok(battle.p[seat].energy > 50);
    assert.equal(battle.p[seat].veil, null);
    assert.equal(battle.p[1 - seat].hp, 99);
  }
});

test('rollback preserves the concealed player’s movement and clears fake damage on release', () => {
  for (const seat of [0, 1]) {
    let dash = false,
      hit = false,
      walked = false,
      released = false;
    const { battle } = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 245;
        b.p[0].x = b.p[0].lastX = -260;
        b.p[1].x = b.p[1].lastX = 260;
        b.p[1 - seat].hp = 99;
      },
      (i, t) =>
        i === seat
          ? {
              walk: true,
              guard: t < 130,
              dir: t < 45 ? 1 : t < 90 ? -1 : 0,
            }
          : { walk: true, dir: t >= 50 && t < 55 ? 1 : 0 },
      seat ? 3 : 0,
      (b) => {
        const double = b.p[seat],
          victim = b.p[1 - seat];
        assert.equal(victim.hp, 99);
        if (double.veil) {
          dash ||= double.mode === 'dash';
          walked ||= Math.abs(double.veil.z - double.z) > 100;
          hit ||= victim.illusionDamage > 0;
        } else if (hit && !b.ending) {
          assert.equal(victim.illusionDamage, undefined);
          released = true;
        }
      },
    );
    assert.ok(dash && walked && hit && released);
    assert.ok(!battle.p[seat].veil);
    assert.equal(battle.p[1 - seat].hp, 99);
    assert.equal(battle.p[1 - seat].illusionDamage, undefined);
  }
});

test('mixed rooms replay either the 3.6 single jab or the earlier six hits with real damage', () => {
  for (const seat of [0, 1])
    for (const manualBreak of [true, false]) {
      let jabs = 0,
        peak = 0,
        hp,
        previous;
      const moves = new Set();
      play(
        seat ? 0 : 3,
        (b) => {
          b.illusoryDouble = false;
          b.balance318 = false;
          b.rinneganBreak = manualBreak;
          b.intro = 0;
          b.clock = 215;
          b.score = [1, 1];
        },
        (i, t) => ({
          walk: true,
          guard: i === seat && t < 165,
          dir: i === seat && t < 24 ? -1 : 0,
          // A late input after the reveal forces rollback on Itachi’s peer too.
          charge: i !== seat && t >= 165 && t % 14 < 7,
        }),
        seat ? 3 : 0,
        (b) => {
          const a = b.p[seat];
          // The private body's clock advances only outside global hit-stop.
          if (!a.veil || a.veil.t > 125) return;
          if (a.mode === 'jab' && previous !== 'jab') jabs++;
          previous = a.mode;
          if (a.move) moves.add(a.mode);
          peak = Math.max(peak, a.combo);
          if (a.veil.t === 125) hp = b.p[1 - seat].hp;
        },
      );
      assert.equal(jabs, 1);
      assert.equal(peak, manualBreak ? 1 : 6);
      assert.equal(hp, manualBreak ? 98.68 : 90.3);
      assert.deepEqual(
        [...moves],
        manualBreak ? ['jab'] : ['jab', 'kick', 'cross', 'chain', 'heavy'],
      );
    }
});

test('delayed lateral steering through E release and a diagonal crow pass replays identically', () => {
  for (const seat of [0, 1]) {
    const result = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.clock = 340;
        b.score = [1, 1];
        b.p[0].hp = 91;
      },
      (i, t) =>
        i === seat
          ? {
              walk: true,
              guard: t < 85,
              depth: t < 30 || (t > 128 && t < 157) ? -1 : 0,
              dir: t >= 30 && t < 107 ? 1 : t >= 130 && t < 159 ? -1 : 0,
              press: { 125: 'step', 161: 'step', 204: 'dash' }[t] || '',
            }
          : { walk: true, dir: t >= 48 && t <= 80 ? 1 : 0 },
      seat ? 3 : 0,
    );
    assert.ok(!result.battle.p[seat].veil);
  }
});

test('rollback restores thirty-second kunai independently of seven-second shuriken', () => {
  const { battle, NetMatch } = page(0, 2);
  const match = new NetMatch({ battle, seed, seat: 0 });
  battle.intro = 0;
  battle.plant({ id: 0, owner: battle.p[0], x: 350, z: 100 });
  battle.plant({ id: 2, owner: battle.p[1], shuriken: true, x: -300, z: 40 });
  assert.equal(battle.anchors[0].life, 1800);
  assert.equal(battle.anchors[1].life, 420);
  for (let i = 0; i < 420; i++) battle.tick([idle(), idle()]);
  assert.equal(battle.anchors.length, 1);
  assert.equal(battle.anchors[0].life, 1380);
  for (let i = 420; i < 1799; ++i) battle.tick([idle(), idle()]);
  const saved = match.snapshot();
  battle.tick([idle(), idle()]);
  assert.equal(battle.anchors.length, 0);
  match.restore(saved);
  assert.equal(battle.anchors.length, 1);
  assert.equal(battle.anchors[0].life, 1);
  assert.equal(battle.anchors[0].owner, battle.p[0]);
  battle.tick([idle(), idle()]);
  assert.equal(battle.anchors.length, 0);
});

test('peers agree on overlapping spreads, two warps and a failed warp after expiry', () => {
  const { battle, warps } = play(
    0,
    (b) => {
      b.intro = 0;
      b.clock = 2170;
      b.score = [1, 1];
    },
    (i, t) => ({
      walk: true,
      // The second warp falls well past the old seven-second cutoff.
      press: i
        ? ''
        : { 0: 'fan', 90: 'fan', 180: 'fan', 270: 'step', 835: 'step', 2115: 'step' }[t] || '',
    }),
    1,
  );
  assert.equal(warps, 2);
  assert.equal(battle.anchors.length, 0);
});

test('a late dodge restores one Flash Dance retry and charges both players exactly once per cut', () => {
  for (const seat of [0, 1]) {
    const run = (late) => {
      const { battle, NetMatch } = page(seat, 1 - seat);
      const match = new NetMatch({ battle, seat, seed, send() {}, fail: assert.fail });
      battle.intro = 0;
      battle.p[0].x = -65;
      battle.p[1].x = 65;
      const minato = battle.p[seat],
        whis = battle.p[1 - seat];
      battle.plant({ id: 0, owner: minato, x: minato.x, z: 0 });
      const contact = NetMatch.delay + 9;
      for (let n = 0; n < 50; n++) {
        // The first slash is predicted to land. Whis actually pressed E on
        // the impact frame and kept it held for the second attempt.
        const packet = { t: 'input', n, v: NetMatch.pack({ guard: n >= contact }) };
        if (!late && n >= NetMatch.delay) match.receive(packet);
        match.tick(() => ({ press: n === 0 || n === 26 ? 'barrage' : '', dance: true }));
        if (late && n >= NetMatch.delay) match.receive(packet);
        if (late && n === contact) assert.equal(whis.hp, 97);
        if (n === contact + 1) {
          assert.equal(whis.hp, 100);
          assert.equal(battle.anchors.length, 1);
          assert.equal(battle.anchors[0].owner, minato);
          assert.equal(battle.anchors[0].retried, true);
        }
      }
      assert.equal(match.rollbacks, late ? 1 : 0);
      assert.equal(whis.hp, 100);
      assert.equal(minato.energy, 44);
      assert.ok(whis.energy > 9 && whis.energy < 10);
      assert.equal(battle.anchors.length, 0);
      return match.checksum();
    };
    assert.equal(run(true), run(false));
  }
});

test('3.14 compatibility: a late rival dash changes S+U from a pursuit to an escape without spending both kunai', () => {
  for (const seat of [0, 1]) {
    const { battle, NetMatch } = page(seat, 1 - seat);
    const match = new NetMatch({ battle, seat, seed, send() {}, fail: assert.fail });
    battle.intro = 0;
    const owner = battle.p[seat],
      sign = owner.side;
    owner.x = -300 * sign;
    battle.p[1 - seat].x = 300 * sign;
    for (const x of [420, -980]) battle.plant({ id: 0, owner, x: x * sign, z: 0 });
    battle.escapeKit = false;
    // Predict a stationary opponent, then deliver the dash that began a
    // frame before S+U. The correction must put the first blade back.
    for (let t = 0; t <= NetMatch.delay + 1; t++)
      match.tick(() => ({ press: t === 1 ? 'step' : '' }));
    assert.equal(owner.x, 420 * sign);
    assert.equal(battle.anchors[0].x, -980 * sign);
    match.receive({ t: 'input', n: NetMatch.delay, v: NetMatch.pack({ press: 'dash' }) });
    match.tick(idle);
    assert.equal(match.rollbacks, 1);
    assert.equal(owner.x, -980 * sign);
    assert.equal(battle.anchors.length, 1);
    assert.equal(battle.anchors[0].x, 420 * sign);
    assert.equal(battle.anchors[0].owner, owner);
  }
});

test('in 3.12 a late input across the second W+I jump spends each kunai just once in either seat', () => {
  for (const seat of [0, 1]) {
    const run = (late) => {
      const { battle, NetMatch } = page(seat, 1 - seat);
      const match = new NetMatch({ battle, seat, seed, send() {}, fail: assert.fail });
      battle.flashDance = battle.specialTiers = false;
      battle.intro = 0;
      const owner = battle.p[seat];
      for (const x of [-300, 0, 300]) battle.plant({ id: 0, owner, x, z: 560 });
      // Alternate guard so a one-frame delay always corrects the preceding
      // frame, including the jump that advances the route for the second time.
      for (let n = 0; n < 70 && battle.anchors.length > 1; n++) {
        const packet = { t: 'input', n, v: NetMatch.pack({ guard: n % 2 === 1 }) };
        if (!late && n >= NetMatch.delay) match.receive(packet);
        match.tick(() => ({ press: n === 0 ? 'barrage' : '' }));
        if (late && n >= NetMatch.delay) match.receive(packet);
      }
      assert.equal(battle.anchors.length, 1);
      const before = match.rollbacks;
      match.tick(idle);
      assert.equal(match.rollbacks - before, late ? 1 : 0);
      assert.equal(battle.anchors.length, 1);
      assert.equal(battle.anchors[0].owner, owner);
      assert.equal(owner.energy, 0);
      assert.equal(owner.raijinRoute.index, 2);
      return match.checksum();
    };
    assert.equal(run(true), run(false));
  }
});

test('a late W+I release rolls back a predicted second pass without losing a blade or Chakra', () => {
  for (const seat of [0, 1]) {
    const sign = seat ? -1 : 1;
    const { battle, NetMatch } = page(seat ? 1 : 0, seat ? 0 : 1);
    const match = new NetMatch({ battle, seed, seat: 1 - seat, send() {}, fail: assert.fail });
    const m = battle.p[seat],
      rival = battle.p[1 - seat];
    battle.intro = 0;
    m.x = -520 * sign;
    rival.x = 520 * sign;
    for (const x of [-1150, -825, 405]) battle.plant({ id: 0, owner: m, x: x * sign, z: 0 });
    const receive = (input) =>
      match.receive({ t: 'input', n: match.nextRemote, v: NetMatch.pack(input) });
    for (let t = 0; t < 30 && rival.hp === 100; t++) {
      receive({ walk: true, depth: -1, dance: true, press: t === 0 ? 'barrage' : '' });
      match.tick(idle);
    }
    assert.equal(rival.hp, 97);
    assert.equal(m.energy, 47);
    // Lose sight of the remote player just after the first slash. The
    // predicted hold has already spent a second blade when release arrives.
    for (let t = 0; t < NetMatch.prediction && m.energy === 47; t++) match.tick(idle);
    assert.equal(m.energy, 44);
    assert.equal(battle.anchors.length, 1);
    while (match.nextRemote <= match.frame) receive(idle());
    match.tick(idle);
    assert.equal(match.rollbacks, 1);
    assert.equal(m.energy, 47);
    assert.equal(rival.hp, 97);
    assert.ok(m.dance.released);
    assert.deepEqual(
      Array.from(battle.anchors, (p) => p.x * sign),
      [-825, 405],
    );
  }
});

test('rollback picks the safer planted kunai in a Rinnegan barrage for either seat', () => {
  for (const seat of [0, 1]) {
    const { battle, warps } = play(
      seat ? 2 : 0,
      (b) => {
        b.stormKit = false; // Replay the original Sasuke controls.
        b.intro = 0;
        b.clock = 210;
        b.score = [1, 1];
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[1 - seat].energy = 100;
        b.anchors.push(
          { x: -180, z: 80, born: 0, life: 1800, owner: b.p[seat] },
          { x: 900, z: -420, born: 0, life: 1800, owner: b.p[seat] },
          { x: -1190, z: 630, born: 0, life: 420, owner: b.p[1 - seat], shuriken: true },
        );
      },
      (i, t) => ({
        walk: true,
        // Exercise prediction changes in both directions after the escape.
        charge: t >= 130 && t % 20 < 12,
        press: i === seat ? (t === 60 ? 'groundWarp' : '') : t === 0 ? 'barrage' : '',
      }),
      seat ? 0 : 2,
      (b) => {
        if (b.p[seat].hidden === 3)
          assert.deepEqual(
            Array.from(b.anchors, (p) => p.x),
            [-180, -1190],
          );
      },
    );
    const m = battle.p[seat];
    assert.equal(warps, 1);
    assert.deepEqual([m.x, m.z], [900, -420]);
    assert.equal(m.hp, 96.64);
    assert.equal(battle.anchors.length, 0);
  }
});

test('chakra dash packets preserve held controls, guard codes and one-shot prediction', () => {
  const { battle, NetMatch } = page(5, 0);
  const match = new NetMatch({ battle, seed, seat: 0, fail: assert.fail });
  const guardStart = NetMatch.guardStart;
  for (let held = 0; held < 72; held++) {
    const input = NetMatch.unpack(held * NetMatch.buttons.length);
    for (const [i, press] of ['grab', 'guardDash'].entries()) {
      const v = NetMatch.pack({ ...input, press });
      assert.equal(v, guardStart + held * 2 + i);
      assert.deepEqual({ ...NetMatch.unpack(v) }, { ...input, press });
    }
    for (const press of ['chakraDash', 'chakraRetreat']) {
      for (const dance of [false, true]) {
        const state = { ...input, ...(dance && { dance }), press };
        const v = NetMatch.pack(state);
        assert.ok(v > guardStart + 144);
        assert.deepEqual({ ...NetMatch.unpack(v) }, state);
        assert.ok(match.validInput(v, 1));
        assert.equal(match.validInput(v, 0), !dance);
        battle.chakraDash = false;
        assert.ok(!match.validInput(v, 1));
        battle.chakraDash = true;
      }
    }
  }
  assert.ok(!match.validInput(guardStart + 144, 1));
  assert.ok(!match.validInput(NetMatch.chakraDanceStart + 144, 1));
  const held = { ...idle(), guard: true, walk: true, charge: true, dance: true, depth: -1, dir: 1 };
  for (const press of ['chakraDash', 'chakraRetreat']) {
    const v = NetMatch.pack({ ...held, press });
    match.receive({ t: 'input', n: match.nextRemote, v });
    assert.deepEqual({ ...NetMatch.unpack(match.held) }, held);
  }
});

test('the ready aura preserves 3.26 held and queued inputs without bypassing their rules', () => {
  const { battle, NetMatch } = page(5, 0);
  const match = new NetMatch({ battle, seed, seat: 0, fail: assert.fail });
  for (let held = 0; held < 72; held++) {
    const input = NetMatch.unpack(held * NetMatch.buttons.length);
    for (const [i, press] of ['chakraDash', 'chakraRetreat'].entries()) {
      const legacy = { ...input, press };
      assert.equal(NetMatch.pack(legacy), 3170 + held * 2 + i);
      assert.equal(NetMatch.pack({ ...legacy, dance: true }), 3314 + held * 2 + i);
    }
    for (const press of ['', 'jab', 'guardDash']) {
      const ready = { ...input, press, chargeReady: true };
      const v = NetMatch.pack(ready);
      assert.deepEqual({ ...NetMatch.unpack(v) }, ready);
      assert.ok(match.validInput(v, 0));
      battle.zigzagRetreat = false;
      assert.ok(!match.validInput(v, 0));
      battle.zigzagRetreat = true;
    }
  }
  const held = { ...idle(), chargeReady: true, walk: true, charge: false, dance: true };
  const v = NetMatch.pack({ ...held, press: 'jab' });
  assert.ok(!match.validInput(v, 0), 'aura cannot grant Madara Flash Dance');
  assert.ok(!match.validInput(NetMatch.pack({ ...held, dance: false, press: 'breakTsuku' }), 1));
  assert.ok(!match.validInput(NetMatch.pack({ chargeReady: true, press: 'unknown' }), 1));
  match.receive({ t: 'input', n: match.nextRemote, v });
  assert.deepEqual({ ...NetMatch.unpack(match.held) }, held);
});

test('all fighters can send both dashes and mixed rooms send K as jump instead', () => {
  for (let id = 0; id < 6; id++) {
    const { battle, NetMatch } = page(id, id ? 0 : 1);
    const sent = [];
    const match = new NetMatch({ battle, seat: 0, seed, send: (p) => sent.push(p), fail: assert.fail });
    const held = { ...idle(), dir: -1, walk: true, charge: true, ...(id === 0 && { dance: true }) };
    for (const press of ['chakraDash', 'chakraRetreat']) {
      const input = { ...held, press };
      assert.ok(match.validInput(NetMatch.pack(input), 0));
      battle.chakraDash = false;
      assert.ok(match.tick(() => input));
      assert.equal(sent.at(-1).v, NetMatch.pack({ ...held, press: 'jump' }));
      battle.chakraDash = true;
    }
  }
});

test('late double taps replay the ready aura and both dashes once with movement held', () => {
  const directions = [0, 0];
  const primed = [false, false];
  let closest = Infinity;
  const { battle } = play(
    0,
    (b) => {
      b.intro = 0;
      b.clock = 165;
      b.score = [1, 1];
      b.p[0].hp = 99;
      for (const [seat, f] of b.p.entries()) {
        f.x = f.lastX = seat ? 420 : -420;
        f.z = f.lastZ = seat ? 85 : -85;
        f.energy = 100;
      }
    },
    (seat, frame) => {
      const t = frame - (seat ? 70 : 10);
      if (t >= -10 && t < 0) return { chargeReady: true, charge: t === -10 };
      if (t < 0 || t >= 7) return {};
      return {
        walk: true,
        dir: seat ? 1 : -1,
        depth: seat ? 1 : -1,
        charge: true,
        press: t ? '' : seat ? 'chakraRetreat' : 'chakraDash',
      };
    },
    1,
    (b) => {
      closest = Math.min(closest, b.distance(...b.p));
      for (const [seat, f] of b.p.entries()) {
        primed[seat] ||= !!f.chargeReady;
        if (f.mode === 'dash' && f.chakraRush) {
          assert.ok(!f.chargeReady);
          directions[seat] = f.chakraRush;
        }
      }
    },
  );
  assert.deepEqual(primed, [true, true]);
  assert.deepEqual(directions, [1, -1]);
  assert.ok(closest < 500 && battle.distance(...battle.p) > closest + 200);
});

test('late M+K restarts a long string and follows a simultaneous Minato escape in either seat', () => {
  for (const owner of [0, 1]) {
    for (const escape of [false, true]) {
      let eightHits = false,
        rushed = false,
        renewed = false,
        beforeDash;
      const { battle } = play(
        owner ? 0 : 4,
        (b) => {
          b.intro = 0;
          b.score = [1, 1];
          b.clock = 200;
          b.p[0].x = b.p[0].lastX = -65;
          b.p[1].x = b.p[1].lastX = 65;
          b.p[owner].energy = 100;
          if (escape) {
            b.anchors.push({
              owner: b.p[1 - owner],
              x: owner ? 920 : -920,
              z: 500,
              born: 0,
              life: 1200,
            });
          }
        },
        (seat, t) => {
          // Reverse the fight axis during the eighth hit's freeze. A predicted
          // close-range restart must replay as a chase once the warp arrives.
          if (seat !== owner)
            return { walk: true, press: escape && t === 89 ? 'groundWarp' : '', charge: t === 148 };
          return {
            walk: true,
            charge: t === 89,
            press: t === 89 ? 'chakraDash' : (t <= 80 && t % 8 === 0) || t === 90 ? 'jab' : '',
          };
        },
        owner ? 4 : 0,
        (b) => {
          const attacker = b.p[owner];
          const rival = b.p[1 - owner];
          assert.notEqual(attacker.mode, 'tired');
          if (attacker.pressure === 8 && b.stop) {
            eightHits = true;
            beforeDash = rival.hp;
          }
          if (attacker.chakraRush > 0) {
            assert.equal(attacker.energy, 90);
            assert.ok(!attacker.pressure);
            rushed = true;
          }
          if (rushed && attacker.mode === 'jab' && rival.hp < beforeDash) {
            assert.equal(attacker.pressure, 1);
            assert.ok(b.distance(...b.p) < 200);
            renewed = true;
          }
        },
      );
      assert.ok(eightHits && rushed && renewed, 'seat ' + owner + ', escape ' + escape);
      assert.equal(battle.anchors.length, 0);
      if (escape) assert.ok(battle.p[owner].z > 300);
    }
  }
});

test('Q preserves every held state, keeps earlier Sasuke codes stable and never repeats on prediction', () => {
  const { battle, NetMatch } = page(3, 2);
  const match = new NetMatch({ battle, seed, seat: 0, fail: assert.fail });
  const gravityStart = 72 * 19 + 1;
  const breakStart = gravityStart + 72 * 3;
  for (let held = 0; held < 72; held++) {
    const input = NetMatch.unpack(held * 19);
    for (const [i, press] of ['selfSwap', 'rivalSwap', 'kirin'].entries())
      assert.equal(NetMatch.pack({ ...input, press }), gravityStart + 3 * held + i);
    const q = { ...input, press: 'breakTsuku' };
    const v = NetMatch.pack(q);
    assert.equal(v, breakStart + held);
    assert.deepEqual({ ...NetMatch.unpack(v) }, q);
    assert.ok(match.validInput(v, 1));
    assert.ok(!match.validInput(v, 0));
  }
  assert.ok(!match.validInput(breakStart + 72, 1));
  const held = { ...idle(), walk: true, dir: 1, guard: true, charge: false };
  const v = NetMatch.pack({ ...held, press: 'breakTsuku' });
  match.receive({ t: 'input', n: match.nextRemote, v });
  assert.deepEqual({ ...NetMatch.unpack(match.held) }, held);
  battle.rinneganBreak = false;
  assert.ok(!match.validInput(v, 1));
  const other = new NetMatch({ battle: page(0, 2).battle, seat: 0, seed });
  assert.ok(!other.validInput(v, 1));
});

test('rollback replays a delayed Q release and the visible attacking double in both seats', () => {
  for (const itachi of [0, 1]) {
    let trapped = 0,
      free = false,
      attacked = false;
    const { battle } = play(
      itachi ? 2 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 265;
        b.p[0].x = -68;
        b.p[1].x = 68;
        b.p[itachi].energy = 100;
        b.p[itachi].hp = 99; // Sasuke wins on time even after apparent hits.
      },
      (i, t) =>
        i === itachi
          ? {
              walk: true,
              press: t === 0 ? 'barrage' : '',
              guard: t >= 90 && t < 225,
              depth: t >= 90 && t < 120 ? 1 : 0,
            }
          : { walk: true, press: t === 48 ? 'breakTsuku' : '', dir: t > 50 && t < 80 ? 1 : 0 },
      itachi ? 3 : 2,
      (b) => {
        const caster = b.p[itachi],
          sasuke = b.p[1 - itachi];
        if (sasuke.tsuku) trapped++;
        if (trapped && !sasuke.tsuku && Math.abs(sasuke.z) > 30 && b.time < 90) free = true;
        if (caster.veil && sasuke.illusionDamage > 0) attacked = true;
        assert.equal(sasuke.hp, 100);
      },
    );
    assert.ok(trapped > 0 && trapped < 50);
    assert.ok(free && attacked);
    assert.ok(!battle.p[itachi].veil);
    assert.equal(battle.win, 1 - itachi);
    assert.equal(battle.p[1 - itachi].illusionDamage, undefined);
  }
});

test('rollback keeps W+I through the double taking a hit, followed by a manual Q escape', () => {
  for (const seat of [0, 1]) {
    let hit = false,
      captured = false,
      escaped = false;
    const { battle } = play(
      seat ? 2 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 160;
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[seat].energy = 100;
        b.p[1 - seat].hp = 95;
      },
      (i, t) => ({
        walk: true,
        guard: i === seat && (t < 7 || (seat === 1 && t < 29)),
        press: (i === seat ? { 7: 'barrage' } : { 0: 'jab', 45: 'breakTsuku' })[t] || '',
      }),
      seat ? 3 : 2,
      (b) => {
        const itachi = b.p[seat],
          sasuke = b.p[1 - seat];
        if (itachi.veil && itachi.hp < 100 && b.stop > 0) hit = true;
        if (sasuke.tsuku) captured = true;
        if (captured && !sasuke.tsuku && b.time < 60) escaped = true;
      },
    );
    assert.ok(hit && captured && escaped);
    assert.equal(battle.p[seat].hp, 100);
    assert.ok(battle.p[seat].energy < 70 && battle.p[seat].energy > 69);
  }
});

test('legacy rooms: delayed W+U ignores the last locked jab and accepts the first free jab on both peers', () => {
  for (const seat of [0, 1]) {
    // The counter becomes active at 63 after hit-stop. Inputs 64–81 are locked.
    for (const jab of [81, 82]) {
      const counter = { 60: 'eyeCounter' };
      const attacks = { 0: 'barrage', [jab]: 'jab' };
      const { battle } = play(
        seat ? 2 : 3,
        (b) => {
          b.stormKit = false; // Replay the original Sasuke controls.
          b.mirrorUpdate = false;
          b.illusoryDouble = false;
          b.rinneganSight = false;
          b.rinneganBreak = false;
          b.intro = 0;
          b.clock = 210;
          b.score = [1, 1];
          b.p[0].x = -65;
          b.p[1].x = 65;
          b.p[1 - seat].energy = 100;
        },
        (i, t) => ({
          walk: true,
          charge: t >= 150 && t % 20 < 12,
          press: (i === seat ? counter : attacks)[t] || '',
        }),
        seat ? 3 : 2,
      );
      assert.equal(battle.p[seat].hp, jab === 81 ? 96.64 : 95.32);
      assert.equal(battle.p[1 - seat].mindPause, 0);
      assert.equal(battle.p[1 - seat].hp, 100);
    }
  }
});

test('rollback restores the mirror timer, target and independent copy before the next strike', () => {
  const { battle, NetMatch } = page(3, 0);
  const match = new NetMatch({ battle, seed, seat: 0 });
  battle.intro = 0;
  battle.tick([{ ...idle(), press: 'eyeCounter' }, idle()]);
  assert.ok(battle.mirror);
  const saved = match.snapshot();
  const hash = match.checksum();
  const { left, copy } = battle.mirror;
  copy.x++;
  assert.notEqual(match.checksum(), hash);
  copy.x--;
  battle.mirror.left--;
  assert.notEqual(match.checksum(), hash);
  for (let i = 0; i < 50; i++) battle.tick([idle(), idle()]);
  assert.ok(!battle.mirror);
  match.restore(saved);
  assert.equal(match.checksum(), hash);
  assert.equal(battle.mirror.left, left);
  assert.equal(battle.mirror.caster, battle.p[0]);
  assert.equal(battle.mirror.target, battle.p[1]);
  assert.notEqual(battle.mirror.copy, copy);
  assert.equal(typeof battle.mirror.copy.set, 'function');
  assert.notEqual(battle.mirror.copy.trail, copy.trail);
});

test('W+U during a jab redirects the queued kick across a delayed checkpoint in both seats', () => {
  for (const seat of [0, 1]) {
    let firstHit = false,
      reflected = false,
      recoil = false;
    const { battle } = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 170;
        b.p[0].x = -65;
        b.p[1].x = 65;
      },
      (i, t) => ({
        walk: true,
        dir: i === seat && t > 39 && t < 69 ? 1 : 0,
        press: (i === seat ? { 30: 'eyeCounter' } : { 24: 'jab', 30: 'jab' })[t] || '',
      }),
      seat ? 3 : 0,
      (b) => {
        const itachi = b.p[seat],
          attacker = b.p[1 - seat];
        if (itachi.stun && b.stop) firstHit = true;
        if (b.time === 60) {
          assert.ok(b.mirror && !itachi.stun);
          assert.equal(attacker.mindPause, 0);
          reflected = attacker.hp < 100 && attacker.stun === 0;
        }
        if (reflected && !b.mirror && attacker.stun) recoil = true;
      },
    );
    assert.ok(firstHit && reflected && recoil);
    assert.equal(battle.p[seat].hp, 98.68);
    assert.equal(battle.p[1 - seat].hp, 99.12);
  }
});

test('a late neutral W+U changes the target of a kunai already in flight', () => {
  for (const seat of [0, 1]) {
    let airborne = false,
      reflected = false;
    const { battle } = play(
      seat ? 0 : 3,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 150;
      },
      (i, t) => ({
        walk: true,
        // Both input streams change during the jitter harness's network
        // pause. The attacker's sidestep cannot redirect a launched blade.
        dir: i !== seat && t >= 42 && t < 58 ? 1 : 0,
        press: (i === seat ? { 43: 'eyeCounter' } : { 31: 'shot' })[t] || '',
      }),
      seat ? 3 : 0,
      (b) => {
        if (!b.mirror && b.shots.length && b.shots[0].age > 2) airborne = true;
        if (b.mirror && b.p[1 - seat].hp < 100) reflected = true;
      },
    );
    assert.ok(airborne && reflected);
    assert.equal(battle.p[seat].hp, 100);
    assert.equal(battle.p[1 - seat].hp, 99.23);
  }
});

test('moving charge stays in sync through late changes of direction and release', () => {
  const { battle } = play(
    0,
    (b) => {
      b.intro = 0;
      b.score = [1, 1];
      b.clock = 158;
      b.p[0].hp = 99;
    },
    (i, t) => ({
      walk: true,
      charge: t < 90,
      dir: t < 52 ? 1 : t < 90 ? -1 : 0,
      depth: i && t < 30 ? 1 : 0,
    }),
    1,
    (b) => {
      if (b.time === 48) for (const f of b.p) assert.ok(Math.abs(f.z) > 15 && f.energy > 50);
    },
  );
  for (const f of battle.p) assert.ok(f.energy > 60 && f.energy < 100);
});

test('Sasuke replays a hit-stop swap, Pull, pursuit and planted blade under latency in both seats', () => {
  for (const seat of [0, 1]) {
    for (const press of ['selfSwap', 'rivalSwap']) {
      const result = play(
        seat ? 0 : 2,
        (b) => {
          b.intro = 0;
          b.clock = 210;
          b.score = [1, 1];
          b.p[0].x = -65;
          b.p[1].x = 65;
          const m = b.p[1 - seat];
          b.anchors.push({ owner: m, x: 620, z: -200, life: 420, born: 0 });
        },
        (i, t) => ({
          walk: true,
          guard: i === seat && t === 7,
          dir: i !== seat && t > 134 && t < 150 ? 1 : 0,
          press:
            i === seat
              ? { 7: press, 30: 'fan', 42: 'jab', 56: 'jab', 101: 'shot' }[t] || ''
              : t === 0
                ? 'jab'
                : '',
        }),
        seat ? 2 : 0,
      );
      const s = result.battle.p[seat],
        m = result.battle.p[1 - seat];
      assert.ok(s.energy < 42 && s.hp < 100 && m.hp < 98);
      assert.ok(result.battle.fx.every((f) => Number.isFinite(f.x)));
    }
  }
});

test('Whis replays late Down on the third hit under current and legacy rules in either seat', () => {
  for (const seat of [0, 1]) {
    for (const [duelUpdate, balance318, taps, hp] of [
      [false, false, 3, 96.92],
      [true, false, 5, 93.4],
      [true, true, 7, 91.72],
    ]) {
      const { battle } = play(
        seat ? 0 : 1,
        (b) => {
          b.duelUpdate = duelUpdate;
          b.balance318 = balance318;
          b.intro = 0;
          b.clock = 150;
          b.score = [1, 1];
          b.p[0].x = -65;
          b.p[1].x = 65;
        },
        (i, t) => {
          if (i !== seat) {
            return { walk: true, press: t % 12 === 0 && t < taps * 12 ? 'jab' : '' };
          }
          // A late Down used to trigger a counter on Minato's third strike.
          // With the new rules the same input is ordinary movement.
          return { walk: true, depth: t >= 36 && t < 42 ? 1 : 0 };
        },
        seat ? 1 : 0,
      );
      const whis = battle.p[seat],
        minato = battle.p[1 - seat];
      assert.equal(whis.hp, hp);
      assert.equal(whis.instinctHits, 0);
      assert.ok(minato.hp < 100);
    }
  }
});

test('Whis replays a close miss then guarded dodges with late Down in either seat', () => {
  for (const seat of [0, 1]) {
    for (const duelUpdate of [false, true]) {
      const { battle } = play(
        seat ? 0 : 1,
        (b) => {
          b.duelUpdate = duelUpdate;
          b.balance318 = duelUpdate;
          b.intro = 0;
          b.clock = 160;
          b.score = [1, 1];
          b.p[1 - seat].hp = 99; // Give a no-damage round a winner.
          // Minato's first jab falls just short. Later jabs reach Whis.
          b.p[0].x = -110;
          b.p[1].x = 110;
        },
        (i, t) => {
          if (i !== seat) {
            const jab = t % 28 === 0 && t <= 112;
            return { walk: true, press: jab ? 'jab' : '' };
          }
          return { walk: true, guard: t >= 25, depth: t >= 61 && t < 67 ? 1 : 0 };
        },
        seat ? 1 : 0,
      );
      const whis = battle.p[seat],
        minato = battle.p[1 - seat];
      assert.equal(whis.hp, 100);
      if (duelUpdate) {
        assert.equal(whis.instinctHits, 0);
        assert.equal(minato.hp, 99);
      } else assert.ok(minato.hp < 99);
    }
  }
});

test('Obito releases E during a combo and reopens the battlefield under delayed inputs', () => {
  for (const seat of [0, 1]) {
    let phased = false,
      real = false,
      away = false,
      returned = false;
    play(
      seat ? 0 : 4,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 240;
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[seat].energy = 100;
        b.anchors.push({ owner: b.p[1 - seat], x: 521, z: 188, life: 1800, born: 0 });
      },
      (i, t) => ({
        walk: true,
        guard: i === seat && t < 38,
        press:
          i !== seat
            ? t === 16 || t === 164
              ? 'jab'
              : ''
            : [0, 11, 22, 33, 44].includes(t)
              ? 'jab'
              : [123, 181].includes(t)
                ? 'barrage'
                : '',
      }),
      seat ? 4 : 0,
      (b) => {
        const o = b.p[seat],
          target = b.p[1 - seat];
        if (o.phaseTicks && o.mode === 'finish' && target.hp === 100) phased = true;
        if (phased && o.combo >= 2) real = true;
        if (b.realm && b.anchors.length === 0) away = true;
        if (away && !b.realm && b.anchors.length === 1) returned = true;
      },
    );
    assert.ok(phased && real && away && returned);
  }
});

test('delayed E during hit-stop keeps the jab and dodges the queued kick in both seats', () => {
  for (const seat of [0, 1]) {
    let hit = false,
      escaped = false,
      missed = false;
    const { battle } = play(
      seat ? 0 : 4,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 162;
        b.p[0].x = -65;
        b.p[1].x = 65;
      },
      (i, t) => ({
        walk: true,
        guard: i === seat && t >= 6 && t <= 24,
        press: i !== seat && (t === 0 || t === 6) ? 'jab' : '',
      }),
      seat ? 4 : 0,
      (b) => {
        const obito = b.p[seat];
        if (obito.stun && b.stop) hit = true;
        if (hit && obito.phaseTicks && !obito.stun) escaped = true;
        if (escaped && b.fx.some((e) => e.type === 'phase')) missed = true;
      },
    );
    assert.ok(hit && escaped && missed);
    assert.equal(battle.p[seat].hp, 98.68);
  }
});

test('solo Kamui during hit-stop survives rollback and blocks a second trip after early return', () => {
  for (const seat of [0, 1]) {
    let entered = 0,
      returned = 0;
    const { battle } = play(
      seat ? 0 : 4,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 174;
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[seat].energy = 100;
      },
      (i, t) => ({
        walk: true,
        dir: i === seat && t >= 43 && t < 62 ? 1 : 0,
        guard: i === seat && t >= 95 && t < 104,
        press:
          i === seat
            ? { 30: 'step', 82: 'step', 90: 'barrage', 94: 'step' }[t] || ''
            : { 24: 'jab', 30: 'jab', 43: 'jab', 55: 'shot' }[t] || '',
      }),
      seat ? 4 : 0,
      (b) => {
        const obito = b.p[seat];
        assert.equal(b.realm, 0);
        if (!entered && obito.riftEscape) {
          entered = b.time;
          assert.equal(obito.riftEscape, 300);
          assert.equal(obito.stun, 0);
        }
        if (b.time === 75) {
          assert.ok(obito.riftEscape > 0 && Math.abs(obito.z) > 30);
          assert.equal(obito.hp, 98.68);
        }
        if (entered && !obito.riftEscape && !returned) {
          returned = b.time;
          assert.equal(obito.kamuiCD, returned - entered);
        }
        if (b.time === 100) {
          assert.ok(obito.phaseTicks && obito.kamuiCD > 0 && !obito.riftEscape);
          const expected = 100 - 20 - 3 - (1.5 * obito.phaseTicks) / 60;
          assert.ok(Math.abs(obito.energy - expected) < 0.001, 'rejected trips consumed chakra');
        }
      },
    );
    assert.ok(entered && returned);
    assert.equal(battle.p[seat].hp, 98.68);
  }
});

test('a checkpoint captures the remaining solo visit and cooldown, including return rollback', () => {
  const { battle, NetMatch } = page(4, 0);
  const match = new NetMatch({ battle, seed, seat: 0 });
  battle.intro = 0;
  const tick = (press = '') => battle.tick([{ ...idle(), press }, idle()]);
  tick('step');
  for (let i = 0; i < 28; i++) tick();
  const saved = match.snapshot();
  const savedHash = match.checksum();
  const obito = battle.p[0];
  assert.equal(obito.riftEscape, 272);
  tick('step');
  assert.equal(obito.kamuiCD, 29);
  const cooldownHash = match.checksum();
  obito.kamuiCD--;
  assert.notEqual(match.checksum(), cooldownHash);
  match.restore(saved);
  assert.equal(match.checksum(), savedHash);
  assert.equal(obito.riftEscape, 272);
  assert.ok(!obito.kamuiCD);
  tick('step');
  assert.equal(match.checksum(), cooldownHash);
});

test('late inputs preserve full visits, Obito-only fast charge and continuous phasing', () => {
  for (const seat of [0, 1]) {
    const solo = seat === 0;
    const duration = solo ? 300 : 900;
    let entered = 0,
      returned = 0;
    play(
      seat ? 0 : 4,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = duration + 390;
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[seat].energy = solo ? 20 : 30;
        b.p[1 - seat].energy = 0;
        b.p[1 - seat].hp = 99;
      },
      (i, t) => ({
        walk: true,
        press: i === seat && !t ? (solo ? 'step' : 'barrage') : '',
        charge: t >= 40 && t < 106,
        dir: t >= 45 && t < 65 ? 1 : 0,
        guard: i === seat && t >= duration + 28 && t < duration + 367,
      }),
      seat ? 4 : 0,
      (b) => {
        const obito = b.p[seat],
          other = b.p[1 - seat];
        const remaining = solo ? obito.riftEscape : b.realm;
        if (!entered && remaining === duration) entered = b.time;
        if (entered && !remaining && !returned) {
          returned = b.time;
          assert.equal(obito.kamuiCD, duration);
        }
        // Three ticks of input delay, then 66 moving charge ticks. The
        // opponent recharges normally even when taken into the same realm.
        if (b.time === 49) assert.equal(obito.energy, 0);
        if (b.time === 109) {
          assert.equal(obito.energy, 100);
          assert.ok(Math.abs(other.energy - 17) < 0.002);
        }
        if (b.time === duration + 350) assert.ok(obito.phaseTicks > 300);
      },
    );
    assert.equal(returned - entered, duration);
  }
});

test('Forest Eruption tracks a late sidestep in either seat and charges once on rollback', () => {
  for (const seat of [0, 1]) {
    const { battle } = play(
      seat ? 0 : 4,
      (b) => {
        b.intro = 0;
        b.clock = 140;
        b.score = [1, 1];
        b.p[seat].energy = 50;
        b.p[seat].hp = 99;
        b.p[0].x = -1200;
        b.p[1].x = 1200;
      },
      (i, t) => ({
        walk: true,
        // Both inputs arrive during the network stall. The dash carries
        // Minato well outside the original line before the spikes erupt.
        dir: i !== seat && t === 38 ? 1 : 0,
        press: t === 38 ? (i === seat ? 'nova' : 'dash') : '',
      }),
      seat ? 4 : 0,
    );
    assert.equal(battle.p[seat].energy, 0);
    assert.equal(battle.p[1 - seat].hp, 90);
  }
});

test('all grabs survive late defensive inputs and an uninterrupted block punish in both seats', () => {
  for (const id of [0, 1, 2, 3, 4, 5])
    for (const seat of [0, 1]) {
      const rival = id ? 0 : 2;
      const normal = id === 0 || id === 2 || id === 5;
      let tired = false,
        thrown = false;
      const result = play(
        seat ? rival : id,
        (b) => {
          b.clock = 240;
          b.score = [1, 1];
          b.intro = 0;
          b.p[0].x = -65;
          b.p[1].x = 65;
        },
        (side, t) =>
          t >= 38 && t <= 43
            ? { walk: true, guard: side === seat || !normal, dir: t % 2 ? 1 : -1 }
            : side === seat
              ? {
                  guard: normal || t >= 15,
                  walk: true,
                  press: t === (normal ? 147 : 22) ? 'grab' : '',
                }
              : { guard: !normal, press: normal && t < 88 && t % 11 === 0 ? 'jab' : '' },
        seat ? id : rival,
        (b) => {
          if (b.p[1 - seat].mode === 'tired') tired = true;
          if (b.p[seat].mode === 'throw') thrown = true;
        },
      );
      assert.ok((!normal || tired) && thrown, 'thrower ' + id + ' in seat ' + seat);
      assert.equal(result.battle.p[1 - seat].hp, 93);
    }
});

// Both length formulas are valid. The last few bits can differ when a
// runtime scales the operands before taking a square root.
const otherRuntime = {
  hypot: (x, z, y = 0) => Math.sqrt(x * x + z * z + y * y),
};
for (const madara of [0, 1]) {
  test('Almighty Push survives delayed inputs in seat ' + madara, () => {
    let pushed = false;
    const { battle } = play(
      madara ? 4 : 5,
      (b) => {
        b.intro = 0;
        b.clock = 170;
        b.score = [1, 1];
        b.p[0].x = b.p[0].lastX = -65;
        b.p[1].x = b.p[1].lastX = 65;
      },
      (seat, t) => ({
        press: seat === madara ? (t === 9 ? 'step' : '') : t % 5 === 0 && t < 42 ? 'jab' : '',
      }),
      madara ? 5 : 4,
      (b) => {
        if (!pushed && b.p[madara].mode === 'repulse') {
          assert.equal(b.p[madara].pushCD, 60);
          pushed = true;
        }
      },
    );
    assert.ok(pushed);
    assert.equal(battle.p[madara].pushCD, 0);
    assert.equal(battle.p[1 - madara].hp, 100);
  });

  test('Limbo flanks stay in sync against Obito with Madara in seat ' + madara, () => {
    const queues = [[], []];
    const peers = [0, 1].map((seat) => {
      const { battle, NetMatch } = page(madara ? 4 : 5, madara ? 5 : 4, seat ? otherRuntime : {});
      battle.intro = 0;
      battle.localSeat = seat;
      battle.guardSpacing = true;
      battle.p[1].z = battle.p[1].lastZ = 702;
      return new NetMatch({
        battle,
        seed,
        seat,
        fail: assert.fail,
        send: (packet) => queues[1 - seat].push(packet),
      });
    });
    for (let tick = 0; tick < 600; tick++) {
      // Deliver the previous batch before either player samples this tick.
      if (tick % 7 === 0) {
        for (const m of peers) for (const packet of queues[m.seat].splice(0)) m.receive(packet);
      }
      for (const m of peers) {
        m.tick(() => {
          if (m.seat === madara) return { press: tick === 0 ? 'fan' : tick === 462 ? 'step' : '' };
          return { guard: tick > 470 && tick < 515, press: tick === 525 ? 'step' : '' };
        });
      }
    }
    for (const m of peers) {
      assert.ok(m.lastCheck >= 540);
      assert.ok(m.rollbacks > 0);
      assert.equal(m.battle.p[madara].limbo.length, 4);
      assert.ok(m.battle.p[1 - madara].riftEscape > 0);
    }
    assert.equal(peers[0].checksum(), peers[1].checksum());
  });
}

test('A perpendicular turn after a Limbo swap keeps the same movement lane', () => {
  for (const lock of [false, true]) {
    const lanes = [0, -1e-14].map((x) => {
      const { battle } = page(5, 4);
      battle.lockOnSteering = lock;
      battle.p[0].set('dash');
      battle.axis = { x, z: 1 };
      battle.moveAxis = { x: 1, z: 0 };
      battle.updateMoveAxis();
      return battle.moveAxis;
    });
    assert.ok(lanes[0].z > 0);
    assert.equal(lanes[1].z, lanes[0].z);
  }
});

test('A shadow on the two-unit recoil boundary does not randomly resume running', () => {
  const { battle } = page(5, 4);
  const [m, obito] = battle.p;
  battle.netSeed = seed;
  battle.summonLimbo(m);
  const shadow = m.limbo[2],
    flank = battle.limboFlank(m, obito, 2);
  shadow.x = flank.x;
  shadow.z = flank.z + 2 + 1e-13;
  battle.fightLimbo(m, obito, shadow, 2);
  assert.equal(shadow.mode, 'idle');
  shadow.z = flank.z + 2.01;
  battle.fightLimbo(m, obito, shadow, 2);
  assert.equal(shadow.mode, 'run');
});

test('A shadow on a flank and a tied swap have stable directions and destinations', () => {
  const { battle } = page(5, 4);
  const [m, obito] = battle.p;
  obito.x = obito.z = 0;
  battle.axis = { x: 1, z: 0 };
  battle.summonLimbo(m);
  for (const [index, s] of m.limbo.entries()) {
    s.x = index === 0 ? 1e-13 : 0;
    s.z = index === 0 ? 110 + 1e-13 : -110;
    battle.startLimboStrike(s, obito, 'jab');
  }
  assert.equal(m.limbo[0].face, m.limbo[1].face);
  assert.equal(battle.limboTarget(m, obito), m.limbo[0]);
  m.limbo[2].z = 109;
  assert.equal(battle.limboTarget(m, obito), m.limbo[2]);
});

test('Limbo positions, swaps and cooldowns belong to the predicted frame', () => {
  const { battle, NetMatch } = page(5, 2);
  const match = new NetMatch({ battle, seed, seat: 0 });
  battle.intro = 0;
  const owner = battle.p[0];
  owner.energy = 100;
  const tick = (press = '') => battle.tick([{ ...idle(), press }, idle()]);
  tick('fan');
  for (let i = 0; i < 50; i++) tick();
  assert.equal(owner.limbo.length, 4);
  const saved = match.snapshot();
  const hash = match.checksum();
  owner.limbo[3].x += 60;
  assert.notEqual(match.checksum(), hash);
  owner.limbo.splice(0);
  match.restore(saved);
  assert.equal(match.checksum(), hash);
  assert.equal(owner.limbo.length, 4);
  const beforeSwap = match.snapshot();
  const shift = () => {
    tick('step');
    for (let i = 0; i < 15; i++) tick();
    assert.ok(owner.shiftCD > 0);
    return match.checksum();
  };
  const after = shift();
  match.restore(beforeSwap);
  assert.equal(match.checksum(), hash);
  assert.equal(shift(), after);
});

test('late shadow swaps and guarded dashes match the offline simulation in either seat', () => {
  for (const owner of [0, 1]) {
    let swapped = false,
      guardedDash = false;
    play(
      owner ? 2 : 5,
      (b) => {
        b.intro = 0;
        b.score = [1, 1];
        b.clock = 320;
        b.p[owner].energy = 100;
        b.p[1 - owner].hp = 97;
      },
      (seat, t) => {
        if (seat !== owner)
          return { walk: true, dir: t >= 45 && t < 70 ? 1 : 0, press: t === 173 ? 'shot' : '' };
        return {
          walk: true,
          guard: t >= 115 && t < 145,
          dir: t === 115 ? 1 : 0,
          press: { 0: 'fan', 66: 'step', 115: 'guardDash', 190: 'step', 244: 'jab' }[t] || '',
        };
      },
      owner ? 5 : 2,
      (b) => {
        if (b.p[owner].shiftCD > 0) swapped = true;
        if (b.p[owner].mode === 'guardDash') guardedDash = true;
      },
    );
    assert.ok(swapped && guardedDash);
  }
});

test('delayed signature grabs, Susanoo Cleave and Triple Heavenfall replay on both clients', () => {
  for (const owner of [0, 1]) {
    for (const [id, gap, press, hp] of [
      [2, 179, 'grab', 93],
      [3, 144, 'grab', 93],
      [4, 320, 'grab', 93],
      [5, 580, 'grab', 93],
      [5, 910, 'barrage', 93],
      [5, 1200, 'nova', 90.48],
    ]) {
      const { battle } = play(
        owner ? 0 : id,
        (b) => {
          b.intro = 0;
          b.score = [1, 1];
          b.clock = 170;
          b.p[0].x = b.p[0].lastX = -gap / 2;
          b.p[1].x = b.p[1].lastX = gap / 2;
        },
        (seat, t) => ({
          walk: true,
          guard: press === 'grab' && seat !== owner,
          press: seat === owner && t === 12 ? press : '',
          // Vary non-attack inputs during the move and again in recovery.
          charge: seat !== owner && (t === 43 || t === 79 || t === 105),
          dir: t >= 148 && t < 164 ? (t % 2 ? 1 : -1) : 0,
        }),
        owner ? id : 0,
      );
      assert.ok(Math.abs(battle.p[1 - owner].hp - hp) < 0.001, press + ' by ' + id);
    }
  }
});

for (const seat of [0, 1]) {
  for (const [press, mode] of [['super', 'inferno'], ['barrage', 'susanoo'], ['nova', 'prison']]) {
    test('Sasuke P' + (seat + 1) + ' replays ' + mode + ' through lag and rollback', () => {
      let seen = false, filmFrames = 0;
      const { battle } = play(
        seat ? 0 : 2,
        (b) => {
          b.intro = 0;
          b.clock = 180;
          b.score = [1, 1];
          b.p[0].x = -265;
          b.p[1].x = 265;
          b.p[seat].energy = 100;
        },
        (i, frame) => ({
          walk: true,
          press: i === seat && frame === 12 ? press : '',
          dir: frame % 2 ? -1 : 1,
        }),
        seat ? 2 : 0,
        (b) => {
          seen ||= b.p[seat].mode === mode;
          if (b.planetAge != null) filmFrames++;
        },
      );
      assert.ok(seen);
      assert.equal(filmFrames, mode === 'prison' ? 222 : 0);
      assert.ok(battle.p[1-seat].hp < 100);
      assert.equal(battle.planetAge, null);
    });
  }
}

for (const whis of [0, 1]) {
  test('P' + (whis + 1) + ' Whis reverses hit-stop, cages and folds space under packet delays', () => {
    const seen = new Set();
    const { rewinds } = play(
      whis ? 0 : 1,
      (b) => {
        b.intro = 0;
        b.clock = 290;
        b.score = [1, 1];
        b.p[0].x = -65;
        b.p[1].x = 65;
        b.p[whis].energy = 100;
      },
      (seat, t) => {
        if (seat !== whis) return { press: [4, 17, 30].includes(t) ? 'jab' : '' };
        if (t === 35) return { press: 'step' };
        if (t === 55) return { press: 'fan' };
        if (t === 100) return { press: 'guardDash', guard: true, dir: 1, walk: true };
        if (t >= 126 && t <= 217 && (t - 126) % 13 === 0) return { press: 'heavy' };
        return {};
      },
      whis ? 1 : 0,
      (b) => {
        if (b.rewind?.mini) seen.add('reprise');
        if (b.prism) seen.add('cage');
        if (b.p[whis].mode === 'guardDash') seen.add('dash');
        if (b.fx.some((e) => e.type === 'whisRecall')) seen.add('recall');
        if (b.staffRecall?.t === 8) seen.add('playback');
        if (b.p[whis].combo === 11) seen.add('slam');
      },
    );
    assert.equal(rewinds, 1);
    assert.deepEqual([...seen], ['reprise', 'cage', 'dash', 'recall', 'playback', 'slam']);
  });
}

for (const whis of [0, 1]) {
  test('P' + (whis + 1) + ' one-way cage, return fire and teleport out survive delayed inputs', () => {
    const seen = new Set();
    play(whis ? 0 : 1, (b) => {
      b.intro = 0;
      b.clock = 236;
      b.score = [1, 1];
      b.p[whis].x = 800;
      b.p[1 - whis].x = 0;
      b.anchors.push({ x: -940, z: 260, owner: b.p[1 - whis], life: 900 });
      b.orient();
    }, (seat, n) => {
      if (seat === whis) return { press: n === 2 ? 'fan' : n === 44 ? 'shot' : '' };
      return { press: n === 20 ? 'shot' : n === 114 ? 'step' : '' };
    }, whis ? 1 : 0, (b) => {
      if (b.fx.some((fx) => fx.blocked)) seen.add('blocked');
      if (b.fx.some((fx) => fx.type === 'prismPort')) seen.add('port');
      if (b.p[1 - whis].hp < 100) seen.add('hit');
      if (b.prism?.outside) seen.add('warped');
      assert.equal(b.p[whis].hp, 100);
    });
    assert.deepEqual([...seen], ['blocked', 'port', 'hit', 'warped']);
  });
}
