import { useEffect, useRef, useState } from 'react';

// Scène Three.js 100 % ouverte, sans aucune bordure ni cadre autour du produit flottant
const STAGE_CLS = [
  'relative w-full overflow-visible',
  'select-none'
].join(' ');

const AURA_STYLES = [
  'transparent',
  'radial-gradient(circle at 50% 48%, rgba(242, 224, 188, 0.38) 0%, rgba(244, 239, 228, 0) 66%)',
  'radial-gradient(circle at 50% 48%, rgba(44, 40, 34, 0.28) 0%, rgba(28, 25, 20, 0) 64%)'
];

const SHADOW_CLS = [
  'pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2',
  'w-32 sm:w-44 h-3.5 rounded-full blur-md transition-opacity duration-300'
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

function usePointerOrbit(stateRef, enabled) {
  const onPointerDown = (e) => {
    if (!enabled) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.velX = 0;
  };
  const onPointerMove = (e) => {
    if (!enabled) return;
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.011;
    st.pitch = Math.max(-0.45, Math.min(0.45, st.pitch + dy * 0.007));
    st.velX = dx * 0.005;
  };
  const onPointerUp = () => {
    stateRef.current.dragging = false;
  };
  return { onPointerDown, onPointerMove, onPointerUp };
}

export function Real3DViewer({
  image,
  backImage = '',
  angles3D = [],
  mode = 'focus',
  hovered = false,
  restYawDeg = -26,
  phaseOffset = 0,
  side = 'front',
  spinMode = '180',
  autoRotate = false,
  zoom = 1.0,
  relief = 0.65,
  quality = 'standard',
  lightPreset = 0,
  speed = 1,
  autoCutout = true,
  interactiveOrbit = true,
  showShadow = true,
  showCaption = false,
  heightClass = 'h-[320px] sm:h-[430px] lg:h-[480px]'
}) {
  const sources = resolveImageSources(image, angles3D);
  const sourcesKey = `${sources.join('|')}::${backImage}`;
  const targetYawRad = side === 'back' ? Math.PI : 0;

  const canvasRef = useRef(null);
  const initialYaw =
    mode === 'rail' ? (restYawDeg * Math.PI) / 180 : targetYawRad;
  const stateRef = useRef({
    yaw: initialYaw,
    pitch: 0.02,
    roll: 0,
    velX: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    time: 0
  });

  const propsRef = useRef({});
  propsRef.current = {
    mode,
    hovered,
    restYawDeg,
    phaseOffset,
    side,
    targetYawRad,
    spinMode,
    autoRotate,
    zoom,
    relief,
    quality,
    lightPreset,
    speed,
    autoCutout
  };

  const [angleDeg, setAngleDeg] = useState(0);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sources.length === 0) {
      return undefined;
    }
    setWebglError(false);
    let active = true;
    let disposeScene = null;
    import('../utils/threeShowroomEngine.js')
      .then(({ mountThreeShowroomScene }) => {
        if (!active) return;
        disposeScene = mountThreeShowroomScene({
          canvas,
          sources,
          backSource: backImage,
          propsRef,
          stateRef,
          onAngleChange: showCaption ? setAngleDeg : null,
          onError: () => active && setWebglError(true)
        });
      })
      .catch(() => active && setWebglError(true));
    return () => {
      active = false;
      disposeScene?.();
    };
  }, [sourcesKey, relief, quality, autoCutout]);

  const canDrag = mode !== 'rail' && interactiveOrbit;
  const handlers = usePointerOrbit(stateRef, canDrag);
  const auraBg = AURA_STYLES[lightPreset] || AURA_STYLES[0];
  const cursorCls = canDrag
    ? 'cursor-grab active:cursor-grabbing'
    : 'cursor-pointer';

  if (webglError) {
    return (
      <div className={`${FALLBACK_CLS} ${heightClass}`}>
        <img
          src={image}
          alt="Pièce 3D sans cadre"
          className="w-full h-full object-contain drop-shadow-lg"
        />
      </div>
    );
  }

  return (
    <div className="w-full">
      <div
        data-no-swipe={canDrag ? 'true' : undefined}
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
        style={{
          touchAction: canDrag ? 'none' : 'pan-y',
          background: auraBg
        }}
        className={`${STAGE_CLS} ${cursorCls} ${heightClass}`}
      >
        {showShadow && (
          <div
            className={SHADOW_CLS}
            style={{
              background: 'rgba(28, 25, 20, 0.12)',
              opacity: mode === 'rail' && !hovered ? 0.55 : 0.85
            }}
            aria-hidden="true"
          />
        )}
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
      {showCaption && (
        <div className={CAPTION_BAR_CLS}>
          <span>
            Three.js 3D · <strong className="font-mono">{angleDeg}°</strong>
          </span>
          <span>Flottaison sans cadre · Glissez à 360°</span>
        </div>
      )}
    </div>
  );
}
