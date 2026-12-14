import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNaturalQuery,
  filterAndSortArtworks,
  extractFacets,
  paletteSimilarityScore,
  rankSimilarByMetadataAndPalette,
  cosineSimilarity,
} from './catalogueEngine.js';

const SAMPLE = [
  {
    id: 'art-001',
    title: 'Composition with Red, Yellow, and Blue',
    artist: 'Piet Mondrian',
    year: 1927,
    category: 'Abstract art',
    categories: ['Abstract art'],
    style: 'De Stijl / Geometric Abstraction',
    medium: 'Oil on canvas',
    support: 'Canvas',
    palette: ['#1E3A8A', '#D97706', '#991B1B', '#F5F5F4'],
    colorFamilies: ['Cobalt & Ultramarine', 'Gold & Ochre', 'Crimson & Terracotta'],
    tags: ['abstract', 'geometric', 'blue', 'gold'],
    description: 'Primary colors and black grid.',
  },
  {
    id: 'art-002',
    title: 'Twilight in the Wilderness',
    artist: 'Frederic Edwin Church',
    year: 1860,
    category: 'Landscape',
    categories: ['Landscape'],
    style: 'Romanticism',
    medium: 'Oil on canvas',
    support: 'Canvas',
    palette: ['#9A3412', '#D97706', '#1C1917'],
    colorFamilies: ['Crimson & Terracotta', 'Gold & Ochre', 'Charcoal & Ink'],
    tags: ['landscape', 'mountain', 'sunset'],
    description: 'Glowing mountain landscape at dusk.',
  },
  {
    id: 'art-003',
    title: 'Coronation of the Virgin',
    artist: 'Fra Angelico',
    year: 1425,
    category: 'Religious art',
    categories: ['Religious art'],
    style: 'Renaissance',
    medium: 'Tempera and gold on wood panel',
    support: 'Wood panel',
    palette: ['#1E3A8A', '#F59E0B', '#FEF3C7'],
    colorFamilies: ['Cobalt & Ultramarine', 'Gold & Ochre'],
    tags: ['religious', 'gold', 'blue', 'renaissance'],
    description: 'Renaissance devotional panel with gold leaf and ultramarine.',
  },
];

test('parseNaturalQuery extracts colors, categories, and styles', () => {
  const q1 = parseNaturalQuery('Paintings with blue and gold');
  assert.ok(q1.inferredColors.includes('Cobalt & Ultramarine'));
  assert.ok(q1.inferredColors.includes('Gold & Ochre'));

  const q2 = parseNaturalQuery('Renaissance religious paintings');
  assert.ok(q2.inferredCategories.includes('Religious art'));
  assert.ok(q2.inferredStyles.includes('Renaissance'));
});

test('filterAndSortArtworks filters by category, color, and natural query', () => {
  const byQuery = filterAndSortArtworks(SAMPLE, { query: 'Renaissance religious paintings' });
  assert.equal(byQuery[0].id, 'art-003');

  const byColor = filterAndSortArtworks(SAMPLE, { colorFamily: 'Cobalt & Ultramarine' });
  assert.equal(byColor.length, 2);

  const sortedDate = filterAndSortArtworks(SAMPLE, { sortBy: 'date-asc' });
  assert.deepEqual(sortedDate.map((x) => x.id), ['art-003', 'art-002', 'art-001']);
});

test('extractFacets counts categories and supports accurately', () => {
  const facets = extractFacets(SAMPLE);
  const abs = facets.categories.find((c) => c.name === 'Abstract art');
  assert.equal(abs.count, 1);
  assert.ok(facets.supports.some((s) => s.name === 'Canvas' && s.count === 2));
});

test('paletteSimilarityScore and cosineSimilarity behave monotonically', () => {
  const identical = paletteSimilarityScore(['#1E3A8A', '#F59E0B'], ['#1E3A8A', '#F59E0B']);
  const distant = paletteSimilarityScore(['#000000'], ['#FFFFFF']);
  assert.ok(identical > 0.99);
  assert.ok(distant < 0.05);

  assert.ok(Math.abs(cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test('rankSimilarByMetadataAndPalette orders strongest match first', () => {
  const ranked = rankSimilarByMetadataAndPalette(
    {
      likelyCategory: 'Religious art',
      likelyStyle: 'Renaissance',
      dominantHexes: ['#1E3A8A', '#F59E0B'],
      keywords: ['gold', 'ultramarine'],
    },
    SAMPLE,
    2,
  );
  assert.equal(ranked[0].artwork.id, 'art-003');
});
