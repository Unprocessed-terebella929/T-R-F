import {
  CORRESPONDENTS,
  createDeposit,
  isValidDrcPhone,
  normalizePhone,
  resolvePawa
} from './_pawapay.js';

const CURRENCIES = ['USD', 'CDF'];
const MAX_AMOUNT = 1000000;
const ORDERS_VAULT_PATH = '/storage/v1/object/trf-state/pawapay-orders.json';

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

async function savePendingDeposit(entry) {
  const sbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    return;
  }
  try {
    const r = await fetch(`${sbUrl}${ORDERS_VAULT_PATH}`, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      signal: AbortSignal.timeout(6000)
    });
    const current = r.ok ? await r.json() : { deposits: [] };
    const list = Array.isArray(current?.deposits) ? current.deposits : [];
    const next = {
      deposits: [entry, ...list].slice(0, 200),
      updatedAt: new Date().toISOString()
    };
    await fetch(`${sbUrl}${ORDERS_VAULT_PATH}`, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        'Content-Type': 'application/json',
        'x-upsert': 'true'
      },
      body: JSON.stringify(next),
      signal: AbortSignal.timeout(6000)
    });
  } catch {
    // Non-blocking fallback
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  const body = parseBody(req.body);
  const correspondent = CORRESPONDENTS[body?.operator];
  if (!correspondent) {
    return res.status(400).json({ error: 'Opérateur Mobile Money non reconnu.' });
  }
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return res.status(400).json({ error: 'Montant invalide.' });
  }
  const phone = normalizePhone(body?.phone);
  if (!isValidDrcPhone(phone)) {
    return res
      .status(400)
      .json({ error: 'Numéro RDC invalide (ex: 0812345678).' });
  }
  const currency = CURRENCIES.includes(body?.currency) ? body.currency : 'USD';

  try {
    const cfg = await resolvePawa();
    if (!cfg.token) {
      return res
        .status(503)
        .json({ error: 'Clé API pawaPay non configurée.' });
    }
    if (cfg.mode !== 'production') {
      return res.status(409).json({
        mode: 'sandbox',
        code: 'SANDBOX_KEY_ONLY',
        error:
          'Clé pawaPay Sandbox (Test) active : pawaPay Sandbox n’envoie aucun Push PIN sur les téléphones réels. Pour activer les vrais paiements Mobile Money avec code PIN, connectez votre clé API Production (Live) dans Gestion → Entrées & Sorties.'
      });
    }
    const result = await createDeposit(cfg, {
      amount,
      currency,
      correspondent,
      phone
    });
    if (!result.ok) {
      return res.status(400).json({
        error: result.error,
        status: 'REJECTED'
      });
    }
    await savePendingDeposit({
      depositId: result.id,
      expectedAmount: amount,
      currency,
      correspondent,
      phoneMasked: `+${phone.slice(0, 5)}•••${phone.slice(-2)}`,
      status: 'ACCEPTED',
      verified: false,
      createdAt: new Date().toISOString()
    });
    return res.status(200).json({
      depositId: result.id,
      status: result.status,
      correspondent,
      mode: 'production'
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Connexion impossible à pawaPay. Réessayez.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
