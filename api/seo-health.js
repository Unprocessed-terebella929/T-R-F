import { getCoalescedStoreState } from './_scaleCache.js';

const SITE_URL = 'https://www.tareference.click';

async function readCatalogStats() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    return { productsCount: 0, signaturesCount: 0, updatedAt: null };
  }
  try {
    const entry = await getCoalescedStoreState({ url, key });
    const payload = entry?.payload;
    return {
      productsCount: Array.isArray(payload?.products) ? payload.products.length : 0,
      signaturesCount: Array.isArray(payload?.signatures) ? payload.signatures.length : 0,
      updatedAt: payload?.updatedAt || null
    };
  } catch {
    return { productsCount: 0, signaturesCount: 0, updatedAt: null };
  }
}

export default async function handler(_req, res) {
  const stats = await readCatalogStats();
  const indexToken =
    (process.env.INDEXNOW_PUBLIC_TOKEN || '').trim() ||
    'a9f3e7c1b4d842099e6f1a2c3d4e5f60';
  const endpoints = {
    robots: `${SITE_URL}/robots.txt`,
    humans: `${SITE_URL}/humans.txt`,
    sitemap: `${SITE_URL}/sitemap.xml`,
    llms: `${SITE_URL}/llms.txt`,
    manifest: `${SITE_URL}/site.webmanifest`,
    browserconfig: `${SITE_URL}/browserconfig.xml`,
    securityTxt: `${SITE_URL}/.well-known/security.txt`,
    ogImage: `${SITE_URL}/og-tareference.png?v=4`,
    ogImageSquare: `${SITE_URL}/og-tareference-square.png?v=4`,
    tvBanner: `${SITE_URL}/tv-banner-1280x720.png?v=4`,
    safariPinnedTab: `${SITE_URL}/safari-pinned-tab.svg`,
    indexNowKey: `${SITE_URL}/${indexToken}.txt`
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).json({
    ok: true,
    site: 'Ta référence',
    canonicalUrl: `${SITE_URL}/`,
    locale: 'fr',
    region: 'Kinshasa, République Démocratique du Congo',
    platforms: [
      'Google Search & Discover',
      'Apple Safari (iOS, iPadOS, macOS)',
      'Opera (Mobile, Desktop, Speed Dial, TV)',
      'Android Chrome & PWA',
      'Windows / Edge Desktop',
      'Smart TV (Google TV, Android TV, WebOS, Tizen)'
    ],
    endpoints,
    routes: [
      '/',
      '/boutique',
      '/maison/bijouterie',
      '/maison/horlogerie',
      '/maison/maroquinerie',
      '/maison/textiles',
      '/studio',
      '/suivi',
      '/signatures',
      '/confidentialite'
    ],
    catalog: stats,
    googleSearchConsole: {
      configured: true,
      verificationFile: `${SITE_URL}/google1893d10f242d1cd3.html`,
      sitemapToSubmit: `${SITE_URL}/sitemap.xml`
    },
    checkedAt: new Date().toISOString()
  });
}
