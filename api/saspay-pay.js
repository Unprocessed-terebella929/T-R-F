import crypto from 'node:crypto';
import {
  createBoundedRateLimiter,
  enqueueCoalescedMutation,
  getActiveSystemHalt,
  getCoalescedStoreState
} from './_scaleCache.js';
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

const MAX_USD_AMOUNT = 50000;
const CDF_LIMIT_MULTIPLIER = 3000;
const MIN_USD_AMOUNT = 1;
const MIN_CDF_AMOUNT = 800;
const MIN_NAME_LENGTH = 2;
const MAX_EMAIL_LEN = 80;
const MAX_NAME_LEN = 60;
const MAX_DESC_LEN = 120;
const MAX_STORED_ORDERS = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;
const PAY_WINDOW_MS = 600000;
const MAX_PAY_PER_WINDOW = 25;
const MAX_RAW_BODY_LEN = 8192;

const checkPayRate = createBoundedRateLimiter({
  windowMs: PAY_WINDOW_MS,
  maxPerClient: MAX_PAY_PER_WINDOW,
  maxPerIp: 400
});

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

function validateCustomer(body) {
  const rawEmail = String(body?.email || '').trim();
  if (!rawEmail.includes('@') || !rawEmail.includes('.')) {
    return {
      error: 'Veuillez renseigner une adresse e-mail valide pour votre reçu.'
    };
  }
  const fullName = String(body?.name || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, MAX_NAME_LEN);
  if (fullName.length < MIN_NAME_LENGTH) {
    return { error: 'Veuillez renseigner votre nom complet.' };
  }
  const [firstName, ...rest] = fullName.split(/\s+/);
  const lastName = rest.join(' ') || firstName;
  const description =
    String(body?.description || 'Commande Ta référence')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, MAX_DESC_LEN) || 'Commande Ta référence';
  return {
    email: rawEmail.slice(0, MAX_EMAIL_LEN),
    firstName,
    lastName,
    description
  };
}

function validateAmount(rawAmount, currency) {
  const amount = Number(rawAmount);
  const minAllowed = currency === 'USD' ? MIN_USD_AMOUNT : MIN_CDF_AMOUNT;
  const maxAllowed =
    currency === 'CDF' ? MAX_USD_AMOUNT * CDF_LIMIT_MULTIPLIER : MAX_USD_AMOUNT;
  if (!Number.isFinite(amount) || amount < minAllowed || amount > maxAllowed) {
    return { error: `Montant invalide (minimum ${minAllowed} ${currency}).` };
  }
  return { amount };
}

function validatePhone(rawPhone, isCard) {
  const phone = normalizeDrcPhone(rawPhone);
  if (!isCard && !isValidDrcPhone(phone)) {
    return {
      error: 'Numéro Mobile Money RDC invalide (ex : 0812345678).'
    };
  }
  return { phone };
}

function validatePayRequest(body) {
  const currency = body?.currency === 'CDF' ? 'CDF' : 'USD';
  const opKey = String(body?.operator || 'mpesa').toLowerCase();
  const netInfo = SASPAY_NETWORKS[currency]?.[opKey];
  if (!netInfo) {
    return { error: `Opérateur ${opKey} non disponible en ${currency}.` };
  }
  const amtCheck = validateAmount(body?.amount, currency);
  if (amtCheck.error) {
    return amtCheck;
  }
  const isCard = opKey === 'card';
  const phoneCheck = validatePhone(body?.phone, isCard);
  if (phoneCheck.error) {
    return phoneCheck;
  }
  const customer = validateCustomer(body);
  if (customer.error) {
    return customer;
  }
  return {
    currency,
    netInfo,
    amount: amtCheck.amount,
    isCard,
    phone: phoneCheck.phone,
    idempotencyKey: String(body?.idempotencyKey || crypto.randomUUID()),
    ...customer
  };
}

function dispatchSasPay(cfg, input) {
  if (input.isCard) {
    return createCheckoutSession(cfg, {
      amount: input.amount,
      currency: input.currency,
      country: input.netInfo.country,
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: isValidDrcPhone(input.phone) ? input.phone : undefined,
      description: input.description,
      returnUrl: 'https://www.tareference.click/?saspay=return'
    });
  }
  return createSoftpayPayment(cfg, {
    amount: input.amount,
    currency: input.currency,
    country: input.netInfo.country,
    network: input.netInfo.network,
    phone: input.phone,
    email: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    description: input.description,
    idempotencyKey: input.idempotencyKey
  });
}

async function logNewOrder(result, input, mode) {
  const log = await loadOrdersLog();
  const entry = {
    paymentId: result.id,
    type: input.isCard ? 'checkout' : 'softpay',
    operator: input.netInfo.label,
    network: input.netInfo.network,
    expectedAmount: input.amount,
    currency: input.currency,
    status: result.status,
    delivered: false,
    mode,
    createdAt: new Date().toISOString()
  };
  await saveOrdersLog({
    payments: [entry, ...(log.payments || [])].slice(0, MAX_STORED_ORDERS)
  });
}

function resolveErrorStatus(httpStatus) {
  const isClientErr =
    httpStatus >= HTTP_BAD_REQUEST && httpStatus < HTTP_SERVER_ERROR;
  return isClientErr ? httpStatus : HTTP_BAD_REQUEST;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }
  if (typeof req.body === 'string' && req.body.length > MAX_RAW_BODY_LEN) {
    return res.status(413).json({ error: 'Requête trop volumineuse.' });
  }
  if (!checkPayRate(req)) {
    return res.status(HTTP_TOO_MANY_REQUESTS).json({
      error: 'Trop de demandes de paiement rapprochées. Patientez quelques minutes.'
    });
  }
  const input = validatePayRequest(parseBody(req.body));
  if (input.error) {
    return res.status(HTTP_BAD_REQUEST).json({ error: input.error });
  }
  try {
    const sbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
    const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (sbUrl && sbKey) {
      const stateEntry = await getCoalescedStoreState({ url: sbUrl, key: sbKey }).catch(() => null);
      const activeHalt = getActiveSystemHalt(stateEntry?.payload);
      if (activeHalt) {
        return res.status(503).json({ error: activeHalt.reason, halted: true, until: activeHalt.until });
      }
    }
    const cfg = await resolveSasPay();
    if (!cfg.apiKey) {
      return res
        .status(503)
        .json({ error: 'Clé API SasPay non configurée sur le serveur.' });
    }
    const result = await dispatchSasPay(cfg, input);
    if (!result.ok) {
      if (sbUrl && sbKey) {
        enqueueCoalescedMutation({ url: sbUrl, key: sbKey }, (current) => {
          const base = current || {};
          const inc = {
            id: `INC-${Date.now()}`,
            actorType: 'acheteur',
            actor: `${input.firstName} ${input.lastName}`.trim(),
            phone: input.phone || '',
            amount: input.amount,
            currency: input.currency,
            operator: input.netInfo.label,
            reason: String(result.error || 'Paiement refusé par passerelle SasPay').slice(0, 220),
            resolved: false,
            createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
          };
          return { ...base, incidents: [inc, ...(base.incidents || [])].slice(0, 150) };
        }).catch(() => {});
      }
      return res
        .status(resolveErrorStatus(result.httpStatus))
        .json({ error: result.error });
    }
    await logNewOrder(result, input, cfg.mode);
    return res.status(200).json({
      paymentId: result.id,
      status: result.status,
      checkoutUrl: result.checkoutUrl || '',
      instructions: result.instructions || '',
      operatorLabel: input.netInfo.label,
      mode: cfg.mode
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Connexion impossible à SasPay. Réessayez.',
      code: err?.name || 'NETWORK_ERROR'
    });
  }
}
