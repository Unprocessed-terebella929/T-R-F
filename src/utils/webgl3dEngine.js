import {
  QUALITY_PROFILES,
  buildModelView,
  mat4Multiply,
  mat4Perspective
} from './webgl3dShaders.js';

const ASPECT_W = 0.82;
const ASPECT_H = 1.04;
const BASE_THICKNESS = 0.045;
const BACK_RELIEF_RATIO = 0.72;
const FOV_DEGREES = 38;
const NEAR_CLIP = 0.1;
const FAR_CLIP = 25;

function sampleCornerBg(data, w, h) {
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, (h * w - 1) * 4];
  let r = 0;
  let g = 0;
  let b = 0;
  corners.forEach((idx) => {
    r += data[idx];
    g += data[idx + 1];
    b += data[idx + 2];
  });
  return { r: r / 4, g: g / 4, b: b / 4 };
}

function buildRawDepth(data, dims, bg) {
  const { w, h } = dims;
  const raw = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const ny = (y / (h - 1)) * 2 - 1;
    const domeY = Math.max(0, 1 - ny * ny);
    for (let x = 0; x < w; x += 1) {
      const nx = (x / (w - 1)) * 2 - 1;
      const domeX = Math.max(0, 1 - nx * nx);
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3] / 255;
      const distBg =
        Math.hypot(r - bg.r, g - bg.g, b - bg.b) / (255 * Math.SQRT2);
      const fgMask = Math.min(1, Math.max(0.18, distBg * 2.4)) * a;
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const dome = Math.pow(Math.max(0, domeX * domeY), 0.58);
      raw[y * w + x] = dome * (0.48 + 0.52 * fgMask) + luma * 0.16 * dome;
    }
  }
  return raw;
}

function averageNeighbors(grid, x, y) {
  const { src, w, h } = grid;
  let sum = 0;
  let cnt = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) {
      continue;
    }
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx;
      if (nx >= 0 && nx < w) {
        sum += src[ny * w + nx];
        cnt += 1;
      }
    }
  }
  return sum / cnt;
}

function blurDepthPass(src, dst, dims) {
  const { w, h } = dims;
  const grid = { src, w, h };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      dst[y * w + x] = averageNeighbors(grid, x, y);
    }
  }
}

export function computeDepthMap(img, profile) {
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const dims = { w, h };
  const raw = buildRawDepth(data, dims, sampleCornerBg(data, w, h));
  const smooth = new Float32Array(w * h);
  blurDepthPass(raw, smooth, dims);
  blurDepthPass(smooth, raw, dims);
  return raw;
}

function pushFaceVertices(mesh, grid, opts) {
  const { positions, uvs } = mesh;
  const { depthMap, w, h } = grid;
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    const py = (0.5 - v) * 2 * ASPECT_H;
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const px = (u - 0.5) * 2 * ASPECT_W;
      const pz =
        opts.zSign * (BASE_THICKNESS + depthMap[y * w + x] * opts.scaleZ);
      positions.push(px, py, pz);
      uvs.push(opts.flipU ? 1 - u : u, v);
    }
  }
}

function pushFaceTriangles(indices, grid, face) {
  const { w, h } = grid;
  const { offset, flip } = face;
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const i0 = offset + y * w + x;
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

function pushSideEdges(indices, grid, backOffset) {
  const { w, h } = grid;
  for (let x = 0; x < w - 1; x += 1) {
    const tf0 = x;
    const tf1 = x + 1;
    indices.push(tf0, tf1, backOffset + tf0, tf1, backOffset + tf1, backOffset + tf0);
    const bf0 = (h - 1) * w + x;
    const bf1 = bf0 + 1;
    indices.push(bf0, backOffset + bf0, bf1, bf1, backOffset + bf0, backOffset + bf1);
  }
  for (let y = 0; y < h - 1; y += 1) {
    const lf0 = y * w;
    const lf1 = (y + 1) * w;
    indices.push(lf0, backOffset + lf0, lf1, lf1, backOffset + lf0, backOffset + lf1);
    const rf0 = y * w + (w - 1);
    const rf1 = (y + 1) * w + (w - 1);
    indices.push(rf0, rf1, backOffset + rf0, rf1, backOffset + rf1, backOffset + rf0);
  }
}

function addTriangleNormal(normals, positions, tri) {
  const { ia, ib, ic } = tri;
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

function computeVertexNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    addTriangleNormal(normals, positions, {
      ia: indices[i] * 3,
      ib: indices[i + 1] * 3,
      ic: indices[i + 2] * 3
    });
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

export function buildSculptedSolid(depthMap, reliefStrength, profile) {
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const maxRelief = profile.reliefScale * reliefStrength;
  const mesh = { positions: [], uvs: [] };
  const grid = { depthMap, w, h };
  const indices = [];

  pushFaceVertices(mesh, grid, { zSign: 1, scaleZ: maxRelief, flipU: false });
  pushFaceVertices(mesh, grid, {
    zSign: -1,
    scaleZ: maxRelief * BACK_RELIEF_RATIO,
    flipU: true
  });

  const backOffset = w * h;
  pushFaceTriangles(indices, grid, { offset: 0, flip: false });
  pushFaceTriangles(indices, grid, { offset: backOffset, flip: true });
  const edgeStartIndex = indices.length;
  pushSideEdges(indices, grid, backOffset);

  return {
    positions: new Float32Array(mesh.positions),
    normals: computeVertexNormals(mesh.positions, indices),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint16Array(indices),
    edgeStartIndex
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
    uIsEdge: gl.getUniformLocation(prog, 'uIsEdge'),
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
    st.pitch = 0.09 + Math.sin(st.time * 0.7) * 0.06;
    return;
  }
  st.yaw = Math.sin(st.time * 0.65) * 1.48;
  st.pitch = 0.08 + Math.cos(st.time * 0.5) * 0.07;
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
  const profile = QUALITY_PROFILES[props.quality] || QUALITY_PROFILES.standard;
  const { cw, ch } = syncCanvasSize(canvas, profile.maxDpr);
  updateMotionState(st, props);
  gl.viewport(0, 0, cw, ch);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(prog);

  const proj = mat4Perspective({
    fovRad: (FOV_DEGREES * Math.PI) / 180,
    aspect: cw / ch,
    near: NEAR_CLIP,
    far: FAR_CLIP
  });
  const { mv, normMat } = buildModelView(st.yaw, st.pitch, props.zoom);
  gl.uniformMatrix4fv(locs.uMvp, false, mat4Multiply(proj, mv));
  gl.uniformMatrix3fv(locs.uNormMat, false, normMat);
  gl.uniform1f(locs.uLightPreset, Number(props.lightPreset || 0));
  gl.uniform1f(locs.uQuality, props.quality === 'hd' ? 1.0 : 0.0);
  gl.uniform1f(locs.uTime, st.time);
  applyFrameTextures(gl, locs, { textures, yaw: st.yaw });
  bindMeshAttributes(gl, locs, buffers);

  gl.uniform1f(locs.uIsEdge, 0.0);
  gl.drawElements(gl.TRIANGLES, ctx.edgeStart, gl.UNSIGNED_SHORT, 0);
  gl.uniform1f(locs.uIsEdge, 1.0);
  gl.drawElements(
    gl.TRIANGLES,
    ctx.totalIndices - ctx.edgeStart,
    gl.UNSIGNED_SHORT,
    ctx.edgeStart * 2
  );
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
