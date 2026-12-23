'use strict';
// Only the owner follows the real Itachi. Keep the common cut and hit timers
// running in combat while drawing the owner's live arena and meters.
function battleView(b) {
  if (b.film || b.kind === 1 || (!b.cut && !b.impactSide)) return b;
  const player = b.p[b.localSeat ?? 0];
  if (!player.veil || !b.showTruth(player)) return b;
  return Object.assign(Object.create(b), { cut: 0, impactSide: 0 });
}

// Which side of the lateral movement lane is the rival on? This also
// handles a simultaneous E + D before the first private frame is rendered.
function shoulderSide(b) {
  const i = b.localSeat ?? 0;
  const real = b.p[i].veil || b.p[i],
    rival = b.p[1 - i];
  const lane = real.steering || b.moveAxis;
  return sign((rival.x - real.x) * lane.x + (rival.z - real.z) * lane.z);
}

// Convert the local key before the input is sent. Both peers still simulate
// the same signed world movement independent of which camera they render.
function strafeSign(b, guard, current) {
  if (b.film) return 1;
  const seat = b.localSeat ?? 0;
  const f = b.p[seat];
  if (
    b.kind !== 1 &&
    f.id === 3 &&
    guard &&
    !f.suppressed &&
    !f.veil &&
    !f.guardLatch &&
    !f.flight &&
    !f.stun &&
    !f.airborne
  )
    return shoulderSide(b);
  return current ?? 1;
}

// A two-subject camera. All distances are in metres. The baseline is the
// line between the actors, with an unbroken orientation through cross-ups.
window.makeDirector = function (camera) {
  const T = THREE,
    V = T.Vector3,
    { cos, sin, atan2, abs, max, min } = Math;
  const curve = (from, to, v) => T.MathUtils.smoothstep(v, from, to);
  const center = new V(),
    front = new V(),
    side = new V(),
    look = new V(),
    offset = new V();
  let arcWeight = 0,
    shotSide = 1,
    safety = 0,
    limboRoom = 0,
    framingThree = false,
    handoff = 0;
  const danceFocus = new V();
  const previousEye = new V(),
    previousTurn = new T.Quaternion();
  const eyeSpace = new V(),
    trace = new V(),
    hook = new V();
  let fightWeight = 0,
    chase = 0,
    bank = 0,
    push = 0;
  const cameraKeys = {
    // Side, elevation and roll as Minato transfers between the two feet.
    // Every strike has a deliberate sight line along its moving limb.
    tag: [0.21, 0.09, 0.018, 'handL'],
    jab: [-0.44, 0.068, -0.028, 'handR'],
    kick: [0.26, -0.101, 0.063, 'footR'],
    cross: [-0.35, 0.133, -0.049, 'handR'],
    step: [-0.39, 0.091, -0.054, 'handR'],
    heavy: [0.35, 0.119, 0.03, 'handR'],
    rise: [0.31, -0.115, 0.038, 'handR'],
    finish: [-0.52, 0.084, -0.068, 'handR'],
    super: [-0.44, 0.033, 0.048, 'handR'],
    air: [0.21, 0.099, -0.032, 'footR'],
    arc: [-0.27, -0.09, 0.047, 'handR'],
    wheel: [-0.46, -0.17, 0.068, 'handR'],
    dive: [0.19, 0.23, -0.041, 'handL'],
    brand: [-0.28, 0.08, -0.048, 'handR'],
    lift: [0.42, -0.11, 0.055, 'handR'],
    snare: [-0.41, 0.055, -0.04, 'handL'],
    burial: [0.33, 0.17, 0.047, 'head'],
    planet: [-0.2, 0.21, -0.052, 'handL'],
    fireball: [0.39, 0.01, 0.03, 'head'],
    susanoo: [-0.38, -0.008, 0.047, 'handL'],
  };
  // Whis moves through the guard in a single advancing phrase. Keep the
  // camera on one side of the staff's arc from the sweep to the final blow.
  const angelKeys = {
    jab: [-0.26, 0.084, 0.024, 'handR'],
    kick: [-0.13, -0.044, -0.035, 'footR'],
    cross: [0.21, 0.16, -0.051, 'handL'],
    finish: [0.43, -0.09, 0.052, 'handL'],
    heavy: [0.26, 0.146, 0.035, 'handL'],
  };
  // Start/end azimuth, elevation and roll for a single continuous shot.
  // The underlying gameplay camera keeps moving so a throw can finish on
  // either side of the opponent without spinning or resetting the controls.
  const throwAngles = [
    [0.42, -0.58, 0.36, -0.29, 0.081], // rise behind the flying kunai
    [0.47, -0.39, 0.23, -0.41, 0.066], // follow the staff from below
    [-0.33, 0.49, -0.24, 0.27, 0.085], // ankle sweep to pommel
    [0.51, -0.37, 0.08, -0.18, -0.06], // peek around the rising seal
    [0.38, -0.47, -0.39, 0.76, 0.082], // lift into Kamui, then look down
    [-0.45, 0.33, 0.38, -0.21, -0.064], // turn under the staff
  ];
  let yaw = 0,
    distance = 0,
    altitude = 0,
    juggleLift = 0,
    impact = 0,
    beat = 0,
    stride = 0;
  let shoulder = 0,
    mirror = 1,
    wasPrivate = false;
  // Locked to Sasuke's free-hand side. Move in with the thrust, hang
  // beside the two faces for a beat, then widen to follow the collapse.
  function phantomShot(b, rigs) {
    const t = b.phantomAge;
    const lunge = curve(1, 16, t);
    const arc = curve(5, 37, t);
    const fall = curve(31, 57, t);
    const hit = curve(15, 17, t) * (1 - curve(17, 24, t));
    const victim = b.p.find((f) => f.id !== 2);
    const angle = Math.atan2(b.axis.x, b.axis.z) + 1.28 - 0.5 * arc + 0.63 * fall;
    front.set(sin(angle), 0, cos(angle));
    look.copy(rigs[2].root.position).lerp(rigs[victim.id].root.position, 0.43 + 0.21 * fall);
    look.y = 1.01 + 0.33 * lunge + (victim.id === 1 ? 0.12 : 0) - 0.59 * fall;
    camera.position.copy(look).addScaledVector(front, 4.1 - 2.19 * lunge - 0.1 * hit + 1.92 * fall);
    camera.position.y += 0.68 - 0.96 * lunge + 1.45 * fall + 0.043 * hit * sin(3.2 * t);
    camera.fov = 42 - 2 * arc + 2 * hit;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.rotateZ(-0.12 + 0.18 * arc + 0.035 * hit);
    camera.updateMatrixWorld();
  }
  // While separated, each pilot keeps the same heading for WASD. In
  // particular, neither orbit nor focus may follow the hidden opponent.
  function soloShot(b, rigs, clock) {
    const actor = b.p[b.localSeat];
    const root = rigs[actor.id].root;
    front.set(b.axis.x, 0, b.axis.z).multiplyScalar(b.soloFacing);
    side.set(-front.z, 0, front.x);
    look.copy(root.position).addScaledVector(front, 0.38);
    look.y += 1.12 + (actor.id === 1 ? 0.22 : 0);
    camera.position.copy(look).addScaledVector(front, -4.35).addScaledVector(side, 0.92);
    camera.position.y += 1.31 + 0.035 * sin(clock / 31);
    camera.fov = 43;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
  function frame(b, rigs, clock, dt, reset, portrait) {
    if (b.solo) return soloShot(b, rigs, clock);
    if (b.phantomAge != null) return phantomShot(b, rigs);
    const [a, b2] = b.p;
    // The Rinnegan shows three bodies. Only a private Itachi camera
    // switches shoulders. Shared play still frames the two combatants.
    const local = b.p[b.localSeat ?? 0];
    const visibleItachi = !portrait && !b.film && rigs.extra?.root.visible && (a.veil || b2.veil);
    const reflection = b.mirror && rigs.mirror?.root.visible ? rigs.mirror : null;
    const owner = b.kind !== 1 && visibleItachi && local.veil && b.showTruth(local) ? local : null;
    const pilot = (f) => (f === owner || (b.kind === 1 && visibleItachi && f.veil) ? f.veil : f);
    // In the victim's shot the two actors share a fighter ID, but their
    // skeletons have independent positions, motion and camera bounds.
    const rigFor = (f) =>
      reflection && f === b.mirror.copy ? reflection : f === owner ? rigs.extra : rigs[f.id];
    // Minato touches the remote kunai for just one tick between flashes.
    // Follow the departure into the defender and pick up the actual landing
    // during the return. A single-hop finish still follows the full trip.
    const dancer =
      !portrait && !b.rewind && !b.cut && b.p.find((f) => f.mode === 'dance' && !f.broken);
    const returningBlade = dancer?.dance?.returning && dancer.t < 7;
    const finalBlink = b.escapeKit && dancer?.dance && !dancer.dance.returning && dancer.t < 7;
    const landing = finalBlink && dancer.hidden;
    if (returningBlade || landing) {
      const time = dancer.t + clock - b.time;
      danceFocus.set(dancer.dance.fromX / 143, 0, dancer.dance.fromZ / 143);
      hook.set(dancer.x, dancer.y, dancer.z).divideScalar(143);
      if (returningBlade) {
        const rival = rigFor(dancer === a ? b2 : a).root.position;
        danceFocus.lerp(rival, curve(0, 6, time));
        if (dancer.t >= 4) danceFocus.lerp(hook, curve(4, 7, time));
      } else {
        // On a single hop the final blade is also the launch point.
        // Lead the invisible rig, leaving room for the dash at reveal.
        danceFocus.lerp(hook, curve(-1.5, 3, time));
      }
    }
    const track = (f) =>
      (returningBlade || landing) && f === dancer ? danceFocus : rigFor(f).root.position;
    // When the double dissolves, return to the pair from the last
    // three-body composition, including any extra room for the third rig.
    if (reset || owner || b.cut || portrait) handoff = 0;
    else if (framingThree && !visibleItachi && !reflection) handoff = 1;
    framingThree = !!(visibleItachi || reflection) && !owner;
    const p = track(a),
      other = track(b2);
    const seconds = clock / 60,
      half = Math.hypot(p.x - other.x, p.z - other.z) / 2;
    const boom = b.fx.find((e) => e.type === 'shockwave');

    // Either ninja can own the shot. In a sword / kunai match pick the
    // active striker, using the most recent contact to settle cross-ups.
    const ninja =
      a.id === 1
        ? b2
        : b2.id === 1
          ? a
          : b2.move && (!a.move || b.beat?.attacker === b2.id)
            ? b2
            : a;
    const whis = ninja === a ? b2 : a;
    const launching = !ninja.id && ninja.mode === 'nova' && ninja.t > 7 && ninja.t <= 20;
    // Open the frame as the forest rises without turning the travel axis.
    const wood = a.id === 4 ? a : b2.id === 4 ? b2 : null;
    const eruption =
      wood?.mode === 'nova' && wood.focusPoint?.line && !wood.broken
        ? curve(0, 9, wood.t) * (1 - curve(15, 29, wood.t))
        : 0;
    // Ease back along the current camera arm as Madara's fire opens up.
    const wave = b.shots?.find((s) => s.type === 'majestic');
    const wake = b.fx.find((e) => e.type === 'majesticWake');
    const fire = wave
      ? curve(0, 15, wave.age)
      : wake
        ? curve(0, 15, wake.age + wake.t) * (1 - curve(6, wake.life, wake.t))
        : 0;
    const meteor = b.p.find((f) => f.id === 5 && f.mode === 'nova' && f.focusPoint && !f.broken);
    const falling =
      meteor && !meteor.meteors && !b.cut
        ? curve(2, 21, meteor.t) * (1 - curve(28, 46, meteor.t))
        : 0;
    const pillar =
      whis.mode === 'barrage' && !b.cut && whis.focusPoint ? 1 - curve(39, 57, whis.t) : 0;
    const rewind = b.rewind && !b.cut ? 1 - curve(b.rewind.duration - 6, b.rewind.duration, whis.t) : 0;
    const dodge = whis.dodge > 0 ? curve(0, 8, whis.dodge) * (1 - curve(8, 14, whis.dodge)) : 0;
    const slicing = (ninja.id === 0 || ninja.id === 2) && ninja.mode === 'barrage';
    const move =
      dancer && dancer === ninja
        ? ['cross', 'heavy', 'rise', 'finish'][dancer.slice]
        : slicing
          ? ['cross', 'kick', 'rise', 'finish'][ninja.slice]
          : ninja.mode === 'chain'
            ? ninja.finisher
              ? 'finish'
              : ninja.route === 'up'
                ? 'rise'
                : 'cross'
            : ninja.id === 5 && ninja.mode === 'barrage' && !ninja.cleave
              ? 'tag'
              : ninja.mode;
    const angel =
      whis.id === 1 && !!angelKeys[whis.mode] && (!cameraKeys[move] || b.beat?.attacker === 1);
    const attacker = angel ? whis : ninja;
    const defender = angel ? ninja : whis;
    const shot = angel ? angelKeys[whis.mode] : cameraKeys[move];
    const marker = b.beat;
    const age = marker ? clock - marker.at : 1000;
    // A cross-up can leave the combat axis half a turn from this shot.
    // Ease back through the launch, yielding as soon as a new move starts.
    const trackingDance =
      b.escapeKit &&
      !owner &&
      !reset &&
      !portrait &&
      !b.cut &&
      !b.rewind &&
      (dancer ||
        (marker?.attack === 'dance' &&
          age < 48 &&
          b.p.every((f) =>
            ['idle', 'guard', 'down', 'run', 'hit', 'tired', 'jump'].includes(f.mode),
          )));
    if (handoff || trackingDance) previousEye.copy(camera.position);
    if (handoff) previousTurn.copy(camera.quaternion);
    const incoming = marker?.attacker === ninja.id && !marker.guard;
    const launchAge = incoming && marker.launch ? age : 1000;
    const airborneChase =
      !owner &&
      !shoulder &&
      launchAge < 48 &&
      ['barrage', 'dance', 'finish', 'super'].includes(marker.attack);
    const since = clock - b.time + attacker.t - attacker.contactTick;
    const nearAttack =
      !owner &&
      !shoulder &&
      shot &&
      !b.cut &&
      !returningBlade &&
      half < 2.5 &&
      since < 7 &&
      launchAge > 16;
    const pulse =
      marker?.attacker === attacker.id && !marker.guard && age < 15
        ? curve(-1, 2, age) * (1 - curve(2, 14, age))
        : 0;
    const aim = nearAttack ? curve(-8, -1, since) * (1 - curve(0, 6, since)) : 0;
    const signSide = ninja.side;
    const sweeping = slicing && ninja.t <= 47 && !b.cut;
    const following = slicing && ninja.slice === 3 && ninja.t < 46;
    const glide =
      !owner &&
      !b.cut &&
      !b.rewind &&
      !portrait &&
      !b.film &&
      b.p.find((f) => f.mode === 'guardDash' && f.stepLane?.arc);
    const running =
      !!glide || b.p.some((f) => f.mode === 'run' || f.mode === 'dash') || !!owner?.veil.strideStep;
    const swing = b.p.some((f) => f.move && !ranged.includes(f.mode) && f.t <= f.move[1] + 2);
    const up = max(p.y, other.y);
    const approach = (n) => (reset ? 1 : 1 - Math.exp(-dt * n));
    const fadeIntro = b.kind !== 2 && !b.film ? 1 - curve(0, 92, clock) : 0;
    arcWeight = lerp(
      arcWeight,
      glide?.steering && !glide.stepLane.retreat ? 1 - curve(940, 1500, glide.stepLane.d) : 0,
      approach(glide ? 0.31 : 0.18),
    );
    impact = lerp(impact, b.impact > 0 || b.stop > 0 ? 1 : 0, approach(0.18));
    beat = lerp(beat, swing ? 1 : 0, approach(0.11));
    stride = lerp(stride, running ? 1 : 0, approach(0.13));
    // Forward travel favours the near fighter's shoulder. In-fighting opens
    // the angle so the attack and the opponent's reaction remain legible.
    fightWeight = lerp(fightWeight, nearAttack ? 1 : 0, approach(nearAttack ? 0.34 : 0.13));
    chase = lerp(
      chase,
      airborneChase ? curve(1, 17, launchAge) * (1 - curve(27, 48, launchAge)) : 0,
      approach(0.19),
    );
    push = lerp(push, max(aim * 0.65, pulse), approach(0.42));
    const range = curve(0.52, 4.45, half);
    const drift = 0.095 * sin(seconds * 0.77) + 0.037 * sin(seconds * 1.19);
    // A dash can rotate the fighting axis by half a turn while the
    // grounded camera stays put. Pick the end nearest the current shot
    // so a follow-up jab never whips the camera through the opponent.
    if (reset || owner || b.cut || b.rewind || portrait || b.film) shotSide = 1;
    else if (glide?.steering || (shotSide < 0 && local.mode === 'run')) {
      const side = cos(yaw) * b.axis.x - sin(yaw) * b.axis.z;
      if (abs(side) > 0.18) shotSide = sign(side);
    }
    const bearing = atan2(-b.axis.z * shotSide, b.axis.x * shotSide);
    const lead = (b.kind === 1 && !b.film ? 0.6 : 1) * (local.face || 1) * shotSide;
    let goal =
      bearing +
      drift -
      lead * (0.22 + 1.02 * range + 0.16 * curve(4, 10, half) + stride * 0.13) +
      0.32 * beat;
    // Keep the combatants separated when they close the initial gap early.
    goal += fadeIntro * 1.31 * curve(0.6, 2.6, half);
    if (b.ending > 1) goal += 0.85 * curve(0, 104, b.ending);
    if (b.film) goal += 0.32 * sin(clock * 0.021);
    // Build the orbit from actual approach vectors. Advance the lens
    // through each exit rather than oscillating on an unrelated clock.
    if (nearAttack) {
      let shift = shot[0] * attacker.face * shotSide;
      if (sweeping) {
        shift = signSide * ([-0.21, -0.08, -0.24, -0.39][ninja.slice] - 0.16 * curve(-6, 4, since));
      }
      const desired = bearing + shift;
      goal += atan2(sin(desired - goal), cos(desired - goal)) * fightWeight;
    }
    // Stay on the strike side until the airborne finisher releases. Ease
    // directly into the over-shoulder pursuit without reversing the pan.
    if (airborneChase && launchAge < 19 && marker.attack === 'barrage') {
      const target = bearing - marker.dir * lerp(0.36, 1.07, curve(1, 19, launchAge));
      goal += atan2(sin(target - goal), cos(target - goal)) * (1 - curve(15, 19, launchAge));
    }
    if (chase > 0.01 && marker) {
      const follow = bearing - marker.dir * 1.125;
      goal += atan2(sin(follow - goal), cos(follow - goal)) * chase;
    }
    goal += whis.face * (0.24 * pillar - 0.21 * rewind) + dodge * (whis.dodgeSide || 1) * 0.15;
    // Settle into a wider side view under the cut-in. A fighter can
    // cross the other one several times as the kunai jumps play back.
    if (b.rewind) {
      const phase = b.rewind.t / b.rewind.duration;
      goal = bearing + whis.face * (0.3 - 0.53 * phase);
    }
    // A counter at arm's length leaves Itachi one step to the side of
    // the hit. Open that triangle so the copy does not mask his escape.
    const reveal = reflection ? 1 - curve(1.1, 2.9, half) : 0;
    // Even at long range, open the line enough to see a second body
    // directly in front of the attacker instead of two stacked heads.
    if (reflection)
      goal += atan2(sin(bearing - goal), cos(bearing - goal)) * (0.43 + 0.37 * reveal);
    if (b.impactSide) goal = bearing + b.impactSide * (0.44 - 0.99 * curve(0, 26, b.stop));
    // Sidestepping must not drive the lens around the opponent. The same
    // stable ground reference drives both local seats and both online views.
    // Keep the original camera choreography for the film and attack cuts.
    const sharedLane = b.kind === 1 && visibleItachi?.steering;
    const lane = owner?.veil.steering || sharedLane || b.moveAxis;
    // Finish handing the view back even if the other fighter is still in
    // recovery. Keep the chosen side while idle or continuing a sidestep.
    const returning = !reset && shoulder > 0;
    const steering =
      !!owner || sharedLane || returning || !!b.settle || b.p.some((f) => f.flight || f.steering);
    const walking =
      !b.film &&
      !portrait &&
      !b.cut &&
      !b.rewind &&
      !b.impactSide &&
      (steering || (!swing && !chase && b.p.some((f) => f.drift)));
    const entering = owner && (!wasPrivate || reset);
    wasPrivate = !!owner;
    const travelBearing = atan2(-lane.z, lane.x);
    const real = owner === b2 ? other : p,
      foe = owner === b2 ? p : other;
    const wrap = (v) => atan2(sin(v), cos(v));
    if (owner) {
      // Aim from the moving body, even if a cinematic attack hits the decoy.
      // A pass can turn the shot around. A sustained sidestep cannot.
      const dx = foe.x - real.x,
        dz = foe.z - real.z;
      if (entering) mirror = shoulderSide(b);
      else if (!owner.veil.steering && abs(dx * lane.x + dz * lane.z) > 0.32)
        mirror = shoulderSide(b);
      const rear = travelBearing - (mirror * Math.PI) / 2;
      const aim = atan2(-dx, -dz) + lerp(0.75, 0.38, range);
      goal = half < 0.16 && !entering ? yaw : rear + clamp(wrap(aim - rear), -1.04, 1.04);
      if (entering && (cos(goal - yaw) < 0 || mirror * sin(travelBearing - yaw) < 0)) yaw = goal;
    } else {
      // A strike or swap may have carried the lens across the movement
      // axis. Resume from the shoulder that is actually on screen.
      if (reset) mirror = 1;
      else if (walking && !shoulder) {
        if (pilot(local).steering) mirror = frame.strafeSign ?? mirror;
        else if (b.kind === 1 && pilot(b2).steering) mirror = frame.secondSign ?? mirror;
        else if (local.mode === 'run' && !local.pass) mirror = shoulderSide(b);
        else mirror = sign(sin(travelBearing - yaw));
      }
      if (walking) {
        const tilt = 0.78 + 0.41 * range - 0.21 * arcWeight;
        // Finish revealing the real Itachi before turning a held sidestep.
        goal =
          returning && local.steering
            ? yaw
            : travelBearing - mirror * tilt + 0.026 * sin(seconds * 0.71);
      }
    }
    shoulder = owner ? 1 : reset || !walking ? 0 : max(0, shoulder - dt / 18);
    const changing = abs(a.vz) + abs(b2.vz) > 1;
    let error = wrap(goal - yaw);
    // Favour the nearer side of the strike line after a cross-up. Never
    // spin the camera after the decoy, or overwrite a player's strafe.
    if (!walking && arcWeight > 0.01 && !reset)
      error = clamp(error, -1 + arcWeight * 0.64, 1 - arcWeight * 0.64);
    if (dancer && !owner && !walking && !reset) {
      if (returningBlade && dancer.t < 4) error = 0;
      else error = clamp(0.5 * wrap(2 * error), -0.56, 0.56);
    }
    // At an exact half-turn choose the shorter path to the side view.
    if (owner && abs(error) > 2.9) error = abs(error);
    if (owner) {
      const speed = owner.veil.steering ? 0.047 : 0.105;
      yaw += reset ? error : clamp(error * approach(0.22), -speed * dt, speed * dt);
      // If a sidestep starts during a turn, keep that side until key-up.
      if (!owner.veil.steering) mirror = sign(sin(travelBearing - yaw));
    } else if (walking)
      yaw += reset ? error : clamp(error * approach(0.15), -0.047 * dt, 0.047 * dt);
    else
      yaw +=
        (trackingDance ? clamp(error, -0.94, 0.94) : error) *
        approach(
          ninja.mode === 'tag'
            ? 0.24
            : sweeping
              ? 0.155
              : changing
                ? 0.16
                : 0.059 + 0.055 * fightWeight + 0.037 * chase,
        );
    // Frame the actual two subjects independently of the steering axis.
    const relative = yaw - atan2(p.z - other.z, other.x - p.x);
    const depth = half * sin(relative),
      parallel = half * cos(relative);
    let margin =
      3.81 + 0.39 * up + 0.08 * range - 0.34 * beat - 0.36 * impact + 0.072 * cos(seconds * 0.73);
    margin = lerp(margin, 3.46 + 0.37 * up - 0.33 * push + 0.28 * (following ? 1 : 0), fightWeight);
    const slamWeight =
      marker?.attack === 'barrage' && launchAge < 22
        ? curve(0, 6, launchAge) * (1 - curve(10, 22, launchAge))
        : 0;
    margin -= 0.52 * slamWeight;
    margin += 0.57 * pillar + 0.48 * rewind - 0.37 * dodge + 0.34 * reveal + 1.96 * eruption;
    margin += 2.72 * falling + 1.52 * fire;
    const blast = boom ? curve(3, 17, clock - boom.born) * (1 - curve(19, 36, boom.t)) : 0;
    // The line turns twice past the lens on a full circle. Hold room
    // for the radius, avoiding a zoom and height pump on each crossing.
    const framing =
      lerp(abs(depth), half, arcWeight * 0.78) +
      max(margin, 1.22 * abs(parallel) + 0.92) +
      blast * 1.95 +
      0.7 * fadeIntro;
    distance = lerp(distance, framing, approach(framing > distance ? 0.24 : 0.092));
    distance = max(distance, abs(depth) + max(2.84, 0.88 * abs(parallel) + 0.66));
    const trackingHeight = shot ? shot[1] + (following ? 0.22 * (1 - curve(-7, 1, since)) : 0) : 0;
    altitude = lerp(
      altitude,
      lerp(
        (launching ? 0.43 : 0.014 + 0.067 * range + 0.047 * sin(0.79 * seconds)) +
          (walking ? lerp(0.29 * (1 - curve(0.18, 0.92, abs(parallel))), 0.235, arcWeight) : 0) +
          0.14 * fadeIntro -
          0.08 * impact +
          0.065 * stride +
          0.065 * blast,
        trackingHeight,
        fightWeight,
      ) -
        0.055 * chase +
        0.124 * pillar +
        0.14 * eruption +
        0.21 * rewind +
        0.19 * reveal,
      approach(launching || sweeping ? 0.18 : 0.09 + 0.078 * fightWeight),
    );
    front.set(sin(yaw), 0, cos(yaw));
    side.set(front.z, 0, -front.x);
    look.copy(p).lerp(other, 0.5);
    if (glide?.steering && !b.p.every((f) => f.mode === 'guardDash'))
      look.lerp(
        glide === a ? other : p,
        arcWeight * 0.28 * (1 - curve(240, 510, glide.stepLane.d)),
      );
    look.y = 1.004 + 0.54 * up + 0.04 * range + 0.16 * rewind + 0.64 * eruption + 0.39 * fire;
    look.addScaledVector(side, ((depth * parallel) / distance) * 0.81);
    // The defender is the visual anchor while Minato is gone. Follow the
    // incoming wrist/heel through contact, then hand off to the launched body.
    if (!owner && shot && fightWeight > 0.01) {
      const weight = aim * fightWeight * (attacker.hidden ? 0 : 0.28);
      rigFor(attacker).bones[shot[3]].getWorldPosition(trace);
      const victim = reflection && attacker === b.mirror.target ? reflection : rigs[defender.id];
      hook.copy(victim.root.position);
      hook.y += 1.12;
      look.lerp(hook, fightWeight * (attacker.hidden ? 0.52 : 0.15));
      trace.y = clamp(trace.y, look.y - 0.46, look.y + 0.4);
      look.lerp(trace, weight);
    }
    if (!owner && !shoulder && chase > 0.01) {
      hook.copy(track(whis));
      hook.y += 0.81;
      look.lerp(hook, 0.19 * chase);
    }
    if (pillar) {
      // Keep the original impact point visible when Minato runs clear.
      hook
        .set(whis.focusPoint.x / 143, 1.9, whis.focusPoint.z / 143)
        .sub(look)
        .clampLength(0, 2.6);
      look.addScaledVector(hook, 0.16 * pillar);
    }
    if (falling) {
      hook
        .set(meteor.focusPoint.x / 143, 2.45, meteor.focusPoint.z / 143)
        .sub(look)
        .clampLength(0, 3.5);
      look.addScaledVector(hook, 0.28 * falling);
    }
    if (dodge) {
      rigs[1].bones.head.getWorldPosition(trace);
      look.lerp(trace, 0.14 * dodge);
    }
    if (framingThree && !(reflection && b.p.includes(b.mirror.copy))) {
      // Ease toward the third subject before the safety pullback. A
      // distant reveal should not yank the frame away from Sasuke.
      hook.copy((reflection || rigs.extra).root.position);
      hook.y = look.y;
      // At range the copy is usually between the two real bodies.
      // A small correction keeps a nearby reflection in the action.
      if (reflection) hook.sub(look).clampLength(0, 1.35).add(look);
      look.lerp(hook, 0.32);
    }
    center.lerp(
      look,
      approach(a.hidden || b2.hidden ? 0.29 : 0.166 + 0.075 * fightWeight + 0.083 * arcWeight),
    );
    offset.subVectors(center, look);
    const limit = 0.68 + 0.29 * arcWeight;
    if (offset.length() > limit) center.copy(look).addScaledVector(offset, limit / offset.length());
    // Compensate for perspective foreshortening at the near end of the line.
    look.copy(center);
    look.y -= ((altitude * depth * depth) / distance) * 0.77;
    camera.position.copy(look).addScaledVector(front, distance);
    camera.position.y += altitude * distance;
    let roll =
      -0.063 * slamWeight * ninja.face -
      0.027 * sin(seconds) * beat +
      0.018 * sin(seconds * 0.53) * range;
    bank = lerp(
      bank,
      shot ? shot[2] * attacker.face * fightWeight * (0.3 + 0.7 * aim) : 0,
      approach(0.19),
    );
    roll += bank + 0.042 * (whis.dodgeSide || 1) * dodge - 0.031 * rewind;
    let lens = 43.4 + stride * 1.35 + 1.8 * fadeIntro - 1.58 * push + chase * 2.4;
    if (finalBlink && !shoulder) {
      // Open the lens to show the entire dash, then tighten at contact.
      const t = dancer.t + clock - b.time;
      const reach = curve(270, 790, separation(dancer, dancer === a ? b2 : a));
      lens += 12 * reach * curve(-1, 3, t) * (1 - curve(4, 7, t));
    }
    // A short tracking shot during the confirmed Rasengan. Hit-stop freezes
    // button timing, but the camera, shoulders and the vortex follow through.
    const contact = b.impactSide && b.stop > 0;
    if (contact) {
      const u = curve(0, 26, 26 - b.stop + clock - b.time);
      const angle = bearing + b.impactSide * lerp(-0.65, 0.35, u);
      front.set(sin(angle), 0, cos(angle));
      const punch = rigs[0].bones.handR.getWorldPosition(look);
      look.lerp(center, 0.41);
      look.y += 0.24 + 0.08 * u;
      camera.position.copy(punch).addScaledVector(front, lerp(2.64, 2.21, u));
      camera.position.y += 0.39 - 0.69 * u;
      roll = b.impactSide * lerp(0.21, -0.12, u);
      lens = 41.5 - 1.8 * u;
    }
    if (portrait && b.victory) {
      const hero = rigs[a.id];
      const u = curve(0, 53, clock - b.arrived);
      const arc =
        [0.31, -0.11, -0.24, 0.067, 0.15, -0.13][a.id] +
        (a.id === 2 ? 0.78 : -0.6) * (1 - u) +
        0.032 * sin(0.84 * seconds);
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(hero.root.quaternion);
      side.set(front.z, 0, -front.x);
      hero.bones.head.getWorldPosition(look);
      const range = [1.65, 2.03, 1.74, 1.82, 1.81, 2.04][a.id] + 0.85 * (1 - u);
      look.addScaledVector(side, -0.285 * range);
      look.y -= 0.208 + 0.13 * (1 - u);
      camera.position.copy(look).addScaledVector(front, range);
      camera.position.y += -0.26 + 0.33 * u;
      lens = 37.5;
      roll = 0.09 * (1 - u) - 0.018;
    } else if (portrait && !a.id) {
      // Bring the grip into the foreground while keeping the blade clear
      // of the menu and the brush-stroke nameplate.
      const arc = 0.322 + 0.023 * sin(seconds * 0.63);
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(rigs[0].root.quaternion);
      side.set(front.z, 0, -front.x);
      rigs[0].bones.head.getWorldPosition(look);
      look.y -= 0.267;
      look.addScaledVector(side, -0.56);
      camera.position.copy(look).addScaledVector(front, 1.82);
      camera.position.y += 0.27;
      lens = 38;
      roll = 0;
    } else if ((portrait && a.id >= 2) || (b.cut && b.action.id >= 2 && !portrait)) {
      const r = rigs[portrait ? a.id : b.action.id];
      const u = portrait
        ? 0.45 + 0.2 * sin(seconds)
        : curve(0, 1, (38 - b.cut + clock - b.time) / 38);
      const eye =
        !portrait && (b.action.id === 3 ? b.action.mode !== 'nova' : b.action.mode === 'nova');
      const chidori = !portrait && b.action.mode === 'super';
      const arc = portrait
        ? 0.12 + 0.041 * sin(seconds * 0.74)
        : eye
          ? 0.6 - 0.7 * u
          : -0.65 + 1.17 * u;
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(r.root.quaternion);
      side.set(front.z, 0, -front.x);
      r.bones.head.getWorldPosition(look);
      if (portrait) {
        look.addScaledVector(side, -0.46);
        look.y -= 0.242;
      } else if (!eye) {
        r.bones.handL.getWorldPosition(trace);
        look.lerp(trace, chidori ? 0.1 + 0.17 * u : 0.14 + 0.25 * u);
      }
      camera.position
        .copy(look)
        .addScaledVector(
          front,
          portrait ? 1.78 : eye ? 1.29 - 0.69 * u : chidori ? 1.66 - 0.46 * u : 1.62 + 0.97 * u,
        );
      camera.position.y += portrait
        ? 0.155
        : eye
          ? 0.04
          : chidori
            ? 0.18 + 0.16 * u
            : -0.04 + 0.32 * u;
      lens = 38;
      roll = portrait || eye ? 0 : 0.094 - 0.16 * u;
    } else if (b.cut && b.action.id === 1 && !portrait) {
      // Approach from the open hand side so the staff and its glow don't
      // obscure his expression. On the rewind the orbit runs in reverse.
      const rig = rigs[1],
        reverse = b.action.mode === 'nova';
      const u = clamp((38 - b.cut + clock - b.time) / 38, 0, 1);
      const rise = curve(0.14, 0.91, u),
        arc = reverse ? -0.99 + 0.67 * u : -0.19 - 0.69 * u;
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(rig.root.quaternion);
      rig.bones.head.getWorldPosition(look);
      trace.set(0, 0.98, 0).applyMatrix4(rig.staff.matrixWorld);
      look.lerp(trace, 0.26 * rise);
      look.y -= 0.035 + 0.094 * sin(Math.PI * u);
      camera.position.copy(look).addScaledVector(front, 1.42 + 1.62 * rise);
      camera.position.y += reverse ? -0.084 + 0.47 * u : 0.18 - 0.49 * u;
      lens = 39 + 2.4 * rise;
      roll = (reverse ? -1 : 1) * (0.085 - 0.15 * u);
    } else if (b.cut || portrait) {
      // Separate continuous moving take during the charge. It never crosses
      // through a head on its way to or from the wide combat shot.
      const f = portrait ? a : b.action,
        actor = rigs[f.id];
      const u = portrait
        ? 0.47 + 0.22 * sin(seconds)
        : clamp((38 - b.cut + clock - b.time) / 38, 0, 1);
      const arc = portrait ? 0.026 + 0.076 * sin(0.82 * seconds) : -1.13 + 0.65 * u;
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(actor.root.quaternion);
      side.set(front.z, 0, -front.x);
      actor.bones.head.getWorldPosition(look);
      look.y -= portrait ? 0.242 : 0.102 + 0.176 * u;
      if (portrait) look.addScaledVector(side, -0.6);
      else look.addScaledVector(side, -0.08);
      camera.position.copy(look).addScaledVector(front, portrait ? 2.25 : 1.17 + 0.82 * u);
      camera.position.y += portrait ? 0.12 : 0.28 - 0.46 * u;
      lens = portrait ? 39 : 40 - 2 * u;
      roll = portrait ? 0 : -0.125 + 0.19 * u;
    }
    const itachi = a.id === 3 ? a : b2.id === 3 ? b2 : null;
    if (!portrait && itachi?.mode === 'nova' && (!b.cut || b.action === itachi)) {
      const t = itachi.t + clock - b.time;
      const u = b.cut ? curve(0, 28, 38 - b.cut) : 1 - curve(35, itachi.move[2], t);
      look.y = lerp(look.y, rigs[3].root.position.y + 1.84, u);
      offset.subVectors(camera.position, look);
      const d = offset.length();
      camera.position.copy(look).addScaledVector(offset, 1 + (max(0, 7.38 - d) * u) / max(0.01, d));
      roll += 0.055 * sin(t * 0.16) * u;
    }
    const sasuke = a.id === 2 ? a : b2.id === 2 ? b2 : null;
    if (sasuke && !portrait && (!b.cut || b.action === sasuke)) {
      const mode = sasuke.mode;
      const t = sasuke.t + clock - b.time;
      if (mode === 'susanoo' && b.cut) {
        const u = curve(0, 24, 38 - b.cut + clock - b.time);
        const arc = -0.34 + 0.91 * u;
        front.set(sin(arc), 0, cos(arc)).applyQuaternion(rigs[2].root.quaternion);
        look.copy(rigs[2].root.position);
        look.y += 1.38 + 0.63 * u;
        camera.position.copy(look).addScaledVector(front, 1.92 + 4.58 * u);
        camera.position.y -= 0.12 + 1.23 * u;
        lens = 41 + 2 * u;
        roll = -0.08 + 0.12 * u;
      } else if (mode === 'kirin' && !b.cut) {
        const widen = 1 - curve(25, 42, t);
        const rise = (3.93 - look.y) * widen;
        look.y += rise;
        camera.position.y += rise;
        offset.subVectors(camera.position, look);
        offset.y = lerp(offset.y, -2.32, widen);
        const d = offset.length();
        camera.position
          .copy(look)
          .addScaledVector(offset, 1 + (Math.max(0, 11.3 - d) * widen) / Math.max(0.01, d));
        roll += widen * 0.058 * sin(t * 0.12);
      } else if (mode === 'susanoo' || mode === 'planet') {
        const full = mode === 'susanoo';
        const u = full ? 1 - curve(44, 60, t) : curve(0, 11, t) * (1 - curve(29, 48, t));
        const h = (full ? 2.04 : 2.21) + rigs[2].root.position.y;
        const lift = (h - look.y) * u;
        look.y += lift;
        camera.position.y += lift;
        offset.subVectors(camera.position, look);
        const d = offset.length();
        camera.position.addScaledVector(
          offset,
          (Math.max(0, (full ? 6.94 : 7.14) - d) * u) / Math.max(0.01, d),
        );
      }
    }
    const captive =
      !portrait && !b.film && b.kind !== 1 && !b.cut && !b.ending && b.p[b.localSeat ?? 0];
    // Continue updating the regular camera during captivity. It is already
    // settled on the live action when the three-second view ends.
    const orbit = captive?.tsuku > 0;
    if (orbit) {
      const u = clamp((EYE_DURATION - captive.tsuku + clock - b.time) / EYE_DURATION, 0, 1);
      const body = rigs[captive.id].root;
      const angle = body.rotation.y - 1.69 + 3.38 * u;
      const tall = captive.id === 1;
      front.set(sin(angle), 0, cos(angle));
      look.copy(body.position);
      look.y += tall ? 1.4 : 1.06;
      camera.position
        .copy(look)
        .addScaledVector(front, (tall ? 5.36 : 4.26) - 0.59 * sin(Math.PI * u));
      camera.position.y += 0.08 + 0.36 * cos(5.5 * u);
      roll = -0.042 * sin(u * 6.28);
      lens = 44;
    }
    // Keep the controlled body close to the lens and the target clear of
    // its shoulder. The decoy can fall out of frame. Ease back on release.
    if (shoulder > 0) {
      const anchor = (owner ? rigs.extra : rigs[local.id]).root.position;
      const rival = track(local === a ? b2 : a);
      front.set(sin(yaw), 0, cos(yaw));
      side.set(front.z, 0, -front.x);
      trace.subVectors(rival, anchor);
      const depth = max(0, -trace.dot(front));
      const lateral = trace.dot(side);
      // Open the shot before the teleport above the double. Waiting for
      // Minato's feet to leave the ground would force a one-frame pullback.
      const attacker = local === a ? b2 : a;
      const drop =
        !attacker.id && attacker.mode === 'nova'
          ? curve(0, 9, attacker.t) * (1 - curve(13, 23, attacker.t))
          : 0;
      const rise = max(min(rival.y, 2), 1.46 * drop);
      const arm = 3.42 + 0.22 * curve(0, 2, rise) + 0.62 * drop;
      const shift = clamp((lateral * arm) / (2 * arm + depth), -1.16, 1.16);
      hook.copy(anchor).addScaledVector(side, shift);
      hook.y += 1.01 + 0.38 * rise;
      look.lerp(hook, shoulder);
      hook.addScaledVector(front, arm);
      hook.y += 0.88 + 0.32 * (1 - range);
      camera.position.lerp(hook, shoulder);
      lens = lerp(lens, 44, shoulder);
      roll *= 1 - shoulder;
    }
    // Keep the tip of the blade and all three falling bodies in frame.
    // Return to the live follow camera before either move finishes recovery.
    const caster = b.p.find((f) => (f.cleave || f.meteors) && !f.broken);
    if (caster && !portrait && !b.cut && !b.rewind && !shoulder && !orbit && !framingThree) {
      const t = caster.t + (b.stop ? 0 : clock - b.time);
      const sky = caster.meteors;
      const u = curve(0, 14, t) * (1 - (sky ? curve(55, 79, t) : curve(26, 51, t)));
      const fall = sky ? curve(20, 55, t) : curve(18, 26, t);
      const turn = yaw + u * wrap(bearing + caster.face * (sky ? -0.24 : 0.26) - yaw);
      front.set(sin(turn), 0, cos(turn));
      const elevation = camera.position.y - look.y;
      hook.copy(track(caster)).lerp(track(caster === a ? b2 : a), 0.5);
      if (sky) {
        trace.set(caster.focusPoint.x / 143, 0, caster.focusPoint.z / 143);
        hook.lerp(trace, 0.42);
      } else {
        trace.copy(track(caster));
        trace.x += caster.aim.x * caster.face * 2.9;
        trace.z += caster.aim.z * caster.face * 2.9;
        hook.lerp(trace, 0.55);
      }
      hook.y = sky ? lerp(7.85, 2.65, fall) : lerp(5.97, 3.6, fall);
      look.lerp(hook, u);
      const arm = sky ? lerp(22.2, 13.4, fall) : lerp(16.3, 12.2, fall);
      camera.position.copy(look).addScaledVector(front, lerp(distance, max(arm, half * 1.45), u));
      camera.position.y += lerp(elevation, sky ? 1.9 + fall * 2 : -1.6 + fall, u);
      lens = lerp(lens, sky ? 53 : 52, u);
      roll = lerp(roll, caster.face * (sky ? 0.03 : -0.052) * (1 - fall), u);
    }
    const thrower =
      !portrait &&
      !b.cut &&
      !b.rewind &&
      !shoulder &&
      !orbit &&
      !framingThree &&
      (a.mode === 'throw' && b2.mode === 'caught'
        ? a
        : b2.mode === 'throw' && a.mode === 'caught'
          ? b2
          : null);
    if (thrower) {
      const t = thrower.t + (b.stop ? 0 : clock - b.time);
      const fold = thrower.grip && thrower.id === 1;
      const u = curve(0, fold ? 9 : 13, t) * (1 - curve(fold ? 36 : 33, THROW_TICKS, t));
      const victim = thrower === a ? b2 : a;
      const [from, to, low, high, tilt] = throwAngles[thrower.id];
      const arc = curve(4, 42, t);
      const startSide = thrower.throwCrossed ? -thrower.face : thrower.face;
      const turn = yaw + u * wrap(bearing + startSide * lerp(from, to, arc) - yaw);
      const tall = thrower.id === 1 || victim.id === 1;
      // Hold on the target as Minato vanishes. Both sides of the cut share
      // the same focal point even though his root travels two body widths.
      const blink = !thrower.id ? curve(8, 18, t) * (1 - curve(18, 31, t)) : 0;
      const sweep =
        !thrower.grip && thrower.id === 2 ? curve(1, 13, t) * (1 - curve(18, 29, t)) : 0;
      const lift = thrower.id === 4 ? curve(5, 25, t) * (1 - curve(31, 41, t)) : 0;
      const flock = thrower.grip && thrower.id === 3 ? curve(1, 14, t) * (1 - curve(22, 35, t)) : 0;
      hook.copy(track(thrower)).lerp(track(victim), 0.5 + 0.5 * (blink + flock));
      hook.y += 1.26 + (tall ? 0.19 : 0) + 0.17 * blink - 0.47 * sweep + 0.19 * lift;
      if (thrower.grip && thrower.id === 2) hook.y += 0.12;
      // Pan from the floor to the overhead gate before the victim reappears.
      // Tracking the hidden rig's root would cut the camera up by 3 metres.
      const rise = fold ? curve(12, 23, t) * (1 - curve(34, 46, t)) : 0;
      if (fold) hook.y = 1.05 + 0.96 * rise;
      const arm = fold
        ? 4.43 + 1.47 * rise
        : thrower.grip
          ? (thrower.id === 2 ? 4.05 : 3.25) + max(0, half - 0.75) * 1.35 - 0.24 * arc
          : 2.49 + (tall ? 0.29 : 0) - 0.24 * arc + 0.62 * sweep - 0.35 * blink;
      front.set(sin(turn), 0, cos(turn));
      // Blend the camera boom in polar space. A straight interpolation
      // between the two eye positions would drive through an actor's head.
      const elevation = camera.position.y - look.y;
      look.lerp(hook, u);
      camera.position.copy(look).addScaledVector(front, lerp(distance, arm, u));
      camera.position.y += lerp(elevation, fold ? 1.49 - 2.87 * rise : lerp(low, high, arc), u);
      lens = lerp(lens, fold ? 44 : 41 - 1.7 * arc, u);
      roll = lerp(roll, startSide * tilt * (1 - 2 * arc), u);
    }
    // Give the rising kick and final launch room below the health bars.
    // Apply this to the follow shot before locking off the recall camera.
    const juggle = b.prismKit && b.spatialRecall && whis.id === 1 &&
      !whis.broken && !whis.freeSwing && !whis.suppressed && !b.cut && !b.rewind &&
      !portrait && !framingThree && !owner && (ninja.mode === 'hit' || ninja.mode === 'down');
    let gain = 0;
    if (juggle && whis.route === 'up') {
      const rise = whis.finisher && whis.stage === 3 ? curve(7, 13, whis.t) : 0;
      gain = min(0.87, max(track(ninja).y * 0.62, 0.55 * rise));
    }
    if (juggle && whis.route === 'down') {
      // Reveal the overhead exit before a drop, including the second gate.
      if (whis.mode === 'finish' || (whis.mode === 'chain' && whis.stage === 1))
        gain = 0.56 * curve(4, 11, whis.t);
      if (whis.mode === 'chain' && !(whis.stage % 2))
        gain = 0.56 * (1 - curve(5, 11, whis.t));
    }
    juggleLift = lerp(juggleLift, gain, approach(gain > juggleLift ? 0.58 : 0.24));
    if (!b.cut && !portrait && !b.rewind && !thrower && !orbit) {
      camera.position.y += juggleLift;
      look.y += juggleLift;
    }
    // Hold both ends of the knockback in one shot. Tracking the airborne
    // rival through the return would cancel most of the visible rewind.
    if (
      b.spatialRecall && whis.id === 1 && whis.mode === 'chain' && !whis.freeSwing &&
      !whis.broken && whis.route !== 'air' && !whis.suppressed &&
      !b.mirror && !b.cut && !b.rewind && !portrait && !framingThree && !owner
    ) {
      const t = whis.t + (b.stop ? 0 : clock - b.time);
      const u = b.staffRecall ? 1 : whis.stage % 2
        ? 1 - curve(0, 9, t)
        : curve(5, 14, t) * (1 - curve(19, 26, t));
      if (u > 0) {
        const lift = whis.route === 'up';
        const turn = yaw + u * 0.5 * wrap(2 * (bearing - yaw));
        hook.copy(track(whis));
        const offset = b.prismKit && lift ? 0.64 : b.prismKit && whis.route === 'down' ? 1.45 : 1.1;
        hook.x += b.axis.x * whis.face * offset;
        hook.z += b.axis.z * whis.face * offset;
        hook.y = lift ? 2.06 : whis.route === 'down' ? 1.58 : 1.32;
        const elevation = camera.position.y - look.y;
        const arm = Math.hypot(camera.position.x - look.x, camera.position.z - look.z);
        look.lerp(hook, u);
        front.set(sin(turn), 0, cos(turn));
        camera.position.copy(look).addScaledVector(front, lerp(arm, lift ? 5.65 : 4.68, u));
        camera.position.y += lerp(elevation, 0.9, u);
        lens = lerp(lens, 43, u);
        roll *= 1 - u;
      }
    }
    if (portrait && b.entrance && !b.victory) {
      // A short tracking move when the selected fighter changes.
      lens += 3.9 * b.entrance;
      roll -= 0.043 * b.entrance;
      camera.position.y -= 0.097 * b.entrance;
    }
    // The wide camera keeps tracking underneath both close-ups. Cut to
    // it early enough to let players read the opening distance.
    const seat = openingSeat(b);
    if (seat >= 0) {
      const rig = rigs[b.p[seat].id];
      const u = (clock - ENTRANCE_TICKS * seat) / ENTRANCE_TICKS;
      const dir = seat ? -1 : 1;
      const arc = dir * lerp(-0.47, -0.11, curve(0, 1, u));
      front.set(sin(arc), 0, cos(arc)).applyQuaternion(rig.root.quaternion);
      side.set(front.z, 0, -front.x);
      rig.bones.head.getWorldPosition(look);
      look.addScaledVector(side, dir * (0.24 - 0.115 * u));
      look.y -= 0.147 - 0.113 * u - (b.p[seat].id === 1 ? 0.095 : 0);
      camera.position.copy(look).addScaledVector(front, 1.97 - 0.74 * (1 - (1 - u) ** 2));
      camera.position.y += -0.21 + 0.322 * u;
      lens = 39 - 5 * u;
      roll = dir * (0.092 - 0.136 * u);
    }
    // Damped, time-continuous impact noise, never per-render randomness.
    const shake = b.shake * 0.0036;
    camera.position.x += shake * sin(clock * 1.83);
    camera.position.y += shake * sin(clock * 2.47);
    camera.fov = lens;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.rotateZ(roll + shake * 0.14 * sin(clock * 1.41));
    if (handoff) {
      const hold = handoff * Math.exp(-0.15 * dt);
      camera.position.lerp(previousEye, hold);
      camera.quaternion.slerp(previousTurn, hold);
      handoff = max(0, handoff - dt / 15);
      safety = 0;
    }

    camera.updateMatrixWorld();
    if (!b.cut && !portrait && !contact && !orbit && !thrower && seat === -1) {
      const tanY = Math.tan((camera.fov * Math.PI) / 360),
        tanX = tanY * camera.aspect;
      let need = 0;
      for (const f of b.p) {
        if (returningBlade && f === dancer) continue;
        if (landing && f === dancer) {
          eyeSpace.set(f.x / 143, 1.84, f.z / 143).applyMatrix4(camera.matrixWorldInverse);
          // Pull back over the remaining blink instead of snapping on reveal.
          const room = max((abs(eyeSpace.x) + 0.34) / (0.89 * tanX), 2.92);
          need = max(need, (eyeSpace.z + room) / f.hidden);
          continue;
        }
        const rig = rigFor(f);
        // On a lateral cut the leading toe can extend well past the foot
        // bone. Reserve the extra room through the turn, then ease back.
        const paddingY = f.retreatPath ? 0.28 : 0.075;
        const showStaff =
          f.id === 1 &&
          (f.mode === 'nova' ||
            f.mode === 'barrage' ||
            f.mode === 'guard' ||
            f.mode === 'jab' ||
            f.mode === 'super' ||
            f.mode === 'step');
        for (let i = 0; i < (showStaff ? 6 : 5); i++) {
          if (i === 5) eyeSpace.set(0, 1.075, 0).applyMatrix4(rig.staff.matrixWorld);
          else if (i >= 2)
            rig.bones[i === 4 ? 'head' : i === 2 ? 'footL' : 'footR'].getWorldPosition(eyeSpace);
          else {
            eyeSpace.copy(rig.root.position);
            if (i === 1) eyeSpace.y += f.id === 1 ? 2.37 : 1.85;
          }
          eyeSpace.applyMatrix4(camera.matrixWorldInverse);
          need = max(
            need,
            eyeSpace.z + (abs(eyeSpace.x) + 0.34) / (0.928 * tanX),
            eyeSpace.z + (abs(eyeSpace.y) + paddingY) / ((i === 5 ? 0.78 : 0.94) * tanY),
          );
        }
      }
      // W+U can coexist with the older E / combo rig. Neither changes
      // the camera's steering lane or which body owns the controller.
      for (const extra of [owner ? null : rigs.extra, reflection]) {
        if (!extra?.root.visible) continue;
        const height = extra === reflection && b.mirror.copy.id === 1 ? 1.22 : 1;
        eyeSpace.copy(extra.root.position).y += height;
        eyeSpace.applyMatrix4(camera.matrixWorldInverse);
        need = max(
          need,
          eyeSpace.z + (abs(eyeSpace.x) + 0.62) / (0.91 * tanX),
          eyeSpace.z + (abs(eyeSpace.y) + height + 0.12) / (0.88 * tanY),
        );
      }
      safety = max(need, reset || entering ? 0 : safety * Math.exp(-dt * 0.115));
      // Leave a little room for a nearby swap destination. The dolly never
      // turns the steering axis or tracks a shadow hidden from this viewer.
      let room = 0;
      for (const shade of rigs.limbo || []) {
        if (!shade.root.visible) continue;
        eyeSpace.copy(shade.root.position).y += 0.95;
        eyeSpace.applyMatrix4(camera.matrixWorldInverse);
        room = max(
          room,
          eyeSpace.z + (abs(eyeSpace.x) + 0.38) / (0.94 * tanX),
          eyeSpace.z + (abs(eyeSpace.y) + 0.91) / (0.95 * tanY),
        );
      }
      const extra = clamp(room - safety, 0, 3.75);
      limboRoom = lerp(limboRoom, extra, approach(extra > limboRoom ? 0.18 : 0.11));
      if (safety + limboRoom > 0.001) {
        camera.translateZ(safety + limboRoom);
        camera.updateMatrixWorld();
      }
    }
    if (trackingDance && !handoff && !shoulder) {
      offset.subVectors(camera.position, previousEye);
      camera.position.copy(previousEye).add(offset.clampLength(0, 1.13 * dt));
      camera.updateMatrixWorld();
    }
    // Perspective can put a fighter on the opposite side of the vanishing
    // point from the other fighter. Project a step at each player’s torso.
    if (!portrait && !b.film && !b.cut && !orbit && seat < 0) {
      const projectedSign = (f) => {
        // A local player may steer the real body across the vanishing
        // point while the CPU attacks on the other side of the screen.
        const body = pilot(f);
        const lane = body.steering || b.moveAxis;
        eyeSpace.copy(body === f ? track(f) : rigs.extra.root.position).y += 1;
        eyeSpace.applyMatrix4(camera.matrixWorldInverse);
        offset.set(-lane.z, 0, lane.x).transformDirection(camera.matrixWorldInverse);
        return sign(eyeSpace.x * offset.z - eyeSpace.z * offset.x);
      };
      frame.strafeSign = projectedSign(local);
      if (b.kind === 1) frame.secondSign = projectedSign(b2);
    } else if (reset) frame.strafeSign = frame.secondSign = 1;
  }
  return frame;
};
