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
import { getActiveSystemHalt } from '../api/_scaleCache.js';
import { buildSculptedSolid } from '../src/utils/webgl3dEngine.js';
import { QUALITY_PROFILES } from '../src/utils/webgl3dShaders.js';
import { resolveShowroomCollection } from '../src/data/showroomCapsule.js';
import { NAV_TABS, TRACKING_LIGHTS } from '../src/data/storeCatalog.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('3D Room navigation, 2-light tracking, zero public upload, and Legal/Cookie norms', () => {
  assert.deepEqual(
    NAV_TABS.map((t) => t.label),
    ['Boutique', '3D Room', 'Suivi', 'Signatures'],
    'Studio 3D must be replaced by 3D Room on Vitrine'
  );

  assert.equal(
    TRACKING_LIGHTS.length,
    2,
    'Product tracking must use strictly 2 lights (departed warehouse & arrived destination)'
  );
  assert.equal(TRACKING_LIGHTS[0].id, 'departed');
  assert.equal(TRACKING_LIGHTS[1].id, 'arrived');

  assert.deepEqual(
    resolveShowroomCollection([]),
    [],
    'Empty catalog must render zero fake products'
  );

  const studioSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'StudioView.jsx'),
    'utf8'
  );
  assert.ok(
    !studioSrc.includes('type="file"'),
    'Public Vitrine 3D Room must forbid direct image uploads'
  );

  const privacySrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'PrivacyView.jsx'),
    'utf8'
  );
  assert.ok(
    privacySrc.includes('Essentiels seuls') &&
      privacySrc.includes('Personnaliser') &&
      privacySrc.includes('CGV & OHADA'),
    'Cookie banner and DRC/OHADA legal sections must be complete'
  );

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<html lang="fr">'));
  assert.ok(!html.includes('Ta référence.com'));
  assert.ok(html.includes('/confidentialite'));
});

test('Immediate System Halt (Arrêt) detection blocks when active and expires cleanly', () => {
  assert.equal(getActiveSystemHalt({}), null);
  assert.equal(
    getActiveSystemHalt({
      systemHalt: { active: true, until: Date.now() - 1000 }
    }),
    null,
    'Expired halt must auto-release'
  );
  const active = getActiveSystemHalt({
    systemHalt: {
      active: true,
      until: Date.now() + 60000,
      durationMinutes: 1,
      reason: 'Pause PDG'
    }
  });
  assert.equal(active?.active, true);
  assert.equal(active?.reason, 'Pause PDG');
});

test('Keyboard live input preserves spaces and multiline paragraphs while blocking XSS', () => {
  const typedTitle = sanitizeLiveText('Montre Royale ', 80, false);
  assert.equal(typedTitle, 'Montre Royale ');

  const typedDesc = sanitizeLiveText(
    'Bracelet cuir pleine fleur. \nFinition cousue main à Kinshasa. <script>alert(1)</script>',
    420,
    true
  );
  assert.ok(typedDesc.includes('fleur. \nFinition'));
  assert.ok(!typedDesc.includes('<') && !typedDesc.includes('>'));

  const finalized = sanitizeMultilineText(typedDesc, 420);
  assert.ok(finalized.includes('Bracelet cuir pleine fleur.'));
  assert.equal(sanitizeText('  Bague   Or   ', 80), 'Bague Or');
});

test('Multi-platform SEO assets, OpenGraph PNGs, WebManifest and JSON-LD are valid', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('og-tareference.png'));
  assert.ok(html.includes('og-tareference-square.png'));
  assert.ok(html.includes('safari-pinned-tab.svg'));

  const ldMatch = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
  );
  assert.ok(ldMatch, 'JSON-LD script must exist');
  const parsedLd = JSON.parse(ldMatch[1]);
  assert.ok(
    Array.isArray(parsedLd['@graph']) && parsedLd['@graph'].length >= 5
  );

  for (const asset of [
    'og-tareference.png',
    'og-tareference-square.png',
    'site.webmanifest',
    'robots.txt',
    'humans.txt',
    'a9f3e7c1b4d842099e6f1a2c3d4e5f60.txt',
    'llms.txt',
    '.well-known/security.txt'
  ]) {
    assert.ok(
      fs.existsSync(path.join(ROOT, 'public', asset)),
      `Missing public/${asset}`
    );
  }

  assert.ok(
    html.includes('<title>Ta référence</title>') &&
      html.includes('property="og:title" content="Ta référence"') &&
      !html.includes('ta-reference'),
    'Share link title and metadata must be pure Ta référence without hyphenated prefixes'
  );

  const svgOg = fs.readFileSync(
    path.join(ROOT, 'public', 'og-tareference.svg'),
    'utf8'
  );
  assert.ok(!svgOg.includes('>com<'), 'OG SVG must never display .com');

  const vercelCfg = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  assert.ok(
    vercelCfg.includes('vercel\\\\.app'),
    'All hyphenated .vercel.app aliases must 301-redirect to www.tareference.click'
  );
});

test('Dynamic XML Sitemap renders valid hreflang and Google Image extensions', async () => {
  let statusCode = 0;
  let body = '';
  const res = {
    setHeader: () => {},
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
  assert.ok(
    body.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')
  );
  assert.ok(body.includes('hreflang="fr-CD"'));
});

test('Volumetric 3D Room solid builds full multi-ring curved 3D lateral walls on all sides while culling background', () => {
  const profile = QUALITY_PROFILES.standard;
  const w = profile.gridX + 1;
  const h = profile.gridY + 1;
  const depth = new Float32Array(w * h);
  const mask = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = (x / (w - 1)) * 2 - 1;
      const dy = (y / (h - 1)) * 2 - 1;
      const inside = Math.hypot(dx, dy) < 0.45;
      mask[y * w + x] = inside ? 1 : 0;
      depth[y * w + x] = inside ? 0.65 : 0;
    }
  }
  const solid = buildSculptedSolid(
    { depth, mask, aspectW: 0.9, aspectH: 0.9 },
    0.9,
    profile
  );
  assert.ok(solid.pureFrontCount > 0, 'Front 3D surface must exist');
  assert.ok(
    solid.frontIndexCount > solid.pureFrontCount + 400,
    'Multi-ring curved 3D lateral side-walls (left, right, top, bottom) must be generated'
  );
  assert.equal(
    solid.positions[2],
    0,
    'Outer transparent corner Z thickness must stay 0 (no rectangular frame)'
  );
  // Check center Z thickness is genuinely volumetric (> 0.25)
  const centerIdx = Math.floor(h / 2) * w + Math.floor(w / 2);
  assert.ok(
    solid.positions[centerIdx * 3 + 2] > 0.25,
    'Object must have real 3D volumetric thickness'
  );
});

test('Editorial review alignment filter accepts genuine dedications and rejects spam', () => {
  assert.equal(
    isEditorialAlignedNote('Magnifique rendu dans la 3D Room, bravo !').ok,
    true
  );
  assert.equal(
    isEditorialAlignedNote('Visitez https://spam-casino.com vite').ok,
    false
  );
});
