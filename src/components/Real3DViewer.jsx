import { useEffect, useRef, useState } from 'react';

// Scène Three.js 3D Room 100 % ouverte, sans aucune bordure ni cadre rectangulaire autour du produit volumétrique
const STAGE_CLS = ['relative w-full overflow-visible', 'select-none'].join(' ');

const AURA_STYLES = [
  'radial-gradient(circle at 50% 48%, rgba(234, 226, 210, 0.52) 0%, rgba(250, 247, 240, 0) 68%)',
  'radial-gradient(circle at 50% 48%, rgba(242, 218, 172, 0.45) 0%, rgba(244, 239, 228, 0) 68%)',
  'radial-gradient(circle at 50% 48%, rgba(210, 222, 242, 0.38) 0%, rgba(244, 239, 228, 0) 66%)'
];

const SHADOW_CLS = [
  'pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2',
  'w-36 sm:w-48 h-3.5 rounded-full blur-md transition-opacity duration-300'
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
    stateRef.current.manualOrbit = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
  };
  const onPointerMove = (e) => {
    if (!enabled) return;
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.0115;
    st.pitch = Math.max(-0.75, Math.min(0.75, st.pitch + dy * 0.0085));
    st.velX = dx * 0.005;
    st.velY = dy * 0.003;
  };
  const onPointerUp = () => {
    stateRef.current.dragging = false;
  };
  const onWheel = (e) => {
    if (!enabled) return;
    const st = stateRef.current;
    const cur = st.userZoom || 1.0;
    const next = Math.max(0.78, Math.min(1.42, cur - e.deltaY * 0.0008));
    st.userZoom = next;
  };
  return { onPointerDown, onPointerMove, onPointerUp, onWheel };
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
  angleTargetDeg = null,
  pitchTargetDeg = null,
  spinMode = '360',
  autoRotate = false,
  zoom = 1.0,
  relief = 0.88,
  quality = 'hd',
  lightPreset = 0,
  speed = 1,
  autoCutout = true,
  interactiveOrbit = true,
  showShadow = true,
  showCaption = false,
  heightClass = 'h-[320px] sm:h-[430px] lg:h-[470px]'
}) {
  const sources = resolveImageSources(image, angles3D);
  const sourcesKey = `${sources.join('|')}::${backImage}`;
  const targetYawRad =
    typeof angleTargetDeg === 'number'
      ? (angleTargetDeg * Math.PI) / 180
      : side === 'back'
        ? Math.PI
        : 0;
  const targetPitchRad =
    typeof pitchTargetDeg === 'number'
      ? (pitchTargetDeg * Math.PI) / 180
      : 0.04;

  const canvasRef = useRef(null);
  const initialYaw =
    mode === 'rail' ? (restYawDeg * Math.PI) / 180 : targetYawRad;
  const stateRef = useRef({
    yaw: initialYaw,
    pitch: 0.04,
    roll: 0,
    velX: 0,
    velY: 0,
    userZoom: 1.0,
    manualOrbit: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    time: 0
  });

  useEffect(() => {
    stateRef.current.manualOrbit = false;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
  }, [angleTargetDeg, pitchTargetDeg, autoRotate, sourcesKey]);

  const propsRef = useRef({});
  propsRef.current = {
    mode,
    hovered,
    restYawDeg,
    phaseOffset,
    side,
    targetYawRad,
    targetPitchRad,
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
  }, [sourcesKey]);

  const orbit = usePointerOrbit(stateRef, interactiveOrbit);
  const auraBg = AURA_STYLES[lightPreset] || AURA_STYLES[0];
  const cursorCls = interactiveOrbit
    ? 'cursor-grab active:cursor-grabbing touch-none'
    : 'pointer-events-none';

  if (!sources.length) {
    return null;
  }

  return (
    <div className={STAGE_CLS} data-no-swipe="true">
      <div
        style={{ background: auraBg }}
        className={`relative w-full ${heightClass} flex items-center justify-center`}
      >
        {showShadow && (
          <div
            aria-hidden="true"
            style={{ backgroundColor: 'rgba(28, 25, 20, 0.18)' }}
            className={SHADOW_CLS}
          />
        )}

        {webglError ? (
          <div className={`${FALLBACK_CLS} ${heightClass}`}>
            <img
              src={sources[0]}
              alt="Aperçu 3D Room"
              className="max-h-full max-w-full object-contain drop-shadow-lg"
            />
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={orbit.onPointerDown}
            onPointerMove={orbit.onPointerMove}
            onPointerUp={orbit.onPointerUp}
            onPointerCancel={orbit.onPointerUp}
            onWheel={orbit.onWheel}
            aria-label="Scène interactive 3D Room 360 degrés"
            className={`w-full h-full block bg-transparent ${cursorCls}`}
          />
        )}
      </div>

      {showCaption && (
        <div className={CAPTION_BAR_CLS}>
          <span>3D Room · Volume Intégral 360°</span>
          <span>{angleDeg}°</span>
        </div>
      )}
    </div>
  );
}
