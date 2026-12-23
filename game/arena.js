'use strict';
// The GL surface is composited by the browser under the transparent HUD.
// This avoids a GPU readback and a full canvas copy on each gameplay frame.
// The victim gets a private scene. Shared-screen battles keep both fighters
// and the live stage, with the sword circle marking the trapped fighter.
function captiveView(b) {
  if (b.portrait || b.cut || b.ending) return null;
  const shared = b.kind === 1 || b.film;
  const target = shared ? b.p.find((f) => f.tsuku > 0) : b.p[b.localSeat ?? 0];
  return target?.tsuku > 0 ? target : null;
}
// Local versus has one display. Use the trapped player's view there,
// otherwise only the target's own display should conceal the caster.
function mirrorVictimView(b) {
  return (
    !!b.mirror &&
    !b.portrait &&
    !b.film &&
    !b.cut &&
    !b.ending &&
    !b.mirror.target.tsuku &&
    (b.kind === 1 || b.p[b.localSeat ?? 0] === b.mirror.target)
  );
}
// A single display can reveal Limbo only when both players can see it.
// CPU and training always use the human player's vision.
function limboView(b) {
  if (b.portrait || b.cut || b.film || b.ending || b.solo || b.realm || b.rewind) return null;
  const owner = b.p.find((f) => f.id === 5);
  if (!owner) return null;
  const rival = b.p.find((f) => f !== owner);
  const viewer = b.kind === 1 ? rival : b.p[b.localSeat ?? 0];
  if (viewer !== owner && viewer.id !== 2) return null;
  const ready =
    viewer === owner &&
    !owner.shiftCD &&
    owner.mode !== 'down' &&
    owner.energy >= costOf(5, 'step');
  return { owner, rival, preview: ready ? b.limboTarget(owner, rival) : null };
}
// Recreate both bodies from the captured attack line. Never move the live
// combatants or let Sasuke's follow-up change what the victim is watching.
function phantomView(b, sub = 0) {
  if (b.portrait || b.film || b.cut || b.ending) return b;
  const target = b.p.find((f) => f.phantom > 0 && b.seesDeception(f));
  if (!target) return b;
  const age = PHANTOM_TICKS - target.phantom + (b.stop ? 0 : sub);
  const curve = (lo, hi) => THREE.MathUtils.smoothstep(age, lo, hi);
  const axis = target.phantomAxis;
  // Cut inward at the perimeter to keep the closing camera off the walls.
  const x = clamp(target.x, -STAGE_HALF + 450, STAGE_HALF - 450);
  const z = clamp(target.z, -STAGE_DEPTH + 450, STAGE_DEPTH - 450);
  const rush = curve(3, 16),
    withdraw = curve(30, 49),
    fall = curve(35, 56);
  const impact = curve(15, 18);
  const gap = 457 - 365 * rush - 7 * impact + 91 * withdraw;
  const recoil = 9 * impact + 93 * fall;
  const sasuke = new Actor(2, x - gap * axis.x, 1);
  sasuke.z = z - gap * axis.z;
  sasuke.mode = 'super';
  sasuke.t = 15 * curve(0, 16) + 5 * curve(16, 30) + 23 * curve(30, 54);
  const victim = new Actor(target.id, x + recoil * axis.x, -1);
  victim.z = z + recoil * axis.z;
  if (age >= 16) {
    victim.mode = age < 34 ? 'hit' : 'down';
    victim.t = age < 34 ? (age - 16) * 0.28 : Math.min(age - 34, 27);
    victim.flash = Math.max(0, 21 - age);
    victim.reaction = { ...axis, attacker: 2, attack: 'super' };
  }
  return Object.assign(Object.create(b), {
    phantomAge: age,
    axis,
    p: b.p[0] === target ? [victim, sasuke] : [sasuke, victim],
    // These poses already include sub-frame interpolation.
    time: b.time + sub,
    action: sasuke,
    beat: null,
    stop: 0,
    shake: 0,
    impactSide: 0,
    rewind: null,
    gravityKit: false,
    fx: [],
    shots: [],
    zones: [],
    anchors: [],
  });
}
// Each side of the portal gets a private scene, even when both views share
// one display. Aim at empty space on the entry heading so a gaze, special
// effect or turn of the camera cannot track movement in the other world.
function soloView(b, obito, seat, split) {
  const pilot = b.p[seat];
  const inside = pilot === obito;
  const lane = obito.riftAxis;
  // Itachi's pilot still controls the real body. Leave the double and
  // its target-facing gaze out of both private views until reunion.
  const actor = pilot.veil ? Object.assign(Object.create(pilot.veil), { axis: lane }) : pilot;
  const facing = inside ? lane.face : -lane.face;
  const absent = new Actor(b.p[1 - seat].id, actor.x + 540 * facing * lane.x, -facing);
  absent.z = actor.z + 540 * facing * lane.z;
  return Object.assign(Object.create(b), {
    localSeat: seat,
    solo: true,
    split,
    axis: lane,
    soloFacing: facing,
    p: seat ? [absent, actor] : [actor, absent],
    realm: inside ? obito.riftEscape : 0,
    beat: null,
    cut: 0,
    impactSide: 0,
    mirror: null,
    rewind: null,
    gravityKit: false,
    // Ground weapons and ongoing casts remain on the battlefield. Both
    // views see the entry vortex, only its owner sees the charging aura.
    fx: b.fx.filter((e) => (inside ? e.type === 'rift' : e.type !== 'dust')),
    shots: inside ? [] : b.shots,
    anchors: inside ? [] : b.anchors,
    zones: inside ? [] : b.zones,
  });
}
const Stage = (() => {
  const T = THREE,
    unit = 1 / 143;
  const sight = new T.Vector3();
  let renderer,
    scene,
    camera,
    rigs,
    animateWorld,
    direct,
    fx,
    previous,
    lastFrame,
    preview,
    lineupCamera,
    unable = false;

  const sole = new T.Vector3(),
    shine = new T.Vector3();
  let lastExtra = null,
    wasPhantom = false,
    wasSolo = false;
  function shadows(model) {
    // Project the actual skinned silhouette onto the courtyard. Stencil rejects
    // overlapping triangles so a hand never casts a darker patch on the torso.
    const ink = new T.MeshBasicMaterial({
      color: 0x15223a,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.73,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: T.NotEqualStencilFunc,
      stencilZPass: T.ReplaceStencilOp,
    });
    ink.forceSinglePass = true;
    model.castInk = ink;
    model.reflection = { value: 0 };
    ink.onBeforeCompile = (shader) => {
      shader.uniforms.reflection = model.reflection;
      shader.vertexShader = 'uniform float reflection;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        [
          'vec4 sk = modelMatrix * vec4(transformed,1.0);',
          'if(reflection>0.) {',
          '  sk.y*=-.95; sk.x+=.017*sin(52.*sk.y+reflection)*abs(sk.y);',
          '} else { sk.xz += sk.y*vec2(.41,-.45); sk.y=.009; }',
          'vec4 mvPosition = viewMatrix*sk;',
          'gl_Position = projectionMatrix*mvPosition;',
        ].join('\n'),
      );
    };
    const pieces = [];
    model.root.traverse((mesh) => {
      if (!mesh.isMesh || mesh.material.side === T.BackSide || mesh.name === 'Head detail') return;
      const copy = mesh.isSkinnedMesh
        ? new T.SkinnedMesh(mesh.geometry, ink)
        : new T.Mesh(mesh.geometry, ink);
      if (mesh.isSkinnedMesh) copy.bind(mesh.skeleton, mesh.bindMatrix);
      copy.frustumCulled = false;
      copy.renderOrder = 2;
      copy.name = 'Cast shadow';
      pieces.push([mesh, copy]);
    });
    for (const [mesh, copy] of pieces) mesh.add(copy);
    const map = document.createElement('canvas');
    map.width = map.height = 96;
    const pen = map.getContext('2d'),
      grad = pen.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, '#080822bd');
    grad.addColorStop(0.55, '#16102558');
    grad.addColorStop(1, '#18283300');
    pen.fillStyle = grad;
    pen.fillRect(0, 0, 96, 96);
    model.shadow = new T.Mesh(
      new T.PlaneGeometry(1.36, 1.16),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(map),
        transparent: true,
        depthWrite: false,
      }),
    );
    model.shadow.rotation.x = -Math.PI / 2;
    model.shadow.renderOrder = 3;
    scene.add(model.shadow);
    // Ground each planted foot independently. The wider occlusion at the
    // hips alone leaves a gap as the two feet separate in a deep stance.
    model.contact = ['footL', 'footR'].map((joint) => {
      const spot = new T.Mesh(model.shadow.geometry, model.shadow.material.clone());
      spot.rotation.x = -Math.PI / 2;
      spot.renderOrder = 3;
      scene.add(spot);
      return { spot, bone: model.bones[joint] };
    });
  }
  let lighting, compose, planetFilm;
  const mirrors = new Map();
  // The Rinnegan sees the nearest surface of each shadow through a violet
  // wash. A depth pass keeps a sleeve from showing through its own chest.
  // Never recolor the real fighter's shared materials or cast a floor shadow.
  function dressLimbo(rig) {
    const depth = new T.MeshBasicMaterial({
      colorWrite: false,
      transparent: true,
      side: T.DoubleSide,
    });
    depth.forceSinglePass = true;
    const masks = [];
    rig.surfaces = [];
    rig.fade = { value: 0 };
    rig.own = { value: 0 };
    rig.puppet = new Actor(5, 0, 1);
    rig.root.visible = false;
    if (rig.orbs) rig.root.remove(rig.orbs);
    rig.root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = false;
      const paint = (mesh.material = mesh.material.clone());
      paint.transparent = paint.forceSinglePass = true;
      paint.depthWrite = false;
      rig.surfaces.push(mesh);
      paint.onBeforeCompile = (shader) => {
        shader.uniforms.limboFade = rig.fade;
        shader.uniforms.limboOwn = rig.own;
        shader.fragmentShader =
          'uniform float limboFade, limboOwn;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `float luma = dot(outgoingLight, vec3(.24,.64,.12));
             vec3 shadowInk = mix(vec3(.09,.044,.25),vec3(.51,.39,.81),smoothstep(.0,.16,luma));
             vec3 spirit = mix(shadowInk,vec3(.85,.83,1.15),smoothstep(.16,.72,luma));
             vec3 chosen = vec3(spirit.r * .47, spirit.b * .92, spirit.b * 1.33);
             gl_FragColor = vec4(mix(spirit,chosen,limboOwn),limboFade);`,
          );
      };
      if (paint.side === T.BackSide) return;
      const mask = mesh.isSkinnedMesh
        ? new T.SkinnedMesh(mesh.geometry, depth)
        : new T.Mesh(mesh.geometry, depth);
      if (mesh.isSkinnedMesh) mask.bind(mesh.skeleton, mesh.bindMatrix);
      mask.frustumCulled = false;
      rig.surfaces.push(mask);
      mask.morphTargetInfluences = mesh.morphTargetInfluences;
      masks.push([mesh, mask]);
    });
    for (const [mesh, mask] of masks) mesh.add(mask);
  }
  function makeRig(id, slot) {
    const model = makeFighter3D(id);
    model.head = makeHead3D(id);
    model.bones.head.add(model.head);
    model.root.name = names[id];
    model.root.scale.setScalar(id === 1 ? 1.08 : 1);
    scene.add(model.root);
    if (slot === 'limbo') {
      model.root.name += ' • Limbo';
      dressLimbo(model);
      return model;
    }
    if (slot === 'mirror') {
      model.root.name += ' • Mirror';
      model.doubleRim = { value: 0.8 };
      model.isMirror = true;
      const ink = new T.MeshBasicMaterial({ color: 0xd42147, side: T.BackSide });
      model.root.traverse((mesh) => {
        // The costume atlas and outline are shared by the regular roster.
        // Only the copy gets the crimson edge, even on a reflected Minato.
        if (mesh.name === 'cel colors') mesh.material = mesh.material.clone();
        if (mesh.name === 'ink edge') mesh.material = ink;
      });
    } else if (slot === 3) {
      model.edges = [];
      model.doubleRim = { value: 0 };
      const ink = new T.MeshBasicMaterial({ color: 0xe84665, side: T.BackSide });
      model.root.traverse((mesh) => {
        if (mesh.name === 'ink edge') model.edges.push([mesh, mesh.material, ink]);
      });
    }
    lighting.dress(model, id);
    // The wardrobe layer excludes projected shadows, FX and scenery.
    if (typeof slot === 'number') model.root.traverse((child) => child.layers.enable(1));
    shadows(model);
    return model;
  }
  // Slice the emerging fighter at the upper gate. A global clipping
  // plane would also cut through the scenery behind the victim.
  const ceiling = [new T.Plane(new T.Vector3(0, -1, 0), GATE_HEIGHT * unit)];
  let emerging = null;
  function gateSlice(r) {
    if (emerging === r) return;
    if (emerging) {
      for (const mat of emerging.gateMaterials) {
        mat.clippingPlanes = null;
        mat.clipShadows = false;
        mat.needsUpdate = true;
      }
    }
    emerging = r;
    if (!r) return;
    r.gateMaterials ??= new Set();
    r.root.traverse((mesh) => {
      if (mesh.isMesh && mesh.material !== r.castInk) r.gateMaterials.add(mesh.material);
    });
    for (const mat of r.gateMaterials) {
      mat.clippingPlanes = ceiling;
      mat.clipShadows = true;
      mat.needsUpdate = true;
    }
  }
  function hideRig(r) {
    r.castInk.visible = true;
    r.root.visible = r.shadow.visible = false;
    for (const { spot } of r.contact) spot.visible = false;
  }
  function drawLimbo(b, time, dt, sub, reset, privateScene) {
    for (const rig of rigs.limbo) rig.root.visible = false;
    const view = !privateScene && limboView(b);
    if (!view) return;
    const { owner, rival, preview } = view;
    // Spread rig construction over the intro. A late join or skipped intro
    // still gets every body on the first active frame.
    const count = b.limboFour === false ? 2 : 4;
    while (rigs.limbo.length < count) {
      rigs.limbo.push(makeRig(5, 'limbo'));
      if (b.intro && !owner.limbo?.length) break;
    }
    for (const [index, shadow] of (owner.limbo || []).entries()) {
      const r = rigs.limbo[index];
      if (!r || shadow.life <= 0) continue;
      const f = r.puppet;
      // Preserve the pose through rollback and skipped dash frames. A new
      // summon, Shift or Assault can move farther than any continuous stride.
      const dashing = shadow.mode === 'dash';
      const elapsed = Math.max(0, b.time - (r.sampleTick ?? b.time));
      const stride = dashing ? movement[f.id].dash * elapsed : 0;
      const snap =
        reset || !r.source || shadow.life > r.life + 6 || separation(f, shadow) > 125 + stride;
      r.source = shadow;
      r.life = shadow.life;
      if (snap) f[footwork] = null;
      f.mode = shadow.mode;
      f.x = shadow.x;
      f.y = shadow.y || 0;
      f.z = shadow.z;
      f.lastX = snap ? f.x : shadow.lastX;
      f.lastZ = snap ? f.z : shadow.lastZ;
      f.face = shadow.face;
      f.axis = { x: shadow.ax * f.face, z: shadow.az * f.face };
      f.travelYaw = dashing ? Math.atan2(shadow.ax, shadow.az) : null;
      const u = b.stop ? 1 : sub;
      // Regular combos share Madara's pose clock. Only the coordinated
      // Assault and older rooms use a twelve-frame wind-up.
      const slowJab = f.mode === 'jab' && (!b.limboCombat || shadow.assault);
      f.t = slowJab ? (shadow.t + sub) * (f.contactTick / 12) - sub : shadow.t;
      if (snap || r.sampleTick !== b.time) travelSample(f, rival);
      r.sampleTick = b.time;
      r.root.visible = true;
      r.root.position.set(lerp(f.lastX, f.x, u) * unit, f.y * unit, lerp(f.lastZ, f.z, u) * unit);
      // The silhouette brightens at impact only for viewers who can see it.
      const pulse = f.move
        ? 1 - T.MathUtils.smoothstep(Math.abs(f.t + sub - f.contactTick), 1, 6)
        : 0;
      const alpha = slowJab ? 0.78 : dashing ? 0.68 : 0.59 + 0.19 * pulse;
      r.fade.value = alpha * T.MathUtils.smoothstep(shadow.life, 0, 14);
      // Only the summoner sees the cool blue tint of the next S+U target.
      r.own.value = shadow === preview ? 0.8 : 0;
      const pair = Object.assign(Object.create(b), { p: [f, rival], beat: null });
      poseFighter(r, f, pair, time, dt, snap);
      if (r.orbs) r.orbs.visible = false;
    }
  }
  // A nearby shadow can cross the lens during a sidestep. Compare the two
  // torsos in the shadow's depth plane so an approach never hides a fighter.
  const shadePoint = new T.Vector3();
  const shadeOrder = [];
  function fadeLimbo(b) {
    shadeOrder.length = 0;
    for (const rig of rigs.limbo) {
      if (!rig.root.visible) continue;
      shadeOrder.push(rig);
      shadePoint.copy(rig.root.position).y += 1;
      shadePoint.applyMatrix4(camera.matrixWorldInverse);
      const depth = -shadePoint.z;
      rig.viewDepth = depth;
      const near = T.MathUtils.smoothstep(depth, 0.6, 4);
      let clear = 1;
      for (const actor of b.p) {
        const body = rigs[actor.id].root;
        if (!body.visible) continue;
        sight.copy(body.position).y += 1;
        sight.applyMatrix4(camera.matrixWorldInverse);
        if (-sight.z <= depth) continue;
        const ratio = depth / -sight.z;
        const dx = shadePoint.x - sight.x * ratio;
        const dy = (shadePoint.y - sight.y * ratio) * 0.4;
        clear = Math.min(clear, T.MathUtils.smoothstep(Math.hypot(dx, dy), 0.14, 0.84));
      }
      rig.fade.value *= near * (0.29 + 0.71 * clear);
    }
    // Keep simulation slots stable while drawing each silhouette's depth
    // then colour, farthest first, between the ground effects and sparks.
    shadeOrder.sort((a, b) => b.viewDepth - a.viewDepth);
    for (let i = 0; i < shadeOrder.length; i++) {
      const rig = shadeOrder[i];
      if (rig.shadeLayer === i) continue;
      rig.shadeLayer = i;
      for (const m of rig.surfaces)
        m.renderOrder = 4 + (2 * i + (m.material.colorWrite ? 2 : 1)) / 10;
    }
  }
  // Freeze the bones as well as the root so a chop leaves its actual
  // earlier silhouette behind. Only geometry and skin weights are shared.
  const echoes = new Map();
  function makeTimeEcho(rig, chop, index) {
    const paint = new T.MeshBasicMaterial({
      color: chop ? 0xb4e5ff : 0x59ffea,
      transparent: true,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: index + 3,
      stencilFunc: T.NotEqualStencilFunc,
      stencilZPass: T.ReplaceStencilOp,
    });
    // One transparent layer per echo even where the sleeve covers the robe.
    paint.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight *= .75 + .25 * smoothstep(.18, .24, fract(gl_FragCoord.y / 5.));
         #include <opaque_fragment>`,
      );
    };
    const group = new T.Group(), pieces = [], bones = [];
    group.name = chop ? 'Chop afterimage' : 'Rewind afterimage';
    group.renderOrder = 5 + index;
    scene.add(group);
    rig.root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.castShadow || mesh.material.side === T.BackSide) return;
      const copy = mesh.isSkinnedMesh
        ? new T.SkinnedMesh(mesh.geometry, paint) : new T.Mesh(mesh.geometry, paint);
      if (mesh.isSkinnedMesh) {
        const saved = mesh.skeleton.bones.map((bone) => {
          const frozen = new T.Bone();
          bones.push([bone, frozen]);
          return frozen;
        });
        copy.bind(new T.Skeleton(saved, mesh.skeleton.boneInverses), mesh.bindMatrix);
      }
      copy.matrixAutoUpdate = false;
      copy.frustumCulled = false;
      pieces.push([mesh, copy]);
      group.add(copy);
    });
    return {
      group, paint,
      capture(x, z) {
        for (const [source, copy] of pieces) {
          copy.visible = source.visible;
          copy.matrix.copy(source.matrixWorld);
          copy.matrix.elements[12] += x;
          copy.matrix.elements[14] += z;
          copy.matrixWorldNeedsUpdate = true;
        }
        for (const [source, copy] of bones) {
          copy.matrixWorld.copy(source.matrixWorld);
          copy.matrixWorld.elements[12] += x;
          copy.matrixWorld.elements[14] += z;
        }
      },
    };
  }
  function drawTimeEchoes(b, sub, reset, hide) {
    const whis = b.spatialRecall && b.p.find((f) => f.id === 1);
    const recall = whis && b.staffRecall;
    const chop = whis && whis.mode === 'chain' && !(whis.stage % 2) &&
      whis.route !== 'air' && !whis.broken && !whis.freeSwing && !whis.suppressed;
    const id = hide || b.cut || b.rewind || b.mirror || b.ending ? -1 :
      recall ? recall.targetId : chop && whis.t >= 4 && whis.t < 16 ? 1 : -1;
    for (const [key, pool] of echoes) {
      if (key === id && !reset && rigs[key].root.visible) continue;
      for (const echo of pool) {
        echo.group.visible = false;
        echo.saved = false;
      }
    }
    if (id < 0 || !rigs[id].root.visible) return;
    const rig = rigs[id];
    if (!echoes.has(id))
      echoes.set(id, [0, 1, 2].map((i) => makeTimeEcho(rig, id === 1, i)));
    const pool = echoes.get(id);
    const phase = recall ? recall.t + sub : whis.t + (b.stop ? 0 : sub);
    for (let i = 0; i < pool.length; i++) {
      const echo = pool[i];
      const age = phase - (recall ? 1 + i * 4 : 4 + i * 2);
      if (age < 0) echo.saved = false;
      if (!echo.saved && age >= 0) {
        const offset = recall ? 0 : -whis.face * (0.78 - i * 0.24);
        rig.root.updateMatrixWorld(true);
        echo.capture(offset * b.axis.x, offset * b.axis.z);
        echo.saved = true;
      }
      const length = recall ? recall.duration : 8;
      const hold = recall ? 6 : 0;
      echo.group.visible = age >= 0 && age < length;
      echo.paint.opacity = (recall ? 0.48 : 0.46) * easeUnit(age / 1.4) *
        (1 - easeUnit((age - hold) / (length - hold))) *
        (recall ? easeUnit((length - phase) / 3) : 1);
    }
  }
  function build() {
    const canvas = document.createElement('canvas');
    canvas.id = 'arena';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.hidden = true;
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        // The linear scene target owns MSAA. The final pass is one
        // fullscreen triangle with no exposed edge to multisample.
        alpha: true,
        antialias: false,
        stencil: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      unable = true;
      return;
    }
    renderer.localClippingEnabled = true;
    surface.before(canvas);
    function resize() {
      const width =
        window.flashpointWidth ||
        clamp(Math.round((surface.clientWidth * devicePixelRatio) / 16) * 16, 1280, 1920);
      if (canvas.width !== width) renderer.setSize(width, (width * 9) / 16, false);
    }
    resize();
    window.addEventListener('resize', resize);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(43, 16 / 9, 0.042, 240);
    scene.background = new T.Color(0x89dcff);
    const matte = { value: 1 };
    lighting = makeCelLighting(renderer, scene, matte);
    lineupCamera = new T.PerspectiveCamera(15, 16 / 9, 0.2, 9);
    lineupCamera.position.set(0, 1.37, 3.5);
    lineupCamera.layers.set(1);
    for (const light of scene.children) if (light.isLight) light.layers.enable(1);
    compose = makeComposite(renderer, matte);
    animateWorld = makeWorld3D(scene);
    // Itachi’s second body lives outside the playable roster.
    // It never participates in targeting or ownership of combat effects.
    rigs = names.map((_, id) => makeRig(id, id));
    rigs.extra = makeRig(3, 'extra');
    rigs.limbo = [];
    direct = makeDirector(camera);
    fx = makeEffects3D(scene, camera, rigs);
    preview = names.map((_, id) => {
      const b = new Battle(2, id, 1, true);
      b.portrait = true;
      b.p[0].portrait = true;
      b.intro = 0;
      return b;
    });
  }
  // Reuse the battle rigs but stage the insert on a clear stretch of the
  // current map. Never move a live fighter, even for a single render pass.
  let staged;
  const finishDirection = { x: 1, z: 0 };
  function finaleView(live, sub) {
    const shot = live.finale, id = shot.attacker, age = shot.age + sub;
    const curve = (lo, hi) => T.MathUtils.smoothstep(age, lo, hi);
    if (!staged || staged.roster !== live.p) {
      staged = {
        roster: live.p,
        p: live.p.map((f) => Object.assign(Object.create(f), {
          mode: 'idle', t: 0, axis: finishDirection, route: '', travelYaw: null,
          hidden: 0, flight: 0, dodge: 0, grip: null, limbo: [], veil: null,
          riftAxis: null, riftEscape: 0, flash: 0, phantom: 0, reaction: null,
        })),
      };
    }
    const rush = curve(11, 22), launch = curve(22, 42), follow = curve(23, 39);
    const travel = [1.75, 0.53, 1.26, 0.87, 1.42, 0.72][id];
    const rise = shot.route === 'up' ? 0.84 : shot.route === 'down' ? 0.1 : 0.38;
    for (const f of staged.p) {
      const hero = f.id === id;
      f.face = hero ? 1 : -1;
      const x = hero ? -0.52 - travel * (1 - rush) + 0.16 * follow
        : 0.52 + (shot.ko ? 2.05 : 1.46) * launch;
      const y = hero ? 0 : rise * Math.sin(launch * 2.14);
      f.x = f.lastX = x / unit;
      f.y = f.lastY = y / unit;
      f.z = f.lastZ = 0;
    }
    return Object.assign(Object.create(live), {
      p: staged.p, time: live.time + shot.age, axis: finishDirection,
      finale: { ...shot, age, ...finishDirection, dir: 1 },
      beat: null, action: null, fx: [], shots: [], zones: [], anchors: [],
      prism: null, stop: 0, flash: 0, shake: 0, impactSide: 0, impact: 0, ending: 0,
    });
  }
  const focus = new T.Vector3();
  function finaleCamera(shot) {
    const { attacker: id, age, route } = shot;
    const curve = (lo, hi) => T.MathUtils.smoothstep(age, lo, hi);
    const sign = id === 2 || id === 4 ? -1 : 1;
    let yaw, radius, height, roll;
    if (age < 12) {
      // Track the actual head bone through the windup, including Whis's
      // taller stance. Leave the striking shoulder room to enter frame.
      const draw = curve(-3, 15);
      rigs[id].bones.head.getWorldPosition(focus);
      focus.y -= 0.04;
      focus.x += 0.07;
      yaw = 0.87 + 0.42 * draw;
      radius = (id === 1 || id === 5 ? 1.63 : 1.47) - draw * 0.36;
      height = -0.18 + draw * 0.21;
      roll = sign * (0.09 - draw * 0.14);
      camera.fov = 35;
    } else {
      // Cut wide on the step. Drive into contact, then arc around the
      // recoil on the same side of the action line.
      const rush = curve(11, 23), pull = curve(24, 44);
      const shock = Math.max(0, 1 - Math.abs(age - 22) / 5);
      const tilt = [0.34, 0.59, -0.65, 0.42, -0.46, 0.75][id];
      const lift = route === 'up' ? 0.52 : route === 'down' ? -0.25 : 0.18;
      focus.set(-0.53 * (1 - rush) + (shot.ko ? 1 : 0.8) * pull,
        1.1 + 0.13 * rush + lift * pull, 0);
      const contact = [0.22, -0.06, 0.21, 0.27, -0.09, -0.19][id];
      yaw = -tilt * (1 - rush) + contact * rush * (1 - pull) + tilt * 0.83 * pull;
      radius = 4.14 - 1.56 * rush + 1.83 * pull - shock * 0.12;
      const elevation = [-0.2, 0.28, -0.35, 0.46, -0.09, -0.37][id];
      height = lerp(-0.61, elevation, rush) + (id === 5 || route === 'down' ? 2.04 : -0.58) * pull;
      roll = sign * (0.13 - rush * 0.22 + pull * 0.15 + 0.055 * shock);
      camera.fov = 40 + 3 * pull;
    }
    camera.position.set(Math.sin(yaw) * radius, height, Math.cos(yaw) * radius).add(focus);
    camera.lookAt(focus);
    camera.rotateZ(roll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function draw(b, sub = 0, portrait = false, action = b) {
    if (!renderer && !unable) build();
    if (unable) {
      rect(0, 0, 1280, 720, black);
      txt('Enable WebGL and hardware acceleration to play.', 640, 362, 30, paper, 'center', plain);
      return;
    }
    if (!portrait && b.finale) b = action = finaleView(b, sub);
    else staged = null;
    const time = b.time + sub;
    const solo = !portrait && b.kamuiUpdate && b.p.find((f) => f.riftAxis);
    const view = solo || b.finale ? b : phantomView(b, sub);
    const phantom = view !== b;
    const reset =
      previous !== b.p || time + 1 < lastFrame || wasPhantom !== phantom || wasSolo !== !!solo;
    const dt = reset ? 1 : clamp(time - lastFrame, 0, 5);
    lastFrame = time;
    previous = b.p;
    wasPhantom = phantom;
    wasSolo = !!solo;
    c.clearRect(0, 0, 1280, 720);
    renderer.domElement.hidden = false;
    if (!solo)
      return render(view, phantom ? view : action, time, dt, sub, reset, portrait, phantom);
    if (b.kind !== 1 && b.kind !== 2) {
      const local = soloView(b, solo, b.localSeat ?? 0, false);
      return render(local, local, time, dt, sub, reset);
    }
    // Couch play and training have one screen. Reuse the same scene and
    // post-processing targets for two half-width passes until reunion.
    const { width, height } = renderer.domElement;
    const half = width / 2;
    camera.aspect = half / height;
    renderer.setScissorTest(true);
    try {
      for (const seat of [0, 1]) {
        const local = soloView(b, solo, seat, true);
        renderer.setViewport(seat * half, 0, half, height);
        renderer.setScissor(seat * half, 0, half, height);
        c.save();
        try {
          c.beginPath();
          c.rect(seat * 640, 0, 640, 720);
          c.clip();
          c.translate(seat * 640 - 320, 0);
          render(local, local, time, dt, sub, reset);
        } finally {
          c.restore();
        }
      }
    } finally {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    rect(637, 0, 6, 720, '#0a0b1b');
    rect(639, 0, 2, 720, '#ffb567');
  }
  function render(b, action, time, dt, sub, reset, portrait = false, phantom = false) {
    for (const rig of rigs) hideRig(rig);
    hideRig(rigs.extra);
    if (rigs.mirror) hideRig(rigs.mirror);
    const captive = captiveView(b);
    const privateView = captive && b.kind !== 1 && !b.film;
    const itachi = b.p.find((f) => f.id === 3);
    // Build the rival's second skeleton when entering this matchup, never
    // in the middle of a strike. E and the shuriken clone share rigs.extra.
    if (itachi && !portrait && !phantom && (b.mirrorUpdate || b.mirror)) {
      const id = b.p.find((f) => f !== itachi).id;
      if (!mirrors.has(id)) {
        const model = makeRig(id, 'mirror');
        hideRig(model);
        mirrors.set(id, model);
      }
    }
    const mirror = !portrait && !phantom && !privateView && !b.cut && b.mirror;
    rigs.mirror = mirror ? mirrors.get(mirror.copy.id) : null;
    // Only the attacker and the reflection use this aim line and reach for
    // inverse kinematics. Itachi can still reposition and strike independently.
    const concealed = mirror && mirrorVictimView(b);
    const pair =
      mirror &&
      Object.assign(Object.create(action), {
        p: [mirror.target, mirror.copy],
        axis: mirror.axis,
      });
    const truth = !concealed && itachi?.veil && b.showTruth(itachi) && !b.cut && !privateView;
    // The hidden body owns the spare Itachi rig during genjutsu. A
    // combo from the public double must never move or expose that rig.
    const clone =
      !concealed &&
      !itachi?.veil &&
      !privateView &&
      !b.cut &&
      itachi?.mode === 'chain' &&
      ['neutral', 'down'].includes(itachi.route) &&
      itachi.stage < 2;
    // Borrow only the shuriken throwing pose. Never mutate the owner or
    // the controlled double when the scripted clone crosses the far side.
    const extraPose = truth ? 'guard' : clone ? 'clone' : null;
    const extra = truth
      ? itachi.veil
      : clone
        ? Object.assign(Object.create(itachi), {
            mode: 'fan',
            face: -itachi.face,
            t: itachi.stage ? 4 + itachi.t * 0.68 : itachi.t * 0.31,
          })
        : null;
    rigs[3].doubleRim.value = truth ? 1 : 0;
    for (const [mesh, normal, falseInk] of rigs[3].edges) mesh.material = truth ? falseInk : normal;
    const actors = extra || mirror ? [...b.p, extra, mirror?.copy] : b.p;
    const falling = b.spatialKit && b.sixPaths && b.p.find((f) => f.mode === 'caught' && f.thrower === 1);
    gateSlice(falling && falling.t >= 22 ? rigs[falling.id] : null);
    for (const f of actors) {
      if (!f) continue;
      const reflection = f === mirror?.copy;
      const r = reflection ? rigs.mirror : f === extra ? rigs.extra : rigs[f.id],
        body = r.root;
      if (b.solo && f === b.p[1 - b.localSeat]) {
        body.position.set(f.x * unit, 0, f.z * unit);
        continue;
      }
      body.visible =
        !(b.finale && b.finale.age < 12 && f.id === b.finale.target) &&
        !(concealed && f === itachi) &&
        !(f.grip && f.id === 3 && f.t >= 10 && f.t < 26) &&
        !f.hidden &&
        !f.flashStep &&
        (!f.riftEscape || !!b.solo) &&
        (!b.cut || f === b.action) &&
        (!portrait || f === b.p[0]) &&
        (!privateView || f === captive) &&
        !f.flight &&
        !(f.mode === 'reform' && f.t < 6);
      r.reflection.value = privateView ? 1 + time * 0.13 : 0;
      // Avoid drawing two idle robes in the same spot, but never hide
      // the red outline or wind-up when the double strikes at point-blank range.
      if (
        truth &&
        f === itachi &&
        !f.move &&
        !f.stun &&
        Math.hypot(f.x - extra.x, f.z - extra.z, f.y - extra.y) < 24
      )
        body.visible = false;
      r.shadow.visible = body.visible;
      // Extra actors' last steps must not replay each frame of hit-stop.
      const fraction = (f === itachi?.veil || reflection) && (action.cut || action.stop) ? 1 : sub;
      const blend = (u, v) => unit * lerp(u ?? v, v, fraction);
      body.position.set(blend(f.lastX, f.x), blend(f.lastY, f.y), blend(f.lastZ, f.z));
      // Never interpolate an arriving body through Whis between the two gates.
      const staff = b.spatialRecall && f.id !== 1 && b.p.find((p) => p.id === 1);
      if (staff && staff.mode === 'chain' && (staff.stage === 0 || staff.stage === 2) &&
          staff.t >= 1 && staff.t <= 5 && !staff.broken && !reflection && f !== extra) {
        const gate = b.fx.findLast((e) => e.type === 'whisPortal' && e.targetId === f.id && e.t < 5);
        if (gate && f.mode === 'hit' && f.stun) {
          if (gate.t === 3) body.position.set(f.x * unit, f.y * unit, f.z * unit);
          if (gate.t === 2) r.shadow.visible = body.visible = false;
        }
      }
      if (f === falling) {
        const t = f.t + fraction;
        if (t < 20) body.position.y = -2.75 * Math.pow(clamp((t - 8) / 11, 0, 1), 1.55);
        if (t >= 19 && t < 25) body.visible = false;
        r.castInk.visible = r.shadow.visible = body.visible && (t < 7 || t > 39);
      }
      if (f === extra && clone) {
        const foe = b.p[1 - b.p.indexOf(itachi)];
        const phase = clamp((itachi.stage + itachi.t / 13) / 2, 0, 1);
        const sideways = 1.04 - phase * 1.88;
        const gap = itachi.face * (0.93 + 0.32 * Math.sin(phase * Math.PI));
        body.position.set(
          onStage(foe.x + 143 * (gap * b.axis.x + sideways * b.axis.z)) * unit,
          foe.y * unit,
          depthLimit(foe.z + 143 * (gap * b.axis.z - sideways * b.axis.x)) * unit,
        );
        f.axis = {
          x: (foe.x * unit - body.position.x) * f.face,
          z: (foe.z * unit - body.position.z) * f.face,
        };
      }
      if (f.hidden) {
        const u = clamp((BLINK_TICKS - f.hidden + sub) / BLINK_TICKS, 0, 1);
        body.position.set(
          lerp(f.warpFrom, f.x, u) * unit,
          lerp(f.warpFromY, f.y, u) * unit,
          lerp(f.warpFromZ, f.z, u) * unit,
        );
      }
      // Reconstruct the recorded pose on the rig without reviving attacks.
      const pose = f.id !== 1 && b.rewind && !b.cut && !reflection ? b.rewind.pose : f;
      // On reveal the public rig may still be facing a hit on the far
      // side of the stage. Start from the private pose, never the decoy's recoil.
      const revealed = f === itachi && lastExtra === 'guard' && !itachi.veil;
      poseFighter(
        r,
        pose,
        reflection || f === mirror?.target ? pair : action,
        time,
        dt,
        reset ||
          revealed ||
          (f === extra && extraPose !== lastExtra) ||
          (reflection && r.actor !== f),
      );
      r.head.emote?.(pose, time, action);
      r.shadow.position.set(body.position.x, 0.012, body.position.z);
      // Spread the contact shadow under the back during a knockdown.
      const prone = 1 - THREE.MathUtils.smoothstep(r.bones.hips.position.y, 0.18, 0.58);
      r.shadow.rotation.z = body.rotation.y;
      r.shadow.scale.set(1 - 0.27 * prone, 1 + 1.51 * prone, 1);
      r.shadow.material.opacity = (0.74 + 0.2 * prone) / (1 + Math.max(0, body.position.y) * 2.1);
      for (const { spot, bone } of r.contact) {
        sole.set(0, -0.065, 0.05).applyMatrix4(bone.matrixWorld);
        spot.visible = r.shadow.visible && sole.y < 0.235;
        if (!spot.visible) continue;
        spot.position.set(sole.x, 0.015, sole.z);
        const softness = T.MathUtils.smoothstep(sole.y, 0, 0.235);
        spot.material.opacity = 0.94 * (1 - softness);
        spot.scale.set(0.31 + softness * 0.24, 0.44 + softness * 0.22, 1);
        spot.rotation.z = body.rotation.y;
      }
    }
    drawLimbo(b, time, dt, sub, reset, portrait || phantom || privateView || b.finale);
    lastExtra = extraPose;
    // Keep input, hit detection and rollback on the real roster. Frame
    // the reflection in the caster's slot so his movement stays private.
    const cameraView = concealed
      ? Object.assign(Object.create(b), {
          p: b.p.map((f) => (f === itachi ? mirror.copy : f)),
          axis: mirror.axis,
          moveAxis: mirror.target.steering || mirror.axis,
          settle: 0,
        })
      : b;
    if (b.finale) finaleCamera(b.finale);
    else direct(cameraView, rigs, time, dt, reset, portrait);
    fadeLimbo(b);
    for (const f of b.p) {
      const r = rigs[f.id];
      if (!r.root.visible) continue;
      const rival =
        mirror && f === mirror.target ? rigs.mirror : rigs[(f === b.p[0] ? b.p[1] : b.p[0]).id];
      // Evaluate both heads first. Looking up last frame's target on one
      // side introduces a very visible delay during a fast cross-up.
      const closeup = portrait || b.finale?.age < 12 || (b.intro && b.kind !== 2 && b.round === 1 && time < 58);
      const catchBlade = b.victory && !f.id && time - b.arrived < 23;
      if (catchBlade) r.kunai.getWorldPosition(sight);
      else if (closeup) sight.copy(camera.position);
      else if (b.solo) sight.copy(rival.root.position).y += 1.6;
      else rival.bones.head.getWorldPosition(sight);
      r.head.lookAtPoint(sight, dt, reset, closeup && !catchBlade ? 0.7 : 1);
    }
    if (mirror) {
      rigs[mirror.target.id].bones.head.getWorldPosition(sight);
      rigs.mirror.head.lookAtPoint(sight, dt, reset, 1);
    }
    drawTimeEchoes(b, sub, reset, portrait || phantom || privateView || b.solo || b.finale);
    animateWorld(time / 60, portrait, b, captive, privateView);
    fx.update(b, time, action);
    lighting.update(b, time, rigs, fx.spark);
    if (!portrait && b.planetAge != null) {
      planetFilm ??= window.makePlanetFilm(scene, rigs);
      return planetFilm(compose, b, time, b.planetAge + sub);
    }
    compose(scene, camera, b, rigs, time, portrait);
    if (!portrait) fx.overlay(b, time);
  }
  const lineupView = { lineup: true, portrait: true, fx: [], p: [] };
  const choices = [{}, {}];
  function lineup(left, right, time, lockedLeft = false, lockedRight = false, spread = 0) {
    if (!renderer && !unable) build();
    if (unable) return;
    renderer.domElement.hidden = true;
    const reset = previous !== lineupView.p || time < lastFrame;
    const dt = reset ? 1 : clamp(time - lastFrame, 0, 5);
    previous = lineupView.p;
    lastFrame = time;
    gateSlice(null);
    if (left == null && right == null) return;
    for (const rig of rigs) hideRig(rig);
    rigs[3].doubleRim.value = 0;
    for (const [mesh, normal] of rigs[3].edges) mesh.material = normal;
    lineupView.time = Math.floor(time);
    // The name plates and small portraits use a 1280x720 coordinate system.
    // Frame from the head joint so different heights and poses agree on
    // the same eye line without changing the rig or its authored scale.
    for (let i = 0; i < 2; i++) {
      const id = i ? right : left;
      const entry = choices[i];
      const changed = reset || entry.id !== id;
      entry.id = id;
      if (id == null) {
        lineupView.p[i] = preview[left ?? right].p[0];
        continue;
      }
      const b = preview[id];
      const f = b.p[0],
        r = rigs[id],
        body = r.root;
      lineupView.p[i] = f;
      const side = i ? -1 : 1;
      const locked = i ? lockedRight : lockedLeft;
      if (changed) entry.arrived = time;
      if (changed || entry.locked !== locked) b.arrived = time;
      entry.locked = locked;
      const enter = Math.max(0, 1 - (time - entry.arrived) / 18) ** 3;
      b.time = f.t = lineupView.time;
      b.victory = f.victory = locked;
      body.visible = true;
      body.position.set(0, 0, 0);
      b.lineupSide = side;
      poseFighter(r, f, b, time, dt, changed);
      b.lineupSide = 0;
      r.head.emote?.(f, time, b);
      const scale = [765, 550, 812, 840, 820, 768][id];
      const base = [0.27, -0.09, -0.08, -0.06, 0.12, 0.14][id];
      const turn = T.MathUtils.smoothstep(time - b.arrived, 0, 20);
      const offset = locked ? 1 - turn : changed || entry.arrived === b.arrived ? 1 : turn;
      const drift = Math.sin(time * 0.023 + id * 3.71);
      body.rotation.y = side * (0.37 + 0.036 * drift + 0.35 * enter) - base * offset;
      r.head.getWorldPosition(sight);
      const eyeline = [193, 255, 176, 165, 184, 187][id];
      body.position.set(
        (-side * (230 + spread + 119 * enter) + 5 * drift) / scale - sight.x,
        lineupCamera.position.y + (360 - eyeline + 4 * Math.sin(time * 0.03 + id)) / scale - sight.y,
        lineupCamera.position.z - (360 * lineupCamera.projectionMatrix.elements[5]) / scale - sight.z,
      );
      body.updateMatrixWorld(true);
      sight.set(side * 1.2, 1.67, lineupCamera.position.z);
      r.head.lookAtPoint(sight, dt, changed, 0.75);
    }
    const bg = scene.background;
    const intensity = fx.spark.intensity;
    fx.spark.intensity = 0;
    scene.background = null;
    try {
      lighting.update(lineupView, time, rigs, fx.spark);
      compose(scene, lineupCamera, lineupView, rigs, time, true);
      c.drawImage(renderer.domElement, 0, 0, 1280, 720);
    } finally {
      scene.background = bg;
      fx.spark.intensity = intensity;
    }
  }
  return {
    draw,
    lineup,
    portrait(id, time, victory = false) {
      if (!renderer && !unable) build();
      if (unable) return;
      const b = preview[id];
      if (b.victory !== victory) previous = null;
      b.victory = b.p[0].victory = victory;
      b.time = Math.floor(time);
      b.p[0].t = b.time;
      if (previous !== b.p) b.arrived = time;
      b.entrance = 1 - T.MathUtils.smoothstep(time - b.arrived, 0, 18);
      draw(b, time - b.time, true);
      // The sparkle lives on a point along the actual prop. Even on a
      // camera move it can never drift over the fingers or off the blade.
      const cycle = (time - b.arrived + (victory ? 154 - [18, 29, 0, 9, 12, 24][id] : 6)) % 154;
      if (cycle < 37) {
        const rig = rigs[id];
        const u = cycle / 37;
        const strength = Math.sin(Math.PI * u) ** 3;
        const prop = rig.kunai || rig.staff || rig.sword;
        const y =
          id === 1
            ? 0.987
            : id === 2
              ? 0.16 + 0.62 * u
              : id === 3
                ? 0.07 + 0.12 * u
                : 0.099 + 0.19 * u;
        if (id === 5)
          shine.set(0.035, 0.007, 0.104).applyMatrix4(rig.head.matrixWorld).project(camera);
        else if (id === 4)
          shine.set(-0.044, 0.005, 0.112).applyMatrix4(rig.head.matrixWorld).project(camera);
        else if (id === 3)
          shine.set(-0.037, -0.011, 0.085).applyMatrix4(rig.head.matrixWorld).project(camera);
        else shine.set(0, y, 0).applyMatrix4(prop.matrixWorld).project(camera);
        const x = 640 * (1 + shine.x),
          row = 360 * (1 - shine.y);
        c.save();
        c.translate(x, row);
        if (id >= 3) c.scale(0.57, 0.57);
        c.rotate(-0.32 + 0.24 * u);
        glow(0, 0, 88, colors[id], strength * 0.44);
        glow(0, 0, 88, '#e4faff', strength * 0.71, 10);
        c.globalAlpha = strength;
        ribbon(-59, 0, 0, 118, 2.6, '#fffdf5');
        ribbon(0, -24, Math.PI / 2, 48, 2.1, '#fffef1');
        c.restore();
      }
    },
    hide() {
      if (renderer) renderer.domElement.hidden = true;
    },
    strafeSign(b, guard, seat) {
      // Rollback can restore a solo frame before the next draw. Match the
      // locked camera even then, for both keyboards and either online seat.
      const solo = b.p.find((f) => f.riftAxis);
      if (solo) {
        const local = b.p[b.kind === 3 ? (b.localSeat ?? 0) : (seat ?? 0)];
        return local === solo ? solo.riftAxis.face : -solo.riftAxis.face;
      }
      const current = seat ? direct?.secondSign : direct?.strafeSign;
      return strafeSign(b, guard, previous === b.p ? current : 1);
    },
    get view() {
      return { camera, renderer, rigs, scene };
    },
  };
})();
// Draw after the world and its projected light, before any combat HUD.
function finaleInk(shot, sub) {
  const t = shot.age + sub;
  const ramp = (lo, hi) => THREE.MathUtils.smoothstep(t, lo, hi);
  const strike = ramp(11, 22) * (1 - ramp(22, 33));
  const vignette = c.createRadialGradient(640, 335, 128, 640, 335, 745);
  vignette.addColorStop(0, '#08091700');
  vignette.addColorStop(1, '#030416c0');
  c.save();
  c.fillStyle = vignette;
  c.fillRect(0, 0, 1280, 720);
  if (strike > 0) {
    c.save();
    c.translate(640, 337);
    c.scale(1.66, 1);
    // Thin tapered lines stay pinned to the outside of the frame.
    for (let i = 0; i < 66; i++) {
      const angle = i * 2.39996 + shot.attacker;
      const inner = 440 - strike * (145 + 98 * Math.sin(i * 37 + t * 0.24));
      c.save();
      c.rotate(angle);
      c.beginPath();
      c.moveTo(inner, 0);
      c.lineTo(560, -1.2 - i % 7);
      c.lineTo(565, 0.8 + i % 3);
      c.closePath();
      c.globalAlpha = strike * (0.17 + 0.055 * (i % 4));
      c.fillStyle = i % 3 ? '#fffdf4' : '#121027';
      c.fill();
      c.restore();
    }
    c.restore();
  }
  const white = 0.14 * Math.max(0, 1 - Math.abs(t - 22) / 1.8) + 0.62 * ramp(40, 44);
  if (white > 0) {
    c.globalAlpha = white;
    c.fillStyle = '#fffaf0';
    c.fillRect(0, 0, 1280, 720);
    c.globalAlpha = 1;
  }
  const bar = Math.ceil(43 * ramp(-3, 4) * (1 - ramp(38, 44)));
  c.fillStyle = '#050610';
  c.fillRect(0, 0, 1280, bar);
  c.fillRect(0, 720 - bar, 1280, bar);
  c.restore();
}
function arena(b, sub = 0, clean = false) {
  // Keep the attacker's charge pose, effects and timing even when the
  // local player watches from behind Itachi instead of the close-up.
  const view = battleView(b);
  Stage.draw(view, sub, false, b);
  if (b.finale) return finaleInk(b.finale, sub);
  if (clean || b.planetAge != null) return;
  if (b.film) {
    rect(0, 0, 1280, 38, '#040614');
    rect(0, 682, 1280, 38, '#040614');
    return;
  }
  if (view.impactSide) return;
  const seat = openingSeat(b);
  if (seat >= 0) {
    const f = b.p[seat],
      u = (b.time + sub) / ENTRANCE_TICKS - seat;
    const x = seat ? 68 : 1212;
    const bars = seat ? 39 * THREE.MathUtils.smoothstep(1 - u, 0, 0.21) : 39;
    rect(0, 0, 1280, bars, black);
    rect(0, 720 - bars, 1280, bars, black);
    c.save();
    c.globalAlpha = clamp(Math.min(u * 5, (1 - u) * 8), 0, 1);
    c.translate(x + (seat ? -1 : 1) * (1 - u) ** 3 * 129, 557);
    c.rotate(-0.056);
    const start = seat ? -108 : -387;
    brush(start, -41, 495, 84, '#080c20ed', 7);
    brush(start, 44, 489, 6, colors[f.id], 11);
    txt(names[f.id], 0, -4, 58, paper, seat ? 'left' : 'right', brushTitle, 5);
    c.restore();
    return;
  }
  if (!view.cut) drawDuelHUD(view);
  if (b.cut) {
    const namesByMove = {
      super: [
        'Rasengan',
        'Divine Light',
        'Chidori',
        'Amaterasu',
        'Vortex Fireball',
        'Majestic Destroyer Flame',
      ],
      barrage: [
        'Yellow Flash',
        'Pillar of Light',
        'Rinnegan Barrage',
        'Tsukuyomi',
        null,
        b.sixPaths ? 'Susanoo Cleave' : 'Limbo Assault',
      ],
      nova: [
        'Rasengan Drop',
        'Temporal Do-Over',
        'Genjutsu',
        'Susanoo',
        'Forest Eruption',
        b.sixPaths ? 'Triple Heavenfall' : 'Heavenfall',
      ],
      absorb: [null, null, null, null, 'Kamui Absorption'],
      susanoo: [null, null, 'Susanoo'],
      kirin: [null, null, 'Kirin'],
    };
    const f = b.action;
    c.save();
    c.globalAlpha = clamp(Math.min((38 - b.cut + sub) / 6, (b.cut - sub) / 6), 0, 1);
    c.translate(70 - 54 * (1 - c.globalAlpha), 590);
    c.rotate(-0.037);
    const title = namesByMove[f.mode][f.id];
    c.font = '40px ' + brushTitle;
    const length = Math.max(410, c.measureText(title).width + 92);
    brush(
      -98,
      -28,
      length + 84,
      70,
      shade(0, 0, length, 0, ['#07102aef', '#061127da', '#06112700']),
    );
    brush(-92, 42, length, 4, colors[f.id]);
    txt(title, 0, 5, 40, paper, 'left', brushTitle, 7, 0.04);
    c.restore();
  }
  roundCall(b, sub);
}
