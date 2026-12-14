import { isolateProductCanvas } from './productMatting.js';
import {
  QUALITY_PROFILES,
  buildModelView,
  mat4Multiply,
  mat4Perspective
} from './webgl3dShaders.js';

const MAX_WORLD_AXIS = 0.94;
const BACK_RELIEF_RATIO = 0.94;
const SHOULDER_DEPTH_RATIO = 0.34;
const FLANK_BULGE_WORLD = 0.042;
const FOV_DEGREES = 38;
const NEAR_CLIP = 0.1;
const FAR_CLIP = 25;
const MASK_CULL_THRESHOLD = 0.06;
const ACTIVE_CELL_THRESHOLD = 0.22;

function computeEllipticalGeodesicDome(mask, w, h) {
  const total = w * h;
  let dist = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    dist[i] = mask[i] > 0.14 ? 1.0 : 0.0;
  }
  const passes = Math.max(10, Math.round(Math.min(w, h) * 0.26));
  for (let p = 0; p < passes; p += 1) {
    const next = new Float32Array(total);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        if (mask[idx] <= 0.1) {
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
    if (dist[i] > maxD) maxD = dist[i];
  }

  // Elliptical rounded cross-section: gives full volume at 3/4 (45°) and profile (90°) flanks
  const dome = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const norm = Math.min(1, dist[i] / maxD);
    const inv = 1 - Math.min(1, norm * 1.18);
    const ellip = Math.sqrt(Math.max(0, 1 - inv * inv));
    dome[i] = ellip * 0.78 + Math.pow(norm, 0.52) * 0.22;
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

// Builds an inward-propagated UV table so every contour & flank vertex samples opaque product texture (zero transparent edge dropout!)
function buildInwardOpaqueUvField(mask, w, h) {
  const total = w * h;
  const safeU = new Float32Array(total);
  const safeV = new Float32Array(total);
  const valid = new Uint8Array(total);

  for (let y = 0; y < h; y += 1) {
    const v = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const u = x / Math.max(1, w - 1);
      safeU[idx] = u;
      safeV[idx] = v;
      // Only treat solidly interior texels (mask >= 0.88 and surrounded by opaque neighbors) as seed UVs
      if (
        mask[idx] >= 0.88 &&
        x > 1 &&
        x < w - 2 &&
        y > 1 &&
        y < h - 2 &&
        mask[idx - 1] >= 0.72 &&
        mask[idx + 1] >= 0.72 &&
        mask[idx - w] >= 0.72 &&
        mask[idx + w] >= 0.72
      ) {
        valid[idx] = 1;
      }
    }
  }

  // Propagate interior opaque UVs outward by 6 rings to cover all contour & flank bevel vertices
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];
  for (let ring = 0; ring < 7; ring += 1) {
    const nextValid = new Uint8Array(valid);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x;
        if (valid[idx]) continue;
        let uSum = 0;
        let vSum = 0;
        let cnt = 0;
        for (let d = 0; d < dirs.length; d += 1) {
          const nx = x + dirs[d][0];
          const ny = y + dirs[d][1];
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && valid[ny * w + nx]) {
            uSum += safeU[ny * w + nx];
            vSum += safeV[ny * w + nx];
            cnt += 1;
          }
        }
        if (cnt > 0) {
          safeU[idx] = uSum / cnt;
          safeV[idx] = vSum / cnt;
          nextValid[idx] = 1;
        }
      }
    }
    valid.set(nextValid);
  }

  return { safeU, safeV };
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
    luma[i] =
      (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
  }

  const lumaBlur = new Float32Array(total);
  const lumaBlur2 = new Float32Array(total);
  blurScalarPass(luma, lumaBlur, w, h);
  blurScalarPass(lumaBlur, lumaBlur2, w, h);

  const dome = computeEllipticalGeodesicDome(mask, w, h);
  const rawDepth = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    if (mask[i] <= MASK_CULL_THRESHOLD) {
      rawDepth[i] = 0;
      continue;
    }
    const edgeProfile = Math.sqrt(Math.min(1, Math.max(0, (mask[i] - 0.04) / 0.86)));
    // Combine anatomical rounded dome + local surface topography folds/creases
    const microFold = (luma[i] - lumaBlur2[i]) * 0.45;
    const baseShading = (lumaBlur[i] - 0.35) * 0.16;
    const combined = Math.max(
      0.04,
      dome[i] * 0.84 + (baseShading + microFold) * Math.max(0.32, dome[i])
    );
    rawDepth[i] = edgeProfile * combined;
  }

  const smooth = new Float32Array(total);
  blurScalarPass(rawDepth, smooth, w, h);
  blurScalarPass(smooth, rawDepth, w, h);

  const { safeU, safeV } = buildInwardOpaqueUvField(mask, w, h);

  const srcW = isolatedSource.width || w;
  const srcH = isolatedSource.height || h;
  const ratio = srcW / Math.max(1, srcH);
  const aspectW = ratio >= 1 ? MAX_WORLD_AXIS : MAX_WORLD_AXIS * ratio;
  const aspectH = ratio >= 1 ? MAX_WORLD_AXIS / ratio : MAX_WORLD_AXIS;

  return { depth: rawDepth, mask, safeU, safeV, aspectW, aspectH };
}

function snapContourPosition(x, y, grid) {
  const { mask, w, h, aspectW, aspectH } = grid;
  let u = x / (w - 1);
  let v = y / (h - 1);
  const idx = y * w + x;
  const m = mask[idx];

  // Pull sub-threshold perimeter vertices tightly onto the mask iso-contour so front & back meet seamlessly at Z=0
  if (m < 0.45 && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
    const gx = mask[idx + 1] - mask[idx - 1];
    const gy = mask[idx + w] - mask[idx - w];
    const gLen = Math.hypot(gx, gy);
    if (gLen > 0.04) {
      const pull = ((0.45 - m) * 0.68) / gLen;
      u = Math.min(1, Math.max(0, u + (gx * pull) / (w - 1)));
      v = Math.min(1, Math.max(0, v + (gy * pull) / (h - 1)));
    }
  }
  return {
    px: (u - 0.5) * 2 * aspectW,
    py: (0.5 - v) * 2 * aspectH
  };
}

function buildActiveVertexMap(mask, w, h) {
  const active = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const b = y * w + x;
      const maxM = Math.max(mask[b], mask[b + 1], mask[b + w], mask[b + w + 1]);
      if (maxM >= ACTIVE_CELL_THRESHOLD) {
        active[b] = 1;
        active[b + 1] = 1;
        active[b + w] = 1;
        active[b + w + 1] = 1;
      }
    }
  }
  return active;
}

function pushSilhouetteFaceVertices(mesh, grid, opts) {
  const { positions, uvs } = mesh;
  const { depth, mask, activeVerts, safeU, safeV, w, h } = grid;
  const shoulderMin = opts.scaleZ * SHOULDER_DEPTH_RATIO;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const m = mask[idx];
      const isAct = activeVerts ? activeVerts[idx] === 1 : m > MASK_CULL_THRESHOLD;
      const { px, py } = snapContourPosition(x, y, grid);
      // Full 3D shoulder + volumetric dome thickness on all active product vertices; 0 on culled outer background
      const domeZ = depth[idx] * opts.scaleZ;
      const halfZ = !isAct
        ? 0
        : Math.max(shoulderMin, shoulderMin * 0.55 + domeZ * 0.85);
      positions.push(px, py, opts.zSign * halfZ);
      const texU = safeU ? safeU[idx] : x / (w - 1);
      const texV = safeV ? safeV[idx] : y / (h - 1);
      uvs.push(opts.flipU ? 1 - texU : texU, texV);
    }
  }
}

function pushCulledSilhouetteTriangles(indices, grid, face) {
  const { mask, w, h } = grid;
  const { offset, flip } = face;
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const base = y * w + x;
      const m0 = mask[base];
      const m1 = mask[base + 1];
      const m2 = mask[base + w];
      const m3 = mask[base + w + 1];
      const maxMask = Math.max(m0, m1, m2, m3);
      if (maxMask < 0.22) {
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

// Build true 3D multi-ring curved lateral side-walls along every top, bottom, left & right silhouette boundary!
function pushWatertightFlankStitchTriangles(mesh, indices, grid, backOffset, ringsCount = 4) {
  const { mask, w, h } = grid;
  const { positions, uvs } = mesh;

  const isActiveCell = (cx, cy) => {
    if (cx < 0 || cx >= w - 1 || cy < 0 || cy >= h - 1) return false;
    const b = cy * w + cx;
    return Math.max(mask[b], mask[b + 1], mask[b + w], mask[b + w + 1]) >= ACTIVE_CELL_THRESHOLD;
  };

  // Cache intermediate curved ring vertices per (gridVertexIdx, ringStep) so adjacent lateral faces share smooth normals
  const ringVertCache = new Map();
  const getFlankRingVertex = (vIdx, step, stepsTotal, outNx, outNy) => {
    if (step === 0) return vIdx;
    if (step === stepsTotal) return backOffset + vIdx;
    const key = `${vIdx}_${step}_${Math.round(outNx * 10)}_${Math.round(outNy * 10)}`;
    const cached = ringVertCache.get(key);
    if (cached !== undefined) return cached;

    const fx = positions[vIdx * 3];
    const fy = positions[vIdx * 3 + 1];
    const fz = positions[vIdx * 3 + 2];
    const bz = positions[(backOffset + vIdx) * 3 + 2];

    // Semi-elliptical angle theta from +PI/2 (front shoulder) through 0 (90° lateral equator) to -PI/2 (back shoulder)
    const t = step / stepsTotal;
    const theta = (0.5 - t) * Math.PI;
    const bulge = Math.cos(theta) * FLANK_BULGE_WORLD;
    const halfSpan = (fz - bz) * 0.5;
    const midZ = (fz + bz) * 0.5;
    const pz = midZ + Math.sin(theta) * halfSpan;

    const newIdx = positions.length / 3;
    positions.push(fx + outNx * bulge, fy + outNy * bulge, pz);
    const fu = uvs[vIdx * 2];
    const fv = uvs[vIdx * 2 + 1];
    uvs.push(fu, fv);
    ringVertCache.set(key, newIdx);
    return newIdx;
  };

  const emitCurvedEdgeStrip = (fA, fB, outNx, outNy) => {
    for (let s = 0; s < ringsCount; s += 1) {
      const rA0 = getFlankRingVertex(fA, s, ringsCount, outNx, outNy);
      const rB0 = getFlankRingVertex(fB, s, ringsCount, outNx, outNy);
      const rA1 = getFlankRingVertex(fA, s + 1, ringsCount, outNx, outNy);
      const rB1 = getFlankRingVertex(fB, s + 1, ringsCount, outNx, outNy);
      indices.push(rA0, rB0, rA1, rB0, rB1, rA1);
    }
  };

  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      if (!isActiveCell(x, y)) continue;
      const b = y * w + x;
      // Top side-wall (+Y outward normal)
      if (!isActiveCell(x, y - 1)) {
        emitCurvedEdgeStrip(b, b + 1, 0, 1);
      }
      // Bottom side-wall (-Y outward normal)
      if (!isActiveCell(x, y + 1)) {
        emitCurvedEdgeStrip(b + w + 1, b + w, 0, -1);
      }
      // Left side-wall (-X outward normal)
      if (!isActiveCell(x - 1, y)) {
        emitCurvedEdgeStrip(b + w, b, -1, 0);
      }
      // Right side-wall (+X outward normal)
      if (!isActiveCell(x + 1, y)) {
        emitCurvedEdgeStrip(b + 1, b + w + 1, 1, 0);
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
  const safeU = isLegacyArray ? null : depthData.safeU;
  const safeV = isLegacyArray ? null : depthData.safeV;
  const aspectW = isLegacyArray ? 0.86 : depthData.aspectW;
  const aspectH = isLegacyArray ? 0.96 : depthData.aspectH;

  const maxRelief = profile.reliefScale * reliefStrength;
  const activeVerts = buildActiveVertexMap(mask, w, h);
  const mesh = { positions: [], uvs: [] };
  const grid = { depth, mask, activeVerts, safeU, safeV, w, h, aspectW, aspectH };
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
  const ringsCount = profile.flankRings || 4;
  pushCulledSilhouetteTriangles(indices, grid, { offset: 0, flip: false });
  const pureFrontCount = indices.length;
  pushWatertightFlankStitchTriangles(mesh, indices, grid, backOffset, ringsCount);
  const frontIndexCount = indices.length;
  pushCulledSilhouetteTriangles(indices, grid, {
    offset: backOffset,
    flip: true
  });

  const IndexArray =
    mesh.positions.length / 3 > 65535 ? Uint32Array : Uint16Array;

  return {
    positions: new Float32Array(mesh.positions),
    normals: computeVertexNormals(mesh.positions, indices),
    uvs: new Float32Array(mesh.uvs),
    indices: new IndexArray(indices),
    pureFrontCount,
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
  if (!autoRotate) return;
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

function syncCanvasResolution(gl, canvas, maxDpr) {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  return w / h;
}

export function drawSculptedFrame(ctx) {
  const { gl, canvas, prog, locs, buffers, textures, totalIndices, st, props } =
    ctx;
  const profile = QUALITY_PROFILES[props.quality] || QUALITY_PROFILES.standard;
  const aspect = syncCanvasResolution(gl, canvas, profile.maxDpr);

  updateMotionState(st, props);
  const floatY = Math.sin(st.time * 1.4) * 0.018;

  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(prog);

  const proj = mat4Perspective({
    fovRad: (FOV_DEGREES * Math.PI) / 180,
    aspect,
    near: NEAR_CLIP,
    far: FAR_CLIP
  });
  const { mv, normMat } = buildModelView(st.yaw, st.pitch, props.zoom, floatY);
  const mvp = mat4Multiply(proj, mv);

  gl.uniformMatrix4fv(locs.uMvp, false, mvp);
  gl.uniformMatrix3fv(locs.uNormMat, false, normMat);
  gl.uniform1f(locs.uLightPreset, props.lightPreset || 0);
  gl.uniform1f(locs.uQuality, props.quality === 'hd' ? 1.0 : 0.0);
  gl.uniform1f(locs.uTime, st.time);

  const { idxA, idxB, blend } = selectBlendTextures(textures, st.yaw);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, textures[idxA]);
  gl.uniform1i(locs.uTexA, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, textures[idxB]);
  gl.uniform1i(locs.uTexB, 1);
  gl.uniform1f(locs.uBlend, blend);

  bindMeshAttributes(gl, locs, buffers);
  gl.drawElements(gl.TRIANGLES, totalIndices, gl.UNSIGNED_SHORT, 0);
}

export function cleanupWebGLResources({ gl, prog, buffers, textures }) {
  if (!gl) return;
  (textures || []).forEach((t) => t && gl.deleteTexture(t));
  if (buffers) {
    Object.values(buffers).forEach((b) => b && gl.deleteBuffer(b));
  }
  if (prog) gl.deleteProgram(prog);
}
