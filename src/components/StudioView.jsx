import { useEffect } from 'react';
import { ShowroomRailStage } from './ShowroomRailStage.jsx';
import { resolveShowroomCollection } from '../data/showroomCapsule.js';

// Vitrine publique : consultation 3D Room pure (aucune importation d'image publique, descriptifs et prix en symbiose à côté)
export function StudioView({
  activeItem,
  products,
  isHalted = false,
  onSelectItem,
  onAddToCart,
  onTrackProductUse
}) {
  const pieces = resolveShowroomCollection(products, '');

  useEffect(() => {
    const target = activeItem || pieces[0];
    if (target && !target.isCustomImport) {
      onTrackProductUse?.(target, '3d_room');
    }
  }, [activeItem?.id, pieces.length]);

  const emptyState = (
    <div className="py-16 text-center space-y-2">
      <p className="font-display text-2xl text-[#1C1914]">
        La Chambre 3D est prête à accueillir vos pièces.
      </p>
      <p className="text-xs text-[#665E4E] max-w-md mx-auto">
        Dès qu’un produit est publié depuis l’espace Gestion, il apparaît
        immédiatement ici en volume 3D complet avec son descriptif et son prix.
      </p>
    </div>
  );

  return (
    <section className="animate-rise">
      <ShowroomRailStage
        pieces={pieces}
        initialFocusedId={activeItem?.id || ''}
        isHalted={isHalted}
        toolbarSlot={null}
        emptySlot={emptyState}
        onSelectPiece={(item) => {
          onSelectItem?.(item);
          onTrackProductUse?.(item, '3d_room');
        }}
        onAddToCart={(item) => {
          onTrackProductUse?.(item, 'panier_3d_room');
          onAddToCart?.(item);
        }}
      />
    </section>
  );
}
