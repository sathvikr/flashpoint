'use strict';

// Scene-referred, linear-light passes. The 2D HUD, text and hit counter
// are composited afterwards and never take on focus or lighting effects.
window.makeComposite = (renderer, matte) => {
  const T = THREE;
  if (!renderer.capabilities.isWebGL2) return (scene, camera) => renderer.render(scene, camera);
  const size = new T.Vector2(),
    nearFar = new T.Vector2(),
    focus = new T.Vector2();
  const illusion = new T.Vector2();
  const fold = new T.Vector4();
  const impact = new T.Vector3(),
    light = new T.Vector3();
  const depth = new T.DepthTexture(16, 9, T.UnsignedInt248Type);
  depth.format = T.DepthStencilFormat;
  const target = new T.WebGLRenderTarget(16, 9, {
    stencilBuffer: true,
    samples: Math.min(4, renderer.capabilities.maxSamples),
    colorSpace: T.SRGBColorSpace,
    depthTexture: depth,
  });
  const small = () =>
    new T.WebGLRenderTarget(8, 8, { depthBuffer: false, colorSpace: T.SRGBColorSpace });
  const soft = small(),
    shine = small(),
    halo = small();
  const uvStep = new T.Vector2();
  const camera2D = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const triangle = new T.BufferGeometry();
  triangle.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  // One oversized triangle avoids interpolation seams along the diagonal.
  function pass(fragment, params) {
    const uniforms = {};
    for (const [key, value] of Object.entries(params)) uniforms[key] = { value };
    const mesh = new T.Mesh(
      triangle,
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms,
        vertexShader: `varying vec2 st;
        void main(){st=position.xy*.5+.5;gl_Position=vec4(position,1.);}`,
        fragmentShader: `varying vec2 st; uniform vec2 pixel;
        uniform sampler2D source;
        ${fragment}`,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
  const reduce = pass(
    `
    // Exclude actor colours before filtering, then renormalise the
    // weights. A yellow fringe would otherwise form against a dark sky.
    vec4 scenery(vec2 pos){
      vec4 rgba=texture2D(source,pos);
      float weight=smoothstep(.46,1.,rgba.a);
      return vec4(rgba.rgb*weight,weight);
    }
    void main(){
      vec2 d=pixel*.87;
      vec4 a=scenery(st+vec2(-d.x,-d.y));
      vec4 b=scenery(st+vec2(d.x,-d.y));
      vec4 c=scenery(st+vec2(-d.x,d.y));
      vec4 d1=scenery(st+d);
      vec4 mean=(a+b+c+d1)*.25;
      // Carry the fighters' mask into the wide filter to keep dark lines
      // from bleeding across them when the scenery falls out of focus.
      gl_FragColor=mean;
    }`,
    { source: target.texture, pixel: uvStep },
  );
  // Wide focus falloff for face shots only. The five bilinear samples
  // reconstruct a nine-tap Gaussian. Include coverage in both passes so
  // the hair and ink stay sharp against even a very bright environment.
  const axis = new T.Vector2();
  const soften = pass(
    `
    uniform vec2 axis;
    void main(){
      vec2 a = axis*1.38461538;
      vec2 b = axis*3.23076923;
      vec4 soft = texture2D(source,st)*.22702703;
      soft += (texture2D(source,st+a)+texture2D(source,st-a))*.31621622;
      soft += (texture2D(source,st+b)+texture2D(source,st-b))*.07027027;
      gl_FragColor = soft;
    }`,
    { source: soft.texture, axis },
  );
  const threshold = pass(
    `
    vec3 bright(vec2 at){
      vec3 c=texture2D(source,at).rgb;
      float y=dot(c,vec3(.24,.61,.15));
      float level=max(max(c.r,c.g),c.b);
      return c*(smoothstep(.56,.97,y)*.61+smoothstep(.71,.99,level)*.32);
    }
    void main(){
      vec2 d=pixel*2.7;
      vec3 glow=bright(st)*4.+bright(st+d)+bright(st-d)+bright(st+vec2(d.x,-d.y))+bright(st-vec2(d.x,-d.y));
      gl_FragColor=vec4(glow*.125,1.);
    }`,
    { source: target.texture, pixel: uvStep },
  );
  const scatter = pass(
    `
    void main(){
      vec2 d=pixel*2.8;
      vec3 light=texture2D(source,st).rgb*4.;
      for(int i=0;i<8;i++){
        float a=(float(i)+.28)*.78539816;
        vec2 ray=vec2(cos(a),sin(a))*d;
        light+=texture2D(source,st+ray).rgb*2.+texture2D(source,st+2.28*ray).rgb;
      }
      gl_FragColor=vec4(light/28.,1.);
    }`,
    { source: shine.texture, pixel: uvStep },
  );
  // A single dry-brush circle. Uneven pressure opens up the tail, with
  // separate bristle tracks and a few flecks of ink outside the stroke.
  function inkRing() {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 1024;
    const pen = sheet.getContext('2d');
    pen.translate(512, 512);
    for (let i = 0; i < 119; i++) {
      const fine = i >= 82;
      const radius = (fine ? 433 : 389) + (noise(i) - 0.5) * (fine ? 117 : 73);
      const start = 0.71 + noise(i + 1) * 0.29;
      const sweep = 5.1 + noise(i + 22) * 1.27;
      pen.lineWidth = fine ? 0.6 + noise(i + 16) * 2 : 2.7 + noise(i) * 6.6;
      pen.strokeStyle = '#ffffff';
      pen.globalAlpha = 0.09 + 0.37 * noise(i + 29);
      pen.beginPath();
      for (let j = 0; j <= 176; j++) {
        const u = j / 176;
        const a = start + sweep * u;
        const r =
          radius +
          14 * Math.sin(a * 2 + 0.7) +
          4.1 * Math.sin(7 * a) +
          1.4 * Math.sin(17 * a + i) +
          (1 - u) ** 3 * (radius - 410) * 0.45;
        pen.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      pen.stroke();
    }
    for (let i = 0; i < 560; i++) {
      const a = noise(i + 433) * Math.PI * 2;
      const r = 336 + noise(i) * 154;
      const size = 0.38 + 4 * noise(i + 123) ** 4;
      pen.fillStyle = '#fff';
      pen.globalAlpha = 0.14 + noise(i + 74) * 0.86;
      pen.beginPath();
      pen.ellipse(r * Math.cos(a), r * Math.sin(a), size, size * 1.41, a, 0, Math.PI * 2);
      pen.fill();
    }
    return new T.CanvasTexture(sheet);
  }
  const print = pass(
    `
    uniform sampler2D depthMap, softMap, glowMap, haloMap;
    uniform vec2 clipRange, focusRange;
    uniform vec3 action;
    uniform vec2 dream;
    uniform vec4 fold;
    uniform float storm, captivity;
    uniform vec3 backdrop;
    uniform vec2 ringAngle;
    uniform sampler2D inkRing;
    float depthAt(vec2 uv) {
      float d=texture2D(depthMap,uv).r;
      return clipRange.x*clipRange.y/(clipRange.y+d*(clipRange.x-clipRange.y));
    }
    // A resolved depth attachment only preserves a single sample. Integrate
    // the angular coverage of a discontinuity instead of letting one texel
    // paint a whole line. The second ring is rotated by 45 degrees.
    vec4 breaks(vec2 uv,vec2 x,vec2 y,float z){
      return vec4(depthAt(uv+x),depthAt(uv-x),depthAt(uv+y),depthAt(uv-y))/z-1.;
    }
    vec4 maskAt(vec2 uv,vec2 x,vec2 y){
      return vec4(texture2D(source,uv+x).a,texture2D(source,uv-x).a,
                  texture2D(source,uv+y).a,texture2D(source,uv-y).a);
    }
    float spread(vec4 card, vec4 diag){
      vec4 v=card+diag;
      return min(1.,dot(v,vec4(.31)));
    }
    void main(){
      vec2 eyeUV=st;
      if(dream.x>0.) {
        vec2 iris=(st-.5)*vec2(1.78,1.);
        float r=length(iris);
        float twist=dream.x*(.052*sin(11.*r-dream.y*3.4)+.08*cos(dream.y*2.9))*(.32+.68*r);
        eyeUV=clamp(.5+mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*iris/vec2(1.78,1.),.001,.999);
      }
      // Bend the actual scene through the contact point. Ordinary phasing
      // leaves the frame untouched so a feint has no tell before impact.
      if(fold.z>0.) {
        vec2 aspect=vec2(pixel.y/pixel.x,1.);
        vec2 d=(eyeUV-fold.xy)*aspect;
        float u=max(0.,1.-length(d)/fold.z);
        float turn=fold.w*u*u;
        mat2 twist=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
        eyeUV=clamp(fold.xy+twist*d*(1.+.14*u*abs(fold.w))/aspect,.001,.999);
      }
      vec4 sampleColor=texture2D(source,eyeUV);
      vec3 col=sampleColor.rgb;
      float z=depthAt(eyeUV);
      float actor=clamp(1.-sampleColor.a,0.,1.);
      // The crown uses a separate coverage value so the silhouette and
      // bangs get one continuous ink line without seams on the inside.
      float crown=1.-smoothstep(.018,.11,abs(sampleColor.a-.32));
      actor=max(actor,crown);
      float farScene=smoothstep(focusRange.x+.45,focusRange.x+7.,z);
      vec2 delta=st-action.xy;
      float radial=smoothstep(.04,.58,length(delta));
      float speed=action.z*radial;
      vec4 local=texture2D(softMap,eyeUV);
      // Background defocus and very short impact streaks respect the matte.
      float blur=farScene*(.4+.60*focusRange.y)*(1.-actor)*smoothstep(.44,.98,local.a);
      vec2 distance=pixel*2.7;
      if(speed>.01){
        vec2 a=distance*vec2(.96,.28);
        vec2 b=distance*vec2(-.28,.96);
        vec2 trail=delta*speed*.078;
        vec4 wide=local*2.+texture2D(softMap,eyeUV+a-trail)+texture2D(softMap,eyeUV-a-trail*.65)
          +texture2D(softMap,eyeUV+b-trail*.34)+texture2D(softMap,eyeUV-b-trail*1.3);
        wide/=6.;
        vec3 soft=mix(local.rgb/max(.001,local.a),wide.rgb/max(.001,wide.a),clamp(.14+.81*focusRange.y+speed,0.,1.));
        col=mix(col,soft,max(blur,speed*.86*(1.-actor))*smoothstep(.71,.98,wide.a));
      } else if(blur>.01) {
        // Defocus is already filtered at reduced resolution. Only radial
        // streaks need extra taps in the full-resolution pass.
        col=mix(col,local.rgb/max(.001,local.a),blur);
      }
      // Thin, resolution-independent ink on the foreground side of depth
      // breaks. Reject ordinary slopes and soften the line at highlights.
      if(actor>.012){
        vec2 stepUV=vec2(1./1920.,1./1080.)*1.36;
        vec2 x=vec2(stepUV.x,0.), y=vec2(0.,stepUV.y);
        vec2 p=.7071*(x+y), q=.7071*(x-y);
        vec4 card=breaks(eyeUV,x,y,z), diag=breaks(eyeUV,p,q,z);
        float internal=spread(smoothstep(.011,.05,card),smoothstep(.011,.05,diag));
        float contour=spread(smoothstep(.075,.24,card),smoothstep(.075,.24,diag));
        float ink=(internal*.46+contour*.42)*actor;
        if(crown>.02) {
          vec4 a=abs(maskAt(eyeUV,x,y)-.32);
          vec4 b=abs(maskAt(eyeUV,p,q)-.32);
          float hairEdge=spread(smoothstep(.09,.52,a),smoothstep(.09,.52,b));
          ink=mix(ink,.77*hairEdge,crown);
        }
        col=mix(col,min(col,vec3(.009,.005,.027)),ink);
      }
      // Preserve saturated cloth colours in shadow and separate the
      // actors from the aerial haze, even when each is only a few pixels wide.
      float gray=dot(col,vec3(.24,.68,.08));
      col=max(vec3(0.),mix(vec3(gray),col,1.+.066*actor));
      vec3 narrow=texture2D(glowMap,st).rgb;
      vec3 wide=texture2D(haloMap,st).rgb;
      float radiance=.076+.08*focusRange.y+.08*action.z;
      vec3 glow=(.5*narrow+.88*wide)*radiance;
      // Cool aerial perspective and a warm key. Preserve the ink black point.
      // Push the galleries back a value step. The warm floor keeps its
      // contrast at the feet, where distance is the player's main cue.
      float air=farScene*(1.-actor);
      vec3 haze=mix(col,vec3(gray),.12)*vec3(.835,.875,.98)+vec3(.009,.017,.037);
      col=mix(col,haze,air);
      if(backdrop.b>0.){
        // Colour the painted sky behind the live rig. The head and the
        // weapon stay in the original light, including the MSAA fringe.
        vec2 v=(st-vec2(.705,.61))*vec2(1.78,1.);
        float sun=exp(-5.*dot(v,v));
        float mist=smoothstep(.13,.50,st.y)*(1.-smoothstep(.51,1.,st.y));
        vec3 dusk=mix(col,vec3(gray)*backdrop,.5)*.53;
        dusk+=backdrop*(.032+.19*sun+.064*mist);
        vec2 ringUV = (st-vec2(.716,.509))*vec2(1.778,1.)*.92;
        mat2 turn=mat2(ringAngle.x,ringAngle.y,-ringAngle.y,ringAngle.x);
        float trail=texture2D(inkRing,.5+turn*ringUV).a;
        float wash=texture2D(inkRing,.5+turn*(ringUV*1.075)).a;
        float light=smoothstep(-.43,.44,ringUV.y-.61*ringUV.x);
        dusk*=1.-wash*.47;
        dusk+=mix(.057*backdrop,vec3(.062)+.33*backdrop,light)*trail;
        col=mix(col,dusk,(1.-actor)*smoothstep(2.9,5.,z));
      }
      // An outside stroke on exposed silhouettes. Its coverage comes
      // from the resolved matte, so tiny moving details stay antialiased.
      if(actor<.99 && z>1. && local.a<.999){
        vec2 d=vec2(1./1920.,1./1080.)*1.13;
        vec4 crossMask=maskAt(eyeUV,vec2(d.x,0.),vec2(0.,d.y));
        vec4 diagMask=maskAt(eyeUV,.7071*d,.7071*vec2(d.x,-d.y));
        float line=spread(1.-crossMask,1.-diagMask);
        col=mix(col,vec3(.006,.004,.021),.88*line*(1.-actor));
      }
      vec2 corners=(st-.5)*vec2(1.12,1.);
      col*=1.-.16*smoothstep(.16,.62,dot(corners,corners));
      col+=glow*(1.-col)*(.24+.76*sampleColor.a);
      col=col*(1.031-.044*col)+vec3(.001,.0016,.0045);
      if (storm>0.) {
        float sky=smoothstep(.13,.83,st.y);
        float flash=smoothstep(.52,.95,col.b)*smoothstep(.36,.93,col.g);
        vec3 night=col*vec3(.29,.37,.54)+vec3(.003,.006,.029);
        col=mix(col,night,storm*(1.-.83*actor)*(1.-flash*.91)*(.65+.35*sky));
        col+=storm*glow*vec3(.26,.58,1.12);
      }
      // A moving double image, a blood-red sky and violet shadows.
      // This pass only runs on the affected player's display, before the HUD.
      if(dream.x>0.) {
        float u=dream.y;
        vec2 d=eyeUV-.5;
        vec2 offsetUV=vec2(.094*sin(2.58*u+.8),.015*cos(4.*u));
        vec4 ghost=texture2D(source,clamp(eyeUV+offsetUV,.001,.999));
        float l=dot(col,vec3(.26,.59,.15));
        vec3 tint=mix(vec3(.046,.009,.085),vec3(1.07,.054,.095),pow(l,.69));
        tint=mix(tint,col*vec3(1.19,.66,.89)+vec3(.046,.016,.073),.20+actor*.63);
        tint+=vec3(.38,.11,.55)*(1.-ghost.a)*(.69+.31*cos(13.*u));
        tint+=vec3(.115,.018,.054)*cos(42.*length(d*vec2(1.78,1.))-9.*u)*smoothstep(.20,.74,length(d));
        tint*=1.-.68*smoothstep(.18,.67,length(d));
        col=mix(col,max(vec3(0.),tint),dream.x);
      }
      if(captivity>0.){
        float edge=smoothstep(.1,.62,length(corners));
        float power=captivity>1.?1.:edge*.87;
        vec3 ruby=col*vec3(1.24,.26,.3)+vec3(.037,.0,.002);
        col=mix(col,ruby,power*(1.-.73*actor));
        col*=1.-.56*edge*power;
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    {
      source: target.texture,
      pixel: uvStep,
      depthMap: target.depthTexture,
      softMap: soft.texture,
      glowMap: shine.texture,
      haloMap: halo.texture,
      clipRange: nearFar,
      focusRange: focus,
      action: impact,
      dream: illusion,
      fold,
      storm: 0,
      captivity: 0,
      backdrop: new T.Color(),
      ringAngle: new T.Vector2(),
      inkRing: inkRing(),
    },
  );
  // The roster sits over the hand-painted menu. Resolve the same MSAA
  // target to a transparent, ink-edged layer with no world or camera blur.
  const cutout = pass(
    `
    void main(){
      vec4 actor=texture2D(source,st);
      vec2 dx=vec2(1./1280.,0.);
      vec2 dy=vec2(0.,1./720.);
      float mask=texture2D(source,st+dx).a+texture2D(source,st-dx).a
                +texture2D(source,st+dy).a+texture2D(source,st-dy).a;
      float ink=min(1.,mask*.79)*(1.-actor.a);
      float cover=actor.a+ink;
      vec3 col=actor.rgb+vec3(.009,.006,.019)*ink;
      col=col/max(.001,cover);
      gl_FragColor=vec4(col*(1.05-.048*col)+vec3(.002,.001,.002),cover);
      #include <colorspace_fragment>
      gl_FragColor.rgb*=cover;
    }`,
    { source: target.texture },
  );
  // Preserve counters across the scene and every fullscreen pass.
  renderer.info.autoReset = false;
  let disabled = false;
  return function composite(scene, camera, b, rigs, time, portrait) {
    renderer.info.reset();
    if (disabled) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(size);
    const w = b.split ? size.x / 2 : size.x,
      h = size.y;
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h);
      soft.setSize(w >> 1, h >> 1);
      shine.setSize(w >> 2, h >> 2);
      halo.setSize(w >> 3, h >> 3);
      renderer.setRenderTarget(target);
      const gl = renderer.getContext();
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        renderer.setRenderTarget(null);
        matte.value = 1;
        disabled = true;
        renderer.render(scene, camera);
        return;
      }
    }
    if (b.lineup) {
      matte.value = 1;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(cutout, camera2D);
      return;
    }
    matte.value = 0;
    print.material.uniforms.backdrop.value.setHex(
      portrait ? [0xffa548, 0x53dfff, 0xa484ff, 0xff4238, 0xff9343][b.p[0].id] : 0,
    );
    if (portrait) {
      const angle = time * 0.00165 + b.p[0].id * 2.06;
      print.material.uniforms.ringAngle.value.set(Math.cos(angle), Math.sin(angle));
    }
    const close =
      portrait || openingSeat(b) >= 0 || (b.cut && b.action?.mode !== 'susanoo') || b.impactSide;
    const sky = b.p.find((f) => f.id === 2 && ['kirin', 'planet', 'susanoo'].includes(f.mode));
    print.material.uniforms.storm.value =
      !sky || portrait
        ? 0
        : (sky.mode === 'kirin' ? 1 : sky.mode === 'planet' ? 0.68 : 0.47) *
          (b.cut
            ? T.MathUtils.smoothstep(38 - b.cut, 0, 18)
            : sky.mode === 'planet'
              ? T.MathUtils.smoothstep(sky.t, 0, 9)
              : 1) *
          (1 - T.MathUtils.smoothstep(sky.t, sky.move[1], sky.move[2]));
    const phantom = b.phantomAge;
    if (phantom != null)
      print.material.uniforms.storm.value =
        0.89 * (1 - T.MathUtils.smoothstep(phantom, 58, PHANTOM_TICKS));
    const victim = b.p[b.localSeat ?? 0];
    print.material.uniforms.captivity.value = !captiveView(b) ? 0 : b.kind === 1 || b.film ? 1 : 2;
    const remaining = !portrait && !b.cut && !b.ending && b.kind !== 1 ? victim.illusion || 0 : 0;
    const age = ILLUSION_TICKS - remaining;
    illusion.set(
      T.MathUtils.smoothstep(age, 0, 9) * T.MathUtils.smoothstep(remaining, 0, 22),
      age / 60,
    );
    const a = duelFocusRig(b, rigs, b.p[0]).root.position,
      d = duelFocusRig(b, rigs, b.p[1]).root.position;
    const distance = close
      ? 2.1
      : b.solo
        ? camera.position.distanceTo(b.localSeat ? d : a)
        : Math.max(camera.position.distanceTo(a), camera.position.distanceTo(d));
    nearFar.set(camera.near, camera.far);
    focus.set(distance, portrait ? 0.59 : close ? 1 : 0.08);
    const pulse =
      phantom != null
        ? 1 - T.MathUtils.smoothstep(Math.abs(phantom - 17), 0, 5)
        : b.beat && !b.beat.guard
          ? 1 - T.MathUtils.smoothstep(time - b.beat.at, 0, 8)
          : 0;
    light.copy(a).lerp(d, 0.5);
    light.y += 1.1;
    light.project(camera);
    impact.set(
      0.5 + 0.5 * light.x,
      0.5 + 0.5 * light.y,
      Math.max(pulse * 0.78, b.p.some((f) => f.hidden) ? 0.67 : 0),
    );
    fold.z = 0;
    if (!b.cut && !portrait && !captiveView(b)) {
      for (const e of b.fx) {
        const cross = e.type === 'absorb' || e.type === 'unfold';
        if (!cross && e.type !== 'phase' && e.type !== 'rift') continue;
        light.set(e.x / 143, e.y / 143, e.z / 143).applyMatrix4(camera.matrixWorldInverse);
        if (light.z > -0.15) continue;
        const radius = cross ? 2.3 : e.type === 'phase' ? 0.52 : 1.32;
        const width = Math.min(
          0.56,
          (0.5 * camera.projectionMatrix.elements[5] * radius) / -light.z,
        );
        light.applyMatrix4(camera.projectionMatrix);
        const u = (e.t + (b.stop ? 0 : time - b.time)) / e.life;
        const strength = (cross ? 3.45 : 2.14) * (1 - T.MathUtils.smoothstep(u, 0, 0.68));
        if (width * strength < fold.z * Math.abs(fold.w)) continue;
        fold.set(
          0.5 + 0.5 * light.x,
          0.5 + 0.5 * light.y,
          width,
          e.type === 'unfold' ? -strength : strength,
        );
      }
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    function filter(mesh, out, input) {
      uvStep.set(1 / input.width, 1 / input.height);
      renderer.setRenderTarget(out);
      renderer.render(mesh, camera2D);
    }
    filter(reduce, soft, target);
    if (close) {
      // Share the bloom target as scratch before its bright pass. Keep
      // the circle of confusion constant in display space at all sizes.
      const radius = portrait ? 2.22 : 3.32;
      soften.material.uniforms.source.value = soft.texture;
      axis.set(radius / 1920, 0);
      filter(soften, shine, soft);
      soften.material.uniforms.source.value = shine.texture;
      axis.set(0, radius / 1080);
      filter(soften, soft, shine);
    }
    filter(threshold, shine, target);
    filter(scatter, halo, shine);
    filter(print, null, target);
  };
};
