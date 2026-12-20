'use strict';
// Fighter lighting is separate from the painted scenery. The same joint
// transforms feed the colour pass, the sun map and the shadows on the ground.
window.makeCelLighting = (renderer, scene, matte) => {
  const T = THREE;
  const flash = { value: new T.Vector4() },
    sphere = { value: new T.Vector4() },
    tint = { value: new T.Color() },
    pillar = { value: new T.Vector4() },
    spirit = { value: new T.Vector4() },
    staff = { value: new T.Vector4() };
  const origin = new T.Vector3(),
    sun = new T.DirectionalLight(0xfffaf2, 2.05);
  const daylight = new T.Vector3(-0.41, 1, 0.45).normalize();
  const lit = new WeakSet();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.004;
  sun.shadow.bias = -0.00022;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = 38;
  scene.add(new T.HemisphereLight(0xffffff, 0xc7dfff, 1.65), sun, sun.target);

  const shading = `
    vec3 L = directionalLights[0].direction;
    vec3 base = diffuseColor.rgb;
    vec3 eye = normalize(vViewPosition);
    float grazing = 1. - abs(dot(eye, normal));
    float key = dot(normal, normalize(.76*L+vec3(-.24,.11,.48)));
    float shadow = getShadowMask();
    float band = smoothstep(-.055,.017,key);
    float core = smoothstep(.68,.78,key);
    vec3 shade = vec3(.385,.45,.596);
    vec3 sunlit = vec3(.942,.976,.995);
    float rim = smoothstep(.665,.788,grazing)*smoothstep(-.26,.63,normal.y-.38*normal.x);
    float paper = smoothstep(.46,.8,min(base.r,base.g));
    float litSide = smoothstep(.10,.78,shadow);
    // A face receives a drawn shadow along the temple, never the triangulated
    // shadow of an eye socket. The line travels with the light in head space.
    #ifdef PAINT_FACE
      vec3 p = restPoint*1000.;
      float u = p.x*smoothstep(-.17,.17,faceLight.x)*2.-p.x;
      float split = (1.-faceLight.z)*36.-81.-min(9.,.29*(p.y+14.));
      split += 9.*smoothstep(-46.,-22.,p.y)*(1.-smoothstep(-21.,3.,p.y));
      #ifndef ANGEL_FACE
        // Follow the cheekbone to the jaw. Bend the terminator at the
        // chin instead of lighting the full width of each horizontal ring.
        split = -67. + (1.-faceLight.z)*12. + max(0.,-p.y-18.)*.35;
        split += max(0.,-p.y-76.)*.58;
      #endif
      float skin = smoothstep(split-1.,split+1.,u);
      #ifdef ANGEL_FACE
        skin = mix(band,skin,smoothstep(12.,47.,p.z));
        band = mix(skin,1.,.15);
        shade=vec3(.54,.62,.834);
      #else
        band = mix(band,skin,smoothstep(-40.,10.,p.z));
        shade=vec3(.47,.25,.323);
        rim=0.;
      #endif
      litSide = 1.;
      core=0.;
      rim*=.41;
    #elif defined(PAINT_HAIR)
      shade = vec3(.83,.77,.58);
      #ifdef ANGEL_HAIR
        shade = vec3(.566,.635,.805);
      #endif
      litSide=mix(.82,1.,litSide);
      core*=.32;
      rim*=.51;
    #elif defined(PAINT_CLOAK)
      // The reverse of a fold has a cool lining in reflected skylight.
      if (!gl_FrontFacing) {
        base *= mix(vec3(.74,.73,.84),vec3(.46,.48,.66),paper);
        rim *= .25;
      }
    #endif
    #ifdef LEAF_HAIR
      // A single light boundary in head space crosses the entire crown.
      // Use the cross-section of the fringe for the low locks. They
      // keep a light-facing strip all the way to the tip, even in profile.
      vec3 cap=restPoint-vec3(0.,.036,-.012);
      cap.y *= mix(.025,.47,smoothstep(.0,.09,restPoint.y));
      vec3 toSun = normalize(.85*viewer+faceLight*.59+vec3(-.47,0.,.02));
      float boundary=dot(normalize(cap),toSun);
      // The three cuts in the shadow follow the individual locks.
      // Specify them in local millimetres so the paint wraps over the
      // temple. Return to the volume light when it turns out of view.
      vec3 lock=restPoint*1000.;
      float y=lock.y;
      float limit=60. + max(0.,-y)*.4;
      limit+=2.*(1.-smoothstep(-36.,-10.,y));
      limit+=clamp((y+12.)/82.,0.,1.)*10.;
      limit+=clamp((y-70.)/10.,0.,1.)*23.;
      limit-=clamp((y-80.)/19.,0.,1.)*46.;
      limit+=clamp((y-99.)/26.,0.,1.)*65.;
      limit-=clamp((y-125.)/11.,0.,1.)*81.;
      limit+=clamp((y-136.)/52.,0.,1.)*24.;
      float facing=smoothstep(.67,.94,viewer.z)*smoothstep(-.05,.27,-faceLight.x);
      float temple=min((limit-lock.x)*.025,(lock.z-8.)*.027);
      // The lit front of the forelock crosses the dark side panel.
      float tip=min((lock.z-64.)*.043,(-20.-y+2.5*(lock.z-77.)+.58*(lock.x-93.))*.026);
      temple=max(temple,tip);
      float weight=facing*smoothstep(5.,31.,lock.x)*(1.-smoothstep(171.,197.,y));
      boundary=mix(boundary,temple,weight);
      float aa=clamp(.58*fwidth(boundary),.009,.13);
      band=smoothstep(-aa,aa,boundary);
      shade=vec3(.192,.155,.149);
      sunlit=vec3(1.);
      litSide=1.;
      rim=0.;
      core=0.;
    #endif
    #if defined(USE_COLOR) && !defined(PAINT_HAIR)
      // The rig batches hands and cloth. Use the skin swatch to keep
      // the knuckle planes the same warm colour as the face.
      if (vColor.r>.95 && vColor.g>.49 && vColor.g<.64 && vColor.b>.31 && vColor.b<.44) {
        band=smoothstep(.09,.14,dot(normal,normalize(L+vec3(-.88,-.135,.86))));
        litSide=mix(.56,1.,litSide);
        shade=vec3(.46,.21,.253);
        rim*=.16;
        base*=vec3(1.,.979,1.08);
      }
    #endif
    #ifdef UCHIHA
      // Keep the charcoal silhouette in broad flat masses. A travelling
      // break in the shadow follows the temple and the swept fringe.
      rim = 0.;
      core = 0.;
      #ifdef PAINT_HAIR
        vec3 p = restPoint*1000.;
        vec3 dome = normalize((p - vec3(0.,44.,-6.))*vec3(1.,.76,.87));
        vec3 light = normalize(faceLight*.46 + viewer*.18 + vec3(-.14,.47,.08));
        float root = dot(dome,light);
        float cant = .08*min(0.,key);
        float outline = .04+cant+root+.42*smoothstep(51.,104.,p.z);
        float aa = clamp(.54*fwidth(outline), .01, .14);
        band = smoothstep(-aa,aa,outline);
        shade = vec3(.16,.18,.37);
        sunlit = vec3(1.);
        litSide=1.;
      #elif defined(PAINT_FACE)
        shade = vec3(.49,.285,.326);
        sunlit = vec3(1.);
      #else
        float threshold = .17;
        float halfWidth = clamp(.4*fwidth(key),.012,.065);
        band = smoothstep(threshold-halfWidth,threshold+halfWidth,key);
        litSide = smoothstep(.29,.65,shadow);
        shade = vec3(.22,.31,.424);
        sunlit = vec3(1.);
        if (vColor.r>.96 && vColor.g>.61 && vColor.g<.79 && vColor.b<.72) {
          shade=vec3(.52,.31,.354);
        }
      #endif
    #endif
    float level = band * (.19+.81*litSide);
    vec3 paint = base * mix(shade,sunlit,level);
    paint += (.035+.02*paper)*base*core*litSide;
    paint += vec3(.006,.008,.016)*(1.-level)*smoothstep(.01,.13,max(base.b,base.r));
    paint += vec3(1.,.87,.68)*rim*(.06+.15*max(0.,dot(L,normal)));
    // Local gold and blue light travel with the actual warp and hand joints.
    vec3 exitRay=(viewMatrix*vec4(warpLight.xyz,1.)).xyz+vViewPosition;
    float exitWeight=warpLight.w/(1.+2.75*dot(exitRay,exitRay));
    float edge=smoothstep(.38,.74,grazing);
    paint+=vec3(1.,.56,.026)*exitWeight*(.05+.43*edge+.27*max(0.,dot(normal,normalize(exitRay))));
    vec3 nearRay=(viewMatrix*vec4(orbLight.xyz,1.)).xyz+vViewPosition;
    float reach=orbLight.w/(1.+9.*dot(nearRay,nearRay));
    float side=dot(normal,normalize(nearRay));
    paint+=orbTint*reach*(.021+.4*edge+.54*smoothstep(.14,.33,side))*(.5+.7*base);
    if (pillarLight.w > 0.) {
      vec3 ray = (viewMatrix*vec4(pillarLight.xyz,1.)).xyz+vViewPosition;
      float halo = pillarLight.w/(1.+.78*dot(ray,ray));
      float beam = smoothstep(.14,.58,dot(normal,normalize(ray)));
      paint += vec3(.28,.69,1.)*halo*(.07+.52*edge+beam*.63)*(.43+base);
    }
    if (staffLight.w > 0.) {
      vec3 ray = (viewMatrix*vec4(staffLight.xyz,1.)).xyz+vViewPosition;
      float glow = staffLight.w/(1.+3.7*dot(ray,ray));
      paint += vec3(.32,.83,1.)*glow*(.05+.42*edge+.44*max(0.,dot(normal,normalize(ray))));
    }
    #ifdef ANGEL_RIM
      // A narrow silver edge moves against a blue falloff. Shift the
      // highlight towards mint as the rewind washes from feet to hair.
      float glow = smoothstep(.51,.77,grazing);
      float silver = smoothstep(.73,.84,grazing);
      float sweep = max(0.,1.-abs(dot(vViewPosition,viewMatrix[1].xyz)-cameraPosition.y+spiritLight.z)*2.1);
      float intensity = spiritLight.x + sweep*sweep*spiritLight.y;
      paint += mix(vec3(.084,.46,.98),vec3(.12,1.,.56),spiritLight.w)*intensity*(.035+.48*glow);
      paint += vec3(.87,.97,1.)*intensity*silver*.63;
    #endif
    #ifdef PAINT_FACE
      // Keep the eyes and expression readable through a charging aura.
      paint = mix(paint,base*mix(shade,sunlit,level),.38);
    #endif
    outgoingLight = paint;
    #include <opaque_fragment>
    // Retain a coverage matte for the compositor, including MSAA samples.
    gl_FragColor.a = coverage;
    #ifdef LEAF_HAIR
      gl_FragColor.a=mix(.32,1.,coverage);
    #endif
  `;
  function dress(model, id) {
    model.root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const mat = mesh.material;
      if (!mat?.isMeshToonMaterial) {
        mesh.castShadow = false;
        if (mat?.isMeshBasicMaterial && !lit.has(mat) && !mat.transparent) {
          lit.add(mat);
          mat.onBeforeCompile = (s) => {
            s.uniforms.coverage = matte;
            s.fragmentShader =
              'uniform float coverage;\n' +
              s.fragmentShader.replace(
                '#include <opaque_fragment>',
                '#include <opaque_fragment>\n gl_FragColor.a=coverage;',
              );
          };
        }
        return;
      }
      mesh.castShadow = mesh.receiveShadow = true;
      if (lit.has(mat)) return;
      lit.add(mat);
      mat.shadowSide = T.DoubleSide;
      const face = mesh.name === 'Face';
      const hair = mat.name === 'Hair';
      if (id === 2) mat.defines.UCHIHA = 1;
      if (id === 1) mat.defines.ANGEL_RIM = 1;
      if (face && id === 1) mat.defines.ANGEL_FACE = 1;
      if (face) mat.defines.PAINT_FACE = 1;
      if (hair) mat.defines.PAINT_HAIR = 1;
      if (hair && id === 1) mat.defines.ANGEL_HAIR = 1;
      if (hair && !id) mat.defines.LEAF_HAIR = 1;
      const useLocal = face || (hair && id !== 1);
      if (mat.side === T.DoubleSide) mat.defines.PAINT_CLOAK = 1;
      mat.onBeforeCompile = (s) => {
        s.uniforms.coverage = matte;
        s.uniforms.warpLight = flash;
        s.uniforms.orbLight = sphere;
        s.uniforms.orbTint = tint;
        s.uniforms.spiritLight = spirit;
        s.uniforms.pillarLight = pillar;
        s.uniforms.staffLight = staff;
        const local = 'varying vec3 restPoint, faceLight,viewer;\n';
        if (useLocal)
          s.vertexShader =
            local +
            s.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nrestPoint=position;viewer=normalize(vec3(0.,0.,1.)*mat3(modelViewMatrix));faceLight=normalize(vec3(-.41,1.,.45)*mat3(modelMatrix));',
            );
        s.fragmentShader =
          (useLocal ? local : '') +
          'uniform float coverage; uniform vec4 warpLight,orbLight,spiritLight,pillarLight,staffLight; uniform vec3 orbTint;\n' +
          s.fragmentShader
            .replace(
              '#include <shadowmap_pars_fragment>',
              '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>',
            )
            .replace('#include <opaque_fragment>', shading);
      };
    });
  }
  function update(b, time, rigs) {
    const left = rigs[b.p[0].id].root,
      right = rigs[b.p[1].id].root;
    // Track the pair with a square light frustum. Quantise extents to avoid
    // swimming shadows while the camera orbits stationary actors.
    let radius = 1.65;
    if (left.visible && right.visible) {
      origin.copy(left.position).lerp(right.position, 0.5);
      radius += Math.ceil(left.position.distanceTo(right.position) * 2) * 0.25;
    } else origin.copy(left.visible ? left.position : right.position);
    origin.y += 1.06;
    sun.target.position.copy(origin);
    sun.position.copy(origin).addScaledVector(daylight, 19);
    const cam = sun.shadow.camera;
    if (cam.right !== radius) {
      cam.left = cam.bottom = -radius;
      cam.right = cam.top = radius;
      cam.updateProjectionMatrix();
      sun.shadow.normalBias = 0.0025 + 0.0008 * radius;
    }
    flash.value.w = sphere.value.w = pillar.value.w = staff.value.w = 0;
    spirit.value.set(0, 0, 0, 0);
    const angel = b.p.find((f) => f.id === 1);
    if (angel && rigs[1].root.visible) {
      const m = angel.mode,
        t = angel.t + (b.cut || b.stop ? 0 : time - b.time);
      const smooth = T.MathUtils.smoothstep;
      const surge = angel.dodge ? smooth(angel.dodge, 0, 7) : 0;
      const guard = m === 'guard' ? 0.42 + 0.07 * Math.sin(time * 0.13) : 0;
      const barrier = angel.barrier ? 0.21 * smooth(angel.barrier, 0, 18) : 0;
      const charge = b.cut ? smooth(38 - b.cut, 0, 26) : 1;
      const rewind = m === 'nova' ? charge * (1 - smooth(t, 18, 34)) : 0;
      const casting = m === 'barrage' ? charge * (1 - smooth(t, 39, 60)) : 0;
      let pulse = 0;
      if (casting && !b.cut && angel.focusPoint) {
        for (const tick of pillarHits)
          pulse += smooth(t, tick - 3, tick) * (1 - smooth(t, tick, tick + 6));
        const mark = angel.focusPoint;
        pillar.value.set(mark.x / 143, 1.69, mark.z / 143, (0.29 + 1.4 * pulse) * casting);
      }
      spirit.value.set(
        Math.max(guard, barrier, 0.38 * casting, 0.35 * rewind) + 0.93 * surge + 0.21 * pulse,
        rewind * 1.1,
        rigs[1].root.position.y + 2.55 * smooth(t, 0, 27),
        rewind,
      );
      const strength = Math.max(
        casting * (1 + 0.65 * pulse),
        rewind,
        barrier * 2,
        surge * 0.6,
        m === 'super' ? charge * (1 - smooth(t, 25, 36)) : 0,
      );
      if (strength > 0) {
        origin.set(0, 0.98, 0).applyMatrix4(rigs[1].staff.matrixWorld);
        staff.value.set(origin.x, origin.y, origin.z, strength);
      }
    }
    for (const e of b.fx) {
      if (e.type !== 'blink' || e.attackerId !== 0) continue;
      const strength = 1 - T.MathUtils.smoothstep(time - e.born, 2, 10);
      if (strength > 0) flash.value.set(e.toX / 143, e.toY / 143 + 0.72, e.toZ / 143, strength);
    }
    for (const f of b.p) {
      if (
        !rigs[f.id].root.visible ||
        !specials.includes(f.mode) ||
        (!f.id && f.mode === 'barrage' && !b.cut && f.slice !== 3)
      )
        continue;
      const weight =
        f.id && f.mode === 'nova' && !b.cut
          ? 1 - T.MathUtils.smoothstep(f.t, 18, 34)
          : b.cut
            ? T.MathUtils.smoothstep(38 - b.cut, 1, 24)
            : 1 - T.MathUtils.smoothstep(f.t, f.move[1] + 1, f.move[1] + 10);
      if (weight <= 0) continue;
      rigs[f.id].bones[f.id ? 'handL' : 'handR'].getWorldPosition(origin);
      sphere.value.set(origin.x, origin.y, origin.z, weight);
      tint.value.setHex(
        f.id === 3
          ? f.mode === 'nova'
            ? 0xff5618
            : 0xf30d22
          : f.id === 2
            ? f.mode === 'super'
              ? 0x74d9ff
              : 0x994bff
            : f.id
              ? f.mode === 'nova'
                ? 0x83ffce
                : 0x79e9ff
              : b.cut && f.mode === 'barrage'
                ? 0xffce52
                : 0x27dfff,
      );
    }
  }
  return { dress, update };
};
