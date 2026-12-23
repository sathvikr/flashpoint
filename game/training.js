'use strict';

// Training changes the rate of the local clock only. Simulation, input
// buffering and hit pauses always advance by whole 1/60 second ticks.
const practice = {
  reset() {
    this.speed = 1;
    this.frozen = this.clean = false;
    this.dirty = true;
  },
  input(key) {
    const f = battle.p[0];
    switch (key) {
      case 'KeyG':
        this.speed = this.speed === 0.25 ? 1 : this.speed / 2;
        break;
      case 'Space':
        this.frozen = !this.frozen;
        break;
      case 'Period':
        this.frozen = true;
        carry = 0;
        tick();
        break;
      case 'KeyH':
        this.clean = !this.clean;
        break;
      case 'KeyV':
        battle.reset();
        battle.intro = 0;
        if (battle.finiteTraining) battle.p[0].energy = 50;
        clearControls();
        carry = 0;
        break;
      case 'KeyR':
        battle.finiteTraining = !battle.finiteTraining;
        (f.veil || f).energy = battle.finiteTraining ? 50 : 100;
        break;
      case 'KeyC': {
        const dummy = battle.p[1];
        if (dummy.id !== 1) return false;
        battle.instinctCounter = !battle.instinctCounter;
        if (!battle.instinctCounter) dummy.instinctHits = 0;
        break;
      }
      case 'KeyT':
        battle.requestShot();
        break;
      default:
        return false;
    }
    this.dirty = true;
    return true;
  },
  draw() {
    if (!battle.cut && !battle.impactSide) {
      const meter = meterName(battle.p[0].id);
      const controls = [
        ['KeyT', pads.active[0] ? 'VIEW' : 'T', 'Dummy shot'],
        ['KeyR', 'R', (battle.finiteTraining ? 'Normal ' : 'Unlimited ') + meter],
        ['KeyV', 'V', 'Reset'],
        ['KeyG', 'G', this.speed + '×'],
        ['Space', 'SPACE', this.frozen ? 'Resume' : 'Freeze'],
        ['Period', '.', 'Step'],
        ['KeyH', 'H', 'Hide HUD'],
      ];
      if (battle.p[1].id === 1) {
        const limit = battle.instinctLimit(battle.p[1]);
        controls.push(['KeyC', 'C', battle.instinctCounter ? 'Counter ' + limit : 'Counter off']);
      }
      const row = 682;
      let x = 42;
      rect(0, 625, 1280, 95, shade(0, 625, 0, 720, ['#04091600', '#02071a70', '#010619ce']));
      for (const [code, key, label] of controls) {
        const active = (code === 'Space' && this.frozen) || (code === 'KeyG' && this.speed !== 1);
        const width = key.length === 1 ? 24 : 64;
        poly(
          active ? gold : paper,
          x - 1,
          row - 11,
          x + width + 3,
          row - 11,
          x + width - 1,
          row + 11,
          x - 5,
          row + 11,
        );
        txt(key, x + width * 0.5 - 1, row + 0.25, 14, black, 'center', plain);
        txt(label, x + width + 11, row, 16, active ? gold : paper, 'left', plain, 3);
        const advance = width + label.length * 8.13 + 50;
        region(x - 9, row - 22, advance - 9, 44, -1, () => this.input(code));
        x += advance;
      }
    }
    if (this.frozen || this.speed !== 1) this.timeline();
  },
  timeline() {
    const actor = battle.p[0];
    const mode = actor.mode;
    const timeMove = actor.id === 1 && battle.timeKit;
    const playback = timeMove && battle.rewind;
    const move = mode === 'grab' ? [GRAB_CONTACT, GRAB_CONTACT, GRAB_END] :
      timeMove && mode === 'fan' ? [PRISM_SPAWN, PRISM_SPAWN, actor.move[2]] : actor.move;
    const caught = mode === 'caught' || mode === 'throw';
    const frames =
      playback?.duration ?? move?.[2] ??
      (caught
        ? THROW_TICKS
        : mode === 'tired'
          ? TIRED_TICKS
          : mode === 'guardDash'
            ? battle.arcDash
              ? ARC_TICKS
              : GUARD_DASH_TICKS
            : 0);
    const action = timeMove
      ? { fan: 'Prism Cage', step: 'Reprise', nova: 'Do-Over' }[mode]
      : actor.id === 5 &&
      {
        fan: 'Limbo',
        step: 'Shift',
        repulse: 'Almighty Push',
        shot: 'Truth-Seeking Orb',
        super: 'Destroyer Flame',
        barrage: battle.sixPaths ? 'Susanoo Cleave' : 'Limbo Assault',
        nova: battle.sixPaths ? 'Triple Heavenfall' : 'Heavenfall',
      }[mode];
    const head = actor.chakraRush
      ? actor.chakraRush > 0
        ? 'homing dash'
        : 'retreat'
      : mode === 'chain'
        ? actor.route + ' chain'
        : mode === 'guardDash'
          ? 'guard dash'
          : action || mode;
    let phase = 'Free movement';
    if (actor.phaseTicks) phase = 'Kamui  /  no contact';
    else if (battle.cut) phase = 'Windup';
    else if (battle.stop) phase = 'Hit stop';
    else if (playback) phase = 'Rewinding';
    else if (timeMove && mode === 'fan' && battle.prism) phase = 'Cage active';
    else if (mode === 'tired') phase = 'Recovery';
    else if (mode === 'guardDash') phase = 'Guarded';
    else if (actor.chakraRush) phase = '10 ' + meterName(actor.id);
    else if (caught) phase = 'Grab connected';
    else if (actor.meteors) {
      if (actor.t < move[0]) phase = 'Startup';
      else if (actor.t <= move[1]) phase = 'Impact ' + (actor.slice + 1) + '/3';
      else phase = actor.slice < 2 ? 'Falling' : 'Recovery';
    } else if (move) {
      if (actor.connected) phase = 'Connected';
      else if (actor.t < (mode === 'grab' ? GRAB_CONTACT : actor.contactTick)) phase = 'Startup';
      else phase = actor.t > move[1] ? 'Recovery' : 'Active';
    }
    c.save();
    c.translate(46, 572);
    brush(-43, -26, 316, 71, '#060b1deb', 61);
    brush(-42, -26, 180, 3, gold, 42);
    txt(this.frozen ? 'HOLD' : 'SLOW', -13, -4, 16, gold, 'left', display, 2, 0.1);
    txt(head.toUpperCase(), 51, -4, head.length > 15 ? 15 : 18, paper, 'left', display, 2, 0.1);
    txt('F ' + battle.time, 242, -4, 16, '#c9e6ff', 'right', plain, 2);
    if (frames) {
      rect(-13, 14, 147, 6, '#4e587a');
      const w = 147 / frames;
      if (move && !playback) {
        for (const strike of actor.meteors ? meteorMoves : [move])
          rect(-13 + strike[0] * w, 14, (strike[1] - strike[0] + 1) * w, 6, '#ffad35');
      }
      rect(-13 + Math.min(actor.t, frames) * w, 11, 2.5, 13, paper);
      txt(actor.t + ' / ' + frames, 147, 17, 14, paper, 'left', plain, 2);
    }
    txt(phase, -13, frames ? 33 : 21, 13, '#98efff', 'left', plain, 2);
    c.restore();
  },
};
practice.reset();
