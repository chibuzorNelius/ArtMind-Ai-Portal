import { paletteSimilarityScore } from './catalogueEngine.js';

export function buildPersonalizedRecommendations({
  artworks = [],
  favorites = [],
  history = [],
  searchQueries = [],
  popularityMap = {},
  limit = 8,
}) {
  if (!artworks.length) return [];

  const favoriteIds = new Set(favorites.map((f) => f.artworkId || f.id));
  const viewedIds = new Set(history.map((h) => h.artworkId || h.id));

  const hasSignals = favorites.length > 0 || history.length > 0 || searchQueries.length > 0;

  // Cold start: curated introductory cross-discipline showcase (never random!)
  if (!hasSignals) {
    const categoriesSeen = new Set();
    const intro = [];
    for (const art of artworks) {
      if (!categoriesSeen.has(art.category)) {
        categoriesSeen.add(art.category);
        intro.push({
          artwork: art,
          score: 1,
          reason: `Introductory collection highlight in ${art.category}`,
        });
      }
      if (intro.length >= Math.min(limit, 6)) break;
    }
    return intro;
  }

  const categoryWeights = new Map();
  const styleWeights = new Map();
  const artistWeights = new Map();
  const targetPalettes = [];

  const artById = new Map(artworks.map((a) => [a.id, a]));

  for (const fav of favorites) {
    const art = artById.get(fav.artworkId || fav.id);
    if (!art) continue;
    categoryWeights.set(art.category, (categoryWeights.get(art.category) || 0) + 3);
    if (art.style) styleWeights.set(art.style, (styleWeights.get(art.style) || 0) + 3);
    if (art.artist) artistWeights.set(art.artist, (artistWeights.get(art.artist) || 0) + 2.5);
    if (art.palette?.length) targetPalettes.push(...art.palette.slice(0, 2));
  }

  for (const h of history.slice(0, 12)) {
    const art = artById.get(h.artworkId || h.id);
    if (!art) continue;
    categoryWeights.set(art.category, (categoryWeights.get(art.category) || 0) + 1.5);
    if (art.style) styleWeights.set(art.style, (styleWeights.get(art.style) || 0) + 1.5);
    if (art.palette?.length) targetPalettes.push(art.palette[0]);
  }

  const recentSearchText = searchQueries.slice(0, 6).join(' ').toLowerCase();

  const candidates = artworks
    .filter((art) => !favoriteIds.has(art.id))
    .map((art) => {
      let score = 0;
      let primaryReason = '';
      let bestSignal = 0;

      const catScore = categoryWeights.get(art.category) || 0;
      if (catScore > 0) {
        score += catScore * 1.4;
        if (catScore > bestSignal) {
          bestSignal = catScore;
          primaryReason = `Recommended because you explored ${art.category}`;
        }
      }

      const styleScore = styleWeights.get(art.style) || 0;
      if (styleScore > 0) {
        score += styleScore * 1.6;
        if (styleScore >= bestSignal) {
          bestSignal = styleScore;
          primaryReason = `Recommended because you gravitate toward ${art.style}`;
        }
      }

      const artistScore = artistWeights.get(art.artist) || 0;
      if (artistScore > 0) {
        score += artistScore * 2;
        if (artistScore * 2 >= bestSignal) {
          primaryReason = `More from ${art.artist}, an artist in your favorites`;
        }
      }

      if (targetPalettes.length) {
        const palSim = paletteSimilarityScore(targetPalettes.slice(0, 4), art.palette);
        score += palSim * 3.2;
        if (!primaryReason && palSim > 0.65) {
          primaryReason = 'Recommended for harmonious color palette similarity';
        }
      }

      if (recentSearchText) {
        const hay = `${art.title} ${art.style} ${art.category} ${(art.tags || []).join(' ')}`.toLowerCase();
        for (const token of recentSearchText.split(/\s+/)) {
          if (token.length >= 4 && hay.includes(token)) {
            score += 1.2;
            if (!primaryReason) primaryReason = `Matches your recent search interest in "${token}"`;
          }
        }
      }

      const pop = popularityMap[art.id] || 0;
      if (pop > 0) score += Math.min(1.5, pop * 0.15);

      // Slight novelty boost if not yet viewed
      if (!viewedIds.has(art.id)) score += 0.4;

      return {
        artwork: art,
        score,
        reason: primaryReason || `Curated pairing in ${art.category}`,
      };
    })
    .filter((item) => item.score > 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return candidates;
}
