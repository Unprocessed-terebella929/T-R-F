import { isolateProductDataUrl } from '../utils/productMatting.js';
import { QUALITY_PROFILES } from '../utils/webgl3dShaders.js';

const CHIP_CLS = [
  'px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-medium',
  'transition-colors'
].join(' ');
const ANGLE_CARD_CLS = [
  'relative aspect-[4/5] rounded-xl overflow-hidden cursor-pointer',
  'border border-dashed border-[#4E4634]/30 bg-[#F4EFE4]/70',
  'flex flex-col items-center justify-center text-center p-1.5'
].join(' ');
const SPEC_ROW_CLS = [
  'grid grid-cols-3 gap-2 py-2 text-[11px]',
  'border-b border-[#4E4634]/10 items-center'
].join(' ');

const LIGHT_PRESETS = [
  { id: 0, label: 'Travertin Studio' },
  { id: 1, label: 'Or Solaire' },
  { id: 2, label: 'Galerie Nocturne' }
];

const MULTI_ANGLE_SLOTS = [
  { idx: 0, deg: '0°', label: 'Face' },
  { idx: 1, deg: '60°', label: '3/4 Droit' },
  { idx: 2, deg: '120°', label: 'Profil D.' },
  { idx: 3, deg: '180°', label: 'Dos' },
  { idx: 4, deg: '240°', label: 'Profil G.' },
  { idx: 5, deg: '300°', label: '3/4 Gauche' }
];

const COMPARE_ROWS = [
  ['Inspection 3D vitrine', 'Libre (360° Standard)', 'Incluse (HD PBR)'],
  ['Import nouvelles photos', 'Bloqué (Abonnés)', 'Débloqué (1 à 6 vues)'],
  ['Densité maillage 3D', '2 856 triangles', '14 288 triangles (5×)'],
  ['Résolution texture', '384 px (Standard)', '1 536 px Retina HD'],
  ['Éclairages studio PBR', '1 ambiance neutre', '3 ambiances cinéma'],
  ['Zoom d’inspection', 'Jusqu’à 145 %', 'Jusqu’à 200 % macro']
];

const CAPTURE_TIPS = [
  {
    title: '1. Lumière rasante 45°',
    body: 'Éclairez la pièce de côté plutôt que de face pour sculpter les textures (cuir, métal, lin).'
  },
  {
    title: '2. Fond uni et mat',
    body: 'Un fond neutre (crème, bois clair ou gris) améliore nettement le détourage de la carte de relief.'
  },
  {
    title: '3. Distance optique 2×',
    body: 'Reculez et utilisez le zoom 2× du téléphone (équivalent 85 mm) pour éviter toute déformation.'
  },
  {
    title: '4. Cadrage 4:5 centré',
    body: 'Gardez 15 % de marge autour de l’objet pour une rotation 360° propre sans bord coupé.'
  }
];

function readFileAsDataUrl(file, onDone) {
  if (!file || !file.type.startsWith('image/')) {
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') {
      return;
    }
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

export function SinglePhotoUploader({ opts }) {
  const { hdUnlocked, hasCustom, onUpload, onReset, onAskHd } = opts;
  if (!hdUnlocked) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onAskHd}
          className={`${CHIP_CLS} btn-vintage-ghost inline-flex items-center gap-1.5`}
        >
          <span>Importer une photo → 3D (Abonnés 9,50 $)</span>
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label
        className={`${CHIP_CLS} btn-limewood cursor-pointer inline-flex items-center`}
      >
        <span>Importer 1 photo → 3D 360°</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => readFileAsDataUrl(e.target.files?.[0], onUpload)}
        />
      </label>
      {hasCustom && (
        <button
          type="button"
          onClick={onReset}
          className={`${CHIP_CLS} btn-vintage-ghost`}
        >
          Revenir à la pièce boutique
        </button>
      )}
    </div>
  );
}

export function LightPresetBar({ lightPreset, hdUnlocked, onChange, onAskHd }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#665E4E]">
        Éclairage Studio PBR
      </p>
      <div className="flex flex-wrap gap-1.5">
        {LIGHT_PRESETS.map((preset) => {
          const locked = preset.id > 0 && !hdUnlocked;
          const active = lightPreset === preset.id;
          const cls = active ? 'btn-limewood' : 'btn-vintage-ghost';
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => (locked ? onAskHd() : onChange(preset.id))}
              className={`${CHIP_CLS} ${cls}`}
            >
              {preset.label}
              {locked ? ' · HD' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MultiAngleStudioPanel({ angles, onSetAngle, onClear }) {
  const filledCount = angles.filter(Boolean).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#1C1914]">
            Capture Multi-Angles 360° ({filledCount}/6 vues chargées)
          </p>
          <p className="text-[11px] text-[#665E4E]">
            Importez 2 à 6 angles autour de votre pièce pour un fondu 360° réel.
          </p>
        </div>
        {filledCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className={`${CHIP_CLS} btn-vintage-ghost`}
          >
            Réinitialiser
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {MULTI_ANGLE_SLOTS.map((slot) => {
          const preview = angles[slot.idx];
          return (
            <label key={slot.idx} className={ANGLE_CARD_CLS}>
              {preview ? (
                <img
                  src={preview}
                  alt={slot.label}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <>
                  <span className="text-[11px] font-bold text-[#4E4634]">
                    {slot.deg}
                  </span>
                  <span className="text-[10px] text-[#665E4E]">
                    {slot.label}
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) =>
                  readFileAsDataUrl(e.target.files?.[0], (url) =>
                    onSetAngle(slot.idx, url)
                  )
                }
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function StudioSpecsPanel({ quality, sourceCount }) {
  const profile = QUALITY_PROFILES[quality] || QUALITY_PROFILES.standard;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
        <span className="embroidered-mark">·⊹ COMPARATIF QUALITÉ 3D ⊹·</span>
        <div
          className={[
            'text-[11px] font-bold uppercase tracking-wider text-[#665E4E]',
            'grid grid-cols-3 gap-2 pb-1 border-b border-[#4E4634]/20'
          ].join(' ')}
        >
          <span>Paramètre</span>
          <span>Standard</span>
          <span>HD Atelier</span>
        </div>
        <div>
          {COMPARE_ROWS.map(([name, std, hd]) => (
            <div key={name} className={SPEC_ROW_CLS}>
              <span className="font-medium text-[#1C1914]">{name}</span>
              <span className="text-[#665E4E]">{std}</span>
              <span className="font-semibold text-[#4E4634]">{hd}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-[#665E4E] pt-1">
          Moteur actif : <strong>{profile.label}</strong> ({profile.triangles}{' '}
          triangles · {profile.maxTexSize} px · {sourceCount} vue(s)).
        </p>
      </div>

      <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
        <span className="embroidered-mark">·⊹ GUIDE CAPTURE ATELIER ⊹·</span>
        <h3 className="font-display text-2xl text-[#1C1914]">
          Réussir une pièce 3D nette dès la première prise
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CAPTURE_TIPS.map((tip) => (
            <div
              key={tip.title}
              className="p-3 rounded-xl bg-[#F4EFE4]/75 border border-[#4E4634]/12 space-y-1"
            >
              <p className="text-xs font-bold text-[#1C1914]">{tip.title}</p>
              <p className="text-[11px] text-[#665E4E] leading-relaxed">
                {tip.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
