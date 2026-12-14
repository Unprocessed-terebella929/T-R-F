import { useEffect, useState } from 'react';

const CONSENT_KEY = 'trf_privacy_consent_v2';
const LEGACY_CONSENT_KEY = 'trf_privacy_consent_v1';

function readConsentState() {
  try {
    const v2 = window.localStorage.getItem(CONSENT_KEY);
    if (v2) {
      const parsed = JSON.parse(v2);
      if (parsed && typeof parsed === 'object' && parsed.decided) {
        return parsed;
      }
    }
    if (window.localStorage.getItem(LEGACY_CONSENT_KEY) === 'accepted') {
      return { decided: true, essential: true, preferences3d: true, updatedAt: '' };
    }
  } catch {
    // ignore storage access issues
  }
  return { decided: false, essential: true, preferences3d: true, updatedAt: '' };
}

function saveConsentState(preferences3d) {
  const next = {
    decided: true,
    essential: true,
    preferences3d: Boolean(preferences3d),
    updatedAt: new Date().toISOString().slice(0, 10)
  };
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
    window.localStorage.setItem(
      LEGACY_CONSENT_KEY,
      preferences3d ? 'accepted' : 'essential_only'
    );
  } catch {
    // ignore storage quota
  }
  return next;
}

export function hasPrivacyConsent() {
  return readConsentState().decided;
}

export function openCookieSettingsModal() {
  window.dispatchEvent(new CustomEvent('trf:open-cookie-settings'));
}

export function PrivacyConsentBanner() {
  const [consent, setConsent] = useState(() => readConsentState());
  const [customizing, setCustomizing] = useState(false);
  const [pref3d, setPref3d] = useState(consent.preferences3d);

  useEffect(() => {
    const onReopen = () => {
      const current = readConsentState();
      setPref3d(current.preferences3d);
      setCustomizing(true);
      setConsent({ ...current, decided: false });
    };
    window.addEventListener('trf:open-cookie-settings', onReopen);
    return () => window.removeEventListener('trf:open-cookie-settings', onReopen);
  }, []);

  if (consent.decided) {
    return null;
  }

  const handleSave = (allowPrefs) => {
    const saved = saveConsentState(allowPrefs);
    setCustomizing(false);
    setConsent(saved);
  };

  return (
    <div
      role="region"
      aria-label="Gestion des cookies et conformité légale"
      className="fixed bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-[#FAF7F0]/98 border border-[#4E4634]/25 backdrop-blur-md px-4 py-3.5 shadow-xl space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[#1C1914] flex-1 min-w-[220px] leading-relaxed">
          <strong>Respect des normes &amp; cookies :</strong> Ta référence utilise
          des témoins techniques essentiels (panier, sécurité, suivi à 2 feux) et,
          avec votre accord, vos préférences de confort 3D Room. Zéro pistage
          publicitaire tiers.{' '}
          <a
            href="/confidentialite"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/confidentialite');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="underline font-semibold text-[#4E4634]"
          >
            Mentions légales, CGV &amp; Cookies
          </a>
        </p>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-medium btn-vintage-ghost"
          >
            Essentiels seuls
          </button>
          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className="px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-medium btn-vintage-ghost"
          >
            Personnaliser
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="px-4 py-1.5 min-h-[34px] rounded-full text-[11px] font-semibold btn-limewood"
          >
            Tout accepter
          </button>
        </div>
      </div>

      {customizing && (
        <div className="pt-2.5 border-t border-[#4E4634]/15 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
          <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[#F4EFE4] border border-[#4E4634]/12">
            <input
              type="checkbox"
              checked
              disabled
              className="mt-0.5 accent-[#4E4634]"
            />
            <span>
              <strong className="block text-[#1C1914]">
                Cookies techniques essentiels (Obligatoires)
              </strong>
              <span className="text-[#665E4E]">
                Panier local, intégrité de session, protection anti-fraude et
                suivi de livraison.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[#F4EFE4] border border-[#4E4634]/12 cursor-pointer">
            <input
              type="checkbox"
              checked={pref3d}
              onChange={(e) => setPref3d(e.target.checked)}
              className="mt-0.5 accent-[#4E4634]"
            />
            <span>
              <strong className="block text-[#1C1914]">
                Confort &amp; Préférences 3D Room
              </strong>
              <span className="text-[#665E4E]">
                Mémorisation locale de vos préférences d’éclairage et d’angle
                dans la Chambre 3D.
              </span>
            </span>
          </label>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={() => handleSave(pref3d)}
              className="px-4 py-1.5 min-h-[34px] rounded-full text-[11px] font-semibold btn-limewood"
            >
              Enregistrer mes choix
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const LEGAL_SECTIONS = [
  { id: 'mentions', label: 'Mentions Légales' },
  { id: 'cgv', label: 'CGV & OHADA' },
  { id: 'donnees', label: 'Données Personnelles' },
  { id: 'cookies', label: 'Politique Cookies' }
];

export function PrivacyView({ onBack }) {
  const [section, setSection] = useState('mentions');

  return (
    <section className="max-w-3xl mx-auto archival-card rounded-2xl p-5 sm:p-7 space-y-5 text-xs text-[#1C1914] leading-relaxed animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#4E4634]/15 pb-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#665E4E]">
            Conformité Légale &amp; Normes Numériques
          </span>
          <h1 className="font-display text-2xl sm:text-3xl mt-0.5">
            Cadre Légal, CGV, Confidentialité &amp; Cookies
          </h1>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-1.5 min-h-[34px] rounded-full text-xs btn-vintage-ghost"
          >
            Retour à la vitrine
          </button>
        )}
      </div>

      <nav
        aria-label="Rubriques légales"
        className="flex flex-wrap items-center gap-1.5"
      >
        {LEGAL_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-medium transition-colors ${
              section === s.id ? 'btn-limewood' : 'btn-vintage-ghost'
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>

      {section === 'mentions' && (
        <div className="space-y-3 text-[#4E4634]">
          <h2 className="font-bold text-sm text-[#1C1914]">
            1. Identité de l’éditeur &amp; Cadre réglementaire
          </h2>
          <p>
            <strong>Ta référence</strong> (domaine officiel{' '}
            <strong>https://www.tareference.click</strong>), plateforme numérique
            d’exposition commerciale en Chambre 3D (<em>3D Room</em>) et de vente
            établie à Kinshasa, République Démocratique du Congo.
          </p>
          <p>
            Le site est exploité dans le respect de l’
            <strong>Ordonnance-loi n° 23/010 du 13 mars 2023</strong> portant Code
            du Numérique en République Démocratique du Congo (Livre II sur les
            activités et services numériques, Livre III sur les écrits et contrats
            électroniques) ainsi que des <strong>Actes Uniformes OHADA</strong>{' '}
            relatifs au Droit Commercial Général.
          </p>
          <p>
            <strong>Infrastructure &amp; Sécurité :</strong> Hébergement cloud
            distribué sous protocole HTTPS / TLS 1.3 strict, en-têtes de sécurité
            ANSSI (CSP, HSTS, X-Frame-Options) et isolation cryptographique des
            sessions partenaires.
          </p>
        </div>
      )}

      {section === 'cgv' && (
        <div className="space-y-3 text-[#4E4634]">
          <h2 className="font-bold text-sm text-[#1C1914]">
            2. Conditions Générales de Vente &amp; d’Abonnement (RDC / OHADA)
          </h2>
          <p>
            <strong>Prix &amp; Devises :</strong> Les prix des pièces exposées en
            Boutique et en 3D Room sont affichés de manière claire et préalable en
            dollars américains (USD) ou francs congolais (CDF) avant toute
            validation de commande.
          </p>
          <p>
            <strong>Modalités de Règlement :</strong> Les paiements s’effectuent
            via Mobile Money agréé en RDC (Vodacom M-Pesa, Orange Money, Airtel
            Money) par passerelle chiffrée SasPay, par carte bancaire, ou en
            paiement à la livraison selon éligibilité. Chaque transaction génère
            une référence horodatée unique.
          </p>
          <p>
            <strong>Suivi à 2 Feux &amp; Réception :</strong> Chaque commande
            bénéficie d’un suivi transparent en deux états vérifiables :{' '}
            <em>(1) Départ du colis depuis son entrepôt d’origine</em> et{' '}
            <em>(2) Arrivée du produit à destination</em>. Tout défaut de
            conformité constaté à la réception doit être signalé sous 48 heures
            pour échange ou régularisation.
          </p>
          <p>
            <strong>Abonnement Gestion Vendeur :</strong> L’accès à l’espace
            Gestion délivre une clé personnelle aléatoire à usage strictement
            individuel et exclusif (une seule personne connectée par clé).
          </p>
        </div>
      )}

      {section === 'donnees' && (
        <div className="space-y-3 text-[#4E4634]">
          <h2 className="font-bold text-sm text-[#1C1914]">
            3. Protection des Données Personnelles
          </h2>
          <p>
            Conformément au Code du Numérique RDC (2023) et aux standards
            internationaux de minimisation (RGPD), seules les données strictement
            indispensables à l’exécution de la commande sont traitées : nom,
            coordonnées téléphoniques de livraison / Mobile Money, e-mail de reçu
            et historique de suivi.
          </p>
          <p>
            <strong>Zéro stockage de secret bancaire :</strong> Aucun code PIN
            Mobile Money ni numéro complet de carte bancaire n’est collecté ou
            conservé par Ta référence.
          </p>
          <p>
            <strong>Droits des utilisateurs :</strong> Vous disposez à tout moment
            d’un droit d’accès, de rectification, d’opposition et d’effacement de
            vos données personnelles sur simple requête transmise à la direction
            Ta référence à Kinshasa.
          </p>
        </div>
      )}

      {section === 'cookies' && (
        <div className="space-y-3 text-[#4E4634]">
          <h2 className="font-bold text-sm text-[#1C1914]">
            4. Politique des Cookies &amp; Stockage Local
          </h2>
          <p>
            Ta référence n’intègre aucun cookie publicitaire tiers, aucun pixel de
            revente comportementale et respecte la protection anti-pistage Apple
            Safari (ITP), Chrome et Firefox.
          </p>
          <div className="rounded-xl bg-[#F4EFE4] border border-[#4E4634]/15 p-3 space-y-1.5">
            <p>
              <strong>• Stockage technique essentiel :</strong> Conservation
              locale de votre panier (<code>taref_guest_cart_v3</code>), de vos
              références de suivi (<code>taref_client_orders_v3</code>) et de la
              session sécurisée (<code>SameSite=Strict</code>).
            </p>
            <p>
              <strong>• Préférences de confort :</strong> Mémorisation de votre
              choix de confidentialité (<code>trf_privacy_consent_v2</code>) et
              des réglages d’affichage 3D Room.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={openCookieSettingsModal}
              className="px-4 py-2 min-h-[36px] rounded-full text-xs font-medium btn-limewood"
            >
              Modifier mes préférences de cookies
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
