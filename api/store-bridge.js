import crypto from 'node:crypto';
import {
  createBoundedRateLimiter,
  enqueueCoalescedMutation,
  getActiveSystemHalt,
  getCoalescedStoreState,
  putFullStoreState
} from './_scaleCache.js';

const ALLOWED_ORIGINS = [
  'https://tareference.click',
  'https://www.tareference.click',
  'https://cockpit.tareference.click',
  'http://localhost:5173',
  'http://localhost:5174'
];

const SESSION_TTL_MS = 86400000;
const EVENT_WINDOW_MS = 600000;
// CGNAT-safe rate limits: 40 actions/10min per device, up to 800 actions/10min per shared mobile carrier IP
const checkEventRate = createBoundedRateLimiter({
  windowMs: EVENT_WINDOW_MS,
  maxPerClient: 40,
  maxPerIp: 800
});

const MAX_EVENT_BODY_LEN = 16384;
const MAX_TEXT_FIELD = 160;
const MAX_MESSAGE_FIELD = 420;
const OFF_BRAND_RE =
  /https?:\/\/|\bwww\.|\b(arnaque|nul|horrible|moche|pourri|merde|scam|fake|spam|casino|crypto)\b|(.)\2{5,}/i;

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
    res.setHeader('Vary', 'Origin, Accept-Encoding');
  } else {
    res.setHeader('Vary', 'Accept-Encoding');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-TRF-Bridge-Key, X-TRF-Client-Id, If-None-Match'
  );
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
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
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

function cleanStr(val, max = MAX_TEXT_FIELD) {
  return String(val || '').replace(/[<>]/g, '').trim().slice(0, max);
}

function sanitizeClientOrder(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const rawTotal = Number(item.totalUsd ?? item.amount) || 0;
    const safeItems = Array.isArray(item.items)
    ? item.items.slice(0, 30).map((it) => ({
        id: cleanStr(it?.id, 64),
        title: cleanStr(it?.title, 80),
        price: Math.max(0, Math.min(Number(it?.price) || 0, 100000)),
        supplier: cleanStr(it?.supplier, 64),
        ownerKeyId: cleanStr(it?.ownerKeyId, 64),
        tracerId: cleanStr(it?.tracerId, 64)
      }))
    : [];
  const paymentId = cleanStr(item.paymentId || item.depositId, 80);
  const departed = Boolean(item.departed ?? (Number(item.step) >= 2));
  const arrived = Boolean(item.arrived ?? (Number(item.step) >= 4));
  const step = arrived ? 4 : departed ? 2 : Math.min(4, Math.max(1, Number(item.step) || 1));
  return {
    id: cleanStr(item.id, 64) || `CMD-${Date.now()}`,
    customer: cleanStr(item.customer, 80),
    phone: cleanStr(item.phone, 24),
    operator: cleanStr(item.operator || item.paymentMethod, 40),
    paymentMethod: cleanStr(item.paymentMethod || item.operator, 40),
    totalUsd: Math.max(0, Math.min(rawTotal, 100000)),
    amount: Math.max(0, Math.min(rawTotal, 100000)),
    currency: item.currency === 'CDF' ? 'CDF' : 'USD',
    confirmed: Boolean(item.confirmed || paymentId),
    status: cleanStr(item.status, 32) || (paymentId ? 'confirme' : 'a_confirmer'),
    hasProblem: Boolean(item.hasProblem),
    problemReason: cleanStr(item.problemReason, 220),
    paymentId,
    itemsSummary: cleanStr(item.itemsSummary, MAX_MESSAGE_FIELD),
    items: safeItems,
    date: cleanStr(item.date, 16) || new Date().toISOString().split('T')[0],
    departed,
    arrived,
    step,
    createdAt: cleanStr(item.createdAt, 32) || new Date().toISOString()
  };
}

function sanitizeClientSignature(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const text = cleanStr(item.note || item.message, MAX_MESSAGE_FIELD);
  if (!text || text.length < 4 || OFF_BRAND_RE.test(text)) {
    return null;
  }
  const iso = cleanStr(item.createdAt, 32) || new Date().toISOString();
  const date = cleanStr(item.date, 16) || iso.slice(0, 10);
  const rawInk = cleanStr(item.ink, 16);
  const ink = /^#[0-9a-fA-F]{3,8}$/.test(rawInk) ? rawInk : '#1C1914';
  const stars = Math.min(5, Math.max(4, Number(item.stars) || 5));

  const voters = Array.isArray(item.voters)
    ? item.voters.map((v) => cleanStr(v, 32)).filter(Boolean).slice(0, 200)
    : [];
  const votes = Math.max(1, voters.length || Number(item.votes) || 1);

  const allowedKinds = new Set([
    'dedicace',
    'signature',
    'interpellation',
    'proposition',
    'requete'
  ]);
  const rawKind = cleanStr(item.kind, 24).toLowerCase();
  const kind = allowedKinds.has(rawKind) ? rawKind : 'signature';

  return {
    id:
      cleanStr(item.id, 64) ||
      `SIG-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    kind,
    source: cleanStr(item.source, 24) || 'vitrine',
    author: cleanStr(item.author || item.name, 64) || 'Visiteur',
    subscriberId: cleanStr(item.subscriberId, 64),
    city: cleanStr(item.city, 48) || 'Kinshasa',
    note: text,
    message: text,
    aspect: cleanStr(item.aspect, 48) || 'Signature',
    votes,
    voters,
    decision: cleanStr(item.decision, 24) || 'ouvert',
    stars,
    ink,
    date,
    createdAt: iso
  };
}

function sanitizePresenceLog(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const kind = item.kind === 'sortie' ? 'sortie' : 'entree';
  return {
    id: `LOG-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    kind,
    actor: cleanStr(item.actor, 64) || 'Visiteur vitrine',
    sessionTag: cleanStr(item.sessionTag, 24),
    path: cleanStr(item.path, 48) || '/',
    createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
  };
}

function mergeClientEvent(current, event) {
  const base = current || {
    products: [],
    orders: [],
    signatures: [],
    movements: [],
    accessLogs: [],
    snapshots: [],
    sealed: false
  };
  if (event.type === 'order') {
    const safeOrder = sanitizeClientOrder(event.item);
    if (!safeOrder) {
      return base;
    }
    return {
      ...base,
      orders: [safeOrder, ...(base.orders || [])].slice(0, 250)
    };
  }
  if (event.type === 'signature') {
    const safeSig = sanitizeClientSignature(event.item);
    if (!safeSig) {
      return base;
    }
    const existing = (base.signatures || []).filter((s) => s.id !== safeSig.id);
    return {
      ...base,
      signatures: [
        {
          ...safeSig,
          productId: cleanStr(event.item?.productId, 64),
          productTitle: cleanStr(event.item?.productTitle, 80)
        },
        ...existing
      ].slice(0, 200)
    };
  }
  if (event.type === 'product-use') {
    const pid = cleanStr(event.item?.productId, 64);
    if (!pid) return base;
    const prevUses = Array.isArray(base.productUses) ? base.productUses : [];
    const useEntry = {
      id: `USE-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      productId: pid,
      productTitle: cleanStr(event.item?.productTitle, 80),
      action: cleanStr(event.item?.action, 32) || 'studio_3d',
      actor: cleanStr(event.item?.actor, 48) || 'Visiteur',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16)
    };
    return {
      ...base,
      productUses: [useEntry, ...prevUses].slice(0, 400)
    };
  }
  if (event.type === 'vote') {
    const pid = cleanStr(event.item?.proposalId, 64);
    const voterId = cleanStr(event.item?.voterId, 32);
    if (!pid || !voterId) {
      return base;
    }
    return {
      ...base,
      signatures: (base.signatures || []).map((s) => {
        if (s.id !== pid) return s;
        const prev = Array.isArray(s.voters) ? s.voters : [];
        if (prev.includes(voterId)) return s;
        const nextVoters = [...prev, voterId];
        return {
          ...s,
          voters: nextVoters,
          votes: Math.max((Number(s.votes) || 1) + 1, nextVoters.length)
        };
      })
    };
  }
  if (event.type === 'presence') {
    const log = sanitizePresenceLog(event.item);
    if (!log) return base;
    return {
      ...base,
      accessLogs: [log, ...(base.accessLogs || [])].slice(0, 250)
    };
  }
  if (event.type === 'payment-incident') {
    const it = event.item || {};
    const reason = cleanStr(it.reason || it.error, 220);
    if (!reason) return base;
    const incident = {
      id: `INC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      actorType: it.actorType === 'vendeur' ? 'vendeur' : 'acheteur',
      actor: cleanStr(it.actor || it.customer, 80) || 'Client',
      phone: cleanStr(it.phone, 24),
      amount: Math.max(0, Math.min(Number(it.amount) || 0, 100000)),
      currency: it.currency === 'CDF' ? 'CDF' : 'USD',
      operator: cleanStr(it.operator, 40),
      reason,
      orderId: cleanStr(it.orderId || it.paymentId, 64),
      resolved: false,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
    };
    return {
      ...base,
      incidents: [incident, ...(base.incidents || [])].slice(0, 150)
    };
  }
  return base;
}

async function handleGet(req, cfg, res) {
  if (!cfg.url || !cfg.key) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ mode: 'local', synced: false, payload: null });
  }

  const entry = await getCoalescedStoreState(cfg);
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate'
  );
  if (entry.etag) {
    res.setHeader('ETag', entry.etag);
  }

  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (ifNoneMatch && ifNoneMatch === entry.etag) {
    return res.status(304).end();
  }

  const since = String(req.query?.since || '').trim();
  if (since && entry.updatedAt && since === entry.updatedAt) {
    return res.status(200).json({
      mode: 'cloud',
      synced: true,
      unchanged: true,
      updatedAt: entry.updatedAt
    });
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (acceptEnc.includes('gzip') && entry.gzipBuffer) {
    res.setHeader('Content-Encoding', 'gzip');
    return res.status(200).send(entry.gzipBuffer);
  }
  return res.status(200).send(entry.jsonString);
}

async function handlePost(req, cfg, res) {
  res.setHeader('Cache-Control', 'no-store');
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
    if (body?.type !== 'presence') {
      const currentEntry = await getCoalescedStoreState(cfg).catch(() => null);
      const activeHalt = getActiveSystemHalt(currentEntry?.payload);
      if (activeHalt) {
        return res.status(503).json({
          error: activeHalt.reason,
          halted: true,
          until: activeHalt.until
        });
      }
    }
    const saved = await enqueueCoalescedMutation(cfg, (current) =>
      mergeClientEvent(current, body)
    );
    return res.status(200).json({
      ok: true,
      mode: 'cloud',
      persisted: true,
      updatedAt: saved.updatedAt
    });
  }
  const saved = await putFullStoreState(cfg, body.payload || body);
  return res.status(200).json({
    ok: true,
    mode: 'cloud',
    persisted: true,
    updatedAt: saved.updatedAt
  });
}

export default async function handler(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  const cfg = readSupabaseConfig();
  try {
    if (req.method === 'GET') {
      return await handleGet(req, cfg, res);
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
