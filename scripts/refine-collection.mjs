import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ARTWORKS_DIR = path.resolve('public/artworks');
const DATA_PATH = path.resolve('src/data/artworks.json');

let artworks = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

// Reclassify obvious category mismatches first
const reclassifyMap = {
  'art-003': 'Nature and still life', // Silver Wine Jug, Ham, and Fruit
  'art-005': 'Landscape', // Mt. Qingbian
  'art-006': 'Religious art', // Virgin and Child Enthroned
  'art-009': 'Religious art', // The Immaculate Conception
  'art-010': 'Figurative and portrait art', // Woman in Profile
  'art-013': 'Religious art', // The Sacrifice of Isaac
  'art-014': 'Landscape', // Landscape - Soami
  'art-015': 'Landscape', // Fishermen-Hermits in Stream and Mountain
  'art-044': 'Figurative and portrait art', // Souvenir of an International Ball
  'art-047': 'Figurative and portrait art', // Susanna Anderson Rose
  'art-048': 'Religious art', // Virgin and Child with Saint Jerome
  'art-050': 'Figurative and portrait art', // Portrait of a Man, Possibly Girolamo Rosati
  'art-067': 'Religious art', // Christ and the Virgin in the House at Nazareth
};

for (const art of artworks) {
  if (reclassifyMap[art.id]) {
    art.category = reclassifyMap[art.id];
    art.categories = [art.category];
  }
}

// Specific verified queries for true Abstract art and true Floral art
const EXTRA_ABSTRACT_ARTISTS = [
  'Kandinsky',
  'Paul Klee',
  'Arthur Dove',
  'Marsden Hartley',
  'Morgan Russell',
  'Stanton Macdonald-Wright',
  'Lyonel Feininger',
  'Piet Mondrian',
  'Georgia O\'Keeffe',
  'August Macke',
  'Franz Marc',
  'Charles Demuth',
  'Stuart Davis',
];

const EXTRA_FLORAL_QUERIES = [
  'Water Lilies',
  'Irises',
  'Bouquet of Flowers',
  'Still Life with Flowers',
  'Chrysanthemums',
  'Peonies',
  'Poppies',
  'Sunflowers',
];

function slugify(str) {
  return String(str).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}
function cleanArtistName(raw) {
  if (!raw) return 'Unknown Artist';
  const firstLine = String(raw).split('\n')[0].trim();
  const parenIdx = firstLine.indexOf('(');
  if (parenIdx > 2) return firstLine.slice(0, parenIdx).trim();
  return firstLine;
}
function rgbToColorFamily(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2 / 255, d = max - min;
  if (l < 0.16) return 'Charcoal & Ink';
  if (l > 0.88 && d < 25) return 'Ivory & Chalk';
  if (d < 22) return 'Warm Neutral';
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  if (h < 22 || h >= 340) return 'Crimson & Terracotta';
  if (h < 58) return 'Gold & Ochre';
  if (h < 160) return 'Emerald & Sage';
  if (h < 255) return 'Cobalt & Ultramarine';
  return 'Violet & Plum';
}
function extractPaletteAndResize(localFilePath) {
  execFileSync('convert', [localFilePath, '-auto-orient', '-resize', '920x920>', '-quality', '84', localFilePath]);
  const info = execFileSync('identify', ['-format', '%w %h', localFilePath], { encoding: 'utf8' }).trim();
  const [wStr, hStr] = info.split(' ');
  const txt = execFileSync('convert', [localFilePath, '-resize', '120x120>', '-colors', '5', '-unique-colors', 'txt:-'], { encoding: 'utf8' });
  const colors = [], colorFamilies = new Set();
  for (const line of txt.split('\n')) {
    const match = line.match(/\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    const hexMatch = line.match(/#[0-9A-Fa-f]{6}/);
    if (match && hexMatch) {
      colors.push(hexMatch[0].toUpperCase());
      colorFamilies.add(rgbToColorFamily(Math.round(Number(match[1])), Math.round(Number(match[2])), Math.round(Number(match[3]))));
    }
  }
  return { width: Number(wStr) || 800, height: Number(hStr) || 600, palette: colors.slice(0, 5), colorFamilies: Array.from(colorFamilies) };
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ArtMindCurator/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function downloadImage(url, outPath) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ArtMindCurator/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('image')) throw new Error('Not image');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 8000) throw new Error('Too small');
  fs.writeFileSync(outPath, buf);
}

async function fetchCMAArtworks(q, limit = 15) {
  const url = `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(q)}&cc0=1&has_image=1&limit=${limit}`;
  const json = await fetchJson(url);
  return (json.data || []).filter((x) => {
    const t = `${x.type || ''} ${x.technique || ''}`.toLowerCase();
    return /paint|oil|watercolor|gouache|tempera|acrylic|pastel|collage/.test(t) && x.images?.web?.url && x.creators?.length;
  }).map((x) => {
    const creator = x.creators?.[0]?.description || '';
    const year = x.creation_date_latest || x.creation_date_earliest || null;
    const desc = x.wall_description || x.description || x.did_you_know || x.fun_fact || '';
    return {
      source: 'Cleveland Museum of Art',
      accessionNumber: x.accession_number || `CMA-${x.id}`,
      title: x.title?.trim(),
      artist: cleanArtistName(creator),
      artistBio: creator,
      date: x.creation_date || (year ? String(year) : 'Date unknown'),
      year: typeof year === 'number' ? year : null,
      medium: x.technique || 'Painting',
      dimensions: x.measurements || 'Dimensions not recorded in source archive',
      department: x.department || 'Modern & Contemporary Collection',
      culture: Array.isArray(x.culture) ? x.culture.join(', ') : null,
      description: desc ? String(desc).replace(/<[^>]+>/g, '').trim() : '',
      sourceUrl: x.url || `https://www.clevelandart.org/art/${x.accession_number || x.id}`,
      license: 'CC0 1.0 Universal (Public Domain)',
      imageUrl: x.images.web.url,
    };
  });
}

async function fetchMetArtworks(q, limit = 10) {
  try {
    const search = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=${encodeURIComponent(q)}&hasImages=true&isPublicDomain=true&limit=${limit}`);
    const out = [];
    for (const id of (search.objectIDs || []).slice(0, limit)) {
      try {
        const d = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);
        if (!d.isPublicDomain || !d.primaryImageSmall || !d.artistDisplayName) continue;
        const m = (d.medium || '').toLowerCase();
        if (!/oil|watercolor|gouache|tempera|acrylic|pastel|paint/.test(m)) continue;
        out.push({
          source: 'The Metropolitan Museum of Art',
          accessionNumber: d.accessionNumber || `MET-${d.objectID}`,
          title: d.title?.trim(),
          artist: d.artistDisplayName.trim(),
          artistBio: d.artistDisplayBio ? `${d.artistDisplayName} (${d.artistDisplayBio})` : d.artistDisplayName,
          date: d.objectDate || 'Date unknown',
          year: typeof d.objectEndDate === 'number' ? d.objectEndDate : null,
          medium: d.medium || 'Painting',
          dimensions: d.dimensions || 'Dimensions not recorded in source archive',
          department: d.department || 'Paintings',
          culture: d.culture || d.artistNationality || null,
          description: '',
          sourceUrl: d.objectURL || `https://www.metmuseum.org/art/collection/search/${d.objectID}`,
          license: 'CC0 1.0 Universal (Open Access Public Domain)',
          imageUrl: d.primaryImageSmall,
        });
      } catch {}
    }
    return out;
  } catch { return []; }
}

async function run() {
  const existingKeys = new Set(artworks.map((a) => `${a.title.toLowerCase()}::${a.artist.toLowerCase()}`));
  const existingAcc = new Set(artworks.map((a) => a.accessionNumber));

  const newAbstract = [];
  for (const q of EXTRA_ABSTRACT_ARTISTS) {
    if (newAbstract.length >= 12) break;
    const candidates = [...(await fetchCMAArtworks(q, 10)), ...(await fetchMetArtworks(q, 8))];
    for (const c of candidates) {
      if (newAbstract.length >= 12) break;
      const key = `${c.title.toLowerCase()}::${c.artist.toLowerCase()}`;
      if (existingKeys.has(key) || existingAcc.has(c.accessionNumber)) continue;
      if (/portrait|madonna|saint|still life with fish|chair/.test(c.title.toLowerCase())) continue;
      if ((c.year && c.year < 1900)) continue;
      existingKeys.add(key);
      existingAcc.add(c.accessionNumber);
      newAbstract.push({ ...c, category: 'Abstract art', style: 'Modernism / Abstraction' });
    }
  }

  const newFloral = [];
  for (const q of EXTRA_FLORAL_QUERIES) {
    if (newFloral.length >= 6) break;
    const candidates = [...(await fetchCMAArtworks(q, 8)), ...(await fetchMetArtworks(q, 6))];
    for (const c of candidates) {
      if (newFloral.length >= 6) break;
      const key = `${c.title.toLowerCase()}::${c.artist.toLowerCase()}`;
      if (existingKeys.has(key) || existingAcc.has(c.accessionNumber)) continue;
      if (!/flower|lilies|iris|rose|peon|popp|bouquet|blossom|sunflower|chrysanthemum/.test(c.title.toLowerCase())) continue;
      existingKeys.add(key);
      existingAcc.add(c.accessionNumber);
      newFloral.push({ ...c, category: 'Flower and floral art', style: 'Floral & Impressionist Painting' });
    }
  }

  const additions = [...newAbstract, ...newFloral];
  let nextNum = artworks.length + 1;
  for (const item of additions) {
    const slug = `${String(nextNum).padStart(3, '0')}-${slugify(item.title)}`;
    const filename = `${slug}.jpg`;
    const localPath = path.join(ARTWORKS_DIR, filename);
    try {
      await downloadImage(item.imageUrl, localPath);
      const { width, height, palette, colorFamilies } = extractPaletteAndResize(localPath);
      if (width < 220 || height < 220) { fs.unlinkSync(localPath); continue; }
      const id = `art-${String(nextNum).padStart(3, '0')}`;
      nextNum += 1;
      artworks.push({
        id,
        slug,
        accessionNumber: item.accessionNumber,
        title: item.title,
        artist: item.artist,
        artistBio: item.artistBio,
        date: item.date,
        year: item.year,
        category: item.category,
        categories: [item.category],
        style: item.style,
        medium: item.medium,
        support: item.medium.toLowerCase().includes('canvas') ? 'Canvas' : item.medium.toLowerCase().includes('paper') ? 'Paper / Board' : 'Traditional support',
        dimensions: item.dimensions,
        department: item.department,
        culture: item.culture,
        palette,
        colorFamilies,
        tags: [item.category.toLowerCase(), item.style.toLowerCase()],
        description: item.description || `${item.title} by ${item.artist} (${item.date}), ${item.medium.toLowerCase()}. Held in ${item.source}.`,
        historicalContext: `Verified public-domain record from ${item.source} (${item.accessionNumber}).`,
        imagePath: `/artworks/${filename}`,
        imageWidth: width,
        imageHeight: height,
        sourceName: item.source,
        sourceUrl: item.sourceUrl,
        license: item.license,
        verificationStatus: 'Verified Museum Open Access',
        relatedIds: [],
      });
      console.log(`Added [${id}] (${item.category}) ${item.title} — ${item.artist}`);
    } catch {
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    }
  }

  // Trim back to crisp 100 artworks keeping balanced distribution across all 6 categories
  const byCat = {
    'Abstract art': artworks.filter((a) => a.category === 'Abstract art'),
    'Landscape': artworks.filter((a) => a.category === 'Landscape'),
    'Flower and floral art': artworks.filter((a) => a.category === 'Flower and floral art'),
    'Nature and still life': artworks.filter((a) => a.category === 'Nature and still life'),
    'Figurative and portrait art': artworks.filter((a) => a.category === 'Figurative and portrait art'),
    'Religious art': artworks.filter((a) => a.category === 'Religious art'),
  };

  const final100 = [];
  const quotas = {
    'Abstract art': 16,
    'Landscape': 17,
    'Flower and floral art': 17,
    'Nature and still life': 17,
    'Figurative and portrait art': 17,
    'Religious art': 16,
  };
  for (const [cat, q] of Object.entries(quotas)) {
    final100.push(...byCat[cat].slice(0, q));
  }

  // Keep only files used by final100
  const usedFiles = new Set(final100.map((a) => path.basename(a.imagePath)));
  for (const f of fs.readdirSync(ARTWORKS_DIR)) {
    if (!usedFiles.has(f)) fs.unlinkSync(path.join(ARTWORKS_DIR, f));
  }

  // Re-index cleanly art-001 .. art-100 and recompute relatedIds
  final100.forEach((a, i) => {
    a.id = `art-${String(i + 1).padStart(3, '0')}`;
  });
  for (const item of final100) {
    item.relatedIds = final100
      .filter((other) => other.id !== item.id && (other.category === item.category || other.style === item.style))
      .sort((a, b) => ((b.artist === item.artist ? 3 : 0) + (b.style === item.style ? 2 : 0) + (b.category === item.category ? 2 : 0)) - ((a.artist === item.artist ? 3 : 0) + (a.style === item.style ? 2 : 0) + (a.category === item.category ? 2 : 0)))
      .slice(0, 6)
      .map((r) => r.id);
  }

  fs.writeFileSync(DATA_PATH, JSON.stringify(final100, null, 2));
  console.log('\nFinal category counts:');
  for (const cat of Object.keys(quotas)) {
    console.log(`  ${cat}: ${final100.filter((a) => a.category === cat).length}`);
  }
  console.log(`Total: ${final100.length}`);
}

run().catch((e) => { console.error(e); process.exit(1); });
