import { failureText, getDeposit, resolvePawa } from './_pawapay.js';

const UUID_RE = /^[0-9a-f-]{36}$/i;
const ORDERS_VAULT_PATH = '/storage/v1/object/trf-state/pawapay-orders.json';

async function loadDepositsVault() {
  const sbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    return { sbUrl: '', sbKey: '', deposits: [] };
  }
  try {
    const r = await fetch(`${sbUrl}${ORDERS_VAULT_PATH}`, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      signal: AbortSignal.timeout(6000)
    });
    const data = r.ok ? await r.json() : { deposits: [] };
    return {
      sbUrl,
      sbKey,
      deposits: Array.isArray(data?.deposits) ? data.deposits : []
    };
  } catch {
    return { sbUrl, sbKey, deposits: [] };
  }
}

async function markDepositStatus(vaultCtx, depositId, updates) {
  if (!vaultCtx.sbUrl || !vaultCtx.sbKey) {
    return;
  }
  const next = {
    deposits: vaultCtx.deposits.map((d) =>
      d.depositId === depositId ? { ...d, ...updates } : d
    ),
    updatedAt: new Date().toISOString()
  };
  await fetch(`${vaultCtx.sbUrl}${ORDERS_VAULT_PATH}`, {
    method: 'POST',
    headers: {
      apikey: vaultCtx.sbKey,
      Authorization: `Bearer ${vaultCtx.sbKey}`,
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    },
    body: JSON.stringify(next),
    signal: AbortSignal.timeout(6000)
  }).catch(() => {});
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  const depositId = String(req.query?.depositId || '').trim();
  if (!UUID_RE.test(depositId)) {
    return res.status(400).json({ error: 'Identifiant de dépôt invalide.' });
  }
  try {
    const cfg = await resolvePawa();
    if (!cfg.token) {
      return res.status(503).json({ error: 'Clé API pawaPay manquante.' });
    }
    if (cfg.mode !== 'production') {
      return res.status(409).json({
        mode: 'sandbox',
        verified: false,
        status: 'BLOCKED_SANDBOX',
        error:
          'Mode Sandbox actif : validation réelle bloquée jusqu’à connexion de la clé Production (Live) pawaPay.'
      });
    }
    const record = await getDeposit(cfg, depositId);
    if (!record) {
      return res.status(404).json({ error: 'Transaction introuvable.' });
    }

    const vaultCtx = await loadDepositsVault();
    const pending = vaultCtx.deposits.find((d) => d.depositId === depositId);
    const status = String(record.status || 'SUBMITTED').toUpperCase();
    const depositedAmount = Number(record.depositedAmount || 0);
    const currency = record.currency || null;
    const pinConfirmed = Boolean(record.respondedByPayer);

    let verified = false;
    if (status === 'COMPLETED' && pinConfirmed) {
      const amountOk = pending
        ? depositedAmount >= Number(pending.expectedAmount || 0) &&
          currency === pending.currency
        : depositedAmount > 0;
      verified = amountOk;
      if (verified && pending && !pending.verified) {
        await markDepositStatus(vaultCtx, depositId, {
          status: 'COMPLETED',
          verified: true,
          depositedAmount,
          respondedByPayer: record.respondedByPayer
        });
      }
    } else if (status === 'FAILED' && pending) {
      await markDepositStatus(vaultCtx, depositId, {
        status: 'FAILED',
        verified: false,
        failureReason: failureText(record)
      });
    }

    return res.status(200).json({
      depositId: record.depositId || depositId,
      status,
      verified,
      pinConfirmed,
      mode: 'production',
      depositedAmount: record.depositedAmount || null,
      currency,
      failureReason: failureText(record)
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Vérification indisponible pour le moment.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
