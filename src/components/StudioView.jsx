import { useState } from 'react';
import { OrbitIcon, RotateIcon } from './Icons.jsx';
import { Real3DViewer } from './Real3DViewer.jsx';
import { Reveal } from './Reveal.jsx';

const STAGE_CARD_CLS = [
  'archival-card rounded-2xl p-3.5 sm:p-5 lg:p-7',
  'grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-8 items-center'
].join(' ');
const CTRL_BTN_CLS = [
  'inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px]',
  'rounded-full text-xs font-medium'
].join(' ');
const THUMB_BASE_CLS = [
  'w-12 h-14 sm:w-14 sm:h-16 rounded-xl overflow-hidden',
  'border-2 shrink-0 transition-transform'
].join(' ');
const SLIDER_LABEL_CLS =
  'flex items-center justify-between gap-3 text-xs text-[#665E4E]';

function EmptyStudio() {
  return (
    <Reveal>
      <section className="archival-card rounded-2xl p-8 text-center space-y-2">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#665E4E]">
          Studio 3D WebGL
        </p>
        <h2 className="font-display text-2xl">Aucune pièce sélectionnée</h2>
        <p className="text-xs text-[#665E4E] max-w-md mx-auto">
          Dès que vos photographies sont publiées depuis l’espace Gestion,
          elles s’affichent ici en volume 3D interactif (180° à 360°).
        </p>
      </section>
    </Reveal>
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

function StudioModeControls({ spinMode, autoRotate, onSpinMode, onToggleAuto }) {
  const mode180Cls = spinMode === '180' ? 'btn-limewood' : 'btn-vintage-ghost';
  const mode360Cls = spinMode === '360' ? 'btn-limewood' : 'btn-vintage-ghost';
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        onClick={() => onSpinMode('180')}
        className={`${CTRL_BTN_CLS} ${mode180Cls}`}
      >
        <RotateIcon className="w-3.5 h-3.5" />
        <span>Rotation 3D 180°</span>
      </button>
      <button
        type="button"
        onClick={() => onSpinMode('360')}
        className={`${CTRL_BTN_CLS} ${mode360Cls}`}
      >
        <OrbitIcon className="w-3.5 h-3.5" />
        <span>Orbite 3D 360°</span>
      </button>
      <button
        type="button"
        onClick={onToggleAuto}
        className={`${CTRL_BTN_CLS} btn-vintage-ghost`}
      >
        <span>{autoRotate ? 'Pause rotation' : 'Reprendre rotation'}</span>
      </button>
    </div>
  );
}

function StudioSliders({ zoom, relief, onZoomChange, onReliefChange }) {
  return (
    <div className="space-y-2.5 pt-1 max-w-xs">
      <label className={SLIDER_LABEL_CLS}>
        <span className="shrink-0">Zoom ({Math.round(zoom * 100)}%)</span>
        <input
          type="range"
          min="0.85"
          max="1.5"
          step="0.05"
          value={zoom}
          onChange={(e) => onZoomChange(Number(e.target.value))}
          className="w-36 accent-[#4E4634]"
        />
      </label>
      <label className={SLIDER_LABEL_CLS}>
        <span className="shrink-0">Volume 3D ({Math.round(relief * 100)}%)</span>
        <input
          type="range"
          min="0.4"
          max="1.8"
          step="0.1"
          value={relief}
          onChange={(e) => onReliefChange(Number(e.target.value))}
          className="w-36 accent-[#4E4634]"
        />
      </label>
    </div>
  );
}

function StudioInspectorPanel({
  target,
  spinMode,
  autoRotate,
  zoom,
  relief,
  onSpinMode,
  onToggleAuto,
  onZoomChange,
  onReliefChange
}) {
  const priceText =
    target.price > 0 ? `${target.price} USD` : 'Prix sur demande';
  return (
    <div className="space-y-4 min-w-0">
      <span className="embroidered-mark">·⊹ STUDIO 3D VOLUMÉTRIQUE ⊹·</span>
      <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl text-[#1C1914] break-words">
        {target.title}
      </h2>
      {target.description && (
        <p className="text-xs text-[#665E4E] leading-relaxed">
          {target.description}
        </p>
      )}
      <p className="text-sm font-bold text-[#4E4634]">{priceText}</p>
      <StudioModeControls
        spinMode={spinMode}
        autoRotate={autoRotate}
        onSpinMode={onSpinMode}
        onToggleAuto={onToggleAuto}
      />
      <StudioSliders
        zoom={zoom}
        relief={relief}
        onZoomChange={onZoomChange}
        onReliefChange={onReliefChange}
      />
    </div>
  );
}

export function StudioView({ activeItem, products, onSelectItem }) {
  const target = activeItem || products[0] || null;
  const angles3D = Array.isArray(target?.angles3D) ? target.angles3D : [];
  const [spinMode, setSpinMode] = useState(angles3D.length >= 2 ? '360' : '180');
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1.04);
  const [relief, setRelief] = useState(1.1);

  if (!target) {
    return <EmptyStudio />;
  }
  return (
    <section className="space-y-4 animate-rise">
      <div className={STAGE_CARD_CLS}>
        <Real3DViewer
          image={target.image}
          angles3D={angles3D}
          spinMode={spinMode}
          autoRotate={autoRotate}
          zoom={zoom}
          relief={relief}
        />
        <StudioInspectorPanel
          target={target}
          spinMode={spinMode}
          autoRotate={autoRotate}
          zoom={zoom}
          relief={relief}
          onSpinMode={setSpinMode}
          onToggleAuto={() => setAutoRotate((prev) => !prev)}
          onZoomChange={setZoom}
          onReliefChange={setRelief}
        />
      </div>
      <StudioThumbnailStrip products={products} targetId={target.id} onSelectItem={onSelectItem} />
    </section>
  );
}
