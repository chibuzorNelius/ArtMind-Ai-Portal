import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPersonalizedRecommendations } from './recommendations.js';

const ARTWORKS = [
  { id: 'a1', title: 'Spring Flowers', artist: 'Claude Monet', category: 'Flower and floral art', style: 'Impressionism', palette: ['#3B82F6', '#FDE047'] },
  { id: 'a2', title: 'Water Lilies', artist: 'Claude Monet', category: 'Flower and floral art', style: 'Impressionism', palette: ['#2563EB', '#4ADE80'] },
  { id: 'a3', title: 'Rocky Landscape', artist: 'Thomas Gainsborough', category: 'Landscape', style: 'Romanticism', palette: ['#365314', '#78350F'] },
  { id: 'a4', title: 'Composition', artist: 'Piet Mondrian', category: 'Abstract art', style: 'De Stijl', palette: ['#1E3A8A', '#DC2626'] },
];

test('cold-start user receives introductory cross-category highlights with explanations', () => {
  const recs = buildPersonalizedRecommendations({ artworks: ARTWORKS, limit: 4 });
  assert.equal(recs.length, 3); // 3 unique categories in ARTWORKS
  assert.ok(recs[0].reason.includes('Introductory collection highlight'));
});

test('user with Monet Impressionist favorite receives grounded explanation and excludes favorited item', () => {
  const recs = buildPersonalizedRecommendations({
    artworks: ARTWORKS,
    favorites: [{ artworkId: 'a1' }],
    limit: 3,
  });
  assert.ok(!recs.some((r) => r.artwork.id === 'a1'));
  assert.equal(recs[0].artwork.id, 'a2');
  assert.ok(recs[0].reason.includes('Claude Monet'));
});
