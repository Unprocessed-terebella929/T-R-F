import { useState } from 'react';
import { ShowroomRailStage } from './ShowroomRailStage.jsx';
import { StudioAccessGate, readStudioHdAccess } from './StudioAccessGate.jsx';
import {
  LightPresetBar,
  MultiAngleStudioPanel,
  StudioSpecsPanel
} from './StudioRubriques.jsx';
import { resolveShowroomCollection } from '../data/showroomCapsule.js';
import { isolateProductDataUrl } from '../utils/productMatting.js';
import { QUALITY_PROFILES } from '../utils/webgl3dShaders.js';

const PILL_CLS = [
  'px-3.5 py-1.5 min-h-[34px] rounded-full text-[11px] font-semibold',
  'transition-all whitespace-nowrap'
].join(' ');

function readImportedPhotoAs3DCutout(file, onDone) {
  if (!file || !file.type.startsWith('image/')) {
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      try {
        onDone(isolateProductDataUrl(img, 1024));
      } catch {
        onDone(rawUrl);
      }
    };
    img.onerror = () => onDone(rawUrl);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

export function StudioView({
  activeItem,
  products,
  onSelectItem,
  onAddToCart
}) {
  const [hdUnlocked, setHdUnlocked] = useState(() => readStudioHdAccess());
  const [quality, setQuality] = useState(() =>
    readStudioHdAccess() ? 'hd' : 'standard'
  );
  const [lightPreset, setLightPreset] = useState(0);
  const [relief, setRelief] = useState(0.66);
  const [customPhoto, setCustomPhoto] = useState('');
  const [multiAngles, setMultiAngles] = useState(['', '', '', '', '', '']);
  const [drawerTab, setDrawerTab] = useState('');
  const [showGate, setShowGate] = useState(false);
  const [focusId, setFocusId] = useState(activeItem?.id || '');

  const basePieces = resolveShowroomCollection(products, customPhoto);
  const activeMulti = multiAngles.filter(Boolean);
  const pieces =
    activeMulti.length >= 2
      ? basePieces.map((p, idx) =>
          idx === 0 ? { ...p, angles3D: activeMulti } : p
        )
      : basePieces;

  const profile = QUALITY_PROFILES[quality] || QUALITY_PROFILES.standard;

  const handleUploadSingle = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    readImportedPhotoAs3DCutout(file, (cutoutUrl) => {
      setCustomPhoto(cutoutUrl);
      setFocusId('CUSTOM-IMPORTED-3D');
    });
  };

  const toolbarActions = (
    <div className="flex items-center gap-2">
      <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#171614] text-[#FAF7F0] hover:bg-[#3B6FF5] text-[10px] font-bold tracking-[0.12em] uppercase cursor-pointer transition-colors">
        <span>+ Importer en 3D</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleUploadSingle}
          className="hidden"
        />
      </label>
      {customPhoto && (
        <button
          type="button"
          onClick={() => {
            setCustomPhoto('');
            setFocusId('');
          }}
          className="px-2.5 py-1 rounded-full border border-[#1C1914]/15 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5649] hover:text-[#171614]"
        >
          Réinitialiser
        </button>
      )}
    </div>
  );

  return (
    <section className="space-y-5 animate-rise">
      {/* Champ Showroom 3D principal inspiré de la vidéo : Tringle sans cadre + Focus Face/Dos + Nuancier suspendu */}
      <ShowroomRailStage
        pieces={pieces}
        initialFocusedId={focusId || activeItem?.id || ''}
        quality={hdUnlocked ? quality : 'standard'}
        lightPreset={hdUnlocked ? lightPreset : 0}
        relief={relief}
        toolbarSlot={toolbarActions}
        onSelectPiece={(item) => {
          setFocusId(item.id);
          if (!item.isDemoCapsule && !item.isCustomImport) {
            onSelectItem?.(item);
          }
        }}
        onAddToCart={onAddToCart}
        onOpenAtelier={() =>
          setDrawerTab((prev) => (prev === 'atelier' ? '' : 'atelier'))
        }
      />

      {/* Barre discrète d'options avancées d'atelier (zéro encombrement sur la scène 3D) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setDrawerTab((t) => (t === 'atelier' ? '' : 'atelier'))
            }
            className={`${PILL_CLS} ${
              drawerTab === 'atelier' ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            Réglages Éclairage & Relief 3D
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'multi' ? '' : 'multi'))}
            className={`${PILL_CLS} ${
              drawerTab === 'multi' ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            Multi-Angles 360° HD
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'specs' ? '' : 'specs'))}
            className={`${PILL_CLS} ${
              drawerTab === 'specs' ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            Guide Capture Studio
          </button>
        </div>

        <span className="text-[10.5px] font-medium text-[#665E4E]">
          Moteur Three.js PBR · {profile.label}
        </span>
      </div>

      {drawerTab === 'atelier' && (
        <div className="rounded-2xl border border-[#4E4634]/12 bg-[#FAF7F0]/90 p-4 sm:p-5 space-y-4 animate-rise">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <LightPresetBar
              lightPreset={hdUnlocked ? lightPreset : 0}
              hdUnlocked={hdUnlocked}
              onChange={setLightPreset}
              onAskHd={() => setShowGate(true)}
            />
            <label className="flex items-center gap-3 text-xs text-[#665E4E]">
              <span>Relief 3D ({Math.round(relief * 100)}%)</span>
              <input
                type="range"
                min="0.35"
                max="1.25"
                step="0.05"
                value={relief}
                onChange={(e) => setRelief(Number(e.target.value))}
                className="w-32 accent-[#1C1914]"
              />
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuality('standard')}
                className={`${PILL_CLS} ${
                  quality === 'standard' ? 'btn-limewood' : 'btn-vintage-ghost'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() =>
                  hdUnlocked ? setQuality('hd') : setShowGate(true)
                }
                className={`${PILL_CLS} ${
                  quality === 'hd' ? 'btn-limewood' : 'btn-vintage-ghost'
                }`}
              >
                {hdUnlocked ? 'HD 4K PBR ✓' : 'Activer HD 4K'}
              </button>
            </div>
          </div>
          {showGate && (
            <StudioAccessGate
              contextLabel="Débloquez l’éclairage cinéma & textures 4K PBR"
              onUnlocked={() => {
                setHdUnlocked(true);
                setQuality('hd');
                setShowGate(false);
              }}
            />
          )}
        </div>
      )}

      {drawerTab === 'multi' && (
        <div className="rounded-2xl border border-[#4E4634]/12 bg-[#FAF7F0]/90 p-4 sm:p-5 space-y-4 animate-rise">
          {hdUnlocked ? (
            <MultiAngleStudioPanel
              angles={multiAngles}
              onSetAngle={(idx, url) =>
                setMultiAngles((prev) =>
                  prev.map((v, i) => (i === idx ? url : v))
                )
              }
              onClear={() => setMultiAngles(['', '', '', '', '', ''])}
            />
          ) : (
            <StudioAccessGate
              contextLabel="Multi-Angles 360° HD réservé aux membres Atelier"
              onUnlocked={() => {
                setHdUnlocked(true);
                setQuality('hd');
              }}
            />
          )}
        </div>
      )}

      {drawerTab === 'specs' && (
        <StudioSpecsPanel quality={quality} sourceCount={pieces.length} />
      )}
    </section>
  );
}
