import { useEffect, useRef, useState } from 'react';

const GRID_X = 60;
const GRID_Y = 74;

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

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createProgram(gl) {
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

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0
  ]);
}

function mat4Multiply(a, b) {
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

function buildModelView(yawRad, pitchRad, zoom) {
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

/* Calcule une vraie carte de relief 3D (Heightmap) à partir des pixels de l'image :
 * détection automatique du fond aux 4 coins + volume bombé central + micro-relief lumineux. */
function computeDepthMap(img) {
  const canvas = document.createElement('canvas');
  canvas.width = GRID_X + 1;
  canvas.height = GRID_Y + 1;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width;
  const h = canvas.height;

  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const idx of corners) {
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const raw = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const domeY = Math.sin(v * Math.PI);
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const domeX = Math.sin(u * Math.PI);
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3] / 255;

      const distBg =
        Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2) / 441.67;
      const fgMask = Math.min(1, Math.max(0.18, distBg * 2.4)) * a;
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const dome = Math.pow(Math.max(0, domeX * domeY), 0.58);
      raw[y * w + x] = dome * (0.48 + 0.52 * fgMask) + luma * 0.16 * dome;
    }
  }

  // Lissage gaussien léger (2 passes) pour un volume 3D sculptural sans facettes brutes
  const smooth = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass += 1) {
    const src = pass === 0 ? raw : smooth;
    const dst = pass === 0 ? smooth : raw;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            sum += src[ny * w + nx];
            cnt += 1;
          }
        }
        dst[y * w + x] = sum / cnt;
      }
    }
  }
  return raw;
}

/* Construit un solide 3D fermé (face avant sculptée + dos sculpté + tranche 3D) */
function buildSculptedSolid(depthMap, reliefStrength) {
  const w = GRID_X + 1;
  const h = GRID_Y + 1;
  const aspectW = 0.82;
  const aspectH = 1.04;
  const baseThick = 0.045;
  const maxRelief = 0.28 * reliefStrength;

  const positions = [];
  const uvs = [];
  const indices = [];

  // 1. Face avant (+Z)
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const py = (0.5 - v) * 2 * aspectH;
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const px = (u - 0.5) * 2 * aspectW;
      const pz = baseThick + depthMap[y * w + x] * maxRelief;
      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  // 2. Face arrière (-Z)
  const backOffset = w * h;
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const py = (0.5 - v) * 2 * aspectH;
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const px = (u - 0.5) * 2 * aspectW;
      const pz = -(baseThick + depthMap[y * w + x] * maxRelief * 0.72);
      positions.push(px, py, pz);
      uvs.push(1 - u, v);
    }
  }

  // Triangles face avant
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const i0 = y * w + x;
      const i1 = i0 + 1;
      const i2 = i0 + w;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  // Triangles face arrière (ordre inversé)
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const i0 = backOffset + y * w + x;
      const i1 = i0 + 1;
      const i2 = i0 + w;
      const i3 = i2 + 1;
      indices.push(i0, i1, i2, i1, i3, i2);
    }
  }

  // Tranche périmétrique fermée (haut, bas, gauche, droite)
  const edgeStartIndex = indices.length;
  for (let x = 0; x < w - 1; x += 1) {
    const tf0 = x;
    const tf1 = x + 1;
    const tb0 = backOffset + x;
    const tb1 = backOffset + x + 1;
    indices.push(tf0, tf1, tb0, tf1, tb1, tb0);

    const bf0 = (h - 1) * w + x;
    const bf1 = bf0 + 1;
    const bb0 = backOffset + bf0;
    const bb1 = backOffset + bf1;
    indices.push(bf0, bb0, bf1, bf1, bb0, bb1);
  }
  for (let y = 0; y < h - 1; y += 1) {
    const lf0 = y * w;
    const lf1 = (y + 1) * w;
    const lb0 = backOffset + lf0;
    const lb1 = backOffset + lf1;
    indices.push(lf0, lb0, lf1, lf1, lb0, lb1);

    const rf0 = y * w + (w - 1);
    const rf1 = (y + 1) * w + (w - 1);
    const rb0 = backOffset + rf0;
    const rb1 = backOffset + rf1;
    indices.push(rf0, rf1, rb0, rf1, rb1, rb0);
  }

  // Calcul des vraies normales 3D par sommet
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;

    const ax = positions[ib] - positions[ia];
    const ay = positions[ib + 1] - positions[ia + 1];
    const az = positions[ib + 2] - positions[ia + 2];
    const bx = positions[ic] - positions[ia];
    const by = positions[ic + 1] - positions[ia + 1];
    const bz = positions[ic + 2] - positions[ia + 2];

    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;

    normals[ia] += nx;
    normals[ia + 1] += ny;
    normals[ia + 2] += nz;
    normals[ib] += nx;
    normals[ib + 1] += ny;
    normals[ib + 2] += nz;
    normals[ic] += nx;
    normals[ic + 1] += ny;
    normals[ic + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const len =
      Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }

  return {
    positions: new Float32Array(positions),
    normals,
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
    edgeStartIndex
  };
}

function uploadTexture(gl, img) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function Real3DViewer({
  image,
  angles3D = [],
  spinMode = '180',
  autoRotate = true,
  zoom = 1,
  relief = 1,
  heightClass = 'h-[340px] sm:h-[420px] lg:h-[460px]'
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    yaw: 0,
    pitch: 0.08,
    velX: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    time: 0
  });
  const propsRef = useRef({ spinMode, autoRotate, zoom, relief });
  propsRef.current = { spinMode, autoRotate, zoom, relief };

  const [angleDeg, setAngleDeg] = useState(0);
  const [webglError, setWebglError] = useState(false);

  const sources =
    Array.isArray(angles3D) && angles3D.length >= 2
      ? angles3D
      : image
        ? [image]
        : [];
  const sourcesKey = sources.join('|');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sources.length === 0) {
      return undefined;
    }
    const gl =
      canvas.getContext('webgl', { antialias: true, alpha: true }) ||
      canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
    if (!gl) {
      setWebglError(true);
      return undefined;
    }

    const prog = createProgram(gl);
    if (!prog) {
      setWebglError(true);
      return undefined;
    }

    let cancelled = false;
    let rafId = 0;
    const textures = [];
    let buffers = null;
    let edgeStart = 0;
    let totalIndices = 0;

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aNorm = gl.getAttribLocation(prog, 'aNorm');
    const aUv = gl.getAttribLocation(prog, 'aUv');
    const uMvp = gl.getUniformLocation(prog, 'uMvp');
    const uNormMat = gl.getUniformLocation(prog, 'uNormMat');
    const uTexA = gl.getUniformLocation(prog, 'uTexA');
    const uTexB = gl.getUniformLocation(prog, 'uTexB');
    const uBlend = gl.getUniformLocation(prog, 'uBlend');
    const uIsEdge = gl.getUniformLocation(prog, 'uIsEdge');

    Promise.all(sources.map(loadImage))
      .then((imgs) => {
        if (cancelled || !imgs.length) {
          return;
        }
        const depthMap = computeDepthMap(imgs[0]);
        const solid = buildSculptedSolid(depthMap, propsRef.current.relief);
        edgeStart = solid.edgeStartIndex;
        totalIndices = solid.indices.length;

        const posBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, solid.positions, gl.STATIC_DRAW);

        const normBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
        gl.bufferData(gl.ARRAY_BUFFER, solid.normals, gl.STATIC_DRAW);

        const uvBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
        gl.bufferData(gl.ARRAY_BUFFER, solid.uvs, gl.STATIC_DRAW);

        const idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, solid.indices, gl.STATIC_DRAW);

        buffers = { posBuf, normBuf, uvBuf, idxBuf };
        for (const im of imgs) {
          textures.push(uploadTexture(gl, im));
        }

        let frameCount = 0;
        const render = () => {
          if (cancelled) {
            return;
          }
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
          const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }

          const st = stateRef.current;
          const { spinMode: mode, autoRotate: auto, zoom: z } = propsRef.current;

          if (!st.dragging) {
            if (Math.abs(st.velX) > 0.0004) {
              st.yaw += st.velX;
              st.velX *= 0.93;
            } else if (auto) {
              st.time += 0.016;
              if (mode === '360') {
                st.yaw += 0.012;
                st.pitch = 0.09 + Math.sin(st.time * 0.7) * 0.05;
              } else {
                // Rotation 3D fluide sur un vrai arc de 180° (-90° à +90°)
                st.yaw = Math.sin(st.time * 0.65) * 1.48;
                st.pitch = 0.08 + Math.cos(st.time * 0.5) * 0.07;
              }
            }
          }

          if (mode === '180' && st.dragging) {
            st.yaw = Math.max(-1.57, Math.min(1.57, st.yaw));
          }

          gl.viewport(0, 0, cw, ch);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST);
          gl.useProgram(prog);

          const proj = mat4Perspective(
            (38 * Math.PI) / 180,
            cw / ch,
            0.1,
            25
          );
          const { mv, normMat } = buildModelView(st.yaw, st.pitch, z);
          const mvp = mat4Multiply(proj, mv);

          gl.uniformMatrix4fv(uMvp, false, mvp);
          gl.uniformMatrix3fv(uNormMat, false, normMat);

          // Choix intelligent des 2 textures les plus proches selon l'angle yaw (multi-angles)
          let idxA = 0;
          let idxB = 0;
          let blend = 0;
          if (textures.length >= 2) {
            const normAngle =
              (((st.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) /
              (Math.PI * 2);
            const pos = normAngle * textures.length;
            idxA = Math.floor(pos) % textures.length;
            idxB = (idxA + 1) % textures.length;
            blend = pos - Math.floor(pos);
          }

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, textures[idxA]);
          gl.uniform1i(uTexA, 0);

          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, textures[idxB]);
          gl.uniform1i(uTexB, 1);
          gl.uniform1f(uBlend, blend);

          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.posBuf);
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normBuf);
          gl.enableVertexAttribArray(aNorm);
          gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uvBuf);
          gl.enableVertexAttribArray(aUv);
          gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idxBuf);

          // Faces avant & arrière texturées en 3D
          gl.uniform1f(uIsEdge, 0.0);
          gl.drawElements(gl.TRIANGLES, edgeStart, gl.UNSIGNED_SHORT, 0);

          // Tranche latérale solide 3D
          gl.uniform1f(uIsEdge, 1.0);
          gl.drawElements(
            gl.TRIANGLES,
            totalIndices - edgeStart,
            gl.UNSIGNED_SHORT,
            edgeStart * 2
          );

          frameCount += 1;
          if (frameCount % 8 === 0) {
            const deg = Math.round(((st.yaw * 180) / Math.PI) % 360);
            setAngleDeg(deg);
          }

          rafId = window.requestAnimationFrame(render);
        };

        rafId = window.requestAnimationFrame(render);
      })
      .catch(() => setWebglError(true));

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      textures.forEach((t) => gl.deleteTexture(t));
      if (buffers) {
        gl.deleteBuffer(buffers.posBuf);
        gl.deleteBuffer(buffers.normBuf);
        gl.deleteBuffer(buffers.uvBuf);
        gl.deleteBuffer(buffers.idxBuf);
      }
      gl.deleteProgram(prog);
    };
  }, [sourcesKey, relief]);

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.velX = 0;
  };

  const onPointerMove = (e) => {
    if (!stateRef.current.dragging) {
      return;
    }
    const dx = e.clientX - stateRef.current.lastX;
    const dy = e.clientY - stateRef.current.lastY;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.yaw += dx * 0.011;
    stateRef.current.pitch = Math.max(
      -0.65,
      Math.min(0.65, stateRef.current.pitch + dy * 0.008)
    );
    stateRef.current.velX = dx * 0.0055;
  };

  const onPointerUp = () => {
    stateRef.current.dragging = false;
  };

  if (webglError) {
    return (
      <div
        className={`w-full ${heightClass} rounded-xl bg-[#EAE2D2] flex items-center justify-center overflow-hidden`}
      >
        <img
          src={image}
          alt="Aperçu produit"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      data-no-swipe="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ touchAction: 'none' }}
      className={`relative w-full ${heightClass} rounded-xl bg-gradient-to-b from-[#EAE2D2]/85 via-[#F4EFE4] to-[#E5DBCA]/90 border border-[#4E4634]/12 overflow-hidden cursor-grab active:cursor-grabbing select-none`}
    >
      {/* Socle d'ombre 3D doux */}
      <div
        className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 w-44 sm:w-56 h-7 rounded-full blur-md"
        style={{ background: 'rgba(28, 25, 20, 0.16)' }}
        aria-hidden="true"
      />
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF7F0]/75 backdrop-blur-sm border border-[#4E4634]/15 text-[10px] font-medium text-[#1C1914]">
        <span>
          {sources.length >= 2
            ? `3D WebGL · ${sources.length} angles`
            : `3D WebGL · Volume ${spinMode}°`}
        </span>
        <span className="text-[#665E4E] font-mono">{angleDeg}°</span>
      </div>
      <span className="pointer-events-none absolute bottom-2.5 right-3 text-[9.5px] uppercase tracking-[0.14em] text-[#665E4E] bg-[#FAF7F0]/70 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-[#4E4634]/12">
        Glissez pour tourner en 3D
      </span>
    </div>
  );
}
