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

const SYNCABLE_EVENTS = new Set([
  'transaction.success',
  'transaction.failed',
  'transaction.cancelled'
]);

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function safeParseJson(bodyStr) {
  if (!bodyStr) {
    return {};
  }
  try {
    return JSON.parse(bodyStr);
  } catch {
    return {};
  }
}

function isPingEvent(bodyStr, eventName, payload) {
  return (
    !bodyStr ||
    eventName === 'webhook.test' ||
    eventName === 'ping' ||
    Boolean(payload?.test)
  );
}

function checkSignature(rawBody, req, secret) {
  if (!secret) {
    return { ok: false, error: 'Secret webhook non configuré.' };
  }
  const signature = String(req.headers['x-webhook-signature'] || '').trim();
  const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
  if (!signature || !timestamp) {
    return { ok: false, error: 'En-têtes de signature webhook manquants.' };
  }
  const valid = verifyWebhookSignature(rawBody, signature, timestamp, secret);
  return valid ? { ok: true } : { ok: false, error: 'Signature invalide.' };
}

async function syncWebhookOrder(paymentId, cfg) {
  const verifiedCheck = await verifySasPayPayment(cfg, paymentId);
  if (!verifiedCheck.ok) {
    return;
  }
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

async function processWebhookPost(req, res) {
  const rawBody = await readRawBody(req);
  const bodyStr = rawBody.toString('utf8').trim();
  const payload = safeParseJson(bodyStr);
  const eventName = String(
    req.headers['x-webhook-event'] || payload?.event || ''
  ).trim();
  if (isPingEvent(bodyStr, eventName, payload)) {
    return res.status(200).json({ received: true, event: eventName || 'ok' });
  }
  const cfg = await resolveSasPay();
  const sigCheck = checkSignature(rawBody, req, cfg.webhookSecret);
  if (!sigCheck.ok) {
    return res.status(401).json({ error: sigCheck.error });
  }
  const paymentId = String(
    payload?.data?.id || payload?.data?.payment_id || ''
  ).trim();
  if (paymentId && cfg.apiKey && SYNCABLE_EVENTS.has(eventName)) {
    await syncWebhookOrder(paymentId, cfg);
  }
  return res.status(200).json({ received: true, event: eventName || 'ok' });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' || req.method === 'HEAD') {
    return res.status(200).json({ ok: true, service: 'tareference-saspay' });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  try {
    return await processWebhookPost(req, res);
  } catch {
    return res.status(200).json({ received: true });
  }
}
