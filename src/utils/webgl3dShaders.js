export const GRID_X = 60;
export const GRID_Y = 74;

export const VERT_SRC = `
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

export const FRAG_SRC = `
precision mediump float;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uBlend;
uniform float uIsEdge;
varying vec2 vUv;
varying vec3 vNorm;
varying vec3 vPos;
void main() {
  vec4 colA = texture2D(uTexA, vUv);
  vec4 colB = texture2D(uTexB, vUv);
  vec3 base = mix(colA.rgb, colB.rgb, uBlend);

  vec3 n = normalize(vNorm);
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 keyLight = normalize(vec3(0.55, 0.72, 0.85));
  vec3 fillLight = normalize(vec3(-0.75, 0.25, 0.55));
  vec3 rimLight = normalize(vec3(0.0, 0.45, -0.88));

  float diffKey = max(dot(n, keyLight), 0.0);
  float diffFill = max(dot(n, fillLight), 0.0);
  vec3 halfVec = normalize(keyLight + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 36.0) * 0.24;
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8) * 0.22;

  vec3 ambient = base * 0.52;
  vec3 warmKey = base * diffKey * 0.58 * vec3(1.03, 1.0, 0.96);
  vec3 roseFill = base * diffFill * 0.24 * vec3(1.02, 0.95, 0.92);
  vec3 rimCol = vec3(0.92, 0.84, 0.76) * fresnel;
  vec3 specCol = vec3(1.0, 0.97, 0.92) * spec;

  vec3 finalCol = ambient + warmKey + roseFill + rimCol + specCol;
  if (uIsEdge > 0.5) {
    finalCol = mix(finalCol * 0.72, vec3(0.32, 0.28, 0.22), 0.35);
  }
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

export function compileShader(gl, type, src) {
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

export function mat4Perspective(fovRad, aspect, near, far) {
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

export function buildModelView(yawRad, pitchRad, zoom) {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const cx = Math.cos(pitchRad);
  const sx = Math.sin(pitchRad);
  const rotY = new Float32Array([
    cy, 0, -sy, 0,
    0, 1, 0, 0,
    sy, 0, cy, 0,
    0, 0, 0, 1
  ]);
  const rotX = new Float32Array([
    1, 0, 0, 0,
    0, cx, sx, 0,
    0, -sx, cx, 0,
    0, 0, 0, 1
  ]);
  const trans = new Float32Array([
    zoom, 0, 0, 0,
    0, zoom, 0, 0,
    0, 0, zoom, 0,
    0, 0, -3.15, 1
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

export function uploadTexture(gl, img) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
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
