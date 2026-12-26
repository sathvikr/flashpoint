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
  // Flash Dance. Use the regular high and rising cuts between the two
  // reversals. Anticipation, contact and the pivot all share the same
  // sub-tick clock, including the two held frames on each light hit.
  const backhand = {
    body: [
      [-7, 0.71, 0.17, 0.64, 0.42, -0.04, -0.05],
      [-4, 0.59, 0.68, 1.32, 0.64, -0.26, -0.09],
      [-2, 0.61, 0.6, 1.18, 0.67, -0.31, 0.02],
      [0, 0.72, 0.21, 0.58, 0.42, -0.07, 0.12],
      [2.8, 0.81, -0.49, -0.92, 0.22, 0.26, 0.07],
      [8, 0.75, -0.24, -0.69, 0.27, 0.08, 0],
    ],
    arm: [
      [-7, -1.24, -1.43, -0.58, -0.43],
      [-3, -0.78, -1.67, 0.44, -1.23],
      [0, -1.89, -0.19, -0.18, -0.21],
      [2.7, -1.93, -0.38, -1.48, 0.41],
      [7, -0.34, -1.33, -0.71, 0.23],
    ],
  };
  const pivotCut = {
    // Unwrapped hip and shoulder angles keep the pivot moving forward
    // through contact. The trailing heel comes down after the blade.
    body: [
      [-7, 0.73, -0.47, -0.96, 0.34, 0.08, -0.06],
      [-5, 0.63, 0.52, 0.17, 0.47, 0.31, -0.095],
      [-3, 0.76, 2.85, 2.38, 0.27, 0.32, -0.04],
      [-1.5, 0.798, 5.21, 4.63, 0.41, 0.19, 0.014],
      [0.1, 0.7, 6.81, 6.92, 0.59, -0.14, 0.117],
      [2.8, 0.579, 7.38, 8.04, 0.66, -0.34, 0.157],
      [7, 0.739, 6.55, 6.84, 0.29, -0.08, 0.05],
    ],
    arm: [
      [-7, 0.07, -1.18, -0.49, -0.36],
      [-4, -0.65, -1.61, -0.66, 0.26],
      [-1.8, -1.28, -0.62, -1.23, 0.31],
      [0, -1.98, -0.16, -0.2, -0.45],
      [2.6, -1.24, -0.66, 0.03, -1.06],
      [8, 0.31, -1.23, -0.52, 0.09],
    ],
  };
  function dancePose(p, f, t) {
    const at = t - f.contactTick;
    const spin = f.slice === 3,
      reverse = f.slice === 1,
      rise = f.slice === 2;
    const cut = [cuts.cross, backhand, cuts.rise, pivotCut][f.slice];
    const swing = ease(-2.5, 2.65, at);
    const turn = spin ? 2 * PI * ease(-5.5, -0.45, at) : 0;
    const lead = reverse ? -1 : 1;
    [p.height, p.waist, p.turn, p.pitch, p.roll, p.drive] = sample(cut.body, at);
    p.right = sample(cut.arm, at - 0.13);
    p.left = [-1.04 + 1.98 * swing, -1.19 + 0.62 * swing, 0.34 + 0.67 * swing, 0.38 - 0.59 * swing];
    // Resolve the completed revolution before blending back to idle.
    const revolution = spin && at >= 0 ? 2 * PI : 0;
    p.gaze = turn + 0.24 * (p.turn - turn) - revolution;
    p.head = 0.04 - 0.2 * p.pitch;
    const pivot = spin ? ease(-6, -3, at) * (1 - ease(0, 3.2, at)) : 0;
    p.stepL = [0.34 - 0.3 * pivot, 0, 0.14 - 0.12 * pivot];
    p.stepR = [-0.4 + 0.12 * pivot, 0.14 + 0.19 * pivot, -0.155];
    if (f.dance?.chasing && !f.airborne) {
      // Fold at the hip on departure. Let the planted foot brake the
      // lunge before the wrist arrives, preserving the contact IK.
      const drive = ease(-5.4, -3.2, at) * (1 - ease(-2.7, -0.45, at));
      const spring = ease(-5.3, -4.1, at) * (1 - ease(-4, -2.75, at));
      const plant = ease(-3.1, -1.3, at) * (1 - ease(-1.3, 0.6, at));
      p.height += 0.058 * drive - 0.097 * spring - 0.069 * plant;
      p.drive += 0.099 * drive + 0.035 * plant;
      p.pitch += (spin ? 0.13 : 0.29) * drive + 0.075 * plant;
      p.head -= 0.13 * drive;
      p.left[0] += 0.71 * drive;
      p.left[1] += 0.43 * drive;
      p.stepL[0] += (spin ? 0.055 : -0.13) * drive + 0.094 * plant;
      p.stepL[1] += 0.27 * drive;
      p.stepR[0] -= 0.19 * drive;
      p.stepR[1] += 0.071 * drive - 0.106 * spring;
      p.toeR = 0.42 * drive;
    }
    if (f.airborne) {
      p.legL = [-1.36 + 0.54 * swing, 1.81 - 0.52 * swing, 0.32, 0.25];
      p.legR = [0.42, 0.78, -0.31, 0.32];
    }
    // The right wrist sweeps across the torso instead of pinning the hand
    // to one point while the blade turns. Leave a hand's length for steel.
    p.strike = ease(-2.4, -0.27, at) * (1 - ease(0.32, 2.8, at));
    p.cutOffset = (swing - 0.5) * lead * (rise ? 0.29 : 1.06);
    p.stampGap = 0.295;
    p.heightTarget = rise ? 0.63 + swing : 1.13 + lead * (0.5 - swing) * (spin ? 0.17 : 0.53);
    p.staff = PI / 2 + (rise ? 0.71 - swing * 1.69 : (swing - 0.5) * 1.06 * lead);
    p.staffYaw = turn - revolution + (swing - 0.46) * (rise ? 0.53 : 2.45) * lead;
    p.bank = -0.15 * lead;
    p.recover = ease(3.2, 9, at);
  }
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
  // The free hand can brace on the paving or find an opponent's chest.
  // The same two-link solve preserves forearm length on all three bodies.
  function reachArm(r, side, weight, gap, y, z) {
    const upper = r.bones['upperArm' + side],
      fore = r.bones['foreArm' + side];
    upper.getWorldPosition(shoulder);
    axis.subVectors(wrist, shoulder);
    const scale = r.root.scale.y;
    const span = clamp((axis.length() - gap) / scale, 0.106, 0.578);
    axis.normalize();
    wrist.copy(shoulder).addScaledVector(axis, span * scale);
    pole.set(side === 'L' ? 1 : -1, y, z).applyQuaternion(r.root.quaternion);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (0.31 * 0.31 - 0.27 * 0.27 + span * span) / (2 * span);
    elbow
      .copy(shoulder)
      .addScaledVector(axis, along * scale)
      .addScaledVector(pole, scale * Math.sqrt(Math.max(0, 0.31 * 0.31 - along * along)));
    pointBone(upper, elbow.sub(shoulder), weight);
    fore.getWorldPosition(elbow);
    pointBone(fore, wrist.sub(elbow), weight);
    return fore;
  }
  function plantPalm(r, angel, weight, t, strike) {
    const side = angel ? 'R' : 'L',
      sign = angel ? -1 : 1;
    // Pull the hand in under the shoulder on a lifting arc, then
    // leave it fixed until the torso rises beyond the arm's reach.
    const place = ease(28, 31.6, t);
    wrist.set(
      sign * lerp(angel ? 0.63 : 0.6, 0.38, place),
      lerp(angel ? 0.054 : 0.18, 0.039, place) + 0.124 * sin(PI * place),
      lerp(angel ? 0.03 : 0.12, -0.26, place),
    );
    if (strike) wrist.set(0.265, 0.052, 0.43);
    r.root.localToWorld(wrist);
    const fore = reachArm(r, side, weight, 0, lerp(-0.48, 0.28, place), -0.86);
    fore.getWorldQuaternion(parentQ).invert();
    q.setFromEuler(euler.set(0, sign * lerp(-0.61, 1.31, place), sign * 1.61, 'YXZ')).premultiply(
      r.root.quaternion,
    );
    r.bones['hand' + side].quaternion.slerp(parentQ.multiply(q), weight);
  }
  function contactArm(r, target, pose) {
    const left = pose.stamp || pose.leftHit || pose.seal;
    const weight = pose.seal || pose.strike;
    if (pose.seal) {
      wrist.set(0.037, pose.sealHeight ?? 0.072, 0.239);
      r.bones.chest.localToWorld(wrist);
    } else wrist.set(target.x / 143, target.y / 143 + pose.heightTarget, target.z / 143);
    if (pose.cutOffset)
      wrist.add(local.set(pose.cutOffset, 0, 0).applyQuaternion(r.root.quaternion));
    const fore = reachArm(
      r,
      left ? 'L' : 'R',
      weight,
      pose.seal ? 0 : (pose.stampGap ?? 0.115),
      pose.seal ? -1.5 : -0.62,
      -0.15,
    );
    if (pose.seal) {
      fore.getWorldQuaternion(parentQ).invert();
      r.bones.chest.getWorldQuaternion(twistQ);
      q.setFromEuler(euler.set(0.11, -0.3, -3.03, 'YXZ')).premultiply(twistQ);
      r.bones.handL.quaternion.slerp(parentQ.multiply(q), weight);
    } else if (pose.stamp) {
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
      turn: 0.628 + 0.023 * shift,
      pitch: 0.086 - 0.013 * breath,
      roll: -0.021 + 0.014 * shift,
      head: 0.055 + 0.017 * settle,
      gaze: 0.273 + 0.025 * shift,
      headRoll: -0.068 + 0.021 * settle,
      left: [0.13 - 0.024 * settle, -0.39, 0.235, -0.16],
      right: [-0.6 + 0.021 * settle, -1.15 - 0.018 * shift, -1.06 - 0.021 * breath, -0.165],
      wrist: [0.11 - 0.021 * settle, 0.29, -0.31 + 0.036 * shift],
      stepL: [0.15, 0, 0.082],
      stepR: [-0.134, 0, -0.124],
      fall: 0,
      drive: 0,
      spin: 0,
    };
  }
  // A single gesture resolves into a breathing pose. These keys belong to
  // the display rig, so a rematch never inherits a twist or a weapon angle.
  function victoryPose(p, id, age) {
    const breath = sin(age * 0.035),
      trail = sin((age - 9) * 0.035);
    const settle = ease(17, 53, age);
    const lead = ease(1, 25, age);
    if (id === 0) {
      // Draw the kunai in, roll its ring over the knuckles and catch the
      // grip in front of the shoulder. The eyes follow the catch.
      const draw = ease(1, 19, age),
        catchBlade = ease(11, 35, age);
      const turn = sin(PI * catchBlade);
      p.waist = -0.39 + 0.31 * lead;
      p.turn = -0.61 + 0.79 * draw - 0.23 * settle + 0.026 * breath;
      p.pitch = 0.18 - 0.123 * settle + 0.021 * breath;
      p.headRoll = 0.125 - 0.24 * settle;
      p.head = 0.34 - 0.34 * ease(16, 36, age) + 0.019 * trail;
      p.gaze = -0.69 + 0.58 * ease(14, 32, age) + 0.018 * breath;
      p.left = [0.16, -0.4 - 0.19 * lead, 0.32, -0.07];
      p.right = [
        0.17 - 1.04 * draw + 0.22 * settle,
        -0.44 - 1.65 * draw + 0.18 * settle + 0.06 * trail,
        -0.65 - 0.54 * turn + 0.26 * settle,
        -0.14 + 0.23 * turn,
      ];
      p.wrist = [0.24 - 0.48 * turn, -0.24 + 0.24 * draw, -0.07 + 0.41 * turn];
      p.blade = 1.58 - 2 * PI * catchBlade + 1.22 * draw;
    } else if (id === 1) {
      // A courtly bow over the free hand. Keep the staff balanced while
      // the head and the hoop pass it on the way up.
      const bow = ease(1, 21, age) * (1 - ease(25, 55, age));
      const sweep = ease(1, 16, age);
      p.height = 0.936 - 0.032 * bow + 0.005 * breath;
      p.waist = -0.18 + 0.08 * settle;
      p.turn = -0.42 + 0.59 * sweep - 0.35 * settle + 0.027 * trail;
      p.pitch = 0.023 + 0.38 * bow + 0.014 * breath;
      p.head = 0.012 + 0.58 * bow + 0.023 * trail;
      p.headRoll = -0.18 * settle;
      p.gaze = -0.05 + 0.027 * breath;
      p.roll = 0.023 + 0.063 * bow;
      p.left = [-0.04 - 0.15 * lead, -1.23 - 0.21 * bow + 0.041 * breath, 0.34, -0.23];
      p.right = [
        -0.52 + 0.74 * settle,
        -0.96 - 1.13 * sweep + 0.19 * settle,
        -1.04 + 0.74 * sweep,
        0.51 + 1.12 * sweep,
      ];
      p.wrist = [0.21, -0.4, -0.27];
      p.staff = -0.74 + 0.28 * settle;
      p.bank = -0.14 - 0.05 * bow;
    } else if (id === 3) {
      // Open the eye behind the seal, then let go one finger at a
      // time. The sleeve follows the descent of the wrist.
      const release = ease(25, 56, age);
      p.turn = -0.53 + 0.35 * lead - 0.21 * release + 0.02 * breath;
      p.waist = -0.2 + 0.12 * settle;
      p.pitch = 0.11 - 0.084 * lead + 0.012 * trail;
      p.head = 0.27 - 0.275 * ease(5, 24, age) + 0.071 * release + 0.016 * breath;
      p.gaze = -0.22 + 0.44 * ease(7, 18, age) + 0.01 * trail;
      p.headRoll = 0.061 - 0.08 * settle;
      p.seal = 1 - release;
      p.sealHeight = 0.105 + 0.052 * lead - 0.086 * release + 0.004 * breath;
      p.left = [
        -0.29 + 0.36 * release,
        -1.87 + 1.48 * release,
        0.23 + 0.15 * release,
        -0.54 + 0.37 * release,
      ];
      p.right = [0.09 - 0.18 * settle, -0.25 - 0.53 * settle, -0.24 - 0.091 * lead, 0.23];
    } else if (id === 5) {
      p.turn = 0.04 - 0.38 * lead + 0.26 * settle;
      p.head = 0.16 - 0.27 * lead + 0.11 * settle;
      p.left = [-0.11 - 1.23 * lead + 0.66 * settle, -0.84 - 0.45 * lead, 0.39 + 0.24 * lead, 0.26];
      p.right = [-0.14, -1.19 - 0.26 * lead, -0.52, 0.33];
      p.staff = 0.12 - 0.44 * lead + 0.32 * settle;
      p.bank = 0.07 + 0.18 * lead;
    } else if (id === 4) {
      // The hand closes on the last ripple. Follow it with the mask.
      p.height = 0.86 + 0.036 * settle + 0.006 * breath;
      p.pitch = 0.11 - 0.08 * settle;
      p.turn = -0.56 + 0.31 * lead - 0.43 * settle;
      p.waist = -0.21;
      p.head = 0.11 + 0.22 * lead - 0.29 * settle + 0.019 * trail;
      p.headRoll = 0.04 - 0.18 * settle;
      p.gaze = 0.26 * lead - 0.32 * settle;
      p.left = [-1.41 + 1.56 * settle, -0.78 - 1.04 * lead + 1.48 * settle, 0.56, -0.26];
      p.right = [0.14, -0.41, -0.32, 0.32];
    } else {
      // One last outward cut, a small recoil in the shoulder and a
      // sideways glance after the sword settles along the hip.
      const cut = ease(6, 17, age),
        follow = sin(PI * ease(11, 33, age));
      p.height = 0.827 + 0.063 * settle + 0.005 * breath;
      p.waist = 0.59 - 1.14 * cut;
      p.turn = 0.72 - 1.64 * cut - 0.37 * follow + 0.03 * trail;
      p.pitch = 0.14 - 0.117 * settle + 0.013 * breath;
      p.roll = 0.065 - 0.13 * cut;
      p.gaze = 0.18 - 0.94 * lead + 0.48 * ease(32, 51, age);
      p.head = 0.24 + 0.13 * follow - 0.22 * ease(33, 51, age) + 0.013 * trail;
      p.headRoll = -0.084;
      p.left = [0.42 - 0.64 * lead, -0.73, 0.63 - 0.38 * settle, 0.28];
      p.right = [
        -1.12 + 0.68 * cut + 0.58 * follow + 0.69 * settle,
        -0.93 + 0.56 * cut,
        -0.41 - 0.74 * cut + 0.77 * settle,
        -0.29 + 0.06 * breath,
      ];
      p.staff = 0.25 - 2.16 * cut - 0.43 * settle - 0.12 * follow;
      p.bank = 0.52 + 0.76 * cut - 0.47 * settle;
      p.staffYaw = -0.2 + 0.25 * cut;
    }
  }
  // An inward stance for the paired selection screen. The right-handed
  // weapons have to clear both faces even when the fighter stands on P2.
  function rosterPose(p, f, b, frame) {
    const side = b.lineupSide;
    const age = frame - b.arrived;
    const settle = ease(0, 28, age);
    const breath = sin(frame * 0.032);
    if (b.victory) {
      p.gaze = lerp(p.gaze ?? 0, 0.012 * breath, 0.43 + settle * 0.57);
      if (f.id === 2) {
        // Let the cutting wrist settle offscreen as the other hand rises
        // to Sasuke's temple. Keep both eyes visible through the turn.
        p.temple = ease(11, 34, age);
        p.openHand = 0.54 + p.temple * 0.46;
        p.turn += 0.59 * p.temple;
        p.head += 0.11 * p.temple;
      } else if (f.id === 5) {
        p.left[0] += 0.44 * settle;
        p.left[2] -= 0.21 * settle;
      }
    }
    if (f.id === 0 && side < 0) {
      p.right[2] = -0.19;
      p.right[3] = b.victory ? 0.31 : 0.2;
      p.wrist[1] = -0.23;
    } else if (f.id === 2 && side < 0 && !b.victory) {
      p.right[2] = -0.24;
      p.right[3] = 0.54;
      p.bank = -0.35 + 0.025 * breath;
    } else if (f.id === 4 && side < 0 && !b.victory) {
      p.left[3] = 0.18;
    } else if (f.id === 5 && side < 0) {
      p.right[3] = 0.42;
      p.right[2] = -0.12;
      p.bank = 0.043;
    }
  }
  function templeGesture(r, weight) {
    wrist.set(0.124, -0.091, 0.114);
    r.bones.head.localToWorld(wrist);
    const fore = reachArm(r, 'L', weight, 0, -9.3, 0.93);
    fore.getWorldQuaternion(parentQ).invert();
    r.bones.head.getWorldQuaternion(twistQ);
    q.setFromEuler(euler.set(-0.37, 1.73, -3.245, 'YXZ')).premultiply(twistQ);
    r.bones.handL.quaternion.slerp(parentQ.multiply(q), weight);
  }
  // The orb leads the cast. Close the free hand just after the six walls
  // rise to give the cage a distinct second beat before lowering the staff.
  const wallCast = [
    [0, -0.14, -1.22, 0.26, 0.05, 0.025, -0.05, 0],
    [4, -0.72, -1.54, 0.68, 0.21, 0.37, -0.65, 0.12],
    [9, -1.24, -0.34, 0.24, 0.24, 1.25, 0.15, -0.06],
    [12, -1.14, -0.26, 0.26, 0.28, 1.39, 0.2, -0.08],
    [17, -0.54, -1.05, 0.47, 0.26, 0.63, 0.04, 0.15],
    [23, -0.39, -1.37, 0.41, 0.05, -0.15, -0.18, 0],
  ];
  function wallPose(p, f, t) {
    const wind = sin(PI * ease(0, 8, t));
    const point = ease(3, 9, t) - ease(12, 20, t);
    const close = ease(8, 15, t);
    sweepStaff(p, wallCast, t);
    p.waist += 0.17 * wind - 0.36 * point;
    p.turn += 0.32 * wind - 0.74 * point + 0.24 * close;
    p.height += 0.025 * wind - 0.069 * point;
    p.drive = -0.043 * wind + 0.082 * point;
    p.pitch += 0.18 * point - 0.11 * wind;
    p.roll = -0.09 * point + 0.075 * close;
    p.headRoll = -0.14 * close;
    p.stepL = [0.085 + 0.17 * point, 0.073 * wind, 0.05];
    p.stepR = [-0.115 - 0.072 * point, 0, -0.06];
    p.right = [0.38 - 1.24 * close, -0.91 - 0.99 * close, -0.22 - 0.38 * point, -0.62];
    p.wrist = [-0.08, 0.97 * close, -0.86 * close];
    p.recover = ease(18, f.move[2] - 1, t);
  }

  // Reverse the direction of the opponent's blow. Sweep outside, pull
  // the orb over the shoulder, then bring the other hand back to the heart.
  const reverseSweep = [
    [0, -0.47, -0.89, 0.37, 0.14, 1.52, 0.11, 0],
    [3, -0.94, -0.62, 0.6, 0.31, 1.08, -0.68, 0.18],
    [6, -1.62, -0.81, 0.61, 0.33, 0.26, -0.41, 0.13],
    [9, -1.07, -0.75, 0.38, 0.21, 0.69, 0.46, -0.09],
    [12, -0.54, -0.46, 0.3, 0.3, 1.43, 0.19, -0.22],
    [16, -0.22, -1.28, 0.36, 0.16, 0.01, -0.06, 0],
  ];
  function reversePose(p, t) {
    const lift = ease(0, 6, t) - ease(7, 13, t);
    const recall = ease(3, 11, t) - ease(12, 16, t);
    sweepStaff(p, reverseSweep, t);
    p.height += 0.085 * lift - 0.065 * recall;
    p.drive = -0.095 * lift + 0.055 * recall;
    p.turn += 0.47 * lift - 0.61 * recall;
    p.waist += 0.28 * lift - 0.33 * recall;
    p.pitch += 0.14 * recall - 0.17 * lift;
    p.roll = -0.12 * lift + 0.09 * recall;
    p.headRoll = -0.08 * recall;
    p.right = [-1.21 + 0.87 * recall, -0.42 - 1.94 * recall, -0.38 - 0.49 * lift, 0.75 * recall];
    p.wrist = [-0.1, 1.37 - 0.56 * recall, -1.2];
    p.stepL = [0.12 + 0.12 * recall, 0.14 * lift, 0.04];
    p.stepR = [-0.11 - 0.12 * lift, 0.05 * lift, -0.085];
    p.recover = ease(12, 16, t);
  }

  // On a first or partial frame, missing position history means zero
  // displacement. An invalid lean would persist in the blended skeleton
  // and reach the camera on its next head or wrist close-up.
  // Glide on the actual dash tangent, even while the lock-on axis turns.
  // Keep the guard hand free and let the staff lag the shoulder on braking.
  function instinctGlide(p, f, b, clock, t) {
    angelPose(p, { mode: 'guard' }, b, clock, t);
    const [lift, push, lean, brake] = sample(guardSpring, t);
    const axis = f.axis ?? b.axis;
    const dx = f.drift?.x ?? f.x - (f.lastX ?? f.x);
    const dz = f.drift?.z ?? f.z - (f.lastZ ?? f.z);
    const k = f.face / Math.max(10, Math.hypot(dx, dz));
    const across = (dx * axis.z - dz * axis.x) * k;
    const along = (dx * axis.x + dz * axis.z) * k;
    const bank = push - 0.71 * brake;
    p.height += 0.62 * lift + 0.06 * push;
    p.turn += (0.27 * across - 0.16 * along) * push;
    p.pitch += (0.08 + 0.39 * along) * bank;
    p.roll = -0.38 * across * bank;
    p.sway = 0.079 * across * bank;
    p.drive = 0.074 * along * bank;
    p.headRoll = -0.14 * p.roll;
    p.left[0] += 0.51 * along * push;
    p.left[2] += 0.38 * lean;
    p.staff -= 0.91 * along * push - 0.28 * brake;
    p.bank += 0.54 * across * push - 0.22 * lean;
    p.right = [0.43 - 1.14 * push, -1.1 - 0.68 * push, -0.14 - 0.42 * lean, 1.42 - 1.22 * push];
    p.wrist = [-0.07, 1.25 * push, -0.83 * push];
    for (const sign of [1, -1]) {
      const lead = sign === (f.stepLane?.turn || (f.backpedal ? -1 : 1));
      const step = lead ? 0.13 * push + 0.12 * brake : -0.22 * push;
      const air = lead ? ease(0, 6, t) - ease(11, 16, t) : ease(2, 8, t) - ease(13, 20, t);
      const foot = sign > 0 ? p.stepL : p.stepR;
      foot[0] += along * step;
      foot[1] = (lead ? 0.15 : 0.23) * air;
      foot[2] += across * step;
      p[sign > 0 ? 'toeL' : 'toeR'] = (lead ? 0.22 : 0.54) * air;
    }
  }

  // The same four opening beats can change direction until the first
  // portal. Tilt the sweep and shift weight before changing the strike line.
  function spatialOpener(p, f, t) {
    const at = t - f.contactTick;
    const high = f.route === 'up', low = f.route === 'down';
    const line = high ? 1 : low ? -1 : 0;
    const load = sin(PI * ease(-7, 0, at));
    const hit = ease(-4, 0, at);
    const finish = f.mode === 'finish';
    const sweep = finish || f.mode === 'cross';
    p.height += line * (0.086 * hit - 0.061 * load);
    p.head -= line * 0.13 * hit;
    p.pitch -= line * (0.15 * hit - 0.1 * load);
    p.roll += line * (sweep ? 0.14 : -0.12) * hit;
    if (f.mode === 'jab') {
      p.heightTarget = 1.3 + line * 0.25 * hit;
      p.staff -= 0.28 * load;
      p.bank -= 0.48 * load;
    } else if (f.mode === 'kick') {
      p.legR[0] -= 0.19 * line * hit;
      p.legR[2] -= (low ? 0.68 : 0.27) * load;
      p.legR[1] += 0.37 * load;
      p.bank -= 0.66 * hit;
    } else {
      const cleave = ease(-5, 2, at);
      // The last blow scoops the target up, cleaves down, or sweeps
      // horizontally. All three carry the orb on into the first portal.
      if (finish && high) p.staff = 2.49 - 1.43 * cleave;
      if (finish && low) p.staff += 0.46 * cleave;
      if (finish && !line) {
        p.staff = 1.14 + 0.59 * cleave;
        p.staffYaw = -1.33 + 1.95 * cleave;
      }
      if (finish) {
        // Start from the trailing shoulder of the cross. Let the elbow
        // lead the change of plane before the long shaft catches up.
        const join = ease(-1, 4, t);
        p.staff = lerp(1.63 - 0.31 * line, p.staff, join);
        p.staffYaw = lerp(-1.02, p.staffYaw, join);
        p.left[0] = lerp(-1.37, p.left[0], join);
        p.turn = lerp(-0.72, p.turn, join);
      } else p.staff -= line * (0.62 * cleave - 0.31);
      p.left[0] += 0.61 * line * load - 0.11 * line * hit;
      p.bank -= 0.29 * load;
    }
  }

  // Aim the little-finger edge along the cut. Separate the roll about the
  // forearm from the wrist bend so the elbow can lead the return slice.
  function knifeHand(r, edge, weight) {
    const { foreArmR: fore, handR: hand } = r.bones;
    fore.getWorldQuaternion(parentQ).invert();
    q.setFromEuler(euler.set(-PI / 2, 0, edge, 'ZXY')).premultiply(r.root.quaternion);
    hand.quaternion.slerp(parentQ.multiply(q), weight);
    const rotation = hand.quaternion;
    twistQ.set(0, rotation.y, 0, rotation.w).normalize();
    fore.quaternion.multiply(twistQ);
    rotation.premultiply(twistQ.invert());
  }

  // Keep the staff out of the striking lane as the rival comes out on
  // the opposite side. The lifted heel gives the body room to pivot.
  // Time, lateral wrist offset, vertical offset and elbow reach.
  const chopArc = [
    [2, -0.36, 0.35, 0],
    [4, -0.32, 0.34, 0.75],
    [6, 0, 0, 1],
    [7.5, 0.25, -0.24, 1],
    [9, 0, 0, 1],
    [11, -0.39, 0.25, 0.67],
    [15, -0.24, 0.13, 0],
  ];
  function portalChops(p, f, t) {
    const line = f.route === 'up' ? 1 : f.route === 'down' ? -1 : 0;
    const direction = f.stage === 0 ? 1 : -1;
    const [across, height, reach] = sample(chopArc, t);
    const roll = clamp((t - 6) / 3, 0, 1);
    const pivot = ease(0, 3, t) - ease(3, 6, t);
    const follow = ease(6, 8, t) - ease(8, 12, t);
    const strike = ease(2, 6, t) - ease(10, 16, t);
    p.height += 0.042 * pivot - 0.052 * strike + 0.038 * line * strike;
    p.waist = 0.12 + 0.21 * strike + 0.13 * follow;
    p.turn = 0.19 - 0.42 * pivot + 0.43 * strike + 0.38 * follow;
    p.pitch = (0.13 - 0.1 * line) * strike - 0.12 * height * direction;
    p.roll = 0.13 * reach - 0.21 * direction * follow;
    p.drive = 0.082 * reach;
    p.head = -0.11 * line * strike;
    p.headRoll = 0.07 * direction * follow;
    p.stepL = [0.09 - 0.15 * strike, 0.08 * pivot, 0.047];
    p.stepR = [-0.12 + 0.25 * strike, 0.12 * pivot, -0.049];
    p.toeR = 0.35 * pivot;
    p.left = [0.02 + 0.58 * strike, -1.28 + 0.39 * reach, 0.46 + 0.19 * pivot, 0.19];
    p.staff = 0.23 - 0.89 * strike + 0.28 * follow;
    p.bank = -0.24 - 0.44 * pivot - 0.23 * follow;
    p.right = [-0.67 - 0.78 * reach, -1.82 + 1.59 * reach, -0.38 - 0.59 * pivot, -0.23];
    p.wrist = [-0.06, 0.52 * direction, -0.16];
    // The physical body remains at the entrance until frame four.
    p.strike = reach * ease(3, 4, t);
    p.heightTarget = 1.27 + 0.18 * line + direction * height;
    p.cutOffset = across;
    p.knife = ease(1, 5, t) - ease(10, 15, t);
    p.edge = direction * 0.77 + PI * (direction > 0 ? -roll : roll - 1);
    p.recover = ease(13, f.move[2] - 1, t);
  }

  // The chain's attack clock stays on zero while the opponent travels
  // back along their path. Run the staff loop in reverse and pull the
  // hand to the shoulder. Land on the first pose of the next staff cut.
  function recallGesture(p, f, recall, sub) {
    const u = clamp((recall.t + sub) / recall.duration, 0, 1);
    const draw = ease(0.16, 0.73, u);
    const lift = sin(PI * u);
    const pull = draw - ease(0.74, 1, u);
    spatialChain(p, f, 0);
    sweepStaff(p, reverseSweep, 12 * (1 - ease(0, 1, u)));
    p.height += 0.054 * lift;
    p.turn += 0.36 * (1 - draw) - 0.5 * pull;
    p.waist += 0.17 * (1 - draw) - 0.19 * pull;
    p.pitch -= 0.16 * lift;
    p.roll += 0.11 * lift;
    p.headRoll -= 0.12 * lift;
    p.drive -= 0.08 * lift;
    p.right[0] -= 1.69 * (1 - draw) + 0.36 * pull;
    p.right[1] += 1.27 * (1 - draw) - 0.92 * pull;
    p.right[2] -= 0.21 * pull;
    p.wrist = [-0.09, 1.31 * (1 - draw), -1.09 * (1 - u)];
  }

  // Double contacts alternate the staff with the free palm. Stages 0
  // and 2 cross the portal at tick 1. Stages 1 and 3 echo the S+U staff
  // loop, drawing the rival back on tick 3 before the next strike.
  function spatialChain(p, f, t) {
    const [first, second, end] = f.move;
    const { stage, finisher } = f;
    const recall = stage === 1 || stage === 3;
    const line = f.route === 'up' ? 1 : f.route === 'down' ? -1 : 0;
    const staffAt = stage === 0 ? second : first;
    const palmAt = stage === 0 ? first : second;
    const wind = recall ? sin(PI * ease(-1, first + 1, t)) : 0;
    const follow = ease(staffAt, staffAt + 4, t);
    const staff = ease(staffAt - 4, staffAt, t) * (finisher ? 1 : 1 - follow);
    const palm = finisher ? 0 : ease(palmAt - 4, palmAt, t) - ease(palmAt + 0.4, palmAt + 5, t);
    const strike = staff + palm;
    const pivot = palm - staff;
    const drive = ease(0, first, t) - ease(second, second + 6, t);
    const high = Math.max(0, line), low = Math.max(0, -line);
    p.height += (high * 0.077 - low * 0.12 - 0.035) * drive + 0.05 * wind;
    p.drive = 0.092 * strike - 0.12 * wind;
    p.waist = 0.34 * pivot + 0.21 * wind;
    p.turn = 0.66 * pivot + 0.39 * wind - 0.18 * follow;
    p.roll = 0.16 * pivot + 0.12 * wind - 0.08 * line * drive;
    p.pitch = (0.14 - line * 0.23) * strike - 0.19 * wind;
    p.head = -0.13 * line * drive + 0.09 * wind;
    p.headRoll = -0.12 * wind;
    p.stepL = [0.11 - 0.16 * pivot, 0.11 * wind, 0.08];
    p.stepR = [-0.13 + 0.19 * pivot, 0.085 * drive, -0.11];
    if (f.airborne) {
      p.legL = [-0.61 - 0.41 * staff, 1.06 - 0.44 * staff, 0.16, 0.32];
      p.legR = [0.33 - 0.62 * palm, 0.65 + 0.45 * palm, -0.22, 0.39];
    }
    p.right = [0.21 - 1.69 * palm, -1.54 + 1.37 * palm, -0.42 - 0.42 * wind, -0.27 * palm];
    p.wrist = [-0.09, 1.43 * palm, -1.16 * palm];
    p.strike = palm;
    p.heightTarget = 1.22 + 0.24 * line;
    if (recall) {
      sweepStaff(p, reverseSweep, Math.min(12, 12 * t / first));
      p.staff += 0.71 * follow;
      p.bank += 0.23 * follow;
      p.left[0] += 0.67 * follow;
    } else {
      // Palm then thrust on the first crossing, a wide backhand then
      // palm on the second. The staff clears the returning right arm.
      const thrust = stage === 0;
      const arc = ease(staffAt - 5, staffAt + 4, t);
      p.left = [0.12 - 1.24 * staff, -1.19 + 0.82 * staff, 0.51 - 0.24 * staff, 0.22];
      p.staff = thrust ? -0.53 + 2.11 * ease(first - 1, second, t) : 1.28 + 0.61 * arc;
      p.bank = thrust ? -0.47 + 0.61 * staff : -0.22 + 0.44 * arc;
      p.staffYaw = thrust ? 0.41 * palm : 1.42 - 2.29 * arc;
    }
    p.staff += (0.21 - 0.49 * line) * staff - 0.47 * line * follow;
    p.left[0] += (0.18 * low - 0.27 * high) * staff;
    if (finisher) {
      // Match the knockback. Scoop from below, send the opponent
      // sideways, or drive the orb straight down through the spike.
      const cut = ease(first - 4, first + 3, t);
      if (high) {
        p.staff += 1.26 * sin(PI * ease(first - 6, first + 1, t)) - 0.92 * follow;
        p.left[0] -= 1.36 * follow;
      } else if (!low) {
        p.staffYaw += 1.14 * sin(PI * ease(first - 8, first, t)) - 0.83 * follow;
        p.staff -= 0.79 * follow;
        p.roll -= 0.17 * cut;
      } else {
        p.pitch += 0.21 * follow;
        p.staff -= 0.5 * follow;
        p.drive += 0.11 * cut;
      }
    }
    p.recover = ease(second + 2, end - 1, t);
  }

  // W opens the guard from below. Chamber the knee before extending the
  // heel and let the shoulders travel back as the leg rises past the chin.
  const risingHeel = [
    [-7, -0.48, 1.09, -0.14, 0.08],
    [-4, -1.69, 1.92, -0.23, 0.46],
    [-2, -1.94, 0.92, -0.28, 0.44],
    [0, -2.17, 0.14, -0.08, 0.18],
    [2, -2.47, 0.18, 0.13, 0.31],
    [5, -1.45, 1.64, -0.2, 0.4],
    [9, -0.46, 0.84, -0.19, 0.12],
  ];
  function skyKick(p, at) {
    const chamber = ease(-8, -4, at) - ease(-4, -1, at);
    const arc = ease(-4, 1, at) - ease(2, 9, at);
    p.height = 0.864 - 0.115 * chamber + 0.059 * arc;
    p.turn = 0.42 - 1.21 * arc;
    p.waist = 0.13 + 0.19 * chamber - 0.24 * arc;
    p.pitch = 0.16 * chamber - 0.63 * arc;
    p.roll = -0.32 * arc;
    p.head = -0.14 * arc;
    p.drive = 0.12 * arc;
    p.legR = sample(risingHeel, at);
    p.stepL = [0.04, 0, 0.06];
    p.toeL = 0.24 * arc;
    p.right = [-0.61 + 1.28 * arc, -1.64 + 1.37 * arc, -0.54 - 0.86 * arc, -0.19];
    p.left = [0.09 + 0.62 * arc, -1.21 + 0.81 * arc, 0.37 + 0.83 * arc, 0.16];
    p.staff = -0.32 - 1.06 * arc + 0.81 * ease(1, 5, at);
    p.bank = -0.18 - 0.52 * chamber;
  }

  // S hooks the near ankle. The returning hook travels the opposite way
  // on tap three. Let the free arm lead the hips around the planted foot.
  function lowHook(p, at, direction) {
    const sink = ease(-6, -1, at) - ease(3, 9, at);
    const sweep = direction * (ease(-5, -2, at) - 2 * ease(-2, 2, at) + ease(3, 9, at));
    p.height = 0.86 - 0.25 * sink;
    p.waist = -0.53 * sweep + 0.16;
    p.turn = -0.64 * sink - 0.71 * sweep;
    p.roll = -0.32 * direction * sink;
    p.pitch = 0.26 * sink;
    p.drive = 0.068 * sink;
    p.headRoll = 0.19 * sweep;
    p.stepL = [-0.17, 0, 0.12];
    p.legR = [-0.6 - 0.63 * sink, 1.07 - 0.92 * sink, -0.22 + 0.43 * sweep, 0.23];
    p.right = [0.19 + 0.43 * sweep, -1.19 + 0.86 * sink, -0.28 - 1.07 * sink, -0.33];
    p.left = [-0.4 + 0.53 * sweep, -1.27 + 0.29 * sink, 0.64 + 0.47 * sink, -0.22];
    p.staff = -0.51 - 0.94 * sink;
    p.staffYaw = 0.39 * sweep;
    p.bank = -0.31 - 0.23 * sink;
  }

  // Each arc is keyed relative to impact so the same grip can follow the
  // first launch, either gate or the last temporal pull.
  const loftStaff = [
    [-6, -0.47, -0.89, 0.37, 0.14, 1.52, 0.11, 0],
    [-3, -0.21, -0.75, 0.42, 0.12, 2.37, -0.18, 0.28],
    [0, -0.67, -0.46, 0.29, 0.18, 1.31, 0.05, -0.12],
    [3, -1.91, -0.43, 0.36, 0.18, 0.23, 0.19, -0.31],
    [8, -1.16, -0.98, 0.41, 0.19, 0.49, -0.29, -0.54],
  ];
  const dropStaff = [
    [-10, -0.47, -0.89, 0.37, 0.14, 1.52, 0.11, 0],
    [-6, -1.17, -0.72, 0.47, 0.19, 1.04, -0.24, 0.17],
    [-3, -2.29, -0.65, 0.48, 0.21, 0.19, -0.34, 0.28],
    [0, -1.63, -0.27, 0.22, 0.29, 1.42, 0.08, -0.12],
    [3, -0.42, -0.32, 0.29, 0.35, 2.36, 0.19, -0.36],
    [8, -0.16, -1.09, 0.37, 0.11, 1.54, -0.14, -1.13],
  ];
  const rakeStaff = [
    [-5, 0.27, -0.78, 0.75, 0.21, 1.8, -0.24, 1.59],
    [-2, 0.13, -0.84, 0.63, 0.55, 2.18, -0.08, 0.94],
    [0, -0.28, -0.51, 0.38, 0.43, 2.04, 0.11, -0.29],
    [3, -0.72, -0.64, 0.24, -0.57, 1.96, 0.07, -1.65],
    [9, -0.64, -1.18, 0.71, -0.29, 0.61, -0.32, -0.34],
  ];
  function staffArc(p, track, at) {
    const lift = track === loftStaff;
    const rake = track === rakeStaff;
    const wind = ease(-6, -3, at) - ease(-3, 0, at);
    const through = ease(-4, 2, at) - ease(4, 11, at);
    const swing = through - wind;
    p.waist = 0.13 - (rake ? 0.69 : 0.45) * swing;
    p.turn = 0.25 - (rake ? 1.18 : 0.84) * swing;
    p.pitch = (lift ? -0.26 : 0.47) * swing;
    p.roll = (rake ? -0.28 : 0.22) * through;
    p.height = lift ? 0.88 - 0.18 * wind + 0.07 * through
      : 0.87 - 0.27 * through - (rake ? 0.22 : -0.12) * wind;
    p.drive = 0.12 * through - 0.08 * wind;
    p.head = lift ? -0.22 * through : 0.24 * through;
    p.stepL = [0.08 + 0.23 * through, 0.14 * wind, 0.067];
    p.stepR = [-0.11 - 0.25 * through, 0, -0.092];
    p.right = [-0.68 + 1.51 * through, -1.49 + 1.11 * through, -0.42 - 0.69 * through, -0.14];
    sweepStaff(p, track, at);
  }
  function risingHand(p, at) {
    const rise = ease(-4, 2, at);
    const hit = ease(-3, 0, at) - ease(0.1, 3, at);
    p.strike = hit;
    p.heightTarget = 0.77 + 0.71 * rise;
    p.knife = ease(-4, -1, at) - ease(2, 6, at);
    p.edge = -0.95;
    p.height = 0.76 + 0.16 * rise;
    p.drive = 0.102 * rise;
    p.head = -0.23 * rise;
    p.waist = 0.39 * rise;
    p.turn = -0.39 + 1.07 * rise;
    p.roll = 0.18 * rise;
    p.pitch = 0.33 - 0.57 * rise;
    p.right = [0.07 - 2.31 * rise, -1.74 + 1.49 * rise, -0.3, -0.37 * rise];
    p.wrist = [-0.07, 0.9 * rise, -0.27];
    p.left = [0.26 + 0.31 * rise, -1.08 + 0.36 * rise, 0.62, 0.18];
    p.staff = -0.67;
    p.bank = -0.24;
  }

  function verticalStaff(p, f, b, clock, t) {
    const up = f.route === 'up';
    const at = t - f.contactTick;
    if (f.mode === 'chain') {
      if (b.staffRecall) {
        recallGesture(p, f, b.staffRecall, clock.sub);
        return;
      }
      if (f.finisher) {
        staffArc(p, up ? loftStaff : dropStaff, at);
        const peak = ease(-9, -3, at) - ease(-3, 2, at);
        if (up) {
          p.stepR[1] += 0.18 * ease(0, 4, at);
          p.toeR = 0.5 * ease(-1, 4, at);
        } else {
          p.stepR = [-0.2 + 0.49 * peak, 0.33 * peak, -0.12];
          p.stepL = [0.17 - 0.55 * peak, 0.17 * peak, 0.18];
          p.toeL = 0.47 * peak;
          p.pitch += 0.23 * ease(0, 4, at);
        }
      } else {
        // The lower body anticipates the second strike while the arm
        // completes the first one. Contacts stay on frames six and nine.
        const gate = f.stage !== 1;
        const kick = gate ? at - 3 : at;
        const arm = gate ? at : at - 3;
        if (up && gate) {
          skyKick(p, kick);
          p.drive -= 0.13 * ease(-3, 0, kick);
          if (arm < 3) {
            const heel = ease(0, 3, arm);
            const { height, pitch, turn, roll, left, right, staff } = p;
            risingHand(p, arm);
            p.height = lerp(p.height, height, heel);
            p.pitch = lerp(p.pitch, pitch, heel);
            p.turn = lerp(p.turn, turn, heel);
            p.roll = lerp(p.roll, roll, heel);
            p.left = p.left.map((x, i) => lerp(x, left[i], heel));
            p.right = p.right.map((x, i) => lerp(x, right[i], heel));
            p.staff = lerp(p.staff, staff, heel);
            p.knife *= 1 - heel;
          }
        } else if (up) {
          risingHand(p, arm);
          sweepStaff(p, loftStaff, at);
          p.pitch -= 0.23 * ease(-4, 0, at);
          p.legL = [-1.16, 1.42, 0.24, 0.42];
          p.legR = [0.24, 0.73, -0.21, 0.37];
        } else {
          lowHook(p, kick, f.stage === 0 ? 1 : -1);
          if (gate) p.drive -= 0.11 * ease(-3, 0, kick);
          sweepStaff(p, gate ? dropStaff : rakeStaff, arm);
          const chop = ease(-5, -2, arm) - ease(0, 3, arm);
          // Let the staff emerge from the end of the low sweep. Wind
          // up over all six frames of the turn before catching the fall.
          if (gate) {
            p.staffYaw -= 1.37 * (1 - ease(-6, -2, arm));
            p.staff += 0.79 * (1 - ease(-6, -2, arm));
          }
          p.height += (gate ? 0.17 : -0.075) * chop;
          p.pitch -= (gate ? 0.36 : -0.28) * chop;
          p.turn -= 0.43 * ease(-3, 1, arm);
        }
        if (gate) {
          const pivot = sin(PI * ease(0, 5, t));
          p.stepL[1] += 0.14 * pivot;
          p.turn -= 0.31 * pivot;
          p.gaze = -0.32 * pivot;
        }
      }
      p.recover = ease(13, f.move[2] - 1, t);
    } else {
      if (f.mode === 'jab') {
        if (up) risingHand(p, at);
        else {
          angelPose(p, f, b, clock, t);
          const lunge = ease(-5, 0, at) - ease(2, 8, at);
          p.height -= 0.23 * lunge;
          p.pitch += 0.34 * lunge;
          p.heightTarget = 0.83;
          p.stepL[0] -= 0.17 * lunge;
          p.staff -= 0.64 * lunge;
        }
      } else if (f.mode === 'kick') {
        if (up) skyKick(p, at);
        else lowHook(p, at, 1);
      } else if (f.mode === 'cross') {
        if (up) staffArc(p, loftStaff, at);
        else lowHook(p, at, -1);
      } else if (up) {
        risingHand(p, at);
        p.palmFinish = true;
      } else staffArc(p, rakeStaff, at);
      p.recover = ease(4, f.move[2] - f.contactTick - 1, at);
    }
  }

  // Drive the victim from the same contact clock as the recorded flight.
  // Both the trip and the arch then unwind with the actual body on recall.
  function staffRecoil(p, hit, t) {
    const lift = hit.staffRoute === 'up';
    const falling = hit.staffStage !== 1 && hit.attack === 'chain' && !hit.slice;
    const pull = ease(-1, 6, t) * (1 - ease(11, 17, t));
    if (lift) {
      p.pitch -= 0.39 * pull;
      p.head -= 0.31 * pull;
      p.turn += 0.22 * pull;
      p.stepR = [-0.29, 0.32 * pull, -0.08];
      p.stepL = [0.27, 0.09 * pull, 0.19];
    } else if (falling) {
      p.pitch = 0.59 + 0.4 * pull;
      p.head = 0.38;
      p.left[0] = -0.64;
      p.right[0] = -0.39;
    } else {
      p.height -= 0.38 * pull;
      p.pitch -= 0.58 * pull;
      p.roll -= 0.41 * pull;
      p.drive -= 0.16 * pull;
      p.stepR = [0.68 * pull, 0.24 * pull, -0.18];
      p.stepL = [0.39 * pull, 0.36 * pull, 0.12];
    }
  }

  function spatialPose(p, f, b, clock, t) {
    if (b.staffBranch?.(f) && ['jab', 'kick', 'cross', 'finish', 'chain'].includes(f.mode)) {
      verticalStaff(p, f, b, clock, t);
      return true;
    }
    if (f.mode === 'guardDash') instinctGlide(p, f, b, clock, t);
    else if (f.mode === 'fan') wallPose(p, f, t);
    else if (f.mode === 'step' && b.rewind?.mini) reversePose(p, t);
    else if (f.mode === 'chain' && f.route !== 'air') {
      if (b.spatialRecall && (f.stage === 0 || f.stage === 2)) portalChops(p, f, t);
      else if (b.spatialRecall && b.staffRecall) recallGesture(p, f, b.staffRecall, clock.sub);
      else spatialChain(p, f, t);
    } else if (['jab', 'kick', 'cross', 'finish'].includes(f.mode)) {
      angelPose(p, f, b, clock, t);
      spatialOpener(p, f, t);
    } else return false;
    return true;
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
      if (guard && f.suppressed) {
        // Without Instinct, brace the staff across the body and give ground
        // through the knees on each block. Footwork still tracks movement.
        const brace = ease(0, 9, f.stun);
        p.height -= 0.09 + 0.06 * brace;
        p.pitch = 0.16 + 0.12 * brace;
        p.turn = -0.32;
        p.right = [-0.85 + 0.22 * brace, -1.21, -0.31, 0.22];
        p.left = [-0.71, -1.78, 0.24, -0.44];
        p.staff = 0.09;
        p.bank = -0.93 + 0.16 * brace;
        return true;
      }
      if (b.portrait) {
        // A teasing raised finger. The staff slopes past the far shoulder
        // and the wrist responds half a beat after the head tilts.
        const tip = sin(phase * 0.63);
        p.turn = 0.265 + 0.052 * tip;
        p.waist = 0.32;
        p.roll = -0.08 + 0.02 * sway;
        p.pitch = 0.066;
        p.head = 0.087 + 0.024 * sway;
        p.gaze = -0.09 + 0.022 * tip;
        p.headRoll = 0.14 - 0.04 * tip;
        p.left = [-0.04, -1.17 + 0.05 * sway, 0.23, -0.38];
        p.right = [-0.86 + 0.055 * sway, -2.19 - 0.07 * tip, -0.48, -0.62];
        p.wrist = [-0.12 - 0.055 * tip, -0.14, 0.3];
        p.bank = -0.155 + 0.02 * sway;
        p.staff = -0.61;
        return true;
      }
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
    if (mode === 'riposte') {
      // Duck out of the incoming line. The hips turn back first, the
      // palm arrives on contact and the long staff trails the shoulder.
      const side = (f.dodgeSide || 1) * f.face;
      const at = t - f.contactTick;
      const [sink, slip, turn, reach, drag] = sample(
        [
          [-5, 0.14, 0.11, -0.17, 0, 0.03],
          [-3, 1, 1, -0.51, 0.08, 0.42],
          [-1, 0.6, 0.57, 0.39, 0.79, 1],
          [0, 0.23, 0.16, 0.86, 1, 0.84],
          [2, 0.06, -0.1, 0.91, 0.97, 0.22],
          [5, 0.26, -0.06, 0.17, 0.44, -0.21],
          [9, 0.12, 0, -0.24, 0.13, -0.06],
          [14, 0, 0, 0.31, 0, 0],
        ],
        at,
      );
      p.height = 0.91 - 0.16 * sink;
      p.sway = -side * 0.096 * slip;
      p.waist = 0.52 * turn + 0.19 * slip;
      p.turn = turn;
      p.pitch = -0.23 * slip + 0.19 * reach;
      p.roll = side * (0.46 * slip - 0.055 * reach);
      p.drive = -0.098 * sink + 0.084 * reach;
      p.head = 0.05 - 0.11 * slip;
      p.headRoll = side * 0.19 * slip;
      p.right = [0.14 - 1.55 * reach, -1.87 + 1.69 * reach, -0.27 - 0.23 * slip, -0.42 * reach];
      p.wrist = [-0.13, 1.49 * reach, -1.23 * reach];
      p.left = [0.12 + 0.52 * reach, -1.13 + 0.24 * drag, 0.47 + 0.42 * sink, 0.22];
      p.staff = 0.68 * drag - 0.83 * reach;
      p.bank = -0.24 - 0.37 * drag;
      p.stepL = [-0.19, side < 0 ? 0.08 * sink : 0, 0.06 + 0.1 * slip];
      p.stepR = [0.21, side > 0 ? 0.08 * sink : 0, -0.08 - 0.1 * slip];
      p.strike = ease(-3, 0, at) * (1 - ease(0.7, 4, at));
      p.heightTarget = 1.19;
      p.recover = ease(9, f.move[2] - 1, t);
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
    const locked =
      (f.mode === 'super' && f.id === 1) ||
      (b.sixPaths && f.mode === 'barrage' && f.id === 5 && f.t >= 14);
    const axis = locked && f.aim ? f.aim : (f.axis ?? b.axis);
    const stagger = (f.mode === 'down' || f.mode === 'hit') && f.reaction;
    const travel = f.mode === 'dash' && !f.tagged && f.travelYaw != null;
    const target = stagger
      ? atan2(-stagger.x, -stagger.z)
      : travel
        ? f.travelYaw
        : atan2(axis.x * f.face, axis.z * f.face);
    // Turn during the flash or crow swarm while the target still
    // looks at the spot where their opponent disappeared.
    const crossed = f.mode === 'caught' && f.throwCrossed;
    const delta = target + (crossed ? PI : 0) - body.rotation.y;
    const angle = atan2(sin(delta), cos(delta));
    const dashing = f.mode === 'dash' || (f.mode === 'guardDash' && f.stepLane?.arc);
    const rate = stagger ? 0.27 : dashing ? 0.84 : f.move ? 0.67 : 0.53;
    const crosses = !f.id || (b.sixPaths && f.id === 3);
    const snap = reset || f.hidden || (crosses && f.mode === 'throw' && f.t >= 18 && f.t < 22);
    const amount = snap ? 1 : 1 - Math.exp(-rate * dt);
    // Let the head lead a portal turn, then settle square to the new
    // position before the first chop. No root translation is required.
    const pivot =
      f.id === 1 && b.spatialRecall && f.mode === 'chain' &&
      (f.stage === 0 || f.stage === 2) && f.route !== 'air';
    const travelLimit = pivot && !snap
      ? 0.84 * dt
      : snap || f.move || f.mode === 'dash' ? PI : 0.472 * dt;
    const step = clamp(angle * amount, -travelLimit, travelLimit);
    body.rotation.y += step;
    return angle - step;
  }
  // Feet are driven by the displacement after collision. The root keeps
  // looking at the opponent while each step follows the travel heading.
  function guardSteps(p, f, b, clock, join) {
    if (!f.strideStep || f.travelYaw == null) return;
    const axis = f.axis ?? b.axis;
    const angle = f.travelYaw - atan2(axis.x * f.face, axis.z * f.face);
    const across = sin(angle),
      forward = cos(angle);
    const phase = 1 + f.stride - f.strideStep * (1 - clock.sub);
    const cycle = f.id === 1 ? 210 / (143 * 1.08) : 184 / 143;
    const swing = cos(2 * PI * phase),
      lift = sin(2 * PI * phase);
    const w = f.id === 1,
      quiet = f.id === 3 || f.id === 4,
      charging = f.mode === 'charge',
      guard = f.mode === 'guard' || charging,
      slow = w || quiet;
    const stance = slow ? 0.442 : 0.385;
    const bounce = 0.5 - 0.5 * cos(4 * PI * (phase - stance / 2));
    const weight = ease(0.0003, 0.021, f.strideStep) * join;
    const h = w ? 0.844 : quiet ? 0.821 : 0.708;
    p.height = lerp(p.height, h + (slow ? 0.027 : 0.053) * bounce, weight);
    p.waist = weight * (0.24 * across - 0.086 * swing);
    p.turn += weight * ((guard ? 0.08 : 0.16) * swing + 0.1 * across);
    p.pitch += 0.082 * forward * weight;
    p.roll -= weight * (0.038 * lift + 0.1 * across);
    if (!guard) {
      if (w) {
        p.left = [0.05 + 0.18 * swing, -1.18 + 0.08 * lift, 0.34, 0];
        p.right = [0.24 - 0.64 * swing, -0.79 + 0.22 * lift, -0.26, 0.1];
        p.staff = -0.25 - 0.087 * swing;
        p.bank = -0.095;
      } else if (quiet) {
        p.left = [0.31 + 0.24 * swing, -0.41, 0.28, -0.16];
        p.right = [0.29 - 0.26 * swing, -0.37, -0.28, 0.16];
        p.pitch += 0.15 * weight * forward;
      } else {
        const run = ease(0.24, 0.94, forward);
        p.pitch += 0.27 * run;
        p.turn *= 0.39;
        p.left = [0.12 + 0.94 * run + 0.43 * swing, -0.56 + 0.12 * lift, 0.43 + 0.08 * lift, -0.18];
        p.right = [
          0.12 + 0.96 * run - 0.43 * swing,
          -0.56 - 0.12 * lift,
          -0.44 + 0.08 * lift,
          0.18,
        ];
        p.staff = f.id === 2 ? -1.91 : 4.1;
        p.bank = 0.54;
      }
    } else if (charging) {
      // Move the weight under the charge without dropping a seal or staff.
      p.turn -= 0.046 * swing * weight;
      p.pitch += 0.13 * forward * weight;
      if (w) p.staff -= 0.058 * swing * weight;
    } else if (quiet || !f.id) {
      p[quiet ? 'right' : 'left'][0] += (quiet ? -0.19 : 0.26) * swing;
    } else if (w) {
      p.staff -= 0.078 * swing;
      p.right[0] -= 0.33 * swing;
    }
    p.striding = join;
    for (const side of [-1, 1]) {
      const u = (phase + (side === 1 ? 0 : 0.5)) % 1;
      const flight = clamp((u - stance) / (1 - stance), 0, 1);
      const arc = sin(PI * flight);
      const delta = cycle * (stance / 2 - u + flight * flight * (3 - 2 * flight));
      const name = side === 1 ? 'L' : 'R',
        key = 'step' + name;
      const x = side * (0.052 + 0.057 * arc) + across * delta * 0.87;
      p[key] = [
        lerp(p[key][0], forward * delta + side * (0.011 + 0.113 * Math.abs(across)), weight),
        (slow ? 0.119 : guard ? 0.18 : 0.233) *
          arc *
          arc *
          (1 + 0.21 * sin(2 * PI * flight)) *
          weight,
        lerp(p[key][2], x, weight),
      ];
      p['toe' + name] = (slow ? 0.25 : 0.57) * arc * arc * (1 - flight) * weight;
      p['plant' + name] = flight === 0;
    }
  }
  // A foot leaves the ground heel first. Fold the calf, drive the knee
  // past its partner and unfold the shin just before the next contact.
  // The heel and the wrist pass the body at different times.
  const sprintLeg = [
    // phase   forward (cycle lengths)   lift   ankle pitch   width
    [0.28, -0.134, 0, 0, 0],
    [0.34, -0.194, 0.076, 0.46, 0.008],
    [0.43, -0.274, 0.232, 0.99, 0.024],
    [0.53, -0.267, 0.411, 1.26, 0.037],
    [0.605, -0.181, 0.438, 1.08, 0.04],
    [0.702, -0.016, 0.348, 0.73, 0.03],
    [0.79, 0.138, 0.246, 0.32, 0.012],
    [0.87, 0.217, 0.155, -0.04, 0.003],
    [0.937, 0.204, 0.065, -0.18, 0],
    [1, 0.146, 0, 0, 0],
    [1.06, 0.086, 0, 0, 0],
  ];
  const runningBody = [
    // phase   pelvis   lean   shoulder dip
    [-0.087, 0.899, 0.403, -0.01],
    [0, 0.839, 0.416, -0.016],
    [0.125, 0.766, 0.52, 0.041],
    [0.217, 0.79, 0.492, 0.061],
    [0.335, 0.862, 0.421, 0.028],
    [0.413, 0.899, 0.403, -0.01],
    [0.5, 0.839, 0.416, -0.016],
    [0.625, 0.766, 0.52, 0.041],
  ];
  const armDrive = [
    // phase    upper arm   flexion   abduction   wrist
    [-0.16, 0.24, -0.89, 0.23, -0.18],
    [-0.04, 0.76, -0.59, 0.32, -0.09],
    [0.088, 0.94, -0.36, 0.39, 0.01],
    [0.242, 0.47, -0.81, 0.32, 0.13],
    [0.38, -0.49, -1.37, 0.214, 0.22],
    [0.537, -1.03, -1.54, 0.198, 0.03],
    [0.626, -0.93, -1.63, 0.165, -0.087],
    [0.74, -0.42, -1.37, 0.17, -0.19],
    [0.84, 0.24, -0.89, 0.23, -0.18],
    [0.96, 0.76, -0.59, 0.32, -0.09],
    [1.088, 0.94, -0.36, 0.39, 0.01],
  ];
  // Blend actual footfalls between a full stride and two short fencing
  // steps. A sideways shuffle moves across the body, a retreat rolls back
  // onto the rear foot. Neither forces the fighter to sprint into a guard.
  function runCycle(p, f, clock, heading) {
    const gait = f[footwork];
    if (!gait) return;
    const { sub } = clock;
    const { near, shuffle, yaw, length, step } = gait;
    const w = f.id === 1,
      sword = f.id === 2,
      cloak = f.id === 3 || f.id === 4;
    const phase = (1 + gait.phase - step * (1 - sub)) % 1;
    const run = gait.run * ease(-1, 5, f.t + sub);
    const swing = cos(2 * PI * (phase - 0.035));
    const lag = sin(2 * PI * (phase - 0.044));
    const [high, lean, dip] = sample(runningBody, phase % 0.5);
    const change = atan2(sin(yaw - heading), cos(yaw - heading));
    const stride = length / (143 * (w ? 1.08 : 1));
    const shift = 1 - run;
    // Bring the hands up before reaching the opponent. Keep a breathing
    // stance on wall contact, even when the player keeps holding forward.
    if (near > 0) {
      p.drive -= (w ? 0.078 : 0.11) * near;
      p.pitch -= (w ? 0.025 : sword ? 0.088 : 0.117) * near;
      p.left[0] += (w ? 0.22 : 0.15) * near;
      p.left[2] += (w ? 0.32 : 0.23) * near;
      p.stepL[0] -= 0.083 * near;
      if (sword) {
        p.right[0] += 0.87 * near;
        p.right[2] -= 0.28 * near;
        p.staff += 1.98 * near;
        p.staffYaw += 0.26 * near;
        p.bank -= 0.5 * near;
      }
      if (w) p.bank -= 0.29 * near;
    }
    if (!shuffle) return;
    const pressure = shift * shuffle;
    p.height = lerp(
      p.height - (0.032 - 0.024 * cos(4 * PI * phase)) * pressure,
      w ? 0.835 + 0.46 * (high - 0.766) : high,
      run,
    );
    p.pitch = lerp(
      p.pitch + 0.034 * pressure,
      w
        ? 0.077 + 0.21 * (lean - 0.4)
        : cloak
          ? 0.314 + 0.47 * (lean - 0.4)
          : lean + (sword ? -0.028 : 0.054),
      run,
    );
    p.drive = lerp(p.drive, w ? 0 : 0.024, run);
    p.turn = lerp(
      p.turn + 0.094 * swing * pressure,
      (w ? 0.137 : sword ? 0.322 : cloak ? 0.148 : 0.273) * swing +
        (sword ? -0.217 : cloak ? -0.152 : 0),
      run,
    );
    p.waist = lerp(p.waist - 0.12 * swing * pressure, -(w ? 0.12 : 0.215) * swing, run);
    p.roll = lerp(
      p.roll + 0.046 * lag * pressure,
      -0.067 * lag + (sword ? -0.055 : 0) + dip * 0.51 * swing,
      run,
    );
    p.head = lerp(p.head, w ? 0.038 : 0.034 + dip * 0.59, run);
    p.gaze = lerp(p.gaze ?? 0, 0.056 * swing, run);
    p.headRoll = lerp(p.headRoll ?? 0, -0.036 * lag, run);
    p.sway = lerp(0.039, 0.023, run) * lag * shuffle;
    p.striding = shuffle * ease(0, 4, f.t + sub);
    for (const s of [1, -1]) {
      const u = (phase + (s > 0 ? 0 : 0.5)) % 1;
      const key = s > 0 ? 'stepL' : 'stepR';
      const [z, , x] = p[key];
      // From contact to mid-stance this is exactly minus root velocity.
      const [reach, lift, toe, width] = u <= 0.28 ? [0.146 - u, 0, 0, 0] : sample(sprintLeg, u);
      const flight = ease(0.38, 1, u);
      const short = 0.188 - u + flight;
      const progress = stride * lerp(short, reach, run);
      const bob = sin(PI * flight);
      p[key] = [
        lerp(z, z * shift + progress * cos(change), shuffle),
        shuffle * lerp((w ? 0.074 : 0.112) * bob, lift * (w ? 0.6 : 1), run),
        lerp(x, lerp(x * 0.78, s * (0.008 + width), run) + progress * sin(change), shuffle),
      ];
      p[s > 0 ? 'toeL' : 'toeR'] = lerp(0.19 * bob, toe * (w ? 0.69 : 1), run) * shuffle;
      const arm = s > 0 ? 'left' : 'right';
      const [upper, bend, out, hand] = sample(armDrive, u);
      let target;
      if (w) {
        target =
          s > 0
            ? [0.02 + 0.16 * upper, -1.16 + 0.17 * bend, 0.41, -0.11]
            : [0.19 + 0.62 * upper, -0.46 + 0.42 * bend, -0.216, 0.14];
      } else if (cloak) {
        // Keep the left sleeve tucked across the sternum. The exposed
        // arm carries most of the counter-swing under the heavier robe.
        target =
          s > 0
            ? [-0.36 + 0.18 * upper, -1.68 + 0.21 * bend, 0.16 + 0.054 * lag, 0.71]
            : [0.17 + 0.67 * upper, -0.16 + 0.57 * bend, -0.18 - 0.26 * out, 0.14 + 0.28 * hand];
      } else if (sword && s < 0) {
        // Low trailing point. Never let the upper arm and the pitched
        // chest sum to a backward overhead reach.
        target = [
          0.415 + 0.354 * upper,
          -0.41 + 0.14 * bend,
          -0.39 - 0.21 * out,
          0.08 + 0.16 * hand,
        ];
      } else if (!sword && s < 0) {
        target = [0.218 + 0.63 * upper, -0.27 + 0.35 * bend, -0.4 - 0.31 * out, 0.09 + 0.15 * hand];
      } else {
        target = [upper, bend, out + 0.087, -0.085 + 0.56 * hand];
      }
      p[arm] = p[arm].map((a, i) =>
        lerp(a + pressure * (i === 0 ? 0.18 * upper : i === 1 ? 0.083 * bend : 0), target[i], run),
      );
      if (s < 0) p.wrist = [run * (hand - 0.076), run * 0.06, run * hand];
    }
    if (w) {
      p.staff = lerp(p.staff, -0.41 - 0.115 * lag, run);
      p.bank = lerp(p.bank, -0.22 + 0.05 * swing, run);
    } else if (sword) {
      // Cross the angle boundary behind the body, away from the other
      // fighter. Keep the hilt inside the palm through the whole change.
      p.staff = lerp(p.staff, 4.265 + 0.119 * swing, run);
      p.staffYaw = lerp(p.staffYaw, -0.09 + 0.13 * lag, run);
      p.bank = lerp(p.bank, 0.19 + 0.12 * lag, run);
    } else {
      p.staff = lerp(p.staff, 3.93 + 0.17 * lag, run);
      p.bank = lerp(p.bank, 0.55 + 0.23 * swing, run);
    }
  }

  const footGoal = new T.Vector3();
  function groundStep(r, p, side, reset) {
    const sign = side === 'L' ? 1 : -1;
    const [z, lift, x] = p['step' + side];
    footGoal
      .set(sign * 0.1 + x, 0.08 + lift, z)
      .applyQuaternion(r.root.quaternion)
      .multiplyScalar(r.root.scale.y)
      .add(r.root.position);
    const key = 'planted' + side;
    // Preserve the contact anchor across a guard change, never across
    // a rollback, teleport, direction reversal or a new swing.
    if (p['plant' + side]) {
      const anchor = r[key];
      if (!reset && anchor && anchor.distanceToSquared(footGoal) < 0.032) footGoal.copy(anchor);
      else r[key] = footGoal.clone();
    } else r[key] = null;
    inverse.copy(r.bones.hips.quaternion).invert();
    footGoal
      .sub(r.root.position)
      .divideScalar(r.root.scale.y)
      .applyQuaternion(q.copy(r.root.quaternion).invert())
      .sub(r.bones.hips.position)
      .applyQuaternion(inverse);
    return reach(-footGoal.y, footGoal.z, footGoal.x - sign * 0.1);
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
        const breathe = sin(clock.seconds * 1.68);
        p.height = 0.79 - 0.01 * breathe;
        p.pitch = 0.088 + 0.017 * wave;
        p.waist = 0.39;
        p.turn = 0.427 + 0.042 * breathe;
        p.roll = 0.083;
        p.gaze = -0.08;
        p.headRoll = -0.103 + 0.012 * wave;
        p.right = [-0.77 + 0.035 * wave, -1.02, -0.705, -0.33];
        p.left = [0.54, -0.89, 0.48, 0.35];
        p.staff = 0.39;
        p.staffYaw = -0.16;
        p.bank = 0.395 + 0.018 * breathe;
        p.head = 0.157 + 0.018 * breathe;
      }
      return true;
    }
    if (m === 'guard') {
      readyGuard(p, true);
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
    if (m === 'pull') {
      // Step onto the lead leg, catch with an open palm, then draw the
      // elbow past the ribs. Load the sword on the same beat as the jab.
      const reach = ease(1, 8, t),
        draw = ease(10, 17, t),
        load = ease(14, 21, t);
      p.height = 0.81 - 0.082 * reach + 0.067 * draw - 0.131 * load;
      p.drive = 0.107 * reach - 0.158 * draw + 0.051 * load;
      p.turn = -0.16 - 0.66 * reach + 1.09 * draw - 1.24 * load;
      p.waist = -0.14 - 0.29 * reach + 0.49 * draw - 0.62 * load;
      p.pitch = 0.09 + 0.19 * reach - 0.37 * draw + 0.2 * load;
      p.roll = 0.09 * reach - 0.22 * draw + 0.26 * load;
      p.head = -0.083 * reach + 0.06 * draw;
      p.left = [
        -0.32 - 1.19 * reach + 2.05 * draw - 1.51 * load,
        -1.24 + 1.08 * reach - 1.59 * draw + 0.27 * load,
        0.49 - 0.29 * reach + 0.47 * draw - 0.09 * load,
        0.29 + 0.17 * draw - 0.17 * load,
      ];
      p.stamp = p.strike = ease(2, 7, t) * (1 - ease(10, 15, t));
      p.stampGap = 0.19;
      p.heightTarget = 1.22;
      p.right = [-0.39 + 0.8 * reach - 0.87 * draw, -0.57 - 0.54 * load, -0.51 - 0.4 * draw, 0.27];
      p.staff = 1.84 - 0.54 * load;
      p.staffYaw = -0.48 * reach - 1.25 * load;
      p.bank = 0.44;
      p.stepL = [0.26 + 0.12 * reach - 0.07 * load, 0.069 * sin(PI * reach), 0.12];
      p.stepR = [-0.32, 0, -0.11];
      p.recover = ease(21, 28, t);
      return true;
    }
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
      if (b.phantomAge != null) {
        // Tie the thrust to the victim's sternum through the held impact.
        p.leftHit = true;
        p.strike = ease(10, 15, t) * (1 - ease(20, 27, t));
        p.stampGap = -0.04;
        p.heightTarget = b.p.some((o) => o.id === 1) ? 1.24 : 1.07;
      }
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
    if (m === 'prison') {
      const seal = ease(0, 13, t);
      const close = b.planetAge == null ? 0 : ease(10, 38, b.planetAge);
      p.height = 0.824 - 0.047 * seal;
      p.pitch = 0.11 - 0.065 * seal;
      p.head = 0.095 - 0.24 * close;
      p.turn = -0.37 + 0.42 * seal;
      p.waist = -0.22 * (1 - seal);
      p.stepL = [0.22, 0, 0.12];
      p.stepR = [-0.24, 0, -0.12];
      p.left = [-0.27 - 0.22 * seal - 1.77 * close, -0.62 - 1.53 * seal + 1.71 * close, 0.34, -0.18];
      p.right = [0.36, -0.54, -0.52, -0.44];
      p.staff = -1.93;
      p.bank = 0.47;
      return true;
    }
    if (m === 'fireball' || m === 'inferno') {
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
  // Two 29-tick close-ups share the existing round countdown. Give the
  // eyes a head start on the weapon and let the elbow follow the wrist.
  function salute(p, f, t) {
    const cue = t - (f.side === 1 ? 0 : ENTRANCE_TICKS);
    const draw = ease(1, 17, cue);
    const set = ease(12, 25, cue);
    const settle = 1 - ease(25, 43, cue);
    const anticipation = sin(PI * draw);
    const lift = sin(PI * set);
    const eye = ease(3, 12, cue);
    if (settle <= 0) return;
    const body = (key, target) => {
      p[key] = lerp(p[key] || 0, target, settle);
    };
    const limb = (key, ...angles) => {
      for (let i = 0; i < 4; i++) p[key][i] = lerp(p[key][i], angles[i], settle);
    };
    body('head', 0.29 - 0.27 * eye + 0.033 * lift);
    body('headRoll', 0.087 - 0.126 * set);
    body('gaze', -0.39 + 0.34 * eye);
    if (!f.id) {
      // Roll the kunai out of a reverse grip.
      body('height', 0.862 - 0.047 * set);
      body('turn', -0.46 + 0.99 * draw - 0.28 * set);
      body('waist', -0.17 + 0.31 * draw);
      body('pitch', 0.095 + 0.081 * anticipation);
      limb('right', -0.12 - 0.61 * draw, -1.56 + 0.42 * set, -0.38 - 0.52 * draw, -0.32);
      limb('left', 0.12, -0.68, 0.26, -0.14);
      body('staff', -1.76 + 3.56 * draw);
      body('bank', -0.56 + 1.06 * set);
    } else if (f.id === 1) {
      // One slow staff turn and a restrained bow.
      body('height', 0.908 - 0.041 * anticipation);
      body('pitch', 0.04 + 0.107 * anticipation);
      body('turn', 0.59 - 0.38 * draw);
      body('headRoll', -0.18 + 0.27 * draw);
      body('bank', -0.67 + 0.72 * draw);
      body('staff', -0.52 + 0.73 * draw);
      limb('left', -0.4 - 0.22 * draw, -1.41 + 0.23 * set, 0.26 + 0.19 * lift, -0.26);
      limb('right', 0.26 + 0.26 * set, -1.09, -0.29, 0.64 + 0.4 * draw);
    } else if (f.id === 3) {
      body('turn', -0.64 + 0.32 * draw);
      body('pitch', 0.073 - 0.053 * eye);
      body('head', 0.18 - 0.15 * eye);
      body('gaze', 0.35 - 0.3 * eye);
      body('seal', ease(1, 13, cue));
      body('sealHeight', 0.077 + 0.073 * draw);
      limb('left', -0.23, -1.67, 0.31, -0.55);
      limb('right', 0.1, -0.34, -0.28, 0.16);
    } else if (f.id === 4) {
      body('height', 0.895 - 0.055 * set);
      body('waist', -0.18 - 0.16 * set);
      body('turn', 0.21 - 0.92 * draw);
      body('gaze', 0.34 - 0.43 * eye);
      body('headRoll', -0.18 + 0.22 * set);
      limb('left', -0.66 * draw, -0.41 - 1.52 * draw + 0.64 * set, 0.27 + 0.38 * lift, -0.36);
      limb('right', 0.16 + 0.38 * draw, -0.41 - 0.5 * set, -0.27 - 0.15 * anticipation, 0.15);
    } else {
      // The blade rises in profile before cutting back out of frame.
      body('height', 0.82 - 0.062 * set);
      body('turn', -0.53 + 0.86 * draw);
      body('waist', -0.3 + 0.49 * draw);
      body('roll', 0.086 - 0.17 * set);
      body('pitch', 0.026 + 0.136 * set);
      limb('right', -0.42 - 0.57 * draw, -0.97 - 0.34 * anticipation, -0.49, -0.48 + 0.37 * set);
      limb('left', 0.46, -0.86, 0.35, -0.14);
      body('staff', 1.91 - 1.71 * draw + 0.48 * set);
      body('staffYaw', -0.95 + 1.14 * set);
      body('bank', 0.69 - 0.54 * draw + 0.33 * set);
    }
  }

  // Offset the pelvis over the loaded foot. This layer doesn't own the
  // combat clock, so actions can interrupt a transfer at any point.
  function balance(p, f, clock) {
    const phase = clock.seconds * (f.id === 1 ? 1.76 : 2.46) + f.id;
    const rhythm = sin(phase);
    const lead = sin(phase + 0.73);
    const shift = sin(0.54 * phase);
    if (f.id === 1) {
      // Counterpose the hips and shoulder. Let the free arm hang with a
      // slightly flexed wrist, keeping the heels in one shallow diagonal.
      p.height = 0.906 + 0.004 * rhythm;
      p.turn = 0.49 + 0.042 * shift;
      p.waist = 0.245 + 0.031 * lead;
      p.roll = -0.043 - 0.015 * lead;
      p.pitch = -0.041 + 0.015 * rhythm;
      p.drive = -0.045 + 0.012 * lead;
      p.left = [0.057 - 0.025 * lead, -1.055 - 0.045 * rhythm, 0.39, 0.135];
      p.right = [0.205 + 0.07 * lead, -0.395 - 0.022 * lead, -0.16 - 0.031 * rhythm, 0.48];
      p.wrist = [0.034, -0.48, 0.22];
      p.bank = -0.063;
      p.staff = 0.036;
      p.stepL = [0.165, 0, 0.03];
      p.stepR = [-0.136, 0, -0.026];
      p.headRoll = 0.056 + 0.052 * shift;
      p.head = 0.106 + 0.021 * rhythm;
      p.gaze = 0.186 + 0.018 * shift;
    } else if (f.id === 2) {
      // Weight back, left elbow out, blade low along the outside line.
      p.height = 0.802 + 0.012 * rhythm;
      p.turn = -0.78 + 0.072 * shift;
      p.waist = -0.43 + 0.044 * lead;
      p.pitch = 0.243 + 0.023 * lead;
      p.roll = -0.073 + 0.027 * shift;
      p.drive = -0.021 + 0.027 * lead;
      p.gaze = -0.283 + 0.031 * lead;
      p.head = 0.131 + 0.026 * shift;
      p.right = [-0.54 - 0.061 * lead, -0.61 + 0.069 * shift, -0.55, -0.29];
      p.left = [-0.54 + 0.065 * shift, -1.02 + 0.051 * lead, 0.52, 0.47];
      p.stepL = [0.32, 0, 0.105];
      p.stepR = [-0.334, 0, -0.151];
      p.staff = 1.99 + 0.057 * rhythm;
      p.staffYaw = -0.38 + 0.08 * shift;
      p.bank = 0.67;
    } else {
      // Reach past the front knee with the open guard and hold the blade
      // away from the hem. The off hand begins each weight shift first.
      p.height = 0.792 + 0.012 * rhythm;
      p.turn = -0.583 + 0.069 * lead;
      p.waist = -0.433 + 0.036 * rhythm;
      p.pitch = 0.249 - 0.024 * rhythm;
      p.roll = 0.087 + 0.021 * lead;
      p.drive = 0.028 + 0.019 * lead;
      p.gaze = -0.307 + 0.026 * shift;
      p.head = 0.09 + 0.024 * lead;
      p.headRoll = -0.058 + 0.017 * shift;
      p.left = [-0.495 + 0.051 * lead, -1.99 - 0.057 * rhythm, 0.46 + 0.035 * shift, 0.067];
      p.right = [0.812 + 0.06 * rhythm, -0.628 - 0.078 * lead, -0.438, 0.14];
      p.wrist = [-0.255, 0.09, 0.066];
      p.stepL = [0.344, 0, 0.156];
      p.stepR = [-0.391, 0, -0.14];
      p.staff = 2.18 + 0.073 * rhythm;
      p.bank = 0.121 + 0.053 * lead;
    }
  }

  // Key the limbs around takeoff, apex and extension before touchdown.
  // Vertical speed falls by .96 per simulation tick. Sample between the
  // two simulated velocities so the arc is continuous on fast displays.
  const leap = [
    // vertical phase, tuck, arm spread, twisting, forward lean
    [0, 0.04, 0.12, -0.11, 0.49],
    [0.19, 0.68, 0.58, -0.52, 0.33],
    [0.45, 1, 0.91, -0.73, 0.13],
    [0.62, 0.82, 1, -0.45, 0.165],
    [0.85, 0.31, 0.56, 0.074, 0.39],
    [1, 0.095, 0.22, 0.17, 0.57],
  ];
  function flight(p, f, clock, t) {
    const u = clamp((16 - f.vy - 0.96 * (1 - clock.sub)) / 32, 0, 1);
    const [fold, open, yaw, lean] = sample(leap, u);
    const second = (f[replayJumps] ?? f.jumps) === 2;
    const angel = f.id === 1;
    p.height = 0.831 + 0.055 * fold;
    p.pitch = angel ? 0.15 * lean : lean;
    p.turn = yaw * (angel ? -0.65 : 1);
    p.waist = -0.38 * yaw;
    p.roll = (second ? -0.21 : 0.17) * open;
    p.head = -0.2 + 0.36 * u;
    p.legL = [-0.56 - 1.16 * fold, 0.73 + 1.02 * fold, 0.21 + 0.11 * open, 0.43];
    p.legR = [0.16 + 0.41 * fold, 0.38 + 0.82 * fold, -0.16 - 0.17 * open, 0.56];
    if (second) {
      [p.legL, p.legR] = [p.legR, p.legL];
      p.legL[2] *= -1;
      p.legR[2] *= -1;
      p.roll *= -1;
    }
    p.left = angel
      ? [-0.22, -1.18, 0.37 + 0.26 * open, 0.27]
      : [-0.61 - 0.4 * fold, -1.17 + 0.71 * open, 0.42 + 0.93 * open, -0.28];
    p.right = [0.44 + 0.64 * fold, -0.85 + 0.41 * open, -0.34 - 0.86 * open, 0.18];
    p.staff = angel ? -0.31 - 0.38 * fold : f.id ? -2.13 + 0.63 * fold : 2.67 + 0.91 * fold;
    p.bank = angel ? -0.28 : 0.63 * open;
    if (second && !angel) {
      // The tucked phase falls near the apex of the second impulse.
      const roll = ease(0, 13, t);
      const tuck = sin(PI * roll);
      p.spin = 2 * PI * roll;
      p.legL[0] -= 1.64 * tuck;
      p.legL[1] += 0.66 * tuck;
      p.legR[0] += 0.21 * tuck;
      p.pitch += 0.52 * tuck;
      p.head += 0.64 * tuck;
      p.left[2] -= 0.78 * tuck;
      p.right[2] += 0.65 * tuck;
    }
  }

  // The glove, the middle of a staff and the last third of a sword have
  // very different useful ranges. Shorten the stance at close quarters,
  // leaving both feet on the ground and the weapon at full length.
  function fitStrike(p, f, rival, time) {
    const gap = Math.hypot(rival.x - f.x, rival.z - f.z) / 143;
    if (f.mode === 'hit' || f.mode === 'guard') {
      const close = 1 - ease(0.59, 1.1, gap);
      p.drive -= 0.095 * close;
      p.left[2] += 0.13 * close;
      return;
    }
    if (
      !f.move ||
      f.hidden ||
      !['jab', 'kick', 'cross', 'heavy', 'finish', 'air', 'rise', 'arc', 'lift', 'brand'].includes(
        f.mode,
      )
    )
      return;
    const dt = time - f.contactTick;
    const load = ease(-8, -2.5, dt) * (1 - ease(2, 9, dt));
    if (p.palmFinish) return; // The rising palm uses the free hand, not the staff.
    if (f.id === 3 && f.mode === 'air') return; // Itachi cuts downward with the short blade.
    if (f.mode === 'kick' || f.mode === 'air') {
      const tight = load * (1 - ease(0.59, 1.21, gap));
      p.drive -= 0.152 * tight;
      p.legR[0] -= 0.31 * tight;
      p.legR[1] += 0.81 * tight;
      return;
    }
    if (!f.id || f.id === 3 || f.id === 4) return; // These strikes already use arm IK.
    const angel = f.id === 1;
    const staff = angel && ['cross', 'finish', 'heavy'].includes(f.mode);
    if (angel && !staff) {
      // The open palm and uppercut stop at the ribs, then follow
      // through as the target recoils or rises.
      p.strike = ease(-3, -0.22, dt) * (1 - ease(0.3, 3, dt));
      p.heightTarget ??= f.mode === 'rise' ? 1.25 + 0.152 * clamp(dt, -2, 2) : 1.31;
      p.drive += load * clamp(gap - 1.0, -0.12, 0.1);
      return;
    }
    const arm = staff ? p.left : p.right;
    const tight = load * (1 - ease(0.58, 1.46, gap));
    const long = load * ease(1.22, 1.86, gap);
    p.drive += 0.093 * long - (staff ? 0.235 : 0.18) * tight;
    p.pitch += 0.085 * long - 0.12 * tight;
    p.height -= 0.041 * tight;
    arm[0] += 0.57 * tight;
    arm[1] -= 0.99 * tight;
    if (staff) {
      arm[2] += 0.145 * tight;
      p.staffYaw = (p.staffYaw ?? 0) - 0.34 * tight;
    }
  }

  // Braking and landing share the same bent-knee support. Cache events on
  // the rendered rig only. They don't enter replays or network snapshots.
  function transfer(r, p, f, b, frame, reset) {
    if (reset || r.actor !== f || b.rewind || f.hidden || b.cut) {
      r.touchdown = r.brake = r.slam = -Infinity;
    } else {
      if (r.inFlight && !f.airborne && r.lastMode === 'jump') r.touchdown = frame;
      if (r.inFlight && !f.airborne && f.mode === 'down') r.slam = frame;
      if ((r.lastMode === 'dash' || (r.lastMode === 'run' && r.pace > 0.32)) && f.mode === 'idle')
        r.brake = frame;
    }
    r.inFlight = f.airborne;
    r.pace = f[footwork]?.speed ?? 0;
    r.lastMode = f.mode;
    r.actor = f;
    if (f.mode !== 'down' || f.airborne) r.slam = -Infinity;
    if (frame - r.slam < 10) {
      // Shoulders take the impact first, wrists and shins settle later.
      const d = frame - r.slam;
      const rebound = sin(PI * ease(0, 6, d));
      const lag = sin(PI * ease(0.9, 9, d));
      p.height += 0.049 * rebound;
      p.pitch -= 0.071 * rebound;
      p.head += 0.24 * lag;
      p.left[0] -= 0.39 * lag;
      p.right[0] -= 0.26 * lag;
      p.legR[0] -= 0.19 * rebound;
      p.legL[1] += 0.168 * lag;
    }
    if (f.airborne || (f.mode !== 'idle' && f.mode !== 'run')) {
      r.touchdown = r.brake = -Infinity;
      return;
    }
    const land = frame - r.touchdown,
      brake = frame - r.brake;
    if (land >= 14 && brake >= 12) return;
    const sink = ease(-1.8, 2, land) * (1 - ease(2, 11, land));
    const release = ease(4, 9, land) * (1 - ease(9, 14, land));
    const check = ease(-2, 1, brake) * (1 - ease(1, 12, brake));
    const load = (f.id === 1 ? 0.54 : 1) * Math.max(sink, 0.61 * check);
    p.height += 0.027 * release - 0.178 * load;
    p.pitch += 0.37 * load - 0.065 * release;
    p.head -= 0.135 * load;
    p.turn -= 0.19 * load;
    p.drive += 0.063 * load;
    p.left[2] += 0.35 * load;
    p.right[2] -= 0.42 * load;
    p.right[0] += 0.41 * load;
  }

  // The chin leads a roll onto one hip, followed by the shoulders. The
  // planted lead foot takes the weight before the rear knee opens up.
  const recoveryKeys = [
    // tick   hip     fall   chest  chin    turn   roll   drive
    [28, 0.167, 1, -1.52, -1.34, 0, 0, 0],
    [31, 0.172, 0.96, -1.28, -0.6, 0.075, -0.15, -0.028],
    [33, 0.185, 0.73, -0.37, -0.035, 0.35, -0.23, -0.021],
    [35, 0.263, 0.39, 0.56, 0.225, 0.24, -0.26, 0.03],
    [37, 0.366, 0.09, 0.92, 0.12, -0.23, -0.18, 0.112],
    [39, 0.596, 0, 0.67, -0.05, -0.57, -0.02, 0.042],
    [42, 0.769, 0, 0.278, -0.06, -0.68, 0.063, 0],
  ];
  function getUp(p, f, t) {
    [p.height, p.fall, p.pitch, p.head, p.turn, p.roll, p.drive] = sample(recoveryKeys, t);
    const brace = ease(29, 34, t);
    const rise = ease(35, 41.6, t);
    const lead = ease(28, 35, t),
      back = ease(31, 39, t);
    const angel = f.id === 1;
    p.waist = -0.28 * rise;
    p.gaze = 0.15 * brace - 0.23 * rise;
    p.headRoll = 0.12 * (brace - rise);
    if (angel) {
      p.height += 0.16 * rise;
      p.pitch -= 0.275 * rise;
      p.turn += 1.04 * rise;
      p.waist += 0.34 * rise;
      p.staff = -1.54 + 1.4 * brace + 0.17 * rise;
      p.bank = -0.26 - 0.31 * brace + 0.42 * rise;
    }
    const y = p.height - 0.096;
    const a = reach(y, lerp(0.76, 0.31, lead) - p.drive, 0.12);
    const b = reach(
      y - 0.093 * sin(PI * back) - 0.025 * ease(34, 38, t),
      lerp(0.81, -0.3, back),
      -0.13 - 0.16 * sin(PI * back),
    );
    // Keep the heel in contact during the first part of the roll.
    p.legL = p.legL.map((angle, i) => lerp(angle, a[i], ease(28, 33, t)));
    p.legR = p.legR.map((angle, i) => lerp(angle, b[i], ease(29, 35, t)));
    const support = angel ? p.right : p.left,
      lift = angel ? p.left : p.right,
      sign = angel ? -1 : 1;
    support[0] += 0.49 * brace - (angel ? 0.85 : 1.37) * rise;
    support[1] -= 0.57 * rise;
    support[2] -= sign * 0.37 * rise;
    lift[0] -= 2.22 * brace - 0.29 * sin(PI * rise) - 1.87 * rise;
    lift[1] -= 0.61 * brace;
    lift[2] += sign * 0.44 * rise;
    p.support = ease(28, 28.6, t) * (1 - ease(34.4, 37, t));
    p.recover = ease(39, 42, t);
  }

  // Each arm controls shoulder pitch, elbow flex, spread and inward twist.
  // The elbow always folds on the local hinge rather than scaling the limb.
  function itachiPose(p, f, b, clock, t) {
    const m = f.mode,
      breath = sin(clock.seconds * 2.15);
    if (m === 'idle' || m === 'guard' || m === 'reform' || m === 'flock') {
      const guard = m === 'guard',
        crouch = m === 'reform' ? 1 - ease(1, 12, t) : 0;
      p.height = 0.89 + 0.007 * breath - 0.23 * crouch;
      p.waist = -0.11;
      p.turn = -0.18 + 0.023 * breath;
      p.head = 0.044 - 0.017 * breath + 0.27 * crouch;
      p.pitch = 0.034 + 0.008 * breath + 0.42 * crouch;
      p.left = [-0.025 + 0.036 * breath, -0.22, 0.24 + 0.61 * crouch, -0.16];
      p.right = [0.07 - 0.043 * breath, -0.18, -0.23 - 0.56 * crouch, 0.19];
      p.stepL = [0.12, 0, 0.039];
      p.stepR = [-0.131, 0, -0.058];
      if (guard || b.portrait) {
        if (b.portrait) {
          p.turn -= 0.21;
          p.head += 0.041;
          p.sealHeight = 0.109 + 0.004 * breath;
        }
        p.left = [-0.29, -1.87, 0.21, -0.55];
        p.seal = 1;
      }
      return true;
    }
    if (!f.move) return false;
    const casting = b.cut && b.action === f;
    const hitTime = f.contactTick ?? f.move[0];
    const prep = casting ? clock.charge : ease(0, hitTime * 0.58, t);
    const strike = casting ? 0 : ease(hitTime - 5, hitTime, t);
    const follow = ease(hitTime, hitTime + 5, t);
    p.recover = casting ? 0 : ease(f.move[1] + 2, f.move[2] - 1, t);
    if (m === 'super' || m === 'barrage') {
      const eye = m === 'barrage';
      p.height = 0.878 - 0.034 * prep + 0.02 * strike;
      p.turn = -0.34 + 0.32 * strike;
      p.pitch = 0.06 + 0.1 * prep - 0.15 * strike;
      p.waist = -0.15;
      p.head = 0.17 * prep - 0.22 * strike + 0.04 * follow;
      p.headRoll = (eye ? -0.088 : 0.052) * prep;
      p.left = [-0.42, -2.13, 0.32, -0.75];
      p.seal = prep * (1 - 0.82 * follow);
      p.sealHeight = eye ? 0.172 : 0.135;
      p.right = eye ? [0.05, -0.24, -0.34, 0.23] : [0.32, -0.76, -0.36, 0.28];
      p.stepL = [0.17, 0, 0.044];
      p.stepR = [-0.19, 0, -0.063];
      return true;
    }
    if (m === 'nova') {
      // A sweeping draw, the overhead sword, then the shield settles.
      const lift = casting ? 0.49 * prep : ease(1, 16, t);
      const cut = ease(23, 32, t);
      p.height = 0.841 + 0.063 * lift - 0.171 * cut;
      p.pitch = 0.11 - 0.25 * lift + 0.51 * cut;
      p.waist = -0.4 + 0.86 * cut;
      p.turn = -0.83 + 0.55 * lift + 1.09 * cut;
      p.roll = 0.16 * lift - 0.31 * cut;
      p.head = -0.16 * lift + 0.23 * cut;
      p.left = [-0.33 - 1.36 * lift + 2.25 * cut, -1.24 + 0.94 * lift, 0.4 + 0.48 * cut, 0.16];
      p.right = [
        0.46 - 3.26 * lift + 1.65 * cut,
        -0.79 + 0.63 * lift,
        -0.88 + 0.38 * lift,
        -0.12 - 0.63 * cut,
      ];
      return true;
    }
    if (m === 'shot' || m === 'fan') {
      const fan = m === 'fan';
      p.height = 0.826 - 0.083 * strike;
      p.waist = -0.39 + 0.76 * strike;
      p.turn = -0.88 + 1.31 * strike + 0.32 * follow;
      p.pitch = 0.13 + 0.23 * strike;
      p.roll = 0.13 - 0.23 * strike;
      p.left = fan
        ? [-0.84 - 0.55 * strike, -1.67 + 1.45 * strike, 0.32 + 0.88 * strike, -0.46]
        : [-0.69 + 1.23 * strike, -1.07, 0.48, 0.18];
      p.right = [
        -2.23 + 0.76 * strike + 0.29 * follow,
        -1.24 + 1.08 * strike,
        -0.71 + 0.55 * strike,
        -0.59 * strike - 0.51 * follow,
      ];
      p.wrist = [-0.24 + 0.64 * strike, 0, 0.35 - 0.92 * strike];
      return true;
    }
    if (m === 'kick') {
      comboPose(p, f, t);
      return true;
    }
    if (m === 'air') {
      p.height = 0.82;
      p.pitch = 0.22 + 0.11 * strike;
      p.waist = -0.51 + 0.85 * strike;
      p.turn = -0.97 + 1.51 * strike + 0.46 * follow;
      p.roll = 0.28 - 0.49 * strike;
      p.legL = [-1.27, 0.98, 0.34, 0.38];
      p.legR = [0.28, 0.76, -0.29, 0.27];
      p.right = [
        -2.31 + 0.66 * strike + 0.43 * follow,
        -1.04 + 0.92 * strike,
        -0.57 + 0.33 * strike,
        -0.68 * strike,
      ];
      p.left = [-0.64 + 1.48 * strike, -0.85, 0.84, 0.21];
      p.staff = 0.93 + 1.17 * strike;
      p.staffYaw = -1.25 + 1.56 * strike + 1.32 * follow;
      return true;
    }
    if (['jab', 'cross', 'finish', 'rise', 'heavy', 'step'].includes(m)) {
      comboPose(p, f, t);
      p.height += 0.05 * (1 - Math.abs(p.height - 0.72) * 4);
      p.pitch *= 0.77;
      if (m === 'jab') {
        p.turn *= -1;
        p.waist *= -1;
        const mirror = ([a, e, z, y]) => [a, e, -z, -y];
        [p.left, p.right] = [mirror(p.right), mirror(p.left)];
        p.leftHit = true;
        p.stamp = p.strike;
        p.stampGap = 0.145;
      }
      return true;
    }
    return false;
  }

  // The pose depends only on the move clock. An attack can pass through a
  // body or land at any contact without restarting a limb or exposing E.
  function obitoPose(p, f, b, clock, t) {
    const m = f.mode;
    if (m === 'idle' || m === 'run' || m === 'step') {
      const breath = sin(clock.seconds * 2.05);
      const lift = b.portrait ? 1 : 0;
      p.height = 0.851 + 0.008 * breath + 0.034 * lift;
      p.pitch = 0.091 + 0.013 * breath - 0.067 * lift;
      p.turn = -0.61 + 0.018 * breath + 0.12 * lift;
      p.waist = -0.32;
      p.head = 0.071 + 0.017 * sin(clock.seconds * 2.05 - 0.7);
      p.headRoll = -0.063 - 0.082 * lift;
      p.gaze = -0.09 + 0.21 * lift;
      p.stepL = [0.23, 0, 0.104];
      p.stepR = [-0.22, 0, -0.102];
      p.left = [-0.73 + 0.041 * breath, -0.85 - 0.61 * lift, 0.43 + 0.014 * breath, -0.23];
      p.right = [0.32 - 0.044 * breath, -0.71 + 0.38 * lift, -0.34, 0.33];
      return true;
    }
    if (!f.move) return false;
    const at = t - (f.contactTick ?? f.move[0]);
    const cut = b.cut && b.action === f;
    const load = cut ? clock.charge : ease(0, f.move[0] * 0.62, t);
    const swing = cut ? 0 : ease(-5, 0.3, at);
    const tail = cut ? 0 : ease(0.4, 7.3, at);
    const reach = ease(-3, -0.15, at) * (1 - ease(0.58, 4, at));
    p.recover = cut ? 0 : ease(f.move[1] + 2, f.move[2] - 1, t);
    if (['jab', 'kick', 'cross', 'rise', 'finish'].includes(m)) {
      comboPose(p, f, t);
      if (m === 'kick') return true;
      p.height += 0.044;
      p.pitch *= 0.83;
      if (m === 'cross') {
        const mirror = ([a, e, z, y]) => [a, e, -z, -y];
        [p.left, p.right] = [mirror(p.right), mirror(p.left)];
        p.turn *= -1;
        p.waist *= -1;
        p.roll *= -1;
        p.leftHit = true;
      }
      return true;
    }
    if (['air', 'arc', 'wheel', 'dive'].includes(m)) {
      // A tucked knee, reverse elbow, turning heel and a downward axe kick.
      const wheel = m === 'wheel',
        dive = m === 'dive';
      const side = m === 'arc' ? -1 : 1;
      p.height = 0.82;
      p.pitch = wheel ? -0.37 : dive ? -0.71 + 1.16 * swing : 0.09 + 0.37 * swing;
      p.roll = side * (0.31 - 0.57 * swing);
      p.waist = wheel ? -0.32 + 2 * PI * ease(-8, -0.3, at) : side * (-0.42 + 0.88 * swing);
      p.turn = wheel ? p.waist + 0.33 : side * (-0.94 + 1.58 * swing + 0.32 * tail);
      p.legL = [-1.46 + 0.67 * swing, 1.81 - 0.44 * swing, 0.38, 0.34];
      p.legR =
        dive || wheel
          ? [dive ? -2.83 + 1.81 * swing : -1.98, 1.44 - 1.32 * swing, -0.41, 0.28]
          : [0.13 - 0.55 * swing, 0.98, -0.36, 0.43];
      p.right = [-0.41 - 1.28 * swing, -1.21 + 1.02 * swing, -0.69, -0.35];
      p.left = [-0.54 + 1.36 * swing, -0.84, 0.62, 0.21];
      if (!wheel && !dive) {
        p.strike = reach;
        p.leftHit = side < 0;
        p.heightTarget = 1.19;
      }
      return true;
    }
    if (m === 'shot' || m === 'heavy') {
      // Turn the shoulder into a straight cast. The wrist draws back first
      // on the snare and drags the chain down across the body.
      const reel = m === 'heavy' ? tail : 0;
      p.height = 0.84 - 0.11 * swing - 0.077 * reel;
      p.pitch = 0.09 + 0.31 * swing - 0.26 * reel;
      p.waist = -0.31 + 0.62 * swing - 0.69 * reel;
      p.turn = -0.87 + 1.46 * swing - 1.47 * reel;
      p.drive = 0.11 * swing - 0.24 * reel;
      p.left = [-0.97 + 1.47 * swing - 0.91 * reel, -0.96, 0.54, 0.17];
      p.right = [0.57 - 2.12 * swing + 2.22 * reel, -1.21 + 1.07 * swing - 1.1 * reel, -0.38, 0.18];
      p.wrist = [-0.13 + 0.46 * swing - 0.57 * reel, 0.17, 0.27 - 0.65 * swing];
      p.stepL = [0.29, 0, 0.15];
      p.stepR = [-0.31, 0.05 * (1 - reel), -0.13];
      return true;
    }
    if (m === 'fan' || m === 'absorb') {
      const grab = m === 'absorb';
      p.height = 0.879 - 0.15 * swing + 0.081 * tail;
      p.waist = 0.21 - 0.56 * swing;
      p.turn = 0.38 - 1.21 * swing + 0.46 * tail;
      p.pitch = 0.11 + 0.32 * swing - 0.38 * tail;
      p.drive = grab ? 0.23 * swing - 0.18 * tail : 0;
      p.head = 0.22 * load - 0.31 * swing;
      p.left = [-0.65 - 1.08 * swing, -1.47 + 1.31 * swing - 1.56 * tail, 0.39, -0.53];
      p.right = [0.14 + 0.67 * swing, -0.71, -0.47 - 0.38 * swing, 0.17];
      if (grab && !cut) {
        p.stamp = p.strike = reach;
        p.stampGap = 0.18;
        p.heightTarget = 1.32;
      }
      return true;
    }
    if (m === 'super') {
      // Twist into the inhale, then send the breath straight past the fingers.
      p.turn = -0.31 - 0.48 * load + 0.95 * swing;
      p.waist = -0.24 + 0.32 * swing;
      p.height = 0.87 - 0.13 * swing;
      p.head = -0.23 * load + 0.33 * swing;
      p.pitch = 0.06 - 0.24 * load + 0.47 * swing;
      p.left = [-0.7, -1.94, 0.46, -0.36];
      p.right = [-0.94 + 1.79 * swing, -1.22 + 0.74 * swing, -0.41 - 0.42 * swing, 0.31];
      p.seal = load * (1 - 0.57 * tail);
      p.sealHeight = 0.13;
      return true;
    }
    if (m === 'nova') {
      // Raise the palm, drop onto the forward knee and plant the hand.
      const fast = !!f.focusPoint?.line;
      const drop = cut ? 0 : ease(fast ? -6 : -8.5, fast ? -0.3 : -1.5, at);
      const lift = cut ? 0 : ease(2, 12, at);
      p.height = 0.84 + 0.047 * load - 0.66 * drop + 0.38 * lift;
      p.pitch = 0.07 - 0.24 * load + 1.88 * drop - 0.83 * lift;
      p.turn = -0.44 + 0.66 * load - 0.77 * swing;
      p.waist = -0.11 - 0.17 * swing;
      p.roll = 0.19 * load - 0.43 * swing;
      p.head = -0.18 * load + 0.88 * swing - 0.56 * tail;
      const raise = cut ? 0 : ease(0, fast ? 3.5 : 11, t);
      p.left = [
        -0.7 - 2.12 * raise + 4.14 * drop,
        -1.2 + 1.14 * raise,
        0.38 + 0.52 * load - 1.42 * raise + 0.74 * drop,
        -0.14,
      ];
      p.right = [0.43 + 0.51 * swing, -0.78, -0.67 - 0.39 * swing, 0.14];
      p.support = cut ? 0 : ease(-5, -1, at) * (1 - ease(2, 8, at));
      p.stepL = [0.29 - 0.19 * drop, 0, 0.17];
      p.stepR = [-0.61, 0, -0.16];
      return true;
    }
    return false;
  }

  // Fold at the hips as the last blow carries the fighter forward. The
  // shoulders and weapon lag the two breaths, then the gaze comes back up.
  function tiredPose(p, f, t) {
    const quiet = f.id === 1;
    const slump = ease(-3, 6, t);
    const breath = sin((t - 2) * 0.39) * slump;
    p.height = (quiet ? 0.87 : 0.735) - 0.068 * slump - 0.025 * breath;
    p.pitch = 0.31 + (quiet ? 0.21 : 0.52) * slump + 0.094 * breath;
    p.turn = -0.22 + 0.09 * breath;
    p.waist = -0.097;
    p.head = 0.21 + 0.61 * ease(0, 9, t) + 0.16 * sin((t - 4) * 0.39);
    p.roll = -0.115 + 0.033 * breath;
    p.drive = -0.061 * slump;
    p.stepL = [0.33, 0, 0.12];
    p.stepR = [-0.22, 0, -0.13];
    p.left = [-0.26 - p.pitch, -0.28, 0.17, -0.12];
    p.right = [-p.pitch + 0.42, -0.41 - 0.12 * breath, -0.53, 0.27];
    p.staff = quiet ? -0.19 : f.id === 2 ? -1.95 : 2.39;
    p.bank = quiet ? -0.28 : 0.63;
    p.recover = ease(TIRED_TICKS - 11, TIRED_TICKS, t);
  }

  function readyGuard(p, sword) {
    p.height = sword ? 0.73 : 0.697;
    p.pitch = sword ? 0.28 : 0.21;
    p.turn = sword ? 0.31 : 0.35;
    p.left = sword ? [-0.82, -1.83, 0.42, 0.54] : [-0.35, -1.41, 0.42, -0.38];
    p.right = sword ? [-1.02, -1.07, -0.26, -0.15] : [-1.02, -1.52, -0.32, 0.19];
    p.staff = sword ? 0.17 : 0.29;
    p.bank = sword ? -0.9 : -0.59;
  }

  // Time the knee compression to the two flashes. The same arc stays
  // visible for the swordsman, who lands on the leading leg first.
  const guardSpring = [
    // tick, hip lift, extension, lean, braking
    [0, 0, 0, 0, 0],
    [2.3, -0.108, 0.36, 0.59, 0],
    [5, -0.028, 0.84, 0.96, 0],
    [9.5, 0.061, 1, 0.78, 0],
    [13, 0.014, 0.91, 0.67, 0.12],
    [16.8, -0.134, 0.58, 1, 1],
    [19.6, -0.049, 0.18, 0.32, 0.32],
    [22, 0, 0, 0, 0],
  ];
  function guardArcPose(p, f, b, t) {
    const sword = f.id === 2;
    readyGuard(p, sword);
    const [lift, reach, lean, brake] = sample(guardSpring, t);
    // Project the glide into fighter space. Use momentum before the
    // stage clamp so hitting a wall never snaps the airborne foot back.
    const dx = f.drift?.x ?? f.x - (f.lastX ?? f.x),
      dz = f.drift?.z ?? f.z - (f.lastZ ?? f.z);
    const k = f.face / Math.max(10, Math.hypot(dx, dz));
    const axis = f.axis ?? b.axis;
    const across = (dx * axis.z - dz * axis.x) * k;
    const along = (dx * axis.x + dz * axis.z) * k;
    const side = f.stepLane.turn || (f.backpedal ? -1 : 1);
    const drive = reach - 0.92 * brake;
    p.height += lift;
    p.pitch += 0.29 * lean + 0.26 * along * drive;
    p.waist += (0.18 + 0.36 * across) * reach;
    p.turn += (0.21 * across - 0.26) * reach + 0.19 * brake;
    p.roll = -0.39 * across * drive;
    p.sway = 0.096 * across * drive;
    p.drive = 0.086 * along * drive;
    p.head -= 0.095 * lean;
    // Sweep the free arm as a counterweight. Keep the weapon in front
    // through the pivot and bring it across the chest as the knee folds.
    p.left[0] += 0.86 * reach - 0.38 * brake;
    p.left[1] += 0.48 * reach;
    p.left[2] += 0.44 * reach;
    p.right[0] -= (sword ? 0.83 : 0.55) * lean + 0.16 * along * drive;
    p.right[1] += 0.31 * reach - 0.14 * brake;
    p.right[2] -= 0.22 * reach;
    p.staff += (sword ? 0.5 : 0.85) * reach;
    p.bank -= 0.24 * lean;
    // The rear foot drives off the ground last and folds further under
    // the hip. Let the leading heel take the load before the mantle settles.
    p.striding = ease(-0.5, 2.5, t) * (1 - ease(19, 22, t));
    for (const sign of [1, -1]) {
      const lead = side === sign;
      const air = lead
        ? ease(1, 7, t) * (1 - ease(9, 16, t))
        : ease(3, 9, t) * (1 - ease(12, 19, t));
      const stretch = lead ? 0.15 * reach + 0.116 * brake : -0.235 * reach;
      const step = sign > 0 ? p.stepL : p.stepR;
      step[0] = step[0] * (1 - 0.45 * reach) + along * stretch;
      step[1] = (lead ? 0.153 : 0.235) * air;
      step[2] += across * stretch;
      p[sign > 0 ? 'toeL' : 'toeR'] = (lead ? 0.21 : 0.59) * air;
    }
  }

  // Keep both wrists up and the eyes on the rival. Push off the trailing
  // foot and land on the leading one, whichever way the step travels.
  function guardDashPose(p, f, b, t) {
    const dx = f.x - (f.lastX ?? f.x),
      dz = f.z - (f.lastZ ?? f.z);
    const k = f.face / Math.max(1, Math.hypot(dx, dz));
    const across = (dx * b.axis.z - dz * b.axis.x) * k;
    const along = (dx * b.axis.x + dz * b.axis.z) * k;
    const spring = sin(PI * ease(0, 13, t));
    const push = ease(0, 4, t) * (1 - ease(8, 13, t));
    const catchStep = ease(7, 11, t) * (1 - ease(11, 15, t));
    p.height = 0.66 + 0.128 * spring - 0.095 * catchStep;
    p.pitch = 0.27 + 0.21 * along * push + 0.083 * catchStep;
    p.roll = -0.33 * across * push;
    p.waist = 0.077 + 0.19 * across * push;
    p.turn = 0.34 - 0.21 * along * push;
    p.drive = 0.061 * along * push;
    p.sway = 0.094 * across * push;
    p.head = -0.14 * along * push;
    p.left = [-0.67, -1.43 - 0.31 * push, 0.48, 0.12];
    p.right = [-1.04, -1.34 + 0.13 * push, -0.29, 0.18];
    p.staff = 0.24 + 0.3 * push;
    p.bank = (f.id === 2 ? -0.91 : -0.59) - 0.14 * push;
    for (const sign of [1, -1]) {
      const lead = sign * (across + along) > 0;
      const stretch = (lead ? 0.148 : -0.21) * push;
      p[sign > 0 ? 'stepL' : 'stepR'] = [
        sign * 0.18 + stretch * along,
        spring * (lead ? 0.144 : 0.084),
        sign * 0.117 + stretch * across,
      ];
    }
  }

  // Only the battle moves the two roots. These gestures drive the effect
  // anchors on the wrists and keep the victim aligned with each grab.
  function specialGrabPose(p, id, reach, t) {
    if (id === 2) {
      // Lift with the spectral hand, then close the fingers in two beats.
      const lift = ease(9, 23, t);
      const crush = ease(21, 30, t);
      const squeeze = ease(38, 43, t);
      p.stamp = p.strike = reach;
      p.openHand = 0.44 + 0.56 * reach - 0.83 * crush - 0.17 * squeeze;
      p.heightTarget = 1.28 + 0.26 * lift - 0.2 * crush - 0.26 * squeeze;
      p.turn += 0.22 * lift - 0.17 * squeeze;
      p.pitch -= 0.23 * reach + 0.24 * lift - 0.16 * crush - 0.23 * squeeze;
      p.head += 0.16 * crush + 0.15 * squeeze;
      p.height += 0.1 * lift - 0.075 * squeeze;
      p.drive -= 0.16 * lift - 0.12 * squeeze;
      p.right[0] -= 0.67 * reach - 0.19 * squeeze;
      p.staff = -1.84 - 0.29 * lift + 0.16 * squeeze;
    } else if (id === 3) {
      // Hold the seal as the crows disperse. Re-form low behind the rival
      // with the striking arm drawn back, then cut across their shoulder.
      const vanish = ease(5, 13, t);
      const coil = ease(15, 35, t);
      const cut = ease(37, 44, t);
      p.seal = reach * (1 - vanish);
      p.sealHeight = 0.14;
      p.pitch = 0.17 - 0.14 * reach + 0.43 * coil + 0.1 * cut;
      p.turn = -0.21 + 0.97 * coil - 1.79 * cut;
      p.waist = 0.56 * p.turn;
      p.roll = -0.19 * coil + 0.41 * cut;
      p.drive = -0.12 * coil + 0.3 * cut;
      p.height += 0.14 * reach - 0.22 * coil + 0.086 * cut;
      p.head = 0.14 * reach - 0.23 * coil + 0.13 * cut;
      p.left = [-0.61 + 1.3 * coil - 2.65 * cut, -1.57 + 1.37 * cut, 0.49, 0.31 - 0.49 * cut];
      p.right = [-0.31 - 0.97 * coil + 2.23 * cut, -1.28 + 0.67 * cut, -0.64, 0.38];
      p.strike = cut;
      p.cutOffset = 0.25 - 0.46 * ease(39, 46, t);
      p.heightTarget = 1.4 - 0.31 * cut;
      p.stepL[1] = 0.145 * sin(PI * ease(30, 43, t));
    } else if (id === 4) {
      // The taut chain follows the right wrist up over the shoulder.
      // Lead the downward whip with the hips, then snap the wrist last.
      const yank = ease(9, 23, t);
      const lift = ease(16, 29, t);
      const drive = ease(29, 38, t);
      const slam = ease(32, 40, t);
      p.strike = reach * (1 - yank);
      p.turn += -1.17 * yank + 1.35 * slam;
      p.waist += -0.64 * yank + 0.81 * drive;
      p.pitch += -0.61 * yank + 0.92 * drive;
      p.height += 0.11 * lift - 0.21 * drive;
      p.drive += -0.27 * yank + 0.32 * drive;
      p.head += 0.08 * lift + 0.48 * slam;
      p.right[0] += 1.63 * yank - 2.68 * lift + 1.17 * slam;
      p.right[1] += -1.46 * yank + 1.04 * lift + 0.46 * slam;
      p.right[2] -= 0.53 * yank - 0.58 * slam;
      p.wrist = [-0.1 - 0.51 * lift + 1.29 * ease(36, 41, t), 0, 0];
      p.left = [0.24 - 1.65 * yank + 2.65 * slam, -0.79, 0.85, -0.33];
      p.stepL[1] += 0.16 * sin(PI * ease(22, 37, t));
    } else {
      // Draw the open palm in towards the chest as the victim accelerates.
      // Hold them aloft, then thrust the heel of the palm forward.
      const pull = ease(3, 18, t);
      const brace = ease(24, 38, t);
      const blast = ease(38, 44, t);
      const draw = pull - blast;
      p.openHand = 0.71 + 0.29 * reach - 0.66 * draw;
      p.stamp = p.strike = reach - 0.84 * draw;
      p.left[0] += 1.52 * draw;
      p.left[1] -= 1.96 * draw;
      p.turn += 0.56 * draw - 0.23 * blast;
      p.waist += 0.29 * draw - 0.13 * blast;
      p.pitch -= 0.24 * reach + 0.26 * draw - 0.19 * blast;
      p.height += 0.09 * reach + 0.04 * pull - 0.12 * brace;
      p.drive -= 0.27 * draw - 0.05 * blast;
      p.head += 0.12 * reach + 0.14 * blast;
      p.right = [-0.1 + 0.37 * reach + 0.28 * blast, -1.21, -0.56, 0.22];
      p.staff = -0.05 - 0.35 * reach + 0.28 * pull - 0.65 * blast;
      p.bank = 0.12 + 0.26 * blast;
    }
  }

  // Staff tracks share the same grip channels as Spatial Fold. Pitch,
  // bank and yaw are relative to the facing axis, independent of the elbow.
  function sweepStaff(p, track, t) {
    const [arm, bend, out, twist, pitch, bank, yaw] = sample(track, t);
    p.left = [arm, bend, out, twist];
    p.staff = pitch;
    p.bank = bank;
    p.staffYaw = yaw;
  }

  // Signed time keeps the ten-tick reach continuous across the catch.
  // Tip the staff into the floor gate, loop out over the left shoulder,
  // then lead the returning body down with one sharp beat of the wrist.
  // Columns are upper arm, elbow, spread, twist, staff pitch, bank and yaw.
  const gateSweep = [
    [-10, -0.14, -1.22, 0.26,  0.05,  0.025,  0,     0],
    [ -6, -0.43, -1.64, 0.44,  0.24, -0.14,  -0.16,  0.16],
    [  0, -0.94, -0.38, 0.28,  0.22,  1.39,   0.19, -0.03],
    [  8, -0.55, -0.28, 0.28,  0.34,  2.31,   0.15, -0.2],
    [ 13, -0.38, -0.49, 0.38,  0.31,  2.33,   0.06, -0.12],
    [ 19, -0.81, -0.8,  0.69,  0.43,  1.95,  -0.13,  0.04],
    [ 23, -1.3,  -0.61, 0.5,   0.39,  1.24,   0.04,  0.06],
    [ 29, -1.81, -0.49, 0.27,  0.22,  0.61,   0.14, -0.13],
    [ 36, -1.95, -0.76, 0.22,  0.14,  0.43,   0.22, -0.05],
    [ 40, -1.64, -0.37, 0.24,  0.26,  0.96,   0.17, -0.17],
    [ 44, -0.57, -0.22, 0.28,  0.34,  2.34,   0.29, -0.17],
    [ 46, -0.49, -0.44, 0.32,  0.24,  2.34,   0.22, -0.09],
  ];
  function gatePose(p, f, time) {
    const miss = f.mode === 'grab';
    const t = miss ? Math.min(time - GRAB_CONTACT, 0) : time;
    const extend = ease(-7, 1, t);
    const dip = ease(-2, 10, t) - ease(13, 22, t);
    const lift = ease(13, 29, t) - ease(36, 43, t);
    const strike = ease(36, 44, t);
    const drive = dip + strike;
    sweepStaff(p, gateSweep, t);
    p.turn = 0.24 - 0.65 * extend - 0.19 * drive + 0.29 * lift;
    p.waist = 0.12 - 0.22 * extend - 0.16 * drive;
    p.height = 0.935 - 0.037 * extend - 0.041 * dip + 0.023 * lift - 0.086 * strike;
    p.pitch = 0.012 + 0.17 * drive - 0.13 * lift;
    p.roll = 0.11 * lift - 0.07 * drive;
    p.drive = 0.058 * drive - 0.048 * lift;
    // The victim crosses several metres between portals. Track the two
    // apertures with the eyes instead of snapping at the instant of transfer.
    p.focusPitch =
      0.12 +
      0.48 * (ease(-1, 11, t) - ease(12, 24, t)) -
      0.66 * ease(15, 27, t) +
      1.08 * ease(32, 45, t);
    p.gaze = 0.04 + 0.28 * sin(PI * ease(14, 29, t));
    p.right = [
      0.38 + 0.29 * extend - 0.51 * lift,
      -0.91 - 0.78 * extend,
      -0.22 - 0.34 * lift,
      -0.62,
    ];
    p.stepL = [0.085 + 0.13 * extend, 0.06 * sin(PI * extend), 0.03];
    p.stepR = [-0.115 - 0.08 * extend, 0.046 * lift, -0.046];
    if (miss) p.recover = ease(11, GRAB_END - 1, time);
  }

  function gateFall(p, t) {
    // The feet slip first. Elbows and wrists lag behind the fall, then
    // the knees and chin fold in before the returning floor impact.
    const slip = ease(2, 12, t);
    const reach = ease(5, 18, t);
    const twist = ease(13, 35, t);
    const tuck = ease(33, 45, t);
    const compress = ease(41, 46, t);
    p.height = 0.79 - 0.07 * slip + 0.12 * reach - 0.29 * compress;
    p.turn = -0.15 + 0.58 * slip - 1.05 * twist + 0.58 * tuck;
    p.waist = -0.18 + 0.45 * twist;
    p.pitch = 0.1 - 0.51 * slip + 0.22 * twist + 0.83 * tuck;
    p.roll = -0.24 * slip + 0.53 * twist - 0.22 * tuck;
    p.focusPitch = 0.55 * slip - 0.96 * reach + 1.23 * tuck;
    p.left = [
      -0.69 - 1.75 * reach + 1.9 * tuck,
      -1.26 + 1.1 * slip - 1.52 * tuck,
      0.54 + 0.66 * slip - 0.95 * reach,
      0.24,
    ];
    p.right = [
      -0.36 - 2.25 * slip + 2.3 * tuck,
      -0.82 + 0.46 * reach - 1.14 * tuck,
      -0.62 - 0.57 * slip + 0.91 * reach,
      -0.15,
    ];
    p.stepL = [
      0.24 - 0.58 * twist + 0.58 * tuck,
      0.34 * (slip - twist) + 0.21 * (tuck - compress),
      0.1,
    ];
    p.stepR = [-0.22 + 0.52 * twist - 0.54 * tuck, 0.34 * (twist - compress), -0.17];
    p.toeL = 0.51 * (reach - tuck);
    p.toeR = 0.37 * (slip - tuck);
  }

  // All starts have the same ten-tick tell. Only a confirmed grab
  // continues into the throw. Keep the reaching pose through the handoff.
  function grabPose(p, f, t, sixPaths) {
    const connected = f.mode === 'throw';
    const start = connected ? GRAB_CONTACT : t;
    const age = connected ? t : 0;
    const minato = !f.id,
      whis = f.id === 1;
    const grasp = ease(3, minato ? 6 : 10, start);
    const coil = ease(0, 3, start) * (1 - grasp);
    const right = minato || whis || f.id === 4;
    const side = right ? 1 : -1;
    p.height = (whis ? 0.9 : 0.78) - 0.076 * coil - 0.047 * grasp;
    p.turn = side * (-0.21 - 0.64 * coil + 0.78 * grasp);
    p.waist = 0.47 * p.turn;
    p.roll = -side * 0.12 * grasp;
    p.drive = -0.061 * coil + 0.124 * grasp;
    p.pitch = (whis ? 0.07 : 0.19) + 0.2 * grasp;
    p.head = -0.17 * grasp;
    p.left = [-0.53 + 0.8 * grasp, -1.23 + 0.48 * grasp, 0.53, -0.16];
    p.right = [0.22 + 0.65 * grasp, -0.92, -0.52, 0.17];
    p[right ? 'right' : 'left'] = [
      -0.5 - 1.31 * grasp - (minato ? 1.59 * coil : 0),
      -1.61 + 1.38 * grasp,
      -side * 0.25,
      -side * 0.39,
    ];
    p.stepL = [0.18 + 0.17 * grasp, 0.093 * coil, 0.124];
    p.stepR = [-0.24 - 0.17 * grasp, 0.065 * grasp, -0.139];
    p.strike = grasp * (1 - ease(2, 12, age));
    p.heightTarget = minato ? 1.34 : 1.23;
    p.leftHit = !right;
    p.staff = minato ? 0.14 + 1.46 * grasp : whis ? -0.42 : -1.88;
    p.bank = whis ? -0.37 : 0.52;
    if (sixPaths && !minato && !whis) {
      if (!connected) p.recover = ease(12, GRAB_END - 1, start);
      specialGrabPose(p, f.id, grasp * (1 - ease(10, 19, start)), age);
      return;
    }
    if (!connected) {
      p.recover = ease(12, GRAB_END - 1, start);
      p.strike *= 1 - ease(10, 17, start);
      return;
    }

    const load = ease(1, 22, t);
    const cock = ease(18, 37, t);
    const hit = ease(37, 44, t);
    const motion = ease(8, 35, t);
    const drive = ease(36, 45, t);
    p.stepL[1] += 0.071 * sin(PI * motion);
    p.stepR[1] += 0.079 * drive;
    if (minato) {
      // Snap the wrist past the release, vanish in a low crouch, then
      // catch the ring in the new stance and slash across the ribs.
      if (t < 18) {
        const fold = ease(1, 17, t);
        p.height -= 0.19 * fold;
        p.drive -= 0.195 * fold;
        p.pitch += 0.36 * fold;
        p.turn += 0.59 * fold;
        p.right[0] += 1.3 * fold;
        p.right[1] -= 1.08 * fold;
        p.right[3] -= 0.55 * fold;
        p.left[0] += 0.69 * fold;
        p.stepR[1] += 0.108 * fold;
        return;
      }
      // Stretch the wind-up, retaining the fast contact from Flash Dance.
      const phase = -8 + 4 * ease(18, 37, t) + 0.58 * Math.max(0, t - 37);
      dancePose(p, { slice: 0, contactTick: 0 }, phase);
      p.strike = ease(40, 43, t);
      p.heightTarget = 1.36 - 0.28 * hit;
      p.stepL[1] = 0.21 * (1 - ease(18, 30, t));
      p.stepR[1] += 0.17 * (1 - ease(18, 25, t));
    } else if (whis) {
      // Withdraw the catching hand, dip the gold staff under the guard
      // and lift the orb with a short rotation of the left wrist.
      p.height += 0.044 * load - 0.086 * cock + 0.094 * hit;
      p.stepL[0] -= 0.18 * load;
      p.stepR[0] += 0.21 * load;
      p.stepR[1] *= 1 - motion;
      p.turn += -0.63 * load + 0.35 * cock - 0.68 * hit;
      p.waist = 0.51 * p.turn;
      p.pitch -= 0.2 * load - 0.16 * cock + 0.31 * drive;
      p.head += 0.23 * load - 0.19 * drive;
      p.right = [-1.81 + 2.16 * load, -0.23 - 1.7 * load, -0.25 - 0.28 * load, -0.39];
      p.left = [0.27 + 0.29 * load + 0.37 * hit, -0.75 - 0.51 * hit, 0.53 - 0.25 * cock, -0.16];
      p.staff += 2.75 * load - 0.16 * cock - 0.85 * hit;
      p.bank += 0.45 * load;
      p.staffYaw = -1.31 * load + 0.86 * cock + 0.24 * hit;
      p.drive -= 0.24 * load - 0.04 * drive;
    } else if (f.id === 2) {
      // Sweep the planted ankle before winding the pommel back to strike.
      const low = ease(0, 14, t) * (1 - ease(19, 31, t));
      const sweep = ease(9, 17, t) * (1 - ease(17, 27, t));
      p.height -= 0.185 * low + 0.056 * cock - 0.084 * hit;
      p.pitch -= 0.58 * low + 0.13 * cock - 0.28 * drive;
      p.turn += 1.62 * sweep - 0.55 * cock + 1.83 * hit;
      p.waist = 0.49 * p.turn;
      const drawFoot = ease(0, 8, t) * (1 - ease(25, 32, t));
      const strikeFoot = [0.18 - 1.39 * sweep, 1.13 - 0.98 * sweep, -0.23, 0.26];
      p.legR = reach(p.height - 0.08 - p.stepR[1], p.stepR[0], p.stepR[2]).map((angle, i) =>
        lerp(angle, strikeFoot[i], drawFoot),
      );
      p.left[0] += 1.1 * low + 2.56 * hit;
      p.left[1] -= 1.06 * load;
      p.right = [
        0.87 - 0.76 * cock - 2 * hit,
        -0.92 - 0.76 * cock + 1.48 * hit,
        -0.52,
        0.17 - 0.56 * hit,
      ];
      p.drive += 0.076 * sweep - 0.18 * cock + 0.195 * drive;
      p.staff += 0.24 * load;
      p.bank *= 1 - cock;
      p.staffYaw = -0.61 * low + 0.31 * cock - 0.31 * hit;
      if (t >= 30) {
        p.leftHit = false;
        p.strike = ease(40, 43, t);
        p.heightTarget = 1.14;
        p.stampGap = 0.194;
      }
    } else if (f.id === 3) {
      // Form a seal inside the circling crows, then open the same hand.
      p.height += 0.102 * load - 0.19 * drive;
      p.pitch -= 0.34 * load - 0.47 * drive;
      p.turn += 0.83 * load + 0.37 * cock - 1.48 * hit;
      p.waist = 0.5 * p.turn;
      p.left[1] -= 1.53 * load - 1.46 * hit;
      p.right[0] -= 1.09 * load - 1.17 * drive;
      p.drive -= 0.182 * load - 0.226 * drive;
      p.seal = ease(6, 16, t) * (1 - ease(31, 38, t));
      p.sealHeight = 0.136;
      p.stamp = ease(37, 43, t);
      p.strike += p.stamp;
      p.stampGap = 0.154;
    } else if (f.id === 5) {
      p.height += 0.093 * load - 0.15 * drive;
      p.turn += 0.39 * load - 0.91 * drive;
      p.waist = 0.48 * p.turn;
      p.pitch += 0.29 * drive - 0.19 * load;
      p.drive += 0.131 * drive;
      p.left = [
        -1.42 - 0.69 * load + 1.12 * drive,
        -0.51 - 0.51 * load + 0.74 * drive,
        0.28,
        -0.11,
      ];
      p.right = [0.21 + 0.48 * motion, -1.18, -0.6, 0.21];
      p.staff = -0.14 - 0.72 * motion;
      p.bank = 0.34;
      p.strike = 1;
      p.leftHit = true;
      p.heightTarget = 1.18 + 0.49 * load - 0.86 * drive;
    } else {
      // The shoulder hauls the rival into Kamui, holds them at the apex
      // and throws the weight down into the leading leg.
      const lift = ease(5, 29, t);
      p.height += 0.116 * lift - 0.347 * drive;
      p.pitch -= 0.59 * lift - 1.04 * drive;
      p.turn += 0.52 * lift - 0.42 * drive;
      p.waist = 0.43 * p.turn;
      p.roll += 0.09 * motion - 0.23 * drive;
      p.head += 0.67 * drive - 0.23 * lift;
      p.left[0] += 0.91 * drive;
      p.right[0] -= 0.52 * lift - 1.03 * drive;
      p.drive += 0.114 * drive - 0.092 * lift;
      p.stepR[1] += 0.146 * drive;
      p.strike = 1;
      p.heightTarget = 1.23 + 0.44 * lift - 0.98 * drive;
    }
  }

  function specialCaughtPose(p, f, t, recoil) {
    if (f.thrower === 2) {
      // Keep the ribs centered in the Susanoo fist as both knees fold.
      const lift = ease(9, 23, t);
      const crush = ease(21, 30, t);
      const squeeze = ease(38, 43, t);
      p.pitch = 0.07 - 0.24 * recoil + 0.31 * crush + 0.21 * squeeze;
      p.head = 0.13 - 0.27 * lift + 0.58 * crush + 0.41 * squeeze;
      p.height -= 0.088 * crush + 0.063 * squeeze;
      p.drive = -0.091 * crush - 0.044 * squeeze;
      p.stepL = [0.22, 0.17 * lift + 0.17 * crush, 0.13];
      p.stepR = [-0.19 + 0.28 * crush, 0.09 * lift + 0.1 * crush, -0.12];
      p.left[2] += 0.88 * lift - 0.37 * crush;
      p.right[2] -= 0.76 * lift - 0.24 * crush;
    } else if (f.thrower === 3) {
      const shield = ease(4, 14, t) * (1 - ease(25, 35, t));
      const turn = f.throwCrossed ? ease(19, 39, t) : 0;
      const cut = ease(40, 45, t);
      p.turn += 0.93 * turn - 1.23 * cut;
      p.waist += 0.46 * turn - 0.51 * cut;
      p.gaze = 1.84 * turn - 1.65 * cut;
      p.height -= 0.13 * shield;
      p.pitch += 0.38 * shield + 1.14 * cut;
      p.roll += 0.18 * shield - 0.39 * cut;
      p.head += 0.47 * shield + 0.74 * cut;
      p.left[0] -= 1.37 * shield;
      p.left[1] -= 0.91 * shield;
      p.right[0] -= 1.1 * shield;
      p.right[1] -= 1.32 * shield;
    } else if (f.thrower === 4) {
      const tug = sin(PI * ease(10, 24, t));
      const lift = ease(13, 26, t);
      const slam = ease(32, 40, t);
      const rebound = sin(PI * ease(40, 46, t));
      p.height -= 0.41 * slam - 0.081 * rebound;
      p.pitch = 0.52 * tug - 0.61 * lift + 1.53 * slam - 0.27 * rebound;
      p.head = 0.39 * tug - 0.53 * lift + 1.52 * slam - 0.44 * rebound;
      p.roll -= 0.27 * lift;
      p.stepL = [0.31, 0.32 * lift - 0.3 * slam, 0.14];
      p.stepR = [-0.37, 0.16 * (lift - slam), -0.21];
      p.left[0] -= 0.62 * slam;
      p.right[0] -= 1.2 * slam;
    } else {
      const drag = ease(1, 10, t) * (1 - ease(12, 22, t));
      const hang = ease(7, 21, t);
      const blast = ease(39, 45, t);
      p.pitch += 0.61 * drag - 0.24 * hang;
      p.head += 0.53 * drag - 0.32 * hang;
      p.roll -= 0.31 * drag;
      p.left[0] += 0.86 * drag - 0.91 * hang;
      p.right[0] += 0.64 * drag;
      p.stepL = [0.16 - 0.55 * drag + 0.22 * blast, 0.12 * hang, 0.14];
      p.stepR = [-0.24 - 0.33 * drag + 0.27 * blast, 0.19 * drag + 0.08 * hang, -0.14];
    }
  }

  function caughtPose(p, f, t, sixPaths) {
    const id = f.thrower;
    const recoil = ease(0, 4, t) * (1 - ease(4, 14, t));
    const anticipation = ease(2, 26, t);
    const jolt = ease(42, 46, t);
    p.height -= 0.038 * recoil;
    p.pitch = 0.073 - 0.33 * recoil - 0.41 * jolt;
    p.turn = -0.14 + 0.39 * recoil;
    p.head = 0.064 - 0.38 * recoil - 0.35 * jolt;
    p.drive = -0.047 * recoil - 0.072 * jolt;
    p.left = [-0.74 + 0.57 * anticipation, -1.28 + 0.68 * anticipation, 0.61 + 0.32 * jolt, 0.15];
    p.right = [-0.32 + 0.65 * anticipation, -0.75, -0.64 - 0.43 * jolt, 0.32];
    p.staff = f.id === 1 ? -0.4 : f.id === 2 ? -1.92 : 2.23;
    p.bank = 0.58;
    if (sixPaths && id >= 2) return specialCaughtPose(p, f, t, recoil);
    if (!id) {
      const lookBack = f.throwCrossed ? ease(18, 40, t) : 0;
      p.waist += 0.22 * lookBack;
      p.turn += 0.95 * lookBack;
      p.gaze = 1.86 * lookBack;
      p.left[0] -= 1.14 * lookBack;
      p.left[1] -= 0.42 * lookBack;
      p.head += 0.23 * anticipation;
      p.pitch += 0.88 * jolt;
    } else if (id === 1) {
      p.pitch += 0.43 * anticipation - 0.35 * jolt;
      p.head += 0.38 * anticipation - 0.48 * jolt;
      p.height -= 0.119 * anticipation - 0.174 * jolt;
    } else if (id === 2) {
      const buckle = ease(15, 23, t) * (1 - ease(28, 43, t));
      p.height -= 0.157 * buckle;
      p.pitch -= 0.51 * buckle;
      p.roll -= 0.32 * buckle;
      p.stepL[0] += 0.248 * buckle;
      p.stepL[1] += 0.21 * buckle;
      p.left[2] += 0.72 * buckle;
      p.right[2] -= 0.44 * buckle;
    } else if (id === 3) {
      p.head += 0.48 * anticipation;
      p.turn -= 0.41 * anticipation;
      p.roll += 0.19 * anticipation;
    } else {
      const lift = ease(5, 29, t);
      const fall = ease(36, 45, t);
      p.height += 0.32 * lift - 0.61 * fall;
      p.pitch -= 0.44 * lift - 1.19 * fall;
      p.head -= 0.6 * lift - 1.27 * fall;
      p.turn -= 0.42 * lift;
      p.stepL[1] += 0.54 * lift - 0.5 * fall;
      p.stepR[1] += 0.45 * lift - 0.45 * fall;
    }
  }

  function chargePose(p, f, t) {
    const w = f.id === 1,
      eye = f.id === 3,
      blade = f.id === 2;
    const draw = ease(0, 12, t),
      press = sin(PI * draw),
      pulse = 0.035 * sin(t * 0.37) * draw;
    p.height = (w ? 0.91 : eye ? 0.85 : 0.77) - 0.1 * press + 0.32 * pulse;
    p.pitch = (w ? 0.03 : 0.14) + 0.19 * press - 0.11 * draw;
    p.turn = (w ? 0.18 : blade ? 0.26 : -0.18) * (1 - 0.51 * draw);
    p.waist = 0.53 * p.turn;
    p.head = 0.21 * press - 0.12 * draw + pulse;
    p.stepL = [0.125, 0, w ? 0.063 : 0.166];
    p.stepR = [-0.16, 0, w ? -0.069 : -0.166];
    p.left = [-0.12 - 0.62 * draw, -1.12 - 1.02 * draw, 0.7 - 0.32 * draw + pulse, -0.41];
    p.right = [-0.06 - 0.46 * draw, -1.21 - 0.84 * draw, -0.82 + 0.39 * draw - pulse, 0.55];
    if (eye) {
      p.seal = draw;
      p.sealHeight = 0.12;
      p.right = [-0.36, -1.55, -0.46, 0.95];
    } else if (w) {
      p.left = [-0.05 - 0.48 * draw, -1.08, 0.37, 0.1];
      p.right = [-0.65 - 0.85 * draw, -1.21 + 0.45 * draw, -0.67, 0.14];
      p.staff = -0.26 + 0.35 * draw;
      p.bank = -0.3;
      p.wrist = [-0.12, 0.7, -0.49];
    } else if (blade) {
      p.left[0] += 0.16;
      p.left[3] = 0.11;
      p.right = [0.48, -0.81, -0.67, 0.25];
      p.staff = -1.91;
      p.bank = 0.73;
    }
  }

  // Two distinct strikes share a link. The first wrist is already folding
  // as the other reaches contact. Routes use the same combat clock, even
  // when a freeze holds a link at the first beat.
  function chainPose(p, f, t) {
    const { id, route, stage, finisher } = f;
    const w = id === 1,
      blade = id === 2,
      eye = id === 3;
    const high = route === 'up',
      low = route === 'down',
      aerial = route === 'air' || f.airborne;
    const first = f.move[0],
      second = f.move[1];
    const swing = ease(first - 4, first + 0.1, t);
    const reverse = finisher ? 0 : ease(first + 0.12, second + 0.06, t);
    const tail = ease(finisher ? first : second, (finisher ? first : second) + 5, t);
    const dir = stage % 2 ? -1 : 1;
    const pivot = dir * (-0.84 + 1.51 * swing - 1.44 * reverse + 0.31 * tail * (finisher ? 1 : -1));
    const drive = sin(PI * ease(1, finisher ? 17 : 15, t));
    const hitA =
      ease(first - 2.7, first - 0.32, t) *
      (1 - ease(first + 0.3, first + (finisher ? 5.5 : 3.3), t));
    const hitB = finisher
      ? 0
      : ease(second - 2.8, second - 0.22, t) * (1 - ease(second + 0.58, second + 4.7, t));
    const lead = dir > 0 ? hitA : hitB,
      off = dir < 0 ? hitA : hitB;
    p.recover = ease(second + 3, f.move[2] - 1, t);
    p.height =
      (w ? 0.888 : 0.78) -
      (low ? 0.13 : 0.035) * drive +
      (high ? 0.12 : 0.04) * swing -
      0.062 * tail;
    p.waist = 0.58 * pivot;
    p.turn = pivot;
    p.drive = 0.093 * drive;
    p.head = high ? -0.17 * drive : low ? 0.19 * drive : 0;
    p.pitch = (w ? 0.03 : 0.16) + (low ? 0.34 : high ? -0.14 : 0.16) * drive;
    p.roll = dir * (0.16 - 0.32 * swing + 0.27 * reverse);
    p.stepL = [0.23 + 0.08 * drive, 0.08 * (1 - swing), 0.117];
    p.stepR = [-0.268 - 0.095 * drive, 0.065 * drive, -0.115];
    p.left = [-0.49 - 1.12 * off + 0.64 * lead, -1.41 + 1.23 * off, 0.51 - 0.33 * off, 0.43 * off];
    p.right = [
      -0.47 - 1.16 * lead + 0.74 * off,
      -1.33 + 1.18 * lead,
      -0.53 + 0.32 * lead,
      -0.41 * lead,
    ];
    if (aerial) {
      p.legL = [-1.34 + 0.53 * swing, 1.78 - 0.84 * swing, 0.32, 0.27];
      p.legR = [0.23 - 0.61 * reverse, 0.89, -0.27, 0.39];
    }
    if (eye && route === 'air' && finisher) {
      // Tuck over the supporting hip, then drive the heel downward.
      const descend = ease(first - 5, first + 1, t);
      p.waist = 0.46 - 1.21 * descend;
      p.turn = 0.91 - 1.37 * descend;
      p.pitch = -0.89 + 0.98 * descend;
      p.legL = [-0.46 - 0.86 * descend, 1.74 - 0.29 * descend, 0.23, 0.37];
      p.legR = [-2.3 + 1.37 * descend, 1.61 - 1.46 * descend, -0.38, 0.19];
      p.left = [0.21, -0.87, 1.26, 0.13];
      p.right = [0.47, -0.62, -1.19, -0.22];
      p.head = -0.14 + 0.59 * descend;
      return;
    }
    if (
      !finisher &&
      ((high && stage === 1) || (low && !stage) || (route === 'air' && stage === 2))
    ) {
      // The planted knee takes the weight before a sweep or scissor kick.
      p.height = low ? 0.61 : 0.85;
      p.pitch = low ? 0.18 : -0.37 * drive;
      p.roll = low ? -0.44 : 0.23 * drive;
      p.turn = pivot * 0.64;
      p.waist = pivot * 0.34;
      p.legR = [
        -0.86 - (low ? 0.52 : 1.12) * hitA,
        1.24 - 1.12 * hitA,
        -0.22 + 0.37 * reverse,
        0.18,
      ];
      if (aerial || high) p.legL = [-0.69 - 1.25 * hitB, 1.26 - 1.17 * hitB, 0.18, 0.31];
      else p.stepL = [0.11, 0, 0.18];
      p.left = [0.19, -0.82, 0.86, 0.13];
      p.right = [0.04, -0.64, -1.13, -0.22];
      p.staff = w ? -0.38 : blade ? -1.71 : 2.2;
      p.bank = w ? -0.46 : 0.46;
      return;
    }
    if (blade) {
      const angle = -1.4 + 1.75 * swing - 1.44 * reverse;
      p.staffYaw = dir * angle;
      p.staff = (low ? 2.3 : high ? 0.88 : 1.53) + dir * (0.34 - 0.74 * swing + 0.91 * reverse);
      p.bank = -0.41 * pivot;
      p.right = [
        -1.72 + (low ? 0.54 : high ? -0.32 : 0.04) + 0.36 * tail,
        -0.64 + 0.45 * (hitA + hitB),
        -0.55,
        -0.34 * pivot,
      ];
      if (finisher) {
        p.left = [-1.02 - 0.41 * swing, -1.38 + 1.22 * swing, 0.41, 0.21];
        p.right = [0.64, -0.39, -0.66, 0.31];
        p.staff = -1.93;
        p.turn = 0.52 - 1.16 * swing;
        p.pitch += low ? 0.49 * swing : 0;
        p.head = -0.19 + 0.29 * swing;
      }
    } else if (w) {
      p.left = [-0.49 - 1.03 * drive, -1.22 + 1.02 * drive, 0.54 - 0.31 * drive, 0.16];
      p.staff = (low ? 1.92 : high ? 1.13 : 1.57) + 0.53 * pivot;
      p.staffYaw = dir * (1.7 - 1.8 * swing + 3.16 * reverse + 0.48 * tail);
      p.bank = 0.44 * pivot;
      if (finisher || !stage) {
        p.staff = -0.49;
        p.staffYaw = 0;
        p.bank = -0.39;
        p.left = [0.33, -1.19, 0.51, 0.19];
        p.right = [0.21 - 1.72 * swing, -1.49 + 1.28 * swing, -0.3, -0.33 * swing];
        p.wrist = [-0.07, 1.41 * swing, -0.86 * swing];
        p.strike = hitA;
        p.heightTarget = low ? 0.91 : high ? 1.41 : 1.19;
        if (!finisher) {
          p.left[0] -= 1.76 * reverse;
          p.staff += 1.95 * reverse;
        }
      }
    } else if (eye && finisher && ['neutral', 'flame'].includes(route)) {
      // Hold the seal at the lips through the exhale.
      p.turn = -0.32 + 0.46 * swing;
      p.waist = -0.23;
      p.height = 0.84 - 0.13 * swing;
      p.pitch = -0.17 + 0.51 * swing;
      p.head = -0.06 + 0.16 * swing;
      p.seal = ease(0, 7, t);
      p.sealHeight = 0.145;
      if (route === 'flame') {
        p.spin = -2 * PI * ease(0, 9, t);
        p.legL = [-1.48 + 0.47 * swing, 1.75 - 0.51 * swing, 0.27, 0.33];
        p.legR = [-1.24 + 1.75 * swing, 1.62 - 0.94 * swing, -0.16, 0.22];
        p.pitch += 0.41 * swing;
        p.head += 0.36 * swing;
      }
      p.left = [-0.74, -1.88, 0.44, -0.44];
      p.right = [-0.54 + 1.31 * swing, -1.13 + 0.71 * swing, -0.48, 0.13];
    } else {
      p.staff = low && finisher ? 0.18 + 2.23 * swing : 1.49 + 0.79 * lead;
      p.bank = 0.46 * pivot;
      p.strike = Math.max(lead, off);
      p.leftHit = off > lead;
      p.heightTarget = high ? 1.08 + 0.38 * swing : low ? 0.93 : 1.21;
      if (finisher) {
        p.leftHit = false;
        p.strike = hitA;
        p.turn = -1.03 + 1.64 * swing + 0.29 * tail;
        p.waist = p.turn * 0.58;
        p.right = [
          (low ? -2.83 : 0.78) + (low ? 1.48 : -2.43) * swing,
          -1.24 + 1.13 * swing,
          -0.77 + 0.54 * swing,
          -0.62 * swing,
        ];
        p.left = [-1.22 + 2.08 * swing, -0.81, 0.57 + 0.29 * swing, -0.12];
        p.pitch += (low ? 0.52 : high ? -0.23 : 0.18) * swing;
        p.heightTarget = low ? 0.89 : high ? 1.56 : 1.24;
      } else if (eye && stage === 1) {
        p.strike = 0;
        p.left = [-1.71, -1.17 + 1.02 * swing, 0.23 + 0.95 * swing, -0.41];
        p.right = [-2.37 + 0.87 * reverse, -1.3 + 1.14 * reverse, -0.42, -0.64 * reverse];
      }
    }
  }
  // Madara keeps the ring staff in his right hand. The free hand casts
  // from a low guard and follows the eyes through the impact.
  function sageFinisher(p, sword, wind, t) {
    // The free hand conducts the Susanoo blade. Step into the cleave
    // before the arm follows through, keeping the staff clear behind.
    if (sword) {
      const raise = ease(0, 16, t);
      const plant = ease(12, 22, t);
      const cleave = ease(16, 25, t);
      const settle = ease(25, 34, t);
      p.turn = -0.24 + 0.67 * wind + 0.37 * raise - 1.68 * cleave;
      p.waist = -0.15 + 0.54 * wind - 0.83 * plant;
      p.height -= 0.12 * wind - 0.12 * raise + 0.26 * plant - 0.063 * settle;
      p.pitch += 0.14 * wind - 0.35 * raise + 0.96 * cleave - 0.21 * settle;
      p.roll += 0.19 * raise - 0.43 * cleave;
      p.drive = -0.13 * wind + 0.28 * plant;
      p.head = 0.14 * wind - 0.32 * raise + 0.57 * cleave - 0.26 * settle;
      p.left = [
        -0.07 - 0.89 * wind - 1.84 * raise + 1.83 * cleave,
        -0.48 - 1.01 * wind + 0.97 * raise + 0.36 * cleave,
        0.29 + 0.39 * wind - 0.42 * cleave,
        0.25 - 0.51 * cleave,
      ];
      p.right = [-0.065 + 0.57 * cleave, -1.36 + 0.73 * cleave, -0.65, 0.25];
      p.stepL = [0.113 + 0.32 * plant, 0.18 * sin(PI * plant), 0.13];
      p.stepR[0] -= 0.21 * wind;
      p.staff -= 0.23 * wind + 0.84 * cleave;
      p.bank += 0.58 * cleave;
      p.recover = ease(31, 52, t);
      return;
    }

    // Three downbeats. Only the third commits Madara's full weight.
    const drop = (at) => ease(at - 7, at, t) * (1 - ease(at + 1, at + 6, t));
    const last = ease(47, 54, t);
    const strike = 0.64 * drop(28) + 0.78 * drop(41) + last;
    p.height -= 0.2 * strike;
    p.pitch -= 0.16 * wind - 0.61 * strike;
    p.turn += 0.27 * wind - 0.74 * strike;
    p.waist += 0.12 * wind - 0.36 * strike;
    p.left = [-0.07 - 2.74 * wind + 2.15 * strike, -0.48 + 0.24 * wind, 0.34, -0.13];
    p.openHand = 0.71 + (0.29 * wind - 0.69 * strike) * (1 - ease(58, 79, t));
    p.drive = 0.16 * strike;
    p.right[0] += 0.33 * wind + 0.31 * strike;
    p.stepL[0] += 0.19 * wind + 0.14 * last;
    p.stepR[0] -= 0.16 * wind;
    p.staff -= 0.21 * wind + 0.38 * strike;
    p.head = -0.34 * wind + 0.53 * strike;
    p.recover = ease(58, 79, t);
  }

  function sagePose(p, f, b, clock, t) {
    const m = f.mode,
      wave = sin(clock.seconds * 2.25);
    if (m === 'repulse') {
      // Brace against the incoming hit, drive the free palm through the
      // pressure front, then let the staff lag behind the recoil.
      const thrust = ease(0, 3.4, t);
      const recoil = ease(3, 8, t);
      p.height = 0.756 + 0.091 * thrust - 0.036 * recoil;
      p.waist = 0.11 - 0.43 * thrust + 0.14 * recoil;
      p.turn = 0.34 - 1.09 * thrust + 0.26 * recoil;
      p.pitch = 0.28 - 0.23 * thrust - 0.16 * recoil;
      p.drive = -0.086 + 0.19 * thrust - 0.15 * recoil;
      p.head = 0.12 - 0.19 * thrust + 0.1 * recoil;
      p.left = [-0.32 - 1.23 * thrust, -1.91 + 1.67 * thrust, 0.34, 0.16];
      p.stamp = p.strike = thrust * (1 - ease(7, 12, t));
      p.stampGap = 0.1;
      p.heightTarget = 1.27;
      p.right = [-0.39 + 0.84 * thrust, -1.31 + 0.45 * thrust, -0.61, 0.28];
      p.staff = 0.11 - 0.53 * thrust + 0.26 * recoil;
      p.bank = 0.13 + 0.31 * ease(1, 6, t);
      p.stepL = [0.17 + 0.14 * thrust, 0.08 * sin(PI * thrust), 0.14];
      p.stepR = [-0.32, 0, -0.14];
      p.recover = ease(8, 15, t);
      return true;
    }
    if (!['idle', 'run', 'step', 'fan', 'super', 'nova', 'barrage', 'shot', 'guard'].includes(m))
      return false;
    p.height = 0.904 + 0.008 * wave;
    p.waist = -0.15;
    p.turn = -0.24 + 0.024 * wave;
    p.head = 0.018 * wave;
    p.pitch = 0.028 + 0.012 * wave;
    p.left = [-0.07 - 0.037 * wave, -0.48, 0.29, -0.05];
    p.right = [-0.065, -1.36 + 0.06 * wave, -0.49, 0.25];
    p.stepL = [0.113, 0, 0.096];
    p.stepR = [-0.152, 0, -0.092];
    p.staff = -0.047 + 0.019 * wave;
    p.bank = 0.076;
    if (m === 'idle' || m === 'run') {
      if (b.portrait) {
        p.turn = 0.04;
        p.waist = 0.105;
        p.left = [-0.36, -0.68, 0.39, 0.37];
        p.gaze = 0.14;
        p.head = 0.09;
      }
      return true;
    }
    if (m === 'guard') {
      p.height = 0.774;
      p.turn = -0.51;
      p.waist = -0.29;
      p.pitch = 0.17;
      p.right = [-0.91, -1.51, -0.23, -0.06];
      p.left = [-0.62, -1.92, 0.35, 0.18];
      p.bank = -1.01;
      p.staff = -0.1;
      p.staffYaw = 0.33;
      p.stepL[0] = 0.29;
      p.stepR[0] = -0.34;
      return true;
    }
    const wind = b.cut ? ease(0.08, 0.79, clock.charge) : 1;
    if (b.sixPaths && (m === 'barrage' || m === 'nova')) {
      sageFinisher(p, m === 'barrage', wind, t);
      return true;
    }
    const release = ease(f.contactTick - (m === 'nova' ? 12 : 6), f.contactTick, t);
    const follow = ease(f.contactTick, f.contactTick + 7, t);
    p.recover = ease(f.move[1] + 2, f.move[2] - 1, t);
    p.left = [-0.41 - 0.38 * wind, -1.4 - 0.61 * wind, 0.45, -0.18];
    p.turn = -0.44 - 0.25 * wind;
    p.height -= 0.055 * wind;
    p.right[0] += 0.28 * wind;
    p.head = 0.12 * wind;
    if (m === 'step' || m === 'fan') {
      p.seal =
        (m === 'fan' ? ease(0, 4, t) : 1) *
        (1 - ease(m === 'fan' ? 10 : 0, m === 'fan' ? 19 : 9, t));
      p.sealHeight = 0.123 + 0.033 * wave;
      p.turn = -0.216 + 0.108 * release;
      p.head = 0.18 - 0.21 * release;
      p.left = [-0.66 - 0.73 * release, -1.86 + 1.51 * release, 0.23 + 0.39 * release, 0.19];
      p.pitch += 0.104 * release;
    } else if (m === 'nova') {
      // Raise the open hand above the brow, then drive it down as the meteor lands.
      const arc = sin(PI * release);
      p.height += 0.05 * wind - 0.193 * release;
      p.pitch = -0.159 * wind + 0.61 * release;
      p.turn = -0.34 + 0.88 * release;
      p.left = [
        -1.21 - 1.59 * wind + 2.58 * release,
        -0.42 + 0.25 * release,
        0.32 + 0.31 * arc,
        -0.11,
      ];
      p.right = [0.23 + 0.31 * release, -1.05, -0.49, 0.31];
      p.stepL[0] = 0.18 + 0.24 * release;
      p.drive = 0.142 * release;
      p.staff = -0.27 - 0.32 * release;
      p.head = -0.31 * wind + 0.52 * release;
    } else if (m === 'super' && b.majesticWave) {
      // Plant the front foot and hold the hand seal through the exhale.
      p.recover = ease(f.contactTick + 11, f.move[2] - 1, t);
      p.seal = (b.cut ? wind : 1) * (1 - p.recover);
      p.sealHeight = 0.14;
      p.turn = -0.27 + 0.34 * release;
      p.pitch = -0.085 * wind + 0.46 * release - 0.09 * follow;
      p.head = 0.08 * wind - 0.19 * release;
      p.height -= 0.074 * release;
      p.stepL[0] = 0.19 + 0.17 * release;
      p.stepR[0] = -0.22 - 0.19 * release;
      p.waist = -0.34;
      p.staff = -0.12 - 0.57 * release;
      p.left = [-0.71 - 0.33 * release, -1.82, 0.38, -0.18];
    } else if (m === 'barrage') {
      const dash = ease(6, 11, t) * (1 - follow);
      p.height -= 0.179 * dash;
      p.turn = 0.34 * wind - 1.19 * release;
      p.waist = 0.43 * p.turn;
      p.pitch = 0.14 + 0.58 * dash;
      p.head = -0.29 * dash;
      p.left = [0.45 - 2.18 * release, -1.2 + 0.96 * release, 0.43 - 0.27 * release, 0.12];
      p.right = [0.34 + 0.63 * dash, -0.47, -0.72, 0.16];
      p.stepL = [0.297 + 0.13 * dash, 0.135 * dash, 0.12];
      p.stepR = [-0.46, 0, -0.175];
      p.staff = -1.24 * dash;
      p.bank = 0.38;
      p.leftHit = true;
      p.strike = release * (1 - follow);
      p.heightTarget = 1.14;
    } else {
      p.turn = 0.25 * wind - 0.88 * release;
      p.pitch = 0.09 + 0.25 * release;
      p.waist = 0.34 * p.turn;
      p.drive = 0.15 * release;
      p.stepL[0] = 0.28 + 0.08 * release;
      p.left = [-0.33 - 1.26 * release, -1.85 + 1.68 * release, 0.41 - 0.29 * release, -0.21];
      p.staff = -0.4 * release;
      p.head = 0.09 * wind - 0.15 * release;
    }
    return true;
  }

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
      // The close guard and sidestep blend into this angle before any
      // attack pose takes over. Never add their offsets to undefined.
      staffYaw: 0,
      bank: 0,
      fall: 0,
      drive: 0,
      spin: 0,
    };
    p.left[0] += breath * 2;
    p.right[0] -= breath * 3;
    if (f.tsuku) {
      const recoil = ease(0, 5, f.flash || 0);
      const strain = sin((180 - f.tsuku) * 0.14);
      p.turn = -0.18 + 0.19 * recoil;
      p.waist = 0.14;
      p.pitch = 0.53 - 0.49 * recoil + 0.033 * strain;
      p.roll = -0.14 + 0.07 * recoil;
      p.head = 0.74 - 0.7 * recoil;
      p.headRoll = 0.19;
      p.height = 0.731 - 0.018 * strain;
      p.left = [-0.36, -0.79, 0.73 + 0.22 * recoil, -0.31];
      p.right = [0.32, -1.11, -0.44 - 0.21 * recoil, 0.66];
      p.stepL = [0.29, 0, 0.11];
      p.stepR = [-0.38, 0, -0.105];
      p.staff = f.id === 2 ? -1.89 : -0.29;
      p.bank = 0.44;
      return p;
    }
    if (state === 'grab' || state === 'throw') {
      if (f.id === 1 && b.sixPaths && b.spatialKit) gatePose(p, f, t);
      else grabPose(p, f, t, b.sixPaths);
      return p;
    }
    if (state === 'caught') {
      caughtPose(p, f, t, b.sixPaths);
      if (f.thrower === 1 && b.sixPaths && b.spatialKit) gateFall(p, t);
      return p;
    }
    if (state === 'tired') {
      tiredPose(p, f, t);
      return p;
    }
    if (w && b.timeKit && spatialPose(p, f, b, clock, t)) return p;
    if (state === 'guardDash') {
      if (f.stepLane?.arc) guardArcPose(p, f, b, t);
      else guardDashPose(p, f, b, t);
      return p;
    }
    if (state === 'charge') {
      chargePose(p, f, t);
      return p;
    }
    if (state === 'dance' && f.move) {
      dancePose(p, f, t);
      return p;
    }
    if (state === 'chain' && f.move) {
      chainPose(p, f, t);
      return p;
    }
    if (f.id === 5 && sagePose(p, f, b, clock, t)) return p;
    if (f.id === 4 && obitoPose(p, f, b, clock, t)) return p;
    if (f.id === 3 && itachiPose(p, f, b, clock, t)) return p;
    if (f.id === 3 && state === 'run') {
      itachiPose(p, { mode: 'idle' }, b, clock, t);
      return p;
    }
    if ((state === 'idle' || state === 'run') && !b.portrait) {
      balance(p, f, clock);
      return p;
    }
    if (f.id === 2 && swordPose(p, f, b, clock, t)) return p;
    if (w && angelPose(p, f, b, clock, t)) return p;
    if (state === 'dash') {
      // Long rushes stay extended at speed, then plant on approach.
      const brake = f.chakraRush
        ? ease(0, 3, t) * (1 - ease(12, 80, Math.abs(f.vx)))
        : ease(6, 10, t);
      const drive = ease(-2, 3, t) * (1 - (f.chakraRush ? brake : ease(6, 12, t)));
      p.drive = 0.102 * drive - 0.048 * brake;
      p.roll = (w ? -0.08 : 0.17) * sin(0.39 * t);
      p.head = -0.17 + 0.23 * brake;
      p.pitch = w ? 0.47 + 0.09 * drive : 0.79 + 0.21 * drive;
      p.turn = w ? 0.06 : 0.18;
      p.waist = w ? 0 : -0.16;
      p.height = w ? 1.035 + 0.026 * drive : 0.67 - 0.068 * drive - 0.052 * brake;
      p.legL = w ? [0.08, 0.32, 0.065, 0.35] : [-1.3 - 0.22 * drive, 1.62, 0.18, 0.3];
      p.legR = w ? [0.3, 0.39, -0.12, 0.43] : [0.48 + 0.26 * drive, 0.64, -0.18, 0.52];
      p.left = w ? [0.3, -1.03, 0.35, 0] : [1.17, -0.44, 0.38, -0.18];
      p.right = w ? [0.95, -0.46, -0.27, 0.11] : [1.18, -0.41, -0.42, 0.18];
      p.staff = w ? -0.36 - 0.11 * wave : 4.1;
      if (f.id === 3) {
        p.pitch = 0.56 + 0.14 * drive;
        p.height = 0.734;
        p.left = [0.74, -0.47, 0.42, -0.18];
        p.right = [0.86, -0.39, -0.41, 0.18];
      } else if (!w) {
        p.legL[0] -= 0.21 * brake;
        p.legR[0] -= brake * 0.53;
        p.left[0] -= 1.78 * brake;
        p.left[1] -= 0.79 * brake;
        p.right[2] -= 0.49 * brake;
      }
    } else if (state === 'jump') {
      flight(p, f, clock, t);
    } else if (!w && state === 'tag') {
      // Raise the open seal hand first, then sink into a left-foot lunge.
      const opponent = b.mirror?.target === f ? b.mirror.copy : b.p.find((x) => x.id !== f.id);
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
      readyGuard(p, false);
    } else if (state === 'hit' || state === 'down') {
      const down = state === 'down';
      const roll = down ? ease(0, 16, t) : 0;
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
        p.legL = [-1.29 * roll - 0.6, 0.45 + 0.39 * roll + 0.36 * recoil, 0.18, 0.36];
        p.legR = [-1.77 * roll + 0.13, 0.33, -0.2, 0.05];
        p.height -= 0.014 * roll;
        p.left[0] -= 0.77 * roll;
        p.right[0] -= 0.73 * roll;
        if (
          f.reaction?.attacker === 0 &&
          ['barrage', 'dance', 'super'].includes(f.reaction.attack)
        ) {
          // A spinning blade launches lower than a Rasengan. Untuck before
          // the earlier landing so the ankles clear the ground.
          const age = f.reaction.attack === 'dance' ? t * 1.64 : t;
          const tuck = ease(2, 10, age) * (1 - ease(19, 28, age));
          p.spin = -2 * PI * ease(2, 28, age);
          p.height = lerp(p.height, 0.68, tuck);
          p.pitch = lerp(p.pitch, 0.42, tuck);
          p.head = lerp(p.head, 0.79, tuck);
          p.fall = roll * (1 - tuck);
          p.legL = p.legL.map((v, i) => lerp(v, [-1.72, 2.04, 0.24, 0.28][i], tuck));
          p.legR = p.legR.map((v, i) => lerp(v, [-1.18, 1.78, -0.29, 0.23][i], tuck));
          p.left[0] -= 1.25 * tuck;
          p.right[0] -= 1.04 * tuck;
        }
        if (f.hp && t > 28) getUp(p, f, t);
      }
      if (!down && f.reaction) {
        const hit = f.reaction,
          kind =
            hit.attack === 'dance'
              ? ['cross', 'step', 'rise', 'heavy'][hit.slice]
              : hit.attack === 'barrage'
                ? ['cross', 'kick', 'rise', 'finish'][hit.slice]
                : hit.attack;
        const side = kind === 'kick' || kind === 'cross' || kind === 'brand' ? -1 : 1;
        const fold = ['jab', 'step', 'air', 'dive'].includes(kind);
        const lift = ['rise', 'lift', 'wheel'].includes(kind);
        const snap = sin(PI * clamp((t + 1) / 10, 0, 1));
        const strain = (1 - ease(2, 15, t)) * (0.76 + 0.34 * snap);
        p.turn = side * (0.32 + 0.28 * snap) * strain;
        p.pitch = (fold ? 0.42 : lift ? -0.68 : -0.46) * strain;
        p.drive = (-0.094 - 0.062 * snap) * strain;
        p.gaze = side * 0.67 * strain;
        p.headRoll = -0.31 * side * snap;

        p.roll = side * 0.35 * strain;
        p.waist = -0.15 * side * strain;
        p.head = (fold ? 0.37 : -0.58) * strain;
        p.left[0] += 0.32 * snap;
        p.right[0] += 0.42 * snap;
        p.left[2] += 0.46 * snap;
        p.right[2] -= 0.42 * snap;
        p.height = 0.867 - (fold ? 0.193 : lift ? 0.012 : 0.081) * strain;
        p.stepL = [0.18, 0.14 * strain, 0.14];
        p.stepR = [-0.24, 0, -0.18];
        if (hit.staffRoute && hit.attack !== 'jab') staffRecoil(p, hit, t);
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
  // Finishers are sampled on their own clock, including on subframes of the
  // impact hold. The hand keys describe a path in the fighter's local space,
  // so a KO from a projectile and a point-blank combo use the same staging.
  // tick | pelvis Y, yaw | chest yaw, pitch, roll | drive | wrist XYZ | tool pitch, yaw
  const finalBlows = [
    // Minato winds the sphere behind his shoulder, drops low, drives through.
    [
      [0, .83, -.18, -.28, .16, .01, 0, -.43, 1.07, .29],
      [12, .72, -.48, -.93, .32, .18, -.08, -.54, 1.46, -.31],
      [17, .65, -.1, -.59, .51, .12, .01, -.62, 1.03, -.12],
      [22, .73, .42, .65, .56, -.14, .12, -.015, 1.19, .81],
      [27, .76, .53, .9, .64, -.19, .16, .08, 1.29, .96],
      [44, .76, .31, .38, .32, -.06, .04, -.32, .91, .52],
    ],
    // Whis pivots the orb over his left elbow and flicks the staff down.
    [
      [0, .91, .14, .36, .02, 0, 0, .46, 1.11, .23, .21, 0],
      [12, .94, .31, .62, -.1, -.07, -.04, .54, 1.56, .04, -.87, .35],
      [17, .94, .13, .3, -.07, -.08, 0, .57, 1.82, .02, .12, -.42],
      [22, .91, -.16, -.32, .09, -.04, .01, .54, 1.27, .1, 1.69, -.58],
      [27, .9, -.24, -.5, .13, .06, .02, .41, 1.11, .26, 1.99, -.92],
      [44, .93, .13, .25, .01, .02, 0, .49, 1.14, .24, .12, -.48],
    ],
    // Sasuke draws back across the shoulder, then cuts diagonally to his hip.
    [
      [0, .81, .23, .55, .16, -.1, 0, .15, 1.09, .44, .57, -1.68],
      [13, .74, -.59, -.94, .22, .08, -.06, -.48, 1.54, -.23, -.98, .19],
      [18, .74, -.1, -.38, .24, .04, 0, -.66, 1.65, .2, .12, -1.01],
      [22, .72, .48, .62, .39, -.11, .08, -.31, 1.22, .33, 1.58, .48],
      [28, .68, .85, 1.24, .58, -.26, .12, .53, .88, .23, 2.27, 1.87],
      [44, .8, .45, .73, .24, -.11, .02, .45, 1, .39, 1.97, 1.53],
    ],
    // Itachi holds the seal, then slips the other sleeve straight past it.
    [
      [0, .85, -.1, -.18, .13, .04, 0, -.31, .93, .11],
      [12, .82, -.28, -.46, .11, .11, -.03, -.31, 1.28, .26],
      [18, .77, -.11, -.32, .23, .09, .01, -.42, 1.39, .32],
      [22, .8, .39, .69, .37, -.08, .13, 0, 1.36, .91],
      [27, .82, .45, .83, .36, -.05, .14, .05, 1.42, .93],
      [44, .85, .11, .24, .13, .01, .01, -.25, 1.01, .31],
    ],
    // Obito swings a wide hook, catches the chain and yanks it back.
    [
      [0, .8, .23, .44, .22, -.09, 0, .12, 1.38, .37],
      [12, .72, -.52, -.91, .35, .22, -.09, -.58, 1.02, -.33],
      [17, .69, -.09, -.32, .42, -.01, 0, -.73, 1.19, .21],
      [22, .74, .56, .78, .49, -.21, .15, 0, 1.19, .92],
      [26, .78, .65, 1.1, .42, -.17, .13, .25, 1.28, .76],
      [34, .72, -.28, -.46, -.09, .08, -.06, -.45, 1.1, -.14],
      [44, .8, -.14, -.23, .16, .03, -.02, -.4, 1.01, .13],
    ],
    // Madara scythes upward with the crook of the staff.
    [
      [0, .87, -.04, .18, .07, -.02, 0, -.44, 1.14, .26, .22, -.4],
      [12, .79, -.33, -.68, .19, .13, -.03, -.57, 1.05, -.23, 1.8, -2.17],
      [17, .72, -.19, -.46, .38, .06, -.02, -.57, .79, -.06, 2.17, -.85],
      [22, .84, .11, .2, .09, .09, 0, -.52, 1.01, .16, 1.27, .55],
      [29, .93, .37, .76, -.13, .14, .06, .09, 1.86, .37, .32, 1.71],
      [44, .88, .17, .29, .05, .02, .02, -.47, 1.29, .18, -.18, .51],
    ],
  ];
  // Follow the upswing of the rising route's lightning with the blade.
  const risingCut = [
    finalBlows[2][0],
    [13, .68, -.48, -.86, .38, .19, -.08, -.44, .87, -.25, 2.1, -2.32],
    [18, .66, -.12, -.43, .5, .12, 0, -.61, .67, .16, 2.31, -.88],
    finalBlows[2][3],
    [28, .9, .74, .93, -.08, -.2, .07, .36, 1.75, .31, .46, 1.37],
    finalBlows[2][5],
  ];
  function finalPose(id, shot) {
    const t = shot.age;
    const p = {
      spin: 0, fall: 0, bank: 0, striding: 1,
      stepL: [.25, 0, .13], stepR: [-.25, 0, -.13],
      left: [-.64, -1.08, .38, .17], right: [.16, -1.13, -.38, .07],
    };
    if (id !== shot.attacker) {
      // Hips give first, head and hands lag behind. Pull one knee up as
      // the launch takes the soles off the floor, then uncurl in flight.
      const brace = ease(4, 21, t), hit = ease(21, 28, t), tail = ease(27, 44, t);
      const whip = ease(23, 31, t), lift = ease(25, 34, t);
      const side = shot.attacker === 2 || shot.attacker === 4 ? -1 : 1;
      p.height = .84 - .054 * brace + .128 * hit;
      p.waist = -.24 + side * (.48 * hit - .18 * tail);
      p.turn = -.38 + .25 * brace + side * (.81 * hit - .61 * tail);
      p.pitch = .14 + .12 * brace - 1.1 * hit + .31 * tail;
      p.roll = side * (.08 + .31 * hit - .18 * tail);
      p.drive = -.064 * brace - .22 * hit + .11 * tail;
      p.head = .11 + .06 * brace - 1.21 * whip + .56 * tail;
      p.left = [-.35 - .61 * brace + 1.37 * whip, -.95 + .74 * whip, .5 + .69 * hit, .15];
      p.right = [-.72 * brace - .59 * hit, -1.29 + 1.07 * whip, -.5 - .65 * whip, -.14];
      p.stepL = [.24 + .33 * lift, .52 * lift - .23 * tail, .11];
      p.stepR = [-.22 + .29 * lift, .15 * lift, -.12];
      p.staff = id === 2 ? -1.72 - .44 * hit : -.35 - 1.65 * whip;
      p.bank = (id === 1 ? -1 : 1) * (.36 + .54 * hit);
      p.openHand = .18 + .74 * whip;
      return p;
    }
    const draw = ease(0, 13, t), thrust = ease(12, 24, t), relax = ease(27, 44, t);
    const key = sample(id === 2 && shot.route === 'up' ? risingCut : finalBlows[id], t);
    [p.height, p.waist, p.turn, p.pitch, p.roll, p.drive] = key;
    p.handKey = key.slice(6, 9);
    p.staff = key[9] ?? 0;
    p.staffYaw = key[10] ?? 0;
    p.head = .21 - .26 * draw + .15 * thrust - .09 * relax;
    p.gaze = p.turn * .14;
    p.headRoll = -.12 * draw + .19 * thrust - .08 * relax;
    p.openHand = .74 + .23 * draw - .69 * thrust + .33 * relax;
    if (id === 1) {
      p.right = [.22 - .41 * draw + .8 * thrust, -1.29, -.34, -.58];
      p.stepL = [.08, 0, .04];
      p.stepR = [-.09, 0, -.04];
    } else {
      const pull = ease(15, 26, t) - .51 * relax;
      p.left = [-.68 - .88 * draw + 2.62 * pull, -1.21 + .62 * draw, .41 + .21 * draw, -.23];
      if (id === 3) p.seal = 1 - ease(13, 19, t) + .93 * relax;
      // Transfer the weight onto the stepping foot before the hand arrives.
      const step = ease(10, 21, t);
      p.stepR = [-.28 + .66 * step, .138 * sin(PI * step), -.14];
      p.stepL = [.16 - .36 * ease(7, 15, t), .09 * sin(PI * ease(7, 15, t)), .12];
    }
    return p;
  }
  function sampleMotion(r, f, b, frame, dt, reset) {
    const seconds = frame / 60;
    // The live fighter remains exactly where the simulation stopped. Ignore
    // steering, hit-stop and attack fitting while staging the two skeletons.
    if (b.finale) {
      const shot = b.finale;
      r.root.rotation.y = atan2(shot.x, shot.z) + (f.id === shot.attacker ? 0 : PI);
      r.arcFrame = -Infinity;
      return { p: finalPose(f.id, shot), time: shot.age, seconds };
    }
    // A light contact carries the limb through the first part of the next
    // tick. The command buffer remains frozen for exactly the same time.
    const beat = b.beat,
      sub = frame - b.time;
    const time =
      f.t +
      (b.cut
        ? 0
        : beat && frame - beat.at < beat.stop + 1
          ? ease(0, beat.stop, frame - beat.at)
          : sub);
    const clock = {
      sub: b.stop || b.cut ? 0 : sub,
      charge: clamp((38 - b.cut + frame - b.time) / 38, 0, 1),
      seconds,
    };
    const presenting = b.portrait && !f.id && f === b.p[0];
    const p = presenting ? minatoPortrait(seconds) : evaluate(f, b, clock, time);
    // A held sidestep continues into a guard shuffle. Ease the planted
    // foot onto its walking cycle instead of snapping at the last tick.
    const arcing = f.mode === 'guardDash' && f.stepLane?.arc;
    if (reset || r.actor !== f || b.rewind || f.hidden || b.cut) r.arcFrame = -Infinity;
    if (arcing) r.arcFrame = frame;
    if (
      !presenting &&
      (f.mode === 'run' || f.mode === 'guard' || f.mode === 'charge') &&
      !f.dodge
    ) {
      const axis = f.axis ?? b.axis;
      const forward =
        f.travelYaw === null ? 0 : f.face * (sin(f.travelYaw) * axis.x + cos(f.travelYaw) * axis.z);
      if (f.mode !== 'run' || (forward < 0.72 && f.strideStep > 0.001)) {
        const join = ease(0, 6, frame - r.arcFrame);
        guardSteps(p, f, b, clock, join);
        p.crossStep = p.striding;
      }
      if (f.mode === 'guard' && (f.id === 0 || f.id === 2 || f.id === 5)) {
        const brace = ease(0, 8, f.stun || 0);
        p.pitch += 0.09 * brace;
        p.turn += 0.13 * brace;
        p.height -= 0.069 * brace;
        p.right[0] -= 0.16 * brace;
        p.staff += 0.22 * brace;
      }
    }
    if (b.victory && f === b.p[0]) victoryPose(p, f.id, frame - b.arrived);
    if (b.lineupSide) rosterPose(p, f, b, frame);
    if (b.intro && b.kind !== 2 && b.round === 1) salute(p, f, frame);
    if (!b.cut && !b.portrait && !b.rewind) fitStrike(p, f, b.p[0] === f ? b.p[1] : b.p[0], time);
    // Turn the display model into the sun. Combat always uses the battle axis.
    if (b.portrait && f === b.p[0])
      r.root.rotation.y = [-0.73, 0.09, -0.36, -0.22, -0.27, -0.32][f.id];
    else {
      const turn = turnRoot(r.root, f, b, dt, reset);
      if (!b.intro && !f.tsuku && !p.crossStep && (f.mode === 'run' || f.mode === 'idle'))
        runCycle(p, f, clock, r.root.rotation.y);
      if (arcing || p.edge != null) {
        p.gaze = clamp(turn * 0.65, -0.45, 0.45);
      }
      if (f.mode === 'run') {
        // Lead a change of direction with the eyes and shoulders.
        p.gaze = (p.gaze ?? 0) + clamp(turn * 0.57, -0.58, 0.58);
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
    return { p, time, seconds, clock, presenting, arcing };
  }
  window.poseFighter = function (r, f, b, frame, dt, reset) {
    const shot = b.finale;
    const { p, time, seconds, clock, presenting, arcing } = sampleMotion(r, f, b, frame, dt, reset);
    const rig = r.bones,
      fast =
        f.move ||
        f.flash ||
        f.hidden ||
        f.dodge ||
        f.mode === 'grab' ||
        f.mode === 'throw' ||
        f.mode === 'caught' ||
        arcing;
    const snap = f.mode === 'hit' || f.mode === 'down';
    const blendIn = f.move && time < 3 && !b.cut && !f.hidden;
    const guarding = !shot && f.mode === 'guard' && !f.dodge && !f.stun;
    const response =
      shot || reset || f.hidden
        ? 1
        : 1 -
          Math.exp(
            -dt *
              (blendIn ? 0.45 + time * 0.26 : fast ? 1.24 : snap ? 0.76 : guarding ? 0.56 : 0.43),
          );
    // Interpolate the recovery back to the guard stance, preserving momentum
    // when a follow-up in the command buffer cancels it early.
    if (p.recover) {
      const idle = evaluate({ id: f.id, mode: 'idle' }, b, clock, time);
      if (f.id) p.headRoll ??= p.roll * 0.18;
      for (const key of Object.keys(idle)) {
        if (p[key] == null) continue;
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
    // Interruption can catch a roll upside down. Carry its remaining
    // rotation through the next few frames instead of snapping upright.
    // The new attack and its hitbox still start on the requested tick.
    if (shot || reset || r.actor !== f || f.hidden || b.rewind) r.unwind = 0;
    else if (r.lastMode !== f.mode) {
      const delta = r.previousSpin - p.spin;
      r.unwind = Math.atan2(sin(delta), cos(delta));
    }
    if (r.unwind) {
      r.unwind = Math.sign(r.unwind) * Math.max(0, Math.abs(r.unwind) - dt * 0.81);
      p.spin += r.unwind;
    }
    transfer(r, p, f, b, frame, reset || !!shot);
    function rotate(name, x, y = 0, z = 0, order = 'YXZ', amount = response) {
      const bone = rig[name];
      q.setFromEuler(euler.set(x, y, z, order));
      bone.quaternion.slerp(q, amount);
    }
    rig.hips.position.x = lerp(rig.hips.position.x, p.sway ?? 0, response);
    rig.hips.position.y = lerp(rig.hips.position.y, p.height, response);
    rig.hips.position.z = lerp(rig.hips.position.z, 0.255 * p.fall + p.drive, response);
    const fall = -1.45 * p.fall;
    // Remove last frame's root somersault before blending local joint
    // rotations, then apply the new one once, around the pelvis.
    if (r.previousSpin) rig.hips.quaternion.premultiply(q.setFromAxisAngle(xAxis, -r.previousSpin));
    rotate('hips', fall, p.waist);
    rotate('chest', p.pitch - fall, p.turn - p.waist, p.roll);
    // Keep the eyes on the rival's face at standing range, including the
    // height difference between the staff user and the two shorter rigs.
    const rival = b.p[0] === f ? b.p[1] : b.p[0];
    const watching = !shot && !b.portrait && !b.cut && !b.intro && f.mode !== 'down';
    const height = (f.id === 1 ? 1 : 0) - (rival?.id === 1 ? 1 : 0);
    const focus =
      watching && rival ? 1 - ease(100, 482, Math.hypot(f.x - rival.x, f.z - rival.z)) : 0;
    const look = p.focusPitch ??
      p.head +
      (watching
        ? clamp(
            (f.y - rival?.y || 0) * 0.0017 + height * focus * (height > 0 ? 0.193 : 0.131),
            -0.31,
            0.31,
          )
        : 0);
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
      // Undo the actual pelvis turn for the supporting ankle. During
      // stance the sole then travels at the same speed as the ground,
      // independent of hip sway and the upper body's smoothing filter.
      const run = p.striding || 0;
      const yaw = rig.hips.rotation.y;
      const shift = rig['thigh' + side].position.x;
      const rz = z - rig.hips.position.z;
      const rx = x + shift - rig.hips.position.x;
      const footZ = lerp(z, rz * cos(yaw) + rx * sin(yaw), run);
      const footX = lerp(x, rx * cos(yaw) - rz * sin(yaw) - shift, run);
      const toe = p['toe' + side] || 0;
      if (!p.crossStep) r['planted' + side] = null;
      const standing = p.crossStep
        ? groundStep(r, p, side, reset)
        : reach(rig.hips.position.y - 0.08 - lift, footZ, footX);
      const angles = p['leg' + side];
      const [hip, knee, out, foot] = angles
        ? angles.map((v, i) => lerp(v, standing[i], p.recover || 0))
        : standing;
      const locked = f.mode === 'idle' || f.mode === 'guard' ? ease(1, 5, time) : 0;
      const weight = lerp(response, 1, Math.max(run, locked));
      rotate('thigh' + side, hip - fall, 0, out, 'ZXY', weight);
      rotate('shin' + side, knee, 0, 0, 'YXZ', weight);
      rotate(
        'foot' + side,
        foot + toe,
        (side === 'L' ? 0.1 : -0.14) - yaw * run,
        -out,
        'XZY',
        weight,
      );
    }
    r.previousSpin = p.spin;
    if (p.spin) rig.hips.quaternion.premultiply(q.setFromAxisAngle(xAxis, p.spin));
    if (p.seal) p.seal *= (1 - (p.recover || 0)) * (guarding && !reset ? ease(-1, 5, time) : 1);
    if (p.handKey) {
      r.root.localToWorld(wrist.fromArray(p.handKey));
      reachArm(r, f.id === 1 ? 'L' : 'R', 1, 0, -1.3, -.48);
    }
    if ((shot || !b.rewind) && (p.strike > 0.001 || p.stamp > 0.001 || p.seal > 0.001))
      contactArm(r, b.p[0] === f ? b.p[1] : b.p[0], p);
    if (p.knife) knifeHand(r, p.edge, p.knife);
    if (p.support) plantPalm(r, f.id === 1, p.support, time, f.mode === 'nova');
    if (p.temple) templeGesture(r, p.temple);
    const item = r.staff || r.kunai || r.sword;
    if (item) {
      if (shot && r.kunai) item.visible = false;
      else if (f.id === 3 && r.kunai) {
        const show =
          ['cross', 'heavy', 'rise', 'air'].includes(f.mode) ||
          (f.mode === 'chain' &&
            ((f.route === 'down' && f.stage > 1) || (f.route === 'air' && f.stage === 1)));
        item.visible = show && (p.recover || 0) < 0.72;
      } else if (r.kunai)
        item.visible =
          (!specials.includes(f.mode) || (f.mode === 'barrage' && !b.cut && f.slice < 3)) &&
          f.mode !== 'finish' &&
          f.mode !== 'charge' &&
          !(f.mode === 'grab' && time >= 6 && time < GRAB_END - 4) &&
          !(f.mode === 'throw' && time < 18) &&
          !(f.mode === 'chain' && f.finisher && f.route !== 'down') &&
          !(ranged.includes(f.mode) && time >= f.move[0]);
      if (presenting) {
        // Keep the handle parallel to the knuckles throughout the inhale.
        item.quaternion.setFromAxisAngle(xAxis, p.blade ?? PI / 2);
      } else {
        // Adjacent poses can describe the same trailing blade as -110°
        // or +250°. Blend along the short arc even through a quick strafe.
        const turn = (prior, target) => {
          const delta = (prior ?? target) - target;
          return target + atan2(sin(delta), cos(delta)) * (1 - response);
        };
        r.tilt = turn(r.tilt, p.staff);
        r.bank = turn(r.bank, p.bank);
        r.staffYaw = turn(r.staffYaw, p.staffYaw ?? 0);
        item.parent.getWorldQuaternion(inverse).invert();
        let bank = r.bank;
        if (r.staff) {
          item.position.set(0, -0.07, 0.035);
          // Pivot the staff in the palm when a low pose would drive the
          // gold ferrule below the stage. Keep the rigid shaft full length.
          const height = staffGrip.copy(item.position).applyMatrix4(item.parent.matrixWorld).y;
          const upright = cos(r.tilt) * cos(bank) >= 0;
          const drop = (upright ? 0.944 : -1.106) * r.root.scale.y * cos(r.tilt);
          if (drop * cos(bank) > height - 0.002 && Math.abs(drop) > 0.001) {
            bank =
              (sin(bank) > 0 ? 1 : -1) *
              acos(clamp((Math.max(height, 0.002) - 0.002) / drop, -1, 1));
          }
        }
        if (r.sword) {
          const y = staffGrip.copy(item.position).applyMatrix4(item.parent.matrixWorld).y;
          const drop = -0.864 * cos(r.tilt);
          // Leave room for the sharpened corner, then lift the point
          // through the step between the forward and trailing guards.
          const clearance = 0.024 + 0.124 * (f[footwork]?.speed ?? 0);
          if (Math.abs(drop) > 0.001 && drop * cos(bank) > y - clearance)
            bank = (sin(bank) < 0 ? -1 : 1) * acos(clamp(Math.max(0, y - clearance) / drop, -1, 1));
        }
        q.setFromEuler(euler.set(r.tilt, r.staffYaw, bank, 'YXZ')).premultiply(r.root.quaternion);
        item.quaternion.copy(inverse.multiply(q));
        if (r.staff) {
          // Set the ferrule down and slide the grip up the shaft as the
          // shoulders breathe. Release it before the first step or strike.
          const stationary =
            !shot && !b.intro &&
            !b.portrait &&
            !f.y &&
            (f.mode === 'idle' || (f.mode === 'run' && !p.crossStep));
          const plant = stationary ? 1 - (f[footwork]?.shuffle ?? 0) : 0;
          r.plantStaff = lerp(r.plantStaff ?? plant, plant, response);
          const cosAngle = cos(r.tilt) * cos(bank);
          const length =
            cosAngle > 0.5
              ? Math.max(0, (staffGrip.y - 0.002) / (r.root.scale.y * cosAngle) - 0.944)
              : 0;
          item.translateY(-Math.min(0.27, length) * r.plantStaff);
        }
        // Roll the broad bevel into the light around the grip axis.
        if (r.kunai) {
          const guard = f.mode === 'idle' || f.mode === 'run' ? 1 - (f[footwork]?.run ?? 0) : 0;
          r.bevel = lerp(r.bevel ?? guard, guard, response);
          item.rotateY(1.05 * r.bevel);
        }
      }
    }
    r.updateCloth(seconds, shot ? (r.finalCloth ??= { id: f.id }) : f, p.seal, p.openHand);
    // The cutscene carries these same six orbs from the halo to the staff.
    if (r.orbs && shot?.attacker === 5 && f.id === 5) r.orbs.visible = false;
    if (p.knife) {
      // Close the gaps between the four fingers for a knife hand.
      const press = p.knife;
      for (const key of ['index', 'middle', 'ring', 'little']) {
        const base = rig[key].rotation;
        base.x *= 1 - press;
        base.z *= 1 - press;
        rig[key + 'Mid'].rotation.z *= 1 - press;
        rig[key + 'Tip'].rotation.z *= 1 - press;
      }
    }
    r.root.updateMatrixWorld(true);
  };
})(THREE);
