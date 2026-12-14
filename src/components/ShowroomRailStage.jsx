import { useEffect, useState } from 'react';
import { Real3DViewer } from './Real3DViewer.jsx';

const SHELL_CLS = [
  'relative w-full rounded-3xl',
  'bg-[#FAF7F0]/78 border border-[#4E4634]/12',
  'px-4 sm:px-8 lg:px-10 py-5 sm:py-7',
  'overflow-hidden transition-all duration-500'
].join(' ');

function isLightSwatch(hex = '#EAE2D2') {
  const clean = String(hex).replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 170;
}

function AtelierSeal({ darkInk }) {
  const stroke = darkInk ? '#1C1914' : '#FAF7F0';
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 mx-auto opacity-85"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke={stroke} strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2.5" fill={stroke} />
    </svg>
  );
}

function HangingColorTags({ variants, activeIdx, onSelect }) {
  const valid = Array.isArray(variants)
    ? variants.filter((v) => v && (v.colorName || v.colorHex))
    : [];
  if (valid.length <= 1) {
    return null;
  }
  return (
    <div
      aria-label="Teintes"
      className="flex items-start gap-2.5 sm:gap-3.5 select-none"
    >
      {valid.map((variant, idx) => {
        const active = idx === activeIdx;
        const hex = variant.colorHex || '#4E4634';
        const light = isLightSwatch(hex);
        const ringCls = active
          ? 'ring-2 ring-[#4E4634] ring-offset-2 ring-offset-[#FAF7F0] -translate-y-0.5'
          : 'opacity-80 hover:opacity-100 hover:-translate-y-0.5';

        return (
          <button
            key={variant.id || idx}
            type="button"
            onClick={() => onSelect(idx)}
            className="group flex flex-col items-center focus:outline-none"
          >
            <span
              className="block w-[1.5px] h-6 sm:h-9 bg-[#4E4634]/35 group-hover:bg-[#1C1914]/65 transition-colors"
              aria-hidden="true"
            />
            <span
              style={{ backgroundColor: hex }}
              className={`relative w-10 h-[62px] sm:w-11 sm:h-[68px] rounded-[5px] shadow-xs border border-black/12 flex flex-col items-center justify-between py-2 transition-all duration-300 ${ringCls}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#FAF7F0] border border-black/20"
                aria-hidden="true"
              />
              <AtelierSeal darkInk={light} />
              <span className="h-1" aria-hidden="true" />
            </span>
            {variant.colorName && (
              <span
                className={`mt-1.5 text-[9px] tracking-[0.14em] uppercase font-bold ${
                  active ? 'text-[#1C1914]' : 'text-[#665E4E]'
                }`}
              >
                {variant.colorName}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RailItemColumn({ piece, index, blurred, onFocusPiece }) {
  const [hovered, setHovered] = useState(false);
  const priceLabel = piece.price > 0 ? `${piece.price} $` : '';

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
        aria-label={piece.title}
        className="relative w-full block focus:outline-none bg-transparent border-0 p-0 text-left"
      >
        <Real3DViewer
          image={piece.variants?.[0]?.image || piece.image}
          angles3D={piece.angles3D}
          mode="rail"
          hovered={hovered && !blurred}
          restYawDeg={-24}
          phaseOffset={index * 0.9}
          zoom={1.0}
          relief={piece.studio3d?.relief || 0.65}
          quality="hd"
          autoCutout={true}
          interactiveOrbit={false}
          showShadow={!blurred}
          showCaption={false}
          heightClass="h-[250px] sm:h-[300px] lg:h-[345px]"
        />
      </button>

      {!blurred && (
        <button
          type="button"
          onClick={() => onFocusPiece(piece)}
          className="mt-2 text-left space-y-0.5 focus:outline-none"
        >
          <span className="block text-[9.5px] font-bold tracking-[0.16em] text-[#8C7448]">
            {piece.code}
          </span>
          <span className="block font-display text-base text-[#1C1914] truncate">
            {piece.title}
          </span>
          {(piece.subtitle || priceLabel) && (
            <span className="block text-[9.5px] uppercase tracking-[0.14em] text-[#665E4E] truncate">
              {[piece.subtitle, priceLabel].filter(Boolean).join(' · ')}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

function FocusInspectionOverlay({ piece, onAddToCart }) {
  const variants = Array.isArray(piece.variants) ? piece.variants : [];
  const [colorIdx, setColorIdx] = useState(0);
  const [side, setSide] = useState('front');

  useEffect(() => {
    setColorIdx(0);
    setSide('front');
  }, [piece.id]);

  const currentVar = variants[colorIdx] || variants[0] || null;
  const activeImage = currentVar?.image || piece.image;
  const activeColorName = currentVar?.colorName || piece.colorName || '';
  const canOrder = !piece.isCustomImport && Boolean(onAddToCart);

  const handleOrder = () => {
    if (!canOrder) return;
    const cartTitle = activeColorName
      ? `${piece.title} · ${activeColorName}`
      : piece.title;
    onAddToCart({ ...piece, image: activeImage, title: cartTitle });
  };

  return (
    <div
      className="relative z-20 flex flex-col items-center justify-center pt-2 pb-1 animate-rise"
      role="region"
      aria-label={piece.title}
    >
      <div className="relative w-full max-w-3xl mx-auto flex items-center justify-center">
        <div className="w-full max-w-[340px] sm:max-w-[430px] lg:max-w-[475px] mx-auto">
          <Real3DViewer
            image={activeImage}
            backImage={currentVar?.backImage || ''}
            angles3D={piece.angles3D}
            mode="focus"
            side={side}
            autoRotate={false}
            zoom={1.03}
            relief={piece.studio3d?.relief ?? 0.68}
            quality="hd"
            lightPreset={0}
            autoCutout={true}
            interactiveOrbit={true}
            showShadow={true}
            showCaption={false}
            heightClass="h-[340px] sm:h-[425px] lg:h-[470px]"
          />
        </div>

        <div className="absolute right-1 sm:right-6 md:right-10 top-1 sm:top-2 z-30">
          <HangingColorTags
            variants={variants}
            activeIdx={colorIdx}
            onSelect={setColorIdx}
          />
        </div>
      </div>

      <div className="mt-2 flex flex-col items-center text-center space-y-2.5">
        <div className="space-y-0.5">
          <h2 className="font-display text-2xl sm:text-3xl text-[#1C1914]">
            {piece.title}
          </h2>
          {activeColorName && (
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#665E4E]">
              {activeColorName}
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="Face ou Dos"
          className="inline-flex items-center p-0.5 rounded-full bg-[#EAE2D2] border border-[#4E4634]/15"
        >
          <button
            type="button"
            onClick={() => setSide('front')}
            className={`px-4 py-1 rounded-full text-xs font-medium transition-all ${
              side === 'front'
                ? 'bg-[#1C1914] text-[#FAF7F0]'
                : 'text-[#665E4E] hover:text-[#1C1914]'
            }`}
          >
            Face
          </button>
          <button
            type="button"
            onClick={() => setSide('back')}
            className={`px-4 py-1 rounded-full text-xs font-medium transition-all ${
              side === 'back'
                ? 'bg-[#1C1914] text-[#FAF7F0]'
                : 'text-[#665E4E] hover:text-[#1C1914]'
            }`}
          >
            Dos
          </button>
        </div>

        {canOrder && (
          <button
            type="button"
            onClick={handleOrder}
            className="px-6 py-2.5 rounded-full text-xs font-medium btn-limewood"
          >
            {piece.price > 0
              ? `Commander · ${piece.price} $`
              : 'Ajouter au panier'}
          </button>
        )}
      </div>
    </div>
  );
}

export function ShowroomRailStage({
  pieces,
  initialFocusedId = '',
  toolbarSlot = null,
  emptySlot = null,
  onSelectPiece,
  onAddToCart
}) {
  const safePieces = Array.isArray(pieces) ? pieces : [];
  const [pageStart, setPageStart] = useState(0);
  const [focusedId, setFocusedId] = useState(
    initialFocusedId || (safePieces.length === 1 ? safePieces[0].id : '')
  );

  useEffect(() => {
    if (initialFocusedId) {
      setFocusedId(initialFocusedId);
    } else if (safePieces.length === 1) {
      setFocusedId(safePieces[0].id);
    }
  }, [initialFocusedId, safePieces.length]);

  useEffect(() => {
    if (!focusedId || safePieces.length <= 1) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setFocusedId('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedId, safePieces.length]);

  if (safePieces.length === 0) {
    return (
      <div className={SHELL_CLS}>
        <div className="flex items-center justify-end">{toolbarSlot}</div>
        {emptySlot}
      </div>
    );
  }

  const visibleCount = 4;
  const maxStart = Math.max(0, safePieces.length - visibleCount);
  const clampedStart = Math.min(pageStart, maxStart);
  const visiblePieces = safePieces.slice(
    clampedStart,
    clampedStart + visibleCount
  );

  const focusedPiece =
    safePieces.find((p) => p.id === focusedId) ||
    (safePieces.length === 1 ? safePieces[0] : null);
  const canReturnToRail = Boolean(focusedPiece && safePieces.length > 1);

  return (
    <div className={SHELL_CLS}>
      <div className="flex items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2">{toolbarSlot}</div>
        {canReturnToRail && (
          <button
            type="button"
            onClick={() => setFocusedId('')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium btn-vintage-ghost"
          >
            <span>Galerie ({safePieces.length})</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>

      <div className="relative">
        {safePieces.length > 1 && (
          <div
            onClick={() => canReturnToRail && setFocusedId('')}
            className={`transition-all duration-500 ease-out ${
              focusedPiece
                ? 'pointer-events-auto cursor-pointer blur-[8px] opacity-22 scale-[0.97] select-none absolute inset-x-0 top-4 z-10'
                : 'relative z-10 opacity-100 blur-0 scale-100'
            }`}
            aria-hidden={Boolean(focusedPiece)}
          >
            {/* Ligne de suspension fine intégrée aux teintes Tilleul/Ébène du site */}
            <div
              className="hidden lg:flex pointer-events-none absolute inset-x-6 top-[18px] z-0 items-center"
              aria-hidden="true"
            >
              <span className="w-px h-3 bg-[#4E4634]/55 block shrink-0" />
              <span className="h-px w-full bg-[#4E4634]/45 block" />
              <span className="w-px h-3 bg-[#4E4634]/55 block shrink-0" />
            </div>

            {!focusedPiece && safePieces.length > visibleCount && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPageStart((s) => (s > 0 ? s - 1 : maxStart))
                  }
                  aria-label="Précédent"
                  className="hidden sm:flex absolute -left-3 top-[42%] z-20 w-8 h-8 rounded-full btn-vintage-ghost items-center justify-center text-xs"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPageStart((s) => (s < maxStart ? s + 1 : 0))
                  }
                  aria-label="Suivant"
                  className="hidden sm:flex absolute -right-3 top-[42%] z-20 w-8 h-8 rounded-full btn-vintage-ghost items-center justify-center text-xs"
                >
                  →
                </button>
              </>
            )}

            <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 px-1 sm:px-5">
              {visiblePieces.map((piece, idx) => (
                <RailItemColumn
                  key={piece.id}
                  piece={piece}
                  index={clampedStart + idx}
                  blurred={Boolean(focusedPiece)}
                  onFocusPiece={(p) => {
                    setFocusedId(p.id);
                    onSelectPiece?.(p);
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {focusedPiece && (
          <FocusInspectionOverlay
            piece={focusedPiece}
            onAddToCart={onAddToCart}
          />
        )}
      </div>
    </div>
  );
}
