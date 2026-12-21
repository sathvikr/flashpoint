// Injected in an isolated macOS review copy only. Advance the same keyboard
// bindings, simulation, animation, director, compositor and HUD as a player.
// Run synchronously to prevent the normal rAF loop advancing between samples.
(() => {
  const report = (value) => webkit.messageHandlers.flashpointSmoke.postMessage(value);
  const key = (code, down) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, cancelable: true, bubbles: true }),
    );
  const tap = (code) => {
    key(code, true);
    key(code, false);
  };
  function run() {
    if (!ready) return requestAnimationFrame(run);
    try {
      muted = true;
      Sound.mute(true);
      window.flashpointWidth = review.width;
      window.dispatchEvent(new Event('resize'));
      choice = review.fighter;
      rival = review.rival;
      arenaIndex = review.arena;
      kind = 2;
      begin();
      if (review.clean) tap('KeyH');
      carry = 0;
      const picture = document.createElement('canvas');
      picture.width = review.width;
      picture.height = (review.width * 9) / 16;
      const ctx = picture.getContext('2d', { alpha: false });
      const wanted = new Set(review.ticks);
      let previous = 0,
        mode = '',
        peak = 0,
        tag = false,
        punch = false;
      const modified = (direction, button) => {
        key(direction, true);
        tap(button);
        key(direction, false);
      };
      for (
        let frame = 0;
        frame < (review.movie ? review.length : 1 + Math.max(...wanted));
        frame++
      ) {
        const [actor, other] = battle.p;
        if (review.routine === 'strafe') {
          for (const [start, end, k] of [
            [39, 127, 'KeyD'],
            [65, 90, 'KeyK'],
            [136, 195, 'KeyA'],
            [155, 250, 'KeyW'],
            [202, 238, 'KeyE'],
            [260, 303, 'KeyS'],
          ]) {
            if (frame === start) key(k, true);
            if (frame === end) key(k, false);
          }
        } else if (review.routine === 'special') {
          if (frame === 48) tap('KeyI');
          if (frame === 192) modified('KeyW', 'KeyI');
        } else if (review.routine === 'finish') {
          if (frame === 36) {
            tap('KeyL');
            key('KeyW', true);
          } else if (!tag && canTag(actor, other)) {
            key('KeyW', false);
            tag = true;
            if (!actor.id) tap('KeyU');
          } else if (tag && !punch && (actor.id || other.mark)) {
            tap('KeyJ');
            punch = true;
          } else if (actor.combo > previous) {
            if (actor.combo <= 2) tap('KeyJ');
            if (actor.combo === 3) modified('KeyW', 'KeyI');
          }
        } else {
          if (frame === 82) key('KeyW', true);
          if (frame === 213) key('KeyW', false);
          if (frame === 214 || actor.combo > previous) tap('KeyJ');
        }
        previous = actor.combo;
        tick();
        peak = Math.max(peak, actor.combo);
        if (mode !== actor.mode || actor.combo > previous) {
          mode = actor.mode;
          report([frame, mode, actor.t, actor.combo, other.mode, other.hp].join(' '));
        }
        regions = [];
        const scale = surface.width / 1280;
        c.setTransform(scale, 0, 0, scale, 0, 0);
        c.imageSmoothingQuality = 'high';
        play();
        if (!review.movie && !wanted.has(frame)) continue;
        const { renderer } = Stage.view;
        const source = renderer.domElement;
        if (
          source.width !== picture.width ||
          source.height !== picture.height ||
          surface.width !== picture.width ||
          surface.height !== picture.height
        )
          throw Error('Unexpected 3D rendering resolution ' + source.width);
        ctx.drawImage(source, 0, 0);
        ctx.drawImage(surface, 0, 0, picture.width, picture.height);
        const data = picture.toDataURL(review.movie ? 'image/jpeg' : 'image/png', 0.96);
        report('REVIEW ' + frame + ' ' + data.split(',')[1]);
      }
      report(
        'PASS native training camera ' +
          picture.width +
          ' × ' +
          picture.height +
          ' peak combo ' +
          peak,
      );
    } catch (e) {
      report('FAIL ' + e + ' ' + e.stack);
    }
  }
  console.error = (...errors) => report('FAIL ' + errors.join(' '));
  requestAnimationFrame(run);
})();
