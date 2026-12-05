import { useEffect, useRef, useState } from 'react';
import { NAV_TABS } from '../data/storeCatalog.js';
import {
  applyRouteSeo,
  buildRoutePath,
  parseLocationRoute
} from '../seo/seoManager.js';

const TAB_ORDER = NAV_TABS.map((t) => t.id);
const SCROLL_TOP_PX = 240;
const SCROLL_IMMERSION_START_PX = 24;
const SCROLL_DELTA_HIDE = 5;
const SCROLL_DELTA_REVEAL = -18;
const MIN_SCROLLABLE_SPAN_PX = 120;
const NEAR_BOTTOM_OFFSET_PX = 24;
const SWIPE_MIN_PX = 54;
const SWIPE_AXIS_RATIO = 1.35;
const SWIPE_COOLDOWN_MS = 160;
const SWIPE_IGNORE_SEL = [
  'input, select, textarea, button, a, label, canvas,',
  '[data-no-swipe="true"], .no-scrollbar, [role="dialog"]'
].join(' ');

function isPrivateImportHash() {
  return window.location.hash === '#canal-initial';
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
      const nearBottom =
        docMax > MIN_SCROLLABLE_SPAN_PX && y >= docMax - NEAR_BOTTOM_OFFSET_PX;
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

function usePopStateSync(setActiveTab, setActiveMaison) {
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
  }, [setActiveTab, setActiveMaison]);
}

function useSwipeNavigation(activeTab, cartOpen, importOpen, switchTab) {
  const touchStart = useRef({ x: 0, y: 0, ignored: false, time: 0 });
  const lastSwipeAt = useRef(0);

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
    const blocked =
      touchStart.current.ignored ||
      cartOpen ||
      importOpen ||
      now - lastSwipeAt.current < SWIPE_COOLDOWN_MS;
    if (blocked) {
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

  return { handleTouchStart, handleTouchEnd };
}

export function useAppNavigation(cartOpen, importOpen) {
  const initialRoute = parseLocationRoute(
    window.location.pathname,
    window.location.search
  );
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [activeMaison, setActiveMaison] = useState(initialRoute.maison);
  const [initialQuery] = useState(initialRoute.query);
  const chrome = useScrollChrome();

  useEffect(() => {
    applyRouteSeo(activeTab, activeMaison);
  }, [activeTab, activeMaison]);

  usePopStateSync(setActiveTab, setActiveMaison);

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
  const selectMaison = (maisonId) => navigate('boutique', maisonId);
  const swipe = useSwipeNavigation(activeTab, cartOpen, importOpen, switchTab);

  return {
    activeTab,
    activeMaison,
    initialQuery,
    showTop: chrome.showTop,
    chromeHidden: chrome.chromeHidden,
    switchTab,
    selectMaison,
    navigate,
    ...swipe
  };
}

export function useImportModal() {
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

  return { importOpen, closePrivatePanel };
}
