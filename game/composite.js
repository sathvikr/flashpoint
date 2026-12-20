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
  const print = pass(
    `
    uniform sampler2D depthMap, softMap, glowMap, haloMap;
    uniform vec2 clipRange, focusRange;
    uniform vec3 action;
    uniform vec2 dream;
    uniform float storm, captivity;
    float depthAt(vec2 uv) {
      float d=texture2D(depthMap,uv).r;
      return clipRange.x*clipRange.y/(clipRange.y+d*(clipRange.x-clipRange.y));
    }
    void main(){
      vec2 eyeUV=st;
      if(dream.x>0.) {
        vec2 iris=(st-.5)*vec2(1.78,1.);
        float r=length(iris);
        float twist=dream.x*(.052*sin(11.*r-dream.y*3.4)+.08*cos(dream.y*2.9))*(.32+.68*r);
        eyeUV=clamp(.5+mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*iris/vec2(1.78,1.),.001,.999);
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
      float blur=farScene*(.24+.76*focusRange.y)*(1.-actor)*smoothstep(.44,.98,local.a);
      vec2 distance=pixel*(3.+focusRange.y*6.);
      if(blur>.01 || speed>.01){
        vec2 a=distance*vec2(.96,.28);
        vec2 b=distance*vec2(-.28,.96);
        vec2 trail=delta*speed*.078;
        vec4 wide=local*2.+texture2D(softMap,eyeUV+a-trail)+texture2D(softMap,eyeUV-a-trail*.65)
          +texture2D(softMap,eyeUV+b-trail*.34)+texture2D(softMap,eyeUV-b-trail*1.3);
        wide/=6.;
        vec3 soft=mix(local.rgb/max(.001,local.a),wide.rgb/max(.001,wide.a),clamp(.14+.81*focusRange.y+speed,0.,1.));
        col=mix(col,soft,max(blur,speed*.86*(1.-actor))*smoothstep(.71,.98,wide.a));
      }
      // Thin, resolution-independent ink on the foreground side of depth
      // breaks. Reject ordinary slopes and soften the line at highlights.
      if(actor>.012){
        vec2 stepUV=vec2(1./1920.,1./1080.)*1.32;
        vec4 dz=vec4(depthAt(eyeUV+vec2(stepUV.x,0.)),depthAt(eyeUV-vec2(stepUV.x,0.)),
                     depthAt(eyeUV+vec2(0.,stepUV.y)),depthAt(eyeUV-vec2(0.,stepUV.y)))-z;
        float edge=max(max(dz.x,dz.y),max(dz.z,dz.w));
        float internal=smoothstep(.009,.036,edge/z);
        float contour=smoothstep(.09,.26,edge/z);
        float ink=(internal*.46+contour*.42)*actor;
        if(crown>.02) {
          vec4 neighbors=vec4(texture2D(source,eyeUV+vec2(stepUV.x,0.)).a,
             texture2D(source,eyeUV-vec2(stepUV.x,0.)).a,
             texture2D(source,eyeUV+vec2(0.,stepUV.y)).a,
             texture2D(source,eyeUV-vec2(0.,stepUV.y)).a);
          vec4 difference=abs(neighbors-.32);
          float hairEdge=max(max(difference.x,difference.y),max(difference.z,difference.w));
          ink=mix(ink,.9*smoothstep(.015,.305,hairEdge),crown);
        }
        col=mix(col,min(col,vec3(.009,.005,.027)),ink);
      }
      // Preserve saturated cloth colours in shadow and separate the
      // actors from the aerial haze, even when each is only a few pixels wide.
      float gray=dot(col,vec3(.24,.68,.08));
      col=max(vec3(0.),mix(vec3(gray),col,1.+.066*actor));
      vec3 narrow=texture2D(glowMap,st).rgb;
      vec3 wide=texture2D(haloMap,st).rgb;
      float radiance=.088+.11*focusRange.y+.075*action.z;
      vec3 glow=(.5*narrow+.88*wide)*radiance;
      // Cool aerial perspective and a warm key. Preserve the ink black point.
      col=mix(col,col*vec3(.942,.991,1.016)+vec3(.006,.016,.028),farScene);
      vec2 corners=(st-.5)*vec2(1.12,1.);
      col*=1.-.16*smoothstep(.16,.62,dot(corners,corners));
      col+=glow*(1.-col)*(.43+.57*sampleColor.a);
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
      storm: 0,
      captivity: 0,
    },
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
    const w = size.x,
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
    matte.value = 0;
    const close = portrait || (b.cut && b.action?.mode !== 'susanoo') || b.impactSide;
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
    const victim = b.p[b.localSeat ?? 0];
    print.material.uniforms.captivity.value = !captiveView(b) ? 0 : b.kind === 1 || b.film ? 1 : 2;
    const remaining = !portrait && !b.cut && !b.ending && b.kind !== 1 ? victim.illusion || 0 : 0;
    const age = ILLUSION_TICKS - remaining;
    illusion.set(
      T.MathUtils.smoothstep(age, 0, 9) * T.MathUtils.smoothstep(remaining, 0, 22),
      age / 60,
    );
    const a = rigs[b.p[0].id].root.position,
      d = rigs[b.p[1].id].root.position;
    const distance = close
      ? 2.1
      : Math.max(camera.position.distanceTo(a), camera.position.distanceTo(d));
    nearFar.set(camera.near, camera.far);
    focus.set(distance, portrait ? 0.59 : close ? 1 : 0.08);
    const pulse = b.beat && !b.beat.guard ? 1 - T.MathUtils.smoothstep(time - b.beat.at, 0, 8) : 0;
    light.copy(a).lerp(d, 0.5);
    light.y += 1.1;
    light.project(camera);
    impact.set(
      0.5 + 0.5 * light.x,
      0.5 + 0.5 * light.y,
      Math.max(pulse * 0.78, b.p.some((f) => f.hidden) ? 0.67 : 0),
    );
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    function filter(mesh, out, input) {
      uvStep.set(1 / input.width, 1 / input.height);
      renderer.setRenderTarget(out);
      renderer.render(mesh, camera2D);
    }
    filter(reduce, soft, target);
    filter(threshold, shine, target);
    filter(scatter, halo, shine);
    filter(print, null, target);
  };
};
