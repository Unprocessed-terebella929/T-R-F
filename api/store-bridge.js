import crypto from 'node:crypto';

const TIMEOUT_MS = 10000;
const BUCKET_PATH = '/storage/v1/object/trf-state/main.json';
const ALLOWED_ORIGINS = [
  'https://tareference.click',
  'https://www.tareference.click',
  'https://cockpit.tareference.click'
];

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

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  const extra = (process.env.COCKPIT_ORIGIN || '').trim();
  const valid = ALLOWED_ORIGINS.includes(origin) || (extra && origin === extra);
  if (valid) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-TRF-Bridge-Key'
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
}

function safeEqual(a, b) {
  if (!a || !b) {
    return false;
  }
  const hA = crypto.createHash('sha256').update(a).digest();
  const hB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hA, hB);
}

function readSupabaseConfig() {
  return {
    url: (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''),
    key: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  };
}

function storageHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...extra
  };
}

const HTTP_NOT_FOUND = 404;

async function fetchStoreState(cfg) {
  const resp = await fetch(`${cfg.url}${BUCKET_PATH}`, {
    method: 'GET',
    headers: storageHeaders(cfg.key),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (resp.status === HTTP_NOT_FOUND) {
    return { payload: null, updatedAt: null };
  }
  if (!resp.ok) {
    throw new Error('Lecture Supabase Storage impossible.');
  }
  const payload = await resp.json();
  return { payload, updatedAt: payload?.updatedAt || null };
}

async function upsertStoreState(cfg, payload) {
  const updatedAt = new Date().toISOString();
  const body = JSON.stringify({ ...payload, updatedAt });
  const resp = await fetch(`${cfg.url}${BUCKET_PATH}`, {
    method: 'POST',
    headers: storageHeaders(cfg.key, {
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    }),
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!resp.ok) {
    throw new Error('Écriture Supabase Storage impossible.');
  }
  return updatedAt;
}

const SESSION_TTL_MS = 86400000;

function hasFounderSessionCookie(req) {
  const secret = (process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!secret) {
    return false;
  }
  const cookieHeader = String(req.headers.cookie || '');
  const entry = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith('trf_session='));
  const token = entry ? entry.slice('trf_session='.length) : '';
  if (!token.includes('.')) {
    return false;
  }
  const [payload, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  if (!safeEqual(sig, expected)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const fresh = parsed?.iat && Date.now() - parsed.iat <= SESSION_TTL_MS;
    return Boolean(fresh && parsed?.founder);
  } catch {
    return false;
  }
}

function verifyBridgeAuth(req) {
  if (hasFounderSessionCookie(req)) {
    return true;
  }
  const secret = (process.env.BRIDGE_SYNC_SECRET || '').trim();
  const headerKey = String(req.headers['x-trf-bridge-key'] || '').trim();
  return Boolean(secret && safeEqual(headerKey, secret));
}

const EVENT_WINDOW_MS = 600000;
const MAX_CLIENT_EVENTS = 15;
const MAX_EVENT_BODY_LEN = 16384;
const MAX_TEXT_FIELD = 160;
const MAX_MESSAGE_FIELD = 420;
const eventRateMap = new Map();

function checkEventRate(req) {
  const ip =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    String(req.headers['x-real-ip'] || '').trim() ||
    '0.0.0.0';
  const now = Date.now();
  const cur = eventRateMap.get(ip);
  if (!cur || now - cur.start > EVENT_WINDOW_MS) {
    eventRateMap.set(ip, { count: 1, start: now });
    return true;
  }
  if (cur.count >= MAX_CLIENT_EVENTS) {
    return false;
  }
  eventRateMap.set(ip, { count: cur.count + 1, start: cur.start });
  return true;
}

function cleanStr(val, max = MAX_TEXT_FIELD) {
  return String(val || '').replace(/[<>]/g, '').trim().slice(0, max);
}

function sanitizeClientOrder(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  return {
    id: cleanStr(item.id, 64) || `CMD-${Date.now()}`,
    customer: cleanStr(item.customer, 80),
    phone: cleanStr(item.phone, 24),
    operator: cleanStr(item.operator, 40),
    totalUsd: Math.max(0, Math.min(Number(item.totalUsd) || 0, 100000)),
    currency: item.currency === 'CDF' ? 'CDF' : 'USD',
    status: cleanStr(item.status, 32) || 'en_attente',
    paymentId: cleanStr(item.paymentId, 80),
    itemsSummary: cleanStr(item.itemsSummary, MAX_MESSAGE_FIELD),
    createdAt: cleanStr(item.createdAt, 32) || new Date().toISOString()
  };
}

function sanitizeClientSignature(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const message = cleanStr(item.message || item.note, MAX_MESSAGE_FIELD);
  if (!message) {
    return null;
  }
  return {
    id: cleanStr(item.id, 64) || `SIG-${Date.now()}`,
    author: cleanStr(item.author || item.name, 64) || 'Visiteur',
    city: cleanStr(item.city, 48) || 'Kinshasa',
    message,
    createdAt: cleanStr(item.createdAt, 32) || new Date().toISOString()
  };
}

function mergeClientEvent(current, event) {
  const base = current || {
    products: [],
    orders: [],
    signatures: [],
    movements: [],
    snapshots: [],
    sealed: false
  };
  if (event.type === 'order') {
    const safeOrder = sanitizeClientOrder(event.item);
    if (!safeOrder) {
      return base;
    }
    return { ...base, orders: [safeOrder, ...(base.orders || [])].slice(0, 200) };
  }
  if (event.type === 'signature') {
    const safeSig = sanitizeClientSignature(event.item);
    if (!safeSig) {
      return base;
    }
    const signatures = [safeSig, ...(base.signatures || [])].slice(0, 100);
    return { ...base, signatures };
  }
  return base;
}

async function handleGet(cfg, res) {
  if (!cfg.url || !cfg.key) {
    return res.status(200).json({ mode: 'local', synced: false, payload: null });
  }
  const row = await fetchStoreState(cfg);
  return res.status(200).json({
    mode: 'cloud',
    synced: true,
    updatedAt: row.updatedAt,
    payload: row.payload
  });
}

async function handlePost(req, cfg, res) {
  const body = parseBody(req.body);
  const action = String(req.query?.action || body?.action || 'sync');
  if (action !== 'client-event' && !verifyBridgeAuth(req)) {
    return res.status(401).json({ error: 'Clé de pont non autorisée.' });
  }
  if (!cfg.url || !cfg.key) {
    return res.status(200).json({ ok: true, mode: 'local', persisted: false });
  }
  if (action === 'client-event') {
    if (typeof req.body === 'string' && req.body.length > MAX_EVENT_BODY_LEN) {
      return res.status(413).json({ error: 'Événement trop volumineux.' });
    }
    if (!checkEventRate(req)) {
      return res.status(429).json({ error: 'Trop de requêtes rapprochées.' });
    }
    const row = await fetchStoreState(cfg);
    const merged = mergeClientEvent(row.payload, body);
    const updatedAt = await upsertStoreState(cfg, merged);
    return res.status(200).json({ ok: true, mode: 'cloud', persisted: true, updatedAt });
  }
  const updatedAt = await upsertStoreState(cfg, body.payload || body);
  return res.status(200).json({ ok: true, mode: 'cloud', persisted: true, updatedAt });
}

export default async function handler(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  const cfg = readSupabaseConfig();
  try {
    if (req.method === 'GET') {
      return await handleGet(cfg, res);
    }
    if (req.method === 'POST') {
      return await handlePost(req, cfg, res);
    }
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || 'Pont de synchronisation indisponible.'
    });
  }
}
