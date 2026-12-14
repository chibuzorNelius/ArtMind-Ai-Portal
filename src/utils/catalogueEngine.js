export const CORE_CATEGORIES = [
  'Abstract art',
  'Landscape',
  'Flower and floral art',
  'Nature and still life',
  'Figurative and portrait art',
  'Religious art',
];

export const COLOR_FAMILIES = [
  'Cobalt & Ultramarine',
  'Gold & Ochre',
  'Crimson & Terracotta',
  'Emerald & Sage',
  'Violet & Plum',
  'Charcoal & Ink',
  'Ivory & Chalk',
  'Warm Neutral',
];

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'art', 'artwork', 'artworks', 'by', 'for', 'from', 'in',
  'of', 'on', 'or', 'painting', 'paintings', 'piece', 'pieces', 'show', 'me',
  'the', 'with', 'work', 'works', 'find', 'search', 'style', 'styles',
]);

const COLOR_SYNONYMS = [
  { pattern: /\b(blue|cobalt|ultramarine|azure|navy|indigo|cerulean)\b/i, family: 'Cobalt & Ultramarine' },
  { pattern: /\b(gold|golden|yellow|ochre|amber|saffron|warm)\b/i, family: 'Gold & Ochre' },
  { pattern: /\b(red|crimson|terracotta|scarlet|vermilion|warm|rose|coral|orange)\b/i, family: 'Crimson & Terracotta' },
  { pattern: /\b(green|emerald|sage|olive|forest|moss|leaf)\b/i, family: 'Emerald & Sage' },
  { pattern: /\b(purple|violet|plum|lavender|lilac|mauve)\b/i, family: 'Violet & Plum' },
  { pattern: /\b(black|charcoal|ink|dark|nocturne|shadow)\b/i, family: 'Charcoal & Ink' },
  { pattern: /\b(white|ivory|chalk|pale|snow)\b/i, family: 'Ivory & Chalk' },
];

const CATEGORY_SYNONYMS = [
  { pattern: /\b(abstract|geometric|cubist|modernist|non-objective|neoplastic)\b/i, category: 'Abstract art' },
  { pattern: /\b(landscape|landscapes|mountain|mountains|valley|river|sea|seascape|sky|meadow|wilderness|peaceful)\b/i, category: 'Landscape' },
  { pattern: /\b(flower|flowers|floral|bouquet|rose|roses|iris|irises|lily|lilies|blossom|blossoms|botanical)\b/i, category: 'Flower and floral art' },
  { pattern: /\b(still life|fruit|apples|nature|fish|bread|jug|wineglass|oysters)\b/i, category: 'Nature and still life' },
  { pattern: /\b(portrait|portraits|figurative|woman|man|dancer|figure|face)\b/i, category: 'Figurative and portrait art' },
  { pattern: /\b(religious|sacred|madonna|virgin|saint|christ|annunciation|coronation|biblical|altarpiece)\b/i, category: 'Religious art' },
];

const STYLE_SYNONYMS = [
  { pattern: /\b(renaissance|florentine|venetian|quattrocento)\b/i, style: 'Renaissance' },
  { pattern: /\b(baroque|dutch golden age|chiaroscuro)\b/i, style: 'Baroque / Dutch Golden Age' },
  { pattern: /\b(impressionist|impressionism)\b/i, style: 'Impressionism' },
  { pattern: /\b(post-impressionist|post-impressionism)\b/i, style: 'Post-Impressionism' },
  { pattern: /\b(romantic|romanticism|sublime)\b/i, style: 'Romanticism' },
  { pattern: /\b(realism|realist)\b/i, style: 'Realism' },
  { pattern: /\b(modernism|modernist|expressionis|de stijl|abstract|energetic brushwork|brushstrokes)\b/i, style: 'Modernism' },
];

export function parseNaturalQuery(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) {
    return {
      raw: '',
      keywords: [],
      inferredColors: [],
      inferredCategories: [],
      inferredStyles: [],
    };
  }

  const inferredColors = [];
  for (const { pattern, family } of COLOR_SYNONYMS) {
    if (pattern.test(query) && !inferredColors.includes(family)) {
      inferredColors.push(family);
    }
  }

  const inferredCategories = [];
  for (const { pattern, category } of CATEGORY_SYNONYMS) {
    if (pattern.test(query) && !inferredCategories.includes(category)) {
      inferredCategories.push(category);
    }
  }

  const inferredStyles = [];
  for (const { pattern, style } of STYLE_SYNONYMS) {
    if (pattern.test(query) && !inferredStyles.includes(style)) {
      inferredStyles.push(style);
    }
  }

  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));

  return {
    raw: query,
    keywords: Array.from(new Set(tokens)),
    inferredColors,
    inferredCategories,
    inferredStyles,
  };
}

export function scoreArtworkRelevance(artwork, parsedQuery, aiIntent = null) {
  const haystack = [
    artwork.title,
    artwork.artist,
    artwork.category,
    ...(artwork.categories || []),
    artwork.style,
    artwork.medium,
    artwork.support,
    artwork.description,
    ...(artwork.tags || []),
    ...(artwork.colorFamilies || []),
    artwork.culture || '',
    artwork.date || '',
  ]
    .join(' ')
    .toLowerCase();

  let score = 0;

  if (parsedQuery.raw) {
    const rawLower = parsedQuery.raw.toLowerCase();
    if (artwork.title.toLowerCase().includes(rawLower)) score += 18;
    if (artwork.artist.toLowerCase().includes(rawLower)) score += 16;
  }

  for (const kw of parsedQuery.keywords) {
    if (artwork.title.toLowerCase().includes(kw)) score += 6;
    else if (artwork.artist.toLowerCase().includes(kw)) score += 5;
    else if ((artwork.tags || []).some((t) => t.toLowerCase().includes(kw))) score += 4;
    else if (haystack.includes(kw)) score += 2.5;
  }

  const targetColors = aiIntent?.colors?.length ? aiIntent.colors : parsedQuery.inferredColors;
  for (const color of targetColors) {
    if ((artwork.colorFamilies || []).includes(color)) score += 5;
  }

  const targetCats = aiIntent?.categories?.length ? aiIntent.categories : parsedQuery.inferredCategories;
  for (const cat of targetCats) {
    if (artwork.category === cat || (artwork.categories || []).includes(cat)) score += 7;
  }

  const targetStyles = aiIntent?.styles?.length ? aiIntent.styles : parsedQuery.inferredStyles;
  for (const st of targetStyles) {
    if ((artwork.style || '').toLowerCase().includes(st.toLowerCase())) score += 6;
  }

  if (aiIntent?.keywords?.length) {
    for (const kw of aiIntent.keywords) {
      const k = String(kw).toLowerCase();
      if (haystack.includes(k)) score += 3;
    }
  }

  if (aiIntent?.minYear && artwork.year && artwork.year >= aiIntent.minYear) score += 2;
  if (aiIntent?.maxYear && artwork.year && artwork.year <= aiIntent.maxYear) score += 2;

  return score;
}

export function filterAndSortArtworks(artworks, filters = {}, popularityMap = {}, aiIntent = null) {
  const {
    query = '',
    category = 'All',
    style = 'All',
    artist = 'All',
    medium = 'All',
    colorFamily = 'All',
    sortBy = 'relevance',
  } = filters;

  const parsed = parseNaturalQuery(query);
  const hasSearch = Boolean(parsed.raw);

  const scored = [];

  for (const art of artworks) {
    if (category !== 'All' && art.category !== category && !(art.categories || []).includes(category)) {
      continue;
    }
    if (style !== 'All' && art.style !== style) {
      continue;
    }
    if (artist !== 'All' && art.artist !== artist) {
      continue;
    }
    if (medium !== 'All' && art.support !== medium && !art.medium.toLowerCase().includes(medium.toLowerCase())) {
      continue;
    }
    if (colorFamily !== 'All' && !(art.colorFamilies || []).includes(colorFamily)) {
      continue;
    }

    let relevance = 0;
    if (hasSearch) {
      relevance = scoreArtworkRelevance(art, parsed, aiIntent);
      if (relevance <= 0) continue;
    }

    scored.push({ artwork: art, relevance });
  }

  scored.sort((a, b) => {
    if (sortBy === 'relevance' && hasSearch) {
      if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    }
    if (sortBy === 'title') return a.artwork.title.localeCompare(b.artwork.title);
    if (sortBy === 'artist') return a.artwork.artist.localeCompare(b.artwork.artist);
    if (sortBy === 'date-asc') return (a.artwork.year ?? 9999) - (b.artwork.year ?? 9999);
    if (sortBy === 'date-desc') return (b.artwork.year ?? -9999) - (a.artwork.year ?? -9999);
    if (sortBy === 'popularity') {
      const popA = popularityMap[a.artwork.id] || 0;
      const popB = popularityMap[b.artwork.id] || 0;
      if (popB !== popA) return popB - popA;
    }
    return a.artwork.id.localeCompare(b.artwork.id);
  });

  return scored.map((s) => s.artwork);
}

export function extractFacets(artworks) {
  const categories = new Map();
  const styles = new Map();
  const artists = new Map();
  const supports = new Map();
  const colorFamilies = new Map();

  for (const art of artworks) {
    categories.set(art.category, (categories.get(art.category) || 0) + 1);
    if (art.style) styles.set(art.style, (styles.get(art.style) || 0) + 1);
    if (art.artist) artists.set(art.artist, (artists.get(art.artist) || 0) + 1);
    if (art.support) supports.set(art.support, (supports.get(art.support) || 0) + 1);
    for (const cf of art.colorFamilies || []) {
      colorFamilies.set(cf, (colorFamilies.get(cf) || 0) + 1);
    }
  }

  const toSorted = (m) => Array.from(m.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    categories: CORE_CATEGORIES.map((name) => ({ name, count: categories.get(name) || 0 })),
    styles: toSorted(styles),
    artists: Array.from(artists.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
    supports: toSorted(supports),
    colorFamilies: COLOR_FAMILIES.map((name) => ({ name, count: colorFamilies.get(name) || 0 })).filter((x) => x.count > 0),
  };
}

export function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return null;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function paletteSimilarityScore(paletteA = [], paletteB = []) {
  if (!paletteA.length || !paletteB.length) return 0;
  let totalMinDist = 0;
  let matched = 0;
  for (const hexA of paletteA) {
    const rgbA = hexToRgb(hexA);
    if (!rgbA) continue;
    let best = Infinity;
    for (const hexB of paletteB) {
      const rgbB = hexToRgb(hexB);
      if (!rgbB) continue;
      const dist = Math.sqrt(
        (rgbA.r - rgbB.r) ** 2 + (rgbA.g - rgbB.g) ** 2 + (rgbA.b - rgbB.b) ** 2,
      );
      if (dist < best) best = dist;
    }
    if (best < Infinity) {
      totalMinDist += best;
      matched += 1;
    }
  }
  if (!matched) return 0;
  const avgDist = totalMinDist / matched;
  return Math.max(0, 1 - avgDist / 442);
}

export function rankSimilarByMetadataAndPalette(traits, artworks, limit = 6) {
  const {
    likelyCategory = '',
    likelyStyle = '',
    dominantHexes = [],
    keywords = [],
    excludeId = null,
  } = traits || {};

  const kwLower = (keywords || []).map((k) => String(k).toLowerCase());
  const styleLower = String(likelyStyle || '').toLowerCase();
  const catLower = String(likelyCategory || '').toLowerCase();

  return artworks
    .filter((a) => a.id !== excludeId)
    .map((art) => {
      let score = 0;
      if (catLower && (art.category.toLowerCase().includes(catLower) || catLower.includes(art.category.toLowerCase()))) {
        score += 0.35;
      }
      if (styleLower && (art.style.toLowerCase().includes(styleLower) || styleLower.includes(art.style.toLowerCase()))) {
        score += 0.25;
      }
      const palSim = paletteSimilarityScore(dominantHexes, art.palette);
      score += palSim * 0.25;

      const text = `${art.title} ${art.artist} ${art.description} ${(art.tags || []).join(' ')}`.toLowerCase();
      let kwHits = 0;
      for (const kw of kwLower) {
        if (kw.length > 2 && text.includes(kw)) kwHits += 1;
      }
      score += Math.min(0.15, kwHits * 0.04);

      return { artwork: art, score: Number(score.toFixed(4)) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || !vecA.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
