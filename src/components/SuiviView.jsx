import { DELIVERY_SPHERES } from '../data/storeCatalog.js';
import { Reveal } from './Reveal.jsx';

const SPHERE_GRID_CLS =
  'grid grid-cols-2 md:grid-cols-4 gap-2';

export function SuiviView({ orders }) {
  if (!orders.length) {
    return (
      <div className="py-16 text-center">
        <p className="font-display text-xl text-[#4E4634]/80">
          Aucune commande en cours.
        </p>
      </div>
    );
  }
  return (
    <section className="space-y-3.5 max-w-3xl mx-auto">
      {orders.map((order, idx) => (
        <Reveal key={order.id} delay={idx * 60}>
          <div className="archival-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-display text-lg">{order.id}</span>
              <span className="text-[#665E4E]">
                {order.date} · <strong>{order.amount} $</strong>
              </span>
            </div>
            <div className={SPHERE_GRID_CLS}>
              {DELIVERY_SPHERES.map((s) => {
                const reached = order.step >= s.step;
                const tone = reached
                  ? 'bg-[#4E4634] text-[#FAF7F0] border-[#4E4634]'
                  : 'bg-[#F4EFE4] text-[#665E4E] border-[#4E4634]/15';
                return (
                  <div
                    key={s.step}
                    className={`rounded-xl px-3 py-2 text-xs border ${tone}`}
                  >
                    <span className="text-[10px] opacity-75">0{s.step}</span>
                    <p className="font-medium mt-0.5">{s.title}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      ))}
    </section>
  );
}
