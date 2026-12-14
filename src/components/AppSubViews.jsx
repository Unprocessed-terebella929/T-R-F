import { Header } from './Header.jsx';
import { BoutiqueView } from './BoutiqueView.jsx';
import { StudioView } from './StudioView.jsx';
import { SuiviView } from './SuiviView.jsx';
import { SignaturesView } from './SignaturesView.jsx';
import { CartDrawer } from './CartDrawer.jsx';
import { OneTimeImportPanel } from './OneTimeImportPanel.jsx';
import { ArrowUpIcon } from './Icons.jsx';
import { BRAND_SLOGAN, COCKPIT_URL } from '../data/storeCatalog.js';

const SHELL_WIDTH = [
  'max-w-6xl xl:max-w-7xl 2xl:max-w-[1520px] mx-auto',
  'pl-[max(0.75rem,env(safe-area-inset-left))]',
  'pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 lg:px-8'
].join(' ');
const MAIN_CLS = `relative z-10 flex-1 w-full ${SHELL_WIDTH} py-4 sm:py-6 lg:py-8`;
const FOOTER_CLS = [
  'border-t border-[#4E4634]/15 py-5 text-center',
  'pb-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))] lg:pb-6'
].join(' ');
const FOOTER_ROW_CLS = [
  SHELL_WIDTH,
  'flex flex-col sm:flex-row items-center justify-between',
  'gap-2 text-[11px] text-[#665E4E]'
].join(' ');
const TOP_BTN_CLS = 'back-to-top animate-rise';
const FOOTER_MAISONS = [
  { id: 'bijouterie', label: 'Bijouterie' },
  { id: 'horlogerie', label: 'Horlogerie' },
  { id: 'maroquinerie', label: 'Maroquinerie' },
  { id: 'textiles', label: 'Textiles' }
];

function AmbientBackdrop({ dissolved }) {
  const dissolvedCls = dissolved ? 'is-dissolved' : '';
  return (
    <>
      <div
        className={`ambient-glow-layer ${dissolvedCls}`}
        aria-hidden="true"
      >
        <span className="ambient-glow-left" />
        <span className="ambient-glow-right" />
      </div>
      <div
        className={`viewport-relief-frame ${dissolvedCls}`}
        aria-hidden="true"
      />
    </>
  );
}

function ActiveView(props) {
  const { activeTab, products, studioItem, orders, signatures } = props;
  if (activeTab === 'studio') {
    return (
      <StudioView
        activeItem={studioItem}
        products={products}
        onSelectItem={props.onSelectItem}
        onAddToCart={props.onAddToCart}
      />
    );
  }
  if (activeTab === 'suivi') {
    return <SuiviView orders={orders} />;
  }
  if (activeTab === 'signatures') {
    return (
      <SignaturesView
        signatures={signatures}
        onAddSignature={props.onAddSignature}
      />
    );
  }
  return (
    <BoutiqueView
      products={products}
      maison={props.activeMaison}
      initialQuery={props.initialQuery}
      onSelectMaison={props.onSelectMaison}
      onAddToCart={props.onAddToCart}
      onOpenStudio={props.onOpenStudio}
    />
  );
}

function SiteFooter({ onNavigate }) {
  return (
    <footer className={FOOTER_CLS}>
      <div className={FOOTER_ROW_CLS}>
        <span>© 2026 Ta référence.com — {BRAND_SLOGAN} · Kinshasa, RDC</span>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {FOOTER_MAISONS.map((m) => (
            <a
              key={m.id}
              href={`/maison/${m.id}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('boutique', m.id);
              }}
              className="hover:text-[#1C1914] transition-colors py-1"
            >
              {m.label}
            </a>
          ))}
          <a
            href="/sitemap.xml"
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Plan du site
          </a>
          <a
            href={COCKPIT_URL}
            target="_blank" rel="nofollow noopener noreferrer"
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Gestion ↗
          </a>
        </div>
      </div>
    </footer>
  );
}

function BackToTopButton({ visible }) {
  if (!visible) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={TOP_BTN_CLS}
      aria-label="Remonter en haut"
    >
      <ArrowUpIcon className="w-3.5 h-3.5" />
    </button>
  );
}

function AppOverlays({
  store,
  cartOpen,
  importOpen,
  onCloseCart,
  onCloseImport,
  onCheckoutDone
}) {
  return (
    <>
      <CartDrawer
        isOpen={cartOpen}
        items={store.cart}
        onClose={onCloseCart}
        onRemove={store.removeFromCart}
        onCheckout={onCheckoutDone}
      />
      {importOpen && (
        <OneTimeImportPanel
          products={store.products}
          onSaveProducts={store.saveProducts}
          onClose={onCloseImport}
        />
      )}
    </>
  );
}

function AppMainContent({ nav, store, studioItem, onSelectItem, actions }) {
  return (
    <main className={MAIN_CLS}>
      <div key={nav.activeTab} className="animate-tab-enter">
        <ActiveView
          activeTab={nav.activeTab}
          activeMaison={nav.activeMaison}
          initialQuery={nav.initialQuery}
          products={store.products}
          studioItem={studioItem}
          orders={store.orders}
          signatures={store.signatures}
          onSelectMaison={nav.selectMaison}
          onAddToCart={actions.onAddToCart}
          onOpenStudio={actions.onOpenStudio}
          onSelectItem={onSelectItem}
          onAddSignature={store.addSignature}
        />
      </div>
    </main>
  );
}

export function AppShell(props) {
  const { store, nav, studioItem, onSelectItem, cartOpen, importOpen } = props;
  const { onCloseImport, glowDissolved, actions } = props;
  return (
    <div
      className="relative min-h-[100dvh] vintage-sand-bg flex flex-col"
      onTouchStart={nav.handleTouchStart}
      onTouchEnd={nav.handleTouchEnd}
    >
      <AmbientBackdrop dissolved={glowDissolved} />
      <Header
        activeTab={nav.activeTab}
        onChangeTab={nav.switchTab}
        cartCount={store.cart.length}
        onOpenCart={actions.onOpenCart}
        dockHidden={nav.chromeHidden}
      />
      <AppMainContent
        nav={nav}
        store={store}
        studioItem={studioItem}
        onSelectItem={onSelectItem}
        actions={actions}
      />
      <SiteFooter onNavigate={nav.navigate} />
      <BackToTopButton visible={nav.showTop && !nav.chromeHidden} />
      <AppOverlays
        store={store}
        cartOpen={cartOpen}
        importOpen={importOpen}
        onCloseCart={actions.onCloseCart}
        onCloseImport={onCloseImport}
        onCheckoutDone={actions.onCheckoutDone}
      />
    </div>
  );
}
