import { useEffect, useState } from 'react';
import { Header } from './Header.jsx';
import { BoutiqueView } from './BoutiqueView.jsx';
import { StudioView } from './StudioView.jsx';
import { SuiviView } from './SuiviView.jsx';
import { SignaturesView } from './SignaturesView.jsx';
import {
  PrivacyConsentBanner,
  PrivacyView,
  openCookieSettingsModal
} from './PrivacyView.jsx';
import { CartDrawer } from './CartDrawer.jsx';
import { ArrowUpIcon } from './Icons.jsx';
import { COCKPIT_URL } from '../data/storeCatalog.js';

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

function SystemHaltBanner({ systemHalt }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!systemHalt?.active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [systemHalt?.active]);

  if (!systemHalt?.active) {
    return null;
  }
  const remMs = Math.max(0, Number(systemHalt.until || 0) - now);
  if (systemHalt.until && remMs <= 0) {
    return null;
  }
  const totalSec = Math.ceil(remMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const countdown =
    hrs > 0
      ? `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
      : `${mins}m ${String(secs).padStart(2, '0')}s`;

  return (
    <div
      role="alert"
      className="relative z-30 bg-[#1C1914] text-[#FAF7F0] border-b border-[#C2B088]/35 px-4 py-2.5 text-center text-xs"
    >
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
        <strong>Pause temporaire active :</strong>
        <span>
          {systemHalt.reason ||
            'Les commandes et publications sont momentanément suspendues.'}
        </span>
        {systemHalt.until > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-[#4E4634] text-[#FAF7F0] font-mono text-[11px]">
            Reprise dans {countdown}
          </span>
        )}
      </div>
    </div>
  );
}

function ActiveView(props) {
  const { activeTab, products, studioItem, orders, signatures, isHalted } =
    props;
  if (activeTab === 'confidentialite') {
    return <PrivacyView onBack={() => props.onNavigate('boutique', 'tous')} />;
  }
  if (activeTab === 'studio') {
    return (
      <StudioView
        activeItem={studioItem}
        products={products}
        isHalted={isHalted}
        onSelectItem={props.onSelectItem}
        onAddToCart={props.onAddToCart}
        onTrackProductUse={props.onTrackProductUse}
      />
    );
  }
  if (activeTab === 'suivi') {
    return <SuiviView orders={orders} />;
  }
  if (activeTab === 'signatures') {
    return (
      <SignaturesView
        products={products}
        signatures={signatures}
        isHalted={isHalted}
        onAddSignature={props.onAddSignature}
      />
    );
  }
  return (
    <BoutiqueView
      products={products}
      maison={props.activeMaison}
      initialQuery={props.initialQuery}
      isHalted={isHalted}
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
        <span>© 2026 Ta référence · Kinshasa, RDC (Code du Numérique &amp; OHADA)</span>
        <nav
          aria-label="Liens réglementaires et gestion"
          className="flex flex-wrap items-center justify-center gap-3.5"
        >
          <a
            href="/confidentialite"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('confidentialite', 'tous');
            }}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Mentions légales &amp; CGV
          </a>
          <button
            type="button"
            onClick={openCookieSettingsModal}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Cookies
          </button>
          <a
            href={COCKPIT_URL}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Gestion ↗
          </a>
        </nav>
      </div>
    </footer>
  );
}

function BackToTopButton({ visible }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="back-to-top animate-rise"
      aria-label="Remonter en haut"
    >
      <ArrowUpIcon className="w-3.5 h-3.5" />
    </button>
  );
}

export function AppShell(props) {
  const { store, nav, studioItem, onSelectItem, cartOpen, glowDissolved, actions } =
    props;
  return (
    <div
      className="relative min-h-[100dvh] vintage-sand-bg flex flex-col"
      onTouchStart={nav.handleTouchStart}
      onTouchEnd={nav.handleTouchEnd}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#1C1914] focus:text-[#FAF7F0] focus:text-xs"
      >
        Aller au contenu principal
      </a>
      <AmbientBackdrop dissolved={glowDissolved} />
      <SystemHaltBanner systemHalt={store.systemHalt} />
      <Header
        activeTab={nav.activeTab}
        onChangeTab={nav.switchTab}
        cartCount={store.cart.length}
        onOpenCart={actions.onOpenCart}
        dockHidden={nav.chromeHidden}
      />
      <main id="main-content" className={MAIN_CLS}>
        <div key={nav.activeTab} className="animate-tab-enter">
          <ActiveView
            activeTab={nav.activeTab}
            activeMaison={nav.activeMaison}
            initialQuery={nav.initialQuery}
            products={store.products}
            studioItem={studioItem}
            orders={store.orders}
            signatures={store.signatures}
            isHalted={store.isHalted}
            onSelectItem={onSelectItem}
            onSelectMaison={(m) => nav.navigate('boutique', m)}
            onNavigate={nav.navigate}
            onAddToCart={actions.onAddToCart}
            onOpenStudio={actions.onOpenStudio}
            onAddSignature={store.addSignature}
            onTrackProductUse={store.trackProductUse}
          />
        </div>
      </main>
      <SiteFooter onNavigate={nav.navigate} />
      <BackToTopButton visible={nav.showTop} />
      <PrivacyConsentBanner />
      <CartDrawer
        isOpen={cartOpen}
        items={store.cart}
        isHalted={store.isHalted}
        onClose={actions.onCloseCart}
        onRemove={store.removeFromCart}
        onCheckout={actions.onCheckoutDone}
        onPaymentIncident={store.reportPaymentIncident}
      />
    </div>
  );
}
