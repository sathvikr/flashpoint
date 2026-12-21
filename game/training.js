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
        // Cycle the two counter timings and a passive dummy for long routes.
        const down = battle.instinctCounter && !battle.dummyInstinctDown;
        battle.instinctCounter = !battle.dummyInstinctDown;
        battle.dummyInstinctDown = dummy.instinctDown = down;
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
      const meter = battle.p[0].id === 3 ? 'Chakra' : 'Ki';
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
        const timing = !battle.instinctCounter ? 'off' : battle.dummyInstinctDown ? '3' : '5';
        controls.push(['KeyC', 'C', 'Counter ' + timing]);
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
    const move = actor.move;
    const frames = move?.[2];
    const head = actor.mode === 'chain' ? actor.route + ' chain' : actor.mode;
    const phase = battle.cut
      ? 'Windup'
      : battle.stop
        ? 'Hit stop'
        : !move
          ? ''
          : actor.connected
            ? 'Connected'
            : actor.t < actor.contactTick
              ? 'Startup'
              : actor.t > move[1]
                ? 'Recovery'
                : 'Active';
    c.save();
    c.translate(46, 572);
    brush(-43, -26, 316, 71, '#060b1deb', 61);
    brush(-42, -26, 180, 3, gold, 42);
    txt(this.frozen ? 'HOLD' : 'SLOW', -13, -4, 16, gold, 'left', display, 2, 0.1);
    txt(head.toUpperCase(), 51, -4, 18, paper, 'left', display, 2, 0.1);
    txt('F ' + battle.time, 242, -4, 16, '#c9e6ff', 'right', plain, 2);
    if (frames) {
      rect(-13, 14, 147, 6, '#4e587a');
      const w = 147 / frames;
      rect(-13 + move[0] * w, 14, (move[1] - move[0] + 1) * w, 6, '#ffad35');
      rect(-13 + Math.min(actor.t, frames) * w, 11, 2.5, 13, paper);
      txt(actor.t + ' / ' + frames, 147, 17, 14, paper, 'left', plain, 2);
    }
    txt(phase || 'Free movement', -13, frames ? 33 : 21, 13, '#98efff', 'left', plain, 2);
    c.restore();
  },
};
practice.reset();
