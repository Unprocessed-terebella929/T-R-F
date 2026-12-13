import { useEffect, useRef, useState } from 'react';
import {
  buildSculptedSolid,
  cleanupWebGLResources,
  computeDepthMap,
  createMeshBuffers,
  drawSculptedFrame,
  getProgramLocations,
  prepareIsolatedFrames
} from '../utils/webgl3dEngine.js';
import {
  QUALITY_PROFILES,
  createProgram,
  loadImage,
  uploadTexture
} from '../utils/webgl3dShaders.js';

// Scène 100 % ouverte, sans bordure ni cadre rectangulaire autour du produit flottant
const STAGE_CLS = [
  'relative w-full overflow-visible',
  'cursor-grab active:cursor-grabbing select-none'
].join(' ');

const AURA_STYLES = [
  'radial-gradient(circle at 50% 48%, rgba(250, 247, 240, 0.72) 0%, rgba(244, 239, 228, 0) 68%)',
  'radial-gradient(circle at 50% 48%, rgba(242, 224, 188, 0.55) 0%, rgba(244, 239, 228, 0) 68%)',
  'radial-gradient(circle at 50% 48%, rgba(44, 40, 34, 0.42) 0%, rgba(28, 25, 20, 0) 66%)'
];

const SHADOW_CLS = [
  'pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2',
  'w-40 sm:w-52 h-5 rounded-full blur-lg transition-opacity duration-300'
].join(' ');

const CAPTION_BAR_CLS = [
  'flex flex-wrap items-center justify-between gap-2 pt-1.5 px-1',
  'text-[10px] tracking-[0.14em] uppercase text-[#665E4E]'
].join(' ');

const FALLBACK_CLS =
  'w-full flex items-center justify-center overflow-visible bg-transparent';

function resolveImageSources(image, angles3D) {
  if (Array.isArray(angles3D) && angles3D.length >= 2) {
    return angles3D;
  }
  return image ? [image] : [];
}

function initWebGLContext(canvas) {
  const opts = { antialias: true, alpha: true, premultipliedAlpha: false };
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
  const isolatedFrames = prepareIsolatedFrames(
    imgs,
    profile,
    opts.autoCutout !== false
  );
  const depth = computeDepthMap(isolatedFrames[0], profile);
  const solid = buildSculptedSolid(depth, opts.relief, profile);
  const buffers = createMeshBuffers(gl, solid);
  const textures = isolatedFrames.map((frame) =>
    uploadTexture(gl, frame, profile.maxTexSize)
  );
  return {
    buffers,
    textures,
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
    pitch: 0.06,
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
  }, [opts.sourcesKey, opts.relief, opts.quality, opts.autoCutout]);

  return { canvasRef, stateRef, angleDeg, webglError };
}

export function Real3DViewer({
  image,
  angles3D = [],
  spinMode = '360',
  autoRotate = true,
  zoom = 1.06,
  relief = 1.1,
  quality = 'standard',
  lightPreset = 0,
  speed = 1,
  autoCutout = true,
  showCaption = true,
  heightClass = 'h-[310px] min-[390px]:h-[350px] sm:h-[420px] lg:h-[470px] 2xl:h-[520px]'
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
    speed,
    autoCutout
  });
  const handlers = usePointerOrbit(viewer.stateRef);
  const auraBg = AURA_STYLES[lightPreset] || AURA_STYLES[0];
  const modeTxt =
    sources.length >= 2
      ? `${sources.length} vues 360°`
      : `Flottaison ${spinMode}°`;

  if (viewer.webglError) {
    return (
      <div className={`${FALLBACK_CLS} ${heightClass}`}>
        <img
          src={image}
          alt="Aperçu produit sans cadre"
          className="w-full h-full object-contain drop-shadow-xl"
        />
      </div>
    );
  }
  return (
    <div className="w-full">
      <div
        data-no-swipe="true"
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
        style={{ touchAction: 'none', background: auraBg }}
        className={`${STAGE_CLS} ${heightClass}`}
      >
        <div
          className={SHADOW_CLS}
          style={{ background: 'rgba(28, 25, 20, 0.16)' }}
          aria-hidden="true"
        />
        <canvas ref={viewer.canvasRef} className="w-full h-full block" />
      </div>
      {showCaption && (
        <div className={CAPTION_BAR_CLS}>
          <span>
            {modeTxt} · <strong className="font-mono">{viewer.angleDeg}°</strong>
          </span>
          <span>
            {quality === 'hd' ? 'HD Atelier sans cadre' : 'Vue libre sans bordure'} · Glissez à 360°
          </span>
        </div>
      )}
    </div>
  );
}
