import { useState } from 'react';
import { MAISONS } from '../data/storeCatalog.js';
import { PlusIcon, SearchIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';

const EMPTY_SLOTS = ['I', 'II', 'III'];

const BANNER_CLS = [
  'bling-banner rounded-2xl border border-[#4E4634]/15 bg-[#FAF7F0]/90',
  'px-4 sm:px-5 lg:px-6 py-4 sm:py-5',
  'flex flex-col md:flex-row md:items-end justify-between gap-4'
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
  'min-w-[40px] min-h-[40px] flex items-center justify-center',
  'rounded-full btn-limewood shrink-0'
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
const GRID_CLS =
  'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5';

function updateSpotlight(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  const mx = `${event.clientX - rect.left}px`;
  const my = `${event.clientY - rect.top}px`;
  event.currentTarget.style.setProperty('--mx', mx);
  event.currentTarget.style.setProperty('--my', my);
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
            <span className="text-[10px] text-[#C2B088] animate-sparkle">
              ✦
            </span>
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

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {variants.length >= 2 && (
        <span
          title="Pièce multi-couleurs"
          className="w-4 h-4 rounded-sm border border-[#4E4634]/35 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${firstHex} 50%, ${secondHex} 50%)`
          }}
        />
      )}
      {variants.map((v, idx) => {
        const active = idx === activeIdx;
        return (
          <button
            key={v.id || idx}
            type="button"
            onClick={() => onSelect(idx)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border transition-all ${
              active
                ? 'border-[#1C1914] bg-[#1C1914] text-[#FAF7F0]'
                : 'border-[#4E4634]/25 bg-[#F4EFE4] text-[#1C1914]'
            }`}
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

function ProductTile({ item, index, onOpenStudio, onAddToCart }) {
  const [colorIdx, setColorIdx] = useState(0);
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const currentVariant = variants[colorIdx] || null;
  const activeImage = currentVariant?.image || item.image;
  const activeColorName = currentVariant?.colorName || item.colorName || '';
  const priceLabel = item.price > 0 ? `${item.price} $` : 'Sur demande';

  const handleSelectStudio = () => {
    onOpenStudio({
      ...item,
      image: activeImage,
      title: activeColorName ? `${item.title} (${activeColorName})` : item.title
    });
  };

  const handleAdd = () => {
    onAddToCart({
      ...item,
      image: activeImage,
      title: activeColorName ? `${item.title} · ${activeColorName}` : item.title
    });
  };

  return (
    <Reveal delay={(index % 3) * 80}>
      <article
        onMouseMove={updateSpotlight}
        className="archival-card rounded-2xl overflow-hidden flex flex-col h-full"
      >
        <button
          type="button"
          onClick={handleSelectStudio}
          className="aspect-[4/5] bg-[#EAE2D2] overflow-hidden relative"
        >
          <img
            src={activeImage}
            alt={item.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
          />
        </button>
        <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#665E4E]">
                {item.category}
              </p>
              <p className="text-xs font-bold text-[#1C1914]">{priceLabel}</p>
            </div>
            <h3 className="font-display text-lg text-[#1C1914] truncate">
              {item.title}
            </h3>
            {item.description && (
              <p className="text-[11px] text-[#665E4E] line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            )}
            <ColorVariantBar
              variants={variants}
              activeIdx={colorIdx}
              onSelect={setColorIdx}
            />
          </div>
          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={handleAdd}
              className={ADD_BTN_CLS}
              aria-label="Ajouter au panier"
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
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
    <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 no-scrollbar">
      {MAISONS.map((m) => {
        const tone = maison === m.id ? 'btn-limewood' : 'btn-vintage-ghost';
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelect(m.id)}
            className={`${PILL_BASE_CLS} ${tone}`}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

function filterProducts(products, maison, query, sortBy) {
  const term = query.trim().toLowerCase();
  return products
    .filter((item) => maison === 'tous' || item.category === maison)
    .filter((item) => item.title.toLowerCase().includes(term))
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

export function BoutiqueView({ products, onAddToCart, onOpenStudio }) {
  const [maison, setMaison] = useState('tous');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const filtered = filterProducts(products, maison, query, sortBy);

  return (
    <section className="space-y-6 animate-rise">
      <BoutiqueToolbar
        query={query}
        onQueryChange={setQuery}
        sortBy={sortBy}
        onSortChange={setSortBy}
      />
      <MaisonFilterRail maison={maison} onSelect={setMaison} />
      {filtered.length === 0 ? (
        <EmptyCatalogGrid />
      ) : (
        <div className={GRID_CLS}>
          {filtered.map((item, idx) => (
            <ProductTile
              key={item.id}
              item={item}
              index={idx}
              onOpenStudio={onOpenStudio}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      )}
    </section>
  );
}
