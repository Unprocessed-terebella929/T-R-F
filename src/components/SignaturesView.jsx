import { useState } from 'react';
import { SIGNATURE_INKS } from '../data/storeCatalog.js';
import { isEditorialAlignedNote, sanitizeText } from '../security/vaultCore.js';
import { FeatherIcon } from './Icons.jsx';
import { Reveal } from './Reveal.jsx';

const MAX_AUTHOR_LEN = 40;
const MAX_NOTE_LEN = 220;
const MIN_NOTE_LEN = 8;

const ASPECT_TAGS = [
  'Rendu Studio 3D',
  'Finition & Matière',
  'Sélection Maison',
  'Service Kinshasa'
];

const FIELD_CLS = [
  'w-full px-3.5 py-2.5 rounded-xl border border-[#4E4634]/20',
  'bg-white text-xs focus:outline-none focus:border-[#4E4634]'
].join(' ');
const SUBMIT_BTN_CLS =
  'px-5 py-2.5 min-h-[40px] rounded-full text-xs font-medium btn-limewood';

function InkPicker({ ink, onChange }) {
  return (
    <div className="flex items-center gap-2">
      {SIGNATURE_INKS.map((item) => {
        const active =
          ink === item.hex
            ? 'border-[#C2B088] scale-110 shadow-sm'
            : 'border-transparent';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.hex)}
            className={`w-6 h-6 rounded-full border-2 transition-transform ${active}`}
            style={{ backgroundColor: item.hex }}
            title={item.label}
            aria-label={item.label}
          />
        );
      })}
    </div>
  );
}

function StarSealPicker({ stars, onChange }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Appréciation Maison">
      {[4, 5].map((val) => {
        const active = stars === val ? 'btn-limewood' : 'btn-vintage-ghost';
        return (
          <button
            key={val}
            type="button"
            onClick={() => onChange(val)}
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium ${active}`}
          >
            {'✦'.repeat(val)} ({val}/5)
          </button>
        );
      })}
    </div>
  );
}

function buildSignatureEntry({ author, note, ink, aspect, stars }) {
  const cleanAuthor = sanitizeText(author, MAX_AUTHOR_LEN);
  const cleanNote = sanitizeText(note, MAX_NOTE_LEN);
  if (!cleanAuthor || !cleanNote) {
    return { error: 'Veuillez renseigner votre nom et votre appréciation.' };
  }
  const check = isEditorialAlignedNote(cleanNote);
  if (!check.ok) {
    return { error: check.reason };
  }
  const iso = new Date().toISOString();
  const date = iso.split('T')[0];
  return {
    entry: {
      id: `SIG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      note: cleanNote,
      message: cleanNote,
      aspect: aspect || ASPECT_TAGS[0],
      stars: stars >= 4 ? stars : 5,
      ink: ink || '#1C1914',
      city: 'Kinshasa',
      date,
      createdAt: iso
    }
  };
}

function SignatureForm({ onAddSignature }) {
  const [author, setAuthor] = useState('');
  const [note, setNote] = useState('');
  const [ink, setInk] = useState(SIGNATURE_INKS[0].hex);
  const [aspect, setAspect] = useState(ASPECT_TAGS[0]);
  const [stars, setStars] = useState(5);
  const [feedback, setFeedback] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const res = buildSignatureEntry({ author, note, ink, aspect, stars });
    if (res.error) {
      setFeedback(res.error);
      return;
    }
    onAddSignature(res.entry);
    setAuthor('');
    setNote('');
    setFeedback('Votre signature a été apposée au registre de la Maison.');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="archival-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-[#4E4634]">
        <div className="flex items-center gap-2">
          <FeatherIcon className="w-4 h-4" />
          <span className="uppercase tracking-[0.16em]">
            Livre de Signatures & Avis Maison
          </span>
        </div>
        <StarSealPicker stars={stars} onChange={setStars} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ASPECT_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setAspect(tag)}
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium ${
              aspect === tag ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      <input
        type="text"
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
        placeholder="Votre nom ou initiales (ex : M. Kabila)"
        className={FIELD_CLS}
        required
      />
      <textarea
        rows={3}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          if (feedback) setFeedback('');
        }}
        placeholder="Partagez votre appréciation sur la pièce ou la vue flottante du Studio 3D..."
        className={FIELD_CLS}
        required
      />

      {feedback && (
        <p className="text-[11px] text-[#4E4634] leading-snug">{feedback}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <InkPicker ink={ink} onChange={setInk} />
        <button type="submit" className={SUBMIT_BTN_CLS}>
          Apposer ma signature
        </button>
      </div>
    </form>
  );
}

function SignatureRegistry({ signatures }) {
  const ordered = [...signatures].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
  );
  return (
    <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#665E4E]">
          Registre Certifié ({ordered.length})
        </p>
        <span className="text-[10.5px] font-medium text-[#4E4634]">
          ✦ Avis vérifiés Maison
        </span>
      </div>
      {ordered.length === 0 ? (
        <p className="text-xs text-[#665E4E] py-6 text-center">
          Aucune signature enregistrée pour le moment. Soyez le premier à
          apprécier la sélection et le Studio 3D sans bordure.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {ordered.map((sig) => {
            const text = sig.note || sig.message || '';
            const dateTxt =
              sig.date || String(sig.createdAt || '').slice(0, 10);
            const sealCount = Math.min(5, Math.max(4, Number(sig.stars) || 5));
            return (
              <div
                key={sig.id}
                className="p-3 rounded-xl bg-[#F4EFE4]/85 border border-[#4E4634]/10 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-[#665E4E]">
                  <span className="font-medium text-[#4E4634]">
                    {sig.aspect || 'Sélection Maison'}
                  </span>
                  <span className="text-[#C2B088] tracking-widest">
                    {'✦'.repeat(sealCount)}
                  </span>
                </div>
                <p
                  className="text-xs italic break-words leading-relaxed"
                  style={{ color: sig.ink || '#1C1914' }}
                >
                  « {text} »
                </p>
                <p className="text-[10px] text-[#665E4E]">
                  — {sig.author || 'Visiteur'}
                  {dateTxt ? ` · ${dateTxt}` : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SignaturesView({ signatures, onAddSignature }) {
  return (
    <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Reveal>
        <SignatureForm onAddSignature={onAddSignature} />
      </Reveal>
      <Reveal delay={90}>
        <SignatureRegistry signatures={signatures} />
      </Reveal>
    </section>
  );
}
