import { useEffect, useRef, useState } from 'react';
import { Header } from './components/Header.jsx';
import { BoutiqueView } from './components/BoutiqueView.jsx';
import { StudioView } from './components/StudioView.jsx';
import { SuiviView } from './components/SuiviView.jsx';
import { SignaturesView } from './components/SignaturesView.jsx';
import { CartDrawer } from './components/CartDrawer.jsx';
import { OneTimeImportPanel } from './components/OneTimeImportPanel.jsx';
import { ArrowUpIcon } from './components/Icons.jsx';
import { BRAND_SLOGAN, COCKPIT_URL, NAV_TABS } from './data/storeCatalog.js';
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from './security/vaultCore.js';
import {
  pullPublishedState,
  pushClientEvent
} from './security/bridgeClient.js';
import {
  applyRouteSeo,
  buildRoutePath,
  parseLocationRoute,
  syncCatalogJsonLd
} from './seo/seoManager.js';
import { useAtmosphericMotion } from './hooks/useAtmosphericMotion.js';

const TAB_ORDER = NAV_TABS.map((t) => t.id);
const SCROLL_TOP_PX = 240;
const SCROLL_IMMERSION_START_PX = 24;
const SCROLL_DELTA_HIDE = 5;
const SCROLL_DELTA_REVEAL = -18;
const SWIPE_MIN_PX = 54;
const SWIPE_AXIS_RATIO = 1.35;
const SWIPE_COOLDOWN_MS = 160;
const ORDER_CODE_MIN = 1000;
const ORDER_CODE_SPAN = 9000;
const MAX_SIGNATURES = 50;
const SWIPE_IGNORE_SEL =
  'input, select, textarea, button, a, label, canvas, [data-no-swipe="true"], .no-scrollbar, [role="dialog"]';

const SHELL_WIDTH =
  'max-w-6xl xl:max-w-7xl 2xl:max-w-[1520px] mx-auto px-3 sm:px-6 lg:px-8';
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

function isPrivateImportHash() {
  return window.location.hash === '#canal-initial';
}

function buildOrder(cart, paymentInfo) {
  const total = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const code = Math.floor(ORDER_CODE_MIN + Math.random() * ORDER_CODE_SPAN);
  return {
    id: `TR-2026-${code}`,
    date: new Date().toISOString().split('T')[0],
    amount: total,
    paymentMethod: paymentInfo?.paymentMethod || 'Mobile Money',
    depositId: paymentInfo?.depositId || '',
    step: 1
  };
}

function resolveSwipeTarget(activeTab, deltaX, deltaY) {
  const absX = Math.abs(deltaX);
  if (absX < SWIPE_MIN_PX || absX < Math.abs(deltaY) * SWIPE_AXIS_RATIO) {
    return null;
  }
  const idx = TAB_ORDER.indexOf(activeTab);
  if (deltaX < 0 && idx < TAB_ORDER.length - 1) {
    return TAB_ORDER[idx + 1];
  }
  if (deltaX > 0 && idx > 0) {
    return TAB_ORDER[idx - 1];
  }
  return null;
}

function ActiveView({
  activeTab,
  activeMaison,
  initialQuery,
  products,
  studioItem,
  orders,
  signatures,
  onSelectMaison,
  onAddToCart,
  onOpenStudio,
  onSelectItem,
  onAddSignature
}) {
  if (activeTab === 'studio') {
    return (
      <StudioView
        activeItem={studioItem}
        products={products}
        onSelectItem={onSelectItem}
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
        onAddSignature={onAddSignature}
      />
    );
  }
  return (
    <BoutiqueView
      products={products}
      maison={activeMaison}
      initialQuery={initialQuery}
      onSelectMaison={onSelectMaison}
      onAddToCart={onAddToCart}
      onOpenStudio={onOpenStudio}
    />
  );
}

function SiteFooter({ onNavigate }) {
  return (
    <footer className={FOOTER_CLS}>
      <div className={FOOTER_ROW_CLS}>
        <span>© 2026 Ta référence.com — {BRAND_SLOGAN} · Kinshasa, RDC</span>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <a
            href="/maison/bijouterie"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('boutique', 'bijouterie');
            }}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Bijouterie
          </a>
          <a
            href="/maison/horlogerie"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('boutique', 'horlogerie');
            }}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Horlogerie
          </a>
          <a
            href="/maison/maroquinerie"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('boutique', 'maroquinerie');
            }}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Maroquinerie
          </a>
          <a
            href="/maison/textiles"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('boutique', 'textiles');
            }}
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Textiles
          </a>
          <a
            href="/sitemap.xml"
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Plan du site
          </a>
          <a
            href={COCKPIT_URL}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className="hover:text-[#1C1914] transition-colors py-1"
          >
            Gestion ↗
          </a>
        </div>
      </div>
    </footer>
  );
}

function applyBridgePayload(payload, setters) {
  if (Array.isArray(payload.products)) {
    setters.setProducts(payload.products);
    writeStorage(STORAGE_KEYS.PRODUCTS, payload.products);
  }
  if (Array.isArray(payload.orders)) {
    setters.setOrders(payload.orders);
    writeStorage(STORAGE_KEYS.ORDERS, payload.orders);
  }
  if (Array.isArray(payload.signatures)) {
    setters.setSignatures(payload.signatures);
    writeStorage(STORAGE_KEYS.SIGNATURES, payload.signatures);
  }
  if (typeof payload.sealed === 'boolean') {
    writeStorage(STORAGE_KEYS.SEALED, payload.sealed);
  }
}

function useStoreState() {
  const [products, setProducts] = useState(() =>
    readStorage(STORAGE_KEYS.PRODUCTS, [])
  );
  const [cart, setCart] = useState(() => readStorage(STORAGE_KEYS.CART, []));
  const [orders, setOrders] = useState(() =>
    readStorage(STORAGE_KEYS.ORDERS, [])
  );
  const [signatures, setSignatures] = useState(() =>
    readStorage(STORAGE_KEYS.SIGNATURES, [])
  );

  useEffect(() => {
    let active = true;
    const syncNow = () => {
      pullPublishedState().then((payload) => {
        if (active && payload) {
          applyBridgePayload(payload, { setProducts, setOrders, setSignatures });
        }
      });
    };
    syncNow();
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(syncNow, 12000);
    return () => {
      active = false;
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
    };
  }, []);

  const saveProducts = (next) => {
    setProducts(next);
    writeStorage(STORAGE_KEYS.PRODUCTS, next);
  };
  const addToCart = (item) => {
    const next = [...cart, item];
    setCart(next);
    writeStorage(STORAGE_KEYS.CART, next);
  };
  const removeFromCart = (index) => {
    const next = cart.filter((_, i) => i !== index);
    setCart(next);
    writeStorage(STORAGE_KEYS.CART, next);
  };
  const completeOrder = (paymentInfo) => {
    const order = buildOrder(cart, paymentInfo);
    const next = [order, ...orders];
    setOrders(next);
    writeStorage(STORAGE_KEYS.ORDERS, next);
    setCart([]);
    writeStorage(STORAGE_KEYS.CART, []);
    pushClientEvent('order', order);
  };
  const addSignature = (entry) => {
    const next = [entry, ...signatures].slice(0, MAX_SIGNATURES);
    setSignatures(next);
    writeStorage(STORAGE_KEYS.SIGNATURES, next);
    pushClientEvent('signature', entry);
  };

  return {
    products,
    cart,
    orders,
    signatures,
    saveProducts,
    addToCart,
    removeFromCart,
    completeOrder,
    addSignature
  };
}

function useScrollChrome() {
  const [showTop, setShowTop] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY.current;
      const docMax =
        document.documentElement.scrollHeight - window.innerHeight;
      const nearBottom = docMax > 120 && y >= docMax - 24;
      setShowTop(y > SCROLL_TOP_PX);
      if (y <= SCROLL_IMMERSION_START_PX || nearBottom) {
        setChromeHidden(false);
      } else if (delta > SCROLL_DELTA_HIDE) {
        setChromeHidden(true);
      } else if (delta < SCROLL_DELTA_REVEAL) {
        setChromeHidden(false);
      }
      lastY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const resetChrome = () => {
    lastY.current = 0;
    setChromeHidden(false);
    setShowTop(false);
  };

  return { showTop, chromeHidden, resetChrome };
}

function useAppNavigation(cartOpen, importOpen) {
  const initialRoute = parseLocationRoute(
    window.location.pathname,
    window.location.search
  );
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [activeMaison, setActiveMaison] = useState(initialRoute.maison);
  const [initialQuery] = useState(initialRoute.query);
  const chrome = useScrollChrome();
  const touchStart = useRef({ x: 0, y: 0, ignored: false, time: 0 });
  const lastSwipeAt = useRef(0);

  useEffect(() => {
    applyRouteSeo(activeTab, activeMaison);
  }, [activeTab, activeMaison]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationRoute(
        window.location.pathname,
        window.location.search
      );
      setActiveTab(parsed.tab);
      setActiveMaison(parsed.maison);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (tabId, maisonId = 'tous') => {
    const nextMaison = tabId === 'boutique' ? maisonId : 'tous';
    const nextPath = buildRoutePath(tabId, nextMaison);
    if (window.location.pathname !== nextPath && !isPrivateImportHash()) {
      window.history.pushState(null, '', nextPath);
    }
    if (tabId !== activeTab) {
      chrome.resetChrome();
      setActiveTab(tabId);
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
    setActiveMaison(nextMaison);
  };

  const switchTab = (tabId) => {
    navigate(tabId, tabId === 'boutique' ? 'tous' : activeMaison);
  };

  const selectMaison = (maisonId) => {
    navigate('boutique', maisonId);
  };

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) {
      touchStart.current.ignored = true;
      return;
    }
    const t = e.touches[0];
    const ignored = Boolean(e.target?.closest?.(SWIPE_IGNORE_SEL));
    touchStart.current = {
      x: t.clientX,
      y: t.clientY,
      ignored,
      time: Date.now()
    };
  };

  const handleTouchEnd = (e) => {
    const now = Date.now();
    if (
      touchStart.current.ignored ||
      cartOpen ||
      importOpen ||
      now - lastSwipeAt.current < SWIPE_COOLDOWN_MS
    ) {
      return;
    }
    const t = e.changedTouches[0];
    const next = resolveSwipeTarget(
      activeTab,
      t.clientX - touchStart.current.x,
      t.clientY - touchStart.current.y
    );
    if (next) {
      lastSwipeAt.current = now;
      switchTab(next);
    }
  };

  return {
    activeTab,
    activeMaison,
    initialQuery,
    showTop: chrome.showTop,
    chromeHidden: chrome.chromeHidden,
    switchTab,
    selectMaison,
    navigate,
    handleTouchStart,
    handleTouchEnd
  };
}

function useImportModal() {
  const [importOpen, setImportOpen] = useState(() => isPrivateImportHash());

  useEffect(() => {
    const onHash = () => setImportOpen(isPrivateImportHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const closePrivatePanel = () => {
    setImportOpen(false);
    if (isPrivateImportHash()) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const openPrivatePanel = () => setImportOpen(true);

  return { importOpen, openPrivatePanel, closePrivatePanel };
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

export default function App() {
  const store = useStoreState();
  const [studioItem, setStudioItem] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const { importOpen, openPrivatePanel, closePrivatePanel } = useImportModal();
  const nav = useAppNavigation(cartOpen, importOpen);
  const glowDissolved = useAtmosphericMotion();

  useEffect(() => {
    syncCatalogJsonLd(store.products);
  }, [store.products]);

  const dissolvedCls = glowDissolved ? 'is-dissolved' : '';

  return (
    <div
      className="relative min-h-[100dvh] vintage-sand-bg flex flex-col"
      onTouchStart={nav.handleTouchStart}
      onTouchEnd={nav.handleTouchEnd}
    >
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
      <Header
        activeTab={nav.activeTab}
        onChangeTab={nav.switchTab}
        cartCount={store.cart.length}
        onOpenCart={() => setCartOpen(true)}
        dockHidden={nav.chromeHidden}
      />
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
            onAddToCart={(item) => {
              store.addToCart(item);
              setCartOpen(true);
            }}
            onOpenStudio={(item) => {
              setStudioItem(item);
              nav.switchTab('studio');
            }}
            onSelectItem={setStudioItem}
            onAddSignature={store.addSignature}
          />
        </div>
      </main>
      <SiteFooter onNavigate={nav.navigate} onOpenImport={openPrivatePanel} />
      <BackToTopButton visible={nav.showTop && !nav.chromeHidden} />
      <AppOverlays
        store={store}
        cartOpen={cartOpen}
        importOpen={importOpen}
        onCloseCart={() => setCartOpen(false)}
        onCloseImport={closePrivatePanel}
        onCheckoutDone={(info) => {
          store.completeOrder(info);
          setCartOpen(false);
          nav.switchTab('suivi');
        }}
      />
    </div>
  );
}
