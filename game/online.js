'use strict';

// Nothing connects until Create Room or Join Room. The optional direct
// path exchanges WebRTC descriptions privately with a trusted friend.
const Online = (() => {
  const server = 'wss://flashpoint-rooms-production.up.railway.app/v1';
  let session,
    state,
    invitation,
    typed,
    message,
    until,
    leaving,
    waiting = 0;
  let direct = false;
  function show(next) {
    state = next;
    typed = '';
    message = '';
    leaving = false;
    openScreen('online');
  }
  function enter() {
    kind = 3;
    show('home');
  }
  function leave() {
    session?.close();
    session = null;
    invitation = '';
    Sound.music('menu');
    show('home');
  }
  function back() {
    if (screenName === 'fight') {
      leaving = !leaving;
      clearControls();
      return;
    }
    if (state === 'home') openScreen('main', 2);
    else leave();
  }
  function info(s) {
    message = s;
    until = t + 165;
  }
  function connect(seat, code) {
    session?.close();
    show('connecting');
    session = new DuelSession({
      seat,
      fighter: choice,
      server: direct ? null : server,
      onStatus(next, value) {
        invitation = value || '';
        show(next);
        if (next === 'ready') Sound.play('select');
      },
      onGame(game) {
        choice = game.p[seat].id;
        battle = game;
        leaving = false;
        waiting = 0;
        state = 'live';
        openScreen('fight');
        Sound.music('battle');
      },
      onEnd() {
        show('results');
        Sound.music('menu');
      },
      onFail(why) {
        Sound.music('menu');
        show('error');
        message = why;
      },
    });
    session.connect(code);
  }
  function copyText() {
    return screenName === 'online' && state === 'invite' ? invitation : '';
  }
  function copied() {
    info(
      direct
        ? session.seat
          ? 'Reply copied. Send it back to your host.'
          : 'Invite copied. Paste the reply here.'
        : 'Room code copied.',
    );
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(copyText());
      copied();
    } catch {
      info('Use Command-C to copy.');
    }
  }
  function paste(text) {
    if (screenName !== 'online' || typeof text !== 'string' || text.length > 65536) return;
    const s = text.replace(/\s+/g, '');
    if (state === 'join' && !direct) {
      if (!/^[A-Z2-9]{6}$/i.test(s)) return info('Paste the six characters from your friend.');
      typed = s.toUpperCase();
      message = '';
    } else if (direct && state === 'join') {
      if (!s.startsWith('FP1-H-')) return info('Paste the invite from the host.');
      connect(1, s);
    } else if (direct && state === 'invite' && !session.seat) {
      if (!s.startsWith('FP1-J-')) return info('Paste your friend’s reply.');
      show('connecting');
      session.accept(s);
    }
  }
  async function read() {
    try {
      paste(await navigator.clipboard.readText());
    } catch {
      info('Use Command-V to paste.');
    }
  }
  function change(dir) {
    if (state === 'home') choice = nextFighter(choice, dir);
    else if (state === 'ready' && session.seat && !session.localReady) {
      session.rival = nextFighter(session.rival, dir, session.fighter, session.fighterCount);
    } else return;
    Sound.play('move');
  }
  function confirmChoice() {
    Sound.play('select');
    if (state === 'home') {
      if (slot === 0) connect(0);
      else show('join');
    } else if (state === 'join') {
      if (!direct && typed.length === 6) connect(1, typed);
      else if (direct) read();
      else info('Enter all six characters.');
    } else if (state === 'invite') copy();
    else if (state === 'ready' || state === 'results') session.ready();
    else if (state === 'error') leave();
  }
  function toggle() {
    direct = !direct;
    Sound.play('move');
    show('home');
  }
  function inputKey(k) {
    if (k === 'Escape') return back();
    if (state === 'join' && !direct) {
      if (k === 'Backspace') typed = typed.slice(0, -1);
      else if (/^(Key[A-HJ-NP-Z]|Digit[2-9])$/.test(k) && typed.length < 6) {
        typed += k.slice(-1);
        message = '';
        Sound.play('move');
      } else if (k === 'Enter' || k === 'Space') confirmChoice();
      return;
    }
    if (k === 'KeyN') return toggleMute();
    if (['Enter', 'Space', 'KeyJ'].includes(k)) return confirmChoice();
    if (state === 'home') {
      if (k === 'Tab') return toggle();
      if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(k)) {
        slot = 1 - slot;
        Sound.play('move');
        return;
      }
    }
    if (['ArrowLeft', 'KeyA'].includes(k)) change(-1);
    if (['ArrowRight', 'KeyD'].includes(k)) change(1);
    if (state === 'invite' && direct && !session.seat && k === 'KeyV') read();
  }
  function action(label, fn = confirmChoice) {
    const prev = slot;
    slot = 0;
    menuList(91, 486, [label], 407, 56);
    regions.at(-1).fn = fn;
    slot = prev;
  }
  const line = (s, y, n = 20, col = paper) => txt(s, 72, y, n, col, 'left', plain, 2);
  const heading = (s, y = 208, n = 36, col = paper) =>
    txt(s, 71, y, n, col, 'left', brushTitle, 5, 0.03);
  function draw() {
    const ready = state === 'ready',
      result = state === 'results',
      canPick = ready && session.seat && !session.localReady;
    const id = ready || result ? (session.seat ? session.rival : session.fighter) : choice;
    Setup.online(id, state === 'home' || canPick, canPick ? session.fighter : -1,
      canPick ? session.fighterCount : names.length, (pick) => {
        if (state === 'home') choice = pick;
        else if (canPick) session.rival = pick;
        Sound.play('move');
      });
    heading('Online Versus', 84, 49);
    const help = [];
    if (state === 'home') {
      heading(direct ? 'Direct Invite' : 'Private Room', 210, 34, gold);
      line(
        direct ? 'Exchange an invite and a reply.' : 'Share a six-character code with a friend.',
        269,
      );
      line(
        direct
          ? 'Only share network details with someone you trust.'
          : 'Choose a fighter before hosting.',
        303,
        17,
        '#bdd4f3',
      );
      menuList(
        91,
        392,
        direct ? ['Create Invite', 'Join by Invite'] : ['Create Room', 'Join Room'],
        379,
        63,
      );
      line('YOU     /     ' + names[id].toUpperCase(), 544, 18, colors[id]);
      help.push(
        ['← →', 'Fighter'],
        ['↑↓', 'Select'],
        ['Enter', 'Confirm', confirmChoice],
        ['Tab', direct ? 'Room codes' : 'Direct invite', toggle],
      );
    } else if (state === 'connecting') {
      heading('Connecting' + '.'.repeat(1 + (Math.floor(t / 21) % 3)), 298, 37, gold);
      line('Preparing your match.', 367);
    } else if (state === 'invite' && !direct) {
      heading('Room Code', 220, 33, gold);
      txt(invitation.split('').join(' '), 71, 302, 60, paper, 'left', display, 5, 0.05);
      line('Send this code to your friend.', 376);
      line('Waiting for a rival' + '.'.repeat(1 + (Math.floor(t / 21) % 3)), 412, 19, '#aedffa');
      action('Copy Code', copy);
      help.push(['⌘C', 'Copy', copy]);
    } else if (state === 'join' && !direct) {
      heading('Join Room', 210, 37, gold);
      line('Enter the six-character code.', 265);
      for (let i = 0; i < 6; i++) {
        const x = 72 + i * 69;
        brush(x, 357, 55, 5, i === typed.length ? gold : '#a9b8d2');
        txt(typed[i] || '', x + 26, 327, 42, paper, 'center', display, 3);
      }
      action('Join Room');
      help.push(['⌘V', 'Paste', read], ['Enter', 'Join', confirmChoice]);
    } else if (state === 'join') {
      heading('Direct Invite', 220, 37, gold);
      line('Paste your friend’s full invite.', 296);
      line('You’ll get a reply to send back.', 333, 18, '#bdd4f3');
      action('Paste Invite', read);
      help.push(['⌘V', 'Paste', read]);
    } else if (state === 'invite') {
      heading(session.seat ? 'Send Reply' : 'Your Invite', 219, 36, gold);
      line(
        session.seat
          ? 'Copy the reply and send it to the host.'
          : 'Copy the invite and send it to a friend.',
        287,
      );
      line(
        session.seat
          ? 'Stay here until they paste your reply.'
          : 'Paste their reply here to connect.',
        322,
        18,
        '#bdd4f3',
      );
      line('Direct invites expire in three minutes.', 374, 16, '#bdd4f3');
      action(session.seat ? 'Copy Reply' : 'Copy Invite', copy);
      help.push(['⌘C', 'Copy', copy]);
      if (!session.seat) help.push(['⌘V', 'Paste reply', read]);
    } else if (ready || result) {
      heading(
        result ? (battle.win === session.seat ? 'Victory' : 'Defeat') : 'Rival Connected',
        212,
        37,
        gold,
      );
      const theirId = session.seat ? session.fighter : session.rival;
      line('YOU     /     ' + names[id].toUpperCase(), 279, 20, colors[id]);
      line(
        'RIVAL   /     ' +
          (!session.seat && !session.remoteReady && ready
            ? 'CHOOSING'
            : names[theirId].toUpperCase()),
        319,
      );
      if (result)
        line(
          'Rounds won     ' + battle.score[session.seat] + '  –  ' + battle.score[1 - session.seat],
          363,
        );
      else if (canPick) line('Choose your fighter with ← and →.', 365, 18, '#bdd4f3');
      const itachi = id === 3 || theirId === 3;
      let rule;
      if (session.limboFallback) {
        rule = names[5] + ' unavailable.';
      } else if (session.phaseFallback) {
        rule = names[4] + ' unavailable.';
      } else if (session.phaseKit && !session.phaseOnHit && (id === 4 || theirId === 4)) {
        rule = 'Use S+U to escape a combo.';
      } else if (itachi && (!session.revealCast || !session.illusoryDouble)) {
        rule = 'Release E before W+I.';
        if (!session.rinneganBreak && (id === 2 || theirId === 2)) rule = 'No Rinnegan escape.';
        else if (!session.duelUpdate) rule = 'Itachi’s double stays still.';
        else if (!session.illusoryDouble) rule = 'Itachi’s double deals real damage.';
      } else if (!session.phaseKit) {
        rule = names[4] + ' unavailable.';
      } else if (!session.mirrorUpdate) {
        rule = itachi ? 'W+U still uses False Pause.' : 'Stand still to charge.';
      } else if (!session.kamuiUpdate && (id === 4 || theirId === 4)) {
        rule = '8s Kamui and 0.7s escape.';
      } else if (!session.smartRaijin && (id === 0 || theirId === 0)) {
        rule = 'Minato’s blade warp uses random targeting.';
      } else if (!session.raijinRoutes && (id === 0 || theirId === 0)) {
        rule = 'W+I and W+L need a mark. No kunai Rasengan.';
      } else if (!session.forestLine && (id === 4 || theirId === 4)) {
        rule = 'Obito’s S+I only hits at short range.';
      } else if (!session.flashDance && (id === 0 || theirId === 0)) {
        rule = 'Minato’s W+I costs 50 Chakra and cannot be held.';
      } else if (!session.guardKit) {
        rule = 'Classic guard, no throws or fatigue.';
      } else if (!session.escapeKit && (id === 0 || theirId === 0)) {
        rule = 'Older Flash Dance and S+U targeting.';
      } else if (!session.arcDash && [0, 2].some((f) => id === f || theirId === f)) {
        rule = 'Short, straight guard dashes.';
      } else if (!session.flashPriority && (id === 0 || theirId === 0)) {
        rule = 'Minato’s W+I can lose attack clashes.';
      } else if (!session.balance318) {
        rule = 'Earlier damage and energy costs.';
      } else if (!session.limboKit) {
        rule = names[5] + ' unavailable.';
      } else if (!session.limboFour && (id === 5 || theirId === 5)) {
        rule = 'Two shadows. Madara fires a narrow fireball.';
      } else if (!session.limboCombat && (id === 5 || theirId === 5)) {
        rule = 'Shadows only jab. Madara fires a narrow fireball.';
      } else if (!session.limboHalfDamage && (id === 5 || theirId === 5)) {
        rule = 'Limbo hits deal 1 HP. Madara fires a narrow fireball.';
      } else if (!session.majesticWave && (id === 5 || theirId === 5)) {
        rule = 'Madara fires a narrow fireball.';
      } else if (!session.stablePhysics) {
        rule = 'Legacy movement and Limbo targeting.';
      } else if (!session.limboPressure && (id === 5 || theirId === 5)) {
        rule = 'Older shadow pursuit. S+U requires Limbo.';
      } else if (!session.chakraDash) {
        rule = 'No homing dash or charged retreat. Push takes 4s.';
      } else if (!session.zigzagRetreat) {
        rule = 'Short, straight charged retreat. No double-tap aura.';
      } else if (!session.sixPaths) {
        rule = 'Earlier grabs, Limbo Assault and one meteor.';
      } else if (!session.comboDash) {
        rule = 'Dash with M, M, K. No combo restart.';
      } else if (!session.doubleCharge && itachi) {
        rule = 'Itachi’s double pursues at any distance. No Chakra gain.';
      } else if (!session.stormKit) {
        rule = id === 2 || theirId === 2
          ? 'Sasuke uses Chidori, Barrage and Genjutsu. Combos require hits.'
          : 'Combos require a hit or block to continue.';
      } else if (!session.specialTiers) {
        rule = 'I, W+I and S+I use the earlier Chakra and Ki costs.';
      } else if (!session.spatialKit && [id, theirId].some((f) => f === 1 || f === 2)) {
        rule = 'Earlier staff throw and wide Inferno Fireball.';
      } else if (!session.instantBarrier && (id === 1 || theirId === 1)) {
        rule = 'Angel Barrier stops one hit and recharges in 6s.';
      } else if (!session.fullBarrier && (id === 1 || theirId === 1)) {
        rule = 'Angel Barrier stops one hit. Recast immediately.';
      } else if (!session.chronos && (id === 1 || theirId === 1)) {
        rule = 'Whis uses Angel Barrier and the earlier staff combos.';
      } else if (!session.foldKit && (id === 1 || theirId === 1)) {
        rule = 'Whis warps himself and recalls rivals instantly.';
      } else if (!session.prismKit && (id === 1 || theirId === 1)) {
        rule = 'Earlier staff routes. Prism Cage blocks movement only.';
      } else if (!session.finaleKit) {
        rule = 'Finisher cutscenes are off for this match.';
      } else if (!session.longStamina) {
        rule = 'Fighters tire after shorter combos.';
      }
      if (rule) {
        line('Older rules  /  ' + rule, 405, 18, gold);
        line('Update both Macs for the latest roster and rules.', 431, 16, '#bdd4f3');
      }
      if (session.localReady) heading('Waiting for rival…', 486, 31);
      else action(result ? 'Rematch' : 'Ready');
      line(
        (session.remoteReady ? 'Rival ready' : 'Connected') +
          (session.latency == null ? '' : '   /   ' + session.latency + ' ms'),
        553,
        17,
        '#9ff3ea',
      );
      if (canPick) help.push(['← →', 'Fighter']);
      if (!session.localReady) help.push(['Enter', result ? 'Rematch' : 'Ready', confirmChoice]);
    } else if (state === 'error') {
      heading('Match Closed', 221, 35, gold);
      let row = '',
        y = 293;
      for (const word of String(message).split(' ')) {
        if (row.length + word.length > 42) {
          line(row, y, 18);
          y += 28;
          row = '';
        }
        row += word + ' ';
      }
      line(row, y, 18);
      action('Back to Lobby', leave);
    }
    if (state !== 'error' && message && until > t) line(message, 594, 17, '#ffe179');
    help.push(['Esc', state === 'home' ? 'Main menu' : ready || result ? 'Leave' : 'Back', back]);
    Setup.prompt(help);
  }
  function kamuiHint(local, pad) {
    if (battle.kamuiUpdate && (battle.realm || local.riftEscape)) {
      return pad
        ? `LB  Fast charge     ${battle.realm ? '↑+Y' : '↓+X'}  Return`
        : `M  Fast charge     ${battle.realm ? 'W+I' : 'S+U'}  Return`;
    }
    const solo = battle.kamuiUpdate ? 'Solo / Return' : 'Escape';
    return pad
      ? `RT  Phase     B  Strike     ↑+X  Warp     ↓+X  ${solo}     ↑+Y  Absorb / Return`
      : `E  Phase     J  Strike     W+U  Warp     S+U  ${solo}     W+I  Absorb / Return`;
  }
  function controlHint(local, pad) {
    if (local.id === 5) {
      const escape = battle.limboPressure && !local.limbo.length ? 'Push on hit' : 'Shift';
      return pad
        ? `↑+X  Limbo     ↓+X  ${escape}     Y  Flame     ↑+Y  ${battle.sixPaths ? 'Cleave' : 'Assault'}     ↓+Y  Heavenfall     LB  Charge`
        : `W+U  Limbo     S+U  ${escape}     I  Flame     W+I  ${battle.sixPaths ? 'Cleave' : 'Assault'}     S+I  Heavenfall     M  Charge`;
    }
    if (local.id === 4) return kamuiHint(local, pad);
    if (local.id === 3 && battle.mirrorUpdate)
      return pad
        ? 'RT  Double     ↑+X  Mirror     ↑+RB  Spread     ↓+X  Crows     ↑+Y  Tsukuyomi     LB  Charge'
        : 'E  Double     W+U  Mirror     W+O  Spread     S+U  Crows     W+I  Tsukuyomi     M  Charge';
    return pad
      ? 'Stick  Move    RT  Defend    LB  Charge    B  Attack    A  Jump    LT  Dash    X  Technique    Y  Special    RB  Assist'
      : 'W / S  Approach / Retreat     A / D  Circle     E  Defend     M  Charge     J K L   U I O';
  }
  function hud() {
    if (!session?.playing) return;
    const pad = pads.active[0];
    if (leaving) {
      brush(300, 560, 690, 70, '#05081cf2');
      txt(
        pad
          ? 'Leave match?   A  /  Leave     B  /  Keep fighting'
          : 'Leave match?   Enter  /  Leave     Esc  /  Keep fighting',
        640,
        593,
        23,
        paper,
        'center',
        plain,
      );
      region(425, 563, 243, 60, -1, leave);
      region(670, 563, 238, 60, -1, back);
    }
    if (waiting > 12) {
      brush(392, 485, 495, 52, '#080c23ee');
      txt('Waiting for connection…', 640, 510, 27, gold, 'center', display, 4);
    }
    if (battle.cut) return;
    if (!leaving && battle.time < 357 && !battle.ending) {
      const local = battle.p[session.seat];
      txt(controlHint(local, pad), 640, 678, 17, paper, 'center', plain, 4);
    }
    const ping = session.latency;
    brush(20, 656, 166, 39, '#060a20df');
    for (let i = 0; i < 4; i++)
      rect(
        39 + i * 6,
        684 - 4 * (i + 1),
        4,
        (i + 1) * 4,
        ping == null || ping < 155 - 32 * i ? '#74ebda' : '#575778',
      );
    txt(ping == null ? 'ONLINE' : ping + ' ms', 107, 677, 17, paper, 'center', plain);
    txt(pad ? 'Menu  /  Leave' : 'Esc  /  Leave', 1207, 678, 16, paper, 'center', plain, 3);
    region(1135, 652, 145, 54, -1, back);
  }
  function tick(read) {
    if (!session?.playing) return;
    session.tick(() =>
      leaving ? { dir: 0, depth: 0, guard: false, charge: false, walk: true, press: '' } : read(),
    );
    waiting = session?.match?.stalled ? waiting + 1 : 0;
  }
  return {
    enter,
    back,
    leave,
    paste,
    copyText,
    copied,
    draw,
    tick,
    hud,
    input: inputKey,
    get state() {
      return state;
    },
    get session() {
      return session;
    },
    get leaving() {
      return leaving;
    },
  };
})();
