const WORK_MAX_DIM = 840;
const PADDING_RATIO = 0.065;
const TARGET_HOOK_TOP_RATIO = 0.024;
const MIN_CROP_SPAN = 16;

function colorDistWeighted(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.58 + db * db * 0.12);
}

function sampleCornerAnchor(data, w, h, x0, y0, spanX, spanY) {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  const xEnd = Math.min(w, x0 + spanX);
  const yEnd = Math.min(h, y0 + spanY);
  for (let y = Math.max(0, y0); y < yEnd; y += 2) {
    for (let x = Math.max(0, x0); x < xEnd; x += 2) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] >= 215) {
        rSum += data[idx];
        gSum += data[idx + 1];
        bSum += data[idx + 2];
        count += 1;
      }
    }
  }
  if (count === 0) {
    return null;
  }
  return { r: rSum / count, g: gSum / count, b: bSum / count };
}

function inspectPerimeterAndBilinearBg(data, w, h) {
  const buckets = new Map();
  const samples = [];
  let transparentCount = 0;
  let totalPerimeter = 0;

  const pushPixel = (x, y) => {
    const idx = (y * w + x) * 4;
    const a = data[idx + 3];
    totalPerimeter += 1;
    if (a < 215) {
      transparentCount += 1;
      return;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    samples.push({ r, g, b, x, y });
    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
    const prev = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
    prev.count += 1;
    prev.r += r;
    prev.g += g;
    prev.b += b;
    buckets.set(key, prev);
  };

  for (let x = 0; x < w; x += 2) {
    pushPixel(x, 0);
    pushPixel(x, h - 1);
    if (h > 3) {
      pushPixel(x, 1);
      pushPixel(x, h - 2);
    }
  }
  for (let y = 2; y < h - 2; y += 2) {
    pushPixel(0, y);
    pushPixel(w - 1, y);
    if (w > 3) {
      pushPixel(1, y);
      pushPixel(w - 2, y);
    }
  }

  const hasNativeAlpha =
    totalPerimeter > 0 && transparentCount / totalPerimeter >= 0.2;

  let best = { count: 0, r: 245, g: 245, b: 245 };
  for (const entry of buckets.values()) {
    if (entry.count > best.count) {
      best = entry;
    }
  }
  const fallbackBg =
    best.count > 0
      ? { r: best.r / best.count, g: best.g / best.count, b: best.b / best.count }
      : { r: 245, g: 245, b: 245 };

  const patchW = Math.max(6, Math.round(w * 0.07));
  const patchH = Math.max(6, Math.round(h * 0.07));
  const sanitizeAnchor = (anchor) => {
    if (!anchor) {
      return fallbackBg;
    }
    const d = colorDistWeighted(
      anchor.r,
      anchor.g,
      anchor.b,
      fallbackBg.r,
      fallbackBg.g,
      fallbackBg.b
    );
    return d <= 68 ? anchor : fallbackBg;
  };

  const tl = sanitizeAnchor(sampleCornerAnchor(data, w, h, 0, 0, patchW, patchH));
  const tr = sanitizeAnchor(sampleCornerAnchor(data, w, h, w - patchW, 0, patchW, patchH));
  const bl = sanitizeAnchor(sampleCornerAnchor(data, w, h, 0, h - patchH, patchW, patchH));
  const br = sanitizeAnchor(
    sampleCornerAnchor(data, w, h, w - patchW, h - patchH, patchW, patchH)
  );

  const bgAt = (x, y) => {
    const u = w > 1 ? x / (w - 1) : 0;
    const v = h > 1 ? y / (h - 1) : 0;
    const topR = tl.r + (tr.r - tl.r) * u;
    const topG = tl.g + (tr.g - tl.g) * u;
    const topB = tl.b + (tr.b - tl.b) * u;
    const botR = bl.r + (br.r - bl.r) * u;
    const botG = bl.g + (br.g - bl.g) * u;
    const botB = bl.b + (br.b - bl.b) * u;
    return {
      r: topR + (botR - topR) * v,
      g: topG + (botG - topG) * v,
      b: topB + (botB - topB) * v
    };
  };

  let spreadSum = 0;
  let inlierCount = 0;
  for (const s of samples) {
    const loc = bgAt(s.x, s.y);
    const d = colorDistWeighted(s.r, s.g, s.b, loc.r, loc.g, loc.b);
    if (d < 46) {
      spreadSum += d;
      inlierCount += 1;
    }
  }
  const avgSpread = inlierCount > 0 ? spreadSum / inlierCount : 7;
  const tolerance = Math.min(54, Math.max(20, avgSpread * 2.25 + 15));

  return { hasNativeAlpha, bg: fallbackBg, bgAt, tolerance };
}

function computeGradientBarrier(data, w, h) {
  const grad = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idxL = (y * w + (x - 1)) * 4;
      const idxR = (y * w + (x + 1)) * 4;
      const idxU = ((y - 1) * w + x) * 4;
      const idxD = ((y + 1) * w + x) * 4;
      const gx = colorDistWeighted(
        data[idxL],
        data[idxL + 1],
        data[idxL + 2],
        data[idxR],
        data[idxR + 1],
        data[idxR + 2]
      );
      const gy = colorDistWeighted(
        data[idxU],
        data[idxU + 1],
        data[idxU + 2],
        data[idxD],
        data[idxD + 1],
        data[idxD + 2]
      );
      grad[y * w + x] = Math.hypot(gx, gy);
    }
  }
  return grad;
}

function floodFillExteriorBackground(data, w, h, bgAt, tolerance) {
  const total = w * h;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  const grad = computeGradientBarrier(data, w, h);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const pos = y * w + x;
    if (visited[pos]) {
      return;
    }
    const idx = pos * 4;
    const loc = bgAt(x, y);
    const d = colorDistWeighted(
      data[idx],
      data[idx + 1],
      data[idx + 2],
      loc.r,
      loc.g,
      loc.b
    );
    if (data[idx + 3] < 40 || d <= tolerance * 1.15) {
      visited[pos] = 1;
      bgMask[pos] = 1;
      queue[tail] = pos;
      tail += 1;
    }
  };

  for (let x = 0; x < w; x += 1) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y += 1) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  const stepLimit = 21;
  const edgeBarrier = Math.max(26, tolerance * 0.92);

  while (head < tail) {
    const cur = queue[head];
    head += 1;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const cIdx = cur * 4;
    const cr = data[cIdx];
    const cg = data[cIdx + 1];
    const cb = data[cIdx + 2];

    const neighbors = [
      cx > 0 ? cur - 1 : -1,
      cx < w - 1 ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy < h - 1 ? cur + w : -1
    ];

    for (let i = 0; i < 4; i += 1) {
      const nb = neighbors[i];
      if (nb < 0 || visited[nb]) {
        continue;
      }
      visited[nb] = 1;
      const nIdx = nb * 4;
      if (data[nIdx + 3] < 30) {
        bgMask[nb] = 1;
        queue[tail] = nb;
        tail += 1;
        continue;
      }
      if (grad[nb] > edgeBarrier) {
        continue;
      }
      const nx = nb % w;
      const ny = (nb - nx) / w;
      const loc = bgAt(nx, ny);
      const distGlobal = colorDistWeighted(
        data[nIdx],
        data[nIdx + 1],
        data[nIdx + 2],
        loc.r,
        loc.g,
        loc.b
      );
      const distLocal = colorDistWeighted(
        data[nIdx],
        data[nIdx + 1],
        data[nIdx + 2],
        cr,
        cg,
        cb
      );
      if (distGlobal <= tolerance && distLocal <= stepLimit) {
        bgMask[nb] = 1;
        queue[tail] = nb;
        tail += 1;
      }
    }
  }

  // Open enclosed background cavities inside upper hanger / bag-handle zone (top 35%)
  const cavMaxY = Math.floor(h * 0.35);
  const cavVis = new Uint8Array(total);
  const cavTol = Math.max(12, tolerance * 0.45);
  for (let y = 3; y < cavMaxY; y += 1) {
    for (let x = Math.floor(w * 0.24); x < Math.ceil(w * 0.76); x += 1) {
      const start = y * w + x;
      if (bgMask[start] || cavVis[start]) {
        continue;
      }
      const loc0 = bgAt(x, y);
      const idx0 = start * 4;
      if (
        colorDistWeighted(
          data[idx0],
          data[idx0 + 1],
          data[idx0 + 2],
          loc0.r,
          loc0.g,
          loc0.b
        ) > cavTol
      ) {
        continue;
      }
      const comp = [start];
      cavVis[start] = 1;
      let qh = 0;
      let leakedBelow = false;
      while (qh < comp.length) {
        const cp = comp[qh];
        qh += 1;
        const ccx = cp % w;
        const ccy = (cp - ccx) / w;
        if (ccy >= cavMaxY - 1) {
          leakedBelow = true;
        }
        const nbs = [
          ccx > 0 ? cp - 1 : -1,
          ccx < w - 1 ? cp + 1 : -1,
          ccy > 0 ? cp - w : -1,
          ccy < cavMaxY - 1 ? cp + w : -1
        ];
        for (let k = 0; k < 4; k += 1) {
          const np = nbs[k];
          if (np < 0 || cavVis[np] || bgMask[np]) continue;
          const nnx = np % w;
          const nny = (np - nnx) / w;
          const nLoc = bgAt(nnx, nny);
          const nIdx = np * 4;
          if (
            colorDistWeighted(
              data[nIdx],
              data[nIdx + 1],
              data[nIdx + 2],
              nLoc.r,
              nLoc.g,
              nLoc.b
            ) <= cavTol * 1.15
          ) {
            cavVis[np] = 1;
            comp.push(np);
          }
        }
      }
      if (!leakedBelow && comp.length >= 24 && comp.length <= total * 0.065) {
        for (let i = 0; i < comp.length; i += 1) {
          bgMask[comp[i]] = 1;
        }
      }
    }
  }

  // Keep only foreground components that represent coherent subject geometry (prune stray border specks)
  const fgVis = new Uint8Array(total);
  const components = [];
  let maxCompLen = 0;
  const bfsQueue = new Int32Array(total);

  for (let i = 0; i < total; i += 1) {
    if (bgMask[i] || fgVis[i] || data[i * 4 + 3] < 32) {
      continue;
    }
    let bHead = 0;
    let bTail = 0;
    fgVis[i] = 1;
    bfsQueue[bTail++] = i;
    const pixels = [];
    while (bHead < bTail) {
      const cur = bfsQueue[bHead++];
      pixels.push(cur);
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const nbs = [
        cx > 0 ? cur - 1 : -1,
        cx < w - 1 ? cur + 1 : -1,
        cy > 0 ? cur - w : -1,
        cy < h - 1 ? cur + w : -1
      ];
      for (let k = 0; k < 4; k += 1) {
        const np = nbs[k];
        if (np >= 0 && !bgMask[np] && !fgVis[np] && data[np * 4 + 3] >= 32) {
          fgVis[np] = 1;
          bfsQueue[bTail++] = np;
        }
      }
    }
    if (pixels.length > maxCompLen) {
      maxCompLen = pixels.length;
    }
    components.push(pixels);
  }

  if (maxCompLen > 64) {
    const minKeep = Math.max(18, Math.floor(maxCompLen * 0.012));
    for (const comp of components) {
      if (comp.length < minKeep) {
        for (let i = 0; i < comp.length; i += 1) {
          bgMask[comp[i]] = 1;
        }
      }
    }
  }

  return bgMask;
}

function buildSoftForegroundAlpha(data, w, h, bgMask, bgAt, tolerance) {
  const total = w * h;
  const alpha = new Float32Array(total);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const rawA = data[i * 4 + 3] / 255;
      if (bgMask[i]) {
        alpha[i] = 0;
      } else {
        const loc = bgAt(x, y);
        const d = colorDistWeighted(
          data[i * 4],
          data[i * 4 + 1],
          data[i * 4 + 2],
          loc.r,
          loc.g,
          loc.b
        );
        const edgeSoft = Math.min(
          1,
          Math.max(0.22, (d - tolerance * 0.5) / (tolerance * 0.65))
        );
        alpha[i] = rawA * (d < tolerance * 1.16 ? edgeSoft : 1);
      }
    }
  }

  const smoothed = new Float32Array(total);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const pos = y * w + x;
      const center = alpha[pos];
      if (center === 0) {
        smoothed[pos] = 0;
        continue;
      }
      let sum = center * 4;
      let weight = 4;
      if (x > 0) {
        sum += alpha[pos - 1];
        weight += 1;
      }
      if (x < w - 1) {
        sum += alpha[pos + 1];
        weight += 1;
      }
      if (y > 0) {
        sum += alpha[pos - w];
        weight += 1;
      }
      if (y < h - 1) {
        sum += alpha[pos + w];
        weight += 1;
      }
      const avg = sum / weight;
      smoothed[pos] = avg < 0.14 ? 0 : Math.min(1, avg * 1.06);
    }
  }
  return smoothed;
}

function decontaminateAndWriteAlpha(data, w, h, alpha, bgAt, applyBgUnmix) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const a = alpha[i];
      const idx = i * 4;
      if (a <= 0.02) {
        data[idx + 3] = 0;
        continue;
      }
      if (applyBgUnmix && a < 0.94) {
        const loc = bgAt(x, y);
        const inv = 1 - a;
        data[idx] = Math.min(
          255,
          Math.max(0, Math.round((data[idx] - inv * loc.r) / a))
        );
        data[idx + 1] = Math.min(
          255,
          Math.max(0, Math.round((data[idx + 1] - inv * loc.g) / a))
        );
        data[idx + 2] = Math.min(
          255,
          Math.max(0, Math.round((data[idx + 2] - inv * loc.b) / a))
        );
      }
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }
}

function findForegroundPlacementBounds(data, w, h) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let fgCount = 0;
  let massXSum = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 32) {
        fgCount += 1;
        massXSum += x;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const ratio = fgCount / Math.max(1, w * h);
  if (
    maxX - minX < MIN_CROP_SPAN ||
    maxY - minY < MIN_CROP_SPAN ||
    ratio < 0.015
  ) {
    return null;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const topBandMaxY = Math.min(maxY, minY + Math.max(8, Math.round(cropH * 0.045)));
  let topMinX = maxX;
  let topMaxX = minX;
  let topXSum = 0;
  let topCount = 0;

  for (let y = minY; y <= topBandMaxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 96) {
        if (x < topMinX) topMinX = x;
        if (x > topMaxX) topMaxX = x;
        topXSum += x;
        topCount += 1;
      }
    }
  }

  const topSpanRatio = topCount > 0 ? (topMaxX - topMinX + 1) / cropW : 1;
  const hasTopHook = topCount > 0 && topSpanRatio <= 0.24;
  const anchorX = hasTopHook
    ? topXSum / topCount
    : fgCount > 0
      ? (massXSum / fgCount) * 0.55 + ((minX + maxX) * 0.5) * 0.45
      : (minX + maxX) * 0.5;

  return { minX, minY, maxX, maxY, ratio, anchorX, hasTopHook };
}

function frameIsolatedSubject(srcCanvas, bounds, maxOutH = 960) {
  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;

  // Canonical 4:5 studio stage frame with hook/apex alignment so every 3D image sits properly placed
  const outH = Math.min(maxOutH, Math.max(420, Math.round(cropH / (1 - PADDING_RATIO * 2))));
  const outW = Math.round(outH * 0.8);

  const topMargin = bounds.hasTopHook
    ? Math.round(outH * TARGET_HOOK_TOP_RATIO)
    : Math.round(outH * PADDING_RATIO);
  const bottomMargin = Math.round(outH * PADDING_RATIO);
  const availH = Math.max(64, outH - topMargin - bottomMargin);
  const availW = Math.max(64, Math.round(outW * (1 - PADDING_RATIO * 2)));

  const scale = Math.min(availW / cropW, availH / cropH);
  const drawW = cropW * scale;
  const drawH = cropH * scale;
  const anchorOffsetInCrop = (bounds.anchorX - bounds.minX) * scale;
  let destX = outW * 0.5 - anchorOffsetInCrop;
  destX = Math.max(8, Math.min(outW - drawW - 8, destX));
  const destY = bounds.hasTopHook
    ? topMargin
    : Math.round((outH - drawH) * 0.5);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(
    srcCanvas,
    bounds.minX,
    bounds.minY,
    cropW,
    cropH,
    destX,
    destY,
    drawW,
    drawH
  );
  return out;
}

export function synthesizeCleanBackCanvas(frontCanvas) {
  const w = frontCanvas.width || 512;
  const h = frontCanvas.height || 640;
  const back = document.createElement('canvas');
  back.width = w;
  back.height = h;
  const ctx = back.getContext('2d', { willReadFrequently: true });

  // Mirror horizontally so 3D back silhouette aligns 1:1 with front mesh contour
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(frontCanvas, 0, 0, w, h);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const { data } = imgData;

  // Inpaint central chest graphic/logo region (y: 23%..56%) using surrounding clean fabric columns
  const yStart = Math.floor(h * 0.23);
  const yEnd = Math.floor(h * 0.56);

  for (let y = yStart; y <= yEnd; y += 1) {
    let rowLeft = -1;
    let rowRight = -1;
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 180) {
        if (rowLeft < 0) rowLeft = x;
        rowRight = x;
      }
    }
    const span = rowRight - rowLeft;
    if (rowLeft < 0 || span < 44) {
      continue;
    }

    const sampleMargin = Math.max(8, Math.floor(span * 0.22));
    const innerL = rowLeft + sampleMargin;
    const innerR = rowRight - sampleMargin;
    if (innerR <= innerL + 4) {
      continue;
    }

    const leftIdx = (y * w + innerL) * 4;
    const rightIdx = (y * w + innerR) * 4;
    const lr = data[leftIdx];
    const lg = data[leftIdx + 1];
    const lb = data[leftIdx + 2];
    const rr = data[rightIdx];
    const rg = data[rightIdx + 1];
    const rb = data[rightIdx + 2];

    const vFade =
      Math.min(1, (y - yStart) / Math.max(1, h * 0.05)) *
      Math.min(1, (yEnd - y) / Math.max(1, h * 0.05));

    // Borrow natural fabric micro-grain from lower torso row
    const grainY = Math.min(h - 4, Math.floor(h * 0.68) + ((y - yStart) % Math.max(6, Math.floor(h * 0.14))));

    for (let x = innerL + 1; x < innerR; x += 1) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] < 160) {
        continue;
      }
      const t = (x - innerL) / (innerR - innerL);
      const hFade = Math.min(1, Math.sin(t * Math.PI) * 1.65);
      const blend = vFade * hFade;

      let targetR = lr + (rr - lr) * t;
      let targetG = lg + (rg - lg) * t;
      let targetB = lb + (rb - lb) * t;

      const gIdx = (grainY * w + x) * 4;
      if (data[gIdx + 3] > 200) {
        const gNext = (grainY * w + Math.min(w - 1, x + 2)) * 4;
        const micro = (data[gIdx] - data[gNext]) * 0.45;
        targetR += micro;
        targetG += micro;
        targetB += micro;
      }

      // Raise back neckline slightly & soften center spine shadow
      const spineShade = 1 - Math.sin(t * Math.PI) * 0.025;
      data[idx] = Math.min(255, Math.max(0, Math.round(data[idx] * (1 - blend) + targetR * spineShade * blend)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(data[idx + 1] * (1 - blend) + targetG * spineShade * blend)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(data[idx + 2] * (1 - blend) + targetB * spineShade * blend)));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return back;
}

export function isolateProductCanvas(img, maxDim = WORK_MAX_DIM, autoCutout = true) {
  const rawW = img.naturalWidth || img.width || 512;
  const rawH = img.naturalHeight || img.height || 512;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(32, Math.round(rawW * scale));
  const h = Math.max(32, Math.round(rawH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  if (!autoCutout) {
    return work;
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const { data } = imgData;
  const { hasNativeAlpha, bgAt, tolerance } = inspectPerimeterAndBilinearBg(
    data,
    w,
    h
  );

  if (!hasNativeAlpha) {
    const copy = new Uint8ClampedArray(data);
    const bgMask = floodFillExteriorBackground(copy, w, h, bgAt, tolerance);
    const softAlpha = buildSoftForegroundAlpha(
      copy,
      w,
      h,
      bgMask,
      bgAt,
      tolerance
    );
    decontaminateAndWriteAlpha(copy, w, h, softAlpha, bgAt, true);
    const bounds = findForegroundPlacementBounds(copy, w, h);
    if (bounds && bounds.ratio <= 0.96) {
      imgData.data.set(copy);
      ctx.putImageData(imgData, 0, 0);
      return frameIsolatedSubject(work, bounds, maxDim);
    }
    return work;
  }

  const nativeBounds = findForegroundPlacementBounds(data, w, h);
  return nativeBounds ? frameIsolatedSubject(work, nativeBounds, maxDim) : work;
}

export function isolateProductDataUrl(img, maxDim = 960) {
  const isolated = isolateProductCanvas(img, maxDim, true);
  const webp = isolated.toDataURL('image/webp', 0.9);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return isolated.toDataURL('image/png');
}
