import crypto from 'node:crypto';

const TOKEN_RE = /^[a-z0-9]{32}$/;
const HTTP_NOT_FOUND = 404;

function sameDigest(a, b) {
  const hA = crypto.createHash('sha256').update(a).digest();
  const hB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hA, hB);
}

export default function handler(req, res) {
  const configured = String(process.env.INDEXNOW_PUBLIC_TOKEN || '').trim();
  const requested = String(req.query?.token || '').trim();
  if (!TOKEN_RE.test(configured) || !TOKEN_RE.test(requested)) {
    return res.status(HTTP_NOT_FOUND).send('Not Found');
  }
  if (!sameDigest(requested, configured)) {
    return res.status(HTTP_NOT_FOUND).send('Not Found');
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  return res.status(200).send(configured);
}
