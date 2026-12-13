const WORK_MAX_DIM = 768;
const PADDING_RATIO = 0.1;
const MIN_CROP_SPAN = 16;

function colorDistWeighted(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

function inspectPerimeterAlphaAndPalette(data, w, h) {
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
    samples.push({ r, g, b });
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
    totalPerimeter > 0 && transparentCount / totalPerimeter >= 0.22;

  let best = { count: 0, r: 245, g: 245, b: 245 };
  for (const entry of buckets.values()) {
    if (entry.count > best.count) {
      best = entry;
    }
  }
  const bg =
    best.count > 0
      ? {
          r: best.r / best.count,
          g: best.g / best.count,
          b: best.b / best.count
        }
      : { r: 245, g: 245, b: 245 };

  let spreadSum = 0;
  let inlierCount = 0;
  for (const s of samples) {
    const d = colorDistWeighted(s.r, s.g, s.b, bg.r, bg.g, bg.b);
    if (d < 48) {
      spreadSum += d;
      inlierCount += 1;
    }
  }
  const avgSpread = inlierCount > 0 ? spreadSum / inlierCount : 8;
  const tolerance = Math.min(58, Math.max(24, avgSpread * 2.35 + 18));

  return { hasNativeAlpha, bg, tolerance };
}

function floodFillExteriorBackground(data, w, h, bg, tolerance) {
  const total = w * h;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const pos = y * w + x;
    if (visited[pos]) {
      return;
    }
    const idx = pos * 4;
    const d = colorDistWeighted(
      data[idx],
      data[idx + 1],
      data[idx + 2],
      bg.r,
      bg.g,
      bg.b
    );
    if (data[idx + 3] < 40 || d <= tolerance * 1.12) {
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

  const stepLimit = 22;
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
      const distGlobal = colorDistWeighted(
        data[nIdx],
        data[nIdx + 1],
        data[nIdx + 2],
        bg.r,
        bg.g,
        bg.b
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

  return bgMask;
}

function buildSoftForegroundAlpha(data, w, h, bgMask, bg, tolerance) {
  const total = w * h;
  const alpha = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const rawA = data[i * 4 + 3] / 255;
    if (bgMask[i]) {
      alpha[i] = 0;
    } else {
      const d = colorDistWeighted(
        data[i * 4],
        data[i * 4 + 1],
        data[i * 4 + 2],
        bg.r,
        bg.g,
        bg.b
      );
      const edgeSoft = Math.min(1, Math.max(0.2, (d - tolerance * 0.55) / (tolerance * 0.65)));
      alpha[i] = rawA * (d < tolerance * 1.18 ? edgeSoft : 1);
    }
  }

  // Feather 1-pixel contour ring for smooth anti-aliased silhouette without halo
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
      if (x > 0) { sum += alpha[pos - 1]; weight += 1; }
      if (x < w - 1) { sum += alpha[pos + 1]; weight += 1; }
      if (y > 0) { sum += alpha[pos - w]; weight += 1; }
      if (y < h - 1) { sum += alpha[pos + w]; weight += 1; }
      const avg = sum / weight;
      smoothed[pos] = avg < 0.14 ? 0 : Math.min(1, avg * 1.06);
    }
  }
  return smoothed;
}

function decontaminateAndWriteAlpha(data, alpha, bg, applyBgUnmix) {
  const total = alpha.length;
  for (let i = 0; i < total; i += 1) {
    const a = alpha[i];
    const idx = i * 4;
    if (a <= 0.02) {
      data[idx + 3] = 0;
      continue;
    }
    if (applyBgUnmix && a < 0.94) {
      const inv = 1 - a;
      data[idx] = Math.min(255, Math.max(0, Math.round((data[idx] - inv * bg.r) / a)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round((data[idx + 1] - inv * bg.g) / a)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round((data[idx + 2] - inv * bg.b) / a)));
    }
    data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
  }
}

function findForegroundBounds(data, w, h) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let fgCount = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 28) {
        fgCount += 1;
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
  return { minX, minY, maxX, maxY, ratio };
}

function frameIsolatedSubject(srcCanvas, bounds) {
  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;
  const padX = Math.round(cropW * PADDING_RATIO);
  const padY = Math.round(cropH * PADDING_RATIO);
  const out = document.createElement('canvas');
  out.width = cropW + padX * 2;
  out.height = cropH + padY * 2;
  const ctx = out.getContext('2d');
  ctx.clearRect(0, 0, out.width, out.height);
  ctx.drawImage(
    srcCanvas,
    bounds.minX,
    bounds.minY,
    cropW,
    cropH,
    padX,
    padY,
    cropW,
    cropH
  );
  return out;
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
  const { hasNativeAlpha, bg, tolerance } = inspectPerimeterAlphaAndPalette(
    data,
    w,
    h
  );

  if (!hasNativeAlpha) {
    const copy = new Uint8ClampedArray(data);
    const bgMask = floodFillExteriorBackground(copy, w, h, bg, tolerance);
    const softAlpha = buildSoftForegroundAlpha(
      copy,
      w,
      h,
      bgMask,
      bg,
      tolerance
    );
    decontaminateAndWriteAlpha(copy, softAlpha, bg, true);
    const bounds = findForegroundBounds(copy, w, h);
    // Safety guard: only commit cutout if a coherent product silhouette remains (1.5%..96% of frame)
    if (bounds && bounds.ratio <= 0.96) {
      imgData.data.set(copy);
      ctx.putImageData(imgData, 0, 0);
      return frameIsolatedSubject(work, bounds);
    }
    return work;
  }

  const nativeBounds = findForegroundBounds(data, w, h);
  return nativeBounds ? frameIsolatedSubject(work, nativeBounds) : work;
}

export function isolateProductDataUrl(img, maxDim = 900) {
  const isolated = isolateProductCanvas(img, maxDim, true);
  const webp = isolated.toDataURL('image/webp', 0.88);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return isolated.toDataURL('image/png');
}
