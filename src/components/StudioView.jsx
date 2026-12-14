import { useState } from 'react';
import { ShowroomRailStage } from './ShowroomRailStage.jsx';
import { resolveShowroomCollection } from '../data/showroomCapsule.js';
import { isolateProductDataUrl } from '../utils/productMatting.js';
import { UploadIcon } from './Icons.jsx';

function readPhotoAsHighRes3DCutout(file, onDone) {
  if (!file || !file.type.startsWith('image/')) {
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      try {
        onDone(isolateProductDataUrl(img, 1440));
      } catch {
        onDone(rawUrl);
      }
    };
    img.onerror = () => onDone(rawUrl);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

export function StudioView({
  activeItem,
  products,
  onSelectItem,
  onAddToCart
}) {
  const [customPhoto, setCustomPhoto] = useState('');
  const [focusId, setFocusId] = useState(activeItem?.id || '');

  const pieces = resolveShowroomCollection(products, customPhoto);

  const handleUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    readPhotoAsHighRes3DCutout(file, (cutoutUrl) => {
      setCustomPhoto(cutoutUrl);
      setFocusId('CUSTOM-IMPORTED-3D');
    });
  };

  const uploadControl = (
    <div className="flex items-center gap-2">
      <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-medium btn-vintage-ghost cursor-pointer">
        <UploadIcon className="w-3.5 h-3.5" />
        <span>Importer une image</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          onChange={handleUpload}
          className="hidden"
        />
      </label>
      {customPhoto && (
        <button
          type="button"
          onClick={() => {
            setCustomPhoto('');
            setFocusId(activeItem?.id || '');
          }}
          className="px-3 py-1.5 rounded-full text-xs text-[#665E4E] hover:text-[#1C1914]"
        >
          Retirer
        </button>
      )}
    </div>
  );

  const emptyState = (
    <div className="py-20 flex flex-col items-center justify-center text-center space-y-4">
      <p className="font-display text-2xl text-[#4E4634]/85">Studio 3D</p>
      <label className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-full text-xs font-medium btn-limewood cursor-pointer">
        <UploadIcon className="w-4 h-4" />
        <span>Importer une image en 3D</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          onChange={handleUpload}
          className="hidden"
        />
      </label>
    </div>
  );

  return (
    <section className="animate-rise">
      <ShowroomRailStage
        pieces={pieces}
        initialFocusedId={focusId || activeItem?.id || ''}
        toolbarSlot={pieces.length > 0 ? uploadControl : null}
        emptySlot={emptyState}
        onSelectPiece={(item) => {
          setFocusId(item.id);
          if (!item.isCustomImport) {
            onSelectItem?.(item);
          }
        }}
        onAddToCart={onAddToCart}
      />
    </section>
  );
}
