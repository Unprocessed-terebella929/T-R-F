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
      'Ta référence.com — Bijouterie, Horlogerie, Maroquinerie & Textiles à Kinshasa',
    description: [
      'Maison de sélection à Kinshasa (RDC) : pièces choisies en bijouterie,',
      'horlogerie, maroquinerie et textiles. Paiement M-Pesa, Orange Money,',
      'Airtel Money ou à la livraison.'
    ].join(' ')
  },
  bijouterie: {
    path: '/maison/bijouterie',
    title: 'Bijouterie à Kinshasa — Maison de sélection | Ta référence.com',
    description: [
      'Découvrez notre sélection de bijouterie à Kinshasa (RDC) sur',
      'Ta référence.com. Pièces choisies, examen studio 3D et paiement sécurisé',
      'Mobile Money ou à la livraison.'
    ].join(' ')
  },
  horlogerie: {
    path: '/maison/horlogerie',
    title: 'Horlogerie & Montres à Kinshasa — Ta référence.com',
    description: [
      'Montres et garde-temps sélectionnés à Kinshasa (RDC). Examinez chaque',
      'détail en Studio 3D et réglez par M-Pesa, Orange Money, Airtel Money',
      'ou à la livraison.'
    ].join(' ')
  },
  maroquinerie: {
    path: '/maison/maroquinerie',
    title: 'Maroquinerie de prestige à Kinshasa — Ta référence.com',
    description: [
      'Sacs, portefeuilles et accessoires de maroquinerie choisis à Kinshasa',
      '(RDC). Livraison suivie en 4 sphères et paiement Mobile Money RDC.'
    ].join(' ')
  },
  textiles: {
    path: '/maison/textiles',
    title: 'Textiles & Essentiels choisis à Kinshasa — Ta référence.com',
    description: [
      'Pièces textiles sélectionnées avec exigence à Kinshasa (RDC) sur',
      'Ta référence.com. L’essentiel, bien choisi, livré chez vous.'
    ].join(' ')
  },
  studio: {
    path: '/studio',
    title: 'Studio d’examen 3D — Ta référence.com Kinshasa',
    description: [
      'Examinez chaque pièce de Ta référence.com sous tous les angles :',
      'rotation 90°, zoom haute précision et vue orbite 3D avant de commander.'
    ].join(' ')
  },
  suivi: {
    path: '/suivi',
    title: 'Suivi de commande en 4 sphères — Ta référence.com',
    description: [
      'Suivez l’acheminement de votre commande à Kinshasa en 4 sphères claires :',
      'commande reçue, préparation atelier, en acheminement, livrée & signée.'
    ].join(' ')
  },
  signatures: {
    path: '/signatures',
    title: 'Livre de Signatures & Avis clients — Ta référence.com',
    description: [
      'Découvrez les appréciations et signatures authentiques des clients de',
      'Ta référence.com à Kinshasa, et apposez votre propre marque dans le',
      'registre.'
    ].join(' ')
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

function setCanonical(url) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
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
  setCanonical(canonicalUrl);
}

function buildProductListItem(item, idx) {
  const productUrl = `${SITE_URL}/boutique?q=${encodeURIComponent(item.title || '')}`;
  const productSchema = {
    '@type': 'Product',
    name: item.title || `Pièce #${idx + 1}`,
    description:
      item.description ||
      `${item.title} — Maison ${item.category || 'Sélection'}, Ta référence.com Kinshasa.`,
    category: item.category || 'Sélection',
    brand: { '@type': 'Brand', name: 'Ta référence.com' },
    url: productUrl
  };
  if (item.image && !String(item.image).startsWith('data:')) {
    productSchema.image = item.image;
  }
  if (Number(item.price) > 0) {
    productSchema.offers = {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: Number(item.price),
      availability: 'https://schema.org/InStock',
      url: productUrl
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
    name: 'Catalogue Ta référence.com — Kinshasa',
    numberOfItems: itemListElement.length,
    itemListElement
  });
}
