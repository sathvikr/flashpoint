// Injected only when launched with --smoke-test. Drive the existing input
// handlers and verify real WebGL output. The normal game loop owns timing.
(() => {
  const report = (s) => webkit.messageHandlers.flashpointSmoke.postMessage(s);
  report('Starting test, document ' + document.visibilityState);
  document.addEventListener('visibilitychange', () =>
    report('Document ' + document.visibilityState),
  );
  // Inspect the final scene before WebKit presents and clears the buffer.
  // Geometry counters alone cannot tell a lit image from a failed final pass.
  const checked = new Set();
  function probe(renderer) {
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      render.call(this, scene, camera);
      const gl = this.getContext();
      const w = gl.drawingBufferWidth;
      if (this.getRenderTarget() || checked.has(w)) return;
      if (!camera.isOrthographicCamera) {
        report('FAIL missing final colour pass');
        return;
      }
      const row = new Uint8Array(w * 4);
      gl.readPixels(0, gl.drawingBufferHeight >> 1, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      let darkest = 765,
        brightest = 0;
      for (let i = 0; i < row.length; i += 4) {
        const value = row[i] + row[i + 1] + row[i + 2];
        darkest = Math.min(darkest, value);
        brightest = Math.max(brightest, value);
      }
      if (brightest - darkest < 90 || gl.getError() !== gl.NO_ERROR) {
        report('FAIL empty frame or WebGL error at width ' + w);
        return;
      }
      checked.add(w);
    };
  }
  const key = (code, down) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }),
    );
  const tap = (k) => {
    key(k, true);
    key(k, false);
  };
  const intervals = [];
  let prior;
  function timing() {
    const ordered = intervals.slice().sort((a, b) => a - b);
    const duration = (p) => ordered[Math.ceil(ordered.length * p) - 1].toFixed(1);
    const late = ordered.filter((ms) => ms > 25).length;
    return (
      ` Frame intervals in ms, median ${duration(0.5)}, p95 ${duration(0.95)}, ` +
      `max ${duration(1)}. Over 25 ms ${late}/${ordered.length}.`
    );
  }
  function finishSelection(inspect = false) {
    if (inspect) {
      tap('ArrowDown');
      tap('KeyX');
      tap('ArrowDown');
      Setup.select();
      tap('Escape');
      tap('ArrowUp');
      if (choice !== 0 || rival !== 1 || slot !== 0) throw Error('Roster navigation failed');
    }
    tap('Enter');
    if (slot !== 1 || screenName !== 'select') throw Error('First seal failed');
    if (inspect) {
      for (let i = 0; i < 20; i++) tick();
      Setup.select();
      const { renderer, rigs } = Stage.view;
      if (!rigs[choice].root.visible || !rigs[rival].root.visible || renderer.getContext().getError())
        throw Error('Two-fighter preview failed');
    }
    tap('Enter');
    if (inspect) {
      for (let i = 0; i < 60; i++) tick();
    } else tap('Enter');
    if (screenName !== 'stage') throw Error('Stage select failed');
    if (inspect) {
      tap('ArrowRight');
      Setup.stage();
      if (arenaIndex !== 1) throw Error('Fire Court selection failed');
      tap('ArrowLeft');
    }
    tap('Enter');
    if (screenName !== 'versus') throw Error('Missing matchup screen');
    if (inspect) {
      for (let i = 0; i < 55; i++) tick();
      Setup.versus();
      if (Stage.view.renderer.getContext().getError()) throw Error('VS rendering failed');
      report('Verified dual rigs, move list, both locks, stage selection and VS.');
    }
    tap('Enter');
  }
  function checkTraining() {
    tap('Space');
    if (!practice.frozen) throw Error('Training freeze failed');
    const start = battle.time;
    tap('Period');
    if (!practice.frozen || battle.time !== start + 1) throw Error('Frame step failed');
    for (const speed of [0.5, 0.25, 1]) {
      tap('KeyG');
      if (practice.speed !== speed) throw Error('Training speed ' + speed + ' unavailable');
    }
    tap('KeyH');
    if (!practice.clean) throw Error('HUD still on');
    tap('KeyH');
    tap('KeyR');
    tap('KeyV');
    if (battle.time || battle.intro || !battle.finiteTraining || battle.p[0].energy !== 50)
      throw Error('Training reset lost its settings');
    tap('Space');
    if (practice.frozen || practice.clean) throw Error('Training did not resume');
    begin();
    report('Verified training controls, freeze, step, HUD, reset and time scale.');
  }
  let first,
    roundStart,
    roundFrames,
    width = 2560,
    frames = 0,
    turned = false,
    moved = false,
    palm = false,
    initiated = false,
    warps = 0,
    flashed = false,
    lastWarp,
    destinations,
    savedHP,
    afterReprise,
    caster,
    past,
    barrage = false,
    peak = 0,
    stage = 0,
    confirmed = 0,
    sideStart,
    sideRight;
  // In a mixed room the stationary double still takes the original seal and
  // Rasengan Drop. Check both views at wind-up, impact and recovery.
  function checkRasengan() {
    const duel = new Battle(3, 3, 1, true, 0);
    duel.duelUpdate = false;
    duel.intro = 0;
    duel.localSeat = 0;
    duel.netSeed = 94;
    const [itachi, minato] = duel.p;
    itachi.x = -68;
    minato.x = 68;
    for (let frame = 0; frame < 125; frame++) {
      duel.tick([
        { walk: true, guard: true, dir: 1, depth: 0 },
        { walk: true, dir: 0, depth: 0, press: frame === 0 ? 'shot' : frame === 34 ? 'nova' : '' },
      ]);
      if (![42, 92, 124].includes(frame)) continue;
      if (frame === 42 && !duel.cut) throw Error('Missing Rasengan wind-up');
      if (frame === 92 && (minato.t !== 20 || duel.fx.filter((e) => e.type === 'hit').length !== 2))
        throw Error('Missing Rasengan Drop burst');
      if (frame === 124 && (duel.stop || itachi.hp >= 100 || itachi.veil?.hp !== 100))
        throw Error('Failed to resume after hitting the double');
      for (const seat of [0, 1]) {
        duel.localSeat = seat;
        arena(duel, 0.5);
        const { rigs, renderer } = Stage.view;
        if (rigs.extra.root.visible !== !seat || renderer.getContext().getError())
          throw Error('Genjutsu visibility or render failure');
      }
    }
  }
  function checkAttackingDouble() {
    const duel = new Battle(3, 3, 1, true, 0);
    duel.intro = 0;
    duel.netSeed = 94;
    const [itachi, minato] = duel.p;
    const start = itachi.x;
    const hold = { walk: true, guard: true, dir: 0, depth: 1 };
    for (let t = 0; t < 75; t++) duel.tick([hold, { dir: 0 }]);
    if (
      itachi.mode !== 'charge' ||
      itachi.x !== start ||
      itachi.energy !== 70 ||
      itachi.veil?.energy !== 58.125 ||
      !(itachi.veil.x < start)
    )
      throw Error('The distant double failed to charge both meters independently');
    for (const seat of [0, 1]) {
      duel.localSeat = seat;
      arena(duel, 0.5);
      const { rigs, renderer } = Stage.view;
      if (rigs.extra.root.visible !== !seat || renderer.getContext().getError())
        throw Error('Charging double visibility or render failure');
    }
    let dashed = false;
    for (let frame = 0; frame < 180 && !minato.illusionDamage; frame++) {
      duel.tick([hold, { walk: true, dir: 0, depth: dashed ? 0 : -1 }]);
      if (itachi.mode === 'dash') dashed = true;
    }
    if (
      !dashed ||
      minato.hp !== 100 ||
      !(itachi.veil?.x < start) ||
      itachi.x <= start ||
      !minato.illusionDamage ||
      duelPerception(duel, minato).hp >= 100
    )
      throw Error('Itachi and the double did not move and attack independently');
    for (const seat of [0, 1]) {
      duel.localSeat = seat;
      arena(duel, 0.5);
      const { rigs, renderer } = Stage.view;
      if (
        !rigs[3].root.visible ||
        rigs.extra.root.visible !== !seat ||
        renderer.getContext().getError()
      )
        throw Error('Attacking double leaked the hidden body or failed to render');
    }
    const saved = itachi.veil.energy;
    for (let frame = 0; frame < 30 && itachi.veil; frame++) duel.tick([{ dir: 0 }, { dir: 0 }]);
    if (
      itachi.veil ||
      itachi.energy !== saved ||
      itachi.x >= start ||
      minato.hp !== 100 ||
      duelPerception(duel, minato).hp !== 100
    )
      throw Error('Revealing Itachi lost his position or left false damage on screen');
    report('Verified half-rate Chakra, dash on approach, hidden retreat and reveal.');
  }
  function checkRinnegan() {
    kind = 3;
    battle = new Battle(3, 2, 1, true, 3);
    battle.intro = 0;
    battle.netSeed = 119;
    battle.time = 210;
    openScreen('fight');
    const [sasuke, itachi] = battle.p;
    sasuke.x = sasuke.lastX = -300;
    itachi.x = itachi.lastX = 300;
    for (let t = 0; t < 180 && !sasuke.illusionDamage; t++)
      battle.tick([{ dir: 0 }, { walk: true, dir: 1, guard: true }]);
    if (!itachi.veil || !sasuke.illusionDamage || sasuke.hp !== 100)
      throw Error('Rinnegan lost the double or took lasting damage');
    for (const seat of [0, 1]) {
      battle.localSeat = seat;
      play();
      const { rigs, renderer } = Stage.view;
      if (
        !rigs[3].root.visible ||
        !rigs.extra.root.visible ||
        rigs[3].doubleRim.value !== 1 ||
        renderer.getContext().getError()
      )
        throw Error('Rinnegan lost one of the two bodies');
    }
    battle.reset();
    battle.time = 210;
    battle.intro = 0;
    const [target, caster] = battle.p;
    target.x = -66;
    caster.x = 66;
    caster.energy = 100;
    for (let i = 0; i < 20 && !battle.stop; i++)
      battle.tick([
        { dir: 0, press: i === 0 ? 'jab' : '' },
        { walk: true, dir: 0, guard: true },
      ]);
    if (!caster.veil || !battle.stop || caster.hp >= 100) throw Error('Sasuke missed the double');
    const chakra = caster.veil.energy;
    for (let i = 0; i < 35 && !target.tsuku; i++)
      battle.tick([
        { dir: 0 },
        { walk: true, dir: 0, guard: true, press: i === 0 ? 'barrage' : '' },
      ]);
    if (target.tsuku !== 180 || caster.veil || caster.energy !== chakra - 30 || caster.hp !== 100)
      throw Error('Tsukuyomi did not land from the real Itachi after a hit on the double');
    const beforeBreak = target.energy;
    for (const seat of [1, 0]) {
      battle.localSeat = seat;
      play();
      if (!!captiveView(battle) !== !seat) throw Error('Tsukuyomi appeared on the wrong screen');
    }
    tap('KeyQ');
    battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    play();
    if (
      target.tsuku ||
      target.stun ||
      target.hp !== 100 ||
      target.energy !== beforeBreak ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Q did not break Tsukuyomi cleanly');
    tap('KeyJ');
    battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    play();
    if (
      target.mode !== 'jab' ||
      !Stage.view.rigs[2].sword.matrixWorld.elements.every(Number.isFinite) ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Invalid blade after Q release');
    report('Verified both Itachis, illusory hits, private Tsukuyomi, Q escape and sword strike.');
  }
  function checkRaijin() {
    kind = 3;
    clearControls();
    battle = new Battle(3, 0, 1, true, 2);
    battle.localSeat = battle.intro = 0;
    battle.time = 240;
    battle.netSeed = 310;
    openScreen('fight');
    const [minato, rival] = battle.p;
    minato.x = minato.lastX = -280;
    rival.x = rival.lastX = 180;
    for (const [x, z] of [
      [-1300, 0],
      [285, -90],
      [53, 0],
    ])
      battle.plant({ owner: minato, x, z });
    key('KeyE', true);
    const [escape, attack] = battle.anchors;
    play();
    if (kunaiPreview(battle) !== escape) throw Error('Raijin failed to choose the farthest blade');
    battle.localSeat = 1;
    if (kunaiPreview(battle)) throw Error('Raijin marker leaked to rival');
    battle.localSeat = 0;
    minato.set('hit');
    minato.stun = 9;
    play();
    if (kunaiPreview(battle) !== escape) throw Error('Raijin preview did not switch to escape');
    key('KeyS', true);
    tap('KeyU');
    key('KeyS', false);
    battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    key('KeyE', false);
    play();
    if (
      minato.stun ||
      minato.x !== escape.x ||
      battle.anchors.includes(escape) ||
      !battle.anchors.includes(attack) ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Raijin missed its selected escape');
    report('Verified automatic farthest safe landing, private preview and escape under pressure.');
    clearControls();
    battle = new Battle(3, 0, 1, true, 2);
    battle.localSeat = battle.intro = 0;
    battle.time = 180;
    const [player, opponent] = battle.p;
    const step = () => battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    function escapeInput() {
      key('KeyS', true);
      tap('KeyU');
      key('KeyS', false);
      step();
    }
    escapeInput();
    const seal = player.groundSeal;
    if (!seal || seal.x !== player.x || battle.anchors.length) throw Error('No ground seal');
    for (let i = 0; i < 20; i++) step();
    player.x = opponent.x - 150;
    play();
    player.set('hit');
    player.stun = 12;
    battle.stop = 2;
    escapeInput();
    for (let i = 0; i < 4; i++) step();
    play();
    if (
      player.stun ||
      player.x !== seal.x ||
      player.groundSeal !== seal ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Missed seal return in hit pause');
    report('Verified ground seal placement and reusable hit-pause escape.');
    clearControls();
  }
  function checkRaijinRoutes() {
    kind = 3;
    for (const command of ['W+I', 'I', 'W+L']) {
      clearControls();
      battle = new Battle(3, 0, 1, true, 2);
      battle.localSeat = battle.intro = 0;
      battle.time = 210;
      // Exercise the previous room rules even on a current client.
      battle.flashDance = false;
      battle.specialTiers = false;
      battle.netSeed = 311;
      openScreen('fight');
      const [minato, rival] = battle.p;
      minato.x = minato.lastX = -400;
      rival.x = rival.lastX = 400;
      minato.energy = 100;
      for (const x of [520, -600, 165]) battle.plant({ owner: minato, x, z: 0 });
      if (command !== 'I') key('KeyW', true);
      tap(command === 'W+L' ? 'KeyL' : 'KeyI');
      key('KeyW', false);
      const hops = [];
      let swings = 0;
      for (let n = 0; n < 155; n++) {
        const t = minato.t;
        battle.tick([readControls(keys[0], 0), { dir: 0 }]);
        if (command === 'W+L') {
          if (minato.mode !== 'dash' || minato.hidden || !minato.cd || battle.anchors.length !== 3)
            throw Error('Unmarked W+L failed to dash');
          play();
          break;
        }
        if (minato.mode !== 'super') break;
        if (t !== 8 && minato.t === 8 && minato.hidden) {
          // Collision can separate the fighters on the same tick as the warp.
          const flash = battle.fx.find((e) => e.type === 'blink' && !e.t);
          if (!flash || Math.abs(minato.x - flash.toX) > 43) throw Error('Missing kunai flash');
          hops.push(flash.toX);
        }
        if (t !== 13 && minato.t === 13) {
          swings++;
          play();
        }
      }
      if (
        command !== 'W+L' &&
        (hops.join() !== (command === 'I' ? '520' : '-600,165,520') ||
          swings !== hops.length ||
          minato.energy !== 50 ||
          rival.hp >= 100 ||
          battle.anchors.length !== 3 - hops.length)
      )
        throw Error('Minato ' + command + ' failed at ' + hops.join());
      if (Stage.view.renderer.getContext().getError()) throw Error('Raijin rendering error');
    }
    report('Verified W+I at three planted kunai, nearest-blade I and unmarked W+L dash.');
    clearControls();
  }
  function checkFlashDance() {
    kind = 3;
    clearControls();
    battle = new Battle(3, 0, 1, true, 2);
    battle.localSeat = battle.intro = 0;
    battle.time = 235;
    battle.netSeed = 313;
    openScreen('fight');
    const [minato, rival] = battle.p;
    minato.x = minato.lastX = -400;
    rival.x = rival.lastX = 400;
    minato.energy = 100;
    const step = () => battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    key('KeyW', true);
    tap('KeyU');
    key('KeyW', false);
    for (let t = 0; t < 70; t++) step();
    if (battle.anchors.length !== 4) throw Error('Missing fan landings');
    const hp = rival.hp;
    // Leave a real gap between the target and even the closest fan landing.
    rival.x = 1000;
    key('KeyW', true);
    key('KeyI', true);
    let swings = 0, movieFrames = 0;
    for (let i = 0; i < 88 + 44; i++) {
      const before = rival.hp;
      step();
      if (battle.cut) throw Error('Unexpected cut in Flash Dance');
      if (battle.finale) {
        if (minato.slice !== 3 || battle.finale.age !== movieFrames++)
          throw Error('Flash Dance cut before the last blade');
        if (battle.finale.age === 22) play();
      }
      if (rival.hp < before) {
        if (
          !minato.dance.chasing ||
          before - rival.hp !== 3 ||
          minato.slice !== swings++ ||
          minato.energy !== 100 - 3 * swings
        )
          throw Error('Flash Dance timing or price');
        play();
      }
      if (minato.hidden && minato.t === 4) play();
    }
    key('KeyI', false);
    key('KeyW', false);
    play();
    if (
      swings !== 4 || movieFrames !== 44 ||
      rival.hp !== hp - 12 ||
      battle.anchors.length ||
      minato.dance ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Flash Dance failed');
    report('Verified W+U into held W+I, four slashes, 12 Chakra and 12 damage.');
    clearControls();
    battle = new Battle(3, 0, 1, true, 4);
    battle.localSeat = battle.intro = 0;
    battle.time = 240;
    battle.netSeed = 317;
    openScreen('fight');
    const [player, obito] = battle.p;
    player.x = player.lastX = -65;
    obito.x = obito.lastX = 65;
    obito.energy = 100;
    battle.plant({ id: 0, owner: player, x: player.x, z: 0 });
    key('KeyW', true);
    key('KeyI', true);
    for (let t = 0; t < 11; t++) {
      battle.tick([readControls(keys[0], 0), { walk: true, dir: 0, press: t ? '' : 'nova' }]);
      if (t === 0 && (player.mode !== 'dance' || obito.mode !== 'nova'))
        throw Error('Priority test did not start both attacks');
      if (t === 5 || t === 9) play();
    }
    key('KeyI', false);
    key('KeyW', false);
    if (player.hp !== 100 || obito.hp !== 97 || Stage.view.renderer.getContext().getError())
      throw Error('W+I traded with wood spikes');
    report('Verified Minato W+I beats a simultaneous Forest Eruption for 3 HP without trading.');
    clearControls();
  }
  function checkChakraDash() {
    kind = 3;
    for (const back of [false, true]) {
      clearControls();
      battle = new Battle(3, back ? 1 : 5, 1, true, 0);
      battle.intro = battle.localSeat = 0;
      battle.time = 210;
      battle.netSeed = 327;
      openScreen('fight');
      const [actor, rival] = battle.p;
      const tick = () => battle.tick([readControls(keys[0], 0), { dir: 0, walk: true }]);
      key('KeyD', true);
      key('KeyM', true);
      if (back) key('KeyS', true);
      play();
      tap('KeyK');
      tick();
      if (actor.mode !== 'dash' || actor.energy !== 40) throw Error('Charged dash input failed');
      for (const code of ['KeyM', 'KeyD', 'KeyS']) key(code, false);
      if (actor.chargeReady) throw Error('Launch left aura primed');
      let turns = 0,
        previous = 0;
      for (let i = 0; i < 50 && actor.mode === 'dash'; i++) {
        if (!(i % 3)) play();
        const lateral = actor.z - actor.lastZ;
        if (previous * lateral < 0) turns++;
        previous = lateral;
        tick();
      }
      if (back && (turns !== 4 || Math.abs(actor.x) < 1479))
        throw Error('Missed a zigzag turn or the back boundary');
      const distance = battle.distance(actor, rival);
      if (actor.mode !== 'idle' || !(back ? distance > 1800 : distance < 130))
        throw Error('Charged dash landed at ' + distance);
      if (Stage.view.renderer.getContext().getError()) throw Error('Charged dash rendering failed');
    }
    clearControls();
    tap('KeyM');
    battle.tick([readControls(keys[0], 0), {}]);
    if (battle.p[0].chargeReady) throw Error('Single tap primed the double aura');
    tap('KeyM');
    battle.tick([readControls(keys[0], 0), {}]);
    if (battle.p[0].chargeReady !== 1) throw Error('Missing double-tap aura');
    play();
    clearControls();
    report('Verified M+K, four M+S+K turns to the back wall and optional double-tap aura.');
  }
  function checkComboDash() {
    kind = 3;
    for (const escape of [false, true]) {
      clearControls();
      battle = new Battle(3, 4, 1, true, 0);
      battle.localSeat = battle.intro = 0;
      battle.time = 240;
      battle.netSeed = 329;
      openScreen('fight');
      const [actor, rival] = battle.p;
      actor.x = actor.lastX = -65;
      rival.x = rival.lastX = 65;
      if (escape) battle.anchors.push({ owner: rival, x: -1430, z: 920, born: 0, life: 900 });
      const step = (press = '') =>
        battle.tick([readControls(keys[0], 0), { walk: true, guard: !escape, press }]);
      for (let i = 0; i < 145 && !(actor.pressure >= 7); i++) {
        if (i % 10 === 0) tap('KeyJ');
        step();
      }
      if (actor.pressure !== 7) throw Error('Missing combo before M+K');
      play();
      const energy = actor.energy;
      key('KeyM', true);
      tap('KeyK');
      key('KeyM', false);
      step(escape ? 'groundWarp' : '');
      tap('KeyJ');
      let chased = false;
      for (let i = 0; i < 60 && !chased; i++) {
        step();
        if (actor.chakraRush && actor.t === 0) {
          if (actor.energy !== energy - 10 || actor.pressure) throw Error('Incorrect combo reset');
          if (escape && battle.distance(actor, rival) < 1500) throw Error('Missing kunai escape');
          play();
          chased = true;
        }
      }
      for (let i = 0; i < 50 && !actor.connected; i++) {
        step();
        if (i % 5 === 0) play();
      }
      if (
        !chased ||
        actor.mode !== 'jab' ||
        !actor.connected ||
        actor.pressure !== 1 ||
        Stage.view.renderer.getContext().getError()
      )
        throw Error('Failed to restart with J');
    }
    clearControls();
    report('Verified M+K into J after seven blocked strikes and across a kunai escape.');
  }
  function checkStaffAndPrism() {
    kind = 3;
    for (const direction of ['KeyW', 'KeyS', null]) {
      clearControls();
      battle = new Battle(3, 1, 1, true, 0);
      battle.intro = battle.localSeat = 0;
      battle.time = 240;
      battle.netSeed = 339;
      const [whis, rival] = battle.p;
      whis.x = whis.lastX = direction ? -65 : -415;
      rival.x = rival.lastX = -whis.x;
      whis.energy = 100;
      openScreen('fight');
      if (direction) key(direction, true);
      const seen = new Set();
      for (let i = 0; i < 268; i++) {
        if (direction && i < 104 && i % 13 === 0) tap('KeyJ');
        if (!direction && i === 0) {
          key('KeyW', true);
          tap('KeyU');
          key('KeyW', false);
        }
        if (!direction && i === 62) tap('KeyI');
        const shot = !direction && i === 27;
        battle.tick([readControls(keys[0], 0), { walk: true, press: shot ? 'shot' : '' }]);
        let sample;
        if (battle.staffRecall?.t === 7) sample = 'recall' + whis.stage;
        if (battle.finale?.age === 6) sample = 'closeup';
        if (battle.finale?.age === 22) sample = 'contact';
        if (!battle.finale && whis.combo === 11 && whis.t === 16) sample = 'finish';
        if (battle.fx.some((e) => e.blocked && e.t === 3)) sample = 'blocked';
        if (battle.fx.some((e) => e.type === 'prismPort' && e.t === 6)) sample = 'port';
        if (!sample || seen.has(sample)) continue;
        seen.add(sample);
        play();
        const { renderer, camera } = Stage.view;
        if (renderer.getContext().getError() || !camera.matrixWorld.elements.every(Number.isFinite))
          throw Error('Whis rendering failed during ' + sample);
      }
      if (direction) key(direction, false);
      const required = direction ? ['recall1', 'recall3', 'closeup', 'contact', 'finish'] : ['blocked', 'port'];
      if (whis.hp !== 100 || rival.hp >= 100 || required.some((event) => !seen.has(event)))
        throw Error('Whis ' + direction + ' failed: ' + [...seen].join(', '));
    }
    clearControls();
    report('Verified rising and sweeping staff routes, two recalls each, blocked kunai and beam aperture.');
  }
  function checkFinales() {
    kind = 3;
    for (let id = 0; id < 6; id++) {
      clearControls();
      battle = new Battle(3, id, 1, true, id ? 0 : 2);
      battle.intro = 0;
      battle.localSeat = id % 2;
      battle.time = 240;
      battle.netSeed = 340;
      const [hero, rival] = battle.p;
      hero.x = hero.lastX = -65;
      rival.x = rival.lastX = 65;
      openScreen('fight');
      for (let i = 0; i < 205 && !battle.finale; i++) {
        const press = i < 104 && i % 13 === 0 ? 'jab' : '';
        battle.tick([{ press, dir: 0, depth: 0 }, { dir: 0, depth: 0 }]);
      }
      if (battle.finale?.attacker !== id) throw Error('Missing finisher ' + id);
      const start = battle.time, hp = rival.hp;
      for (let i = 0; i <= 44; i++) {
        if (battle.time !== start || rival.hp !== hp) throw Error('Combat drift during ' + id);
        if ([6, 16, 22, 34, 44].includes(i)) {
          play();
          const { renderer, rigs, camera } = Stage.view;
          if (renderer.getContext().getError() || !camera.matrixWorld.elements.every(Number.isFinite))
            throw Error('Invalid finisher frame ' + id + '/' + i);
          for (const f of battle.p) {
            if (i === 44 || (i === 6 && f === rival)) continue;
            const r = rigs[f.id];
            if (f.id === 1) {
              const robe = r.root.getObjectByName('Angel robe');
              if (!robe?.visible || !robe.geometry.attributes.position.array.every(Number.isFinite))
                throw Error('Missing robe at finisher frame ' + i);
            }
            const bone = i === 6 ? r.bones.head : r.bones.chest;
            const screen = bone.getWorldPosition(new THREE.Vector3()).project(camera);
            if (!r.root.visible || Math.max(Math.abs(screen.x), Math.abs(screen.y), Math.abs(screen.z)) > 1)
              throw Error('Finisher framing ' + id + '/' + i + ' actor ' + f.id);
          }
        }
        battle.tick([{}, {}]);
      }
      if (battle.finale || battle.time === start) throw Error('Finisher did not exit ' + id);
      for (let i = 0; i < 48; i++) {
        battle.tick([{ dir: 1, depth: 0 }, {}]);
        if (hero.mode === 'tired') throw Error('Single finisher triggered fatigue ' + id);
      }
      if (hero.mode !== 'run') throw Error('Could not move after finisher ' + id);
    }
    report('Verified six finishers, Whis’s robe and movement after each finisher.');
  }
  function checkSixPaths() {
    kind = 3;
    for (const sky of [false, true]) {
      clearControls();
      battle = new Battle(3, 5, 1, true, 0);
      battle.intro = battle.localSeat = 0;
      battle.time = 240;
      battle.netSeed = 328;
      openScreen('fight');
      const [a, r] = battle.p;
      a.x = a.lastX = sky ? -600 : -415;
      r.x = r.lastX = -a.x;
      const direction = sky ? 'KeyS' : 'KeyW';
      key(direction, true);
      tap('KeyI');
      key(direction, false);
      const samples = sky ? [17, 28, 41, 54] : [16, 24];
      for (let i = 0; i < 160 && samples.length; i++) {
        battle.tick([readControls(keys[0], 0), { walk: true }]);
        if (i === 0 && (a.energy !== (sky ? 0 : 20) || !(sky ? a.meteors?.length === 3 : a.cleave)))
          throw Error('Madara special input failed');
        if (a.t !== samples[0]) continue;
        samples.shift();
        play();
        const { camera, renderer } = Stage.view;
        if (!camera.matrixWorld.elements.every(Number.isFinite) || renderer.getContext().getError())
          throw Error('Madara special rendering failed');
      }
      if (samples.length || Math.abs(r.hp - (sky ? 90.48 : 93)) > 0.001)
        throw Error('Madara special impact failed at ' + a.t + ' HP ' + r.hp);
    }
    clearControls();
    report('Verified Madara W+I sword and S+I triple meteor inputs, camera and damage.');
  }
  function checkArcDash() {
    kind = 3;
    clearControls();
    battle = new Battle(3, 0, 1, true, 2);
    battle.intro = battle.localSeat = 0;
    battle.time = 240;
    battle.guardSpacing = true;
    battle.netSeed = 316;
    openScreen('fight');
    const [a, r] = battle.p;
    const tick = () => battle.tick([readControls(keys[0], 0), { dir: 1, walk: true }]);
    key('KeyE', true);
    tick();
    tap('KeyD');
    let hidden = 0;
    for (let i = 0; i < 22; i++) {
      tick();
      if (a.mode !== 'guardDash' || a.inv) throw Error('Guard dash lost its block');
      if (a.flashStep) hidden++;
      if ([0, 3, 8, 12, 15, 16, 18, 21].includes(i)) play();
    }
    const wake = battle.fx.find((e) => e.guarded);
    if (hidden !== 13 || wake?.path?.length !== 16 || a.x - r.x < 120 || Math.abs(a.z - r.z) > 24)
      throw Error('Missed the moving shoulder');
    tick();
    if (a.mode !== 'guard' || a.flashStep || Stage.view.renderer.getContext().getError())
      throw Error('Guard landing');
    key('KeyE', false);
    clearControls();
    report('Verified E+D around a moving opponent, curved golden flash and return to guard.');
  }
  // A missed dash tangent used to corrupt the rig first, then the
  // camera when Rasengan locked onto that rig several seconds later.
  function checkRewindDash() {
    kind = 3;
    clearControls();
    for (const move of ['step', 'nova']) {
      battle = new Battle(3, 0, 1, true, 1);
      battle.intro = battle.localSeat = 0;
      battle.time = 250;
      battle.netSeed = 314;
      const [minato, whis] = battle.p;
      minato.energy = whis.energy = 100;
      openScreen('fight');
      let dash = false, closeup = false;
      for (let i = 0; i < 220; i++) {
        if (i === 50) whis.hp = 95;
        const guard = i >= 20 && i < 42;
        battle.tick([
          { walk: true, guard, dir: guard ? 1 : 0, press: i === 20 ? 'guardDash' : i === 135 ? 'super' : '' },
          { dir: 0, press: i === 53 ? move : '' },
        ]);
        const replay = !battle.cut && battle.rewind?.pose.mode === 'guardDash';
        if (!(replay && !dash) && ![0, 125, 135, 148, 187, 219].includes(i)) continue;
        play();
        const { camera, rigs, renderer } = Stage.view;
        const rig = rigs[0];
        if (!rig.bones.head.matrixWorld.elements.every(Number.isFinite) ||
            !camera.matrixWorld.elements.every(Number.isFinite) ||
            (!battle.cut && !rig.root.visible) || renderer.getContext().getError())
          throw Error('Missing Minato after ' + move + ' at tick ' + i);
        if (replay) dash = true;
        if (battle.cut && battle.action === minato && minato.mode === 'super') closeup = true;
      }
      if (!dash || !closeup) throw Error('Missed guard dash replay or Rasengan after ' + move);
    }
    report('Verified Minato through Reprise, Temporal Do-Over, Rasengan and return to play.');
  }
  function checkThrows() {
    kind = 3;
    for (let id = 0; id < names.length; id++) {
      clearControls();
      battle = new Battle(3, id, 1, true, id ? 0 : 2);
      battle.localSeat = battle.intro = 0;
      battle.guardSpacing = true;
      battle.time = 240;
      battle.netSeed = 314;
      openScreen('fight');
      const [a, r] = battle.p;
      a.x = a.lastX = [-210, -70, -90, -90, -165, -285][id];
      r.x = r.lastX = -a.x;
      const frame = () => battle.tick([readControls(keys[0], 0), { walk: true, guard: true }]);
      key('KeyM', true);
      for (let i = 0; i < 26; i++) frame();
      if (a.mode !== 'charge') throw Error('Missing charge pose');
      play();
      key('KeyM', false);
      key('KeyE', true);
      frame();
      if (!id) {
        tap('KeyW');
        frame();
        if (a.mode !== 'guardDash') throw Error('E then W did not dash');
        for (let i = 0; i < 16; i++) frame();
      }
      tap('KeyJ');
      for (let i = 0; i < 58; i++) {
        frame();
        if (i === 6 || i === 19 || i === 29 || i === 46) play();
        if (id === 3 && i === 29 && Stage.view.rigs[id].root.visible)
          throw Error('Itachi remained visible in the flock');
        if (i === 23 && (a.mode !== 'throw' || r.mode !== 'caught'))
          throw Error('Grab missed ' + id);
        if (!id && i === 29 && !a.throwCrossed) throw Error('No kunai flicker');
      }
      key('KeyE', false);
      play();
      if (r.hp !== 93 || a.hp !== 100 || Stage.view.renderer.getContext().getError())
        throw Error('Throw timing or rendering ' + id);
    }
    clearControls();
    report('Verified six charge auras, guarded dash, E+J throws and Minato cross-up.');
  }
  function checkForest() {
    kind = 3;
    clearControls();
    battle = new Battle(3, 4, 1, true, 0);
    battle.localSeat = battle.intro = 0;
    battle.time = 210;
    battle.netSeed = 312;
    openScreen('fight');
    const [obito, target] = battle.p;
    obito.x = obito.lastX = -1120;
    target.x = target.lastX = 1120;
    obito.energy = 100;
    key('KeyS', true);
    tap('KeyI');
    key('KeyS', false);
    for (let n = 0; n <= 45; n++) {
      battle.tick([readControls(keys[0], 0), { dir: 1, walk: true }]);
      if (n === 5 || n === 9 || n === 23 || n === 45) play();
      if (battle.cut || target.hp !== (n < 9 ? 100 : 90))
        throw Error('Forest Eruption timing or damage at ' + n);
      if (n === 9 && (obito.energy !== 50 || !obito.focusPoint?.line))
        throw Error('Forest Eruption missed the line');
    }
    if (obito.mode === 'nova' || Stage.view.renderer.getContext().getError())
      throw Error('Forest Eruption failed to recover or render');
    report('Verified moving S+I target, full-range eruption on tick 9, 10 HP and recovery.');
    clearControls();
  }
  function checkLimbo() {
    kind = 3;
    clearControls();
    for (const rivalId of [2, 0]) {
      battle = new Battle(3, 5, 1, true, rivalId);
      battle.time = 250;
      battle.localSeat = battle.intro = 0;
      battle.netSeed = 5319;
      openScreen('fight');
      const [madara, rival] = battle.p;
      const tick = () => battle.tick([readControls(keys[0], 0), {}]);
      const chord = (keyCode) => {
        key(keyCode, true);
        tap('KeyU');
        key(keyCode, false);
      };
      chord('KeyW');
      for (let n = 0; n < 30; n++) tick();
      const show = (seat, count) => {
        battle.localSeat = seat;
        play();
        const { rigs, renderer, camera } = Stage.view;
        if (
          !camera.matrixWorld.elements.every(Number.isFinite) ||
          rigs.limbo.filter((r) => r.root.visible).length !== count ||
          rigs.limbo.some((r) => r.root.visible && r.orbs.visible) ||
          renderer.getContext().getError()
        )
          throw Error('Limbo render for seat ' + seat + ' against ' + rivalId);
      };
      if (madara.limbo.length !== 4 || madara.energy !== 25) throw Error('Missing Limbo summon');
      show(0, 4);
      show(1, rivalId === 2 ? 4 : 0);
      show(0, 4);
      const { x, z } = battle.limboTarget(madara, rival);
      chord('KeyS');
      tick();
      if (Math.hypot(madara.x - x, madara.z - z) > 1 || madara.energy !== 20)
        throw Error('S+U did not reach preview');
      for (let i = 0; i < 5; i++) {
        show(0, 4);
        tick();
      }
      if (!Stage.view.rigs[5].root.visible || !Stage.view.rigs[5].orbs.visible)
        throw Error('Lost Madara after shift');
      clearControls();
    }
    // Observe the actual pursuit, then sample a chained strike in WebGL.
    const chase = new Battle(3, 5, 1, true, 0);
    chase.intro = chase.localSeat = 0;
    chase.netSeed = 319;
    const [owner, target] = chase.p;
    owner.x = owner.lastX = -600;
    target.x = target.lastX = 600;
    const seen = new Set();
    for (let n = 0; n < 660 && seen.size < 2; n++) {
      chase.tick([{ press: n ? '' : 'fan' }, {}]);
      for (const shade of owner.limbo) {
        const follow = ['kick', 'cross', 'finish'].includes(shade.mode);
        if (shade.t < 2 || (!follow && shade.mode !== 'dash')) continue;
        const move = follow ? 'follow' : 'dash';
        if (seen.has(move)) continue;
        Stage.draw(chase, 0.5);
        const { rigs, renderer } = Stage.view;
        const rig = rigs.limbo.find((r) => r.root.visible && r.source === shade);
        if (
          rig?.lastMode !== shade.mode ||
          rig.puppet.t !== shade.t ||
          !rig.bones.chest.matrixWorld.elements.every(Number.isFinite) ||
          renderer.getContext().getError()
        )
          throw Error('Limbo pose failed for ' + shade.mode);
        seen.add(move);
      }
    }
    if (seen.size < 2) throw Error('Missing Limbo dash or combo');
    battle = new Battle(3, 5, 1, true, 2);
    battle.netSeed = 5323;
    battle.time = 400;
    battle.localSeat = battle.intro = 0;
    const [, defender] = battle.p;
    for (let n = 0; n < 97; n++) {
      battle.tick([{ press: n ? '' : 'super' }, {}]);
      if (n === 55) defender.z = defender.lastZ = 490;
      if (![60, 72, 91].includes(n)) continue;
      battle.localSeat = n === 72 ? 1 : 0;
      play();
      const { scene, renderer } = Stage.view;
      if (
        !scene.getObjectByName('Majestic Destroyer Flame')?.visible ||
        renderer.getContext().getError()
      )
        throw Error('Fire wave render on frame ' + n);
    }
    if (defender.hp !== 92.72) throw Error('Fire wave wing contact');
    report('Verified Majestic Destroyer Flame from both seats and an off-center hit.');
    Stage.portrait(5, 32);
    Stage.portrait(5, 52, true);
    if (Stage.view.renderer.getContext().getError()) throw Error('Madara portraits');
    report('Verified four Limbo shadows, dashes, combos, Sasuke sight, Minato concealment and S+U.');
  }
  function checkKamui() {
    kind = 3;
    battle = new Battle(3, 4, 1, true, 0);
    battle.localSeat = 0;
    battle.intro = 0;
    battle.time = 210;
    battle.netSeed = 4051;
    openScreen('fight');
    const [obito, rival] = battle.p;
    obito.x = -65;
    rival.x = 65;
    obito.energy = 100;
    const frame = () => battle.tick([readControls(keys[0], 0), { dir: 0 }]);
    const show = () => {
      play();
      const { rigs, renderer, camera } = Stage.view;
      if (
        !rigs[4].root.visible ||
        !rigs[4].bones.head.matrixWorld.elements.every(Number.isFinite) ||
        !camera.matrixWorld.elements.every(Number.isFinite) ||
        renderer.getContext().getError()
      )
        throw Error('Invalid Kamui frame');
    };
    for (let t = 0; t <= 60; t++) {
      if (t % 11 === 0 && t <= 44) tap('KeyJ');
      if (!t) key('KeyE', true);
      if (t === 38) {
        if (obito.mode !== 'finish' || rival.hp !== 100 || !obito.phaseTicks)
          throw Error('Kamui opener hit early');
        key('KeyE', false);
      }
      frame();
      if ([6, 29, 42, 59].includes(t)) show();
    }
    if (obito.phaseTicks || rival.hp >= 98 || obito.combo < 2)
      throw Error('Release failed to connect the remaining strikes');
    for (let i = 0; i < 75; i++) frame();
    obito.x = -65;
    rival.x = 65;
    key('KeyW', true);
    tap('KeyI');
    key('KeyW', false);
    for (let i = 0; i < 28; i++) frame();
    if (battle.realm !== 884) throw Error('Kamui dimension failed to open for 15 seconds');
    show();
    key('KeyW', true);
    tap('KeyI');
    key('KeyW', false);
    frame();
    if (battle.realm || obito.kamuiCD !== 17) throw Error('Incorrect early return cooldown');
    show();
    key('KeyE', true);
    for (let i = 0; i < 330; i++) frame();
    if (obito.phaseTicks !== 330 || obito.kamuiCD) throw Error('E stopped at the old limit');
    show();
    key('KeyE', false);
    obito.energy = 20;
    const solo = () => {
      key('KeyS', true);
      tap('KeyU');
      key('KeyS', false);
      frame();
    };
    solo();
    if (battle.realm || obito.riftEscape !== 300) throw Error('S+U did not enter Kamui alone');
    const z = obito.z;
    key('KeyD', true);
    key('KeyM', true);
    for (let i = 0; i < 66; i++) frame();
    key('KeyD', false);
    key('KeyM', false);
    if (obito.energy !== 100 || Math.abs(obito.z - z) < 50)
      throw Error('Solo charge or movement failed');
    show();
    if (Stage.view.rigs[0].root.visible) throw Error('Rival appeared inside solo Kamui');
    battle.localSeat = 1;
    play();
    if (!Stage.view.rigs[0].root.visible || Stage.view.rigs[4].root.visible)
      throw Error('Solo Obito still visible to rival');
    battle.localSeat = 0;
    solo();
    if (obito.riftEscape || obito.kamuiCD !== 67) throw Error('Solo return failed');
    show();
    if (!Stage.view.rigs[0].root.visible) throw Error('Rival missing after return');
    report('Verified solo Kamui, both views, moving charge, long E and shared recovery.');
    // Catch E in the freeze after a real jab and keep the opponent's kick live.
    battle.reset();
    battle.intro = 0;
    battle.time = 210;
    const [defender, attacker] = battle.p;
    defender.x = -65;
    attacker.x = 65;
    for (let t = 0; t <= 21; t++) {
      if (t === 6) {
        if (!battle.stop || !defender.stun) throw Error('Missing incoming jab');
        key('KeyE', true);
      }
      battle.tick([readControls(keys[0], 0), { dir: 0, press: t === 0 || t === 6 ? 'jab' : '' }]);
    }
    if (
      defender.hp !== 98.68 ||
      defender.stun ||
      !defender.phaseTicks ||
      attacker.mode !== 'kick' ||
      !battle.fx.some((e) => e.type === 'phase')
    )
      throw Error('Kamui failed to phase through a queued kick');
    show();
    key('KeyE', false);
    frame();
    if (defender.phaseTicks) throw Error('Kamui stayed active after release');
    report('Verified E during an incoming jab, a phased kick and immediate release.');
    Stage.portrait(4, 32);
    Stage.portrait(4, 52, true);
    if (Stage.view.renderer.getContext().getError()) throw Error('Obito portrait drawing failed');
    report('Verified Kamui feints, live mid-combo release, arena transition and Obito portraits.');
  }
  function checkCounter() {
    kind = 3;
    battle = new Battle(3, 3, 1, true, 0);
    battle.intro = 0;
    battle.localSeat = 0;
    battle.netSeed = 55;
    openScreen('fight');
    const [caster, attacker] = battle.p;
    caster.x = -66;
    attacker.x = 66;
    const chord = (modifier, keyCode) => {
      key(modifier, true);
      tap(keyCode);
      key(modifier, false);
      return readControls(keys[0], 0);
    };
    if (
      chord('KeyW', 'KeyU').press !== 'eyeCounter' ||
      chord('KeyW', 'KeyO').press !== 'fan' ||
      chord('KeyW', 'KeyI').press !== 'barrage'
    )
      throw Error('Itachi technique input mismatch');
    for (let i = 0; i < 12 && !caster.stun; i++)
      battle.tick([{ dir: 0 }, { dir: 0, press: i === 0 ? 'jab' : '' }]);
    const before = caster.energy,
      hp = caster.hp;
    if (!battle.stop || !caster.stun) throw Error('Expected incoming hit-stop');
    const frame = (press = '') => battle.tick([{ dir: 0 }, { dir: 0, press }]);
    battle.tick([chord('KeyW', 'KeyU'), { dir: 0, press: 'jab' }]);
    for (let i = 0; i < 12 && !battle.mirror; i++) frame();
    if (before - caster.energy !== 15 || caster.stun || battle.mirror?.left !== 47)
      throw Error('Incorrect mirror activation');
    const start = battle.time;
    for (let i = 0; i < 24 && attacker.hp === 100; i++) frame();
    if (attacker.hp !== 99.12 || caster.hp !== hp || attacker.mode !== 'kick' || attacker.stun)
      throw Error('Queued kick missed the mirror');
    for (const seat of [0, 1]) {
      battle.localSeat = seat;
      play();
      const { rigs } = Stage.view;
      if (
        pauseIllusion() ||
        !rigs.mirror?.root.visible ||
        !rigs[0].root.visible ||
        rigs[3].root.visible !== (seat === 0) ||
        rigs[3].shadow.visible !== (seat === 0) ||
        rigs.extra.root.visible ||
        rigs.mirror === rigs[0]
      )
        throw Error('Missing mirror or fighter on seat ' + seat);
    }
    for (let i = 0; i < 48 && battle.mirror; i++) frame();
    play();
    if (
      battle.time - start !== 47 ||
      Stage.view.rigs.mirror ||
      !Stage.view.rigs[3].root.visible ||
      !attacker.stun ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Mirror expiry failed');
    report(
      'Verified W+U during impact, hidden caster on the victim’s screen, self-damage, delayed recoil and reveal.',
    );
    battle.reset();
    battle.localSeat = battle.intro = 0;
    clearControls();
    key('KeyM', true);
    key('KeyD', true);
    for (let i = 0; i < 45; i++) {
      battle.tick([readControls(keys[0], 0), { dir: 0 }]);
      if (i === 30) play();
    }
    key('KeyM', false);
    key('KeyD', false);
    const runner = battle.p[0];
    if (
      runner.mode !== 'charge' ||
      Math.abs(runner.energy - 60) > 0.001 ||
      Math.abs(runner.z) < 50 ||
      !runner.strideStep
    )
      throw Error('Moving charge failed');
    clearControls();
    report('Verified 45 frames of D+M with moving feet and 10 chakra restored.');
  }
  function step(now) {
    try {
      if (!ready) return requestAnimationFrame(step);
      if ((stage === 4 || stage === 5) && now > prior) {
        intervals.push(now - prior);
        prior = now;
      }
      if (stage === 0) {
        tap('KeyN');
        if (!muted) throw Error('N did not mute');
        tap('KeyN');
        if (muted) throw Error('N did not unmute');
        report('CHECK MUTE');
        stage++;
      } else if (stage === 1) {
        if (window.menuMuted === undefined) return requestAnimationFrame(step);
        if (!window.menuMuted) throw Error('Game menu did not mute');
        tap('ArrowDown');
        tap('ArrowDown');
        tap('ArrowDown');
        tap('Enter');
        if (screenName !== 'select') throw Error('Input did not open training select');
        finishSelection(true);
        if (screenName !== 'fight' || battle.kind !== 2) throw Error('Training did not start');
        checkTraining();
        key('KeyS', true);
        key('KeyE', true);
        stage++;
      } else {
        const { renderer, rigs } = Stage.view;
        if (!renderer || !rigs) throw Error('WebGL renderer unavailable');
        const gl = renderer.getContext();
        if (gl.isContextLost()) throw Error('WebGL context lost');
        const info = renderer.info.render;
        if (info.triangles < 1000) throw Error('No 3D geometry');
        if (!first) {
          probe(renderer);
          if (document.fonts.size < 2) throw Error('Offline fonts missing');
          if (rigs.length !== names.length || !rigs.extra) throw Error('Incomplete roster');
          for (const r of rigs) {
            let skinned = false;
            r.root.traverse((m) => {
              if (m.isSkinnedMesh && m.skeleton.bones.length > 8) skinned = true;
            });
            if (!skinned || !r.bones.head) throw Error('Incomplete fighter ' + r.root.name);
          }
          first = now;
          report(
            'WebGL ' +
              gl.drawingBufferWidth +
              'x' +
              gl.drawingBufferHeight +
              ' with ' +
              info.triangles +
              ' triangles and ' +
              info.calls +
              ' draw calls. All rigs loaded.',
          );
        }
        frames++;
        const actor = battle.p[0],
          target = battle.p[1];
        if (!turned && actor.x < -505) {
          if (actor.mode !== 'guard' || !actor.backpedal || Math.sin(rigs[0].root.rotation.y) < 0.8)
            throw Error('Guarded backstep turned away from the rival');
          key('KeyE', false);
          key('KeyS', false);
          key('KeyW', true);
          key('KeyD', true);
          turned = true;
        }
        if (turned && !moved && Math.abs(actor.z) > 22 && actor.x > -390) {
          key('KeyD', false);
          moved = true;
        }
        if ((stage === 2 || stage === 4) && moved && !palm && canTag(actor, target)) {
          if (Math.sin(rigs[0].root.rotation.y) < 0.8) throw Error('Approach turned away');
          key('KeyW', false);
          tap('KeyU');
          palm = true;
        }
        if (stage === 2 && palm && !initiated && target.mark) {
          initiated = true;
          key('KeyS', true);
          tap('KeyL');
          key('KeyS', false);
        }
        if (stage === 2 && initiated) {
          if (!target.mark) throw Error('Lost the palm seal');
          // Input during a retreat, then again during the warp itself.
          const warp = battle.fx.findLast((e) => e.type === 'blink' && e.attack === 'dash');
          if (actor.flashStep && !flashed) {
            if (rigs[0].root.visible || !battle.fx.some((e) => e.type === 'flashDash'))
              throw Error('Dash flash missing');
            flashed = true;
            key('KeyW', true);
            tap('KeyL');
            key('KeyW', false);
          } else if (warp && warp !== lastWarp) {
            lastWarp = warp;
            warps++;
            if (!actor.cd) throw Error('Warp did not bypass the running dash timer');
            key('KeyW', true);
            tap(warps < 3 ? 'KeyL' : 'KeyI');
            key('KeyW', false);
          }
        }
        if (actor.mode === 'barrage') barrage = true;
        peak = Math.max(peak, actor.combo);
        if (stage === 2 && barrage && moved && target.hp < 100 && peak >= 4 && now - first > 1700) {
          tap('KeyP');
          if (screenName !== 'pause') throw Error('Pause did not open');
          tap('KeyP');
          if (screenName !== 'fight') throw Error('Resume failed');
          tap('KeyP');
          tap('ArrowDown');
          tap('Enter');
          if (battle.p[0] === actor || battle.p[1].mark)
            throw Error('Restart failed to clear seal');
          if (gl.drawingBufferWidth !== 1920) throw Error('Unexpected default resolution');
          window.flashpointWidth = width;
          window.dispatchEvent(new Event('resize'));
          stage++;
        } else if (stage === 3 && !battle.intro) {
          // Use a passive dummy for the uninterrupted seven-strike route.
          if (!battle.instinctCounter) throw Error('Whis default counter');
          tap('KeyC');
          if (battle.instinctCounter) throw Error('Whis passive dummy');
          if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== (width * 9) / 16)
            throw Error('Resolution switch failed');
          if (surface.width !== width || surface.height !== gl.drawingBufferHeight)
            throw Error('HUD resolution is out of sync');
          intervals.length = 0;
          prior = now;
          roundStart = now;
          roundFrames = frames;
          palm = initiated = false;
          tap('KeyL');
          key('KeyW', true);
          stage++;
        } else if (stage === 4 && !initiated && target.mark) {
          if (actor.combo || target.hp !== 100 || battle.shots.length)
            throw Error('Seal counted as a damaging attack');
          initiated = true;
          tap('KeyJ');
        } else if (stage === 4 && actor.combo > confirmed) {
          confirmed = actor.combo;
          if (confirmed <= 2) tap('KeyJ');
          if (confirmed === 3) {
            if (!target.mark) throw Error('Combo cross-up spent the seal');
            key('KeyW', true);
            tap('KeyI');
            key('KeyW', false);
          }
          if (confirmed === 7) {
            if (!target.mark || target.hp < 78 || target.hp >= 94)
              throw Error('Seven-hit finish lost the seal or went outside the damage budget');
            stage++;
          }
        } else if (stage === 5 && target.mode === 'idle') {
          if (!checked.has(width)) throw Error('No verified output for width ' + width);
          report(
            'Rendered dash, seal and seven hits at ' +
              width +
              ' × ' +
              gl.drawingBufferHeight +
              ' with ' +
              (((frames - roundFrames) * 1000) / (now - roundStart)).toFixed(1) +
              ' display frames/s.' +
              timing(),
          );
          if (width === 2560) {
            tap('KeyP');
            tap('ArrowDown');
            tap('Enter');
            ((confirmed = 0), sideStart, sideRight);
            width = 3840;
            window.flashpointWidth = width;
            window.dispatchEvent(new Event('resize'));
            stage = 3;
            return requestAnimationFrame(step);
          }
          if (checked.size !== 3) throw Error('Did not verify all output resolutions');
          // The 4K checks are complete. Test controls at the original window resolution.
          window.flashpointWidth = 1920;
          window.dispatchEvent(new Event('resize'));
          // Return to Training through the main menu and take the other side.
          for (const button of ['KeyP', 'ArrowUp', 'Enter', 'Enter', 'ArrowRight']) tap(button);
          finishSelection();
          if (screenName !== 'fight' || battle.kind !== 2 || battle.p[0].id !== 1)
            throw Error('Whis training did not start');
          stage++;
        } else if (stage === 6 && !battle.intro) {
          // A fast backdash chord may be completely released between game ticks.
          key('KeyA', true);
          tap('KeyL');
          key('KeyA', false);
          const dash = readControls(keys[0], 0);
          if (dash.press !== 'dash' || dash.dir !== -1)
            throw Error('Whis lost his dash direction on keyup');
          key('KeyE', true);
          tap('KeyT');
          stage++;
        } else if (stage === 7 && actor.dodge && target.mode === 'idle') {
          if (actor.hp !== 100 || actor.mark || actor.guard)
            throw Error('Dodge leaked damage or a mark');
          key('KeyE', false);
          tap('KeyT');
          stage++;
        } else if (stage === 8 && actor.hp < 100) {
          savedHP = actor.hp;
          key('KeyS', true);
          tap('KeyU');
          key('KeyS', false);
          stage++;
        } else if (stage === 9 && !battle.rewind && actor.hp > savedHP) {
          if (actor.hp !== +((100 + savedHP) / 2).toFixed(2) || !target.stun || actor.barrier)
            throw Error('Temporal Reprise did not reverse half the injury and stagger the dummy');
          afterReprise = actor.hp;
          stage++;
        } else if (stage === 10 && target.mode === 'idle' && actor.hp === afterReprise && !battle.shots.length) {
          tap('KeyT');
        } else if (stage === 10 && actor.hp < afterReprise && !actor.stun) {
          savedHP = actor.hp;
          key('KeyS', true);
          tap('KeyI');
          key('KeyS', false);
          stage++;
        } else if (stage === 11 && battle.rewind && !battle.cut && battle.rewind.t >= 10) {
          if (actor.hp !== 100 || actor.hp <= savedHP || actor.energy !== 50)
            throw Error('Training rewind failed to recover damage or charged the wrong Ki');
          // Test both interrupts in one real local match. The fan supplies
          // the only valid escape point even with the palm seal active.
          for (const button of [
            'KeyP',
            'ArrowUp',
            'Enter',
            'ArrowUp',
            'ArrowUp',
            'Enter',
            'ArrowLeft',
          ])
            tap(button);
          finishSelection();
          if (screenName !== 'fight' || battle.kind !== 1 || battle.p[0].id !== 0)
            throw Error('Local Versus did not start');
          key('ArrowDown', true);
          key('Digit0', true);
          const defense = readControls(keys[1], 1);
          if (!defense.guard || defense.depth !== 1) throw Error('P2 guard or retreat missing');
          key('ArrowDown', false);
          key('Digit0', false);
          key('Numpad7', true);
          stage++;
        } else if (stage === 12 && target.energy >= 90) {
          key('Numpad7', false);
          if (target.mode !== 'charge') throw Error('P2 charge failed');
          key('KeyW', true);
          tap('KeyU');
          key('KeyW', false);
          stage++;
        } else if (stage === 13 && battle.anchors.length === 4 && !target.stun) {
          tap('KeyL');
          key('KeyW', true);
          stage++;
        } else if (stage === 14 && canTag(actor, target)) {
          key('KeyW', false);
          tap('KeyU');
          stage++;
        } else if (stage === 15 && target.mark) {
          tap('KeyJ');
          stage++;
        } else if (stage === 16 && target.mode === 'hit') {
          savedHP = target.hp;
          key('ArrowDown', true);
          tap('Digit4');
          key('ArrowDown', false);
          tap('KeyJ');
          stage++;
        } else if (
          stage === 17 &&
          target.mode === 'idle' &&
          actor.mode === 'idle'
        ) {
          if (target.hp <= savedHP || target.hp >= 100 || target.barrier)
            throw Error('Reprise did not interrupt the buffered kick');
          savedHP = target.hp;
          key('ArrowUp', true);
          stage++;
        } else if (stage === 18 && separation(actor, target) < 138) {
          key('ArrowUp', false);
          tap('Digit1');
          stage++;
        } else if (stage === 19 && actor.mode === 'hit') {
          destinations = battle.anchors.slice();
          key('KeyS', true);
          tap('KeyU');
          key('KeyS', false);
          stage++;
        } else if (stage === 20 && battle.anchors.length < destinations.length) {
          // A display frame can span the entire three-tick blink. Verify
          // its destination and the fighter against the consumed blade.
          const warp = battle.fx.findLast((e) => e.type === 'blink' && e.attackerId === actor.id);
          const used = destinations.find((point) => point.x === actor.x && point.z === actor.z);
          if (
            actor.stun ||
            !target.mark ||
            destinations.length !== 4 ||
            !used ||
            warp?.toX !== used.x ||
            warp.toZ !== used.z ||
            battle.anchors.length !== 3 ||
            !destinations.every((point) => battle.anchors.includes(point) === (point !== used))
          )
            throw Error('Mid-combo teleport missed a planted kunai');
          stage++;
        } else if (stage === 21 && target.mode === 'idle') {
          // Interrupt Whis's own staff combo before its third strike.
          key('ArrowUp', true);
          stage++;
        } else if (stage === 22 && separation(actor, target) < 132) {
          key('ArrowUp', false);
          tap('Digit1');
          stage++;
        } else if (stage === 23 && target.combo === 1 && actor.mode === 'hit') {
          tap('Digit1');
          stage++;
        } else if (stage === 24 && target.combo >= 2 && actor.mode === 'hit') {
          if (target.energy < 50 || !target.mark || !battle.anchors.length)
            throw Error('Missing Ki or hazards');
          caster = [target.x, target.y, target.z, target.energy];
          key('ArrowDown', true);
          tap('Digit5');
          key('ArrowDown', false);
          stage++;
        } else if (stage === 25 && battle.rewind) {
          past = battle.rewind.path[battle.rewind.path.length - 1];
          if (
            target.hp < savedHP ||
            target.mark ||
            battle.anchors.length ||
            battle.shots.some((s) => s.id === 0)
          )
            throw Error('Temporal Do-Over lost HP or left a seal or kunai');
          if (target.energy !== caster[3] - 50 || battle.rewind.path.length !== 181)
            throw Error('Incorrect rewind cost or duration');
          stage++;
        } else if (stage === 26 && !battle.rewind) {
          if (
            target.x !== caster[0] ||
            target.y !== caster[1] ||
            target.z !== caster[2] ||
            actor.x !== past.x ||
            actor.y !== past.y ||
            actor.z !== past.z
          )
            throw Error('Incorrect fighter positions after playback');
          for (const button of [
            'KeyP',
            'ArrowUp',
            'Enter',
            'ArrowDown',
            'ArrowDown',
            'Enter',
            'ArrowDown',
            'ArrowRight',
          ])
            tap(button);
          finishSelection();
          tap('KeyR');
          if (
            screenName !== 'fight' ||
            battle.p[0].id !== 3 ||
            !battle.finiteTraining ||
            battle.p[0].energy !== 50
          )
            throw Error('Itachi normal-meter training failed');
          key('KeyM', true);
          stage++;
        } else if (stage === 27 && actor.energy >= 55) {
          if (!muted || actor.mode !== 'charge') throw Error('M did not charge');
          key('KeyM', false);
          // Repeat a line where the double takes the dummy shot. A block
          // otherwise keeps W held until Itachi runs into the arena wall.
          battle.netSeed = 1;
          actor.x = actor.lastX = -300;
          target.x = target.lastX = 300;
          sideStart = { x: actor.x, z: actor.z, energy: actor.energy };
          key('KeyE', true);
          key('KeyW', true);
          tap('KeyT');
          stage++;
        } else if (stage === 28 && actor.hp < 100) {
          if (
            !actor.veil ||
            actor.veil.hp !== 100 ||
            actor.veil.x <= sideStart.x ||
            actor.veil.energy >= sideStart.energy
          )
            throw Error('Double leaked damage or failed to move under cover');
          key('KeyW', false);
          key('KeyS', true);
          tap('KeyU');
          key('KeyS', false);
          key('KeyE', false);
          key('KeyD', true);
          stage++;
        } else if (stage === 29 && actor.flight && Math.abs(actor.z) > 30) {
          if (actor.hp !== 100 || actor.veil || actor.energy > 36)
            throw Error('Crow escape failed');
          key('KeyD', false);
          key('KeyS', true);
          tap('KeyU');
          key('KeyS', false);
          stage++;
        } else if (stage === 30 && actor.mode === 'idle') {
          tap('KeyR');
          if (battle.finiteTraining || actor.energy !== 100) throw Error('Unlimited meter failed');
          sideStart = { x: actor.x, z: actor.z };
          key('KeyE', true);
          key('KeyD', true);
          stage++;
        } else if (stage === 31 && actor.veil && actor.veil.t > 25) {
          sideRight = new THREE.Vector3(1, 0, 0).applyQuaternion(Stage.view.camera.quaternion);
          if (
            !rigs.extra.root.visible ||
            (actor.veil.x - sideStart.x) * sideRight.x +
              (actor.veil.z - sideStart.z) * sideRight.z <
              65
          )
            throw Error('Hidden D reversed');
          sideStart = { x: actor.veil.x, z: actor.veil.z };
          key('KeyE', false);
          stage++;
        } else if (stage === 32 && !actor.veil && actor.t > 28) {
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(Stage.view.camera.quaternion);
          if (
            rigs.extra.root.visible ||
            right.dot(sideRight) < 0.92 ||
            (actor.x - sideStart.x) * right.x + (actor.z - sideStart.z) * right.z < 75
          )
            throw Error(
              'Reveal sidestep failed: ' +
                JSON.stringify({
                  extra: rigs.extra.root.visible,
                  alignment: right.dot(sideRight),
                  from: sideStart,
                  to: [actor.x, actor.z],
                  tick: actor.t,
                }),
            );
          const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(rigs[3].root.quaternion);
          const toward = new THREE.Vector3(target.x - actor.x, 0, target.z - actor.z).normalize();
          if (heading.dot(toward) < 0.96) throw Error('Itachi facing stale target');
          key('KeyD', false);
          checkRasengan();
          checkAttackingDouble();
          checkRinnegan();
          checkCounter();
          checkRaijin();
          checkRaijinRoutes();
          checkFlashDance();
          checkChakraDash();
          checkComboDash();
          checkSixPaths();
          checkStaffAndPrism();
          checkFinales();
          checkArcDash();
          checkRewindDash();
          checkThrows();
          checkForest();
          checkKamui();
          checkLimbo();
          report(
            'PASS Mirror Genjutsu and moving charge. Rasengan Drop on the double, both views and recovery. Hidden and revealed sidestep, facing and camera, all six fighters, guarded backstep, native and keyboard mute, both charge keys, normal meter, hidden approach, projected damage, crow escape and landing, 50 Ki mid-combo rewind sent only Minato back 180 ticks and cleared seal and blades, mid-combo Temporal Reprise, ground escape, reversal, flash retreat, consecutive teleports, permanent seal, marked barrage, pause, resume, restart, pixel checks, both combos, Whis dodge, Reprise and full rewind healing. ' +
              (((frames - 1) * 1000) / (now - first)).toFixed(1) +
              ' display frames/s over ' +
              ((now - first) * 0.001).toFixed(2) +
              ' seconds.',
          );
          return;
        }
        if (now - first > 180000)
          throw Error(
            'Timed out in ' +
              screenName +
              ', ' +
              actor.mode +
              ', stage ' +
              stage +
              ', hits ' +
              confirmed +
              ', hp ' +
              actor.hp +
              '/' +
              target.hp +
              ', rival ' +
              target.mode,
          );
      }
      requestAnimationFrame(step);
    } catch (error) {
      report('FAIL ' + error + ' ' + error.stack);
    }
  }
  requestAnimationFrame(step);
})();
