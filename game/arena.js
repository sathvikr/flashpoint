'use strict';
// The GL surface is composited by the browser under the transparent HUD.
// This avoids a GPU readback and a full canvas copy on each gameplay frame.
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
    ink.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        [
          'vec4 sk = modelMatrix * vec4(transformed,1.0);',
          'sk.xz += sk.y*vec2(.41,-.45); sk.y=.009;',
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
    rigs = [0, 1, 2].map((id) => {
      const model = makeFighter3D(id);
      model.head = makeHead3D(id);
      model.bones.head.add(model.head);
      model.root.name = names[id];
      model.root.scale.setScalar(id === 1 ? 1.08 : 1);
      scene.add(model.root);
      lighting.dress(model, id);
      shadows(model);
      return model;
    });
    direct = makeDirector(camera);
    fx = makeEffects3D(scene, camera, rigs);
    preview = [0, 1, 2].map((id) => {
      const b = new Battle(2, id, 1, true);
      b.portrait = true;
      b.intro = 0;
      return b;
    });
  }
  function draw(b, sub = 0, portrait = false) {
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
    for (const f of b.p) {
      const r = rigs[f.id],
        body = r.root;
      body.visible =
        !f.hidden && !f.flashStep && (!b.cut || f === b.action) && (!portrait || f === b.p[0]);
      r.shadow.visible = body.visible;
      const blend = (u, v) => unit * lerp(u ?? v, v, sub);
      body.position.set(blend(f.lastX, f.x), blend(f.lastY, f.y), blend(f.lastZ, f.z));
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
      poseFighter(r, pose, b, time, dt, reset);
      r.head.emote?.(pose, time, b);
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
    direct(b, rigs, time, dt, reset, portrait);
    lighting.update(b, time, rigs);
    animateWorld(time / 60, portrait, b);
    fx.update(b, time);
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
    get view() {
      return { camera, renderer, rigs, scene };
    },
  };
})();
function arena(b, sub = 0) {
  Stage.draw(b, sub);
  if (b.film) {
    rect(0, 0, 1280, 38, '#040614');
    rect(0, 682, 1280, 38, '#040614');
    return;
  }
  if (b.impactSide) return;
  if (!b.cut) drawDuelHUD(b);
  else {
    const namesByMove = {
      super: ['Rasengan', 'Divine Light', 'Chidori'],
      barrage: ['Yellow Flash', 'Pillar of Light', 'Rinnegan Barrage'],
      nova: ['Rasengan Drop', 'Temporal Do-Over', 'Genjutsu'],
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
