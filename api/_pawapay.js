import crypto from 'node:crypto';

const LIVE_URL = 'https://api.pawapay.io';
const SANDBOX_URL = 'https://api.sandbox.pawapay.io';
const VAULT_PATH = '/storage/v1/object/trf-state/pawapay-vault.json';
const TIMEOUT_MS = 15000;
const DRC_PHONE_RE = /^243[0-9]{9}$/;

export const CORRESPONDENTS = {
  mpesa: 'VODACOM_MPESA_COD',
  orange: 'ORANGE_COD',
  airtel: 'AIRTEL_COD'
};

function supabaseConfig() {
  return {
    url: (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''),
    key: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  };
}

export async function loadPawaVault() {
  const sb = supabaseConfig();
  if (!sb.url || !sb.key) {
    return { ledger: [] };
  }
  try {
    const resp = await fetch(`${sb.url}${VAULT_PATH}`, {
      headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
      signal: AbortSignal.timeout(8000)
    });
    return resp.ok ? await resp.json() : { ledger: [] };
  } catch {
    return { ledger: [] };
  }
}

export async function savePawaVault(vault) {
  const sb = supabaseConfig();
  if (!sb.url || !sb.key) {
    return;
  }
  await fetch(`${sb.url}${VAULT_PATH}`, {
    method: 'POST',
    headers: {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    },
    body: JSON.stringify({ ...vault, updatedAt: new Date().toISOString() }),
    signal: AbortSignal.timeout(8000)
  });
}

/* La clé enregistrée depuis l'espace Gestion est prioritaire sur la variable
 * d'environnement, afin qu'une clé de production remplace la clé de test. */
export async function resolvePawa() {
  const vault = await loadPawaVault();
  const vaultToken = String(vault.apiToken || '').trim();
  const token = vaultToken || (process.env.PAWAPAY_API_TOKEN || '').trim();
  const envName = vaultToken
    ? vault.environment
    : process.env.PAWAPAY_ENV || vault.environment;
  const mode = envName === 'production' ? 'production' : 'sandbox';
  const baseUrl = mode === 'production' ? LIVE_URL : SANDBOX_URL;
  return { token, mode, baseUrl, vault };
}

export async function detectEnvironment(token) {
  for (const [mode, url] of [
    ['production', LIVE_URL],
    ['sandbox', SANDBOX_URL]
  ]) {
    try {
      const resp = await fetch(`${url}/active-conf`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (resp.ok) {
        return mode;
      }
    } catch {
      // essai suivant
    }
  }
  return null;
}

export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `243${digits.slice(1)}`;
  }
  return digits;
}

export function isValidDrcPhone(phone) {
  return DRC_PHONE_RE.test(phone);
}

export function formatAmount(amount, currency) {
  if (currency === 'CDF') {
    return String(Math.round(amount));
  }
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

async function readJson(resp) {
  const text = await resp.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function rejectionMessage(data) {
  return (
    data?.rejectionReason?.rejectionMessage ||
    data?.failureReason?.failureMessage ||
    data?.errorMessage ||
    'Demande refusée par pawaPay.'
  );
}

async function createTransaction(cfg, kind, input) {
  const id = crypto.randomUUID();
  const isPayout = kind === 'payout';
  const payload = {
    [isPayout ? 'payoutId' : 'depositId']: id,
    amount: formatAmount(input.amount, input.currency),
    currency: input.currency,
    correspondent: input.correspondent,
    [isPayout ? 'recipient' : 'payer']: {
      type: 'MSISDN',
      address: { value: input.phone }
    },
    customerTimestamp: new Date().toISOString(),
    statementDescription: 'Ta reference'
  };
  const resp = await fetch(`${cfg.baseUrl}/${isPayout ? 'payouts' : 'deposits'}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const data = await readJson(resp);
  if (!resp.ok || data?.status === 'REJECTED') {
    return { ok: false, error: rejectionMessage(data) };
  }
  return { ok: true, id, status: data?.status || 'ACCEPTED' };
}

export function createDeposit(cfg, input) {
  return createTransaction(cfg, 'deposit', input);
}

export function createPayout(cfg, input) {
  return createTransaction(cfg, 'payout', input);
}

export async function getDeposit(cfg, depositId) {
  const resp = await fetch(`${cfg.baseUrl}/deposits/${depositId}`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!resp.ok) {
    return null;
  }
  const data = await readJson(resp);
  return Array.isArray(data) ? data[0] || null : data;
}

export function failureText(record) {
  return (
    record?.failureReason?.failureMessage ||
    record?.failureReason?.failureCode ||
    null
  );
}
