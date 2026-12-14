import crypto from 'node:crypto';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const gzipAsync = promisify(zlib.gzip);
const FRESH_TTL_MS = 0;
const STALE_MAX_MS = 0;
const BATCH_FLUSH_MS = 0;
const TIMEOUT_MS = 10000;
const BUCKET_PATH = '/storage/v1/object/trf-state/main.json';

export function getActiveSystemHalt(payload) {
  const halt = payload?.systemHalt;
  if (!halt || !halt.active) {
    return null;
  }
  const until = Number(halt.until || 0);
  if (until > 0 && Date.now() >= until) {
    return null;
  }
  return {
    active: true,
    until,
    startedAt: halt.startedAt || null,
    durationMinutes: Number(halt.durationMinutes || 0),
    reason: String(halt.reason || 'Arrêt temporaire programmé par la Direction.')
  };
}

let cachedEntry = null;
let inflightRead = null;
let pendingMutations = [];
let flushTimer = null;
let activeFlush = null;

async function buildCacheEntry(payload) {
  const updatedAt = payload?.updatedAt || null;
  const envelope = {
    mode: 'cloud',
    synced: true,
    updatedAt,
    payload
  };
  const jsonString = JSON.stringify(envelope);
  const hash = crypto
    .createHash('sha1')
    .update(updatedAt || jsonString)
    .digest('hex')
    .slice(0, 16);
  const etag = `W/"trf-${hash}"`;
  const gzipBuffer = await gzipAsync(Buffer.from(jsonString, 'utf8'), {
    level: zlib.constants.Z_BEST_SPEED
  });
  return {
    payload,
    updatedAt,
    etag,
    jsonString,
    gzipBuffer,
    fetchedAt: Date.now()
  };
}

async function rawFetchSupabaseState(cfg) {
  const resp = await fetch(`${cfg.url}${BUCKET_PATH}`, {
    method: 'GET',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`
    },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (resp.status === 404) {
    return null;
  }
  if (!resp.ok) {
    throw new Error(`Lecture Supabase Storage impossible (${resp.status}).`);
  }
  return resp.json();
}

async function rawUpsertSupabaseState(cfg, nextPayload) {
  const updatedAt = new Date().toISOString();
  const fullPayload = { ...nextPayload, updatedAt };
  const body = JSON.stringify(fullPayload);
  const resp = await fetch(`${cfg.url}${BUCKET_PATH}`, {
    method: 'POST',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!resp.ok) {
    throw new Error(`Écriture Supabase Storage impossible (${resp.status}).`);
  }
  cachedEntry = await buildCacheEntry(fullPayload);
  return cachedEntry;
}

function triggerSingleFlightFetch(cfg) {
  if (!inflightRead) {
    inflightRead = rawFetchSupabaseState(cfg)
      .then(async (payload) => {
        cachedEntry = await buildCacheEntry(payload);
        return cachedEntry;
      })
      .finally(() => {
        inflightRead = null;
      });
  }
  return inflightRead;
}

export async function getCoalescedStoreState(cfg) {
  const now = Date.now();
  if (cachedEntry) {
    const age = now - cachedEntry.fetchedAt;
    if (age <= FRESH_TTL_MS) {
      return cachedEntry;
    }
    if (age <= STALE_MAX_MS) {
      // Serve instantly from memory & revalidate asynchronously in background
      triggerSingleFlightFetch(cfg).catch(() => {});
      return cachedEntry;
    }
  }
  return triggerSingleFlightFetch(cfg);
}

export async function putFullStoreState(cfg, payload) {
  if (activeFlush) {
    await activeFlush.catch(() => {});
  }
  return rawUpsertSupabaseState(cfg, payload);
}

async function executeBatchFlush(cfg) {
  const batch = pendingMutations.splice(0, pendingMutations.length);
  if (!batch.length) {
    return;
  }
  try {
    const latest = cachedEntry
      ? cachedEntry.payload
      : await rawFetchSupabaseState(cfg);
    let working = latest;
    for (const item of batch) {
      working = item.mutator(working);
    }
    const saved = await rawUpsertSupabaseState(cfg, working);
    for (const item of batch) {
      item.resolve(saved);
    }
  } catch (err) {
    for (const item of batch) {
      item.reject(err);
    }
  }
}

export function enqueueCoalescedMutation(cfg, mutator) {
  return new Promise((resolve, reject) => {
    pendingMutations.push({ mutator, resolve, reject });
    if (flushTimer || activeFlush) {
      return;
    }
    flushTimer = setTimeout(() => {
      flushTimer = null;
      const run = async () => {
        while (pendingMutations.length > 0) {
          await executeBatchFlush(cfg);
        }
      };
      activeFlush = run().finally(() => {
        activeFlush = null;
      });
    }, BATCH_FLUSH_MS);
  });
}

export function createBoundedRateLimiter({
  windowMs,
  maxPerClient,
  maxPerIp,
  maxEntries = 12000
}) {
  const clientMap = new Map();
  const ipMap = new Map();

  const touchBucket = (map, key, limit, now) => {
    const cur = map.get(key);
    if (!cur || now - cur.start > windowMs) {
      if (!cur && map.size >= maxEntries) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) {
          map.delete(oldestKey);
        }
      }
      map.set(key, { count: 1, start: now });
      return true;
    }
    if (cur.count >= limit) {
      return false;
    }
    cur.count += 1;
    return true;
  };

  return function checkAllowed(req) {
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      String(req.headers['x-real-ip'] || '').trim() ||
      '0.0.0.0';
    const rawClient = String(req.headers['x-trf-client-id'] || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    const clientKey = rawClient ? `${ip}:${rawClient}` : ip;
    const now = Date.now();

    if (maxPerIp && !touchBucket(ipMap, ip, maxPerIp, now)) {
      return false;
    }
    return touchBucket(clientMap, clientKey, maxPerClient, now);
  };
}
