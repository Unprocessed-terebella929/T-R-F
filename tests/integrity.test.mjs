import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isEditorialAlignedNote,
  sanitizeLiveText,
  sanitizeMultilineText,
  sanitizeText
} from '../src/security/vaultCore.js';
import sitemapHandler from '../api/sitemap.js';
import { buildSculptedSolid } from '../src/utils/webgl3dEngine.js';
import { QUALITY_PROFILES } from '../src/utils/webgl3dShaders.js';
import { resolveShowroomCollection } from '../src/data/showroomCapsule.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Zero fake pre-loaded products when catalog is empty while 3D Showroom adapts real items', () => {
  assert.deepEqual(
    resolveShowroomCollection([]),
    [],
    'Empty catalog must render zero fake products'
  );
  assert.equal(
    fs.existsSync(path.join(ROOT, 'public', 'showroom')),
    false,
    'No pre-installed demo garment images must remain'
  );

  const customList = resolveShowroomCollection([], 'data:image/webp;base64,UklGR');
  assert.equal(customList.length, 1);
  assert.equal(customList[0].id, 'CUSTOM-IMPORTED-3D');

  const boutiqueSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'BoutiqueView.jsx'),
    'utf8'
  );
  assert.ok(!boutiqueSrc.includes('ARCHIVE'), 'Obsolete Archive slots must be removed');
  assert.ok(!boutiqueSrc.includes('displayMode'), 'No split Showroom/Grid toggle in Boutique');

  const votesSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'SignaturesView.jsx'),
    'utf8'
  );
  assert.ok(
    votesSrc.includes('Votes &amp; propositions réservés aux abonnés'),
    'Votes must be restricted to paid subscribers'
  );
});

test('Keyboard live input preserves spaces and multiline paragraphs while blocking XSS', () => {
  const typedTitle = sanitizeLiveText('Montre Royale ', 80, false);
  assert.equal(typedTitle, 'Montre Royale ', 'Trailing space must not be stripped while typing');

  const typedDesc = sanitizeLiveText(
    'Bracelet cuir pleine fleur. \nFinition cousue main à Kinshasa. <script>alert(1)</script>',
    420,
    true
  );
  assert.ok(typedDesc.includes('fleur. \nFinition'), 'Spaces and line breaks must remain intact');
  assert.ok(!typedDesc.includes('<') && !typedDesc.includes('>'), 'Angle brackets must be stripped');

  const finalized = sanitizeMultilineText(typedDesc, 420);
  assert.ok(finalized.includes('Bracelet cuir pleine fleur.'));
  assert.equal(sanitizeText('  Bague   Or   ', 80), 'Bague Or');
});

test('Multi-platform SEO assets, OpenGraph PNGs, WebManifest and JSON-LD are valid', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('og-tareference.png'), 'Primary og:image must be raster PNG');
  assert.ok(html.includes('og-tareference-square.png'), 'Square og:image must be present');
  assert.ok(html.includes('safari-pinned-tab.svg'), 'Safari mask-icon must be present');
  assert.ok(html.includes('apple-mobile-web-app-title'), 'Apple Home Screen title must be present');
  assert.ok(html.includes('msapplication-config'), 'Desktop browserconfig must be present');

  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'JSON-LD script must exist');
  const parsedLd = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(parsedLd['@graph']) && parsedLd['@graph'].length >= 5);

  for (const asset of [
    'og-tareference.png',
    'og-tareference-square.png',
    'tv-banner-1280x720.png',
    'mobile-card-750x1334.png',
    'mstile-150x150.png',
    'favicon-16x16.png',
    'safari-pinned-tab.svg',
    'browserconfig.xml',
    'site.webmanifest',
    'robots.txt',
    'llms.txt',
    '.well-known/security.txt'
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public', asset)), `Missing public/${asset}`);
  }

  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'site.webmanifest'), 'utf8')
  );
  assert.ok(Array.isArray(manifest.screenshots) && manifest.screenshots.length >= 2);
  assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 4);
});

test('Dynamic XML Sitemap renders valid hreflang and Google Image extensions', async () => {
  let statusCode = 0;
  let body = '';
  const headers = {};
  const res = {
    setHeader: (k, v) => {
      headers[k] = v;
    },
    status: (c) => {
      statusCode = c;
      return res;
    },
    send: (payload) => {
      body = payload;
      return res;
    }
  };
  await sitemapHandler({}, res);
  assert.equal(statusCode, 200);
  assert.ok(body.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
  assert.ok(body.includes('hreflang="fr-CD"'));
  assert.ok(body.includes('og-tareference.png'));
});

test('Borderless 3D silhouette mesh culls transparent background quads without rectangular frame', () => {
  const profile = QUALITY_PROFILES.standard;
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const depth = new Float32Array(w * h);
  const mask = new Float32Array(w * h);
  // Only center 40% circle belongs to the product; outer borders are 0 (transparent)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = (x / (w - 1)) * 2 - 1;
      const dy = (y / (h - 1)) * 2 - 1;
      const inside = Math.hypot(dx, dy) < 0.45;
      mask[y * w + x] = inside ? 1 : 0;
      depth[y * w + x] = inside ? 0.6 : 0;
    }
  }
  const solid = buildSculptedSolid({ depth, mask, aspectW: 0.9, aspectH: 0.9 }, 1.1, profile);
  const fullRectIndices = profile.gridX * profile.gridY * 12;
  assert.ok(solid.indices.length > 0 && solid.indices.length < fullRectIndices * 0.45, 'Background triangles must be culled');
  assert.equal(solid.positions[2], 0, 'Outer corner Z thickness must pinch to 0 (no rectangular slab)');

  const viewerSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'Real3DViewer.jsx'), 'utf8');
  assert.ok(!viewerSrc.includes('border border-[#4E4634]'), 'Real3DViewer stage must have zero obstructing border');
});

test('Editorial review alignment filter accepts genuine appreciation and rejects off-brand noise', () => {
  assert.equal(isEditorialAlignedNote('Rendu 3D flottant impeccable et cuir très soigné.').ok, true);
  assert.equal(isEditorialAlignedNote('Visitez https://spam-casino.com vite').ok, false);
  assert.equal(isEditorialAlignedNote('C est nul et moche').ok, false);
});
