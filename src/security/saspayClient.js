export const SASPAY_OPERATORS = {
  USD: [
    { id: 'mpesa', label: 'M-Pesa' },
    { id: 'orange', label: 'Orange Money' },
    { id: 'airtel', label: 'Airtel Money' },
    { id: 'card', label: 'Carte Visa/MC' }
  ],
  CDF: [
    { id: 'mpesa', label: 'M-Pesa' },
    { id: 'orange', label: 'Orange Money' },
    { id: 'airtel', label: 'Airtel Money' },
    { id: 'afrimoney', label: 'Afrimoney' }
  ]
};

const TRUSTED_SASPAY_ORIGINS = {
  'saspay.me': 'https://saspay.me',
  'app.saspay.me': 'https://app.saspay.me',
  'pay.saspay.me': 'https://pay.saspay.me',
  'checkout.saspay.me': 'https://checkout.saspay.me',
  'sandbox.saspay.me': 'https://sandbox.saspay.me'
};
const SAFE_PATH_RE = /^\/[a-zA-Z0-9/_.-]*$/;

export function toTrustedSasPayUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return '';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return '';
    }
    const safeOrigin = TRUSTED_SASPAY_ORIGINS[parsed.hostname.toLowerCase()];
    if (!safeOrigin || !SAFE_PATH_RE.test(parsed.pathname)) {
      return '';
    }
    return `${safeOrigin}${parsed.pathname}${parsed.search}`;
  } catch {
    return '';
  }
}

export async function initiateSasPayPayment(payload) {
  const response = await fetch('/api/saspay-pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Échec de la demande SasPay.');
  }
  return {
    ...data,
    checkoutUrl: toTrustedSasPayUrl(data.checkoutUrl)
  };
}

export async function verifySasPayStatus(paymentId) {
  const url = `/api/saspay-verify?paymentId=${encodeURIComponent(paymentId)}`;
  const response = await fetch(url, { method: 'GET', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Vérification SasPay impossible.');
  }
  return data;
}
