import {
  loadOrdersLog,
  resolveSasPay,
  saveOrdersLog,
  verifySasPayPayment
} from './_saspay.js';

const ID_RE = /^[a-z0-9_-]{8,80}$/i;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;

async function syncOrderLog(paymentId, check, verified) {
  if (!verified && check.status !== 'FAILED') {
    return;
  }
  const log = await loadOrdersLog();
  const payments = Array.isArray(log.payments) ? log.payments : [];
  if (!payments.some((p) => p.paymentId === paymentId)) {
    return;
  }
  const updated = payments.map((p) =>
    p.paymentId === paymentId
      ? {
          ...p,
          status: check.status,
          netAmount: check.netAmount,
          charged: check.charged,
          delivered: verified || Boolean(p.delivered)
        }
      : p
  );
  await saveOrdersLog({ payments: updated });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  const paymentId = String(req.query?.paymentId || '').trim();
  if (!ID_RE.test(paymentId)) {
    return res.status(400).json({ error: 'Identifiant de paiement invalide.' });
  }
  try {
    const cfg = await resolveSasPay();
    if (!cfg.apiKey) {
      return res.status(503).json({ error: 'Clé API SasPay manquante.' });
    }
    const check = await verifySasPayPayment(cfg, paymentId);
    if (!check.ok) {
      const code =
        check.httpStatus === HTTP_NOT_FOUND ? HTTP_NOT_FOUND : HTTP_BAD_GATEWAY;
      return res.status(code).json({ error: check.error });
    }
    const verified = check.status === 'SUCCESS';
    await syncOrderLog(paymentId, check, verified);
    return res.status(200).json({
      paymentId: check.id,
      status: check.status,
      verified,
      netAmount: check.netAmount,
      charged: check.charged,
      currency: check.currency,
      mode: cfg.mode
    });
  } catch (err) {
    return res.status(HTTP_BAD_GATEWAY).json({
      error: 'Vérification SasPay momentanément indisponible.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
