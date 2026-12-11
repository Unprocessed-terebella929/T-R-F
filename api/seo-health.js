const SITE_URL = 'https://www.tareference.click';
const BUCKET_PATH = '/storage/v1/object/trf-state/main.json';

async function readCatalogStats() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    return { productsCount: 0, signaturesCount: 0, updatedAt: null };
  }
  try {
    const resp = await fetch(`${url}${BUCKET_PATH}`, {
      method: 'GET',
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(5000)
    });
    if (!resp.ok) {
      return { productsCount: 0, signaturesCount: 0, updatedAt: null };
    }
    const payload = await resp.json();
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
  const indexToken = (process.env.INDEXNOW_PUBLIC_TOKEN || '').trim();
  const endpoints = {
    robots: `${SITE_URL}/robots.txt`,
    sitemap: `${SITE_URL}/sitemap.xml`,
    llms: `${SITE_URL}/llms.txt`,
    manifest: `${SITE_URL}/site.webmanifest`,
    browserconfig: `${SITE_URL}/browserconfig.xml`,
    securityTxt: `${SITE_URL}/.well-known/security.txt`,
    ogImage: `${SITE_URL}/og-tareference.png`,
    ogImageSquare: `${SITE_URL}/og-tareference-square.png`,
    tvBanner: `${SITE_URL}/tv-banner-1280x720.png`,
    safariPinnedTab: `${SITE_URL}/safari-pinned-tab.svg`
  };
  if (indexToken) {
    endpoints.indexNowKey = `${SITE_URL}/${indexToken}.txt`;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).json({
    ok: true,
    site: 'Ta référence.com',
    canonicalUrl: `${SITE_URL}/`,
    locale: 'fr-CD',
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
      '/signatures'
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
