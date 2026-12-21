// Optional WebGL 1 material pass. All positions, including the mirror plane,
// come from the same meshes as Classic. Only the shading normals are softened.
(() => {
  'use strict';
  const vertex = `
    attribute vec3 aPos, aNor;
    uniform mat4 uVP, uLight;
    uniform mat3 uRot;
    uniform vec3 uScale, uTrans;
    uniform float uMirror, uPlane;
    varying vec3 vLocal, vNormal, vWorld, vLight;
    void main() {
      vLocal = aPos;
      vNormal = normalize(aNor / uScale);
      vWorld = uRot * (aPos * uScale) + uTrans;
      vLight = (uLight * vec4(vWorld, 1.)).xyz * .5 + .5;
      vec3 p = vWorld;
      p.z += uMirror * 2. * (uPlane - p.z);
      gl_Position = uVP * vec4(p, 1.);
    }`;
  const depth = `
    precision highp float;
    void main() {
      float z = gl_FragCoord.z * 255.;
      gl_FragColor = vec4(floor(z) / 255., fract(z), 0., 1.);
    }`;
  const fragment = `
    precision highp float;
    varying vec3 vLocal, vNormal, vWorld, vLight;
    uniform mat3 uRot, uLightAxes;
    uniform vec3 uScale, uColor, uEye, uCenter, uView;
    uniform float uRadius, uMetal, uSelected, uKind, uInner, uPlane, uMirror, uReflect, uOrtho;
    uniform vec2 uResolution;
    uniform sampler2D uShadow, uReflection;

    vec3 bevel() {
      float r = .085 * min(min(uScale.x, uScale.y), uScale.z);
      if (uKind == 1.) {
        vec3 edge = max(vec3(0.), r - (.5 - abs(vLocal)) * uScale);
        return normalize(sign(vLocal) * edge);
      }
      if (uKind == 2.) {
        r = min(r, .12 * (.5 - uInner) * uScale.x);
        float d = length(vLocal.xy);
        float wall = max(0., r - (.5 - d) * uScale.x);
        if (uInner > 0.) wall -= max(0., r - (d - uInner) * uScale.x);
        float cap = max(0., r - (.5 - abs(vLocal.z)) * uScale.z);
        vec3 n = vec3(wall * vLocal.xy / max(.001, d), cap * sign(vLocal.z));
        if (dot(n,n) > 0.) return normalize(n);
      }
      return vNormal;
    }

    // Compare depths in the light's view. Tilt the sampling disk onto the
    // receiving face to avoid striping on slanted surfaces.
    float shade(vec3 normal) {
      vec3 n = uLightAxes * normal;
      if (n.z <= .05) return 0.;
      vec2 offset = vec2(1.,0.);
      float blocked = 0.;
      for (int i = 0; i < 24; ++i) {
        offset = mat2(-.7374,.6755,-.6755,-.7374) * offset;
        vec2 delta = offset * (.00065 + float(i) * .00027);
        vec2 z = texture2D(uShadow, vLight.xy + delta).rg;
        float gap = vLight.z + .5 * dot(delta, n.xy) / n.z - dot(z,vec2(1.,1./255.));
        blocked += smoothstep(.00045, .0014, gap);
      }
      return blocked / 24.;
    }

    // Long strip lights, an overhead diffuser and the dark space between them.
    float band(float x, float width, float feather) {
      return 1. - smoothstep(width, width + feather, abs(x));
    }
    vec3 studio(vec3 r) {
      vec3 env = mix(vec3(.035,.05,.11), vec3(.38,.51,.78), smoothstep(-.4,.95,r.z));
      env += vec3(1.,.93,.84) * 3.8 * band(r.x + .76, .033,.13) * smoothstep(.05,.4,r.z);
      env += vec3(.54,.77,1.) * 3.2 * band(r.y - .38,.035,.09) * smoothstep(.06,.38,r.x);
      env += vec3(.65,.87,1.) * 3.2 * band(r.z + .13,.025,.095) * smoothstep(-.2,.7,-r.x);
      env += vec3(.64,.43,1.) * 1.3 * band(r.x - .43,.025,.12) * smoothstep(.12,.6,-r.y);
      return env;
    }

    void main() {
      if (uMirror > .5 && vWorld.z < uPlane) discard;
      vec3 N = normalize(uRot * bevel());
      vec3 V = uOrtho > .5 ? uView : normalize(uEye - vWorld);
      vec3 P = (vWorld - uCenter) / uRadius;
      vec3 L = normalize(vec3(-.72,-.44,1.));
      vec3 R = reflect(-V,N);
      float facing = clamp(dot(N,V),0.,1.);
      float rim = pow(1. - facing, 4.);
      float occlusion = shade(normalize(uRot * vNormal));
      float key = max(0., dot(N,L));
      float fill = max(0., dot(N,normalize(vec3(1.,.5,.4))));
      float sky = .11 + .16 * N.z + .18 * P.z;
      vec3 light = vec3(.65,.87,1.17) * max(.04,sky) + vec3(.34,.55,.96) * fill;
      light += vec3(1.17,1.08,.96) * key * (1. - occlusion);
      vec3 base = pow(uColor,vec3(2.65));
      vec3 f0 = mix(vec3(.032) + base * .13, base * .9, uMetal);
      vec3 spec = mix(f0, vec3(.92), rim);
      vec3 color = base * light * (1. - .68 * uMetal);
      color += spec * studio(R) * (.92 + .08 * N.z);
      // The softbox has finite extent, so broad flat faces catch a sweep of light.
      vec3 panel = normalize(R + .42 * P);
      float strip = band(panel.x + .49 * panel.y + .47,.018,.21);
      color += spec * vec3(1.45,1.8,2.4) * strip * smoothstep(.25,.55,panel.z);
      color += spec * vec3(.52,1.1,2.2) * band(panel.z + .48,.006,.085);
      color += vec3(.72,.89,1.) * pow(max(0.,dot(R,L)), 48.) * (1. - occlusion);
      color *= (1. - .54 * occlusion) * clamp(.92 - .48 * P.x + .28 * P.y,.42,1.46);
      color *= mix(.66,1.1,smoothstep(-.5,.48,vLocal.z)) * .96;
      color += vec3(.035,.067,.14) * smoothstep(.65,1.,abs(P.y));
      // Soft filmic shoulder, then encode for the sRGB canvas.
      color = sqrt(color * (1.2 + color * .26) / (1. + color));
      if (uReflect > .5 && N.z > .9) {
        vec2 uv = gl_FragCoord.xy / uResolution;
        vec4 mirror = texture2D(uReflection,uv) * 2.;
        for (int i = 0; i < 8; ++i) {
          float a = float(i) * .785398;
          mirror += texture2D(uReflection, uv + vec2(cos(a),sin(a)) * vec2(.0016,.003));
        }
        mirror *= .1;
        color = mix(color, mirror.rgb / max(.001,mirror.a), mirror.a * (.22 + .36 * rim));
      }
      color = mix(color,vec3(1.,.81,.44),uSelected * (.08 + .66 * rim));
      gl_FragColor = vec4(color,1.);
    }`;

  function create(gl, helpers) {
    const { draw, lookAt, orthographic, multiply, along, normalize } = helpers;
    function compile(source) {
      const program = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.bindAttribLocation(program, 0, 'aPos');
      gl.bindAttribLocation(program, 1, 'aNor');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      const uniforms = { program };
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(program, i);
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      return uniforms;
    }
    function target(size, filter) {
      const buffer = gl.createFramebuffer(), texture = gl.createTexture();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const depthBuffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Render target unavailable');
      return { buffer, texture, size };
    }

    const shadow = compile(depth), paint = compile(fragment);
    const map = target(1024, gl.NEAREST), mirror = target(1024, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    function begin(target, clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
      gl.viewport(0, 0, target.size, target.size);
      gl.clearColor(clear, clear, clear, clear);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }

    return function render(scene, vp, eye, direction, ortho, shot) {
      const { center, radius, parts } = scene;
      const light = lookAt(along(center, normalize([-.72,-.44,1]), 2 * radius), center);
      const span = 1.06 * radius;
      const lightVP = multiply(orthographic(span, span, 0, 4 * span), light);
      begin(map, 1);
      gl.useProgram(shadow.program);
      gl.uniformMatrix4fv(shadow.uVP, false, lightVP);
      parts.forEach(part => draw(part, shadow));

      // Reflect the objects above the widest slab into its upper face.
      let base, area = 0;
      for (const p of parts) {
        if (p.mesh === 'box' && p.size[0] * p.size[1] > area) {
          base = p;
          area = p.size[0] * p.size[1];
        }
      }
      const plane = base ? base.at[2] + base.size[2] / 2 : 0;
      const reflected = base && eye[2] > plane ? parts.filter(p => p !== base && p.at[2] + p.half[2] > plane) : [];
      gl.useProgram(paint.program);
      gl.uniformMatrix4fv(paint.uVP, false, vp);
      gl.uniformMatrix4fv(paint.uLight, false, lightVP);
      gl.uniformMatrix3fv(paint.uLightAxes, false, [0,1,2,4,5,6,8,9,10].map(i => light[i]));
      gl.uniform3fv(paint.uCenter, center);
      gl.uniform1f(paint.uRadius, radius);
      gl.uniform1f(paint.uOrtho, +ortho);
      gl.uniform1f(paint.uPlane, plane);
      gl.uniform2f(paint.uResolution, gl.canvas.width, gl.canvas.height);
      gl.uniform1i(paint.uShadow, 0);
      gl.uniform1i(paint.uReflection, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, map.texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, map.texture);
      function shape(p, reflection) {
        gl.uniform3fv(paint.uColor, p.rgb);
        gl.uniform1f(paint.uMetal, p.metal ? 1 : 0);
        gl.uniform1f(paint.uKind, p.bore ? 0 : p.mesh === 'box' ? 1 : p.mesh === 'ring' || p.mesh === 'cylinder' ? 2 : 0);
        gl.uniform1f(paint.uInner, (p.inner || 0) * .5);
        gl.uniform1f(paint.uSelected, !reflection && !shot && p.selected ? 1 : 0);
        gl.uniform1f(paint.uReflect, !reflection && reflected.length && p === base ? 1 : 0);
        draw(p, paint);
      }
      if (reflected.length) {
        begin(mirror, 0);
        gl.uniform1f(paint.uMirror, 1);
        gl.uniform3fv(paint.uEye, [eye[0], eye[1], 2 * plane - eye[2]]);
        gl.uniform3fv(paint.uView, [direction[0], direction[1], -direction[2]]);
        reflected.forEach(p => shape(p, true));
        gl.bindTexture(gl.TEXTURE_2D, mirror.texture);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.uniform1f(paint.uMirror, 0);
      gl.uniform3fv(paint.uEye, eye);
      gl.uniform3fv(paint.uView, direction);
      parts.forEach(p => shape(p, false));
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
    };
  }
  window.StudioLustre = Object.freeze({ create });
})();
