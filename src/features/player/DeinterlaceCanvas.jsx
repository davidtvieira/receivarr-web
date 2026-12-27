import { useEffect, useRef } from 'react';
import { notifyWarn } from '../../lib/notify.js';

const VERT = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Bob deinterlacer: shows one field of the frame at a time. The wanted field's lines are kept as they are; the other
// lines are the average of the field lines above and below. (field 0 = top field = even lines)
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tex; uniform float field; uniform vec2 size;
in vec2 uv; out vec4 o;
vec4 row(float r, float x) { return texture(tex, vec2(x, (r + 0.5) / size.y)); }
void main() {
  float r = floor(uv.y * size.y);
  if (abs(mod(r, 2.0) - field) < 0.5) { o = row(r, uv.x); return; }
  o = 0.5 * (row(max(r - 1.0, 0.0), uv.x) + row(min(r + 1.0, size.y - 1.0), uv.x));
}`;

const shader = (gl, type, src) => {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
};

/**
 * Draws the <video> onto a canvas through a deinterlacing shader (GPU, in this browser). Each decoded 25 fps frame holds
 * two fields; they are shown one after the other, so motion runs at 50 Hz. The video keeps playing underneath (audio,
 * decoding) but is hidden. If WebGL2 or per-frame callbacks aren't available, the plain video stays visible.
 * Assumes top field first, which is what broadcast 1080i uses.
 */
let warned = false;   // say it once per session, not for every channel
const unavailable = (why) => { if (!warned) { warned = true; console.warn('deinterlacing', why); notifyWarn('No deinterlacing on this device'); } };

export default function DeinterlaceCanvas({ video, onActive }) {   // onActive(bool): the shader is drawing (interlaced frames), for debug mode
  const canvas = useRef(null);
  const report = useRef(onActive);
  report.current = onActive;

  useEffect(() => {
    const v = video.current, c = canvas.current;
    if (!v || !c) return undefined;
    if (!v.requestVideoFrameCallback) { unavailable('this browser has no per-frame video callback'); return undefined; }
    const gl = c.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) { unavailable('no WebGL2'); return undefined; }

    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn('deinterlace shader failed', e); unavailable('the shader failed: ' + e.message); return undefined; }
    gl.useProgram(prog);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    const uField = gl.getUniformLocation(prog, 'field'), uSize = gl.getUniformLocation(prog, 'size');

    let dead = false, vfc = 0, raf = 0, secondAt = 0, period = 40, lastMT = -1, shown = false, interlaced = true;
    const draw = (field) => { gl.uniform1f(uField, field); gl.drawArrays(gl.TRIANGLES, 0, 3); };

    const onFrame = (_now, meta) => {
      if (dead) return;
      vfc = v.requestVideoFrameCallback(onFrame);
      const w = v.videoWidth, h = v.videoHeight;
      if (!w || !h) return;
      // 25/30 frames per second = interlaced broadcast (1080i50 etc.: two fields per frame). 50/60 fps is progressive
      // (720p50…): leave it alone, the plain video is already right and deinterlacing would only blur it.
      const dm = meta.mediaTime - lastMT;   // time between frames, to know when to show the second field
      if (lastMT >= 0 && dm > 0.005 && dm < 0.2) { period = dm * 1000; interlaced = period > 30; }
      lastMT = meta.mediaTime;
      if (!interlaced) {
        secondAt = 0;
        if (shown) { shown = false; v.classList.remove('is-deint'); c.style.visibility = 'hidden'; report.current?.(false); }
        return;
      }
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      gl.uniform2f(uSize, w, h);
      draw(0);
      secondAt = performance.now() + period / 2;
      if (!shown) { shown = true; c.style.visibility = 'visible'; v.classList.add('is-deint'); report.current?.(true); }
    };
    const tick = () => {
      if (dead) return;
      raf = requestAnimationFrame(tick);
      if (secondAt && performance.now() >= secondAt) { secondAt = 0; draw(1); }
    };
    vfc = v.requestVideoFrameCallback(onFrame);
    raf = requestAnimationFrame(tick);

    return () => {
      dead = true;
      v.cancelVideoFrameCallback?.(vfc); cancelAnimationFrame(raf);
      v.classList.remove('is-deint'); report.current?.(false);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [video]);

  return <canvas ref={canvas} className="player__video player__canvas" style={{ visibility: 'hidden' }} aria-hidden="true" />;
}
