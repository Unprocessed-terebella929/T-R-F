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

export async function initiateSasPayPayment({
  operator,
  phone,
  amount,
  currency,
  email,
  name,
  description,
  idempotencyKey
}) {
  const response = await fetch('/api/saspay-pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      operator,
      phone,
      amount,
      currency,
      email,
      name,
      description,
      idempotencyKey
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Échec de la demande SasPay.');
  }
  return data;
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
