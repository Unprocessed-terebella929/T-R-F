import { useEffect, useState } from 'react';
import { Real3DViewer } from './Real3DViewer.jsx';

const STAGE_WRAP_CLS = [
  'showroom-3d-shell relative w-full rounded-[28px]',
  'bg-[#F4F2EC] px-4 sm:px-8 lg:px-12 py-6 sm:py-9 lg:py-11',
  'overflow-hidden transition-colors duration-500'
].join(' ');

function isLightSwatch(hex = '#E6DEC8') {
  const clean = String(hex).replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 170;
}

function AtelierEmblem({ darkInk }) {
  const stroke = darkInk ? '#1C1914' : '#FAF7F0';
  return (
    <svg
      viewBox="0 0 28 28"
      className="w-6 h-6 mx-auto"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="14" cy="14" r="10.5" stroke={stroke} strokeWidth="1.9" />
      <path
        d="M14 6.5A7.5 7.5 0 0 0 6.5 14H14V6.5Z"
        stroke={stroke}
        strokeWidth="1.7"
      />
      <path
        d="M14 14H20.5A6.5 6.5 0 0 1 14 20.5V14Z"
        stroke={stroke}
        strokeWidth="1.7"
      />
    </svg>
  );
}

function HangingColorTags({ variants, activeIdx, onSelect }) {
  if (!Array.isArray(variants) || variants.length === 0) {
    return null;
  }
  return (
    <div
      aria-label="Nuancier suspendu"
      className="flex items-start gap-3 sm:gap-4 select-none"
    >
      {variants.map((variant, idx) => {
        const active = idx === activeIdx;
        const hex = variant.colorHex || '#1F1E1D';
        const light = isLightSwatch(hex);
        const ringCls = active
          ? 'ring-2 ring-[#3B6FF5] ring-offset-2 ring-offset-[#F4F2EC] -translate-y-0.5'
          : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5';

        return (
          <button
            key={variant.id || idx}
            type="button"
            onClick={() => onSelect(idx)}
            className="group flex flex-col items-center focus:outline-none"
          >
            {/* Fil de suspension vertical net sur tous les écrans */}
            <span
              className="block w-[1.5px] h-7 sm:h-10 bg-[#1C1914]/38 group-hover:bg-[#1C1914]/65 transition-colors"
              aria-hidden="true"
            />
            {/* Étiquette textile perforée */}
            <span
              style={{ backgroundColor: hex }}
              className={`relative w-11 h-[68px] sm:w-12 sm:h-[74px] rounded-[5px] shadow-sm border border-black/12 flex flex-col items-center justify-between py-2 transition-all duration-300 ${ringCls}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#F4F2EC] border border-black/20"
                aria-hidden="true"
              />
              <AtelierEmblem darkInk={light} />
              <span className="h-1" aria-hidden="true" />
            </span>
            <span
              className={`mt-2 text-[9px] tracking-[0.16em] uppercase font-bold transition-colors ${
                active ? 'text-[#1C1914]' : 'text-[#665E4E]'
              }`}
            >
              {variant.colorName || `Teinte ${idx + 1}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ShowroomTopBar({ totalCount, focusedPiece, onCloseFocus, toolbarSlot }) {
  return (
    <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#1C1914]/10 text-[10px] sm:text-[11px] tracking-[0.16em] uppercase text-[#5C5649]">
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <span className="font-bold text-[#1C1914] tracking-[0.04em] normal-case text-xs sm:text-base whitespace-nowrap">
          Ta référence<span className="text-[#3B6FF5]">.studio</span>
        </span>
      </div>
      <span className="hidden md:inline text-[10px] tracking-[0.2em] text-[#665E4E] whitespace-nowrap">
        TA RÉFÉRENCE / ATELIER 3D
      </span>
      <div className="flex items-center gap-2 sm:gap-4 shrink-0 whitespace-nowrap">
        {toolbarSlot}
        {focusedPiece ? (
          <button
            type="button"
            onClick={onCloseFocus}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold tracking-[0.16em] uppercase text-[#1C1914] hover:bg-[#1C1914]/8 transition-colors"
          >
            <span>FERMER</span>
            <span aria-hidden="true" className="text-sm leading-none">
              ×
            </span>
          </button>
        ) : (
          <span className="text-[10px] font-medium text-[#665E4E]">
            TRINGLE ({String(totalCount).padStart(2, '0')})
          </span>
        )}
      </div>
    </div>
  );
}

function ShowroomEditorialHero({ totalCount }) {
  const countStr = String(totalCount).padStart(2, '0');
  return (
    <div className="pt-6 sm:pt-8 pb-5 sm:pb-7 flex flex-col md:flex-row md:items-end justify-between gap-5">
      <h2 className="font-sans font-semibold tracking-[-0.035em] text-4xl sm:text-5xl lg:text-[58px] text-[#171614] leading-[1.03]">
        L’allure en
        <br />
        suspension<span className="text-[#3B6FF5]">.</span>
      </h2>
      <div className="space-y-1.5 md:pb-1 md:min-w-[250px]">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#3B6FF5]">
          CAPSULE 001 / TA RÉFÉRENCE
        </p>
        <p className="text-sm sm:text-[15px] text-[#2A2824] leading-snug font-medium">
          Pièces choisies, sans aucun cadre.
          <br />
          Un esprit d’atelier en trois dimensions.
        </p>
        <p className="text-[9.5px] uppercase tracking-[0.18em] text-[#6E685B] pt-1">
          {countStr} PIÈCES EN TRINGLE / ZÉRO BORDURE
        </p>
      </div>
    </div>
  );
}

function RailItemColumn({ piece, index, blurred, onFocusPiece }) {
  const [hovered, setHovered] = useState(false);
  const priceLabel =
    !piece.isDemoCapsule && piece.price > 0 ? ` · ${piece.price} $` : '';

  return (
    <div
      onMouseEnter={() => !blurred && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group flex flex-col justify-between min-w-0"
    >
      <button
        type="button"
        disabled={blurred}
        onClick={() => onFocusPiece(piece)}
        aria-label={`Inspecter ${piece.title} en 3D`}
        className="relative w-full block focus:outline-none bg-transparent border-0 p-0 text-left"
      >
        <Real3DViewer
          image={piece.variants?.[0]?.image || piece.image}
          angles3D={piece.angles3D}
          mode="rail"
          hovered={hovered && !blurred}
          restYawDeg={-26}
          phaseOffset={index * 0.9}
          zoom={1.0}
          relief={piece.studio3d?.relief || 0.64}
          quality="standard"
          autoCutout={true}
          interactiveOrbit={false}
          showShadow={!blurred}
          showCaption={false}
          heightClass="h-[260px] sm:h-[310px] lg:h-[355px]"
        />
      </button>

      {!blurred && (
        <button
          type="button"
          onClick={() => onFocusPiece(piece)}
          className="mt-3 text-left space-y-0.5 focus:outline-none group-hover:translate-x-0.5 transition-transform"
        >
          <span className="block text-[10px] font-bold tracking-[0.14em] text-[#3B6FF5]">
            {piece.code || String(index + 1).padStart(2, '0')}
          </span>
          <span className="block text-sm sm:text-[15px] font-semibold text-[#171614] truncate">
            {piece.title}
          </span>
          <span className="block text-[9.5px] uppercase tracking-[0.15em] text-[#6E685B] truncate">
            {piece.subtitle}
            {priceLabel}
          </span>
        </button>
      )}
    </div>
  );
}

function FocusInspectionOverlay({
  piece,
  quality = 'hd',
  lightPreset = 0,
  relief,
  onClose,
  onAddToCart,
  onOpenAtelier
}) {
  const variants = Array.isArray(piece.variants) ? piece.variants : [];
  const [colorIdx, setColorIdx] = useState(0);
  const [side, setSide] = useState('front');

  useEffect(() => {
    setColorIdx(0);
    setSide('front');
  }, [piece.id]);

  const currentVar = variants[colorIdx] || variants[0] || null;
  const activeImage = currentVar?.image || piece.image;
  const activeColorName = (
    currentVar?.colorName ||
    piece.colorName ||
    'ATELIER'
  ).toUpperCase();

  const handlePrimaryAction = () => {
    if (onAddToCart && !piece.isDemoCapsule && !piece.isCustomImport) {
      const cartTitle = currentVar?.colorName
        ? `${piece.title} · ${currentVar.colorName}`
        : piece.title;
      onAddToCart({ ...piece, image: activeImage, title: cartTitle });
      return;
    }
    if (onOpenAtelier) {
      onOpenAtelier(piece);
    }
  };

  const ctaLabel =
    !piece.isDemoCapsule && !piece.isCustomImport && onAddToCart
      ? piece.price > 0
        ? `Commander cette pièce · ${piece.price} $`
        : 'Ajouter à ma sélection'
      : 'Explorer cette pièce';

  return (
    <div
      className="relative z-20 flex flex-col items-center justify-center pt-3 sm:pt-5 pb-2 animate-rise"
      role="dialog"
      aria-modal="false"
      aria-label={`Examen 3D de ${piece.title}`}
    >
      {/* Zone centrale : Pièce 3D flottante sans cadre + Étiquettes couleur suspendues */}
      <div className="relative w-full max-w-3xl mx-auto flex items-center justify-center">
        <div className="w-full max-w-[340px] sm:max-w-[420px] lg:max-w-[460px] mx-auto">
          <Real3DViewer
            image={activeImage}
            backImage={currentVar?.backImage || ''}
            angles3D={piece.angles3D}
            mode="focus"
            side={side}
            autoRotate={false}
            zoom={1.03}
            relief={relief ?? piece.studio3d?.relief ?? 0.68}
            quality={quality}
            lightPreset={lightPreset}
            autoCutout={true}
            interactiveOrbit={true}
            showShadow={true}
            showCaption={false}
            heightClass="h-[340px] sm:h-[420px] lg:h-[465px]"
          />
        </div>

        {/* Étiquettes de teintes suspendues à droite (fidèle à la vidéo) */}
        <div className="absolute right-1 sm:right-6 md:right-12 top-1 sm:top-3 z-30">
          <HangingColorTags
            variants={variants}
            activeIdx={colorIdx}
            onSelect={setColorIdx}
          />
        </div>
      </div>

      {/* Contrôles éditoriaux centrés sous la pièce : Titre, Marque/Couleur, Front/Back, CTA */}
      <div className="mt-1 sm:mt-2 flex flex-col items-center text-center space-y-2.5">
        <div className="space-y-0.5">
          <h3 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171614]">
            {piece.title}
          </h3>
          <p className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#6E685B]">
            TA RÉFÉRENCE / {activeColorName}
          </p>
        </div>

        {/* Sélecteur segmenté Face / Dos (Front / Back) */}
        <div
          role="group"
          aria-label="Orientation de la pièce 3D"
          className="inline-flex items-center p-0.5 rounded-[8px] bg-[#E2E0D8] border border-[#1C1914]/10"
        >
          <button
            type="button"
            onClick={() => setSide('front')}
            className={`px-4 py-1.5 rounded-[6px] text-xs font-semibold transition-all ${
              side === 'front'
                ? 'bg-[#1D1C1A] text-[#FAF7F0] shadow-xs'
                : 'text-[#5C5649] hover:text-[#171614]'
            }`}
          >
            Face
          </button>
          <button
            type="button"
            onClick={() => setSide('back')}
            className={`px-4 py-1.5 rounded-[6px] text-xs font-semibold transition-all ${
              side === 'back'
                ? 'bg-[#1D1C1A] text-[#FAF7F0] shadow-xs'
                : 'text-[#5C5649] hover:text-[#171614]'
            }`}
          >
            Dos
          </button>
        </div>

        <button
          type="button"
          onClick={handlePrimaryAction}
          className="px-5 py-2.5 rounded-[8px] bg-[#3B6FF5] hover:bg-[#295CE0] active:scale-[0.98] text-white text-xs font-semibold tracking-[0.01em] shadow-sm transition-all"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}

export function ShowroomRailStage({
  pieces,
  initialFocusedId = '',
  quality = 'hd',
  lightPreset = 0,
  relief,
  toolbarSlot = null,
  onSelectPiece,
  onAddToCart,
  onOpenAtelier
}) {
  const [pageStart, setPageStart] = useState(0);
  const [focusedId, setFocusedId] = useState(initialFocusedId);

  useEffect(() => {
    if (initialFocusedId) {
      setFocusedId(initialFocusedId);
    }
  }, [initialFocusedId]);

  useEffect(() => {
    if (!focusedId) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setFocusedId('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedId]);

  const safePieces = Array.isArray(pieces) ? pieces : [];
  const visibleCount = 4;
  const maxStart = Math.max(0, safePieces.length - visibleCount);
  const clampedStart = Math.min(pageStart, maxStart);
  const visiblePieces = safePieces.slice(
    clampedStart,
    clampedStart + visibleCount
  );

  const focusedPiece =
    safePieces.find((p) => p.id === focusedId) || null;

  const handleFocus = (piece) => {
    setFocusedId(piece.id);
    onSelectPiece?.(piece);
  };

  const canPrev = clampedStart > 0;
  const canNext = clampedStart < maxStart;

  return (
    <div className={STAGE_WRAP_CLS}>
      <ShowroomTopBar
        totalCount={safePieces.length}
        focusedPiece={focusedPiece}
        onCloseFocus={() => setFocusedId('')}
        toolbarSlot={toolbarSlot}
      />

      {!focusedPiece && (
        <ShowroomEditorialHero totalCount={safePieces.length} />
      )}

      {/*imbo/rail*/}
      <div className="relative">
        <div
          onClick={() => focusedPiece && setFocusedId('')}
          className={`transition-all duration-500 ease-out ${
            focusedPiece
              ? 'pointer-events-auto cursor-pointer blur-[8px] opacity-25 scale-[0.97] select-none absolute inset-x-0 top-6 z-10'
              : 'relative z-10 opacity-100 blur-0 scale-100'
          }`}
          aria-hidden={Boolean(focusedPiece)}
        >
          {/* Barre de tringle architecturale continue sur Desktop (4 colonnes) */}
          <div
            className="hidden lg:flex pointer-events-none absolute inset-x-6 top-[19px] z-0 items-center"
            aria-hidden="true"
          >
            <span className="w-[1.5px] h-3.5 bg-[#1C1914]/85 block shrink-0" />
            <span className="h-[1.5px] w-full bg-[#1C1914]/80 block" />
            <span className="w-[1.5px] h-3.5 bg-[#1C1914]/85 block shrink-0" />
          </div>

          {/* Barre de tringle rangée 1 sur Mobile/Tablette (2 colonnes) */}
          <div
            className="flex lg:hidden pointer-events-none absolute inset-x-2 sm:inset-x-6 top-[14px] sm:top-[17px] z-0 items-center"
            aria-hidden="true"
          >
            <span className="w-[1.5px] h-3 bg-[#1C1914]/85 block shrink-0" />
            <span className="h-[1.5px] w-full bg-[#1C1914]/80 block" />
            <span className="w-[1.5px] h-3 bg-[#1C1914]/85 block shrink-0" />
          </div>

          {/* Barre de tringle rangée 2 sur Mobile/Tablette quand > 2 pièces */}
          {visiblePieces.length > 2 && (
            <div
              className="flex lg:hidden pointer-events-none absolute inset-x-2 sm:inset-x-6 top-[346px] sm:top-[401px] z-0 items-center"
              aria-hidden="true"
            >
              <span className="w-[1.5px] h-3 bg-[#1C1914]/85 block shrink-0" />
              <span className="h-[1.5px] w-full bg-[#1C1914]/80 block" />
              <span className="w-[1.5px] h-3 bg-[#1C1914]/85 block shrink-0" />
            </div>
          )}

          {/* Flèches latérales rondes minimalistes */}
          {!focusedPiece && (
            <>
              <button
                type="button"
                onClick={() =>
                  setPageStart((s) =>
                    s > 0 ? s - 1 : Math.max(0, safePieces.length - visibleCount)
                  )
                }
                aria-label="Pièce précédente sur la tringle"
                className={`hidden sm:flex absolute -left-3 lg:-left-5 top-[42%] z-20 w-8 h-8 rounded-full border border-[#1C1914]/15 bg-[#FAF8F3]/90 items-center justify-center text-xs text-[#1C1914] hover:bg-white transition-all ${
                  canPrev || safePieces.length >= 4 ? 'opacity-90' : 'opacity-40'
                }`}
              >
                ←
              </button>
              <button
                type="button"
                onClick={() =>
                  setPageStart((s) => (s < maxStart ? s + 1 : 0))
                }
                aria-label="Pièce suivante sur la tringle"
                className={`hidden sm:flex absolute -right-3 lg:-right-5 top-[42%] z-20 w-8 h-8 rounded-full border border-[#1C1914]/15 bg-[#FAF8F3]/90 items-center justify-center text-xs text-[#1C1914] hover:bg-white transition-all ${
                  canNext || safePieces.length >= 4 ? 'opacity-90' : 'opacity-40'
                }`}
              >
                →
              </button>
            </>
          )}

          {/* Grille 4 pièces suspendues sans aucun cadre */}
          <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 px-2 sm:px-6">
            {visiblePieces.map((piece, idx) => (
              <RailItemColumn
                key={piece.id}
                piece={piece}
                index={clampedStart + idx}
                blurred={Boolean(focusedPiece)}
                onFocusPiece={handleFocus}
              />
            ))}
          </div>
        </div>

        {/* Premier plan Focus 3D (zoom central + nuancier suspendu + Face/Dos) */}
        {focusedPiece && (
          <FocusInspectionOverlay
            piece={focusedPiece}
            quality={quality}
            lightPreset={lightPreset}
            relief={relief}
            onClose={() => setFocusedId('')}
            onAddToCart={onAddToCart}
            onOpenAtelier={onOpenAtelier}
          />
        )}
      </div>
    </div>
  );
}
