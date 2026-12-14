import { useState } from 'react';
import { sanitizeText } from '../security/vaultCore.js';
import { LockIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';

const SUB_VOTER_SESSION_KEY = 'trf_voter_member_v1';
const TOPICS = ['Nouvelle pièce', 'Qualité & Service', 'Orientation'];

const FIELD_CLS = [
  'w-full px-3.5 py-2.5 rounded-xl border border-[#4E4634]/20',
  'bg-white text-xs focus:outline-none focus:border-[#4E4634]'
].join(' ');

function readVoterSession() {
  try {
    const raw = window.sessionStorage.getItem(SUB_VOTER_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveVoterSession(member) {
  try {
    window.sessionStorage.setItem(
      SUB_VOTER_SESSION_KEY,
      JSON.stringify(member)
    );
  } catch {
    // ignore storage limits
  }
}

function SubscriberUnlockBar({ onUnlocked }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const resp = await fetch('/api/auth-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || 'Clé d’abonné requise.');
      }
      const member = {
        subscriber: data.subscriber || 'Abonné',
        voterId: data.voterId || `v-${Date.now()}`
      };
      saveVoterSession(member);
      setCode('');
      onUnlocked(member);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleVerify}
      className="archival-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-[#1C1914]">
        <LockIcon className="w-3.5 h-3.5 text-[#4E4634]" />
        <span>Votes &amp; propositions réservés aux abonnés</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="password"
          value={code}
          disabled={busy}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Votre clé d’abonné (TRF-PRIV-...)"
          className={`${FIELD_CLS} font-mono flex-1`}
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-medium btn-limewood shrink-0"
        >
          {busy ? 'Vérification…' : 'Activer mon vote'}
        </button>
      </div>
      {error && <p className="text-[11px] text-[#7A1F1F]">{error}</p>}
    </form>
  );
}

function ProposalComposer({ member, onAddProposal }) {
  const [topic, setTopic] = useState(TOPICS[0]);
  const [proposal, setProposal] = useState('');
  const [sent, setSent] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = sanitizeText(proposal, 220);
    if (clean.length < 6) return;
    const iso = new Date().toISOString();
    onAddProposal({
      id: `PROP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: member.subscriber,
      note: clean,
      message: clean,
      aspect: topic,
      votes: 1,
      voters: [member.voterId],
      decision: 'ouvert',
      stars: 5,
      ink: '#1C1914',
      date: iso.slice(0, 10),
      createdAt: iso
    });
    setProposal('');
    setSent('Proposition transmise à la Direction Générale.');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="archival-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#1C1914]">{member.subscriber}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#4E4634]">
          Droit de vote actif ✓
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTopic(t)}
            className={`px-3 py-1 rounded-full text-[11px] font-medium ${
              topic === t ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <textarea
        rows={3}
        value={proposal}
        onChange={(e) => {
          setProposal(e.target.value);
          if (sent) setSent('');
        }}
        placeholder="Soumettre une proposition à la Direction Générale..."
        className={FIELD_CLS}
        required
      />

      {sent && <p className="text-[11px] text-[#4E4634]">{sent}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          className="px-5 py-2 min-h-[38px] rounded-full text-xs font-medium btn-limewood"
        >
          Soumettre au vote
        </button>
      </div>
    </form>
  );
}

export function SignaturesView({ signatures, onAddSignature, onVoteSignature }) {
  const [member, setMember] = useState(() => readVoterSession());

  const ordered = [...signatures].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      (Number(b.votes) || 1) - (Number(a.votes) || 1)
  );

  return (
    <section className="max-w-3xl mx-auto space-y-4">
      <Reveal>
        {member ? (
          <ProposalComposer member={member} onAddProposal={onAddSignature} />
        ) : (
          <SubscriberUnlockBar onUnlocked={setMember} />
        )}
      </Reveal>

      <Reveal delay={60}>
        <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-[#1C1914]">
              Propositions &amp; Suffrages ({ordered.length})
            </h2>
          </div>

          {ordered.length === 0 ? (
            <p className="text-xs text-[#665E4E] py-6 text-center">
              Aucune proposition en cours.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ordered.map((item) => {
                const text = item.note || item.message || '';
                const count = Math.max(1, Number(item.votes) || 1);
                const voters = Array.isArray(item.voters) ? item.voters : [];
                const alreadyVoted = Boolean(
                  member && voters.includes(member.voterId)
                );
                const retained = item.decision === 'retenu' || item.pinned;

                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-[#F4EFE4]/85 border border-[#4E4634]/12 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#665E4E]">
                        <span className="font-bold uppercase tracking-wider text-[#4E4634]">
                          {item.aspect || 'Proposition'}
                        </span>
                        {retained && (
                          <span className="px-2 py-0.5 rounded-full bg-[#4E4634] text-[#FAF7F0] font-medium">
                            Retenue DG ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#1C1914] break-words leading-relaxed">
                        {text}
                      </p>
                      <p className="text-[10px] text-[#665E4E]">
                        {item.author || 'Abonné'}
                        {item.date ? ` · ${item.date}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!member || alreadyVoted}
                      onClick={() =>
                        member && onVoteSignature?.(item.id, member.voterId)
                      }
                      className={`shrink-0 px-3.5 py-2 min-h-[38px] rounded-full text-xs font-bold transition-all ${
                        alreadyVoted
                          ? 'bg-[#4E4634] text-[#FAF7F0]'
                          : member
                            ? 'btn-vintage-ghost hover:border-[#4E4634]'
                            : 'bg-[#EAE2D2]/80 text-[#665E4E] cursor-not-allowed'
                      }`}
                    >
                      ▲ {count}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
