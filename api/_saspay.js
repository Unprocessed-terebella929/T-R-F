import crypto from 'node:crypto';

const LIVE_BASE = 'https://api.saspay.me/api/v1';
const SANDBOX_BASE = 'https://sandbox-api.saspay.me/api/v1';
const VAULT_PATH = '/storage/v1/object/trf-state/saspay-vault.json';
const ORDERS_PATH = '/storage/v1/object/trf-state/saspay-orders.json';
const TIMEOUT_MS = 15000;
const DRC_PHONE_RE = /^\+243[0-9]{9}$/;

/* Matrice exacte issue de GET /pricing/my-rates/ sur SasPay LIVE */
export const SASPAY_NETWORKS = {
  USD: {
    mpesa: { country: 'XC', network: 'vodacom_cd_usd', label: 'M-Pesa (USD)' },
    orange: { country: 'XC', network: 'orange_cd_usd', label: 'Orange Money (USD)' },
    airtel: { country: 'XC', network: 'airtel_cd_usd', label: 'Airtel Money (USD)' },
    card: { country: 'XX', network: 'card', label: 'Carte Bancaire (USD)' }
  },
  CDF: {
    mpesa: { country: 'CD', network: 'vodacom_cd', label: 'M-Pesa (CDF)' },
    orange: { country: 'CD', network: 'orange_cd', label: 'Orange Money (CDF)' },
    airtel: { country: 'CD', network: 'airtel_cd', label: 'Airtel Money (CDF)' },
    afrimoney: { country: 'CD', network: 'afrimoney_cd', label: 'Afrimoney (CDF)' }
  }
};

function sbConfig() {
  return {
    url: (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''),
    key: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  };
}

async function readVaultJson(path, fallback) {
  const sb = sbConfig();
  if (!sb.url || !sb.key) {
    return fallback;
  }
  try {
    const r = await fetch(`${sb.url}${path}`, {
      headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
      signal: AbortSignal.timeout(7000)
    });
    return r.ok ? await r.json() : fallback;
  } catch {
    return fallback;
  }
}

async function writeVaultJson(path, payload) {
  const sb = sbConfig();
  if (!sb.url || !sb.key) {
    return;
  }
  await fetch(`${sb.url}${path}`, {
    method: 'POST',
    headers: {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    },
    body: JSON.stringify({ ...payload, updatedAt: new Date().toISOString() }),
    signal: AbortSignal.timeout(7000)
  }).catch(() => {});
}

export async function loadSasPayVault() {
  return readVaultJson(VAULT_PATH, { apiKey: '', webhookSecret: '', ledger: [] });
}

export async function saveSasPayVault(vault) {
  return writeVaultJson(VAULT_PATH, vault);
}

export async function loadOrdersLog() {
  return readVaultJson(ORDERS_PATH, { payments: [] });
}

export async function saveOrdersLog(log) {
  return writeVaultJson(ORDERS_PATH, log);
}

export async function resolveSasPay() {
  const vault = await loadSasPayVault();
  const vaultKey = String(vault.apiKey || '').trim();
  const apiKey = vaultKey || (process.env.SASPAY_API_KEY || '').trim();
  const webhookSecret =
    String(vault.webhookSecret || '').trim() ||
    (process.env.SASPAY_WEBHOOK_SECRET || '').trim();
  const isLive = apiKey.startsWith('sk_live_');
  const mode = isLive ? 'LIVE' : apiKey.startsWith('sk_test_') ? 'SANDBOX' : 'UNSET';
  const baseUrl = mode === 'SANDBOX' ? SANDBOX_BASE : LIVE_BASE;
  return { apiKey, webhookSecret, mode, baseUrl, vault };
}

export function normalizeDrcPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('243') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `+243${digits.slice(1)}`;
  }
  if (digits.length === 9) {
    return `+243${digits}`;
  }
  return digits ? `+${digits}` : '';
}

export function isValidDrcPhone(phone) {
  return DRC_PHONE_RE.test(phone);
}

export function formatDecimalAmount(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) {
    return '0.00';
  }
  return n.toFixed(2);
}

export function extractSasPayError(data, fallback = 'Requête SasPay refusée.') {
  if (!data || typeof data !== 'object') {
    return fallback;
  }
  if (data.error?.message) {
    return String(data.error.message);
  }
  if (data.error?.detail) {
    return String(data.error.detail);
  }
  if (data.detail) {
    return String(data.detail);
  }
  const firstKey = Object.keys(data).find((k) => Array.isArray(data[k]) && data[k].length);
  if (firstKey) {
    return `${firstKey} : ${data[firstKey][0]}`;
  }
  return fallback;
}

export async function testSasPayKey(apiKey) {
  const clean = String(apiKey || '').trim();
  if (!clean.startsWith('sk_live_') && !clean.startsWith('sk_test_')) {
    return null;
  }
  const mode = clean.startsWith('sk_live_') ? 'LIVE' : 'SANDBOX';
  const baseUrl = mode === 'SANDBOX' ? SANDBOX_BASE : LIVE_BASE;
  try {
    const r = await fetch(`${baseUrl}/pricing/my-rates/`, {
      headers: { Authorization: `Bearer ${clean}` },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!r.ok) {
      return null;
    }
    return { mode, baseUrl };
  } catch {
    return null;
  }
}

export async function createSoftpayPayment(cfg, input) {
  const idempotencyKey = input.idempotencyKey || crypto.randomUUID();
  const payload = {
    amount: formatDecimalAmount(input.amount),
    currency: input.currency,
    country: input.country,
    network: input.network,
    description: input.description || 'Commande Ta référence.com',
    customer: {
      email: input.email || 'client@tareference.click',
      first_name: input.firstName || 'Client',
      last_name: input.lastName || 'TaReference',
      phone: input.phone
    }
  };
  const resp = await fetch(`${cfg.baseUrl}/payments/softpay/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json.success === false) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Échec d’initialisation SasPay.')
    };
  }
  const d = json.data || json;
  return {
    ok: true,
    id: d.id,
    status: String(d.status || 'PENDING').toUpperCase(),
    checkoutUrl: d.checkout_url || '',
    instructions: d.instructions || d.message || '',
    idempotencyKey
  };
}

export async function createCheckoutSession(cfg, input) {
  const payload = {
    amount: formatDecimalAmount(input.amount),
    currency: input.currency,
    country: input.country || 'XC',
    description: input.description || 'Commande Ta référence.com',
    customer_email: input.email || 'client@tareference.click',
    customer_name: `${input.firstName || 'Client'} ${input.lastName || 'TaReference'}`.trim(),
    customer_phone: input.phone || undefined,
    return_url: input.returnUrl || 'https://www.tareference.click/?saspay=return'
  };
  const resp = await fetch(`${cfg.baseUrl}/checkout-sessions/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json.success === false) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Session Checkout SasPay impossible.')
    };
  }
  const d = json.data || json;
  return {
    ok: true,
    id: d.id,
    slug: d.slug || '',
    status: String(d.status || 'PENDING').toUpperCase(),
    checkoutUrl: d.checkout_url || ''
  };
}

export async function verifySasPayPayment(cfg, paymentId) {
  const resp = await fetch(
    `${cfg.baseUrl}/payments/${encodeURIComponent(paymentId)}/verify/`,
    {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    }
  );
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json.success === false) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Vérification SasPay impossible.')
    };
  }
  const d = json.data || json;
  return {
    ok: true,
    id: d.id || paymentId,
    status: String(d.status || 'PENDING').toUpperCase(),
    amount: d.amount || null,
    charged: d.charged || null,
    netAmount: d.net_amount || null,
    currency: d.currency || null,
    raw: d
  };
}

export async function initializeSasPayPayout(cfg, input) {
  const idempotencyKey = input.idempotencyKey || crypto.randomUUID();
  const payload = {
    amount: formatDecimalAmount(input.amount),
    currency: input.currency,
    country: input.country,
    method: input.network,
    description: input.description || 'Virement Gestion Ta référence',
    customer: {
      email: input.email || 'gestion@tareference.click',
      first_name: input.firstName || 'Ta',
      last_name: input.lastName || 'Reference',
      phone: input.phone
    },
    recipient: {
      msisdn: input.phone
    }
  };
  const resp = await fetch(`${cfg.baseUrl}/payouts/initialize/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json.success === false) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Retrait SasPay refusé.')
    };
  }
  const d = json.data || json;
  return {
    ok: true,
    id: d.id,
    status: String(d.status || 'PENDING').toUpperCase(),
    idempotencyKey
  };
}

export function verifyWebhookSignature(rawBody, signature, timestamp, secret) {
  if (!secret || !signature || !timestamp) {
    return false;
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
    return false;
  }
  const signed = Buffer.concat([
    Buffer.from(`${timestamp}.`, 'utf8'),
    Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8')
  ]);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(signed)
    .digest('hex');
  const sigBuf = Buffer.from(String(signature).trim().toLowerCase(), 'utf8');
  const expBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}
