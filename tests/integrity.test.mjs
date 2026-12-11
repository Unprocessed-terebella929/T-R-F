import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  sanitizeLiveText,
  sanitizeMultilineText,
  sanitizeText
} from '../src/security/vaultCore.js';
import sitemapHandler from '../api/sitemap.js';

const ROOT = path.resolve(import.meta.dirname, '..');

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
