export function normalizeToShowroomPiece(item, idx = 0) {
  const rawVariants =
    Array.isArray(item.variants) && item.variants.length > 0
      ? item.variants
      : [
          {
            id: `${item.id || idx}-v0`,
            colorName: item.colorName || '',
            colorHex: item.colorHex || '#4E4634',
            image: item.image
          }
        ];

  const subtitle = rawVariants
    .map((v) => (v.colorName || '').toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join(' / ');

  return {
    ...item,
    code: String(idx + 1).padStart(2, '0'),
    subtitle,
    variants: rawVariants
  };
}

export function resolveShowroomCollection(products, customPhotoUrl = '') {
  const base = Array.isArray(products)
    ? products.filter((p) => p && p.image).map((p, i) => normalizeToShowroomPiece(p, i))
    : [];

  if (!customPhotoUrl) {
    return base;
  }

  const customPiece = {
    id: 'CUSTOM-IMPORTED-3D',
    code: '01',
    title: 'Aperçu 3D',
    subtitle: '',
    category: '',
    price: 0,
    image: customPhotoUrl,
    isCustomImport: true,
    studio3d: { enabled: true, mode: '180', relief: 0.65 },
    variants: []
  };
  return [customPiece, ...base];
}
