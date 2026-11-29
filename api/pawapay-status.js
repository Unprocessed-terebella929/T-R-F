import { failureText, getDeposit, resolvePawa } from './_pawapay.js';

const UUID_RE = /^[0-9a-f-]{36}$/i;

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
    const record = await getDeposit(cfg, depositId);
    if (!record) {
      return res.status(404).json({ error: 'Transaction introuvable.' });
    }
    return res.status(200).json({
      depositId: record.depositId || depositId,
      status: record.status || 'SUBMITTED',
      mode: cfg.mode,
      depositedAmount: record.depositedAmount || null,
      currency: record.currency || null,
      failureReason: failureText(record)
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Vérification indisponible pour le moment.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
