import crypto from 'node:crypto';

const TIMEOUT_MS = 8000;
const RING_PATH = '/storage/v1/object/trf-state/auth-ring.json';
const COOKIE_MAX_AGE = 86400;
const RATE_WINDOW_MS = 900000;
const MAX_AUTH_ATTEMPTS = 5;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

const attemptMap = new Map();

function parseBody(raw) {
  if (!raw) {
    return {};
  }
  if (typeof raw !== 'string') {
    return raw;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.headers['x-real-ip'] || '').trim() || '0.0.0.0';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    return { allowed: true, count: 0, start: now };
  }
  return {
    allowed: entry.count < MAX_AUTH_ATTEMPTS,
    count: entry.count,
    start: entry.start
  };
}

function recordFailure(ip, state) {
  attemptMap.set(ip, { count: state.count + 1, start: state.start });
}

function sameDigest(a, b) {
  const hA = crypto.createHash('sha256').update(String(a)).digest();
  const hB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hA, hB);
}

function isFounderKey(submitted) {
  if (!submitted) {
    return false;
  }
  const keys = (process.env.FOUNDER_MASTER_KEYS || '')
    .split(',')
    .map((k) => k.trim().toUpperCase())
    .filter(Boolean);
  return keys.some((k) => sameDigest(k, submitted));
}

function hashKey(raw) {
  return crypto
    .createHash('sha256')
    .update(`trf_sub_v2:${String(raw || '').trim().toUpperCase()}`)
    .digest('hex');
}

function createSignedCookie(role, secret) {
  const payload = Buffer.from(
    JSON.stringify({ role, founder: role === 'pdg_founder', iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return [
    `trf_session=${payload}.${sig}`,
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${COOKIE_MAX_AGE}`
  ].join('; ');
}

async function findActiveSubscription(submitted) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    return null;
  }
  const resp = await fetch(`${url}${RING_PATH}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const vault = resp.ok ? await resp.json() : { subscriptions: [] };
  const subs = Array.isArray(vault?.subscriptions) ? vault.subscriptions : [];
  const candidateHash = hashKey(submitted);
  return subs.find((s) => s.status === 'active' && s.keyHash === candidateHash);
}

async function verifySubscriberAccess(submitted, ip, rateState, secret, res) {
  try {
    const found = await findActiveSubscription(submitted);
    if (!found) {
      recordFailure(ip, rateState);
      return res.status(HTTP_UNAUTHORIZED).json({
        error: 'Clé d’abonnement invalide (ou utilisez votre Passe-Partout PDG).'
      });
    }
    attemptMap.delete(ip);
    res.setHeader('Set-Cookie', createSignedCookie(found.tier, secret));
    const voterId = crypto
      .createHash('sha256')
      .update(`voter:${found.id || found.keyHash}`)
      .digest('hex')
      .slice(0, 16);
    return res.status(200).json({
      ok: true,
      role: found.tier,
      subscriber: found.subscriber || 'Abonné',
      voterId
    });
  } catch {
    recordFailure(ip, rateState);
    return res
      .status(HTTP_BAD_GATEWAY)
      .json({ error: 'Vérification indisponible.' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res
      .status(HTTP_METHOD_NOT_ALLOWED)
      .json({ error: 'Méthode non autorisée.' });
  }
  const secret = (process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!secret) {
    return res
      .status(HTTP_UNAVAILABLE)
      .json({ error: 'Coffre cryptographique serveur non configuré.' });
  }
  const ip = clientIp(req);
  const rateState = checkRateLimit(ip);
  if (!rateState.allowed) {
    return res.status(HTTP_TOO_MANY_REQUESTS).json({
      error: 'Trop de tentatives. Veuillez patienter quelques minutes.'
    });
  }
  const body = parseBody(req.body);
  const submitted = String(body?.code || '').trim().toUpperCase();
  if (!submitted) {
    return res
      .status(HTTP_BAD_REQUEST)
      .json({ error: 'Clé d’abonnement requise.' });
  }
  if (isFounderKey(submitted)) {
    attemptMap.delete(ip);
    res.setHeader('Set-Cookie', createSignedCookie('pdg_founder', secret));
    return res.status(200).json({
      ok: true,
      role: 'pdg_founder',
      founder: true,
      subscriber: 'Direction Générale',
      voterId: 'pdg_founder'
    });
  }
  return verifySubscriberAccess(submitted, ip, rateState, secret, res);
}
