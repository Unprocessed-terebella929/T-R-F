import { useState } from 'react';
import { SIGNATURE_KINDS } from '../data/storeCatalog.js';
import { isEditorialAlignedNote, sanitizeText } from '../security/vaultCore.js';
import { FeatherIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';

const FIELD_CLS = [
  'w-full px-3.5 py-2.5 rounded-xl border border-[#4E4634]/20',
  'bg-white text-xs focus:outline-none focus:border-[#4E4634]'
].join(' ');

const KIND_LABELS = {
  dedicace: 'Dédicace',
  signature: 'Signature',
  interpellation: 'Interpellation'
};

export function SignaturesView({
  products = [],
  signatures = [],
  isHalted = false,
  onAddSignature
}) {
  const [kind, setKind] = useState('dedicace');
  const [author, setAuthor] = useState('');
  const [productId, setProductId] = useState('');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState('');

  // Afficher côté vitrine publique les dédicaces/signatures/interpellations publiques (pas les propositions internes fournisseurs)
  const publicSignatures = signatures.filter(
    (s) => s.source !== 'gestion' && s.kind !== 'proposition'
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isHalted) {
      setFeedback('L’envoi est temporairement suspendu pendant la pause du site.');
      return;
    }
    const cleanAuthor = sanitizeText(author, 40);
    const cleanNote = sanitizeText(note, 260);
    if (!cleanAuthor || !cleanNote) {
      setFeedback('Veuillez renseigner votre nom et votre message.');
      return;
    }
    const check = isEditorialAlignedNote(cleanNote, 5);
    if (!check.ok) {
      setFeedback(check.reason);
      return;
    }
    const targetProd = products.find((p) => p.id === productId) || null;
    const iso = new Date().toISOString();
    const kindLabel = KIND_LABELS[kind] || 'Signature';
    onAddSignature({
      id: `SIG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      source: 'vitrine',
      author: cleanAuthor,
      note: cleanNote,
      message: cleanNote,
      productId: targetProd?.id || '',
      productTitle: targetProd?.title || '',
      aspect: targetProd ? `${kindLabel} · ${targetProd.title}` : kindLabel,
      stars: 5,
      ink: '#1C1914',
      date: iso.slice(0, 10),
      createdAt: iso
    });
    setAuthor('');
    setNote('');
    setFeedback(`${kindLabel} transmise immédiatement.`);
  };

  const ordered = [...publicSignatures].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
  );

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Reveal>
        <form
          onSubmit={handleSubmit}
          className="archival-card rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#4E4634]">
              <FeatherIcon className="w-4 h-4" />
              <span>Dédicace, Signature ou Interpellation</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl text-[#1C1914] mt-1">
              Laisser votre trace
            </h1>
          </div>

          <div
            role="group"
            aria-label="Nature du message"
            className="flex flex-wrap items-center gap-1.5"
          >
            {SIGNATURE_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id)}
                className={`px-3 py-1.5 min-h-[32px] rounded-full text-xs font-medium transition-colors ${
                  kind === k.id ? 'btn-limewood' : 'btn-vintage-ghost'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={author}
            disabled={isHalted}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Votre nom ou signature"
            className={FIELD_CLS}
            required
          />

          {products.length > 0 && (
            <select
              value={productId}
              disabled={isHalted}
              onChange={(e) => setProductId(e.target.value)}
              className={FIELD_CLS}
              aria-label="Produit concerné"
            >
              <option value="">À l’attention générale de Ta référence</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  Pièce : {p.title}
                </option>
              ))}
            </select>
          )}

          <textarea
            rows={3}
            value={note}
            disabled={isHalted}
            onChange={(e) => {
              setNote(e.target.value);
              if (feedback) setFeedback('');
            }}
            placeholder={
              kind === 'dedicace'
                ? 'Votre petite dédicace...'
                : kind === 'interpellation'
                  ? 'Votre interpellation ou question...'
                  : 'Votre signature...'
            }
            className={FIELD_CLS}
            required
          />

          {feedback && (
            <p className="text-[11.5px] font-medium text-[#4E4634]">
              {feedback}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isHalted}
              className="px-5 py-2.5 min-h-[38px] rounded-full text-xs font-semibold btn-limewood disabled:opacity-50"
            >
              Transmettre immédiatement
            </button>
          </div>
        </form>
      </Reveal>

      <Reveal delay={70}>
        <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="font-display text-xl text-[#1C1914]">
            Mur des Signatures &amp; Dédicaces ({ordered.length})
          </h2>

          {ordered.length === 0 ? (
            <p className="text-xs text-[#665E4E] py-8 text-center">
              Soyez le premier à laisser une dédicace ou une signature.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {ordered.map((sig) => {
                const text = sig.note || sig.message || '';
                const badge =
                  KIND_LABELS[sig.kind] ||
                  sig.aspect ||
                  sig.productTitle ||
                  'Signature';
                return (
                  <div
                    key={sig.id}
                    className="p-3 rounded-xl bg-[#F4EFE4]/85 border border-[#4E4634]/12 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C7448]">
                        {badge}
                      </span>
                      {sig.productTitle && (
                        <span className="text-[10px] text-[#4E4634] truncate">
                          {sig.productTitle}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#1C1914] break-words leading-relaxed">
                      « {text} »
                    </p>
                    <p className="text-[10px] text-[#665E4E]">
                      — {sig.author || 'Visiteur'}
                      {sig.date ? ` · ${sig.date}` : ''}
                    </p>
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
