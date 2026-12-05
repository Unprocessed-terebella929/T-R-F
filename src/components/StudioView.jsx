import { useState } from 'react';
import { OrbitIcon, RotateIcon } from './Icons.jsx';
import { Real3DViewer } from './Real3DViewer.jsx';
import { StudioAccessGate, readStudioHdAccess } from './StudioAccessGate.jsx';
import {
  LightPresetBar,
  MultiAngleStudioPanel,
  SinglePhotoUploader,
  StudioSpecsPanel
} from './StudioRubriques.jsx';
import { QUALITY_PROFILES } from '../utils/webgl3dShaders.js';

const STAGE_CARD_CLS = [
  'archival-card rounded-2xl p-3.5 sm:p-5 lg:p-7',
  'grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-8 items-start'
].join(' ');
const TAB_BTN_CLS = [
  'px-3.5 py-2 min-h-[38px] rounded-full text-xs font-medium',
  'whitespace-nowrap transition-colors'
].join(' ');
const CTRL_BTN_CLS = [
  'inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px]',
  'rounded-full text-xs font-medium'
].join(' ');
const THUMB_BASE_CLS = [
  'w-12 h-14 sm:w-14 sm:h-16 rounded-xl overflow-hidden',
  'border-2 shrink-0 transition-transform'
].join(' ');
const SLIDER_LABEL_CLS =
  'flex items-center justify-between gap-3 text-xs text-[#665E4E]';

const RUBRIQUES = [
  { id: 'single', label: '1 Photo → 3D 360°' },
  { id: 'multi', label: 'Multi-Angles 360° HD' },
  { id: 'specs', label: 'Spécifications & Guide' }
];

const EMPTY_ANGLES = ['', '', '', '', '', ''];

function StudioRubriqueTabs({ activeTab, hdUnlocked, onChange }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {RUBRIQUES.map((tab) => {
          const cls =
            activeTab === tab.id ? 'btn-limewood' : 'btn-vintage-ghost';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`${TAB_BTN_CLS} ${cls}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <span className="text-[10.5px] font-medium text-[#665E4E]">
        {hdUnlocked ? 'Mode actif : HD Atelier ✓' : 'Mode actif : Découverte Standard'}
      </span>
    </div>
  );
}

function StudioThumbnailStrip({ products, targetId, onSelectItem }) {
  if (products.length <= 1) {
    return null;
  }
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
      {products.map((item) => {
        const active = item.id === targetId;
        const border = active
          ? 'border-[#4E4634] scale-105'
          : 'border-transparent opacity-70 hover:opacity-100';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectItem(item)}
            className={`${THUMB_BASE_CLS} ${border}`}
          >
            <img
              src={item.image}
              alt={item.title}
              className="w-full h-full object-cover"
            />
          </button>
        );
      })}
    </div>
  );
}

function QualityToggleBar({ quality, hdUnlocked, onSelectQuality, onAskHd }) {
  const stdCls = quality === 'standard' ? 'btn-limewood' : 'btn-vintage-ghost';
  const hdCls = quality === 'hd' ? 'btn-limewood' : 'btn-vintage-ghost';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onSelectQuality('standard')}
        className={`${CTRL_BTN_CLS} ${stdCls}`}
      >
        Standard (Gratuit)
      </button>
      <button
        type="button"
        onClick={() => (hdUnlocked ? onSelectQuality('hd') : onAskHd())}
        className={`${CTRL_BTN_CLS} ${hdCls}`}
      >
        {hdUnlocked ? 'HD Atelier · Actif' : 'Haute Définition (Pass 9,50 $)'}
      </button>
    </div>
  );
}

function MotionControlBar({ state, actions }) {
  const mode180Cls =
    state.spinMode === '180' ? 'btn-limewood' : 'btn-vintage-ghost';
  const mode360Cls =
    state.spinMode === '360' ? 'btn-limewood' : 'btn-vintage-ghost';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => actions.setSpinMode('360')}
        className={`${CTRL_BTN_CLS} ${mode360Cls}`}
      >
        <OrbitIcon className="w-3.5 h-3.5" />
        <span>Orbite 360°</span>
      </button>
      <button
        type="button"
        onClick={() => actions.setSpinMode('180')}
        className={`${CTRL_BTN_CLS} ${mode180Cls}`}
      >
        <RotateIcon className="w-3.5 h-3.5" />
        <span>Oscillation 180°</span>
      </button>
      <button
        type="button"
        onClick={actions.toggleAuto}
        className={`${CTRL_BTN_CLS} btn-vintage-ghost`}
      >
        {state.autoRotate ? 'Pause' : 'Animer'}
      </button>
    </div>
  );
}

function StudioSliders({ state, actions, hdUnlocked }) {
  const maxZoom = hdUnlocked ? 2.0 : 1.45;
  return (
    <div className="space-y-2 max-w-xs">
      <label className={SLIDER_LABEL_CLS}>
        <span className="shrink-0">Zoom ({Math.round(state.zoom * 100)}%)</span>
        <input
          type="range"
          min="0.85"
          max={maxZoom}
          step="0.05"
          value={Math.min(state.zoom, maxZoom)}
          onChange={(e) => actions.setZoom(Number(e.target.value))}
          className="w-36 accent-[#4E4634]"
        />
      </label>
      <label className={SLIDER_LABEL_CLS}>
        <span className="shrink-0">
          Volume 3D ({Math.round(state.relief * 100)}%)
        </span>
        <input
          type="range"
          min="0.4"
          max={hdUnlocked ? 1.8 : 1.2}
          step="0.1"
          value={state.relief}
          onChange={(e) => actions.setRelief(Number(e.target.value))}
          className="w-36 accent-[#4E4634]"
        />
      </label>
      <label className={SLIDER_LABEL_CLS}>
        <span className="shrink-0">
          Vitesse ({Math.round(state.speed * 100)}%)
        </span>
        <input
          type="range"
          min="0.4"
          max="2.2"
          step="0.1"
          value={state.speed}
          onChange={(e) => actions.setSpeed(Number(e.target.value))}
          className="w-36 accent-[#4E4634]"
        />
      </label>
    </div>
  );
}

function EmptyStagePlaceholder({ onUpload }) {
  return (
    <div className="rounded-2xl p-8 bg-[#F4EFE4] border border-dashed border-[#4E4634]/25 text-center space-y-3">
      <p className="text-[10px] uppercase tracking-[0.2em] text-[#665E4E]">
        Studio 3D WebGL · 360°
      </p>
      <h3 className="font-display text-2xl text-[#1C1914]">
        Testez la 3D avec une photo
      </h3>
      <p className="text-xs text-[#665E4E] max-w-sm mx-auto">
        Importez une photographie de bijou, montre ou vêtement pour la voir
        s’animer immédiatement en volume 3D à 360°.
      </p>
      <div className="flex justify-center pt-1">
        <SinglePhotoUploader
          hasCustom={false}
          onUpload={onUpload}
          onReset={() => {}}
        />
      </div>
    </div>
  );
}

function resolveDisplayAngles(rubrique, hdUnlocked, activeMulti, target) {
  if (!hdUnlocked) {
    return [];
  }
  if (rubrique === 'multi' && activeMulti.length >= 2) {
    return activeMulti;
  }
  return Array.isArray(target?.angles3D) ? target.angles3D : [];
}

function resolveSourceCount(angles, image) {
  if (angles.length >= 2) {
    return angles.length;
  }
  return image ? 1 : 0;
}

function useStudioMotionControls() {
  const [spinMode, setSpinMode] = useState('360');
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1.04);
  const [relief, setRelief] = useState(1.05);
  const [lightPreset, setLightPreset] = useState(0);
  const [speed, setSpeed] = useState(1);
  return {
    spinMode,
    setSpinMode,
    autoRotate,
    toggleAuto: () => setAutoRotate((prev) => !prev),
    zoom,
    setZoom,
    relief,
    setRelief,
    lightPreset,
    setLightPreset,
    speed,
    setSpeed
  };
}

function useStudioController(activeItem, products) {
  const [rubrique, setRubrique] = useState('single');
  const [hdUnlocked, setHdUnlocked] = useState(() => readStudioHdAccess());
  const [quality, setQuality] = useState(() =>
    readStudioHdAccess() ? 'hd' : 'standard'
  );
  const [showGate, setShowGate] = useState(false);
  const [customSingle, setCustomSingle] = useState('');
  const [multiAngles, setMultiAngles] = useState(EMPTY_ANGLES);
  const motion = useStudioMotionControls();

  const target = activeItem || products[0] || null;
  const activeMulti = multiAngles.filter(Boolean);
  const displayAngles = resolveDisplayAngles(
    rubrique,
    hdUnlocked,
    activeMulti,
    target
  );
  const displayImage = customSingle || target?.image || '';

  return {
    ...motion,
    rubrique,
    setRubrique,
    hdUnlocked,
    unlockHd: () => {
      setHdUnlocked(true);
      setQuality('hd');
      setShowGate(false);
    },
    quality: hdUnlocked ? quality : 'standard',
    setQuality,
    showGate,
    setShowGate,
    customSingle,
    setCustomSingle,
    multiAngles,
    setAngleAt: (idx, url) =>
      setMultiAngles((prev) => prev.map((v, i) => (i === idx ? url : v))),
    clearAngles: () => setMultiAngles(EMPTY_ANGLES),
    lightPreset: hdUnlocked ? motion.lightPreset : 0,
    target,
    displayImage,
    displayAngles
  };
}

function StudioStageHeader({ s, profile }) {
  const heading = s.customSingle
    ? 'Votre Photo en 3D 360°'
    : s.target?.title || 'Atelier 3D Interactif';
  const qualityDesc =
    s.quality === 'standard'
      ? ' · Aperçu libre 360°'
      : ' · Rendu Haute Définition PBR';
  return (
    <div>
      <span className="embroidered-mark">
        ·⊹ STUDIO 3D VOLUMÉTRIQUE · {profile.label} ⊹·
      </span>
      <h2 className="font-display text-2xl sm:text-3xl text-[#1C1914] mt-1 break-words">
        {heading}
      </h2>
      <p className="text-[11px] text-[#665E4E] mt-1">
        {profile.triangles} triangles WebGL · Texture {profile.maxTexSize} px
        {qualityDesc}
      </p>
    </div>
  );
}

function StudioStageInspector({ s, profile }) {
  const gateOpen = (s.rubrique === 'multi' && !s.hdUnlocked) || s.showGate;
  const gateTitle =
    s.rubrique === 'multi'
      ? 'Multi-Angles 360° HD réservé aux abonnés'
      : 'Débloquez la Haute Définition Atelier';

  return (
    <div className="space-y-4 min-w-0">
      <StudioStageHeader s={s} profile={profile} />
      <QualityToggleBar
        quality={s.quality}
        hdUnlocked={s.hdUnlocked}
        onSelectQuality={s.setQuality}
        onAskHd={() => s.setShowGate(true)}
      />
      {s.rubrique === 'single' && (
        <SinglePhotoUploader
          hasCustom={Boolean(s.customSingle)}
          onUpload={s.setCustomSingle}
          onReset={() => s.setCustomSingle('')}
        />
      )}
      {s.rubrique === 'multi' && s.hdUnlocked && (
        <MultiAngleStudioPanel
          angles={s.multiAngles}
          onSetAngle={s.setAngleAt}
          onClear={s.clearAngles}
        />
      )}
      {gateOpen && (
        <StudioAccessGate contextLabel={gateTitle} onUnlocked={s.unlockHd} />
      )}
      <MotionControlBar state={s} actions={s} />
      <LightPresetBar
        lightPreset={s.lightPreset}
        hdUnlocked={s.hdUnlocked}
        onChange={s.setLightPreset}
        onAskHd={() => s.setShowGate(true)}
      />
      <StudioSliders state={s} actions={s} hdUnlocked={s.hdUnlocked} />
    </div>
  );
}

function StudioInteractiveStage({ s, profile }) {
  return (
    <div className={STAGE_CARD_CLS}>
      {s.displayImage ? (
        <Real3DViewer
          image={s.displayImage}
          angles3D={s.displayAngles}
          spinMode={s.spinMode}
          autoRotate={s.autoRotate}
          zoom={s.zoom}
          relief={s.relief}
          quality={s.quality}
          lightPreset={s.lightPreset}
          speed={s.speed}
        />
      ) : (
        <EmptyStagePlaceholder onUpload={s.setCustomSingle} />
      )}
      <StudioStageInspector s={s} profile={profile} />
    </div>
  );
}

export function StudioView({ activeItem, products, onSelectItem }) {
  const s = useStudioController(activeItem, products);
  const profile = QUALITY_PROFILES[s.quality] || QUALITY_PROFILES.standard;
  const sourceCount = resolveSourceCount(s.displayAngles, s.displayImage);

  return (
    <section className="space-y-4 animate-rise">
      <StudioRubriqueTabs
        activeTab={s.rubrique}
        hdUnlocked={s.hdUnlocked}
        onChange={s.setRubrique}
      />
      {s.rubrique === 'specs' ? (
        <StudioSpecsPanel quality={s.quality} sourceCount={sourceCount} />
      ) : (
        <StudioInteractiveStage s={s} profile={profile} />
      )}
      <StudioThumbnailStrip
        products={products}
        targetId={s.target?.id}
        onSelectItem={(item) => {
          s.setCustomSingle('');
          onSelectItem(item);
        }}
      />
    </section>
  );
}
