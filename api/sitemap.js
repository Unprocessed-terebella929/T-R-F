const SITE_URL = 'https://www.tareference.click';
const BUCKET_PATH = '/storage/v1/object/trf-state/main.json';
const TIMEOUT_MS = 6000;

const STATIC_ROUTES = [
  {
    path: '/',
    changefreq: 'daily',
    priority: '1.0',
    image: `${SITE_URL}/og-tareference.png`,
    title: 'Ta référence.com — L’essentiel, bien choisi. | Kinshasa, RDC'
  },
  {
    path: '/boutique',
    changefreq: 'daily',
    priority: '0.95',
    image: `${SITE_URL}/og-tareference-square.png`,
    title: 'Boutique Ta référence.com — Sélection complète à Kinshasa'
  },
  { path: '/maison/bijouterie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/horlogerie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/maroquinerie', changefreq: 'daily', priority: '0.9' },
  { path: '/maison/textiles', changefreq: 'daily', priority: '0.9' },
  {
    path: '/studio',
    changefreq: 'weekly',
    priority: '0.85',
    image: `${SITE_URL}/tv-banner-1280x720.png`,
    title: 'Studio d’examen 3D Volumétrique — Ta référence.com'
  },
  { path: '/suivi', changefreq: 'weekly', priority: '0.75' },
  { path: '/signatures', changefreq: 'weekly', priority: '0.8' }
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

function buildHreflangLinks(fullUrl) {
  const safe = escapeXml(fullUrl);
  return [
    `    <xhtml:link rel="alternate" hreflang="fr-CD" href="${safe}" />`,
    `    <xhtml:link rel="alternate" hreflang="fr" href="${safe}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${safe}" />`
  ].join('\n');
}

function buildImageNode(imageUrl, title) {
  if (!imageUrl || String(imageUrl).startsWith('data:')) {
    return '';
  }
  return (
    `\n    <image:image>\n` +
    `      <image:loc>${escapeXml(imageUrl)}</image:loc>\n` +
    `      <image:title>${escapeXml(title || 'Ta référence.com')}</image:title>\n` +
    `    </image:image>`
  );
}

export default async function handler(_req, res) {
  const today = new Date().toISOString().split('T')[0];
  const { products, updatedAt } = await fetchPublishedProducts();
  const lastmod = updatedAt ? String(updatedAt).split('T')[0] : today;

  const entries = STATIC_ROUTES.map((route) => {
    const fullUrl = `${SITE_URL}${route.path}`;
    const imgXml = buildImageNode(route.image, route.title);
    return (
      `  <url>\n` +
      `    <loc>${escapeXml(fullUrl)}</loc>\n` +
      `${buildHreflangLinks(fullUrl)}\n` +
      `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
      `    <changefreq>${route.changefreq}</changefreq>\n` +
      `    <priority>${route.priority}</priority>${imgXml}\n` +
      `  </url>`
    );
  });

  for (const item of products) {
    const slug = slugify(item?.title || item?.id);
    if (!slug) {
      continue;
    }
    const loc = `${SITE_URL}/boutique?q=${encodeURIComponent(item.title || slug)}`;
    const imgXml = buildImageNode(item?.image, item?.title);
    entries.push(
      `  <url>\n` +
        `    <loc>${escapeXml(loc)}</loc>\n` +
        `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>0.85</priority>${imgXml}\n` +
        `  </url>`
    );
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
    `        xmlns:xhtml="http://www.w3.org/1999/xhtml"\n` +
    `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    `${entries.join('\n')}\n` +
    `</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=1800, stale-while-revalidate=86400'
  );
  return res.status(200).send(xml);
}
