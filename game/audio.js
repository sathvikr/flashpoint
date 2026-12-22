// Stereo Web Audio mixer. A local script carries the MP3 data so opening index.html
// directly works with browsers that refuse fetch() on file: URLs.
(() => {
  'use strict';
  const bankUrl = new URL('sounds/bank.js', document.currentScript?.src || document.baseURI);
  const sounds = new Map();
  const pending = new Map();
  const active = new Set();
  const songs = new Set(['menu', 'battle']);
  const varied = new Set([
    'hit',
    'heavy',
    'dash',
    'land',
    'jump',
    'swing',
    'kunai',
    'block',
    'swordrush',
    'fireball',
    'susanoo',
  ]);
  let ctx, output, compressor, current;
  let loading = false,
    muted = false,
    song = null;

  // Render new techniques to the same stereo format as the local bank.
  // Each cue occupies one mixer voice, including all reflections and grit.
  // Durations include the tail. RMS targets were matched against hit/heavy.
  const techniques = new Map([
    ['blackfire', [1.22, 0.128]],
    ['flock', [0.68, 0.084]],
    ['reveal', [0.81, 0.113]],
    ['tsukuyomi', [1.58, 0.096]],
    ['susanoo', [1.07, 0.176]],
    ['meteor', [1.72, 0.186]],
    ['fireball', [0.69, 0.143]],
    ['majestic', [1.14, 0.152]],
    ['swordrush', [0.43, 0.109]],
  ]);
  function renderTechnique(name) {
    if (sounds.has(name)) return;
    const [duration, target] = techniques.get(name);
    const rate = 32000;
    const n = Math.round(duration * rate);
    const buffer = ctx.createBuffer(2, n, rate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const turn = (Math.PI * 2) / rate;
    let seed = 9871 + n;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    function layer(start, attack, decay, gain, pan, sample) {
      const at = Math.round(rate * start);
      const count = Math.min(n - at, Math.ceil((attack + decay * 6) * rate));
      const l = gain * Math.sqrt((1 - pan) * 0.5);
      const r = gain * Math.sqrt((1 + pan) * 0.5);
      const fall = Math.exp(-1 / (decay * rate));
      const rise = 1 / (attack * rate);
      let level = 1;
      for (let i = 0; i < count; i++) {
        const s = sample(i) * level * Math.min(i * rise, 1);
        left[at + i] += l * s;
        right[at + i] += r * s;
        if (i * rise >= 1) level *= fall;
      }
    }
    // Exponential pitch fall for strikes, reversed for rising metal tones.
    function tone(start, from, to, sweep, gain, decay, attack = 0.002, pan = 0) {
      let phase = 0;
      let delta = (from - to) * turn;
      const step = to * turn;
      const glide = Math.exp(-1 / (sweep * rate));
      layer(start, attack, decay, gain, pan, () => {
        phase += step + delta;
        delta *= glide;
        return Math.sin(phase);
      });
    }
    // Difference of two low-pass filters, with compensation for the energy
    // lost when the window narrows from a sharp crack to a rolling rumble.
    function rush(start, low, high, attack, decay, gain, pan = 0) {
      const a = 1 - Math.exp(-low * turn);
      const b = 1 - Math.exp(-high * turn);
      let slow = 0,
        fast = 0;
      layer(start, attack, decay, gain * Math.sqrt(4 / b), pan, () => {
        const x = random() * 2 - 1;
        slow += a * (x - slow);
        fast += b * (x - fast);
        return fast - slow;
      });
    }
    function fragments(count, length, pitch, gain) {
      for (let j = 0; j < count; j++) {
        const u = random() ** 1.36;
        const f = pitch * (0.36 + 1.84 * random());
        rush(
          0.014 + length * u,
          f,
          f * 2.3,
          0.0006,
          0.003 + 0.013 * random(),
          gain * (1 - 0.79 * u),
          random() * 1.6 - 0.8,
        );
      }
    }
    switch (name) {
      case 'flock':
      case 'reveal':
        // Staggered wing beats split across the stereo field. The breaking
        // double adds a short descending snap before the crows disperse.
        if (name === 'reveal') {
          tone(0, 618, 44, 0.037, 1.16, 0.177);
          rush(0.011, 410, 6140, 0.001, 0.061, 0.66);
          fragments(33, 0.41, 1390, 0.51);
        }
        for (let i = 0; i < 12; i++) {
          const pan = 1.83 * random() - 0.91;
          const at = 0.03 * i + random() * 0.032;
          rush(at, 136, 650 + random() * 320, 0.037, 0.035, 0.79, pan);
          rush(at + 0.025, 1570, 6100, 0.009, 0.021, 0.35, pan);
        }
        break;
      case 'tsukuyomi':
        tone(0, 1248, 316, 0.055, 0.48, 0.27);
        tone(0.041, 62, 40, 0.76, 0.8, 0.33, 0.041);
        for (const side of [-1, 1]) {
          tone(0.018, 742, 442 + side * 3, 0.16, 0.19, 0.34, 0.035, side * 0.76);
          rush(0.01, 70, 681, 0.12, 0.29, 0.47, side * 0.84);
          for (let j = 0; j < 6; j++) {
            const start = 0.041 + j * 0.039 + random() * 0.075;
            const hz = 1830 + random() * 920;
            tone(start, hz * 0.93, hz, 0.021, 0.11, 0.19, 0.001, side * 0.61);
            rush(start, 1320, 5900, 0.019, 0.034, 0.19, side * 0.78);
          }
        }
        break;
      case 'blackfire':
        // An eye sting, a hollow inhalation and a bed of spitting cinders.
        tone(0, 2330, 764, 0.044, 0.39, 0.056);
        tone(0, 104, 238, 0.16, 0.46, 0.24, 0.031);
        tone(0.049, 107, 41, 0.087, 0.9, 0.25);
        for (const side of [-1, 1]) {
          rush(0, 640, 5100, 0.044, 0.131, 0.39, side * 0.64);
          rush(0.033, 76, 508, 0.062, 0.282, 0.92, side * 0.74);
          rush(0.18, 1680, 8210, 0.116, 0.23, 0.16, side * 0.89);
        }
        fragments(93, 0.93, 2180, 0.49);
        break;
      case 'susanoo':
        // A two-part stone knuckle strike beneath a ringing armour plate.
        tone(0, 280, 51, 0.022, 1.4, 0.2);
        tone(0.048, 123, 41, 0.04, 1.28, 0.235);
        rush(0, 260, 6100, 0.001, 0.037, 1.19);
        rush(0.031, 102, 680, 0.009, 0.105, 1.3);
        for (const [ratio, level] of [
          [1, 0.56],
          [1.49, 0.3],
          [2.71, 0.18],
          [4.18, 0.14],
        ]) {
          tone(0.018, 412 * ratio, 307 * ratio, 0.032, level, 0.26 / ratio);
        }
        fragments(21, 0.29, 739, 0.47);
        break;
      case 'meteor':
        // Three shock fronts, with gravel arriving after the low concussion.
        tone(0, 319, 52, 0.017, 1.21, 0.26);
        tone(0.043, 95, 34, 0.14, 1.43, 0.38, 0.037);
        rush(0, 360, 7900, 0.001, 0.062, 1.31);
        for (const [at, pan] of [
          [0, 0],
          [0.083, -0.67],
          [0.187, 0.7],
        ]) {
          rush(at, 72, 394, 0.013, 0.246, 1.17, pan);
          rush(at, 36, 136, 0.035, 0.37, 0.89, pan);
          rush(at, 440, 2390, 0.004, 0.114, 0.68, pan);
        }
        fragments(117, 1.19, 826, 0.71);
        break;
      case 'majestic':
        // A short exhale opens into two low, spreading rolls and hot cinders.
        tone(0, 156, 43, 0.08, 0.97, 0.24, 0.014);
        rush(0, 490, 4600, 0.034, 0.11, 0.9);
        for (const side of [-1, 1]) {
          rush(0.024, 61, 408, 0.13, 0.22, 1.24, side * 0.71);
          rush(0.094 + side * 0.019, 260, 1790, 0.16, 0.146, 0.69, side * 0.88);
        }
        fragments(66, 0.73, 1850, 0.43);
        break;
      case 'fireball':
        tone(0, 196, 62, 0.069, 0.9, 0.152, 0.022);
        rush(0, 880, 5130, 0.025, 0.06, 0.78);
        rush(0.011, 156, 1100, 0.057, 0.107, 1.2);
        rush(0.035, 53, 370, 0.073, 0.14, 1.1);
        fragments(32, 0.43, 1610, 0.38);
        break;
      case 'swordrush':
        rush(0, 540, 5800, 0.028, 0.033, 1.06, -0.41);
        rush(0.013, 161, 1760, 0.031, 0.045, 1.18, 0.47);
        tone(0, 340, 1760, 0.039, 0.34, 0.034, 0.009);
        tone(0.031, 2140, 1755, 0.01, 0.33, 0.077, 0.001, 0.2);
        tone(0.031, 3200, 2624, 0.01, 0.22, 0.046, 0.001, -0.29);
        break;
    }
    let power = 0;
    for (let i = 0; i < n; i++) {
      if (i >= 739) left[i] += 0.165 * right[i - 739];
      if (i >= 1073) right[i] += 0.148 * left[i - 1073];
      power += left[i] ** 2 + right[i] ** 2;
    }
    const gain = (target * Math.sqrt((2 * n) / Math.max(1, power))) / 0.915;
    for (let i = 0; i < n; i++) {
      const fade = 0.915 * Math.min(1, (n - i - 1) / (rate * 0.08));
      left[i] = fade * Math.tanh(left[i] * gain);
      right[i] = fade * Math.tanh(right[i] * gain);
    }
    sounds.set(name, { buffer, duration });
  }

  function unlock() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx = new Audio({ latencyHint: 'interactive' });
        output = ctx.createGain();
        output.gain.value = muted ? 0 : 0.88;
        output.connect(ctx.destination);
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -8;
        compressor.knee.value = 7;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.17;
        compressor.connect(output);
        // Spread the one-time rendering work across the opening menu.
        let delay = 0;
        for (const name of techniques.keys()) {
          setTimeout(() => renderTechnique(name), (delay += 62));
        }
      } catch (error) {
        console.warn('Audio unavailable', error);
        return;
      }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (loading) return;
    loading = true;
    const script = document.createElement('script');
    script.src = bankUrl.href;
    script.onerror = () => {
      loading = false;
      script.remove();
      console.warn('Unable to load local sound bank');
    };
    script.onload = () => script.remove();
    document.head.appendChild(script);
  }

  function loadBank(bank) {
    if (!ctx) return;
    for (const [name, [duration, encoded]] of Object.entries(bank)) {
      const bytes = atob(encoded);
      const data = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
      ctx.decodeAudioData(
        data.buffer,
        (buffer) => {
          sounds.set(name, { buffer, duration });
          if (name === song) updateMusic();
          const request = pending.get(name);
          pending.delete(name);
          if (request && performance.now() - request.time < 450) play(name, request.pan);
        },
        (error) => console.warn('Failed to decode ' + name, error),
      );
    }
  }

  function fadeOut(track, fade) {
    const now = ctx.currentTime;
    const g = track.gain.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
    }
    g.linearRampToValueAtTime(0, now + fade);
    track.source.stop(now + fade + 0.01);
  }

  function updateMusic() {
    if (!ctx || current?.name === song) return;
    if (current) {
      fadeOut(current, 0.38);
      current = null;
    }
    if (!song || !sounds.has(song)) return;
    const { buffer, duration } = sounds.get(song);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // Where the decoder retained the LAME encoder delay, skip just that padding.
    const offset = buffer.duration - duration > 0.0345 ? 1105 / 32000 : 0;
    source.loopStart = offset;
    source.loopEnd = Math.min(buffer.duration, offset + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(song === 'menu' ? 0.64 : 0.48, ctx.currentTime + 0.31);
    source.connect(gain).connect(compressor);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(0, offset);
    current = { source, gain, name: song };
  }

  function music(name) {
    song = songs.has(name) ? name : null;
    updateMusic();
  }

  function play(name, pan = 0) {
    if (!ctx || muted || songs.has(name)) return;
    if (techniques.has(name)) renderTechnique(name);
    const entry = sounds.get(name);
    if (!entry) {
      pending.set(name, { time: performance.now(), pan });
      return;
    }
    const { buffer } = entry;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (varied.has(name)) source.playbackRate.value = 0.95 + 0.1 * Math.random();
    const gain = ctx.createGain();
    gain.gain.value = name === 'move' ? 0.64 : 0.9;
    source.connect(gain);
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = Math.max(-1, Math.min(1, Number(pan) || 0));
      gain.connect(stereo).connect(compressor);
    } else gain.connect(compressor);
    if (active.size >= 18) {
      const oldest = active.values().next().value;
      active.delete(oldest);
      fadeOut(oldest, 0.015);
    }
    if (name === 'reveal') {
      for (const track of active) {
        if (!['hit', 'heavy', 'blast', 'kunai', 'block', 'swordrush'].includes(track.name))
          continue;
        active.delete(track);
        fadeOut(track, 0.026);
      }
    }
    const track = { source, gain, name };
    active.add(track);
    source.onended = () => {
      active.delete(track);
      source.disconnect();
      gain.disconnect();
      stereo?.disconnect();
    };
    source.start();
  }

  // A live, pitch-tracked voice per charging fighter. Drive pitch from
  // simulation ticks so a pause, rewind or cancellation stops the rise.
  const hum = new Map();
  function charge(fighters) {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const f = fighters?.[i];
      let voice = hum.get(i);
      if (!f || f.mode !== 'charge' || muted || document.hidden) {
        if (voice) {
          fadeOut(voice, 0.053);
          hum.delete(i);
        }
        continue;
      }
      if (!voice) {
        const source = ctx.createOscillator(),
          gain = ctx.createGain();
        source.type = 'triangle';
        gain.gain.value = 0;
        source.connect(gain).connect(compressor);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        voice = { source, gain };
        hum.set(i, voice);
        source.start();
      }
      const age = Math.min(1, f.t / 186),
        rise = Math.min(1, f.t / 16);
      const base = [103, 141, 87, 73, 92, 65][f.id];
      voice.source.frequency.setTargetAtTime(
        base * (1 + 0.71 * age + 0.019 * Math.sin(f.t * 0.39)),
        now,
        0.029,
      );
      voice.gain.gain.setTargetAtTime(rise * (0.081 + 0.024 * Math.sin(f.t * 0.37)), now, 0.032);
    }
  }

  window.addEventListener?.('blur', () => charge());

  function mute(value) {
    muted = Boolean(value);
    if (muted) pending.clear();
    if (output) output.gain.setTargetAtTime(muted ? 0 : 0.88, ctx.currentTime, 0.009);
  }

  window.Sound = { unlock, play, music, mute, loadBank, charge };
})();
