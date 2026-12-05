const BRIDGE_URL = '/api/store-bridge';
const SYNC_TIMEOUT_MS = 9000;

export async function pullPublishedState() {
  try {
    const resp = await fetch(`${BRIDGE_URL}?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS)
    });
    if (!resp.ok) {
      return null;
    }
    const data = await resp.json();
    if (!data?.synced || !data?.payload) {
      return null;
    }
    return data.payload;
  } catch {
    return null;
  }
}

export async function pushClientEvent(type, item) {
  try {
    const resp = await fetch(`${BRIDGE_URL}?action=client-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'client-event', type, item }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS)
    });
    return resp.ok;
  } catch {
    // Mode local autonome : les données restent dans localStorage
    return false;
  }
}
