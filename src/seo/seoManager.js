const SITE_URL = 'https://www.tareference.click';
const MAX_JSONLD_ITEMS = 60;

const MAISON_IDS = new Set([
  'tous',
  'bijouterie',
  'horlogerie',
  'maroquinerie',
  'textiles'
]);

const ROUTE_META = {
  boutique: {
    path: '/boutique',
    title:
      'Ta référence — Bijouterie, Horlogerie, Maroquinerie & Textiles à Kinshasa',
    description: [
      'Maison de sélection à Kinshasa (RDC) : pièces choisies en bijouterie,',
      'horlogerie, maroquinerie et textiles. Paiement M-Pesa, Orange Money,',
      'Airtel Money ou à la livraison.'
    ].join(' ')
  },
  bijouterie: {
    path: '/maison/bijouterie',
    title: 'Bijouterie à Kinshasa — Maison de sélection | Ta référence',
    description: [
      'Découvrez notre sélection de bijouterie à Kinshasa (RDC) sur',
      'Ta référence. Pièces choisies, examen studio 3D et paiement sécurisé',
      'Mobile Money ou à la livraison.'
    ].join(' ')
  },
  horlogerie: {
    path: '/maison/horlogerie',
    title: 'Horlogerie & Montres à Kinshasa — Ta référence',
    description: [
      'Montres et garde-temps sélectionnés à Kinshasa (RDC). Examinez chaque',
      'détail en Studio 3D et réglez par M-Pesa, Orange Money, Airtel Money',
      'ou à la livraison.'
    ].join(' ')
  },
  maroquinerie: {
    path: '/maison/maroquinerie',
    title: 'Maroquinerie de prestige à Kinshasa — Ta référence',
    description: [
      'Sacs, portefeuilles et accessoires de maroquinerie choisis à Kinshasa',
      '(RDC). Livraison suivie en 4 sphères et paiement Mobile Money RDC.'
    ].join(' ')
  },
  textiles: {
    path: '/maison/textiles',
    title: 'Textiles & Essentiels choisis à Kinshasa — Ta référence',
    description: [
      'Pièces textiles sélectionnées avec exigence à Kinshasa (RDC) sur',
      'Ta référence. L’essentiel, bien choisi, livré chez vous.'
    ].join(' ')
  },
  studio: {
    path: '/studio',
    title: '3D Room (La Chambre 3D) — Ta référence Kinshasa',
    description: [
      'Entrez dans la 3D Room de Ta référence : examinez chaque pièce sous',
      'toutes ses faces en 3D intégrale 360° avec descriptifs et prix à côté.'
    ].join(' ')
  },
  suivi: {
    path: '/suivi',
    title: 'Suivi de produit en temps réel — Ta référence',
    description: [
      'Suivez votre produit en temps réel à Kinshasa grâce aux 2 feux de contrôle :',
      'départ de l’entrepôt et arrivée à destination.'
    ].join(' ')
  },
  signatures: {
    path: '/signatures',
    title: 'Signatures, Dédicaces & Interpellations — Ta référence',
    description: [
      'Laissez votre dédicace, signature ou interpellation sur les pièces de',
      'Ta référence à Kinshasa.'
    ].join(' ')
  },
  confidentialite: {
    path: '/confidentialite',
    title: 'Politique de Confidentialité & Mentions Légales — Ta référence',
    description:
      'Politique de confidentialité, protection des données personnelles et mentions légales de Ta référence à Kinshasa (RDC).'
  }
};

export function parseLocationRoute(pathname = '/', search = '') {
  const cleanPath = String(pathname || '/')
    .replace(/\/+$/, '')
    .toLowerCase();
  const params = new URLSearchParams(search || '');
  const query = params.get('q') || '';

  if (cleanPath === '/studio') {
    return { tab: 'studio', maison: 'tous', query: '' };
  }
  if (cleanPath === '/suivi') {
    return { tab: 'suivi', maison: 'tous', query: '' };
  }
  if (cleanPath === '/signatures') {
    return { tab: 'signatures', maison: 'tous', query: '' };
  }
  if (cleanPath === '/confidentialite') {
    return { tab: 'confidentialite', maison: 'tous', query: '' };
  }
  if (cleanPath.startsWith('/maison/')) {
    const id = cleanPath.replace('/maison/', '').trim();
    return {
      tab: 'boutique',
      maison: MAISON_IDS.has(id) ? id : 'tous',
      query
    };
  }
  return { tab: 'boutique', maison: 'tous', query };
}

export function buildRoutePath(tab, maison = 'tous') {
  if (tab === 'studio') {
    return '/studio';
  }
  if (tab === 'suivi') {
    return '/suivi';
  }
  if (tab === 'signatures') {
    return '/signatures';
  }
  if (tab === 'confidentialite') {
    return '/confidentialite';
  }
  if (maison && maison !== 'tous' && MAISON_IDS.has(maison)) {
    return `/maison/${maison}`;
  }
  return '/';
}

function setMetaTag(selector, attrName, attrVal, content) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setLinkHref(selector, rel, href, extra = {}) {
  let link = document.querySelector(selector);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    Object.entries(extra).forEach(([k, v]) => link.setAttribute(k, v));
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function setCanonicalAndAlternates(url) {
  setLinkHref('link[rel="canonical"]', 'canonical', url);
  setLinkHref('link[rel="alternate"][hreflang="fr-CD"]', 'alternate', url, {
    hreflang: 'fr-CD'
  });
  setLinkHref('link[rel="alternate"][hreflang="fr"]', 'alternate', url, {
    hreflang: 'fr'
  });
  setLinkHref(
    'link[rel="alternate"][hreflang="x-default"]',
    'alternate',
    url,
    { hreflang: 'x-default' }
  );
}

function syncBreadcrumbJsonLd(canonicalUrl, routeTitle, isRoot) {
  const scriptId = 'trf-dynamic-breadcrumb-ld';
  const existing = document.getElementById(scriptId);
  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Accueil — Ta référence',
      item: `${SITE_URL}/`
    }
  ];
  if (!isRoot) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: routeTitle,
      item: canonicalUrl
    });
  }
  writeCatalogLdScript(scriptId, existing, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items
  });
}

function resolveRouteMetaKey(tab, maison) {
  if (tab === 'boutique' && maison !== 'tous' && ROUTE_META[maison]) {
    return maison;
  }
  if (ROUTE_META[tab]) {
    return tab;
  }
  return 'boutique';
}

export function applyRouteSeo(tab, maison = 'tous') {
  const key = resolveRouteMetaKey(tab, maison);
  const meta = ROUTE_META[key];
  const canonicalPath =
    tab === 'boutique' && maison === 'tous' ? '/' : meta.path;
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;

  document.title = meta.title;
  setMetaTag('meta[name="description"]', 'name', 'description', meta.description);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', meta.title);
  setMetaTag(
    'meta[property="og:description"]',
    'property',
    'og:description',
    meta.description
  );
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  setMetaTag(
    'meta[name="twitter:description"]',
    'name',
    'twitter:description',
    meta.description
  );
  setCanonicalAndAlternates(canonicalUrl);
  syncBreadcrumbJsonLd(canonicalUrl, meta.title, canonicalPath === '/');
}

const DEFAULT_SHIPPING_DETAILS = {
  '@type': 'OfferShippingDetails',
  shippingDestination: {
    '@type': 'DefinedRegion',
    addressCountry: 'CD',
    addressRegion: 'Kinshasa'
  },
  deliveryTime: {
    '@type': 'ShippingDeliveryTime',
    handlingTime: {
      '@type': 'QuantitativeValue',
      minValue: 0,
      maxValue: 1,
      unitCode: 'DAY'
    },
    transitTime: {
      '@type': 'QuantitativeValue',
      minValue: 0,
      maxValue: 2,
      unitCode: 'DAY'
    }
  }
};

const DEFAULT_RETURN_POLICY = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'CD',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 7,
  returnMethod: 'https://schema.org/ReturnInStore',
  returnFees: 'https://schema.org/FreeReturn'
};

function buildProductListItem(item, idx) {
  const productUrl = `${SITE_URL}/boutique?q=${encodeURIComponent(item.title || '')}`;
  const hasPublicImg = item.image && !String(item.image).startsWith('data:');
  const productSchema = {
    '@type': 'Product',
    name: item.title || `Pièce #${idx + 1}`,
    sku: item.id || `TRF-${idx + 1}`,
    description:
      item.description ||
      `${item.title} — Maison ${item.category || 'Sélection'}, Ta référence Kinshasa.`,
    category: item.category || 'Sélection',
    image: hasPublicImg ? item.image : `${SITE_URL}/og-tareference-square.png`,
    brand: { '@type': 'Brand', name: 'Ta référence' },
    url: productUrl
  };
  if (Number(item.price) > 0) {
    productSchema.offers = {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: Number(item.price),
      itemCondition: 'https://schema.org/NewCondition',
      availability:
        Number(item.stock ?? 1) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: productUrl,
      shippingDetails: DEFAULT_SHIPPING_DETAILS,
      hasMerchantReturnPolicy: DEFAULT_RETURN_POLICY
    };
  }
  return { '@type': 'ListItem', position: idx + 1, item: productSchema };
}

function writeCatalogLdScript(scriptId, existing, payload) {
  let script = existing;
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function syncCatalogJsonLd(products) {
  const scriptId = 'trf-dynamic-catalog-ld';
  const existing = document.getElementById(scriptId);
  if (!Array.isArray(products) || products.length === 0) {
    if (existing) {
      existing.remove();
    }
    return;
  }
  const itemListElement = products
    .slice(0, MAX_JSONLD_ITEMS)
    .map(buildProductListItem);
  writeCatalogLdScript(scriptId, existing, {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Catalogue Ta référence — Kinshasa',
    numberOfItems: itemListElement.length,
    itemListElement
  });
}
