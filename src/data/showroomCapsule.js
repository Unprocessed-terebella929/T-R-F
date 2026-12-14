export const SHOWROOM_CAPSULE_PIECES = [
  {
    id: 'CAPSULE-3D-01',
    code: '01',
    title: 'Débardeur Studio',
    subtitle: 'NOIR ÉBÈNE / ÉCRU BRUT',
    category: 'textiles',
    price: 45,
    description:
      'Coton organique lourd 280 g/m², encolure côtelée dense et tombé structuré sans couture latérale.',
    image: '/showroom/piece-01-black.webp',
    colorName: 'Noir Ébène',
    colorHex: '#1F1E1D',
    isDemoCapsule: true,
    studio3d: { enabled: true, mode: '180', relief: 0.62 },
    variants: [
      {
        id: 'cap-01-black',
        colorName: 'Noir',
        colorHex: '#1F1E1D',
        image: '/showroom/piece-01-black.webp'
      },
      {
        id: 'cap-01-ecru',
        colorName: 'Écru',
        colorHex: '#E6DEC8',
        image: '/showroom/piece-01-ecru.webp'
      }
    ]
  },
  {
    id: 'CAPSULE-3D-02',
    code: '02',
    title: 'Hoodie Atelier',
    subtitle: 'ÉCRU CHAUD',
    category: 'textiles',
    price: 95,
    description:
      'Molleton brossé haute densité 460 g/m², capuche doublée architecturale et coupe boxy équilibrée.',
    image: '/showroom/piece-02-hoodie-ecru.webp',
    colorName: 'Écru Chaud',
    colorHex: '#E5DCC8',
    isDemoCapsule: true,
    studio3d: { enabled: true, mode: '180', relief: 0.72 },
    variants: [
      {
        id: 'cap-02-ecru',
        colorName: 'Écru',
        colorHex: '#E5DCC8',
        image: '/showroom/piece-02-hoodie-ecru.webp'
      }
    ]
  },
  {
    id: 'CAPSULE-3D-03',
    code: '03',
    title: 'T-Shirt Créatif',
    subtitle: 'LAVANDE POUDRÉE',
    category: 'textiles',
    price: 55,
    description:
      'Jersey peigné teint en pièce, épaules tombantes et emblème géométrique ton sur ton.',
    image: '/showroom/piece-03-tee-lavender.webp',
    colorName: 'Lavande Poudrée',
    colorHex: '#9C8DA6',
    isDemoCapsule: true,
    studio3d: { enabled: true, mode: '180', relief: 0.64 },
    variants: [
      {
        id: 'cap-03-lavender',
        colorName: 'Lavande',
        colorHex: '#9C8DA6',
        image: '/showroom/piece-03-tee-lavender.webp'
      }
    ]
  },
  {
    id: 'CAPSULE-3D-04',
    code: '04',
    title: 'T-Shirt Lourd',
    subtitle: 'ANTHRACITE DOUX',
    category: 'textiles',
    price: 58,
    description:
      'Coton lourd délavé aux enzymes 310 g/m², col renforcé et silhouette d’atelier intemporelle.',
    image: '/showroom/piece-04-tee-charcoal.webp',
    colorName: 'Anthracite Doux',
    colorHex: '#3B3C3E',
    isDemoCapsule: true,
    studio3d: { enabled: true, mode: '180', relief: 0.64 },
    variants: [
      {
        id: 'cap-04-charcoal',
        colorName: 'Anthracite',
        colorHex: '#3B3C3E',
        image: '/showroom/piece-04-tee-charcoal.webp'
      }
    ]
  }
];

export function normalizeToShowroomPiece(item, idx = 0) {
  const rawVariants = Array.isArray(item.variants) && item.variants.length > 0
    ? item.variants
    : [
        {
          id: `${item.id || idx}-v0`,
          colorName: item.colorName || 'Édition Atelier',
          colorHex: item.colorHex || '#2C2822',
          image: item.image
        }
      ];

  const subtitle =
    item.subtitle ||
    rawVariants
      .map((v) => (v.colorName || '').toUpperCase())
      .filter(Boolean)
      .slice(0, 2)
      .join(' / ') ||
    (item.category || 'ATELIER').toUpperCase();

  return {
    ...item,
    code: item.code || String(idx + 1).padStart(2, '0'),
    subtitle,
    variants: rawVariants
  };
}

export function resolveShowroomCollection(products, customPhotoUrl = '') {
  const base =
    Array.isArray(products) && products.length > 0
      ? products.map((p, i) => normalizeToShowroomPiece(p, i))
      : SHOWROOM_CAPSULE_PIECES;

  if (!customPhotoUrl) {
    return base;
  }

  const customPiece = {
    id: 'CUSTOM-IMPORTED-3D',
    code: '00',
    title: 'Votre Pièce Importée',
    subtitle: 'PLACEMENT 3D SANS CADRE',
    category: 'studio',
    price: 0,
    description: 'Pièce détourée et alignée automatiquement dans le champ 3D.',
    image: customPhotoUrl,
    colorName: 'Original',
    colorHex: '#2C2822',
    isCustomImport: true,
    studio3d: { enabled: true, mode: '180', relief: 0.65 },
    variants: [
      {
        id: 'custom-v0',
        colorName: 'Original',
        colorHex: '#2C2822',
        image: customPhotoUrl
      }
    ]
  };
  return [customPiece, ...base];
}
