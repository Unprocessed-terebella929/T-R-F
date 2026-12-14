import { useState } from 'react';
import { MAISONS } from '../data/storeCatalog.js';
import { resolveShowroomCollection } from '../data/showroomCapsule.js';
import { PlusIcon, SearchIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';
import { ShowroomRailStage } from './ShowroomRailStage.jsx';

const EMPTY_SLOTS = ['I', 'II', 'III'];

const BANNER_CLS = [
  'bling-banner rounded-2xl border border-[#4E4634]/15 bg-[#FAF7F0]/88',
  'px-3.5 sm:px-5 lg:px-6 py-3.5 sm:py-4 lg:py-5',
  'flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4'
].join(' ');
const SEARCH_INPUT_CLS = [
  'w-full pl-8 pr-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[36px]',
  'rounded-full border border-[#4E4634]/20 bg-white text-xs',
  'focus:outline-none focus:border-[#4E4634]'
].join(' ');
const SORT_SELECT_CLS = [
  'w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[36px]',
  'rounded-full border border-[#4E4634]/20 bg-white text-xs text-[#1C1914]',
  'focus:outline-none focus:border-[#4E4634]'
].join(' ');
const ARCHIVE_CARD_CLS = [
  'archival-card archival-ambient rounded-2xl p-4',
  'flex flex-col justify-between min-h-[215px]'
].join(' ');
const ARCHIVE_HEAD_CLS = [
  'relative z-10 flex items-center justify-between',
  'text-[10px] tracking-[0.2em] text-[#665E4E]'
].join(' ');
const ARCHIVE_MID_CLS = [
  'relative z-10 my-6 border-y border-dashed border-[#4E4634]/20',
  'py-5 text-center space-y-1'
].join(' ');
const EMPTY_BAR_CLS = [
  'flex items-center justify-between gap-2',
  'border-y border-[#4E4634]/15 py-2.5 px-1'
].join(' ');
const ADD_BTN_CLS = [
  'min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px]',
  'flex items-center justify-center rounded-full btn-limewood shrink-0'
].join(' ');
const SEARCH_ICON_CLS = [
  'w-3.5 h-3.5 text-[#665E4E] absolute left-3',
  'top-1/2 -translate-y-1/2 pointer-events-none'
].join(' ');
const KICKER_CLS = [
  'text-[10px] uppercase tracking-[0.22em] text-[#665E4E]',
  'flex items-center gap-1.5'
].join(' ');
const TOOLS_CLS = [
  'w-full md:w-auto flex flex-col sm:flex-row',
  'items-stretch sm:items-center gap-2'
].join(' ');
const PILL_BASE_CLS = [
  'px-3.5 py-2 sm:py-1.5 min-h-[36px] rounded-full',
  'text-xs font-medium whitespace-nowrap shrink-0'
].join(' ');
const VARIANT_BTN_BASE = [
  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md',
  'text-[10px] font-medium border transition-all'
].join(' ');
const FAQ_SUMMARY_CLS = [
  'cursor-pointer font-medium text-[#1C1914] list-none',
  'flex items-center justify-between gap-2'
].join(' ');
const GRID_CLS = [
  'grid grid-cols-1 min-[340px]:grid-cols-2 md:grid-cols-3',
  'xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-5'
].join(' ');
const MAISON_LINK_CLS =
  'underline decoration-[#C2B088] underline-offset-2 text-[#1C1914]';

const MAISON_FAQ = [
  {
    q: 'Quels moyens de paiement sont acceptés à Kinshasa ?',
    a: [
      'Règlement sécurisé par Mobile Money RDC (Vodacom M-Pesa,',
      'Orange Money, Airtel Money en USD ou CDF via SasPay)',
      'ainsi que le paiement à la livraison.'
    ].join(' ')
  },
  {
    q: 'Comment examiner une pièce avant de la commander ?',
    a: [
      'Chaque pièce s’ouvre dans notre Studio d’examen 3D avec',
      'rotation 90°, zoom haute précision et vue orbite pour',
      'vérifier chaque finition.'
    ].join(' ')
  },
  {
    q: 'Comment se déroule la livraison à Kinshasa ?',
    a: [
      'Chaque commande validée est suivie en 4 sphères transparentes :',
      'Commande reçue, Préparation atelier, En acheminement,',
      'puis Livrée & signée.'
    ].join(' ')
  }
];

function updateSpotlight(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
}

function ArchiveSlotCard({ roman, index }) {
  return (
    <Reveal delay={index * 95}>
      <div
        onMouseMove={updateSpotlight}
        style={{ '--glint-delay': `${index * 1.8}s` }}
        className={ARCHIVE_CARD_CLS}
      >
        <div className={ARCHIVE_HEAD_CLS}>
          <span>ARCHIVE {roman}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#C2B088] animate-archival-dot" />
        </div>
        <div className={ARCHIVE_MID_CLS}>
          <div className="flex justify-center">
            <span className="text-[10px] text-[#C2B088] animate-sparkle">✦</span>
          </div>
          <span className="block font-display text-lg text-[#4E4634]/85">
            Pièce à paraître
          </span>
        </div>
        <div className="relative z-10 flex items-center justify-between">
          <span className="h-1.5 w-14 rounded-full bg-[#EAE2D2]" />
          <span className="text-[10px] tracking-[0.18em] text-[#665E4E]/75">
            ÉDITION I
          </span>
        </div>
      </div>
    </Reveal>
  );
}

function EmptyCatalogGrid() {
  return (
    <div className="space-y-4">
      <Reveal>
        <div className={EMPTY_BAR_CLS}>
          <span className="embroidered-mark shrink-0">
            ·⊹ <span className="text-[#C2B088] animate-sparkle">✦</span>
          </span>
          <p className="text-[11px] sm:text-xs text-[#665E4E] text-center leading-snug">
            Catalogue vierge — prêt pour votre première sélection photo.
          </p>
          <span className="embroidered-mark shrink-0">
            <span className="text-[#C2B088] animate-sparkle">✦</span> ⊹·
          </span>
        </div>
      </Reveal>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5">
        {EMPTY_SLOTS.map((roman, index) => (
          <ArchiveSlotCard key={roman} roman={roman} index={index} />
        ))}
      </div>
    </div>
  );
}

function ColorVariantBar({ variants, activeIdx, onSelect }) {
  if (!Array.isArray(variants) || variants.length === 0) {
    return null;
  }
  const firstHex = variants[0]?.colorHex || '#8C2D2D';
  const secondHex = variants[1]?.colorHex || firstHex;
  const dualBg = `linear-gradient(135deg, ${firstHex} 50%, ${secondHex} 50%)`;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {variants.length >= 2 && (
        <span
          title="Pièce multi-couleurs"
          className="w-4 h-4 rounded-sm border border-[#4E4634]/35 shrink-0"
          style={{ background: dualBg }}
        />
      )}
      {variants.map((v, idx) => {
        const tone =
          idx === activeIdx
            ? 'border-[#1C1914] bg-[#1C1914] text-[#FAF7F0]'
            : 'border-[#4E4634]/25 bg-[#F4EFE4] text-[#1C1914]';
        return (
          <button
            key={v.id || idx}
            type="button"
            onClick={() => onSelect(idx)}
            className={`${VARIANT_BTN_BASE} ${tone}`}
          >
            <span
              className="w-2.5 h-2.5 rounded-xs border border-black/20 shrink-0"
              style={{ backgroundColor: v.colorHex || '#C2B088' }}
            />
            <span>{v.colorName || `Couleur ${idx + 1}`}</span>
          </button>
        );
      })}
    </div>
  );
}

function ProductTileDetails({ item, variants, colorIdx, onColorSelect, onAdd }) {
  const priceLabel = item.price > 0 ? `${item.price} $` : 'Sur demande';
  return (
    <div className="p-2.5 sm:p-3.5 lg:p-4 flex-1 flex flex-col justify-between gap-2">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-[#665E4E] truncate">
            {item.category}
          </p>
          <p className="text-[11px] sm:text-xs font-bold text-[#1C1914] shrink-0">
            {priceLabel}
          </p>
        </div>
        <h3 className="font-display text-sm sm:text-base lg:text-lg text-[#1C1914] leading-snug truncate">
          {item.title}
        </h3>
        {item.description && (
          <p className="text-[11px] text-[#665E4E] line-clamp-2 whitespace-pre-line break-words leading-relaxed">
            {item.description}
          </p>
        )}
        <ColorVariantBar variants={variants} activeIdx={colorIdx} onSelect={onColorSelect} />
      </div>
      <div className="flex items-center justify-end pt-1">
        <button type="button" onClick={onAdd} className={ADD_BTN_CLS} aria-label="Ajouter au panier">
          <PlusIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function ProductTile({ item, index, onOpenStudio, onAddToCart }) {
  const [colorIdx, setColorIdx] = useState(0);
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const currentVariant = variants[colorIdx] || null;
  const activeImage = currentVariant?.image || item.image;
  const activeColor = currentVariant?.colorName || item.colorName || '';
  const openTitle = activeColor ? `${item.title} (${activeColor})` : item.title;
  const cartTitle = activeColor ? `${item.title} · ${activeColor}` : item.title;

  const isFloating3D = Boolean(item.studio3d?.enabled);
  const stageBgCls = isFloating3D
    ? 'bg-transparent p-3'
    : 'bg-[#EAE2D2]';
  const imgFitCls = isFloating3D
    ? 'object-contain drop-shadow-md'
    : 'object-cover';

  return (
    <Reveal delay={(index % 3) * 80}>
      <article
        onMouseMove={updateSpotlight}
        className="archival-card rounded-2xl overflow-hidden flex flex-col h-full"
      >
        <button
          type="button"
          onClick={() => onOpenStudio({ ...item, image: activeImage, title: openTitle })}
          className={`w-full block aspect-[4/5] ${stageBgCls} overflow-hidden relative`}
        >
          <img
            src={activeImage}
            alt={`${item.title} — ${item.category || 'Sélection'} · Ta référence.com Kinshasa`}
            loading="lazy"
            decoding="async"
            className={`w-full h-full ${imgFitCls} transition-transform duration-500 hover:scale-105`}
          />
        </button>
        <ProductTileDetails
          item={item}
          variants={variants}
          colorIdx={colorIdx}
          onColorSelect={setColorIdx}
          onAdd={() => onAddToCart({ ...item, image: activeImage, title: cartTitle })}
        />
      </article>
    </Reveal>
  );
}

function BoutiqueToolbar({ query, onQueryChange, sortBy, onSortChange }) {
  return (
    <div className={BANNER_CLS}>
      <div className="space-y-1 min-w-0">
        <p className={KICKER_CLS}>
          <span className="text-[#C2B088] animate-sparkle">✦</span>
          <span>Maison de sélection · Kinshasa</span>
        </p>
        <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl text-[#1C1914] leading-tight">
          L’essentiel, bien choisi.
        </h1>
      </div>
      <div className={TOOLS_CLS}>
        <div className="relative flex-1 sm:w-52 lg:w-60 min-w-0">
          <SearchIcon className={SEARCH_ICON_CLS} />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Rechercher..."
            className={SEARCH_INPUT_CLS}
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          aria-label="Trier les pièces"
          className={SORT_SELECT_CLS}
        >
          <option value="recent">Récents</option>
          <option value="asc">Prix croissant</option>
          <option value="desc">Prix décroissant</option>
        </select>
      </div>
    </div>
  );
}

function MaisonFilterRail({ maison, onSelect }) {
  return (
    <nav
      aria-label="Maisons de sélection"
      className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 no-scrollbar"
    >
      {MAISONS.map((m) => {
        const tone = maison === m.id ? 'btn-limewood' : 'btn-vintage-ghost';
        const href = m.id === 'tous' ? '/' : `/maison/${m.id}`;
        return (
          <a
            key={m.id}
            href={href}
            aria-current={maison === m.id ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onSelect(m.id);
            }}
            className={`${PILL_BASE_CLS} ${tone} inline-flex items-center`}
          >
            {m.label}
          </a>
        );
      })}
    </nav>
  );
}

function MaisonCategoryLink({ id, onSelectMaison }) {
  return (
    <a
      href={`/maison/${id}`}
      onClick={(e) => {
        e.preventDefault();
        onSelectMaison(id);
      }}
      className={MAISON_LINK_CLS}
    >
      {id}
    </a>
  );
}

function EditorialMaisonBand({ onSelectMaison }) {
  return (
    <section
      aria-labelledby="editorial-maison-heading"
      className="archival-card rounded-2xl p-5 sm:p-6 space-y-4 mt-2"
    >
      <div className="space-y-1.5">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#665E4E]">
          ·⊹ À propos de Ta référence.com · Kinshasa, RDC ⊹·
        </p>
        <h2 id="editorial-maison-heading" className="font-display text-xl sm:text-2xl text-[#1C1914]">
          Une maison de sélection dédiée à l’essentiel
        </h2>
        <p className="text-xs text-[#665E4E] leading-relaxed max-w-3xl">
          Basée à Kinshasa en République Démocratique du Congo, Ta référence.com réunit des
          pièces durables et soignées en{' '}
          <MaisonCategoryLink id="bijouterie" onSelectMaison={onSelectMaison} />,{' '}
          <MaisonCategoryLink id="horlogerie" onSelectMaison={onSelectMaison} />,{' '}
          <MaisonCategoryLink id="maroquinerie" onSelectMaison={onSelectMaison} /> et{' '}
          <MaisonCategoryLink id="textiles" onSelectMaison={onSelectMaison} />. Paiement fluide par
          Vodacom M-Pesa, Orange Money, Airtel Money ou à la livraison.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        {MAISON_FAQ.map((item) => (
          <details
            key={item.q}
            className="rounded-xl border border-[#4E4634]/15 bg-[#F4EFE4]/60 px-3.5 py-2.5 text-xs"
          >
            <summary className={FAQ_SUMMARY_CLS}>
              <span>{item.q}</span>
              <span className="text-[#C2B088] shrink-0">✦</span>
            </summary>
            <p className="text-[11px] text-[#665E4E] leading-relaxed mt-2">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function filterProducts(products, maison, query, sortBy) {
  const term = query.trim().toLowerCase();
  return products
    .filter((item) => maison === 'tous' || item.category === maison)
    .filter((item) =>
      `${item.title || ''} ${item.description || ''}`
        .toLowerCase()
        .includes(term)
    )
    .sort((a, b) => {
      if (sortBy === 'asc') {
        return a.price - b.price;
      }
      if (sortBy === 'desc') {
        return b.price - a.price;
      }
      return 0;
    });
}

export function BoutiqueView(props) {
  const { products, maison = 'tous', onSelectMaison, initialQuery = '' } = props;
  const [localMaison, setLocalMaison] = useState(maison);
  const [query, setQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState('recent');
  const [displayMode, setDisplayMode] = useState('rail');
  const activeMaison = onSelectMaison ? maison : localMaison;
  const handleSelectMaison = onSelectMaison || setLocalMaison;
  const filtered = filterProducts(products, activeMaison, query, sortBy);
  const showroomPieces = resolveShowroomCollection(filtered);

  return (
    <section className="space-y-6 animate-rise">
      <BoutiqueToolbar query={query} onQueryChange={setQuery} sortBy={sortBy} onSortChange={setSortBy} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MaisonFilterRail maison={activeMaison} onSelect={handleSelectMaison} />
        <div
          role="group"
          aria-label="Mode d’affichage de la vitrine"
          className="inline-flex items-center p-0.5 rounded-full border border-[#4E4634]/18 bg-[#FAF7F0]"
        >
          <button
            type="button"
            onClick={() => setDisplayMode('rail')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              displayMode === 'rail'
                ? 'bg-[#1C1914] text-[#FAF7F0]'
                : 'text-[#665E4E] hover:text-[#1C1914]'
            }`}
          >
            Showroom 3D
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('grid')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              displayMode === 'grid'
                ? 'bg-[#1C1914] text-[#FAF7F0]'
                : 'text-[#665E4E] hover:text-[#1C1914]'
            }`}
          >
            Grille
          </button>
        </div>
      </div>

      {displayMode === 'rail' ? (
        <ShowroomRailStage
          pieces={showroomPieces}
          quality="standard"
          onAddToCart={props.onAddToCart}
          onOpenAtelier={(piece) =>
            props.onOpenStudio?.(piece.isDemoCapsule ? null : piece)
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyCatalogGrid />
      ) : (
        <div className={GRID_CLS}>
          {filtered.map((item, idx) => (
            <ProductTile
              key={item.id}
              item={item}
              index={idx}
              onOpenStudio={props.onOpenStudio}
              onAddToCart={props.onAddToCart}
            />
          ))}
        </div>
      )}
      <EditorialMaisonBand onSelectMaison={handleSelectMaison} />
    </section>
  );
}
