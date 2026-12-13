const BRIDGE_URL = '/api/store-bridge';
const SYNC_TIMEOUT_MS = 9000;
const CLIENT_ID_KEY = 'trf_client_session_id';

let lastKnownUpdatedAt = '';
let lastKnownEtag = '';
let inflightPull = null;

function getClientSessionId() {
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing) {
      return existing;
    }
    const bytes = new Uint8Array(8);
    globalThis.crypto.getRandomValues(bytes);
    const id =
      'c-' +
      Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.sessionStorage.setItem(CLIENT_ID_KEY, id);
    return id;
  } catch {
    return 'c-anon';
  }
}

async function executePull() {
  try {
    const query = lastKnownUpdatedAt
      ? `?since=${encodeURIComponent(lastKnownUpdatedAt)}`
      : '';
    const headers = {
      'X-TRF-Client-Id': getClientSessionId()
    };
    if (lastKnownEtag) {
      headers['If-None-Match'] = lastKnownEtag;
    }
    const resp = await fetch(`${BRIDGE_URL}${query}`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS)
    });
    if (resp.status === 304) {
      return { unchanged: true };
    }
    if (!resp.ok) {
      return null;
    }
    const etag = resp.headers.get('ETag');
    if (etag) {
      lastKnownEtag = etag;
    }
    const data = await resp.json();
    if (data?.unchanged) {
      if (data.updatedAt) {
        lastKnownUpdatedAt = data.updatedAt;
      }
      return { unchanged: true };
    }
    if (!data?.synced || !data?.payload) {
      return null;
    }
    if (data.updatedAt || data.payload.updatedAt) {
      lastKnownUpdatedAt = data.updatedAt || data.payload.updatedAt;
    }
    return data.payload;
  } catch {
    return null;
  }
}

export function pullPublishedState() {
  // Single-flight deduplication on client tab too
  if (!inflightPull) {
    inflightPull = executePull().finally(() => {
      inflightPull = null;
    });
  }
  return inflightPull;
}

export async function pushClientEvent(type, item) {
  try {
    const resp = await fetch(`${BRIDGE_URL}?action=client-event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-TRF-Client-Id': getClientSessionId()
      },
      body: JSON.stringify({ action: 'client-event', type, item }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS)
    });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data?.updatedAt) {
        lastKnownUpdatedAt = data.updatedAt;
      }
    }
    return resp.ok;
  } catch {
    return false;
  }
}
