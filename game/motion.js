'use strict';
// Animation is sampled at render time. The combat timeline owns the exact
// contact frames. Angles are radians in a +Z facing, Y-up character space.
(function (T) {
  const { sin, cos, acos, atan2, PI } = Math;
  const xAxis = new T.Vector3(1, 0, 0);
  const staffGrip = new T.Vector3();
  const q = new T.Quaternion(),
    euler = new T.Euler(),
    inverse = new T.Quaternion();
  const ease = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
  const reach = (height, z, x) => {
    const h = Math.hypot(height, x),
      d = clamp(Math.hypot(h, z), 0.04, 0.8499);
    const hip = -atan2(z, h) - acos(clamp((0.43 ** 2 + d * d - 0.42 ** 2) / (0.86 * d), -1, 1));
    const knee = PI - acos(clamp((0.43 ** 2 + 0.42 ** 2 - d * d) / (0.86 * 0.42), -1, 1));
    return [hip, knee, atan2(x, height), -hip - knee];
  };
  // Offsets are relative to contact. Each channel is a monotone cubic
  // Hermite spline. The derivative passes through intermediate keys, but
  // never overshoots the extrema (important for heel and knee placement).
  function sample(track, t) {
    let i = 0;
    while (i < track.length - 2 && t > track[i + 1][0]) i++;
    const a = track[i],
      b = track[i + 1],
      prev = track[i - 1],
      next = track[i + 2];
    const h = b[0] - a[0],
      u = clamp((t - a[0]) / h, 0, 1);
    const slope = (v, w) => (v * w > 0 ? (2 * v * w) / (v + w) : 0);
    const out = [];
    for (let k = 1; k < a.length; k++) {
      const d = (b[k] - a[k]) / h;
      const m = prev ? slope((a[k] - prev[k]) / (a[0] - prev[0]), d) : 0;
      const n = next ? slope(d, (next[k] - b[k]) / (next[0] - b[0])) : 0;
      out.push(lerp(a[k], b[k], u * u * (3 - 2 * u)) + h * u * (1 - u) * ((1 - u) * m - u * n));
    }
    return out;
  }
  // Body tracks: pelvis height, hip yaw, shoulder yaw, forward lean,
  // lateral bend and displacement towards the opponent, in metres/radians.
  const cuts = {
    jab: {
      body: [
        [-5, 0.785, -0.21, -0.54, 0.24, 0, 0],
        [-3, 0.725, -0.38, -0.86, 0.28, 0.09, -0.068],
        [-1, 0.758, 0.17, 0.19, 0.36, -0.025, 0.03],
        [0.8, 0.772, 0.46, 0.73, 0.46, -0.16, 0.078],
        [4, 0.72, 0.55, 0.92, 0.51, -0.2, 0.062],
        [9, 0.76, -0.1, -0.3, 0.29, 0.02, 0.002],
      ],
      arm: [
        [-5, 0.46, -1.21, -0.32, 0.23],
        [-3, 0.99, -1.77, -0.54, 0.12],
        [-1, -0.91, -1.04, -0.37, -0.28],
        [0.5, -1.99, -0.14, -0.15, -0.53],
        [4, -1.69, -0.62, -0.56, -0.78],
        [9, 0.28, -1.41, -0.37, 0.22],
      ],
    },
    kick: {
      // Continue the jab's angular momentum through one full pivot.
      body: [
        [-7, 0.74, 0.47, 0.82, 0.46, -0.12, 0.06],
        [-5.5, 0.7, 1.07, 1.72, 0.37, -0.2, 0.042],
        [-3.5, 0.796, 2.91, 3.61, 0.25, -0.27, 0.01],
        [-1.75, 0.882, 4.69, 5.18, -0.05, -0.31, 0.006],
        [0, 0.918, 6.09, 5.81, -0.36, -0.25, 0.034],
        [2.3, 0.873, 6.96, 6.16, -0.48, -0.09, 0.089],
        [5.8, 0.722, 7.54, 7.06, 0.19, 0.26, 0.112],
        [10, 0.688, 6.71, 6.95, 0.51, 0.11, 0.055],
        [15, 0.764, 6.08, 5.83, 0.27, 0, 0.01],
      ],
      arm: [
        [-7, -1.56, -0.52, -0.37, -0.44],
        [-4, -0.74, -1.47, -0.52, -0.1],
        [-1.5, 0.67, -0.71, -1.23, 0.14],
        [2, 0.51, -0.38, -1.32, 0.1],
        [6, -0.21, -1.57, -0.63, 0.16],
        [13, 0.28, -1.14, -0.4, 0.16],
      ],
      leg: [
        [-7, 0.21, 0.66, -0.21, 0.16],
        [-5, 0.46, 1.38, -0.23, 0.48],
        [-3, -0.62, 1.93, -0.58, 0.61],
        [-1.6, -1.67, 1.22, -0.58, 0.51],
        [0.08, -1.96, 0.1, -0.17, 0.2],
        [2, -1.7, 0.23, 0.14, 0.16],
        [5, -1.08, 1.26, -0.04, 0.5],
        [9, -0.75, 0.82, -0.09, -0.04],
      ],
    },
    cross: {
      body: [
        [-8, 0.78, -0.27, -0.58, 0.26, -0.06, -0.05],
        [-5, 0.71, -0.71, -1.31, 0.55, 0.28, -0.02],
        [-2, 0.663, -0.23, -0.73, 0.64, 0.15, 0.022],
        [0, 0.691, 0.36, 0.51, 0.53, -0.23, 0.106],
        [2, 0.645, 0.82, 1.44, 0.51, -0.32, 0.14],
        [5, 0.617, 1.02, 1.73, 0.48, -0.17, 0.127],
        [11, 0.763, 0.15, 0.72, 0.24, 0.07, 0.02],
      ],
      arm: [
        [-8, 0.34, -1.43, -0.49, 0.18],
        [-5, -2.81, -0.76, -0.63, 0.32],
        [-2, -2.56, -0.44, -0.74, 0.18],
        [0, -2.01, -0.24, -0.21, -0.48],
        [2, -1.16, -0.37, -0.18, -1.1],
        [5, -0.51, -1.48, -0.46, -0.73],
        [11, 0.65, -1.01, -0.54, 0.2],
      ],
    },
    rise: {
      body: [
        [-7, 0.831, -0.12, -0.57, 0.37, -0.04, 0],
        [-4, 0.563, -0.72, -1.21, 0.69, 0.34, -0.049],
        [-2, 0.6, -0.27, -0.49, 0.35, 0.18, 0.028],
        [0, 0.797, 0.32, 0.53, 0.13, -0.21, 0.085],
        [2, 0.922, 0.68, 0.93, -0.26, -0.33, 0.13],
        [5, 0.905, 0.89, 1.3, -0.39, -0.36, 0.124],
        [10, 0.76, 0.51, 0.78, 0.12, -0.19, 0.035],
      ],
      arm: [
        [-7, 0.91, -0.7, -0.34, 0.16],
        [-4, 0.5, -0.48, -0.36, 0.3],
        [-2, -0.55, -0.49, -0.32, 0.05],
        [0, -1.32, -1.03, -0.12, -0.47],
        [2, -2.26, -0.94, -0.31, -0.81],
        [6, -2.72, -0.47, -0.38, -0.58],
        [10, -1.84, -0.96, -0.71, -0.36],
      ],
    },
    finish: {
      body: [
        [-13, 0.71, -0.28, -0.92, 0.31, -0.07, -0.04],
        [-8, 0.734, -0.84, -1.36, 0.66, 0.29, -0.11],
        [-4, 0.816, -0.68, -1.24, 0.55, 0.38, -0.06],
        [-2, 0.802, -0.27, -0.62, 0.49, 0.19, 0.01],
        [0, 0.732, 0.35, 0.41, 0.54, -0.12, 0.076],
        [2, 0.685, 0.57, 0.87, 0.66, -0.21, 0.12],
        [5, 0.576, 0.76, 1.09, 0.81, -0.26, 0.13],
        [9, 0.69, 0.63, 0.85, 0.61, -0.13, 0.087],
        [15, 0.765, -0.12, -0.08, 0.27, 0.04, 0.005],
      ],
      arm: [
        [-13, 0.39, -1.45, -0.35, 0.08],
        [-8, 0.82, -0.58, -0.91, -0.31],
        [-4, 0.67, -0.77, -1.2, -0.41],
        [-2, -0.27, -1.33, -1.09, -0.18],
        [0, -1.81, -0.33, -0.26, -0.39],
        [1.5, -2.07, -0.14, -0.09, -0.71],
        [6, -1.67, -0.42, -0.17, -0.82],
        [10, -1.32, -0.61, -0.46, -0.76],
        [15, 0.26, -1.22, -0.36, -0.31],
      ],
    },
  };
  function comboPose(p, f, t) {
    const state = f.mode;
    const mode =
      state === 'barrage'
        ? ['cross', 'kick', 'rise', 'finish'][f.slice]
        : state === 'step' || state === 'heavy'
          ? 'cross'
          : state === 'super'
            ? 'finish'
            : state;
    const track = cuts[mode];
    if (!track) return;
    const at = t - f.contactTick,
      wind = ease(-6, 0.7, at),
      release = ease(0.7, 9, at);
    const phase =
      state === 'heavy' && at < 0 ? at * 0.55 : mode === 'kick' && at < 0 ? (at * 7) / 9 : at;
    [p.height, p.waist, p.turn, p.pitch, p.roll, p.drive] = sample(track.body, phase);
    p.right = sample(track.arm, phase - 0.12);
    p.head = -0.12 + 0.13 * wind + 0.12 * release;
    p.gaze = p.turn * 0.23;
    p.left = [
      -0.94 + 1.84 * wind - 0.29 * release,
      -1.4 + 0.87 * wind,
      0.21 + 0.58 * wind - 0.37 * release,
      0.46 - 0.75 * wind,
    ];
    p.stepL = [0.29 - 0.17 * wind + 0.11 * release, 0, 0.16];
    p.stepR = [-0.25 - 0.14 * wind, 0.12 * wind * (1 - release), -0.18];
    p.staff = 1.09 + 1.16 * wind + 1.09 * release;
    p.bank = -0.4 + 0.73 * wind;
    p.recover = ease(f.move[1] + 1, f.move[2] - 1, t);
    if (mode === 'kick') {
      p.gaze = sample(
        [
          [-7, 0.21],
          [-5, 1.82],
          [-3, 4.61],
          [-0.9, 6.18],
          [2, 6.12],
          [6, 6.53],
          [12, 6.22],
        ],
        phase,
      )[0];
      p.legR = sample(track.leg, phase);
      p.stepL = [0.082 - 0.14 * wind, 0.006, 0.006];
      p.left = sample(
        [
          [-7, 0.47, -0.76, 0.48, -0.13],
          [-4, -0.84, -1.64, 0.51, -0.1],
          [-0.7, 0.28, -0.83, 1.13, -0.19],
          [1.9, -0.17, -0.4, 1.48, 0.07],
          [6, -0.82, -1.09, 0.7, 0.3],
          [11, -0.78, -1.47, 0.42, 0.15],
        ],
        phase,
      );
      p.bank = 1.02 * sin(phase * 0.55);
      p.staff = 2.04;
    } else if (mode === 'cross') {
      p.staff = 0.19 + 2.03 * ease(-2.4, 2, at);
      p.bank = -1.3 + 0.76 * wind;
      p.stepL = [0.38, 0.045 * (1 - wind), 0.185];
      p.stepR = [-0.43, 0.14 * (1 - release), -0.148];
      if (at < -0.5 && f.airborne) {
        p.legL = [-1.38, 1.73, 0.31, 0.32];
        p.legR = [0.43, 0.85, -0.28, 0.39];
      }
    } else if (mode === 'rise') {
      p.stepL = [0.18 - 0.14 * wind, 0, 0.085];
      p.stepR = [-0.25, 0.25 * wind * (1 - release), -0.12];
      p.staff = 2.2 - 1.81 * wind;
    } else if (mode === 'finish') {
      p.left = [
        -1.25 + 2.49 * wind - 0.48 * release,
        -0.67 + 0.17 * wind,
        0.44 + 0.46 * wind,
        -0.16,
      ];
      p.stepL = [0.26, 0, 0.16];
      p.stepR = [-0.42, 0.16 * wind * (1 - release), -0.05];
      if (f.airborne) {
        const dip = ease(-5, 3, at);
        p.legL = [-1.46 + 0.74 * dip, 1.67 - 0.48 * dip, 0.38, 0.43];
        p.legR = [0.68 - 0.4 * dip, 0.87 - 0.42 * dip, -0.29, 0.41];
      }
    }
    if (mode !== 'kick') {
      const weight = ease(-2.8, -0.2, at) * (1 - ease(0.64, mode === 'finish' ? 5 : 3.2, at));
      p.strike = weight;
      p.heightTarget =
        mode === 'rise'
          ? 1.17 + 0.137 * clamp(at, -2, 2)
          : mode === 'cross'
            ? 1.18 - 0.108 * clamp(at, -2, 2)
            : 1.18;
    }
  }
  // Two-link IK for contact: bend the elbow towards the outside of the
  // guard while the wrist lines up with the opponent's moving ribcage.
  const shoulder = new T.Vector3(),
    wrist = new T.Vector3(),
    elbow = new T.Vector3();
  const axis = new T.Vector3(),
    pole = new T.Vector3(),
    local = new T.Vector3();
  const boneQ = new T.Quaternion(),
    parentQ = new T.Quaternion(),
    twistQ = new T.Quaternion();
  function pointBone(bone, delta, weight) {
    bone.getWorldQuaternion(boneQ);
    local.set(0, -1, 0).applyQuaternion(boneQ);
    twistQ.setFromUnitVectors(local, delta.normalize());
    bone.parent.getWorldQuaternion(parentQ).invert();
    bone.quaternion.slerp(parentQ.multiply(twistQ).multiply(boneQ), weight);
  }
  function contactArm(r, target, pose) {
    const upper = pose.stamp ? r.bones.upperArmL : r.bones.upperArmR;
    const fore = pose.stamp ? r.bones.foreArmL : r.bones.foreArmR;
    upper.getWorldPosition(shoulder);
    wrist.set(target.x / 143, target.y / 143 + pose.heightTarget, target.z / 143);
    axis.subVectors(wrist, shoulder);
    const span = clamp(axis.length() - (pose.stampGap ?? 0.115), 0.106, 0.578);
    axis.normalize();
    wrist.copy(shoulder).addScaledVector(axis, span);
    pole.set(pose.stamp ? 1 : -1, -0.62, -0.15).applyQuaternion(r.root.quaternion);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (0.31 * 0.31 - 0.27 * 0.27 + span * span) / (2 * span);
    elbow
      .copy(shoulder)
      .addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, 0.31 * 0.31 - along * along)));
    pointBone(upper, elbow.sub(shoulder), pose.strike);
    fore.getWorldPosition(elbow);
    pointBone(fore, wrist.sub(elbow), pose.strike);
    if (pose.stamp) {
      // Hold fingers upright and press the palm flat against the target.
      fore.getWorldQuaternion(parentQ).invert();
      q.setFromEuler(euler.set(0, -PI / 2, PI, 'YXZ')).premultiply(r.root.quaternion);
      r.bones.handL.quaternion.slerp(parentQ.multiply(q), pose.stamp);
    }
  }
  // Character select. Settle the weight over the back leg, turn the right
  // shoulder forward, and present the broad side of the three-pronged blade.
  // The rib cage, wrist and chin follow the inhale at slightly different times.
  function minatoPortrait(seconds) {
    const phase = seconds * 1.84;
    const breath = sin(phase);
    const settle = sin(phase - 0.53);
    const shift = sin(seconds * 0.79);
    return {
      height: 0.888 + breath * 0.004,
      waist: 0.29 + 0.019 * shift,
      turn: 0.543 + 0.018 * shift,
      pitch: 0.086 - 0.013 * breath,
      roll: -0.021 + 0.014 * shift,
      head: 0.096 + 0.012 * settle,
      gaze: 0.32 + 0.018 * shift,
      headRoll: -0.139 + 0.012 * settle,
      left: [0.13 - 0.024 * settle, -0.39, 0.235, -0.16],
      right: [-0.311 + 0.016 * settle, -0.898, -1.536 - 0.017 * breath, 0.032],
      wrist: [0.231, 0.216, -0.123],
      stepL: [0.15, 0, 0.082],
      stepR: [-0.134, 0, -0.124],
      fall: 0,
      drive: 0,
      spin: 0,
    };
  }
  // Whis leads with his centre of gravity. The long staff lags behind his
  // shoulder line, passes through contact, then swings back into balance.
  function angelPose(p, f, b, clock, t) {
    const mode = f.mode,
      phase = clock.seconds * 1.78,
      sway = sin(phase);
    if (mode === 'idle' || mode === 'guard') {
      const guard = mode === 'guard',
        side = (f.dodgeSide || 1) * (f.face || 1);
      p.height = 0.931 + 0.005 * sway;
      p.waist = 0.12 + 0.04 * cos(phase * 0.6);
      p.turn = (guard ? 0.33 : 0.23) + 0.047 * sin(phase * 0.6);
      p.pitch = -0.025 + 0.016 * sway;
      p.roll = 0.032 * cos(phase * 0.5);
      p.head = (guard ? 0.07 : 0.018) - 0.017 * sway;
      p.headRoll = guard ? -0.095 : 0.035;
      p.left = [
        -0.17 + 0.031 * sway,
        -1.28 + 0.03 * cos(phase),
        guard ? 0.56 : 0.36,
        guard ? 0.28 : -0.14,
      ];
      p.right = guard ? [0.43, -1.1, -0.14, 1.42] : [0.31, -0.61, -0.15, 0.38];
      p.staff = 0.055 * sin(phase - 0.51);
      p.bank = guard ? -0.34 : -0.055;
      if (f.dodge > 0) {
        // Lower the head before slipping past the attack. A counter-lean
        // comes after the foot lands, while the staff finishes its arc.
        const u = 14 - f.dodge + clock.sub;
        const [duck, slip, wind, tail] = sample(
          [
            [0, 0, 0, 0, 0],
            [2, 0.32, 0.44, -0.31, 0.06],
            [5, 1, 1, 0.34, 0.64],
            [7, 0.74, 0.81, 0.96, 1],
            [10, 0.09, -0.22, 0.48, 0.62],
            [12, 0, -0.11, -0.05, 0.13],
            [14, 0, 0, 0, 0],
          ],
          u,
        );
        p.height -= 0.236 * duck;
        p.drive = -0.143 * duck;
        p.turn += side * (0.58 * wind - 0.31 * slip);
        p.waist += side * 0.34 * wind;
        p.pitch += 0.52 * wind - 0.38 * slip;
        p.roll += side * slip * 0.61;
        p.head -= 0.21 * slip;
        p.headRoll += side * (0.36 * slip - 0.14 * wind);
        p.stepL = [0.1 + 0.17 * duck, 0.07 * Math.max(0, wind), 0.04 + 0.13 * duck];
        p.stepR = [-0.12 - 0.19 * duck, 0.09 * Math.max(0, slip), -0.05 - 0.14 * duck];
        p.left[0] += 0.56 * tail;
        p.left[1] += (side < 0 ? 0.03 : 0.29) * duck;
        p.left[2] += 0.57 * duck;
        p.left[3] += 0.28 * side * slip;
        p.right = [0.43 + 0.47 * duck, -1.1 + 0.52 * duck, -0.14 - 0.77 * tail, 1.42 - 1.21 * tail];
        p.staff += 0.69 * slip - 0.98 * tail;
        p.bank -= 0.44 * tail + (side < 0 ? 0.23 * duck : 0);
      }
      return true;
    }
    if (mode === 'step') {
      const reach = ease(1, 7, t);
      p.height = 0.922 - 0.068 * sin(PI * ease(0, 11, t));
      p.turn = -0.3 + 0.92 * reach;
      p.pitch = -0.14 + 0.24 * reach;
      p.left = [0.14, -1.34, 0.51, 0.15];
      p.right = [-0.29 - 1.03 * reach, -1.84 + 1.49 * reach, -0.36, -0.57 * reach];
      p.wrist = [-0.08, 1.45 * reach, -1.14 * reach];
      p.bank = -0.36;
      p.staff = -0.24 + 0.31 * reach;
      p.recover = ease(10, 19, t);
      return true;
    }
    if (mode === 'barrage' || mode === 'nova') {
      const rewind = mode === 'nova',
        casting = b.cut && b.action === f;
      const u = casting ? clock.charge : 1;
      const gather = ease(0, 0.69, u),
        lift = ease(0.32, 1, u);
      const strike = casting ? 0 : ease(4, 12, t);
      // The staff circles backwards during Temporal Do-Over. Pillar
      // strikes instead ring through a planted staff in four short waves.
      const pulse =
        rewind || casting
          ? 0
          : pillarHits.reduce((sum, n) => sum + ease(n - 3, n, t) * (1 - ease(n, n + 5, t)), 0);
      const turn = 2 * PI * ease(0, 24, t),
        arc = rewind ? 0.5 - 0.5 * cos(turn) : 0;
      p.height = 0.931 + 0.04 * lift - 0.067 * strike + 0.12 * arc - 0.01 * pulse;
      p.turn = 0.24 - 0.62 * gather + 0.34 * lift - 0.47 * strike + 0.66 * arc;
      p.pitch = -0.094 * lift + 0.174 * strike - 0.14 * arc + 0.045 * pulse;
      p.roll = 0.09 * gather - 0.17 * lift - 0.07 * arc;
      p.head = 0.025 * gather - 0.106 * lift + 0.11 * strike;
      p.headRoll = -0.1 * lift + 0.16 * arc;
      p.left = [
        -0.18 - 0.83 * gather + 0.56 * strike - 0.36 * arc + 0.21 * pulse,
        -1.29 + 0.36 * strike - 0.175 * arc + 0.16 * pulse,
        0.26 + 0.1 * gather + 0.48 * arc,
        0.03 + 0.31 * strike,
      ];
      p.right = [
        0.34 - 0.93 * gather + 0.93 * strike,
        -0.72 - 0.98 * gather + 0.84 * strike,
        -0.2 - 0.22 * lift - 0.68 * arc,
        0.32 + 0.59 * gather - 0.78 * arc,
      ];
      p.staff =
        0.38 * gather - 0.78 * lift + 0.41 * strike + (rewind ? 0.91 * sin(turn) : 0.055 * pulse);
      p.bank = -0.16 * gather - 0.64 * arc;
      p.recover = casting ? 0 : ease(rewind ? 23 : 43, rewind ? 34 : 60, t);
      return true;
    }
    if (!['jab', 'kick', 'cross', 'finish'].includes(mode)) return false;
    const tick = t - f.contactTick;
    const hit = ease(mode === 'jab' ? -4 : -6, 0.1, tick);
    const follow = ease(-0.6, 4.5, tick);
    p.recover = ease(4, f.move[2] - f.contactTick - 1, tick);
    p.drive = 0.106 * hit - 0.045 * follow;
    p.stepL = [-0.21, 0, 0.08];
    p.stepR = [0.24, 0.08 * sin(PI * hit), -0.09];
    if (mode === 'jab') {
      p.height = 0.87 + 0.043 * hit;
      p.waist = -0.23 + 0.61 * hit;
      p.turn = -0.47 + 1.03 * hit + 0.12 * follow;
      p.pitch = -0.05 + 0.29 * hit;
      p.left = [-0.32 + 0.69 * hit, -1.22 + 0.13 * hit, 0.48, 0.24];
      p.right = [0.13 - 1.56 * hit, -1.74 + 1.54 * hit, -0.26, -0.37 * hit];
      p.wrist = [-0.14, 1.46 * hit, -1.15 * hit];
      p.staff = -0.49 * hit;
      p.bank = -0.28;
    } else if (mode === 'kick') {
      p.height = 0.87 + 0.056 * hit;
      p.waist = -0.15 + 0.39 * hit;
      p.turn = 0.57 - 0.79 * hit;
      p.pitch = -0.37 * hit;
      p.roll = -0.15 * hit;
      p.left = [-0.29 + 0.8 * hit, -1.29 + 0.41 * hit, 0.52 + 0.16 * hit, 0.22];
      p.right = [0.23 + 0.42 * hit, -0.91, -0.28 - 0.69 * hit, 0.38];
      p.legR = [-1.37 - 0.5 * hit + 0.28 * follow, 1.83 - 1.68 * hit + 0.36 * follow, -0.13, 0.13];
      p.stepL = [0.025, 0, 0.04];
      p.staff = -0.68 * hit;
      p.bank = -0.26;
    } else {
      const finish = mode === 'finish';
      p.stepL = [0.22, 0.068 * sin(PI * hit), 0.09];
      p.stepR = [-0.25, 0, -0.08];
      p.height = 0.875 + 0.052 * sin(PI * hit) - 0.04 * follow;
      p.waist = 0.25 - 0.56 * hit;
      p.turn = 0.63 - 1.11 * hit - 0.31 * follow;
      p.pitch = -0.07 + 0.28 * hit;
      p.roll = 0.13 - 0.21 * hit;
      p.right = [-0.41 + 0.92 * hit, -1.09 + 0.51 * hit, -0.49, 0.31];
      p.left = finish
        ? [-2.52 + 1.36 * hit + 0.29 * follow, -0.68 + 0.47 * hit, 0.48, 0.29 * hit]
        : [-0.73 - 0.64 * hit, -0.85 + 0.56 * hit, 0.46, 0.83 - 0.75 * hit - 0.39 * follow];
      if (finish) {
        p.staff = -0.68 + 2.45 * hit + 0.34 * follow;
        p.bank = -0.55 + 0.47 * hit;
      } else {
        p.staff = 1.43 + 0.2 * hit;
        p.staffYaw = 1.71 - 1.85 * hit - 0.97 * follow;
        p.bank = -0.14 + 0.18 * hit;
      }
    }
    return true;
  }
  // Resolve the shortest turn in world space. A retreat has its own
  // heading. Attacks and idle stance reacquire the opponent independently.
  function turnRoot(body, f, b, dt, reset) {
    const axis = f.mode === 'super' && f.id === 1 && f.aim ? f.aim : (f.axis ?? b.axis);
    const stagger = (f.mode === 'down' || f.mode === 'hit') && f.reaction;
    const travel = (f.mode === 'run' || (f.mode === 'dash' && !f.tagged)) && f.travelYaw != null;
    const target = stagger
      ? atan2(-stagger.x, -stagger.z)
      : travel
        ? f.travelYaw
        : atan2(axis.x * f.face, axis.z * f.face);
    const delta = target - body.rotation.y;
    const angle = atan2(sin(delta), cos(delta));
    const rate = stagger ? 0.27 : f.mode === 'dash' ? 0.84 : f.move ? 0.67 : 0.41;
    const amount = reset || f.hidden ? 1 : 1 - Math.exp(-rate * dt);
    body.rotation.y += angle * amount;
    return angle * (1 - amount);
  }
  function runCycle(p, f, sub) {
    // One complete cycle per two steps. The stance foot travels backwards
    // in local space at ground speed. During swing, a cubic returns it to
    // the forward contact point with matching velocity at both ends.
    const w = f.id === 1;
    const phase = 1 + f.stride - f.strideStep * (1 - sub);
    const cycle = w ? 210 / (143 * 1.08) : 184 / 143;
    const stance = w ? 0.425 : 0.365;
    const swing = cos(2 * PI * phase),
      lift = sin(2 * PI * phase);
    const weight = ease(0.002, 0.025, f.strideStep);
    if (!weight) return;
    const bounce = 0.5 - 0.5 * cos(4 * PI * (phase - stance / 2));
    p.height = lerp(p.height, w ? 0.831 + 0.044 * bounce : 0.71 + 0.068 * bounce, weight);
    p.pitch = lerp(p.pitch, w ? 0.11 + 0.022 * bounce : 0.56 + 0.067 * bounce, weight);
    p.turn = lerp(p.turn, (w ? 0.107 : 0.206) * swing, weight);
    p.waist = lerp(p.waist, -0.118 * swing, weight);
    p.roll = -0.052 * lift * weight;
    p.head = -0.026;
    for (const side of [-1, 1]) {
      const u = (phase + (side === 1 ? 0 : 0.5)) % 1;
      const flight = clamp((u - stance) / (1 - stance), 0, 1);
      const arc = sin(PI * flight);
      const reachZ = cycle * (stance / 2 - u + flight * flight * (3 - 2 * flight));
      const key = side === 1 ? 'stepL' : 'stepR';
      p[key] = [
        lerp(p[key][0], reachZ - (w ? 0.012 : 0.049) + side * 0.012 * swing, weight),
        (w ? 0.155 : 0.265) * arc * arc * (1 + 0.34 * sin(2 * PI * flight)) * weight,
        lerp(p[key][2], side * (0.025 + 0.042 * arc), weight),
      ];
      p[side === 1 ? 'toeL' : 'toeR'] = (w ? 0.33 : 0.71) * arc * arc * (1 - flight) * weight;
    }
    if (w) {
      p.left = [0.05 + 0.18 * swing, -1.18 + 0.08 * lift, 0.34, 0];
      p.right = [0.24 - 0.64 * swing, -0.79 + 0.22 * lift, -0.26, 0.1];
      p.staff = -0.25 - 0.087 * swing;
      p.bank = -0.095;
    } else {
      p.left = [1.08 + 0.34 * swing, -0.49 + 0.11 * lift, 0.37 + 0.07 * lift, -0.18];
      p.right = [1.08 - 0.34 * swing, -0.49 - 0.11 * lift, -0.4 + 0.07 * lift, 0.18];
      p.staff = 4.1;
    }
  }
  // Sasuke carries the blade on the right. A cut starts at the hips,
  // releases through the shoulder and ends with a trailing wrist turn.
  function swordPose(p, f, b, clock, t) {
    const m = f.mode,
      wave = sin(2.3 * clock.seconds);
    p.bank = 0.34;
    p.staff = 1.94;
    if (m === 'idle') {
      p.pitch = 0.077 + 0.013 * wave;
      p.turn = -0.37;
      p.waist = -0.24;
      p.left = [-0.16, -0.62 + wave * 0.025, 0.33, 0.12];
      p.right = [-0.55, -0.51, -0.36, -0.27];
      p.staff = 1.86 + 0.028 * wave;
      p.bank = 0.5;
      p.height = 0.835 + 0.009 * wave;
      if (b.portrait) {
        p.right = [-0.5, -1.03, -0.57, 0.09];
        p.staff = 0.35;
        p.bank = 0.54;
        p.head = 0.07;
      }
      return true;
    }
    if (m === 'guard') {
      p.left = [-0.82, -1.83, 0.42, 0.54];
      p.right = [-1.02, -1.07, -0.26, -0.15];
      p.turn = 0.31;
      p.pitch = 0.28;
      p.staff = 0.17;
      p.bank = -0.9;
      p.height = 0.73;
      return true;
    }
    if (!f.move) return false;
    const charging = b.cut && b.action === f;
    const stage = charging ? clock.charge : 1;
    const kind = m === 'barrage' ? ['cross', 'kick', 'rise', 'finish'][f.slice] : m;
    const at = t - f.contactTick;
    const wind = ease(0, 0.78, stage);
    const hit = ease(-5, 0.3, at);
    const follow = ease(-0.4, 5.2, at);
    const recover = charging ? 0 : ease(f.move[1] + 1, f.move[2] - 1, t);
    p.recover = recover;
    if (m === 'super') {
      const rush = charging ? 0 : ease(0, 7, t);
      const spear = charging ? 0 : ease(9, 15, t);
      p.pitch = 0.24 + 0.26 * wind + 0.38 * rush - 0.32 * spear;
      p.turn = -0.5 + 1.1 * wind - 1.47 * spear;
      p.waist = -0.15 + 0.53 * wind - 0.9 * spear;
      p.head = -0.18;
      p.roll = 0.16 * wind - 0.32 * spear;
      p.left = [
        -0.42 + 1.31 * wind - 2.48 * spear,
        -1.44 + 0.86 * wind + 0.45 * spear,
        0.42 - 0.23 * spear,
        0.07,
      ];
      p.right = [-0.85 + 1.97 * rush, -1.27 + 0.78 * rush, -0.7, -0.41];
      p.staff = -1.53;
      p.bank = 0.4;
      p.height = 0.74 - 0.12 * rush + 0.085 * spear;
      p.stepL = [0.36, 0, 0.12];
      p.stepR = [-0.47, 0, -0.12];
      if (rush > 0.12) {
        p.legL = [-1.03, 1.43, 0.23, 0.16];
        p.legR = [0.65, 0.3, -0.15, 0.67];
      }
      return true;
    }
    if (m === 'susanoo' || m === 'snare' || m === 'planet' || m === 'kirin') {
      const sky = m === 'susanoo' || m === 'kirin',
        fall = m === 'planet';
      const raise = sky ? wind : fall ? 1 : ease(0, 8, t);
      const thrust =
        m === 'kirin'
          ? ease(24, 34, t)
          : sky
            ? ease(15, 22, t) - 0.44 * ease(23, 26, t) + 0.44 * ease(26, 31, t)
            : fall
              ? ease(22, 30, t)
              : 0;
      p.height = 0.795 - 0.115 * thrust - 0.046 * raise;
      p.pitch = 0.18 - 0.29 * raise + 0.63 * thrust;
      p.turn = 0.16 + 0.44 * raise - 0.95 * thrust;
      p.waist = 0.21 * raise - 0.57 * thrust;
      p.roll = 0.12 * raise - 0.2 * thrust;
      p.head = -0.18 * raise + 0.3 * thrust;
      p.stepL = [0.32 + 0.11 * thrust, 0, 0.14];
      p.stepR = [-0.37, 0, -0.15];
      p.left = [
        -0.2 - 2.38 * raise + (sky ? 1.29 : 2.6) * thrust,
        -0.85 - 0.22 * raise + 0.93 * thrust,
        0.94 - 0.68 * thrust,
        -0.22,
      ];
      p.right = [0.35 + 0.72 * thrust, -0.79, -0.45 - 0.38 * raise, 0.5];
      p.staff = -1.93;
      p.bank = 0.43;
      return true;
    }
    if (m === 'fireball') {
      const spit = ease(2, 8, t);
      p.pitch = -0.32 + 0.82 * spit;
      p.head = -0.15 - 0.25 * spit;
      p.turn = -0.35 + 0.49 * spit;
      p.height = 0.81 - 0.16 * spit;
      p.stepL = [0.37, 0, 0.1];
      p.stepR = [-0.47, 0, -0.14];
      p.left = [-0.88, -2.33, 0.28, -0.12];
      p.right = [0.31 + 0.87 * spit, -0.66, -0.43, -0.36];
      p.staff = -1.92;
      return true;
    }
    if (m === 'step' || m === 'nova' || m === 'burial' || m === 'amaterasu' || ranged.includes(m)) {
      const gaze = m === 'nova' || m === 'burial' || m === 'amaterasu',
        swap = m === 'step';
      const push = swap ? ease(0, 6, t) : hit;
      p.turn = 0.37 - 1.04 * push;
      p.pitch = gaze ? 0.07 : 0.22 + 0.19 * push;
      p.height = gaze ? 0.829 : 0.733;
      p.head = gaze ? 0.16 - 0.22 * wind : -0.08;
      p.left = [
        -0.34 - 0.51 * wind - 0.72 * push,
        -2.06 * wind + 1.87 * push,
        0.44 - 0.3 * push,
        -0.19,
      ];
      p.right = [0.27 + 0.62 * push, -0.41, -0.52, -0.27];
      p.staff = -1.85;
      return true;
    }
    if (kind === 'kick' || kind === 'air') return false;
    const high = kind === 'heavy' || kind === 'finish' || kind === 'dive',
      up = kind === 'rise' || kind === 'lift' || kind === 'wheel',
      back = kind === 'cross' || kind === 'brand' || kind === 'arc';
    const dir = back ? -1 : 1;
    p.height = 0.73 - 0.07 * wind + 0.11 * hit - 0.082 * follow;
    p.waist = dir * (-0.56 + 0.88 * hit + 0.27 * follow);
    p.turn = dir * (-0.97 + 1.37 * hit + 0.46 * follow);
    p.pitch = 0.105 + 0.26 * hit - 0.25 * follow;
    p.roll = dir * (0.13 - 0.37 * hit + 0.11 * follow);
    p.stepL = [0.31 + 0.082 * hit, 0.04 * (1 - hit), 0.12];
    p.stepR = [-0.32 - 0.14 * hit, 0, -0.11];
    p.left = [-0.97 + 1.78 * hit, -1.48 + 0.87 * hit, 0.58 + 0.21 * follow, 0.29];
    p.right = [
      high
        ? -2.65 + 1.12 * hit + 0.72 * follow
        : up
          ? 0.72 - 2.41 * hit - 0.62 * follow
          : -0.46 - 1.03 * hit + 0.39 * follow,
      -1.11 + 0.94 * hit - 0.26 * follow,
      -0.91 + 0.74 * hit - 0.15 * follow,
      dir * (0.27 - 0.46 * hit - 0.77 * follow),
    ];
    p.staff = high
      ? 0.02 + 1.53 * hit + 0.77 * follow
      : up
        ? 2.34 - 1.17 * hit - 0.8 * follow
        : 1.3 + 0.13 * hit + 0.35 * follow;
    p.staffYaw = dir * (-1.73 + 1.66 * hit + 1.78 * follow);
    p.bank = dir * (0.44 - 0.39 * hit - 0.42 * follow);
    if (kind === 'arc' || kind === 'dive' || kind === 'wheel') {
      const tuck = kind === 'dive' ? 1 - hit : 1;
      p.legL = [-1.57 * tuck, 1.73 * tuck + 0.14, 0.29, 0.24];
      p.legR = [0.41 - 0.42 * hit, 0.67, -0.28, 0.53];
      p.pitch += 0.31 - 0.42 * tuck;
      if (kind === 'wheel') {
        p.spin = -2 * PI * ease(0, 11, t);
        p.right[0] -= 0.46;
        p.staffYaw *= 0.65;
      }
      if (kind === 'dive') {
        p.pitch += 0.49 * hit;
        p.left = [-2.55 + 2.06 * hit, -0.54, 0.62, -0.3];
      }
    }
    if (f.pursuit) {
      p.pitch += 0.74 * (1 - hit);
      p.left = [1.21 - 0.44 * hit, -0.44, 0.38, 0];
      p.roll -= 0.18;
    }
    if (charging) {
      p.right = [-1.09, -1.04, -0.8, -0.38];
      p.staff = 0.42;
      p.staffYaw = 0.06;
      p.bank = 0.6;
    }
    return true;
  }
  // Each arm controls shoulder pitch, elbow flex, spread and inward twist.
  // The elbow always folds on the local hinge rather than scaling the limb.
  function evaluate(f, b, clock, t) {
    const w = f.id === 1,
      state = f.mode,
      wave = sin(clock.seconds * 2.85 + w),
      breath = wave * 0.012;
    const p = {
      height: w ? 0.935 + breath * 0.45 : 0.797 + breath,
      pitch: w ? 0.012 : 0.245 + breath,
      waist: w ? 0.12 : -0.21,
      turn: w ? 0.24 : -0.54,
      roll: 0,
      head: w ? 0.015 : -0.04,
      left: w ? [-0.14, -1.22, 0.26, 0.05] : [-0.88, -1.07, 0.27, 0.28],
      right: w ? [0.38, -0.91, -0.22, -0.62] : [0.51, -1.16, -0.37, 0.32],
      stepL: w ? [0.085, 0, 0.03] : [0.27, 0, 0.16],
      stepR: w ? [-0.115, 0, -0.046] : [-0.28, 0, -0.19],
      staff: w ? 0.025 : 1.68,
      bank: 0,
      fall: 0,
      drive: 0,
      spin: 0,
    };
    p.left[0] += breath * 2;
    p.right[0] -= breath * 3;
    if (f.id === 2 && swordPose(p, f, b, clock, t)) return p;
    if (w && angelPose(p, f, b, clock, t)) return p;
    if (state === 'run') {
      runCycle(p, f, clock.sub);
    } else if (state === 'dash') {
      const drive = sin(PI * clamp(t / 11, 0, 1));
      p.pitch = w ? 0.47 + 0.09 * drive : 0.79 + 0.21 * drive;
      p.turn = w ? 0.06 : 0.18;
      p.waist = w ? 0 : -0.16;
      p.height = w ? 1.035 + 0.026 * drive : 0.69 - 0.062 * drive;
      p.legL = w ? [0.08, 0.32, 0.065, 0.35] : [-1.3 - 0.22 * drive, 1.62, 0.18, 0.3];
      p.legR = w ? [0.3, 0.39, -0.12, 0.43] : [0.48 + 0.26 * drive, 0.64, -0.18, 0.52];
      p.left = w ? [0.3, -1.03, 0.35, 0] : [1.17, -0.44, 0.38, -0.18];
      p.right = w ? [0.95, -0.46, -0.27, 0.11] : [1.18, -0.41, -0.42, 0.18];
      p.staff = w ? -0.36 - 0.11 * wave : 4.1;
    } else if (state === 'jump') {
      const lift = clamp(f.vy / 15, -1, 1);
      p.height = 0.84;
      p.pitch = 0.24 + lift * 0.18;
      p.turn = -0.31;
      p.legL = [-1.27 - lift * 0.34, 1.42, 0.27, 0.37];
      p.legR = [0.32 - 0.25 * lift, 0.92, -0.17, 0.42];
      p.left = [-0.68, -0.49, 1.13, -0.2];
      p.right = [0.86, -0.44, -1.14, 0.1];
      p.staff = w ? -0.41 : 3.7;
    } else if (!w && state === 'tag') {
      // Raise the open seal hand first, then sink into a left-foot lunge.
      const opponent = b.p.find((x) => x.id !== f.id);
      const gap = Math.hypot(opponent.x - f.x, opponent.z - f.z) / 143;
      const press = ease(1.4, 5, t) * (1 - ease(8, 13, t));
      p.height = 0.751 - 0.058 * press;
      p.waist = 0.07 - 0.54 * press;
      p.turn = 0.19 - 1.08 * press;
      p.pitch = 0.09 + 0.4 * press;
      p.roll = 0.12 * press;
      p.drive = lerp(-0.034, clamp(gap - 0.91, -0.134, 0.286), press);
      p.left = [-0.74 - 1.05 * press, -1.88 + 1.69 * press, 0.29, -0.51 + 1.24 * press];
      p.right = [0.28 + 0.78 * press, -1.46 + 0.97 * press, -0.44 - 0.35 * press, 0.17];
      p.staff = 1.77 + 1.82 * press;
      p.stepL = [0.22 + 0.19 * press, 0.09 * sin(PI * ease(0, 5, t)), 0.112];
      p.stepR = [-0.27 - 0.15 * press, 0, -0.16];
      p.stamp = ease(0, 3, t) * (1 - ease(9, 13, t));
      p.stampGap = 0.158 + 0.19 * (1 - press);
      p.strike = ease(1.4, 4.5, t) * (1 - ease(10, 13, t));
      p.heightTarget = 1.32;
      p.recover = ease(10, 20, t);
    } else if (state === 'guard') {
      p.height = 0.697;
      p.pitch = 0.25;
      p.turn = -0.36;
      p.left = [-0.68, -1.98, 0.36, -0.53];
      p.right = [-0.76, -1.98, -0.41, 0.51];
    } else if (state === 'hit' || state === 'down') {
      const down = state === 'down';
      const roll = down ? ease(0, 16, t) * (1 - (f.hp ? ease(31, 42, t) : 0)) : 0;
      const recoil = (1 - ease(4, 16, t)) * (1 - roll);
      p.fall = roll;
      p.height = lerp(0.835, 0.181, roll);
      p.pitch = -0.44 * recoil - 1.52 * roll;
      p.roll = 0.16 * recoil;
      p.turn = 0.21 * recoil;
      p.waist = 0;
      p.head = -0.54 * recoil - 1.34 * roll;
      p.left = [0.37 + roll * 0.93, -0.46, 0.74, -0.4];
      p.right = [0.63 + roll * 0.8, -0.58, -0.9, 0.2];
      p.staff = w ? -1.54 * roll - 0.29 * recoil : 2.15;
      if (w) p.bank = -0.53 * recoil - 0.26 * roll;
      if (down) {
        p.legL = [-1.17 * roll - 0.6, 0.45 + 0.36 * recoil, 0.18, 0.39];
        p.legR = [-1.85 * roll + 0.13, 0.25, -0.2, 0.05];
        p.height += 0.014 * roll;
        if (f.hp && t > 31) {
          // Plant one foot, pull the other knee in, then stand up. Keep
          // the ankle above the turf as the pelvis changes height.
          p.height += 0.085 * sin(PI * clamp((t - 31) / 11, 0, 1));
          p.legL = reach(p.height - 0.09, 0.31 * roll + 0.15, 0.13);
          p.legR = reach(p.height - 0.09, 0.76 * roll - 0.14, -0.11);
        }
        p.left[0] -= 0.77 * roll;
        p.right[0] -= 0.73 * roll;
        if (f.reaction?.attacker === 0 && ['barrage', 'super'].includes(f.reaction.attack)) {
          const tuck = ease(2, 10, t) * (1 - ease(19, 28, t));
          p.spin = -2 * PI * ease(2, 28, t);
          p.height = lerp(p.height, 0.68, tuck);
          p.pitch = lerp(p.pitch, 0.42, tuck);
          p.head = lerp(p.head, 0.79, tuck);
          p.fall = roll * (1 - tuck);
          p.legL = p.legL.map((v, i) => lerp(v, [-1.72, 2.04, 0.24, 0.28][i], tuck));
          p.legR = p.legR.map((v, i) => lerp(v, [-1.18, 1.78, -0.29, 0.23][i], tuck));
          p.left[0] -= 1.25 * tuck;
          p.right[0] -= 1.04 * tuck;
        }
      }
      if (!down && f.reaction?.attacker === 0) {
        const hit = f.reaction,
          kind =
            hit.attack === 'barrage' ? ['cross', 'kick', 'rise', 'finish'][hit.slice] : hit.attack;
        const side = kind === 'kick' || kind === 'cross' ? -1 : 1;
        const fold = kind === 'jab' || kind === 'step';
        const snap = sin(PI * clamp((t + 1) / 10, 0, 1));
        const strain = (1 - ease(2, 15, t)) * (0.76 + 0.34 * snap);
        p.turn = side * (0.32 + 0.28 * snap) * strain;
        p.pitch = (fold ? 0.41 : kind === 'rise' ? -0.67 : -0.41) * strain;
        p.roll = side * 0.35 * strain;
        p.waist = -0.15 * side * strain;
        p.head = (fold ? 0.37 : -0.58) * strain;
        p.left[0] += 0.32 * snap;
        p.right[0] += 0.42 * snap;
        p.left[2] += 0.46 * snap;
        p.right[2] -= 0.42 * snap;
        p.height = 0.877 - (fold ? 0.18 : 0.08) * strain;
        p.stepL = [0.18, 0.14 * strain, 0.14];
        p.stepR = [-0.24, 0, -0.18];
      }
    } else if (f.move) {
      const move = state === 'barrage' ? ['cross', 'kick', 'rise', 'finish'][f.slice] : state;
      const start = f.contactTick;
      const hit = ease(start - (move === 'heavy' ? 9 : 5), start, t);
      const recover = ease(f.move[1] + 1, f.move[2] - 1, t);
      const charge = specials.includes(state) && b.cut && b.action === f;
      p.recover = recover;
      p.height = w ? 0.85 : 0.698;
      p.waist = -0.26 + 0.55 * hit;
      p.turn = lerp(-0.87, 0.65, hit);
      p.pitch = lerp(0.05, 0.5, hit);
      p.stepL = [0.375, 0, 0.14];
      p.stepR = [-0.435, 0, -0.08];
      p.left = [-0.99 + 1.72 * hit, -1.18 + 0.65 * hit, 0.43, -0.12];
      p.right = [0.82 - 2.44 * hit, -1.67 + 1.51 * hit, -0.44 + 0.3 * hit, -0.5 * hit];
      if (move === 'kick' || move === 'air') {
        p.waist = -0.28 + 0.63 * hit;
        p.height = 0.83 + 0.074 * hit;
        p.turn = 0.68 - 0.94 * hit;
        p.pitch = -0.37 * hit;
        p.roll = -0.18 * hit;
        p.left = [-0.46, -1.22, 0.68 + 0.76 * hit, 0.13];
        p.right = [0.49, -0.52, -1.29, -0.1];
        p.legR = [-1.28 - 0.6 * hit, 1.88 - 1.71 * hit, -0.31, 0.35];
        p.stepL = [0.06, 0, 0.05];
        p.staff = w ? -0.48 : 3.6;
        if (move === 'air') {
          p.legL = [0.37, 1.07, 0.17, 0.2];
          p.legR[0] += 0.52;
        }
      } else if (move === 'rise') {
        p.height = 0.57 + 0.346 * hit;
        p.pitch = 0.48 - 0.8 * hit;
        p.right = [0.72 - 2.79 * hit, -0.72, -0.23, -0.15];
        p.turn = -0.73 + 1.18 * hit;
        p.stepL = [0.12, 0, 0.06];
        p.stepR = [-0.22, 0.21 * hit, -0.04];
        if (w) {
          p.left = [-0.56 + 0.63 * hit, -1.27, 0.45, 0.22];
          p.bank = -0.57;
          p.staff = -0.28;
        }
      } else if (move === 'heavy' || move === 'cross' || move === 'step') {
        p.pitch = 0.21 + 0.36 * hit;
        p.turn = -1.16 + 2.15 * hit;
        p.roll = 0.19 - 0.28 * hit;
        p.right = [-2.82 + 1.34 * hit, -0.84 + 0.58 * hit, -0.88 + 0.65 * hit, -0.11 - 0.84 * hit];
        p.staff = 0.45 + 1.82 * hit;
        if (w) {
          p.turn = -p.turn;
          p.left = [-2.42 + 0.93 * hit, -0.99 + 0.73 * hit, 0.72 - 0.41 * hit, 0.53 * hit];
          p.right = [0.28, -0.84, -0.36, 0];
          p.bank = -0.32 + 0.54 * hit;
          p.staff = -0.77 + 2.79 * hit;
        }
      } else if (ranged.includes(state)) {
        p.turn = -1.01 + 1.84 * hit;
        p.right = [-2.36 + 0.71 * hit, -1.64 + 1.5 * hit, -0.57 + 0.48 * hit, 0.19 - 0.93 * hit];
        p.staff = w ? 0.21 : 0.56 + 1.15 * hit;
        if (w) {
          p.left = [-0.27 + 0.56 * hit, -1.26, 0.59, 0.23];
          p.bank = -0.42;
        }
      } else if (move === 'super' || move === 'finish' || move === 'nova') {
        const slam = move === 'nova';
        p.roll = -0.13 + 0.24 * hit;
        p.pitch = slam ? -0.14 + 1.08 * hit : 0.29 + 0.27 * hit;
        p.turn = -0.92 + 1.58 * hit;
        p.right = slam
          ? [-2.56 + 1.6 * hit, -0.77 + 0.62 * hit, -0.36, -0.54]
          : [0.88 - 2.56 * hit, -1.43 + 1.32 * hit, -0.51 + 0.4 * hit, -0.54 * hit];
        if (slam) p.height = 0.846 - 0.265 * hit;
        if (w) {
          p.turn = 0.67 - 1.18 * hit;
          p.pitch = 0.04 + 0.13 * hit;
          p.height = 0.905;
          p.left = [-0.48 - 1.12 * hit, -1.21 + 1.03 * hit, 0.41 - 0.29 * hit, 0.42 * hit];
          p.right = [0.25, -0.74, -0.38, 0.17];
          p.staff = -0.42 + 1.95 * hit;
        }
      }
      if (!f.id && !charge) comboPose(p, f, t);
      if (charge) {
        const gather = ease(0, 0.55, clock.charge),
          release = ease(0.42, 1, clock.charge);
        p.height = w ? 0.913 : 0.774 - 0.08 * release;
        p.pitch = w ? 0.018 : 0.18 + 0.11 * release;
        p.turn = w ? 0.35 - 0.61 * gather : -0.39 + 0.34 * gather - 0.84 * release;
        p.roll = 0.065 - 0.17 * release;
        p.head = 0.1 - 0.18 * release;
        if (w) {
          p.left = [-0.41 - 0.61 * gather, -0.94 - 0.35 * gather, 0.26, -0.13];
          p.right = [0.46 - 1.13 * gather, -0.89 - 0.73 * gather, -0.33, 0.72];
          p.bank = -0.17;
          p.staff = -0.27 + 0.94 * release;
        } else {
          p.left = [
            -0.36 - 0.44 * gather,
            -1.21 - 0.65 * gather + 0.76 * release,
            0.28,
            -0.6 + 0.82 * release,
          ];
          p.right = [
            0.02 - 1.09 * gather + 1.21 * release,
            -1.13 - 0.68 * gather + 0.3 * release,
            -0.28 - 0.36 * release,
            0.58 - 0.47 * release,
          ];
        }
      }
    }
    if (f.id === 2) {
      p.staff = state === 'hit' || state === 'down' ? 1.64 : -1.91;
      p.bank = 0.59;
    }
    return p;
  }
  window.poseFighter = function (r, f, b, frame, dt, reset) {
    const seconds = frame / 60;
    // A light contact carries the limb through the first part of the next
    // tick. The command buffer remains frozen for exactly the same time.
    const beat = b.beat,
      sub = frame - b.time;
    const time =
      f.t + (b.cut ? 0 : b.stop && beat ? 0.94 * ease(0, beat.stop, frame - beat.at) : sub);
    const clock = {
      sub: b.stop || b.cut ? 0 : sub,
      charge: clamp((38 - b.cut + frame - b.time) / 38, 0, 1),
      seconds,
    };
    const presenting = b.portrait && !f.id && f === b.p[0];
    const p = presenting ? minatoPortrait(seconds) : evaluate(f, b, clock, time);
    // Turn the display model into the sun. Combat always uses the battle axis.
    if (presenting) r.root.rotation.y = -0.73;
    else {
      const turn = turnRoot(r.root, f, b, dt, reset);
      if (f.mode === 'run') {
        // Lead a change of direction with the eyes and shoulders.
        p.gaze = clamp(turn * 0.57, -0.58, 0.58);
        p.turn += clamp(turn * 0.22, -0.36, 0.36);
        p.roll -= clamp(turn * 0.11, -0.145, 0.145);
      }
    }
    if (beat?.attacker === 0 && beat.launch && beat.attack === 'barrage') {
      const age = frame - beat.at,
        press = ease(0, beat.stop, age) * (1 - ease(beat.stop, beat.stop + 5, age));
      if (f.mode === 'barrage') {
        p.drive += 0.115 * press;
        p.pitch += 0.16 * press;
        p.turn += 0.27 * press;
        p.left[2] += 0.48 * press;
        p.height -= 0.066 * press;
      }
      if (f.mode === 'down') {
        p.pitch -= 0.26 * press;
        p.roll += 0.2 * press;
        p.left[0] += 0.36 * press;
        p.right[0] += 0.4 * press;
      }
    }
    const drive = b.impactSide && b.stop ? ease(0, 26, 26 - b.stop + frame - b.time) : 0;
    if (drive) {
      if (f.mode === 'down') {
        p.pitch -= 0.35 * drive;
        p.head -= 0.21 * drive;
        p.roll -= 0.13 * drive;
      }
      if (f.mode === 'super') {
        p.pitch += 0.21 * drive;
        p.turn += 0.38 * drive;
        p.height -= 0.045 * drive;
      }
    }
    const rig = r.bones,
      fast = f.move || f.flash || f.hidden || f.dodge;
    const blendIn = f.move && time < 3 && !b.cut && !f.hidden;
    const response =
      reset || f.hidden
        ? 1
        : 1 - Math.exp(-dt * (blendIn ? 0.45 + time * 0.26 : fast ? 1.24 : 0.43));
    // Interpolate the recovery back to the guard stance, preserving momentum
    // when a follow-up in the command buffer cancels it early.
    if (p.recover) {
      const idle = evaluate({ id: f.id, mode: 'idle' }, b, clock, time);
      if (f.id) p.headRoll ??= p.roll * 0.18;
      for (const key of Object.keys(idle)) {
        if (Array.isArray(idle[key]))
          p[key] = idle[key].map((x, i) => lerp(p[key][i], x, p.recover));
        else if (key === 'turn' || key === 'waist') {
          // The heel turn finishes beyond 2 pi. Return to the equivalent
          // standing orientation without reversing the whole spin.
          const d = idle[key] - p[key];
          p[key] += Math.atan2(sin(d), cos(d)) * p.recover;
        } else p[key] = lerp(p[key], idle[key], p.recover);
      }
    }
    function rotate(name, x, y = 0, z = 0, order = 'YXZ') {
      const bone = rig[name];
      q.setFromEuler(euler.set(x, y, z, order));
      bone.quaternion.slerp(q, response);
    }
    rig.hips.position.y = lerp(rig.hips.position.y, p.height, response);
    rig.hips.position.z = lerp(rig.hips.position.z, 0.255 * p.fall + p.drive, response);
    const fall = -1.45 * p.fall;
    // Remove last frame's root somersault before blending local joint
    // rotations, then apply the new one once, around the pelvis.
    if (r.previousSpin) rig.hips.quaternion.premultiply(q.setFromAxisAngle(xAxis, -r.previousSpin));
    rotate('hips', fall, p.waist);
    rotate('chest', p.pitch - fall, p.turn - p.waist, p.roll);
    const look =
      p.head +
      (f.mode === 'down'
        ? 0
        : clamp((b.p.find((x) => x.id !== f.id)?.y - f.y || 0) * -0.0017, -0.27, 0.25));
    q.setFromEuler(euler.set(look, p.gaze ?? p.turn * 0.19, p.headRoll ?? p.roll * 0.18, 'YXZ'));
    inverse.copy(rig.hips.quaternion).multiply(rig.chest.quaternion).invert();
    rig.head.quaternion.slerp(q.premultiply(inverse), response);
    for (const side of ['L', 'R']) {
      const [upper, bend, spread, twist] = side === 'L' ? p.left : p.right;
      rotate('upperArm' + side, upper, twist, spread, 'YZX');
      rotate('foreArm' + side, bend);
      if (presenting && side === 'R') rotate('handR', ...p.wrist);
      else if (p.wrist && side === 'R') {
        const [x, y, z] = p.wrist;
        const weight = 1 - (p.recover || 0);
        rotate('handR', lerp(-0.05, x, weight), y * weight, z * weight);
      } else rotate('hand' + side, -0.05);
      const [z, lift, x] = p['step' + side];
      const standing = reach(p.height - 0.08 - lift, z, x);
      const angles = p['leg' + side];
      const [hip, knee, out, foot] = angles
        ? angles.map((v, i) => lerp(v, standing[i], p.recover || 0))
        : standing;
      rotate('thigh' + side, hip - fall, 0, out, 'ZXY');
      rotate('shin' + side, knee);
      rotate('foot' + side, foot + (p['toe' + side] || 0), side === 'L' ? 0.1 : -0.14, -out);
    }
    r.previousSpin = p.spin;
    if (p.spin) rig.hips.quaternion.premultiply(q.setFromAxisAngle(xAxis, p.spin));
    if (!b.rewind && (p.strike > 0.001 || p.stamp > 0.001))
      contactArm(r, b.p[0] === f ? b.p[1] : b.p[0], p);
    const item = r.staff || r.kunai || r.sword;
    if (item) {
      if (r.kunai)
        item.visible =
          (!specials.includes(f.mode) || (f.mode === 'barrage' && !b.cut && f.slice < 3)) &&
          f.mode !== 'finish' &&
          !(ranged.includes(f.mode) && time >= f.move[0]);
      if (presenting) {
        // Keep the handle parallel to the knuckles throughout the inhale.
        item.quaternion.setFromAxisAngle(xAxis, PI / 2);
      } else {
        r.tilt = lerp(r.tilt ?? p.staff, p.staff, response);
        r.bank = lerp(r.bank ?? p.bank, p.bank, response);
        r.staffYaw = lerp(
          r.staffYaw ?? (p.staffYaw || 0),
          (p.staffYaw || 0) * (1 - (p.recover || 0)),
          response,
        );
        item.parent.getWorldQuaternion(inverse).invert();
        let bank = r.bank;
        if (r.staff) {
          // Pivot the staff in the palm when a low pose would drive the
          // gold ferrule below the stage. Keep the rigid shaft full length.
          const height = staffGrip.copy(item.position).applyMatrix4(item.parent.matrixWorld).y;
          const drop = 0.944 * r.root.scale.y * cos(r.tilt);
          if (drop > 0.001 && drop * cos(bank) > height - 0.002) {
            bank = (bank > 0 ? 1 : -1) * acos(clamp((height - 0.002) / drop, 0, 1));
          }
        }
        if (r.sword) {
          const y = staffGrip.copy(item.position).applyMatrix4(item.parent.matrixWorld).y;
          const drop = -0.864 * cos(r.tilt);
          if (drop > 0 && drop * cos(bank) > y - 0.004)
            bank = (bank < 0 ? -1 : 1) * acos(clamp((y - 0.004) / drop, 0, 1));
        }
        q.setFromEuler(euler.set(r.tilt, r.staffYaw, bank, 'YXZ')).premultiply(r.root.quaternion);
        item.quaternion.copy(inverse.multiply(q));
      }
    }
    r.updateCloth(seconds, f);
    r.root.updateMatrixWorld(true);
  };
})(THREE);
