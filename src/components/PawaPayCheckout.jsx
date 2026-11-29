import { useEffect, useRef, useState } from 'react';
import {
  MOBILE_OPERATORS,
  checkPawaPayStatus,
  initiatePawaPayDeposit
} from '../security/pawapayClient.js';

const PHONE_INPUT_CLS = [
  'flex-1 min-w-0 px-3 py-2.5 min-h-[42px]',
  'rounded-xl border border-[#4E4634]/25 text-xs bg-white'
].join(' ');
const CURRENCY_CLS = [
  'shrink-0 px-2.5 py-2.5 min-h-[42px]',
  'rounded-xl border border-[#4E4634]/25 text-xs bg-white font-bold'
].join(' ');
const OP_BTN_CLS = [
  'py-2.5 px-1.5 min-h-[40px] rounded-xl',
  'text-[11px] font-medium truncate'
].join(' ');
const LABEL_CLS = [
  'text-[10px] font-bold uppercase tracking-[0.16em]',
  'text-[#4E4634] text-center'
].join(' ');
const PAY_BTN_CLS = [
  'w-full py-2.5 min-h-[42px] rounded-xl text-xs',
  'font-medium btn-limewood disabled:opacity-50'
].join(' ');

function OperatorSelector({ operator, onSelect, disabled }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {MOBILE_OPERATORS.map((op) => {
        const cls = operator === op.id ? 'btn-limewood' : 'btn-vintage-ghost';
        return (
          <button
            key={op.id}
            type="button"
            disabled={disabled}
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

function PhoneCurrencyRow({ phone, onPhone, currency, onCurrency, disabled }) {
  return (
    <div className="flex gap-2 min-w-0">
      <input
        type="tel"
        value={phone}
        disabled={disabled}
        onChange={(e) => onPhone(e.target.value)}
        placeholder="0812345678 ou 243..."
        className={PHONE_INPUT_CLS}
        required
      />
      <select
        value={currency}
        disabled={disabled}
        onChange={(e) => onCurrency(e.target.value)}
        aria-label="Devise"
        className={CURRENCY_CLS}
      >
        <option value="USD">USD</option>
        <option value="CDF">CDF</option>
      </select>
    </div>
  );
}

export function PawaPayCheckout({ total, onSuccessOrder }) {
  const [operator, setOperator] = useState('mpesa');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [statusMsg, setStatusMsg] = useState('');
  const [apiMode, setApiMode] = useState('');
  const [depositId, setDepositId] = useState('');
  const [busy, setBusy] = useState(false);
  const pollTimer = useRef(null);

  const stopPolling = () => {
    if (pollTimer.current) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const verifyOnce = async (id, currentOp, currentMode) => {
    try {
      const res = await checkPawaPayStatus(id);
      if (res.status === 'COMPLETED') {
        stopPolling();
        setBusy(false);
        setStatusMsg('Paiement confirmé par pawaPay. Commande validée ✓');
        onSuccessOrder({
          paymentMethod: `pawaPay (${currentOp.toUpperCase()})`,
          depositId: id
        });
        return true;
      }
      if (res.status === 'FAILED' || res.status === 'REJECTED') {
        stopPolling();
        setBusy(false);
        setStatusMsg(
          `Paiement refusé : ${res.failureReason || 'Opération annulée sur le mobile.'}`
        );
        return true;
      }
      const modeHint =
        (res.mode || currentMode) === 'sandbox'
          ? 'Validation automatique pawaPay Sandbox en cours...'
          : 'En attente de votre code PIN Mobile Money sur votre téléphone...';
      setStatusMsg(`${modeHint} (${res.status})`);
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
    setDepositId('');
    setStatusMsg('Initialisation sécurisée auprès de pawaPay...');
    try {
      const res = await initiatePawaPayDeposit({
        operator,
        phone,
        amount: total,
        currency
      });
      setDepositId(res.depositId);
      setApiMode(res.mode || '');
      const initialHint =
        res.mode === 'sandbox'
          ? 'Clé pawaPay Sandbox détectée : confirmation automatique en cours (aucun Push GSM réel n’est envoyé sur la SIM en mode test)...'
          : 'Push USSD envoyé sur votre téléphone. Saisissez votre code PIN Mobile Money...';
      setStatusMsg(initialHint);

      let attempts = 0;
      pollTimer.current = window.setInterval(async () => {
        attempts += 1;
        const done = await verifyOnce(res.depositId, operator, res.mode);
        if (!done && attempts >= 24) {
          stopPolling();
          setBusy(false);
          setStatusMsg(
            'Délai d’attente écoulé. Cliquez sur « Vérifier maintenant » si vous avez validé votre PIN.'
          );
        }
      }, 2200);
    } catch (err) {
      setBusy(false);
      setStatusMsg(err.message);
    }
  };

  const handleManualVerify = async () => {
    if (!depositId) {
      return;
    }
    setBusy(true);
    await verifyOnce(depositId, operator, apiMode);
    setBusy(false);
  };

  return (
    <form
      onSubmit={handlePay}
      className="space-y-3 pt-3 border-t border-[#4E4634]/15"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="embroidered-mark shrink-0">·⊹</span>
        <span className={LABEL_CLS}>Mobile Money RDC (pawaPay)</span>
        <span className="embroidered-mark shrink-0">⊹·</span>
      </div>
      <OperatorSelector
        operator={operator}
        onSelect={setOperator}
        disabled={busy}
      />
      <PhoneCurrencyRow
        phone={phone}
        onPhone={setPhone}
        currency={currency}
        onCurrency={setCurrency}
        disabled={busy}
      />
      <button type="submit" disabled={busy} className={PAY_BTN_CLS}>
        {busy
          ? 'Synchronisation pawaPay en direct...'
          : `Payer ${total} ${currency} via pawaPay`}
      </button>
      {depositId && !busy && (
        <button
          type="button"
          onClick={handleManualVerify}
          className="w-full py-2 min-h-[38px] rounded-xl text-xs font-medium btn-vintage-ghost"
        >
          Vérifier maintenant ({depositId.slice(0, 8)}...)
        </button>
      )}
      {statusMsg && (
        <p className="text-[11px] text-center font-medium text-[#1C1914] bg-[#F4EFE4] p-2.5 rounded-xl border border-[#4E4634]/15 leading-relaxed">
          {statusMsg}
        </p>
      )}
    </form>
  );
}
