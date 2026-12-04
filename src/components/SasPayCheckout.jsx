import { useEffect, useRef, useState } from 'react';
import {
  SASPAY_OPERATORS,
  initiateSasPayPayment,
  verifySasPayStatus
} from '../security/saspayClient.js';

const INPUT_CLS = [
  'w-full min-w-0 px-3 py-2.5 min-h-[40px]',
  'rounded-xl border border-[#4E4634]/20 text-xs bg-white'
].join(' ');
const CURRENCY_CLS = [
  'shrink-0 px-2.5 py-2.5 min-h-[40px]',
  'rounded-xl border border-[#4E4634]/20 text-xs bg-white font-bold'
].join(' ');
const OP_BTN_CLS = [
  'py-2 px-1.5 min-h-[38px] rounded-xl',
  'text-[10.5px] font-medium truncate'
].join(' ');
const LABEL_CLS = [
  'text-[10px] font-bold uppercase tracking-[0.16em]',
  'text-[#4E4634] text-center'
].join(' ');
const PAY_BTN_CLS = [
  'w-full py-2.5 min-h-[42px] rounded-xl text-xs',
  'font-medium btn-limewood disabled:opacity-50'
].join(' ');

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `trf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function SasPayCheckout({ total, onSuccessOrder }) {
  const [currency, setCurrency] = useState('USD');
  const [operator, setOperator] = useState('mpesa');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [busy, setBusy] = useState(false);
  const pollTimer = useRef(null);

  const operators = SASPAY_OPERATORS[currency] || SASPAY_OPERATORS.USD;
  const isCard = operator === 'card';

  const stopPolling = () => {
    if (pollTimer.current) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const handleCurrencyChange = (nextCurr) => {
    setCurrency(nextCurr);
    const list = SASPAY_OPERATORS[nextCurr] || SASPAY_OPERATORS.USD;
    if (!list.some((o) => o.id === operator)) {
      setOperator(list[0].id);
    }
  };

  const verifyOnce = async (id, opLabel) => {
    try {
      const res = await verifySasPayStatus(id);
      if (res.verified === true && res.status === 'SUCCESS') {
        stopPolling();
        setBusy(false);
        setErrorMsg('');
        setCheckoutUrl('');
        setStatusMsg('Paiement confirmé par SasPay. Commande validée ✓');
        onSuccessOrder({
          paymentMethod: `SasPay · ${opLabel}`,
          depositId: id
        });
        return true;
      }
      if (res.status === 'FAILED' || res.status === 'CANCELLED') {
        stopPolling();
        setBusy(false);
        setStatusMsg('');
        setErrorMsg(
          'Paiement non validé ou annulé. Aucune commande n’a été confirmée.'
        );
        return true;
      }
      setStatusMsg(
        'En attente de confirmation sur votre téléphone (code PIN Mobile Money)…'
      );
      return false;
    } catch {
      return false;
    }
  };

  const handlePay = async (event) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    stopPolling();
    setBusy(true);
    setErrorMsg('');
    setCheckoutUrl('');
    setPaymentId('');
    setStatusMsg('Connexion sécurisée vers SasPay…');

    try {
      const res = await initiateSasPayPayment({
        operator,
        phone,
        amount: total,
        currency,
        email,
        idempotencyKey: makeIdempotencyKey()
      });

      setPaymentId(res.paymentId);
      if (res.checkoutUrl) {
        setCheckoutUrl(res.checkoutUrl);
        setStatusMsg(
          'Finalisez le paiement sur la page sécurisée SasPay. La commande se validera automatiquement dès confirmation.'
        );
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else {
        setStatusMsg(
          res.instructions ||
            'Demande envoyée sur votre téléphone. Saisissez votre code PIN Mobile Money pour confirmer.'
        );
      }

      let attempts = 0;
      pollTimer.current = window.setInterval(async () => {
        attempts += 1;
        const done = await verifyOnce(
          res.paymentId,
          res.operatorLabel || operator.toUpperCase()
        );
        if (!done && attempts >= 36) {
          stopPolling();
          setBusy(false);
          setStatusMsg('');
          setErrorMsg(
            'Délai d’attente écoulé sans confirmation. Si vous venez de valider votre PIN, cliquez sur « Vérifier ».'
          );
        }
      }, 3000);
    } catch (err) {
      setBusy(false);
      setStatusMsg('');
      setErrorMsg(err.message);
    }
  };

  return (
    <form
      onSubmit={handlePay}
      className="space-y-2.5 pt-3 border-t border-[#4E4634]/15"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="embroidered-mark shrink-0">·⊹</span>
        <span className={LABEL_CLS}>Paiement Sécurisé SasPay (RDC)</span>
        <span className="embroidered-mark shrink-0">⊹·</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {operators.map((op) => {
          const cls = operator === op.id ? 'btn-limewood' : 'btn-vintage-ghost';
          return (
            <button
              key={op.id}
              type="button"
              disabled={busy}
              onClick={() => setOperator(op.id)}
              className={`${OP_BTN_CLS} ${cls}`}
            >
              {op.label}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 min-w-0">
        {!isCard ? (
          <input
            type="tel"
            value={phone}
            disabled={busy}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812345678 ou +243..."
            className={INPUT_CLS}
            required
          />
        ) : (
          <input
            type="email"
            value={email}
            disabled={busy}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Votre e-mail pour le reçu carte"
            className={INPUT_CLS}
            required
          />
        )}
        <select
          value={currency}
          disabled={busy}
          onChange={(e) => handleCurrencyChange(e.target.value)}
          aria-label="Devise"
          className={CURRENCY_CLS}
        >
          <option value="USD">USD</option>
          <option value="CDF">CDF</option>
        </select>
      </div>

      <button type="submit" disabled={busy} className={PAY_BTN_CLS}>
        {busy
          ? 'Confirmation SasPay en cours…'
          : `Payer ${total} ${currency} via SasPay`}
      </button>

      {checkoutUrl && (
        <a
          href={checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full text-center py-2 rounded-xl text-xs font-bold btn-vintage-ghost"
        >
          Ouvrir la page de paiement SasPay ↗
        </a>
      )}

      {paymentId && !busy && (
        <button
          type="button"
          onClick={() => verifyOnce(paymentId, operator.toUpperCase())}
          className="w-full py-2 min-h-[36px] rounded-xl text-xs font-medium btn-vintage-ghost"
        >
          Vérifier le paiement maintenant
        </button>
      )}

      {busy && paymentId && (
        <button
          type="button"
          onClick={() => {
            stopPolling();
            setBusy(false);
            setStatusMsg('');
            setErrorMsg('Attente interrompue. Aucune commande n’a été validée.');
          }}
          className="w-full py-1.5 rounded-xl text-[11px] text-[#665E4E] hover:text-[#1C1914]"
        >
          Annuler l’attente
        </button>
      )}

      {statusMsg && (
        <p className="text-[11px] text-center font-medium text-[#1C1914] bg-[#F4EFE4] p-2.5 rounded-xl border border-[#4E4634]/15 leading-relaxed">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-[11px] text-center font-medium text-[#7A1F1F] bg-[#FAF0EE] p-2.5 rounded-xl border border-[#7A1F1F]/20 leading-relaxed">
          {errorMsg}
        </p>
      )}
    </form>
  );
}
