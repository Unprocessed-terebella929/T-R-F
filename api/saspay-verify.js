import {
  loadOrdersLog,
  resolveSasPay,
  saveOrdersLog,
  verifySasPayPayment
} from './_saspay.js';

const ID_RE = /^[a-z0-9_-]{8,80}$/i;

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
      return res.status(check.httpStatus === 404 ? 404 : 502).json({
        error: check.error
      });
    }

    const log = await loadOrdersLog();
    const payments = Array.isArray(log.payments) ? log.payments : [];
    const existing = payments.find((p) => p.paymentId === paymentId);
    const verified = check.status === 'SUCCESS';

    if (existing && (verified || check.status === 'FAILED')) {
      const updated = payments.map((p) =>
        p.paymentId === paymentId
          ? {
              ...p,
              status: check.status,
              netAmount: check.netAmount,
              charged: check.charged,
              delivered: verified ? true : p.delivered
            }
          : p
      );
      await saveOrdersLog({ payments: updated });
    }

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
    return res.status(502).json({
      error: 'Vérification SasPay momentanément indisponible.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
