// Injected only when launched with --smoke-test. Drive the existing input
// handlers and verify real WebGL output. The normal game loop owns timing.
(() => {
  const report = (s) => webkit.messageHandlers.flashpointSmoke.postMessage(s);
  report('Starting test, document ' + document.visibilityState);
  document.addEventListener('visibilitychange', () => report('Document ' + document.visibilityState));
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
    approachKey,
    caster,
    past,
    barrage = false,
    peak = 0,
    stage = 0,
    confirmed = 0;
  function step(now) {
    try {
      if (!ready) return requestAnimationFrame(step);
      if (stage === 0) {
        muted = true;
        Sound.mute(true);
        tap('ArrowDown');
        tap('ArrowDown');
        tap('ArrowDown');
        tap('Enter');
        if (screenName !== 'select') throw Error('Input did not open training select');
        stage++;
      } else if (stage === 1) {
        tap('Enter');
        if (screenName !== 'fight' || battle.kind !== 2) throw Error('Training did not start');
        key('KeyA', true);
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
              ' draw calls. Both rigs loaded.',
          );
        }
        frames++;
        const actor = battle.p[0],
          target = battle.p[1];
        if (!turned && actor.x < -505) {
          if (Math.sin(rigs[0].root.rotation.y) > -0.9) throw Error('Moving left without turning');
          key('KeyA', false);
          key('KeyD', true);
          key('KeyQ', true);
          turned = true;
        }
        if (turned && !moved && Math.abs(actor.z) > 22 && actor.x > -390) {
          key('KeyQ', false);
          moved = true;
        }
        if ((stage === 2 || stage === 4) && moved && !palm && canTag(actor, target)) {
          if (Math.sin(rigs[0].root.rotation.y) < 0.8) throw Error('Moving right without turning');
          key('KeyD', false);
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
          if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== (width * 9) / 16)
            throw Error('Resolution switch failed');
          roundStart = now;
          roundFrames = frames;
          palm = initiated = false;
          key('KeyD', true);
          tap('KeyL');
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
          if (confirmed === 7 && target.hp === 49 && target.mark) stage++;
        } else if (stage === 5 && target.mode === 'idle') {
          if (!checked.has(width)) throw Error('No verified output for width ' + width);
          report(
            'Rendered dash, seal and seven hits at ' +
              width +
              ' × ' +
              gl.drawingBufferHeight +
              ' with ' +
              (((frames - roundFrames) * 1000) / (now - roundStart)).toFixed(1) +
              ' display frames/s.',
          );
          if (width === 2560) {
            tap('KeyP');
            tap('ArrowDown');
            tap('Enter');
            confirmed = 0;
            width = 3840;
            window.flashpointWidth = width;
            window.dispatchEvent(new Event('resize'));
            stage = 3;
            return requestAnimationFrame(step);
          }
          if (checked.size !== 3) throw Error('Did not verify all output resolutions');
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
          key('KeyS', true);
          tap('KeyT');
          stage++;
        } else if (stage === 7 && actor.dodge && target.mode === 'idle') {
          if (actor.hp !== 100 || actor.mark || actor.guard)
            throw Error('Dodge leaked damage or a mark');
          tap('KeyU');
          key('KeyS', false);
          tap('KeyT');
          stage++;
        } else if (stage === 8 && target.hp === 93) {
          if (actor.hp !== 100 || actor.barrier || !actor.barrierCD)
            throw Error('Reflection failed');
          stage++;
        } else if (stage === 9 && target.mode === 'idle') {
          tap('KeyT');
          stage++;
        } else if (stage === 10 && actor.hp === 93 && !actor.stun) {
          key('KeyS', true);
          tap('KeyI');
          key('KeyS', false);
          stage++;
        } else if (stage === 11 && battle.rewind && !battle.cut && battle.rewind.t >= 10) {
          if (actor.hp !== 93 || actor.energy !== 10)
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
          stage++;
        } else if (stage === 12 && !battle.intro) {
          key('KeyW', true);
          tap('KeyU');
          key('KeyW', false);
          stage++;
        } else if (stage === 13 && battle.anchors.length === 4 && !target.stun) {
          key('KeyD', true);
          tap('KeyL');
          stage++;
        } else if (stage === 14 && canTag(actor, target)) {
          key('KeyD', false);
          tap('KeyU');
          stage++;
        } else if (stage === 15 && target.mark) {
          tap('KeyJ');
          stage++;
        } else if (stage === 16 && target.mode === 'hit') {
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
          if (target.hp !== 89) throw Error('Barrier missed the kick');
          key('ArrowLeft', true);
          stage++;
        } else if (stage === 18 && separation(actor, target) < 138) {
          key('ArrowLeft', false);
          tap('Digit1');
          stage++;
        } else if (stage === 19 && actor.mode === 'hit') {
          destinations = battle.anchors.slice();
          key('KeyW', true);
          tap('KeyL');
          key('KeyW', false);
          stage++;
        } else if (stage === 20 && actor.hidden) {
          if (
            actor.stun ||
            !target.mark ||
            battle.anchors.length !== 3 ||
            !destinations.some(
              (point) =>
                point.x === actor.x && point.z === actor.z && !battle.anchors.includes(point),
            )
          )
            throw Error('Mid-combo teleport missed a planted kunai');
          stage++;
        } else if (stage === 21 && target.mode === 'idle') {
          // Earn the remaining Ki with two real hits, then interrupt Whis's
          // own staff combo before its third strike.
          approachKey = battle.direction(target, actor) > 0 ? 'ArrowRight' : 'ArrowLeft';
          key(approachKey, true);
          stage++;
        } else if (stage === 22 && separation(actor, target) < 132) {
          key(approachKey, false);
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
            target.hp !== 89 ||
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
          report(
            'PASS 90 Ki mid-combo rewind sent only Minato back 180 ticks and cleared seal and blades, mid-combo barrier, ground escape, reversal, flash retreat, consecutive teleports, permanent seal, marked barrage, pause, resume, restart, pixel checks, both combos, Whis dodge, reflection and rewind. ' +
              (((frames - 1) * 1000) / (now - first)).toFixed(1) +
              ' display frames/s over ' +
              ((now - first) * 0.001).toFixed(2) +
              ' seconds.',
          );
          return;
        }
        if (now - first > 32000)
          throw Error(
            'Timed out in ' +
              screenName +
              ', ' +
              actor.mode +
              ', stage ' +
              stage +
              ', hits ' +
              confirmed,
          );
      }
      requestAnimationFrame(step);
    } catch (error) {
      report('FAIL ' + error + ' ' + error.stack);
    }
  }
  requestAnimationFrame(step);
})();
