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
  createProgram,
  loadImage,
  uploadTexture
} from '../utils/webgl3dShaders.js';

const STAGE_CLS = [
  'relative w-full rounded-xl bg-gradient-to-b',
  'from-[#EAE2D2]/85 via-[#F4EFE4] to-[#E5DBCA]/90',
  'border border-[#4E4634]/12 overflow-hidden',
  'cursor-grab active:cursor-grabbing select-none'
].join(' ');
const HUD_CLS = [
  'pointer-events-none absolute top-2.5 left-3 flex items-center gap-1.5',
  'px-2.5 py-1 rounded-full bg-[#FAF7F0]/75 backdrop-blur-sm',
  'border border-[#4E4634]/15 text-[10px] font-medium text-[#1C1914]'
].join(' ');
const HINT_CLS = [
  'pointer-events-none absolute bottom-2.5 right-3 text-[9.5px]',
  'uppercase tracking-[0.14em] text-[#665E4E] bg-[#FAF7F0]/70',
  'backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-[#4E4634]/12'
].join(' ');
const SHADOW_CLS = [
  'pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2',
  'w-44 sm:w-56 h-7 rounded-full blur-md'
].join(' ');
const FALLBACK_CLS = [
  'w-full rounded-xl bg-[#EAE2D2] flex items-center',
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
      const deg = Math.round(((setup.stateRef.current.yaw * 180) / Math.PI) % 360);
      setup.setAngleDeg(deg);
    }
    setup.setRafId(window.requestAnimationFrame(tick));
  };
  setup.setRafId(window.requestAnimationFrame(tick));
}

function buildUploadedScene(gl, imgs, relief) {
  const solid = buildSculptedSolid(computeDepthMap(imgs[0]), relief);
  const buffers = createMeshBuffers(gl, solid);
  const textures = imgs.map((im) => uploadTexture(gl, im));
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
      uploaded = buildUploadedScene(gl, imgs, propsRef.current.relief);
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
    cleanupWebGLResources(gl, prog, uploaded.buffers, uploaded.textures);
  };
}

function useWebGLViewer({ sources, sourcesKey, spinMode, autoRotate, zoom, relief }) {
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sources.length === 0) {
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
      sources,
      propsRef,
      stateRef,
      setAngleDeg,
      setWebglError
    });
  }, [sourcesKey, relief]);

  return { canvasRef, stateRef, angleDeg, webglError };
}

function WebGLFallback({ image, heightClass }) {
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

function ViewerOverlayHud({ sourceCount, spinMode, angleDeg }) {
  const label =
    sourceCount >= 2
      ? `3D WebGL · ${sourceCount} angles`
      : `3D WebGL · Volume ${spinMode}°`;
  return (
    <>
      <div className={HUD_CLS}>
        <span>{label}</span>
        <span className="text-[#665E4E] font-mono">{angleDeg}°</span>
      </div>
      <span className={HINT_CLS}>Glissez pour tourner en 3D</span>
    </>
  );
}

function ViewerStage({ heightClass, handlers, canvasRef, sourceCount, spinMode, angleDeg }) {
  return (
    <div
      data-no-swipe="true"
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerUp}
      style={{ touchAction: 'none' }}
      className={`${STAGE_CLS} ${heightClass}`}
    >
      <div className={SHADOW_CLS} style={{ background: 'rgba(28, 25, 20, 0.16)' }} aria-hidden="true" />
      <canvas ref={canvasRef} className="w-full h-full block" />
      <ViewerOverlayHud sourceCount={sourceCount} spinMode={spinMode} angleDeg={angleDeg} />
    </div>
  );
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
  const sources = resolveImageSources(image, angles3D);
  const viewer = useWebGLViewer({
    sources,
    sourcesKey: sources.join('|'),
    spinMode,
    autoRotate,
    zoom,
    relief
  });
  const handlers = usePointerOrbit(viewer.stateRef);

  if (viewer.webglError) {
    return <WebGLFallback image={image} heightClass={heightClass} />;
  }
  return (
    <ViewerStage
      heightClass={heightClass}
      handlers={handlers}
      canvasRef={viewer.canvasRef}
      sourceCount={sources.length}
      spinMode={spinMode}
      angleDeg={viewer.angleDeg}
    />
  );
}
