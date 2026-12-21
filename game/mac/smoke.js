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
        if (rigs[4].root.visible !== !seat || renderer.getContext().getError())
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
    let dashed = false;
    for (let frame = 0; frame < 180 && !minato.illusionDamage; frame++) {
      duel.tick([{ walk: true, guard: true, dir: 0, depth: 1 }, { dir: 0 }]);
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
        rigs[4].root.visible !== !seat ||
        renderer.getContext().getError()
      )
        throw Error('Attacking double leaked the hidden body or failed to render');
    }
    for (let frame = 0; frame < 30 && itachi.veil; frame++) duel.tick([{ dir: 0 }, { dir: 0 }]);
    if (
      itachi.veil ||
      itachi.x >= start ||
      minato.hp !== 100 ||
      duelPerception(duel, minato).hp !== 100
    )
      throw Error('Revealing Itachi lost his position or left false damage on screen');
    report('Verified attacking double, hidden retreat and HP restored on reveal.');
  }
  function checkRinnegan() {
    kind = 3;
    battle = new Battle(3, 2, 1, true, 3);
    battle.intro = 0;
    battle.netSeed = 119;
    battle.time = 210;
    openScreen('fight');
    const [sasuke, itachi] = battle.p;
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
        !rigs[4].root.visible ||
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
      battle.tick([{ dir: 0, press: i === 0 ? 'jab' : '' }, { walk: true, dir: 0, guard: true }]);
    if (!caster.veil || !battle.stop || caster.hp >= 100)
      throw Error('Sasuke missed the double');
    const chakra = caster.veil.energy;
    for (let i = 0; i < 35 && !target.tsuku; i++)
      battle.tick([{ dir: 0 }, { walk: true, dir: 0, guard: true, press: i === 0 ? 'barrage' : '' }]);
    if (target.tsuku !== 180 || caster.veil || caster.energy !== chakra - 50 || caster.hp !== 100)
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
    if (chord('KeyW', 'KeyU').press !== 'fan' || chord('KeyW', 'KeyI').press !== 'barrage')
      throw Error('Offensive W+U or W+I changed');
    for (let i = 0; i < 12 && !caster.stun; i++)
      battle.tick([{ dir: 0 }, { dir: 0, press: i === 0 ? 'jab' : '' }]);
    const before = caster.energy;
    battle.tick([chord('KeyW', 'KeyU'), { dir: 0 }]);
    for (let i = 0; i < 12 && !attacker.mindPause; i++) battle.tick([{ dir: 0 }, { dir: 0 }]);
    if (
      before - caster.energy !== 15 ||
      caster.stun ||
      attacker.mindPause !== 18 ||
      pauseIllusion()
    )
      throw Error('Incorrect genjutsu counter');
    battle.localSeat = 1;
    regions = [];
    play();
    tap('Escape');
    tap('Enter');
    if (!pauseIllusion() || regions.length || Online.leaving || screenName !== 'fight')
      throw Error('False pause acted on a real menu');
    for (let i = 0; i < 18; i++) {
      if (pauseIllusion() !== 18 - i) throw Error('Incorrect pause duration');
      if (i === 17) play();
      battle.tick([{ dir: 0 }, { dir: 0, press: 'jab' }]);
    }
    if (
      pauseIllusion() ||
      attacker.move ||
      attacker.ttl ||
      Stage.view.renderer.getContext().getError()
    )
      throw Error('Pause failed to clear');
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
        tap('Enter');
        if (screenName !== 'fight' || battle.kind !== 2) throw Error('Training did not start');
        checkTraining();
        key('KeyE', true);
        key('KeyS', true);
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
          if (rigs.length !== 5) throw Error('Incomplete roster');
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
          for (const button of ['KeyP', 'ArrowUp', 'Enter', 'Enter', 'ArrowRight', 'Enter'])
            tap(button);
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
          key('KeyS', true);
          tap('KeyU');
          key('KeyS', false);
          tap('KeyT');
          stage++;
        } else if (stage === 8 && target.hp < 100) {
          if (actor.hp !== 100 || target.hp < 98 || actor.barrier || !actor.barrierCD)
            throw Error('Reflection failed');
          stage++;
        } else if (stage === 9 && target.mode === 'idle') {
          tap('KeyT');
          stage++;
        } else if (stage === 10 && actor.hp < 100 && !actor.stun) {
          savedHP = actor.hp;
          key('KeyS', true);
          tap('KeyI');
          key('KeyS', false);
          stage++;
        } else if (stage === 11 && battle.rewind && !battle.cut && battle.rewind.t >= 10) {
          if (actor.hp !== savedHP || actor.energy !== 10)
            throw Error('Training rewind changed HP or charged the wrong Ki');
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
            'Enter',
          ])
            tap(button);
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
          target.barrierCD &&
          !target.barrier &&
          target.mode === 'idle' &&
          actor.mode === 'idle'
        ) {
          if (target.hp !== savedHP) throw Error('Barrier missed the kick');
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
          if (target.energy < 90 || !target.mark || !battle.anchors.length)
            throw Error('Missing Ki or hazards');
          caster = [target.x, target.y, target.z, target.energy];
          key('ArrowDown', true);
          tap('Digit5');
          key('ArrowDown', false);
          stage++;
        } else if (stage === 25 && battle.rewind) {
          past = battle.rewind.path[battle.rewind.path.length - 1];
          if (
            target.hp !== savedHP ||
            target.mark ||
            battle.anchors.length ||
            battle.shots.some((s) => s.id === 0)
          )
            throw Error('Temporal Do-Over changed HP or left a seal or kunai');
          if (target.energy !== caster[3] - 90 || battle.rewind.path.length !== 181)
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
            'ArrowLeft',
            'Enter',
            'KeyR',
          ])
            tap(button);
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
            !rigs[4].root.visible ||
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
            rigs[4].root.visible ||
            right.dot(sideRight) < 0.92 ||
            (actor.x - sideStart.x) * right.x + (actor.z - sideStart.z) * right.z < 75
          )
            throw Error(
              'Reveal sidestep failed: ' +
                JSON.stringify({ extra: rigs[4].root.visible, alignment: right.dot(sideRight),
                  from: sideStart, to: [actor.x, actor.z], tick: actor.t }),
            );
          const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(rigs[3].root.quaternion);
          const toward = new THREE.Vector3(target.x - actor.x, 0, target.z - actor.z).normalize();
          if (heading.dot(toward) < 0.96) throw Error('Itachi facing stale target');
          key('KeyD', false);
          checkRasengan();
          checkAttackingDouble();
          checkRinnegan();
          checkCounter();
          report(
            'PASS W+U pause counter, both views and recovery. Rasengan Drop on the double, both views and recovery. Hidden and revealed sidestep, facing and camera, all four rigs, guarded backstep, native and keyboard mute, both charge keys, normal meter, hidden approach, projected damage, crow escape and landing, 90 Ki mid-combo rewind sent only Minato back 180 ticks and cleared seal and blades, mid-combo barrier, ground escape, reversal, flash retreat, consecutive teleports, permanent seal, marked barrage, pause, resume, restart, pixel checks, both combos, Whis dodge, reflection and rewind. ' +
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
