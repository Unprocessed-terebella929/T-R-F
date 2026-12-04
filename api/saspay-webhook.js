import {
  loadOrdersLog,
  resolveSasPay,
  saveOrdersLog,
  verifySasPayPayment,
  verifyWebhookSignature
} from './_saspay.js';

export const config = {
  api: {
    bodyParser: false
  }
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/* Webhook officiel SasPay : https://www.tareference.click/api/saspay-webhook
 * - Répond 200 OK sur les pings de validation (GET/HEAD et POST webhook.test)
 * - Vérifie X-Webhook-Timestamp (<= 300s) et X-Webhook-Signature sur le corps brut
 * - Re-vérifie systématiquement le paiement via GET /payments/{id}/verify/ */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' || req.method === 'HEAD') {
    return res.status(200).json({ ok: true, service: 'tareference-saspay-webhook' });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  try {
    const rawBody = await readRawBody(req);
    const bodyStr = rawBody.toString('utf8').trim();
    let payload = {};
    try {
      payload = bodyStr ? JSON.parse(bodyStr) : {};
    } catch {
      payload = {};
    }

    const eventName = String(
      req.headers['x-webhook-event'] || payload?.event || ''
    ).trim();
    const signature = String(req.headers['x-webhook-signature'] || '').trim();
    const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();

    // Ping d'enregistrement / vérification initiale par SasPay (ne livre jamais de commande)
    if (!bodyStr || eventName === 'webhook.test' || eventName === 'ping' || payload?.test === true) {
      return res.status(200).json({ received: true, event: eventName || 'ping' });
    }

    const cfg = await resolveSasPay();
    if (cfg.webhookSecret) {
      if (!signature || !timestamp) {
        return res.status(401).json({ error: 'En-têtes de signature webhook manquants.' });
      }
      const valid = verifyWebhookSignature(
        rawBody,
        signature,
        timestamp,
        cfg.webhookSecret
      );
      if (!valid) {
        return res.status(401).json({ error: 'Signature webhook invalide.' });
      }
    }

    const paymentId = String(
      payload?.data?.id || payload?.data?.payment_id || ''
    ).trim();

    if (
      paymentId &&
      cfg.apiKey &&
      (eventName === 'transaction.success' ||
        eventName === 'transaction.failed' ||
        eventName === 'transaction.cancelled')
    ) {
      const verifiedCheck = await verifySasPayPayment(cfg, paymentId);
      if (verifiedCheck.ok) {
        const log = await loadOrdersLog();
        const payments = Array.isArray(log.payments) ? log.payments : [];
        const updated = payments.map((p) =>
          p.paymentId === paymentId
            ? {
                ...p,
                status: verifiedCheck.status,
                netAmount: verifiedCheck.netAmount,
                charged: verifiedCheck.charged,
                delivered: verifiedCheck.status === 'SUCCESS'
              }
            : p
        );
        await saveOrdersLog({ payments: updated });
      }
    }

    return res.status(200).json({ received: true, event: eventName || 'ok' });
  } catch {
    return res.status(200).json({ received: true });
  }
}
