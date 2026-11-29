import {
  CORRESPONDENTS,
  createDeposit,
  isValidDrcPhone,
  normalizePhone,
  resolvePawa
} from './_pawapay.js';

const CURRENCIES = ['USD', 'CDF'];
const MAX_AMOUNT = 1000000;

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
    return res.status(200).json({
      depositId: result.id,
      status: result.status,
      correspondent,
      mode: cfg.mode
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Connexion impossible à pawaPay. Réessayez.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
