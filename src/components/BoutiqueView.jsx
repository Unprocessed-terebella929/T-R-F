import { useState } from 'react';
import { MAISONS } from '../data/storeCatalog.js';
import { PlusIcon, SearchIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';

const SEARCH_INPUT_CLS = [
  'w-full pl-8 pr-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px]',
  'rounded-full border border-[#4E4634]/20 bg-[#FAF7F0] text-xs',
  'focus:outline-none focus:border-[#4E4634]'
].join(' ');
const SORT_SELECT_CLS = [
  'w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px]',
  'rounded-full border border-[#4E4634]/20 bg-[#FAF7F0] text-xs text-[#1C1914]',
  'focus:outline-none focus:border-[#4E4634]'
].join(' ');
const ADD_BTN_CLS = [
  'min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px]',
  'flex items-center justify-center rounded-full btn-limewood shrink-0'
].join(' ');
const SEARCH_ICON_CLS = [
  'w-3.5 h-3.5 text-[#665E4E] absolute left-3',
  'top-1/2 -translate-y-1/2 pointer-events-none'
].join(' ');
const PILL_BASE_CLS = [
  'px-3.5 py-1.5 min-h-[34px] rounded-full',
  'text-xs font-medium whitespace-nowrap shrink-0'
].join(' ');
const VARIANT_DOT_CLS = [
  'w-4 h-4 rounded-full border transition-transform'
].join(' ');
const GRID_CLS = [
  'grid grid-cols-2 md:grid-cols-3',
  'xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-5'
].join(' ');

function updateSpotlight(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
}

function ColorVariantDots({ variants, activeIdx, onSelect }) {
  if (!Array.isArray(variants) || variants.length <= 1) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {variants.map((v, idx) => {
        const active = idx === activeIdx;
        return (
          <button
            key={v.id || idx}
            type="button"
            title={v.colorName || `Teinte ${idx + 1}`}
            aria-label={v.colorName || `Teinte ${idx + 1}`}
            onClick={() => onSelect(idx)}
            style={{ backgroundColor: v.colorHex || '#C2B088' }}
            className={`${VARIANT_DOT_CLS} ${
              active
                ? 'border-[#1C1914] scale-110 ring-1 ring-[#1C1914]'
                : 'border-black/20 opacity-80 hover:opacity-100'
            }`}
          />
        );
      })}
    </div>
  );
}

function ProductTile({ item, index, isHalted, onOpenStudio, onAddToCart }) {
  const [colorIdx, setColorIdx] = useState(0);
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const currentVariant = variants[colorIdx] || null;
  const activeImage = currentVariant?.image || item.image;
  const activeColor = currentVariant?.colorName || item.colorName || '';
  const cartTitle = activeColor ? `${item.title} · ${activeColor}` : item.title;
  const priceLabel = item.price > 0 ? `${item.price} $` : '';

  const isFloating3D = Boolean(item.studio3d?.enabled ?? true);
  const stageBgCls = isFloating3D ? 'bg-transparent p-3' : 'bg-[#EAE2D2]/65';
  const imgFitCls = isFloating3D
    ? 'object-contain drop-shadow-md'
    : 'object-cover';

  return (
    <Reveal delay={(index % 4) * 60}>
      <article
        onMouseMove={updateSpotlight}
        className="archival-card rounded-2xl overflow-hidden flex flex-col h-full"
      >
        <button
          type="button"
          onClick={() => onOpenStudio({ ...item, image: activeImage })}
          className={`w-full block aspect-[4/5] ${stageBgCls} overflow-hidden relative group`}
        >
          <img
            src={activeImage}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className={`w-full h-full ${imgFitCls} transition-transform duration-500 group-hover:scale-105`}
          />
          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#FAF7F0]/90 border border-[#4E4634]/20 text-[9.5px] font-bold uppercase tracking-wider text-[#4E4634]">
            3D Room
          </span>
        </button>
        <div className="p-3 sm:p-3.5 flex-1 flex items-end justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-sm sm:text-base text-[#1C1914] leading-snug truncate">
              {item.title}
            </h2>
            {priceLabel && (
              <p className="text-xs font-bold text-[#4E4634]">{priceLabel}</p>
            )}
            <ColorVariantDots
              variants={variants}
              activeIdx={colorIdx}
              onSelect={setColorIdx}
            />
          </div>
          <button
            type="button"
            disabled={isHalted}
            onClick={() =>
              onAddToCart({ ...item, image: activeImage, title: cartTitle })
            }
            className={`${ADD_BTN_CLS} disabled:opacity-45`}
            aria-label="Ajouter au panier"
          >
            <PlusIcon className="w-4 h-4" />
          </button>
        </div>
      </article>
    </Reveal>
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
      if (sortBy === 'asc') return a.price - b.price;
      if (sortBy === 'desc') return b.price - a.price;
      return 0;
    });
}

export function BoutiqueView(props) {
  const { products, maison = 'tous', onSelectMaison, initialQuery = '' } = props;
  const [localMaison, setLocalMaison] = useState(maison);
  const [query, setQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState('recent');
  const activeMaison = onSelectMaison ? maison : localMaison;
  const handleSelectMaison = onSelectMaison || setLocalMaison;
  const filtered = filterProducts(products, activeMaison, query, sortBy);

  return (
    <section className="space-y-5 animate-rise">
      <h1 className="sr-only">Boutique Ta référence — Sélection et 3D Room</h1>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <nav
          aria-label="Catégories"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {MAISONS.map((m) => {
            const tone = activeMaison === m.id ? 'btn-limewood' : 'btn-vintage-ghost';
            const href = m.id === 'tous' ? '/' : `/maison/${m.id}`;
            return (
              <a
                key={m.id}
                href={href}
                aria-current={activeMaison === m.id ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectMaison(m.id);
                }}
                className={`${PILL_BASE_CLS} ${tone} inline-flex items-center`}
              >
                {m.label}
              </a>
            );
          })}
        </nav>

        {products.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-48 min-w-0">
              <SearchIcon className={SEARCH_ICON_CLS} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher..."
                className={SEARCH_INPUT_CLS}
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Trier"
              className={SORT_SELECT_CLS}
            >
              <option value="recent">Récents</option>
              <option value="asc">Prix ↑</option>
              <option value="desc">Prix ↓</option>
            </select>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-xl text-[#4E4634]/80">
            {products.length === 0
              ? 'Aucune pièce publiée pour le moment.'
              : 'Aucun résultat.'}
          </p>
        </div>
      ) : (
        <div className={GRID_CLS}>
          {filtered.map((item, idx) => (
            <ProductTile
              key={item.id}
              item={item}
              index={idx}
              isHalted={props.isHalted}
              onOpenStudio={props.onOpenStudio}
              onAddToCart={props.onAddToCart}
            />
          ))}
        </div>
      )}
    </section>
  );
}
