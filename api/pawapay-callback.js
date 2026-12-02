import { failureText, getDeposit, resolvePawa } from './_pawapay.js';

const UUID_RE = /^[0-9a-f-]{36}$/i;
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

/* Webhook officiel pawaPay : à configurer dans le dashboard pawaPay
 * URL : https://www.tareference.click/api/pawapay-callback
 * Re-vérifie systématiquement le depositId auprès de l'API pawaPay
 * pour empêcher toute falsification. */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  const body = parseBody(req.body);
  const depositId = String(body?.depositId || '').trim();
  if (!UUID_RE.test(depositId)) {
    return res.status(400).json({ error: 'depositId invalide.' });
  }
  try {
    const cfg = await resolvePawa();
    if (!cfg.token || cfg.mode !== 'production') {
      return res.status(200).json({ received: true, ignored: true });
    }
    const record = await getDeposit(cfg, depositId);
    if (!record) {
      return res.status(200).json({ received: true, found: false });
    }
    const sbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
    const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (sbUrl && sbKey) {
      const r = await fetch(`${sbUrl}${ORDERS_VAULT_PATH}`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
        signal: AbortSignal.timeout(6000)
      });
      const current = r.ok ? await r.json() : { deposits: [] };
      const list = Array.isArray(current?.deposits) ? current.deposits : [];
      const updated = list.map((d) =>
        d.depositId === depositId
          ? {
              ...d,
              status: record.status,
              verified:
                record.status === 'COMPLETED' && Boolean(record.respondedByPayer),
              depositedAmount: record.depositedAmount || d.depositedAmount,
              respondedByPayer: record.respondedByPayer || null,
              failureReason: failureText(record)
            }
          : d
      );
      await fetch(`${sbUrl}${ORDERS_VAULT_PATH}`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json',
          'x-upsert': 'true'
        },
        body: JSON.stringify({
          deposits: updated,
          updatedAt: new Date().toISOString()
        }),
        signal: AbortSignal.timeout(6000)
      });
    }
    return res.status(200).json({ received: true, status: record.status });
  } catch {
    return res.status(500).json({ error: 'Erreur traitement callback.' });
  }
}
