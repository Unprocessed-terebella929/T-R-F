import { useEffect, useRef, useState } from 'react';
import {
  SASPAY_OPERATORS,
  initiateSasPayPayment,
  toTrustedSasPayUrl,
  verifySasPayStatus
} from '../security/saspayClient.js';

const BUYER_PROFILE_KEY = 'trf_buyer_profile_v1';
const USSD_WAIT_MSG = [
  'En attente sur votre téléphone : l’invite USSD peut indiquer le',
  'partenaire agréé RDC (Kerry Payments / SasPay) qui achemine le',
  'paiement vers Ta référence. Saisissez votre code PIN.'
].join(' ');
const USSD_SENT_MSG = [
  'Demande envoyée sur votre téléphone. L’invite Mobile Money peut',
  'afficher le partenaire agréé RDC (Kerry Payments / SasPay) pour',
  'Ta référence. Saisissez votre code PIN.'
].join(' ');
const CHECKOUT_OPEN_MSG = [
  'Cliquez sur « Ouvrir la page de paiement SasPay » ci-dessous pour',
  'finaliser le règlement sécurisé. Validation automatique dès paiement.'
].join(' ');
const TIMEOUT_MSG = [
  'Délai d’attente écoulé sans confirmation. Si vous venez de',
  'valider votre PIN, cliquez sur « Vérifier ».'
].join(' ');

const INPUT_CLS =
  'w-full min-w-0 px-3 py-2.5 min-h-[40px] rounded-xl border border-[#4E4634]/20 text-xs bg-white';
const CURRENCY_CLS = [
  'shrink-0 px-2.5 py-2.5 min-h-[40px]',
  'rounded-xl border border-[#4E4634]/20 text-xs bg-white font-bold'
].join(' ');
const OP_BTN_CLS = 'py-2 px-1.5 min-h-[38px] rounded-xl text-[10.5px] font-medium truncate';
const LABEL_CLS = 'text-[10px] font-bold uppercase tracking-[0.16em] text-[#4E4634] text-center';
const PAY_BTN_CLS =
  'w-full py-2.5 min-h-[42px] rounded-xl text-xs font-medium btn-limewood disabled:opacity-50';
const STATUS_CLS = [
  'text-[11px] text-center font-medium text-[#1C1914]',
  'bg-[#F4EFE4] p-2.5 rounded-xl border border-[#4E4634]/15 leading-relaxed'
].join(' ');
const ERROR_CLS = [
  'text-[11px] text-center font-medium text-[#7A1F1F]',
  'bg-[#FAF0EE] p-2.5 rounded-xl border border-[#7A1F1F]/20 leading-relaxed'
].join(' ');

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  const buf = new Uint8Array(8);
  globalThis.crypto.getRandomValues(buf);
  const hex = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  return `trf-${Date.now()}-${hex}`;
}

function readBuyerProfile() {
  try {
    const raw = window.localStorage.getItem(BUYER_PROFILE_KEY) || '{}';
    const parsed = JSON.parse(raw);
    return {
      name: String(parsed?.name || ''),
      email: String(parsed?.email || ''),
      phone: String(parsed?.phone || '')
    };
  } catch {
    return { name: '', email: '', phone: '' };
  }
}

function saveBuyerProfile(buyerName, email, phone) {
  try {
    const payload = JSON.stringify({
      name: buyerName.trim(),
      email: email.trim(),
      phone: phone.trim()
    });
    window.localStorage.setItem(BUYER_PROFILE_KEY, payload);
  } catch (err) {
    console.warn('Profil acheteur non mémorisé', err);
  }
}

function buildOrderDescription(items = []) {
  const titles = items.map((item) => String(item?.title || '').trim()).filter(Boolean);
  if (!titles.length) {
    return 'Commande Ta référence';
  }
  const suffix = titles.length > 2 ? '…' : '';
  const summary =
    titles.length === 1
      ? titles[0]
      : `${titles.length} articles : ${titles.slice(0, 2).join(', ')}${suffix}`;
  return `${summary} — Ta référence`.slice(0, 120);
}

function OperatorSelector({ operators, operator, busy, onSelect }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
      {operators.map((op) => {
        const cls = operator === op.id ? 'btn-limewood' : 'btn-vintage-ghost';
        return (
          <button
            key={op.id}
            type="button"
            disabled={busy}
            onClick={() => onSelect(op.id)}
            className={`${OP_BTN_CLS} ${cls}`}
          >
            {op.label}
          </button>
        );
      })}
    </div>
  );
}

function BuyerFields({ buyerName, email, busy, onNameChange, onEmailChange }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
      <input
        type="text"
        value={buyerName}
        disabled={busy}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="Votre nom complet"
        className={INPUT_CLS}
        required
      />
      <input
        type="email"
        value={email}
        disabled={busy}
        onChange={(e) => onEmailChange(e.target.value)}
        placeholder="Votre e-mail (reçu)"
        className={INPUT_CLS}
        required
      />
    </div>
  );
}

function PhoneCurrencyRow({ isCard, phone, currency, busy, onPhone, onCurr }) {
  const placeholder = isCard
    ? 'Téléphone de contact (optionnel)'
    : 'Numéro Mobile Money (0812345678)';
  return (
    <div className="flex gap-2 min-w-0">
      <input
        type="tel"
        value={phone}
        disabled={busy}
        onChange={(e) => onPhone(e.target.value)}
        placeholder={placeholder}
        className={INPUT_CLS}
        required={!isCard}
      />
      <select
        value={currency}
        disabled={busy}
        onChange={(e) => onCurr(e.target.value)}
        aria-label="Devise"
        className={CURRENCY_CLS}
      >
        <option value="USD">USD</option>
        <option value="CDF">CDF</option>
      </select>
    </div>
  );
}

function CheckoutActionLinks({ checkoutUrl, paymentId, busy, onVerify, onCancel }) {
  return (
    <>
      {checkoutUrl && (
        <a
          href={checkoutUrl}
          target="_blank" rel="noopener noreferrer"
          className="block w-full text-center py-2 rounded-xl text-xs font-bold btn-vintage-ghost"
        >
          Ouvrir la page de paiement SasPay ↗
        </a>
      )}
      {paymentId && !busy && (
        <button
          type="button"
          onClick={onVerify}
          className="w-full py-2 min-h-[36px] rounded-xl text-xs font-medium btn-vintage-ghost"
        >
          Vérifier le paiement maintenant
        </button>
      )}
      {busy && paymentId && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full py-1.5 rounded-xl text-[11px] text-[#665E4E] hover:text-[#1C1914]"
        >
          Annuler l’attente
        </button>
      )}
    </>
  );
}

function StatusBanner({ statusMsg, errorMsg }) {
  return (
    <>
      {statusMsg && <p className={STATUS_CLS}>{statusMsg}</p>}
      {errorMsg && <p className={ERROR_CLS}>{errorMsg}</p>}
    </>
  );
}

async function checkVerificationStatus({ id, opLabel, stopPolling, status, onSuccessOrder }) {
  try {
    const res = await verifySasPayStatus(id);
    if (Boolean(res.verified) && res.status === 'SUCCESS') {
      stopPolling();
      status.finishSuccess('Paiement confirmé par SasPay. Commande validée ✓');
      onSuccessOrder({ paymentMethod: `SasPay · ${opLabel}`, depositId: id });
      return true;
    }
    if (res.status === 'FAILED' || res.status === 'CANCELLED') {
      stopPolling();
      status.finishError('Paiement non validé ou annulé. Aucune commande n’a été confirmée.');
      return true;
    }
    status.setStatusMsg(USSD_WAIT_MSG);
    return false;
  } catch {
    return false;
  }
}

function usePollingController(status, onSuccessOrder) {
  const pollTimer = useRef(null);
  const stopPolling = () => {
    if (pollTimer.current) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  };
  useEffect(() => () => stopPolling(), []);

  const verifyOnce = (id, opLabel) =>
    checkVerificationStatus({ id, opLabel, stopPolling, status, onSuccessOrder });

  const startPoll = (id, opLabel) => {
    let attempts = 0;
    pollTimer.current = window.setInterval(async () => {
      attempts += 1;
      const done = await verifyOnce(id, opLabel);
      if (!done && attempts >= 36) {
        stopPolling();
        status.finishError(TIMEOUT_MSG);
      }
    }, 3000);
  };

  return { stopPolling, verifyOnce, startPoll };
}

function useCheckoutFields() {
  const profile = readBuyerProfile();
  const [currency, setCurrency] = useState('USD');
  const [operator, setOperator] = useState('mpesa');
  const [buyerName, setBuyerName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);

  const handleCurrencyChange = (nextCurr) => {
    setCurrency(nextCurr);
    const list = SASPAY_OPERATORS[nextCurr] || SASPAY_OPERATORS.USD;
    if (!list.some((o) => o.id === operator)) {
      setOperator(list[0].id);
    }
  };

  return {
    currency,
    operator,
    setOperator,
    buyerName,
    setBuyerName,
    phone,
    setPhone,
    email,
    setEmail,
    handleCurrencyChange
  };
}

function useCheckoutStatus() {
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [busy, setBusy] = useState(false);

  const resetForPay = () => {
    setBusy(true);
    setErrorMsg('');
    setCheckoutUrl('');
    setPaymentId('');
    setStatusMsg('Connexion sécurisée vers SasPay…');
  };
  const finishSuccess = (msg) => {
    setBusy(false);
    setErrorMsg('');
    setCheckoutUrl('');
    setStatusMsg(msg);
  };
  const finishError = (msg) => {
    setBusy(false);
    setStatusMsg('');
    setErrorMsg(msg);
  };

  return {
    statusMsg,
    errorMsg,
    checkoutUrl,
    paymentId,
    busy,
    setStatusMsg,
    setCheckoutUrl,
    setPaymentId,
    resetForPay,
    finishSuccess,
    finishError
  };
}

function SasPayInputsSection({ fields, busy }) {
  const operators = SASPAY_OPERATORS[fields.currency] || SASPAY_OPERATORS.USD;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="embroidered-mark shrink-0">·⊹</span>
        <span className={LABEL_CLS}>Paiement Sécurisé SasPay (RDC)</span>
        <span className="embroidered-mark shrink-0">⊹·</span>
      </div>
      <OperatorSelector
        operators={operators}
        operator={fields.operator}
        busy={busy}
        onSelect={fields.setOperator}
      />
      <BuyerFields
        buyerName={fields.buyerName}
        email={fields.email}
        busy={busy}
        onNameChange={fields.setBuyerName}
        onEmailChange={fields.setEmail}
      />
      <PhoneCurrencyRow
        isCard={fields.operator === 'card'}
        phone={fields.phone}
        currency={fields.currency}
        busy={busy}
        onPhone={fields.setPhone}
        onCurr={fields.handleCurrencyChange}
      />
    </>
  );
}

function SasPayFormView({ total, fields, status, polling, onSubmit }) {
  const submitLabel = status.busy
    ? 'Confirmation SasPay en cours…'
    : `Payer ${total} ${fields.currency} via SasPay`;
  return (
    <form onSubmit={onSubmit} className="space-y-2.5 pt-3 border-t border-[#4E4634]/15">
      <SasPayInputsSection fields={fields} busy={status.busy} />
      <button type="submit" disabled={status.busy} className={PAY_BTN_CLS}>
        {submitLabel}
      </button>
      <p className="text-[10px] text-[#665E4E] text-center leading-relaxed">
        Passerelle sécurisée SasPay · En RDC, l’invite Mobile Money affiche le
        partenaire agréé <strong>Kerry Payments</strong> qui achemine vos fonds
        vers <strong>Ta référence</strong>.
      </p>
      <CheckoutActionLinks
        checkoutUrl={status.checkoutUrl}
        paymentId={status.paymentId}
        busy={status.busy}
        onVerify={() => polling.verifyOnce(status.paymentId, fields.operator.toUpperCase())}
        onCancel={() => {
          polling.stopPolling();
          status.finishError('Attente interrompue. Aucune commande n’a été validée.');
        }}
      />
      <StatusBanner statusMsg={status.statusMsg} errorMsg={status.errorMsg} />
    </form>
  );
}

async function submitSasPayRequest({ fields, total, items, status, polling }) {
  saveBuyerProfile(fields.buyerName, fields.email, fields.phone);
  const res = await initiateSasPayPayment({
    operator: fields.operator,
    phone: fields.phone,
    amount: total,
    currency: fields.currency,
    email: fields.email.trim(),
    name: fields.buyerName.trim(),
    description: buildOrderDescription(items),
    idempotencyKey: makeIdempotencyKey()
  });
  status.setPaymentId(res.paymentId);
  const safeCheckoutUrl = toTrustedSasPayUrl(res.checkoutUrl);
  if (safeCheckoutUrl) {
    status.setCheckoutUrl(safeCheckoutUrl);
    status.setStatusMsg(CHECKOUT_OPEN_MSG);
  } else {
    status.setStatusMsg(res.instructions || USSD_SENT_MSG);
  }
  polling.startPoll(res.paymentId, res.operatorLabel || fields.operator.toUpperCase());
}

export function SasPayCheckout({ total, items = [], onSuccessOrder }) {
  const fields = useCheckoutFields();
  const status = useCheckoutStatus();
  const polling = usePollingController(status, onSuccessOrder);

  const handlePay = async (event) => {
    event.preventDefault();
    if (status.busy) {
      return;
    }
    polling.stopPolling();
    status.resetForPay();
    try {
      await submitSasPayRequest({ fields, total, items, status, polling });
    } catch (err) {
      status.finishError(err.message);
    }
  };

  return (
    <SasPayFormView
      total={total}
      fields={fields}
      status={status}
      polling={polling}
      onSubmit={handlePay}
    />
  );
}
