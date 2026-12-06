import crypto from 'node:crypto';

const LIVE_BASE = 'https://api.saspay.me/api/v1';
const SANDBOX_BASE = 'https://sandbox-api.saspay.me/api/v1';
const VAULT_PATH = '/storage/v1/object/trf-state/saspay-vault.json';
const ORDERS_PATH = '/storage/v1/object/trf-state/saspay-orders.json';
const TIMEOUT_MS = 15000;
const VAULT_TIMEOUT_MS = 7000;
const MAX_WEBHOOK_DRIFT_SEC = 300;
const MS_PER_SECOND = 1000;
const DRC_PHONE_RE = /^\+243[0-9]{9}$/;

/* Matrice exacte issue de GET /pricing/my-rates/ sur SasPay LIVE */
export const SASPAY_NETWORKS = {
  USD: {
    mpesa: { country: 'XC', network: 'vodacom_cd_usd', label: 'M-Pesa (USD)' },
    orange: {
      country: 'XC',
      network: 'orange_cd_usd',
      label: 'Orange Money (USD)'
    },
    airtel: {
      country: 'XC',
      network: 'airtel_cd_usd',
      label: 'Airtel Money (USD)'
    },
    card: { country: 'XX', network: 'card', label: 'Carte Bancaire (USD)' }
  },
  CDF: {
    mpesa: { country: 'CD', network: 'vodacom_cd', label: 'M-Pesa (CDF)' },
    orange: {
      country: 'CD',
      network: 'orange_cd',
      label: 'Orange Money (CDF)'
    },
    airtel: {
      country: 'CD',
      network: 'airtel_cd',
      label: 'Airtel Money (CDF)'
    },
    afrimoney: {
      country: 'CD',
      network: 'afrimoney_cd',
      label: 'Afrimoney (CDF)'
    }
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
      signal: AbortSignal.timeout(VAULT_TIMEOUT_MS)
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
    signal: AbortSignal.timeout(VAULT_TIMEOUT_MS)
  }).catch(() => {});
}

export async function loadOrdersLog() {
  return readVaultJson(ORDERS_PATH, { payments: [] });
}

export async function saveOrdersLog(log) {
  return writeVaultJson(ORDERS_PATH, log);
}

function resolveMode(apiKey) {
  if (apiKey.startsWith('sk_live_')) {
    return 'LIVE';
  }
  if (apiKey.startsWith('sk_test_')) {
    return 'SANDBOX';
  }
  return 'UNSET';
}

function decryptVaultValue(raw) {
  const val = String(raw || '').trim();
  if (!val.startsWith('enc:v1:')) {
    return val;
  }
  const secret = (process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!secret) {
    return '';
  }
  try {
    const [, , ivHex, tagHex, dataHex] = val.split(':');
    const key = crypto.createHash('sha256').update(secret).digest();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final()
    ]).toString('utf8');
  } catch {
    return '';
  }
}

export async function resolveSasPay() {
  const envKey = (process.env.SASPAY_API_KEY || '').trim();
  const envWh = (process.env.SASPAY_WEBHOOK_SECRET || '').trim();
  const vault = await readVaultJson(VAULT_PATH, {
    apiKey: '',
    webhookSecret: ''
  });
  const apiKey = envKey || decryptVaultValue(vault.apiKey);
  const webhookSecret = envWh || decryptVaultValue(vault.webhookSecret);
  const mode = resolveMode(apiKey);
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

function formatDecimalAmount(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) {
    return '0.00';
  }
  return n.toFixed(2);
}

function extractSasPayError(data, fallback) {
  if (!data || typeof data !== 'object') {
    return fallback;
  }
  const direct = data.error?.message || data.error?.detail || data.detail;
  if (direct) {
    return String(direct);
  }
  const key = Object.keys(data).find(
    (k) => Array.isArray(data[k]) && data[k].length
  );
  return key ? `${key} : ${data[key][0]}` : fallback;
}

function isSasPayFailure(resp, json) {
  return !resp.ok || Object.is(json?.success, false);
}

async function postSasPay(cfg, path, payload, extraHeaders = {}) {
  const resp = await fetch(`${cfg.baseUrl}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      ...extraHeaders
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const json = await resp.json().catch(() => ({}));
  return { resp, json };
}

function buildSoftpayPayload(input) {
  return {
    amount: formatDecimalAmount(input.amount),
    currency: input.currency,
    country: input.country,
    network: input.network,
    description: input.description || 'Commande Ta référence',
    customer: {
      email: input.email || 'contact@tareference.click',
      first_name: input.firstName || 'Client',
      last_name: input.lastName || 'TaReference',
      phone: input.phone
    }
  };
}

const TRUSTED_SASPAY_HOSTS = {
  'saspay.me': 'https://saspay.me',
  'app.saspay.me': 'https://app.saspay.me',
  'pay.saspay.me': 'https://pay.saspay.me',
  'checkout.saspay.me': 'https://checkout.saspay.me',
  'sandbox.saspay.me': 'https://sandbox.saspay.me'
};

function sanitizeCheckoutUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return '';
  }
  try {
    const parsed = new URL(rawUrl);
    const origin = TRUSTED_SASPAY_HOSTS[parsed.hostname.toLowerCase()];
    if (parsed.protocol !== 'https:' || !origin) {
      return '';
    }
    return `${origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return '';
  }
}

function formatSoftpayOk(json, idempotencyKey) {
  const d = json.data || json;
  return {
    ok: true,
    id: d.id,
    status: String(d.status || 'PENDING').toUpperCase(),
    checkoutUrl: sanitizeCheckoutUrl(d.checkout_url),
    instructions: d.instructions || d.message || '',
    idempotencyKey
  };
}

export async function createSoftpayPayment(cfg, input) {
  const idempotencyKey = input.idempotencyKey || crypto.randomUUID();
  const payload = buildSoftpayPayload(input);
  const { resp, json } = await postSasPay(cfg, '/payments/softpay/', payload, {
    'Idempotency-Key': idempotencyKey
  });
  if (isSasPayFailure(resp, json)) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Échec d’initialisation SasPay.')
    };
  }
  return formatSoftpayOk(json, idempotencyKey);
}

function buildCheckoutPayload(input) {
  const fullName = `${input.firstName || 'Client'} ${input.lastName || ''}`;
  return {
    amount: formatDecimalAmount(input.amount),
    currency: input.currency,
    country: input.country || 'XC',
    description: input.description || 'Commande Ta référence',
    customer_email: input.email || 'contact@tareference.click',
    customer_name: fullName.trim(),
    customer_phone: input.phone || undefined,
    return_url: input.returnUrl || 'https://www.tareference.click/?saspay=return'
  };
}

function formatCheckoutOk(json) {
  const d = json.data || json;
  return {
    ok: true,
    id: d.id,
    slug: d.slug || '',
    status: String(d.status || 'PENDING').toUpperCase(),
    checkoutUrl: sanitizeCheckoutUrl(d.checkout_url)
  };
}

export async function createCheckoutSession(cfg, input) {
  const payload = buildCheckoutPayload(input);
  const { resp, json } = await postSasPay(cfg, '/checkout-sessions/', payload);
  if (isSasPayFailure(resp, json)) {
    return {
      ok: false,
      httpStatus: resp.status,
      error: extractSasPayError(json, 'Session Checkout SasPay impossible.')
    };
  }
  return formatCheckoutOk(json);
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
  if (isSasPayFailure(resp, json)) {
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
    currency: d.currency || null
  };
}

export function verifyWebhookSignature(rawBody, signature, timestamp, secret) {
  if (!secret || !signature || !timestamp) {
    return false;
  }
  const ts = Number(timestamp);
  const drift = Math.abs(Date.now() / MS_PER_SECOND - ts);
  if (!Number.isFinite(ts) || drift > MAX_WEBHOOK_DRIFT_SEC) {
    return false;
  }
  const bodyBuf = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody), 'utf8');
  const signed = Buffer.concat([Buffer.from(`${timestamp}.`, 'utf8'), bodyBuf]);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(signed)
    .digest('hex');
  const sigBuf = Buffer.from(String(signature).trim().toLowerCase(), 'utf8');
  const expBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  return (
    sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)
  );
}
