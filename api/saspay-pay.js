import crypto from 'node:crypto';
import {
  SASPAY_NETWORKS,
  createCheckoutSession,
  createSoftpayPayment,
  isValidDrcPhone,
  loadOrdersLog,
  normalizeDrcPhone,
  resolveSasPay,
  saveOrdersLog
} from './_saspay.js';

const MAX_AMOUNT = 50000;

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
  const currency = body?.currency === 'CDF' ? 'CDF' : 'USD';
  const opKey = String(body?.operator || 'mpesa').toLowerCase();
  const netInfo = SASPAY_NETWORKS[currency]?.[opKey];
  if (!netInfo) {
    return res.status(400).json({
      error: `Opérateur ${opKey} non disponible en ${currency}.`
    });
  }

  const amount = Number(body?.amount);
  const minAllowed = currency === 'USD' ? 1 : 800;
  if (!Number.isFinite(amount) || amount < minAllowed || amount > MAX_AMOUNT * (currency === 'CDF' ? 3000 : 1)) {
    return res.status(400).json({
      error: `Montant invalide (minimum ${minAllowed} ${currency}).`
    });
  }

  const isCard = opKey === 'card';
  const phone = normalizeDrcPhone(body?.phone);
  if (!isCard && !isValidDrcPhone(phone)) {
    return res.status(400).json({
      error: 'Numéro Mobile Money RDC invalide (ex : 0812345678).'
    });
  }

  const rawEmail = String(body?.email || '').trim();
  if (!rawEmail.includes('@') || !rawEmail.includes('.')) {
    return res.status(400).json({
      error: 'Veuillez renseigner une adresse e-mail valide pour votre reçu.'
    });
  }
  const email = rawEmail.slice(0, 80);

  const fullName = String(body?.name || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 60);
  if (fullName.length < 2) {
    return res.status(400).json({
      error: 'Veuillez renseigner votre nom complet.'
    });
  }
  const [firstName, ...rest] = fullName.split(/\s+/);
  const lastName = rest.join(' ') || firstName;

  const description = String(body?.description || 'Commande Ta référence')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 120) || 'Commande Ta référence';

  try {
    const cfg = await resolveSasPay();
    if (!cfg.apiKey) {
      return res.status(503).json({
        error: 'Clé API SasPay non configurée sur le serveur.'
      });
    }

    const idempotencyKey = String(body?.idempotencyKey || crypto.randomUUID());
    const result = isCard
      ? await createCheckoutSession(cfg, {
          amount,
          currency,
          country: netInfo.country,
          email,
          firstName,
          lastName,
          phone: isValidDrcPhone(phone) ? phone : undefined,
          description,
          returnUrl: 'https://www.tareference.click/?saspay=return'
        })
      : await createSoftpayPayment(cfg, {
          amount,
          currency,
          country: netInfo.country,
          network: netInfo.network,
          phone,
          email,
          firstName,
          lastName,
          description,
          idempotencyKey
        });

    if (!result.ok) {
      return res.status(result.httpStatus >= 400 && result.httpStatus < 500 ? result.httpStatus : 400).json({
        error: result.error
      });
    }

    const log = await loadOrdersLog();
    const entry = {
      paymentId: result.id,
      type: isCard ? 'checkout' : 'softpay',
      operator: netInfo.label,
      network: netInfo.network,
      expectedAmount: amount,
      currency,
      status: result.status,
      delivered: false,
      mode: cfg.mode,
      createdAt: new Date().toISOString()
    };
    await saveOrdersLog({
      payments: [entry, ...(log.payments || [])].slice(0, 200)
    });

    return res.status(200).json({
      paymentId: result.id,
      status: result.status,
      checkoutUrl: result.checkoutUrl || '',
      instructions: result.instructions || '',
      operatorLabel: netInfo.label,
      mode: cfg.mode
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Connexion impossible à SasPay. Réessayez.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
