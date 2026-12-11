import { useEffect, useRef, useState } from 'react';
import {
  buildSculptedSolid,
  cleanupWebGLResources,
  computeDepthMap,
  createMeshBuffers,
  drawSculptedFrame,
  getProgramLocations
} from '../utils/webgl3dEngine.js';
import {
  QUALITY_PROFILES,
  createProgram,
  loadImage,
  uploadTexture
} from '../utils/webgl3dShaders.js';

const STAGE_CLS = [
  'relative w-full rounded-2xl bg-gradient-to-b',
  'border border-[#4E4634]/15 overflow-hidden',
  'cursor-grab active:cursor-grabbing select-none'
].join(' ');
const STAGE_BG_BY_LIGHT = [
  'from-[#EAE2D2]/85 via-[#F4EFE4] to-[#E5DBCA]/90',
  'from-[#F2E5CF]/90 via-[#FAF3E4] to-[#E7D4B5]/90',
  'from-[#23201B] via-[#2C2822] to-[#191612]'
];
const HUD_CLS = [
  'pointer-events-none absolute top-2.5 left-3 flex items-center gap-1.5',
  'px-2.5 py-1 rounded-full bg-[#FAF7F0]/80 backdrop-blur-sm',
  'border border-[#4E4634]/15 text-[10px] font-medium text-[#1C1914]'
].join(' ');
const QUALITY_BADGE_CLS = [
  'pointer-events-none absolute top-2.5 right-3 px-2.5 py-1 rounded-full',
  'text-[9.5px] font-bold uppercase tracking-[0.14em] backdrop-blur-sm'
].join(' ');
const HINT_CLS = [
  'pointer-events-none absolute bottom-2.5 right-3 max-w-[calc(100%-1.5rem)] truncate',
  'text-[9.5px] uppercase tracking-[0.14em] text-[#665E4E] bg-[#FAF7F0]/80',
  'backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-[#4E4634]/15'
].join(' ');
const SHADOW_CLS = [
  'pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2',
  'w-44 sm:w-56 h-7 rounded-full blur-md'
].join(' ');
const FALLBACK_CLS = [
  'w-full rounded-2xl bg-[#EAE2D2] flex items-center',
  'justify-center overflow-hidden'
].join(' ');

function resolveImageSources(image, angles3D) {
  if (Array.isArray(angles3D) && angles3D.length >= 2) {
    return angles3D;
  }
  return image ? [image] : [];
}

function initWebGLContext(canvas) {
  const opts = { antialias: true, alpha: true };
  const gl =
    canvas.getContext('webgl', opts) ||
    canvas.getContext('experimental-webgl', opts);
  if (!gl) {
    return null;
  }
  const prog = createProgram(gl);
  return prog ? { gl, prog } : null;
}

function usePointerOrbit(stateRef) {
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.velX = 0;
  };
  const onPointerMove = (e) => {
    const st = stateRef.current;
    if (!st.dragging) {
      return;
    }
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.011;
    st.pitch = Math.max(-0.65, Math.min(0.65, st.pitch + dy * 0.008));
    st.velX = dx * 0.0055;
  };
  const onPointerUp = () => {
    stateRef.current.dragging = false;
  };
  return { onPointerDown, onPointerMove, onPointerUp };
}

function startWebGLLoop(setup) {
  let frameCount = 0;
  const tick = () => {
    if (setup.isCancelled()) {
      return;
    }
    drawSculptedFrame({
      ...setup,
      st: setup.stateRef.current,
      props: setup.propsRef.current
    });
    frameCount += 1;
    if (frameCount % 8 === 0) {
      const rawDeg = Math.round((setup.stateRef.current.yaw * 180) / Math.PI);
      setup.setAngleDeg(((rawDeg % 360) + 360) % 360);
    }
    setup.setRafId(window.requestAnimationFrame(tick));
  };
  setup.setRafId(window.requestAnimationFrame(tick));
}

function buildUploadedScene(gl, imgs, opts) {
  const profile = QUALITY_PROFILES[opts.quality] || QUALITY_PROFILES.standard;
  const depth = computeDepthMap(imgs[0], profile);
  const solid = buildSculptedSolid(depth, opts.relief, profile);
  const buffers = createMeshBuffers(gl, solid);
  const textures = imgs.map((im) => uploadTexture(gl, im, profile.maxTexSize));
  return {
    buffers,
    textures,
    edgeStart: solid.edgeStartIndex,
    totalIndices: solid.indices.length
  };
}

function mountSceneAssets(params) {
  const { gl, canvas, prog, sources, propsRef, stateRef, setAngleDeg } = params;
  const locs = getProgramLocations(gl, prog);
  let cancelled = false;
  let rafId = 0;
  let uploaded = { buffers: null, textures: [] };

  Promise.all(sources.map(loadImage))
    .then((imgs) => {
      if (cancelled || !imgs.length) {
        return;
      }
      uploaded = buildUploadedScene(gl, imgs, propsRef.current);
      startWebGLLoop({
        gl,
        canvas,
        prog,
        locs,
        ...uploaded,
        stateRef,
        propsRef,
        setAngleDeg,
        isCancelled: () => cancelled,
        setRafId: (id) => {
          rafId = id;
        }
      });
    })
    .catch(() => params.setWebglError(true));

  return () => {
    cancelled = true;
    window.cancelAnimationFrame(rafId);
    cleanupWebGLResources({ gl, prog, ...uploaded });
  };
}

function useWebGLViewer(opts) {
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
  const propsRef = useRef(opts);
  propsRef.current = opts;
  const [angleDeg, setAngleDeg] = useState(0);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || opts.sources.length === 0) {
      return undefined;
    }
    const ctx = initWebGLContext(canvas);
    if (!ctx) {
      setWebglError(true);
      return undefined;
    }
    return mountSceneAssets({
      ...ctx,
      canvas,
      sources: opts.sources,
      propsRef,
      stateRef,
      setAngleDeg,
      setWebglError
    });
  }, [opts.sourcesKey, opts.relief, opts.quality]);

  return { canvasRef, stateRef, angleDeg, webglError };
}

function ViewerOverlayHud({ sourceCount, spinMode, angleDeg, quality }) {
  const isHd = quality === 'hd';
  const modeTxt =
    sourceCount >= 2 ? `3D ${sourceCount} angles` : `3D ${spinMode}°`;
  const badgeCls = isHd
    ? 'bg-[#1C1914]/85 text-[#FAF7F0] border border-[#D4AF37]/40'
    : 'bg-[#FAF7F0]/80 text-[#665E4E] border border-[#4E4634]/15';
  return (
    <>
      <div className={HUD_CLS}>
        <span>{modeTxt}</span>
        <span className="text-[#665E4E] font-mono">{angleDeg}°</span>
      </div>
      <span className={`${QUALITY_BADGE_CLS} ${badgeCls}`}>
        {isHd ? 'HD Atelier' : 'Standard'}
      </span>
      <span className={HINT_CLS}>Glissez pour tourner à 360°</span>
    </>
  );
}

export function Real3DViewer({
  image,
  angles3D = [],
  spinMode = '360',
  autoRotate = true,
  zoom = 1.04,
  relief = 1.1,
  quality = 'standard',
  lightPreset = 0,
  speed = 1,
  heightClass = 'h-[300px] min-[390px]:h-[340px] sm:h-[410px] lg:h-[460px] 2xl:h-[520px]'
}) {
  const sources = resolveImageSources(image, angles3D);
  const viewer = useWebGLViewer({
    sources,
    sourcesKey: sources.join('|'),
    spinMode,
    autoRotate,
    zoom,
    relief,
    quality,
    lightPreset,
    speed
  });
  const handlers = usePointerOrbit(viewer.stateRef);
  const bgCls = STAGE_BG_BY_LIGHT[lightPreset] || STAGE_BG_BY_LIGHT[0];

  if (viewer.webglError) {
    return (
      <div className={`${FALLBACK_CLS} ${heightClass}`}>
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
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerUp}
      style={{ touchAction: 'none' }}
      className={`${STAGE_CLS} ${bgCls} ${heightClass}`}
    >
      <div
        className={SHADOW_CLS}
        style={{ background: 'rgba(28, 25, 20, 0.18)' }}
        aria-hidden="true"
      />
      <canvas ref={viewer.canvasRef} className="w-full h-full block" />
      <ViewerOverlayHud
        sourceCount={sources.length}
        spinMode={spinMode}
        angleDeg={viewer.angleDeg}
        quality={quality}
      />
    </div>
  );
}
