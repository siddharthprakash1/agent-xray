// ============================================================
// Iridescence — React Bits fluid WebGL background (ogl-based).
// Ported from DavidHDev/react-bits (Backgrounds/Iridescence) and
// adapted for Agent X-Ray: transparent clear + premultiplied alpha
// so it layers *behind* the glass UI, tuned to the indigo->cyan
// palette, slowed to a calm flow, and gated by prefers-reduced-motion.
//
// A soft radial alpha mask is baked into the shader output so the
// fluid fades toward the edges (Aura progressive-blur / gradient-mask
// pattern) keeping panels legible. Degrades gracefully with no WebGL.
// ============================================================
import { useEffect, useRef } from 'react';
import { Renderer, Program, Mesh, Color, Triangle } from 'ogl';

const vertexShader = `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

// Adapted fragment: same iridescent flow field as React Bits, but the
// result is tinted with a two-stop indigo->cyan mix, kept dark, and
// multiplied by a radial vignette so the alpha (and thus visible glow)
// falls off toward the panel-heavy edges.
const fragmentShader = `
precision highp float;

uniform float uTime;
uniform vec3 uColorA;   // indigo  #7C5CFF
uniform vec3 uColorB;   // cyan    #22D3EE
uniform vec3 uResolution;
uniform vec2 uMouse;
uniform float uAmplitude;
uniform float uSpeed;
uniform float uIntensity;

varying vec2 vUv;

void main() {
  float mr = min(uResolution.x, uResolution.y);
  vec2 uv = (vUv.xy * 2.0 - 1.0) * uResolution.xy / mr;

  uv += (uMouse - vec2(0.5)) * uAmplitude;

  float d = -uTime * 0.5 * uSpeed;
  float a = 0.0;
  for (float i = 0.0; i < 8.0; ++i) {
    a += cos(i - d - a * uv.x);
    d += sin(uv.y * i + a);
  }
  d += uTime * 0.5 * uSpeed;

  // Original iridescent field, remapped to 0..1.
  vec3 field = vec3(cos(uv * vec2(d, a)) * 0.6 + 0.4, cos(a + d) * 0.5 + 0.5);
  field = cos(field * cos(vec3(d, a, 2.5)) * 0.5 + 0.5) * 0.5 + 0.5;

  // Blend the palette by the field's flow so the two hues weave.
  float mixT = clamp(field.r * 0.6 + field.b * 0.4, 0.0, 1.0);
  vec3 col = mix(uColorA, uColorB, mixT);

  // Luminance of the flow drives how bright/opaque this pixel is.
  float lum = clamp(dot(field, vec3(0.4, 0.35, 0.25)), 0.0, 1.0);

  // Radial mask: fade toward the edges (Aura gradient-alpha mask).
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p * vec2(0.9, 1.05));
  float edge = smoothstep(1.15, 0.25, r);

  float alpha = lum * edge * uIntensity;
  // Premultiplied output (blendFunc ONE, ONE_MINUS_SRC_ALPHA).
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

function hexToRGB(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

export default function Iridescence({
  colorA = '#7C5CFF',
  colorB = '#22D3EE',
  speed = 0.28,
  amplitude = 0.06,
  intensity = 1.0,
  mouseReact = true,
  className = '',
  style = {},
}) {
  const ctnRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    const ctn = ctnRef.current;
    if (!ctn) return;

    // Respect reduced-motion: render a single calm frame, no rAF loop.
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      // premultipliedAlpha so the transparent clear composites cleanly.
      renderer = new Renderer({ alpha: true, premultipliedAlpha: true });
    } catch {
      // WebGL unavailable — background gracefully absent, UI unaffected.
      return;
    }
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let program;
    function resize() {
      renderer.setSize(ctn.offsetWidth || 1, ctn.offsetHeight || 1);
      if (program) {
        program.uniforms.uResolution.value = new Color(
          gl.canvas.width,
          gl.canvas.height,
          gl.canvas.width / gl.canvas.height
        );
      }
    }
    window.addEventListener('resize', resize, false);

    const geometry = new Triangle(gl);
    program = new Program(gl, {
      vertex: vertexShader,
      fragment: fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new Color(...hexToRGB(colorA)) },
        uColorB: { value: new Color(...hexToRGB(colorB)) },
        uResolution: {
          value: new Color(gl.canvas.width, gl.canvas.height, gl.canvas.width / gl.canvas.height),
        },
        uMouse: { value: new Float32Array([0.5, 0.5]) },
        uAmplitude: { value: amplitude },
        uSpeed: { value: speed },
        uIntensity: { value: intensity },
      },
    });
    resize();

    const mesh = new Mesh(gl, { geometry, program });

    let curMouse = [0.5, 0.5];
    let tgtMouse = [0.5, 0.5];
    function onMove(e) {
      const rect = ctn.getBoundingClientRect();
      tgtMouse = [
        (e.clientX - rect.left) / rect.width,
        1.0 - (e.clientY - rect.top) / rect.height,
      ];
    }
    function onLeave() { tgtMouse = [0.5, 0.5]; }
    if (mouseReact && !reduce) {
      ctn.addEventListener('mousemove', onMove);
      ctn.addEventListener('mouseleave', onLeave);
    }

    ctn.appendChild(gl.canvas);

    if (reduce) {
      // One static, gentle frame.
      program.uniforms.uTime.value = 12.0;
      renderer.render({ scene: mesh });
    } else {
      const update = (t) => {
        rafRef.current = requestAnimationFrame(update);
        curMouse[0] += (tgtMouse[0] - curMouse[0]) * 0.04;
        curMouse[1] += (tgtMouse[1] - curMouse[1]) * 0.04;
        program.uniforms.uMouse.value[0] = curMouse[0];
        program.uniforms.uMouse.value[1] = curMouse[1];
        program.uniforms.uTime.value = t * 0.001;
        renderer.render({ scene: mesh });
      };
      rafRef.current = requestAnimationFrame(update);
    }

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
      if (mouseReact && !reduce) {
        ctn.removeEventListener('mousemove', onMove);
        ctn.removeEventListener('mouseleave', onLeave);
      }
      try {
        if (gl.canvas.parentNode === ctn) ctn.removeChild(gl.canvas);
      } catch { /* noop */ }
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch { /* noop */ }
    };
  }, [colorA, colorB, speed, amplitude, intensity, mouseReact]);

  return <div ref={ctnRef} className={className} style={{ width: '100%', height: '100%', ...style }} />;
}
