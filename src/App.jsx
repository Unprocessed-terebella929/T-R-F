import { useEffect, useState } from 'react';
import { AppShell } from './components/AppSubViews.jsx';
import { syncCatalogJsonLd } from './seo/seoManager.js';
import { useAtmosphericMotion } from './hooks/useAtmosphericMotion.js';
import { useStoreState } from './hooks/useStoreCatalog.js';
import { useAppNavigation } from './hooks/useAppNavigation.js';

export default function App() {
  const store = useStoreState();
  const [studioItem, setStudioItem] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const nav = useAppNavigation(cartOpen, false);
  const glowDissolved = useAtmosphericMotion();

  useEffect(() => {
    syncCatalogJsonLd(store.products);
  }, [store.products]);

  const actions = {
    onOpenCart: () => setCartOpen(true),
    onCloseCart: () => setCartOpen(false),
    onAddToCart: (item) => {
      store.trackProductUse(item, 'panier');
      store.addToCart(item);
      setCartOpen(true);
    },
    onOpenStudio: (item) => {
      setStudioItem(item);
      nav.switchTab('studio');
    },
    onCheckoutDone: (info) => {
      store.completeOrder(info);
      setCartOpen(false);
      nav.switchTab('suivi');
    }
  };

  return (
    <AppShell
      store={store}
      nav={nav}
      studioItem={studioItem}
      onSelectItem={setStudioItem}
      cartOpen={cartOpen}
      glowDissolved={glowDissolved}
      actions={actions}
    />
  );
}
