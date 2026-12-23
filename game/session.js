'use strict';

// A relay pairs two players by code. A direct match uses the same reliable,
// ordered messages after exchanging an offer and answer instead.
class RoomLink {
  constructor(server, callbacks) {
    this.server = server;
    this.events = callbacks;
  }
  connect(request) {
    const socket = (this.socket = new WebSocket(this.server));
    let paired = false;
    const deadline = setTimeout(() => {
      if (socket.readyState !== WebSocket.OPEN) this.events.onError('Room server did not respond.');
    }, 12000);
    socket.onopen = () => {
      clearTimeout(deadline);
      socket.send(JSON.stringify(request));
    };
    socket.onmessage = ({ data }) => {
      if (paired) return this.events.onMessage(data);
      try {
        const packet = JSON.parse(data);
        if (packet.t === 'paired') {
          paired = true;
          this.events.onOpen();
        } else if (packet.t === 'room' && /^[A-Z2-9]{6}$/.test(packet.code)) {
          this.events.onCode(packet.code);
        } else
          this.events.onError(
            packet.reason === 'Room expired'
              ? 'Room expired. Create a new one.'
              : 'Room unavailable. Check the code.',
          );
      } catch {
        this.events.onError('Incompatible room server.');
      }
    };
    socket.onclose = () => {
      clearTimeout(deadline);
      this.events.onError(paired ? 'Your rival disconnected.' : 'Could not reach the room server.');
    };
  }
  host() {
    this.connect({ t: 'host' });
  }
  join(code) {
    this.connect({ t: 'join', code });
  }
  send(text) {
    if (this.socket.readyState !== WebSocket.OPEN || this.socket.bufferedAmount > 65536)
      return false;
    this.socket.send(text);
    return true;
  }
  close() {
    this.socket?.close();
  }
}

// Both players run the match in the same seat order. A rematch can only
// start after two independent confirmations for its own match number.
class DuelSession {
  // Protocol 8 fixes the stun duration. Negotiate newer combat rules per room.
  static protocol = 8;
  constructor({ seat, fighter, server, onStatus, onGame, onEnd, onFail }) {
    this.seat = seat;
    this.fighter = fighter;
    this.rival = fighter === 0 ? 1 : 0;
    this.server = server;
    this.onStatus = onStatus;
    this.onGame = onGame;
    this.onEnd = onEnd;
    this.onFail = onFail;
    this.id = 0;
    this.connected = false;
    this.helloSent = false;
    this.phaseKit = false;
    this.limboKit = false;
    this.limboFour = false;
    this.limboCombat = false;
    this.limboHalfDamage = false;
    this.majesticWave = false;
    this.stablePhysics = false;
    this.limboPressure = false;
    this.chakraDash = false;
    this.zigzagRetreat = false;
    this.sixPaths = false;
    this.comboDash = false;
    this.doubleCharge = false;
    this.stormKit = false;
    this.specialTiers = false;
    this.spatialKit = false;
    this.instantBarrier = false;
    this.fullBarrier = false;
    this.chronos = false;
    this.foldKit = false;
    this.prismKit = false;
    this.finaleKit = false;
    this.longStamina = false;
    this.closed = false;
    this.localReady = false;
    this.remoteReady = false;
    this.latency = null;
    this.seed = crypto.getRandomValues(new Uint32Array(1))[0];
  }
  async connect(code) {
    const events = {
      onCode: (value) => {
        if (!this.closed && !this.connected) this.onStatus('invite', value);
      },
      onOpen: () => this.open(),
      onMessage: (text) => this.receive(text),
      onError: (reason) => this.fail(reason),
    };
    try {
      this.link = this.server ? new RoomLink(this.server, events) : new DirectLink(events);
      if (this.seat) await this.link.join(code);
      else await this.link.host();
    } catch {
      this.fail('Could not start this connection.');
    }
  }
  async accept(code) {
    try {
      await this.link.accept(code);
    } catch {
      this.fail('Could not read the reply.');
    }
  }
  open() {
    if (this.closed || this.timer) return;
    this.lastPacket = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      if (now - this.lastPacket > 15000) return this.fail('Connection lost.');
      // A peer can still answer pings after its game loop stops sending controls.
      if (this.playing && this.match.stalled && now - this.lastRemoteInput >= 15000)
        return this.fail('Your rival stopped sending inputs. Start a new match.');
      this.send({ t: 'ping', at: Math.floor(now) });
    }, 1000);
    // Protocol 8 peers already understand ping. Older games send their
    // capabilities immediately, so we can reply with compatible eye rules.
    this.send({
      t: 'ping',
      at: Math.floor(this.lastPacket),
      wantHello: true,
      phaseKit: true,
      limboKit: true,
    });
  }
  sendHello(rinneganSight, phaseKit, limboKit) {
    if (this.helloSent || !this.link) return;
    this.helloSent = true;
    // Older parsers close immediately on unknown fighter IDs. Negotiate
    // the roster on the first ping, before sending the selected fighter.
    if ((!phaseKit && this.fighter === 4) || (!limboKit && this.fighter === 5)) {
      if (this.fighter === 5) this.limboFallback = true;
      else this.phaseFallback = true;
      this.fighter = 0;
      this.rival = 1;
    }
    this.send({
      t: 'hello',
      v: DuelSession.protocol,
      guardSpacing: true,
      timedKunai: true,
      rinneganSight,
      lockOnSteering: true,
      gravityKit: true,
      instinctCounter: true,
      instinctEvades: true,
      genjutsuKit: true,
      duelUpdate: true,
      rinneganBreak: rinneganSight,
      illusoryDouble: true,
      revealCast: true,
      phaseKit: true,
      phaseOnHit: true,
      mirrorUpdate: true,
      kamuiUpdate: true,
      smartRaijin: true,
      raijinRoutes: true,
      forestLine: true,
      flashDance: true,
      guardKit: true,
      escapeKit: true,
      arcDash: true,
      flashPriority: true,
      balance318: true,
      limboKit: true,
      limboFour: true,
      limboCombat: true,
      limboHalfDamage: true,
      majesticWave: true,
      stablePhysics: true,
      limboPressure: true,
      chakraDash: true,
      zigzagRetreat: true,
      sixPaths: true,
      comboDash: true,
      doubleCharge: true,
      stormKit: true,
      specialTiers: true,
      spatialKit: true,
      instantBarrier: true,
      fullBarrier: true,
      chronos: true,
      foldKit: true,
      prismKit: true,
      finaleKit: true,
      longStamina: true,
      seat: this.seat,
      fighter: this.fighter,
      seed: this.seed,
    });
  }
  send(packet) {
    if (this.closed) return;
    try {
      if (this.link.send(JSON.stringify(packet)) === false) this.fail('Connection interrupted.');
    } catch {
      this.fail('Connection interrupted.');
    }
  }
  receive(text) {
    if (this.closed) return;
    if (typeof text !== 'string' || text.length > 2048) return this.fail('Invalid game data.');
    try {
      const m = JSON.parse(text);
      this.lastPacket = performance.now();
      if (m.t === 'leave') return this.fail('Your rival left the match.');
      if (m.t === 'ping' && Number.isSafeInteger(m.at)) {
        if (m.wantHello === true)
          this.sendHello(true, m.phaseKit === true, m.phaseKit === true && m.limboKit === true);
        return this.send({ t: 'pong', at: m.at });
      }
      if (m.t === 'pong' && Number.isSafeInteger(m.at)) {
        const sample = this.lastPacket - m.at;
        if (sample >= 0 && sample <= 15000)
          this.latency = Math.round(
            this.latency == null ? sample : this.latency * 0.7 + sample * 0.3,
          );
        return;
      }
      if (!this.connected) {
        if (
          m.t !== 'hello' ||
          m.v !== DuelSession.protocol ||
          m.seat !== 1 - this.seat ||
          m.seed !== m.seed >>> 0
        )
          return this.fail('Both players need the same game version.');
        // Sight alone meant automatic immunity to E and W+I. Enable it
        // only when both games can show the double and let Sasuke tap Q.
        this.duelUpdate = m.duelUpdate === true;
        this.rinneganBreak =
          m.rinneganSight === true && this.duelUpdate && m.rinneganBreak === true;
        this.rinneganSight = this.rinneganBreak;
        this.phaseKit = m.phaseKit === true;
        this.phaseOnHit = this.phaseKit && m.phaseOnHit === true;
        // W+U and moving charge share the existing input codes. Only switch
        // their simulation rules when both games support the new behavior.
        this.mirrorUpdate = m.mirrorUpdate === true;
        // A 3.8 peer already understands every command, but expects the
        // old timers. Both players must simulate the same dimension rules.
        this.kamuiUpdate = this.phaseOnHit && this.mirrorUpdate && m.kamuiUpdate === true;
        this.guardSpacing = m.guardSpacing === true;
        this.timedKunai = m.timedKunai === true;
        // Pre-3.10 peers spend a seeded random draw on untargeted warps.
        // Keep both the chosen blade and subsequent combat rolls in sync.
        this.smartRaijin = this.timedKunai && this.kamuiUpdate && m.smartRaijin === true;
        // The same W+I, I and W+L commands resolve differently on 3.10.
        this.raijinRoutes = this.smartRaijin && m.raijinRoutes === true;
        // Older peers pause for a cut-in and resolve S+I at a fixed point.
        this.forestLine = this.raijinRoutes && m.forestLine === true;
        // Both clients must understand the held W+I packet and slash costs.
        this.flashDance = this.forestLine && m.flashDance === true;
        this.guardKit = this.flashDance && m.guardKit === true;
        this.escapeKit = this.guardKit && m.escapeKit === true;
        this.arcDash = this.escapeKit && m.arcDash === true;
        this.flashPriority = this.arcDash && m.flashPriority === true;
        this.balance318 = this.flashPriority && m.balance318 === true;
        this.limboKit = this.balance318 && m.limboKit === true;
        // A 3.19 peer can select Madara but simulates only the original two shadows.
        this.limboFour = this.limboKit && m.limboFour === true;
        // A 3.20 peer simulates four shadows with single jabs and no dashes.
        this.limboCombat = this.limboFour && m.limboCombat === true;
        // A 3.21 peer uses the same combos but deals a flat 1 HP per shadow hit.
        this.limboHalfDamage = this.limboCombat && m.limboHalfDamage === true;
        // Use the original fireball's hit area when either player is on 3.22 or earlier.
        this.majesticWave = this.limboHalfDamage && m.majesticWave === true;
        this.stablePhysics = this.majesticWave && m.stablePhysics === true;
        // Shadow decisions consume seeded rolls. Both peers must opt in together.
        this.limboPressure = this.stablePhysics && m.limboPressure === true;
        // A 3.25 peer expects K to jump and Almighty Push to recover in four seconds.
        this.chakraDash = this.limboPressure && m.chakraDash === true;
        // A 3.26 peer simulates a straight retreat and has no double-tap aura flag.
        this.zigzagRetreat = this.chakraDash && m.zigzagRetreat === true;
        this.sixPaths = this.zigzagRetreat && m.sixPaths === true;
        // Same dash packet, different cancel and fatigue rules from 3.28.
        this.comboDash = this.sixPaths && m.comboDash === true;
        // Earlier doubles pursue at any distance, changing both meter and seeded AI decisions.
        this.doubleCharge = this.comboDash && m.doubleCharge === true;
        this.stormKit = this.doubleCharge && m.stormKit === true;
        this.specialTiers = this.stormKit && m.specialTiers === true;
        this.spatialKit = this.specialTiers && m.spatialKit === true;
        this.instantBarrier = this.spatialKit && m.instantBarrier === true;
        this.fullBarrier = this.instantBarrier && m.fullBarrier === true;
        this.chronos = this.fullBarrier && m.chronos === true;
        this.foldKit = this.chronos && m.foldKit === true;
        this.prismKit = this.foldKit && m.prismKit === true;
        // A finisher pauses combat ticks, so both peers must opt in.
        this.finaleKit = this.prismKit && m.finaleKit === true;
        // 3.40 peers still rest after an ordinary full combo.
        this.longStamina = this.finaleKit && m.longStamina === true;
        if (!this.validFighter(m.fighter) || (this.helloSent && !this.validFighter(this.fighter)))
          return this.fail('Both players need the same game version.');
        this.sendHello(this.rinneganSight, this.phaseKit, this.limboKit);
        if (this.closed) return;
        if (this.seat) {
          const selected = this.fighter;
          this.fighter = m.fighter;
          this.rival = selected !== m.fighter ? selected : m.fighter === 0 ? 1 : 0;
          this.seed = m.seed;
        }
        this.lockOnSteering = m.lockOnSteering === true;
        this.gravityKit = m.gravityKit === true;
        this.instinctCounter = m.instinctCounter === true;
        this.instinctEvades = this.instinctCounter && m.instinctEvades === true;
        this.genjutsuKit = m.genjutsuKit === true;
        // Both peers must agree on the double's AI and which hits count toward a KO.
        this.illusoryDouble = this.rinneganBreak && m.illusoryDouble === true;
        this.revealCast = m.revealCast === true;
        this.connected = true;
        this.onStatus('ready');
        return;
      }
      if (m.t === 'ready' && m.id === this.id + 1) {
        if (!this.seat) {
          if (!this.validFighter(m.rival) || m.rival === this.fighter)
            return this.fail('Invalid fighter.');
          this.rival = m.rival;
        }
        this.remoteReady = true;
        this.startIfReady();
      } else if (m.t === 'input' && m.id === this.id && this.match) {
        if (this.match.done) return;
        const next = this.match.nextRemote;
        this.match.receive(m);
        // Checkpoints share the input channel but do not advance the simulation.
        if (this.match.nextRemote > next) this.lastRemoteInput = this.lastPacket;
      } else this.fail('Match out of sync. Send a new invite.');
    } catch {
      this.fail('Invalid game data.');
    }
  }
  get fighterCount() {
    return this.limboKit ? 6 : this.phaseKit ? 5 : 4;
  }
  validFighter(id) {
    return Number.isInteger(id) && id >= 0 && id < this.fighterCount;
  }
  ready() {
    if (!this.connected || this.closed || this.localReady || this.playing) return;
    if (this.seat && (!this.validFighter(this.rival) || this.rival === this.fighter))
      return this.fail('Invalid fighter.');
    this.localReady = true;
    this.send({ t: 'ready', id: this.id + 1, rival: this.rival });
    this.startIfReady();
  }
  startIfReady() {
    if (this.closed || this.playing || !this.localReady || !this.remoteReady) return;
    const id = ++this.id;
    const game = new Battle(3, this.fighter, 1, false, this.rival);
    game.guardSpacing = this.guardSpacing;
    game.timedKunai = this.timedKunai;
    game.rinneganSight = this.rinneganSight;
    game.lockOnSteering = this.lockOnSteering;
    game.gravityKit = this.gravityKit;
    game.instinctCounter = this.instinctCounter;
    game.instinctEvades = this.instinctEvades;
    game.genjutsuKit = this.genjutsuKit;
    game.duelUpdate = this.duelUpdate;
    game.rinneganBreak = this.rinneganBreak;
    game.illusoryDouble = this.illusoryDouble;
    game.revealCast = this.revealCast;
    game.phaseOnHit = this.phaseOnHit;
    game.mirrorUpdate = this.mirrorUpdate;
    game.kamuiUpdate = this.kamuiUpdate;
    game.smartRaijin = this.smartRaijin;
    game.raijinRoutes = this.raijinRoutes;
    game.forestLine = this.forestLine;
    game.flashDance = this.flashDance;
    game.guardKit = this.guardKit;
    game.escapeKit = this.escapeKit;
    game.arcDash = this.arcDash;
    game.flashPriority = this.flashPriority;
    game.balance318 = this.balance318;
    game.limboFour = this.limboFour;
    game.limboCombat = this.limboCombat;
    game.limboHalfDamage = this.limboHalfDamage;
    game.majesticWave = this.majesticWave;
    game.stablePhysics = this.stablePhysics;
    game.limboPressure = this.limboPressure;
    game.chakraDash = this.chakraDash;
    game.zigzagRetreat = this.zigzagRetreat;
    game.sixPaths = this.sixPaths;
    game.comboDash = this.comboDash;
    game.doubleCharge = this.doubleCharge;
    game.stormKit = this.stormKit;
    game.specialTiers = this.specialTiers;
    game.spatialKit = this.spatialKit;
    game.instantBarrier = this.instantBarrier;
    game.fullBarrier = this.fullBarrier;
    game.chronos = this.chronos;
    game.foldKit = this.foldKit;
    game.prismKit = this.prismKit;
    game.finaleKit = this.finaleKit;
    game.longStamina = this.longStamina;
    game.localSeat = this.seat;
    this.match = new NetMatch({
      battle: game,
      seat: this.seat,
      seed: (this.seed + id) >>> 0,
      send: (packet) => this.send({ ...packet, id }),
      fail: (reason) => this.fail(reason),
    });
    this.localReady = this.remoteReady = false;
    this.lastRemoteInput = performance.now();
    this.playing = true;
    this.onGame(game);
  }
  tick(readLocal) {
    if (this.closed || !this.playing) return;
    this.match.tick(readLocal);
    if (!this.closed && this.match.done) {
      this.playing = false;
      this.onEnd();
    }
  }
  fail(reason) {
    if (this.closed) return;
    this.close(false);
    this.onFail(reason);
  }
  close(notify = true) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    if (notify && this.connected) {
      try {
        this.link.send('{"t":"leave"}');
      } catch {}
    }
    this.link?.close();
  }
}
