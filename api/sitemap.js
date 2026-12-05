const SITE_URL = 'https://www.tareference.click';
const BUCKET_PATH = '/storage/v1/object/trf-state/main.json';
const TIMEOUT_MS = 6000;

const STATIC_ROUTES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/boutique', changefreq: 'daily', priority: '0.95' },
  { path: '/maison/bijouterie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/horlogerie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/maroquinerie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/textiles', changefreq: 'daily', priority: '0.9' },
  { path: '/studio', changefreq: 'weekly', priority: '0.8' },
  { path: '/suivi', changefreq: 'weekly', priority: '0.7' },
  { path: '/signatures', changefreq: 'weekly', priority: '0.75' }
];

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function fetchPublishedProducts() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    return { products: [], updatedAt: null };
  }
  try {
    const resp = await fetch(`${url}${BUCKET_PATH}`, {
      method: 'GET',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!resp.ok) {
      return { products: [], updatedAt: null };
    }
    const payload = await resp.json();
    return {
      products: Array.isArray(payload?.products) ? payload.products : [],
      updatedAt: payload?.updatedAt || null
    };
  } catch {
    return { products: [], updatedAt: null };
  }
}

export default async function handler(_req, res) {
  const today = new Date().toISOString().split('T')[0];
  const { products, updatedAt } = await fetchPublishedProducts();
  const lastmod = updatedAt ? String(updatedAt).split('T')[0] : today;

  const entries = STATIC_ROUTES.map(
    (route) =>
      `  <url>\n` +
      `    <loc>${escapeXml(`${SITE_URL}${route.path}`)}</loc>\n` +
      `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
      `    <changefreq>${route.changefreq}</changefreq>\n` +
      `    <priority>${route.priority}</priority>\n` +
      `  </url>`
  );

  for (const item of products) {
    const slug = slugify(item?.title || item?.id);
    if (!slug) {
      continue;
    }
    entries.push(
      `  <url>\n` +
        `    <loc>${escapeXml(`${SITE_URL}/boutique?q=${encodeURIComponent(item.title || slug)}`)}</loc>\n` +
        `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>0.85</priority>\n` +
        `  </url>`
    );
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${entries.join('\n')}\n` +
    `</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=1800, stale-while-revalidate=86400'
  );
  return res.status(200).send(xml);
}
