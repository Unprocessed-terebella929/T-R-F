import { useState } from 'react';
import { COCKPIT_URL } from '../data/storeCatalog.js';

const GATE_CARD_CLS = [
  'rounded-2xl p-4 sm:p-5 bg-[#F4EFE4]/85',
  'border border-[#4E4634]/18 space-y-3'
].join(' ');
const KEY_INPUT_CLS = [
  'flex-1 min-w-0 px-3 py-2 min-h-[38px] rounded-xl',
  'border border-[#4E4634]/20 bg-white text-xs font-mono'
].join(' ');
const BTN_CLS = [
  'px-4 py-2 min-h-[38px] rounded-xl text-xs font-medium',
  'transition-opacity disabled:opacity-50'
].join(' ');
const STUDIO_KEY_STORAGE = 'trf_studio_hd_session_v1';

export function readStudioHdAccess() {
  try {
    return window.sessionStorage.getItem(STUDIO_KEY_STORAGE) === 'unlocked';
  } catch (err) {
    console.warn('Lecture session Studio ignorée', err);
    return false;
  }
}

function saveStudioHdAccess() {
  try {
    window.sessionStorage.setItem(STUDIO_KEY_STORAGE, 'unlocked');
  } catch (err) {
    console.warn('Sauvegarde session Studio ignorée', err);
  }
}

async function verifyStudioKey(code) {
  const resp = await fetch('/api/auth-gate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Clé d’abonnement non reconnue.');
  }
  return data;
}

function StudioKeyForm({ onUnlocked }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!code.trim() || busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await verifyStudioKey(code.trim());
      saveStudioHdAccess();
      setCode('');
      onUnlocked();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="password"
          value={code}
          disabled={busy}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Déjà abonné ? Saisissez votre clé Gestion"
          className={KEY_INPUT_CLS}
          required
        />
        <button
          type="submit"
          disabled={busy}
          className={`${BTN_CLS} btn-limewood shrink-0`}
        >
          {busy ? 'Vérification…' : 'Activer HD'}
        </button>
      </div>
      {error && (
        <p className="text-[11px] font-medium text-[#7A1F1F]">{error}</p>
      )}
    </form>
  );
}

export function StudioAccessGate({ contextLabel, onUnlocked }) {
  return (
    <div className={GATE_CARD_CLS}>
      <div className="space-y-1">
        <span className="embroidered-mark">
          ·⊹ PASS ATELIER HD · 9,50 USD / MOIS ⊹·
        </span>
        <h3 className="font-display text-xl text-[#1C1914]">
          {contextLabel || 'Importation 3D réservée aux abonnés'}
        </h3>
        <p className="text-xs text-[#665E4E] leading-relaxed">
          La visualisation 3D des pièces en vitrine est libre. Pour importer vos
          propres photos en modélisation 3D (1 photo ou Multi-Angles 360° HD,
          textures 1 536 px et 3 lumières PBR), activez votre Pass Atelier.
        </p>
      </div>

      <StudioKeyForm onUnlocked={onUnlocked} />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-[#665E4E]">
          Mobile Money RDC (M-Pesa, Orange, Airtel) via SasPay
        </span>
        <a
          href={COCKPIT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BTN_CLS} btn-vintage-ghost inline-flex items-center`}
        >
          Obtenir mon Pass (9,50 $) ↗
        </a>
      </div>
    </div>
  );
}
