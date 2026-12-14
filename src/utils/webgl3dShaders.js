export const QUALITY_PROFILES = {
  standard: {
    gridX: 68,
    gridY: 84,
    maxTexSize: 1024,
    maxDpr: 1.75,
    reliefScale: 0.42,
    flankRings: 4,
    triangles: 14200,
    label: '3D Room Volumétrique 360°'
  },
  hd: {
    gridX: 96,
    gridY: 118,
    maxTexSize: 1536,
    maxDpr: 2,
    reliefScale: 0.48,
    flankRings: 5,
    triangles: 28400,
    label: '3D Room Intégrale 360° HD'
  }
};

const VERT_SRC = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uMvp;
uniform mat3 uNormMat;
varying vec2 vUv;
varying vec3 vNorm;
varying vec3 vPos;
void main() {
  vUv = aUv;
  vNorm = normalize(uNormMat * aNorm);
  vPos = aPos;
  gl_Position = uMvp * vec4(aPos, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uBlend;
uniform float uLightPreset;
uniform float uQuality;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNorm;
varying vec3 vPos;
void main() {
  vec4 colA = texture2D(uTexA, vUv);
  vec4 colB = texture2D(uTexB, vUv);
  vec4 texel = mix(colA, colB, uBlend);

  if (texel.a < 0.035) {
    discard;
  }
  float silhouetteAlpha = smoothstep(0.035, 0.22, texel.a);
  vec3 base = texel.rgb;

  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) {
    n = -n;
  }
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float sweep = sin(uTime * 0.9) * 0.25 * uQuality;
  vec3 keyLight = normalize(vec3(0.52 + sweep, 0.74, 0.86));
  vec3 fillLight = normalize(vec3(-0.72, 0.28, 0.58));

  float diffKey = max(dot(n, keyLight), 0.0);
  float diffFill = max(dot(n, fillLight), 0.0);
  vec3 halfVec = normalize(keyLight + viewDir);
  float shininess = mix(22.0, 52.0, uQuality);
  float specGain = mix(0.14, 0.30, uQuality);
  float spec = pow(max(dot(n, halfVec), 0.0), shininess) * specGain;
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5) * 0.22;

  vec3 keyTint = vec3(1.03, 1.0, 0.97);
  vec3 fillTint = vec3(1.01, 0.96, 0.93);
  vec3 rimTint = vec3(0.94, 0.87, 0.78);
  float ambGain = 0.56;

  if (uLightPreset > 0.5 && uLightPreset < 1.5) {
    keyTint = vec3(1.12, 1.01, 0.84);
    fillTint = vec3(0.98, 0.9, 0.78);
    rimTint = vec3(1.0, 0.86, 0.58);
    ambGain = 0.5;
  } else if (uLightPreset >= 1.5) {
    keyTint = vec3(0.96, 0.99, 1.08);
    fillTint = vec3(0.86, 0.9, 0.98);
    rimTint = vec3(0.84, 0.91, 1.0);
    ambGain = 0.44;
  }

  vec3 lit = base * ambGain
    + base * diffKey * 0.56 * keyTint
    + base * diffFill * 0.24 * fillTint
    + rimTint * fresnel * mix(0.55, 1.1, uQuality)
    + keyTint * spec;

  gl_FragColor = vec4(lit, silhouetteAlpha);
}
`;

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createProgram(gl) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    return null;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function mat4Perspective(opts) {
  const { fovRad, aspect, near, far } = opts;
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0
  ]);
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

export function buildModelView(yawRad, pitchRad, zoom, floatY = 0) {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const cx = Math.cos(pitchRad);
  const sx = Math.sin(pitchRad);
  const rotY = new Float32Array([
    cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1
  ]);
  const rotX = new Float32Array([
    1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1
  ]);
  const trans = new Float32Array([
    zoom, 0, 0, 0, 0, zoom, 0, 0, 0, 0, zoom, 0, 0, floatY, -3.1, 1
  ]);
  const rot = mat4Multiply(rotX, rotY);
  const mv = mat4Multiply(trans, rot);
  const normMat = new Float32Array([
    rot[0], rot[1], rot[2],
    rot[4], rot[5], rot[6],
    rot[8], rot[9], rot[10]
  ]);
  return { mv, normMat };
}

function resizeTransparentCanvas(source, maxTexSize) {
  const w = source.naturalWidth || source.width || maxTexSize;
  const h = source.naturalHeight || source.height || maxTexSize;
  const scale = Math.min(1, maxTexSize / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.round(w * scale));
  c.height = Math.max(64, Math.round(h * scale));
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export function uploadTexture(gl, imgOrCanvas, maxTexSize) {
  const source = resizeTransparentCanvas(imgOrCanvas, maxTexSize || 1024);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
