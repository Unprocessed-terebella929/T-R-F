import { useEffect, useState } from 'react';
import { Real3DViewer } from './Real3DViewer.jsx';

const ROOM_SHELL_CLS = [
  'relative w-full rounded-3xl',
  'bg-gradient-to-br from-[#FAF7F0] via-[#F5EFE3] to-[#EAE2D2]/85',
  'border border-[#4E4634]/16 shadow-sm',
  'p-4 sm:p-6 lg:p-8 overflow-hidden transition-all duration-500'
].join(' ');

const ANGLE_PRESETS = [
  { id: 'front', label: 'Face 0°', deg: 0, pitch: 3 },
  { id: 'quarter', label: '3/4 · 45°', deg: 45, pitch: 6 },
  { id: 'right', label: 'Côté 90°', deg: 90, pitch: 4 },
  { id: 'back', label: 'Dos 180°', deg: 180, pitch: 3 },
  { id: 'left', label: 'Côté 270°', deg: 270, pitch: 4 },
  { id: 'top', label: 'Relief Haut', deg: 32, pitch: 28 }
];

const ROOM_AMBIANCES = [
  { id: 0, label: 'Atelier Ivoire' },
  { id: 1, label: 'Ambre Doré' },
  { id: 2, label: 'Galerie Pure' }
];

const MAISON_LABELS = {
  bijouterie: 'Maison Bijouterie',
  horlogerie: 'Maison Horlogerie',
  maroquinerie: 'Maison Maroquinerie',
  textiles: 'Maison Textiles'
};

function ArchitecturalRoomBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute inset-x-8 top-6 h-px bg-gradient-to-r from-transparent via-[#4E4634]/18 to-transparent" />
      <div className="absolute inset-x-12 bottom-10 h-px bg-gradient-to-r from-transparent via-[#8C7448]/24 to-transparent" />
      <div className="absolute left-6 inset-y-8 w-px bg-gradient-to-b from-transparent via-[#4E4634]/12 to-transparent" />
      <div className="absolute right-6 inset-y-8 w-px bg-gradient-to-b from-transparent via-[#4E4634]/12 to-transparent" />
    </div>
  );
}

export function ShowroomRailStage({
  pieces,
  initialFocusedId = '',
  isHalted = false,
  toolbarSlot = null,
  emptySlot = null,
  onSelectPiece,
  onAddToCart
}) {
  const safePieces = Array.isArray(pieces) ? pieces : [];
  const [selectedId, setSelectedId] = useState(
    initialFocusedId || safePieces[0]?.id || ''
  );
  const [colorIdx, setColorIdx] = useState(0);
  const [anglePreset, setAnglePreset] = useState(ANGLE_PRESETS[0]);
  const [autoSpin, setAutoSpin] = useState(false);
  const [lightPreset, setLightPreset] = useState(0);

  useEffect(() => {
    if (
      initialFocusedId &&
      safePieces.some((p) => p.id === initialFocusedId)
    ) {
      setSelectedId(initialFocusedId);
    } else if (
      safePieces.length > 0 &&
      !safePieces.some((p) => p.id === selectedId)
    ) {
      setSelectedId(safePieces[0].id);
    }
  }, [initialFocusedId, safePieces.length]);

  const activePiece =
    safePieces.find((p) => p.id === selectedId) || safePieces[0] || null;

  useEffect(() => {
    setColorIdx(0);
  }, [activePiece?.id]);

  if (!activePiece) {
    return (
      <div className={ROOM_SHELL_CLS}>
        {toolbarSlot && (
          <div className="flex items-center justify-end pb-2">{toolbarSlot}</div>
        )}
        {emptySlot}
      </div>
    );
  }

  const variants = Array.isArray(activePiece.variants)
    ? activePiece.variants
    : [];
  const currentVar = variants[colorIdx] || variants[0] || null;
  const activeImage = currentVar?.image || activePiece.image;
  const activeColorName = currentVar?.colorName || activePiece.colorName || '';
  const maisonLabel =
    MAISON_LABELS[activePiece.category] || 'Sélection Ta référence';
  const priceNum = Number(activePiece.price || 0);
  const priceFormatted = priceNum > 0 ? `${priceNum} $` : 'Sur demande';
  const descriptionText = String(activePiece.description || '').trim();
  const canOrder =
    !activePiece.isCustomImport && Boolean(onAddToCart) && !isHalted;

  const handleOrder = () => {
    if (!canOrder) return;
    const cartTitle = activeColorName
      ? `${activePiece.title} · ${activeColorName}`
      : activePiece.title;
    onAddToCart({ ...activePiece, image: activeImage, title: cartTitle });
  };

  return (
    <div className={ROOM_SHELL_CLS}>
      <ArchitecturalRoomBackdrop />

      {/* En-tête discret de la Chambre 3D */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#4E4634]/12">
        <div className="flex items-center gap-2.5">
          <span className="inline-block w-2 h-2 rounded-full bg-[#8C7448]" />
          <h1 className="font-display text-lg sm:text-xl tracking-wide text-[#1C1914]">
            3D Room · La Chambre 3D
          </h1>
          <span className="hidden sm:inline text-[11px] text-[#665E4E]">
            — Inspection volumétrique intégrale 360°
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ROOM_AMBIANCES.map((amb) => (
            <button
              key={amb.id}
              type="button"
              onClick={() => setLightPreset(amb.id)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium transition-colors ${
                lightPreset === amb.id
                  ? 'bg-[#4E4634] text-[#FAF7F0]'
                  : 'bg-[#FAF7F0]/80 text-[#665E4E] border border-[#4E4634]/15 hover:text-[#1C1914]'
              }`}
            >
              {amb.label}
            </button>
          ))}
          {toolbarSlot}
        </div>
      </div>

      {/* Symbiose Scène 3D (gauche) + Descriptif & Prix à côté (droite) */}
      <div className="relative z-10 mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
        {/* CHAMBRE 3D — Scène volumétrique toutes faces */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="relative w-full rounded-2xl bg-[#FAF7F0]/65 border border-[#4E4634]/12 px-2 sm:px-4 py-3">
            <div className="flex items-center justify-between px-2 text-[10px] uppercase tracking-[0.16em] text-[#665E4E]">
              <span>Glisser pour pivoter sur 360° (tous côtés)</span>
              <span>Pièce N° {activePiece.code || '01'}</span>
            </div>

            <Real3DViewer
              image={activeImage}
              backImage={currentVar?.backImage || ''}
              angles3D={activePiece.angles3D}
              mode="focus"
              angleTargetDeg={anglePreset.deg}
              pitchTargetDeg={anglePreset.pitch}
              spinMode="360"
              autoRotate={autoSpin}
              zoom={1.04}
              relief={activePiece.studio3d?.relief ?? 0.9}
              quality="hd"
              lightPreset={lightPreset}
              autoCutout={true}
              interactiveOrbit={true}
              showShadow={true}
              showCaption={true}
              heightClass="h-[310px] sm:h-[395px] lg:h-[435px]"
            />

            {/* Contrôles d'angles toutes faces + rotation 360° */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
              {ANGLE_PRESETS.map((preset) => {
                const isSelected =
                  !autoSpin && anglePreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAutoSpin(false);
                      setAnglePreset(preset);
                    }}
                    className={`px-2.5 py-1 min-h-[30px] rounded-full text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-[#1C1914] text-[#FAF7F0]'
                        : 'bg-[#EAE2D2]/85 text-[#4E4634] hover:bg-[#EAE2D2]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setAutoSpin((v) => !v)}
                className={`px-3 py-1 min-h-[30px] rounded-full text-[11px] font-semibold transition-colors ${
                  autoSpin
                    ? 'bg-[#8C7448] text-[#FAF7F0]'
                    : 'bg-[#FAF7F0] text-[#4E4634] border border-[#4E4634]/20'
                }`}
              >
                {autoSpin ? '⟳ 360° Actif' : '⟳ Tourner 360°'}
              </button>
            </div>
          </div>
        </div>

        {/* FICHE SYMBIOTIQUE À CÔTÉ — Descriptif complet, Teintes & Prix */}
        <aside
          aria-label={`Fiche descriptive et prix — ${activePiece.title}`}
          className="lg:col-span-5 archival-card rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C7448]">
            <span>{maisonLabel}</span>
            <span>Volume 3D Intégral</span>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#4E4634]/12 pb-3.5">
            <h2 className="font-display text-2xl sm:text-3xl text-[#1C1914] leading-tight">
              {activePiece.title}
            </h2>
            <div className="px-3.5 py-1 rounded-full bg-[#EAE2D2] border border-[#4E4634]/18">
              <span className="font-display text-xl sm:text-2xl text-[#1C1914]">
                {priceFormatted}
              </span>
            </div>
          </div>

          {/* Descriptif de la pièce */}
          <div className="space-y-1.5">
            <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#665E4E]">
              Descriptif de la pièce
            </span>
            <p className="text-xs sm:text-[13px] text-[#1C1914]/90 leading-relaxed whitespace-pre-line">
              {descriptionText ||
                'Pièce sélectionnée et modélisée en volume 3D complet dans la Chambre 3D Ta référence. Faites pivoter le modèle pour inspecter sa face, ses flancs, son relief et son dos avant commande.'}
            </p>
          </div>

          {/* Sélecteur de teintes synchronisé avec la Chambre 3D */}
          {variants.length > 1 && (
            <div className="space-y-2 pt-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#665E4E]">
                Teintes disponibles{' '}
                {activeColorName ? `· ${activeColorName}` : ''}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {variants.map((v, idx) => {
                  const active = idx === colorIdx;
                  return (
                    <button
                      key={v.id || idx}
                      type="button"
                      onClick={() => setColorIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border transition-all ${
                        active
                          ? 'border-[#1C1914] bg-[#EAE2D2] font-semibold text-[#1C1914]'
                          : 'border-[#4E4634]/20 bg-[#FAF7F0] text-[#665E4E] hover:text-[#1C1914]'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: v.colorHex || '#C2B088' }}
                        className="w-3 h-3 rounded-full border border-black/15"
                      />
                      <span>{v.colorName || `Teinte ${idx + 1}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action d'acquisition directe */}
          <div className="pt-2 space-y-2">
            {onAddToCart && !activePiece.isCustomImport && (
              <button
                type="button"
                disabled={!canOrder}
                onClick={handleOrder}
                className="w-full py-3 min-h-[44px] rounded-full text-xs font-semibold btn-limewood disabled:opacity-50"
              >
                {isHalted
                  ? 'Commandes momentanément en pause'
                  : priceNum > 0
                    ? `Commander cette pièce · ${priceNum} $`
                    : 'Ajouter à ma sélection'}
              </button>
            )}
            <p className="text-[10.5px] text-[#665E4E] text-center">
              Paiement sécurisé Mobile Money RDC ou à la livraison · Suivi en
              temps réel à 2 feux.
            </p>
          </div>
        </aside>
      </div>

      {/* Galerie rapide des pièces de la 3D Room */}
      {safePieces.length > 1 && (
        <div className="relative z-10 mt-6 pt-4 border-t border-[#4E4634]/12 space-y-2.5">
          <div className="flex items-center justify-between text-[10.5px] uppercase tracking-[0.16em] text-[#665E4E]">
            <span>Catalogue de la Chambre 3D ({safePieces.length} pièces)</span>
            <span>Cliquer pour placer au centre</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {safePieces.map((piece) => {
              const isCurrent = piece.id === activePiece.id;
              const thumb = piece.variants?.[0]?.image || piece.image;
              return (
                <button
                  key={piece.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(piece.id);
                    onSelectPiece?.(piece);
                  }}
                  className={`p-2 rounded-xl text-left border transition-all flex items-center gap-2.5 min-w-0 ${
                    isCurrent
                      ? 'bg-[#EAE2D2] border-[#4E4634] shadow-xs'
                      : 'bg-[#FAF7F0]/80 border-[#4E4634]/14 hover:border-[#4E4634]/40'
                  }`}
                >
                  <img
                    src={thumb}
                    alt={piece.title}
                    loading="lazy"
                    className="w-10 h-11 rounded-lg object-contain bg-[#F4EFE4] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-xs text-[#1C1914] truncate">
                      {piece.title}
                    </p>
                    <p className="text-[10.5px] font-bold text-[#4E4634]">
                      {piece.price > 0 ? `${piece.price} $` : '3D'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
