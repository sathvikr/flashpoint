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
const Stage = (() => {
  const T = THREE,
    unit = 1 / 143;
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
    unable = false;

  const sole = new T.Vector3();
  let lastExtra = null;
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
  let lighting, compose;
  function build() {
    const canvas = document.createElement('canvas');
    canvas.id = 'arena';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.hidden = true;
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        stencil: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      unable = true;
      return;
    }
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
    compose = makeComposite(renderer, matte);
    animateWorld = makeWorld3D(scene);
    // Slot four is the private walking pose or a scripted combo clone.
    // It never participates in targeting or ownership of combat effects.
    rigs = [0, 1, 2, 3, 3].map((id, slot) => {
      const model = makeFighter3D(id);
      model.head = makeHead3D(id);
      model.bones.head.add(model.head);
      model.root.name = names[id];
      model.root.scale.setScalar(id === 1 ? 1.08 : 1);
      scene.add(model.root);
      if (slot === 3) {
        model.edges = [];
        const ink = new T.MeshBasicMaterial({ color: 0xe84665, side: T.BackSide });
        model.root.traverse((mesh) => {
          if (mesh.name === 'ink edge') model.edges.push([mesh, mesh.material, ink]);
        });
      }
      lighting.dress(model, id);
      shadows(model);
      return model;
    });
    direct = makeDirector(camera);
    fx = makeEffects3D(scene, camera, rigs);
    preview = [0, 1, 2, 3].map((id) => {
      const b = new Battle(2, id, 1, true);
      b.portrait = true;
      b.intro = 0;
      return b;
    });
  }
  function draw(b, sub = 0, portrait = false, action = b) {
    if (!renderer && !unable) build();
    if (unable) {
      rect(0, 0, 1280, 720, black);
      txt('Enable WebGL and hardware acceleration to play.', 640, 362, 30, paper, 'center', plain);
      return;
    }
    const time = b.time + sub;
    const reset = previous !== b.p || time + 1 < lastFrame;
    const dt = reset ? 1 : clamp(time - lastFrame, 0, 5);
    lastFrame = time;
    previous = b.p;
    c.clearRect(0, 0, 1280, 720);
    renderer.domElement.hidden = false;
    for (const rig of rigs) {
      rig.root.visible = rig.shadow.visible = false;
      for (const { spot } of rig.contact) spot.visible = false;
    }
    const captive = captiveView(b);
    const privateView = captive && b.kind !== 1 && !b.film;
    const itachi = b.p.find((f) => f.id === 3);
    const truth = itachi?.veil && b.showTruth(itachi) && !b.cut && !privateView;
    const clone =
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
    for (const [mesh, normal, falseInk] of rigs[3].edges) mesh.material = truth ? falseInk : normal;
    for (let slot = 0; slot < (extra ? 3 : 2); slot++) {
      const f = slot === 2 ? extra : b.p[slot];
      const r = rigs[slot === 2 ? 4 : f.id],
        body = r.root;
      body.visible =
        !f.hidden &&
        !f.flashStep &&
        (!b.cut || f === b.action) &&
        (!portrait || f === b.p[0]) &&
        (!privateView || f === captive) &&
        !f.flight &&
        !(f.mode === 'reform' && f.t < 6);
      r.reflection.value = privateView ? 1 + time * 0.13 : 0;
      if (
        truth &&
        f === itachi &&
        Math.hypot(f.x - extra.x, f.z - extra.z, f.y - extra.y) < 24 &&
        !f.stun
      )
        body.visible = false;
      r.shadow.visible = body.visible;
      // The private actor's last step must not replay each frame of hit-stop.
      const fraction = f === itachi?.veil && (action.cut || action.stop) ? 1 : sub;
      const blend = (u, v) => unit * lerp(u ?? v, v, fraction);
      body.position.set(blend(f.lastX, f.x), blend(f.lastY, f.y), blend(f.lastZ, f.z));
      if (slot === 2 && clone) {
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
      const pose = f.id !== 1 && b.rewind && !b.cut ? b.rewind.pose : f;
      // On reveal the public rig may still be facing a hit on the far
      // side of the stage. Start from the private pose, never the decoy's recoil.
      const revealed = f === itachi && lastExtra === 'guard' && !itachi.veil;
      poseFighter(
        r,
        pose,
        action,
        time,
        dt,
        reset || revealed || (slot === 2 && extraPose !== lastExtra),
      );
      r.head.emote?.(pose, time, action);
      r.shadow.position.set(body.position.x, 0.012, body.position.z);
      r.shadow.material.opacity = 0.74 / (1 + body.position.y * 2.1);
      for (const { spot, bone } of r.contact) {
        sole.set(0, -0.065, 0.05).applyMatrix4(bone.matrixWorld);
        spot.visible = body.visible && sole.y < 0.235;
        if (!spot.visible) continue;
        spot.position.set(sole.x, 0.015, sole.z);
        const softness = T.MathUtils.smoothstep(sole.y, 0, 0.235);
        spot.material.opacity = 0.94 * (1 - softness);
        spot.scale.set(0.31 + softness * 0.24, 0.44 + softness * 0.22, 1);
        spot.rotation.z = -body.rotation.y;
      }
    }
    lastExtra = extraPose;
    direct(b, rigs, time, dt, reset, portrait);
    lighting.update(b, time, rigs);
    animateWorld(time / 60, portrait, b, captive, privateView);
    fx.update(b, time, action);
    compose(scene, camera, b, rigs, time, portrait);
    if (!portrait) fx.overlay(b, time);
  }
  return {
    draw,
    portrait(id, time) {
      if (!renderer && !unable) build();
      if (unable) return;
      const b = preview[id];
      b.time = Math.floor(time);
      b.p[0].t = b.time;
      draw(b, time - b.time, true);
    },
    hide() {
      if (renderer) renderer.domElement.hidden = true;
    },
    strafeSign(b, guard) {
      return strafeSign(b, guard, previous === b.p ? direct?.strafeSign : 1);
    },
    get view() {
      return { camera, renderer, rigs, scene };
    },
  };
})();
function arena(b, sub = 0) {
  // Keep the attacker's charge pose, effects and timing even when the
  // local player watches from behind Itachi instead of the close-up.
  const view = battleView(b);
  Stage.draw(view, sub, false, b);
  if (b.film) {
    rect(0, 0, 1280, 38, '#040614');
    rect(0, 682, 1280, 38, '#040614');
    return;
  }
  if (view.impactSide) return;
  if (!view.cut) drawDuelHUD(view);
  if (b.cut) {
    const namesByMove = {
      super: ['Rasengan', 'Divine Light', 'Chidori', 'Amaterasu'],
      barrage: ['Yellow Flash', 'Pillar of Light', 'Rinnegan Barrage', 'Tsukuyomi'],
      nova: ['Rasengan Drop', 'Temporal Do-Over', 'Genjutsu', 'Susanoo'],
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
  roundCall(b);
}
