import { useState } from 'react';
import { TRACKING_LIGHTS } from '../data/storeCatalog.js';
import { Reveal } from './Reveal.jsx';

function resolveLightStates(order) {
  const step = Number(order?.step || 1);
  const departed =
    typeof order?.departed === 'boolean' ? order.departed : step >= 2;
  const arrived =
    typeof order?.arrived === 'boolean' ? order.arrived : step >= 4;
  return { departed: departed || arrived, arrived };
}

export function SuiviView({ orders = [] }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();

  const filtered = term
    ? orders.filter((o) =>
        `${o.id || ''} ${o.customer || ''} ${o.phone || ''} ${o.itemsSummary || ''}`
          .toLowerCase()
          .includes(term)
      )
    : orders;

  return (
    <section className="max-w-3xl mx-auto space-y-4">
      <div className="archival-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C7448]">
            Suivi en Temps Réel · 2 Feux de Contrôle
          </span>
          <h1 className="font-display text-xl sm:text-2xl text-[#1C1914] mt-0.5">
            Acheminement de votre produit
          </h1>
        </div>
        {orders.length > 0 && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Référence commande (ex: TR-2026...)"
            aria-label="Rechercher une commande"
            className="w-full sm:w-64 px-3.5 py-2 min-h-[36px] rounded-full border border-[#4E4634]/20 bg-[#FAF7F0] text-xs focus:outline-none focus:border-[#4E4634]"
          />
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="archival-card rounded-2xl py-14 px-4 text-center space-y-1.5">
          <p className="font-display text-xl text-[#4E4634]">
            {orders.length === 0
              ? 'Aucun produit en cours de suivi.'
              : 'Aucune commande ne correspond à cette référence.'}
          </p>
          <p className="text-xs text-[#665E4E]">
            Dès validation de votre achat, les deux feux s’actualisent ici en
            temps réel.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((order, idx) => {
            const lights = resolveLightStates(order);
            return (
              <Reveal key={order.id} delay={idx * 50}>
                <article className="archival-card rounded-2xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#4E4634]/12 pb-2.5 text-xs">
                    <div>
                      <span className="font-display text-lg text-[#1C1914]">
                        {order.id}
                      </span>
                      {order.itemsSummary && (
                        <p className="text-[11.5px] text-[#4E4634] mt-0.5">
                          {order.itemsSummary}
                        </p>
                      )}
                    </div>
                    <span className="text-[#665E4E]">
                      {order.date} · <strong>{order.amount} $</strong>
                    </span>
                  </div>

                  {/* LES 2 FEUX / 2 CASES STRICTEMENT DEMANDÉS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {TRACKING_LIGHTS.map((light) => {
                      const isLit = Boolean(lights[light.id]);
                      const cardCls = isLit
                        ? 'bg-[#1C1914] text-[#FAF7F0] border-[#4E4634]'
                        : 'bg-[#F4EFE4] text-[#665E4E] border-[#4E4634]/16';
                      const lampCls = isLit
                        ? light.lightNumber === 2
                          ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]'
                          : 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]'
                        : 'bg-[#4E4634]/25';

                      return (
                        <div
                          key={light.id}
                          className={`rounded-xl p-3.5 border transition-all flex items-start gap-3 ${cardCls}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-1 w-3.5 h-3.5 rounded-full shrink-0 transition-all ${lampCls}`}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-80">
                                Feu 0{light.lightNumber} ·{' '}
                                {isLit ? 'Allumé' : 'En attente'}
                              </span>
                            </div>
                            <p className="text-xs sm:text-[13px] font-semibold leading-snug">
                              {light.title}
                            </p>
                            <p className="text-[11px] opacity-80 leading-relaxed">
                              {light.detail}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      )}
    </section>
  );
}
