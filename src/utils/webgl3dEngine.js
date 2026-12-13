import { isolateProductCanvas } from './productMatting.js';
import {
  QUALITY_PROFILES,
  buildModelView,
  mat4Multiply,
  mat4Perspective
} from './webgl3dShaders.js';

const MAX_WORLD_AXIS = 0.96;
const CONTOUR_PINCH_THICK = 0.008;
const BACK_RELIEF_RATIO = 0.82;
const FOV_DEGREES = 38;
const NEAR_CLIP = 0.1;
const FAR_CLIP = 25;
const MASK_CULL_THRESHOLD = 0.025;

function computeGeodesicDome(mask, w, h) {
  const total = w * h;
  let dist = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    dist[i] = mask[i] > 0.1 ? 1.0 : 0.0;
  }
  const passes = Math.max(8, Math.round(Math.min(w, h) * 0.22));
  for (let p = 0; p < passes; p += 1) {
    const next = new Float32Array(total);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        if (mask[idx] <= 0.08) {
          next[idx] = 0;
          continue;
        }
        const minOrth = Math.min(
          dist[idx - 1],
          dist[idx + 1],
          dist[idx - w],
          dist[idx + w]
        );
        const minDiag = Math.min(
          dist[idx - w - 1],
          dist[idx - w + 1],
          dist[idx + w - 1],
          dist[idx + w + 1]
        );
        next[idx] = Math.min(minOrth + 1.0, minDiag + 1.414);
      }
    }
    dist = next;
  }

  let maxD = 0.001;
  for (let i = 0; i < total; i += 1) {
    if (dist[i] > maxD) {
      maxD = dist[i];
    }
  }
  const dome = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    dome[i] = Math.pow(dist[i] / maxD, 0.58);
  }
  return dome;
}

function blurScalarPass(src, dst, w, h) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx >= 0 && nx < w) {
            sum += src[ny * w + nx];
            cnt += 1;
          }
        }
      }
      dst[y * w + x] = sum / cnt;
    }
  }
}

export function prepareIsolatedFrames(imgs, profile, autoCutout = true) {
  return imgs.map((im) =>
    isolateProductCanvas(im, profile.maxTexSize, autoCutout)
  );
}

export function computeDepthMap(isolatedSource, profile) {
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(isolatedSource, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const total = w * h;
  const mask = new Float32Array(total);
  const luma = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    mask[i] = data[idx + 3] / 255;
    luma[i] = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
  }

  const dome = computeGeodesicDome(mask, w, h);
  const rawDepth = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const m = Math.pow(mask[i], 0.75);
    rawDepth[i] = m * (dome[i] * 0.8 + luma[i] * 0.2 * Math.max(0.25, dome[i]));
  }

  const smooth = new Float32Array(total);
  blurScalarPass(rawDepth, smooth, w, h);
  blurScalarPass(smooth, rawDepth, w, h);

  const srcW = isolatedSource.width || w;
  const srcH = isolatedSource.height || h;
  const ratio = srcW / Math.max(1, srcH);
  const aspectW = ratio >= 1 ? MAX_WORLD_AXIS : MAX_WORLD_AXIS * ratio;
  const aspectH = ratio >= 1 ? MAX_WORLD_AXIS / ratio : MAX_WORLD_AXIS;

  return { depth: rawDepth, mask, aspectW, aspectH };
}

function pushSilhouetteFaceVertices(mesh, grid, opts) {
  const { positions, uvs } = mesh;
  const { depth, mask, w, h, aspectW, aspectH } = grid;
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const py = (0.5 - v) * 2 * aspectH;
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const px = (u - 0.5) * 2 * aspectW;
      const idx = y * w + x;
      const m = mask[idx];
      // Taper thickness to 0 right at the product silhouette contour: zero rectangular slab edge!
      const halfZ =
        m <= MASK_CULL_THRESHOLD
          ? 0
          : m * CONTOUR_PINCH_THICK + depth[idx] * opts.scaleZ;
      positions.push(px, py, opts.zSign * halfZ);
      uvs.push(opts.flipU ? 1 - u : u, v);
    }
  }
}

function pushCulledSilhouetteTriangles(indices, grid, face) {
  const { mask, w, h } = grid;
  const { offset, flip } = face;
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const base = y * w + x;
      const maxMask = Math.max(
        mask[base],
        mask[base + 1],
        mask[base + w],
        mask[base + w + 1]
      );
      if (maxMask < MASK_CULL_THRESHOLD) {
        continue;
      }
      const i0 = offset + base;
      const i1 = i0 + 1;
      const i2 = i0 + w;
      const i3 = i2 + 1;
      if (flip) {
        indices.push(i0, i1, i2, i1, i3, i2);
      } else {
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
  }
}

function computeVertexNormals(positions, indices) {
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
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

export function buildSculptedSolid(depthData, reliefStrength, profile) {
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const isLegacyArray = depthData instanceof Float32Array;
  const depth = isLegacyArray ? depthData : depthData.depth;
  const mask = isLegacyArray
    ? new Float32Array(w * h).fill(1)
    : depthData.mask;
  const aspectW = isLegacyArray ? 0.86 : depthData.aspectW;
  const aspectH = isLegacyArray ? 0.96 : depthData.aspectH;

  const maxRelief = profile.reliefScale * reliefStrength;
  const mesh = { positions: [], uvs: [] };
  const grid = { depth, mask, w, h, aspectW, aspectH };
  const indices = [];

  pushSilhouetteFaceVertices(mesh, grid, {
    zSign: 1,
    scaleZ: maxRelief,
    flipU: false
  });
  pushSilhouetteFaceVertices(mesh, grid, {
    zSign: -1,
    scaleZ: maxRelief * BACK_RELIEF_RATIO,
    flipU: true
  });

  const backOffset = w * h;
  pushCulledSilhouetteTriangles(indices, grid, { offset: 0, flip: false });
  const frontIndexCount = indices.length;
  pushCulledSilhouetteTriangles(indices, grid, {
    offset: backOffset,
    flip: true
  });

  return {
    positions: new Float32Array(mesh.positions),
    normals: computeVertexNormals(mesh.positions, indices),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint16Array(indices),
    frontIndexCount
  };
}

function createStaticBuffer(gl, target, data) {
  const buf = gl.createBuffer();
  gl.bindBuffer(target, buf);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buf;
}

export function createMeshBuffers(gl, solid) {
  return {
    posBuf: createStaticBuffer(gl, gl.ARRAY_BUFFER, solid.positions),
    normBuf: createStaticBuffer(gl, gl.ARRAY_BUFFER, solid.normals),
    uvBuf: createStaticBuffer(gl, gl.ARRAY_BUFFER, solid.uvs),
    idxBuf: createStaticBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, solid.indices)
  };
}

export function getProgramLocations(gl, prog) {
  return {
    aPos: gl.getAttribLocation(prog, 'aPos'),
    aNorm: gl.getAttribLocation(prog, 'aNorm'),
    aUv: gl.getAttribLocation(prog, 'aUv'),
    uMvp: gl.getUniformLocation(prog, 'uMvp'),
    uNormMat: gl.getUniformLocation(prog, 'uNormMat'),
    uTexA: gl.getUniformLocation(prog, 'uTexA'),
    uTexB: gl.getUniformLocation(prog, 'uTexB'),
    uBlend: gl.getUniformLocation(prog, 'uBlend'),
    uLightPreset: gl.getUniformLocation(prog, 'uLightPreset'),
    uQuality: gl.getUniformLocation(prog, 'uQuality'),
    uTime: gl.getUniformLocation(prog, 'uTime')
  };
}

function updateMotionState(st, props) {
  const { spinMode, autoRotate, speed } = props;
  if (st.dragging) {
    if (spinMode === '180') {
      st.yaw = Math.max(-1.57, Math.min(1.57, st.yaw));
    }
    return;
  }
  if (Math.abs(st.velX) > 0.0004) {
    st.yaw += st.velX;
    st.velX *= 0.93;
    return;
  }
  if (!autoRotate) {
    return;
  }
  const pace = speed || 1;
  st.time += 0.016 * pace;
  if (spinMode === '360') {
    st.yaw += 0.011 * pace;
    st.pitch = 0.07 + Math.sin(st.time * 0.7) * 0.05;
    return;
  }
  st.yaw = Math.sin(st.time * 0.65) * 1.46;
  st.pitch = 0.06 + Math.cos(st.time * 0.5) * 0.06;
}

function selectBlendTextures(textures, yaw) {
  if (textures.length < 2) {
    return { idxA: 0, idxB: 0, blend: 0 };
  }
  const tau = Math.PI * 2;
  const normAngle = (((yaw % tau) + tau) % tau) / tau;
  const pos = normAngle * textures.length;
  const idxA = Math.floor(pos) % textures.length;
  const idxB = (idxA + 1) % textures.length;
  return { idxA, idxB, blend: pos - Math.floor(pos) };
}

function bindMeshAttributes(gl, locs, buffers) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.posBuf);
  gl.enableVertexAttribArray(locs.aPos);
  gl.vertexAttribPointer(locs.aPos, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normBuf);
  gl.enableVertexAttribArray(locs.aNorm);
  gl.vertexAttribPointer(locs.aNorm, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uvBuf);
  gl.enableVertexAttribArray(locs.aUv);
  gl.vertexAttribPointer(locs.aUv, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idxBuf);
}

function syncCanvasSize(canvas, maxDpr) {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  return { cw, ch };
}

function applyFrameTextures(gl, locs, texCtx) {
  const { idxA, idxB, blend } = selectBlendTextures(texCtx.textures, texCtx.yaw);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texCtx.textures[idxA]);
  gl.uniform1i(locs.uTexA, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texCtx.textures[idxB]);
  gl.uniform1i(locs.uTexB, 1);
  gl.uniform1f(locs.uBlend, blend);
}

export function drawSculptedFrame(ctx) {
  const { gl, canvas, prog, locs, buffers, textures, st, props } = ctx;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }
  const profile = QUALITY_PROFILES[props.quality] || QUALITY_PROFILES.standard;
  const { cw, ch } = syncCanvasSize(canvas, profile.maxDpr);
  updateMotionState(st, props);
  // Subtle organic levitation (floating motion in open space)
  const floatY = Math.sin(st.time * 1.15) * 0.032;

  gl.viewport(0, 0, cw, ch);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(prog);

  const proj = mat4Perspective({
    fovRad: (FOV_DEGREES * Math.PI) / 180,
    aspect: cw / ch,
    near: NEAR_CLIP,
    far: FAR_CLIP
  });
  const { mv, normMat } = buildModelView(st.yaw, st.pitch, props.zoom, floatY);
  gl.uniformMatrix4fv(locs.uMvp, false, mat4Multiply(proj, mv));
  gl.uniformMatrix3fv(locs.uNormMat, false, normMat);
  gl.uniform1f(locs.uLightPreset, Number(props.lightPreset || 0));
  gl.uniform1f(locs.uQuality, props.quality === 'hd' ? 1.0 : 0.0);
  gl.uniform1f(locs.uTime, st.time);
  applyFrameTextures(gl, locs, { textures, yaw: st.yaw });
  bindMeshAttributes(gl, locs, buffers);

  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.FRONT);
  gl.drawElements(gl.TRIANGLES, ctx.totalIndices, gl.UNSIGNED_SHORT, 0);
  gl.cullFace(gl.BACK);
  gl.drawElements(gl.TRIANGLES, ctx.totalIndices, gl.UNSIGNED_SHORT, 0);
  gl.disable(gl.CULL_FACE);
}

export function cleanupWebGLResources(ctx) {
  const { gl, prog, buffers, textures } = ctx;
  textures.forEach((tex) => gl.deleteTexture(tex));
  if (buffers) {
    gl.deleteBuffer(buffers.posBuf);
    gl.deleteBuffer(buffers.normBuf);
    gl.deleteBuffer(buffers.uvBuf);
    gl.deleteBuffer(buffers.idxBuf);
  }
  gl.deleteProgram(prog);
}
