import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ARTWORKS_DIR = path.resolve('public/artworks');
const DATA_OUT = path.resolve('src/data/artworks.json');

fs.mkdirSync(ARTWORKS_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DATA_OUT), { recursive: true });

const CATEGORY_PLAN = [
  {
    category: 'Abstract art',
    target: 16,
    cmaQueries: ['abstract', 'composition', 'geometric', 'cubist', 'non-objective', 'kandinsky', 'mondrian', 'klee', 'dove', 'hartley'],
    metQueries: ['abstract', 'kandinsky', 'mondrian', 'hartley', 'dove'],
  },
  {
    category: 'Landscape',
    target: 17,
    cmaQueries: ['landscape', 'mountain', 'river', 'sunset', 'seascape', 'harbor', 'valley'],
    metQueries: ['landscape', 'cypresses', 'mont sainte-victoire', 'water lilies', 'oxbow'],
  },
  {
    category: 'Flower and floral art',
    target: 17,
    cmaQueries: ['flowers', 'bouquet', 'roses', 'iris', 'poppies', 'floral', 'lilies', 'peonies'],
    metQueries: ['irises', 'roses', 'bouquet', 'flowers', 'peonies'],
  },
  {
    category: 'Nature and still life',
    target: 17,
    cmaQueries: ['still life', 'fruit', 'apples', 'game', 'shell', 'pitcher', 'forest'],
    metQueries: ['still life', 'apples', 'chardin', 'melendez'],
  },
  {
    category: 'Figurative and portrait art',
    target: 17,
    cmaQueries: ['portrait', 'woman', 'man', 'dancer', 'self-portrait', 'figure'],
    metQueries: ['portrait', 'madame x', 'rembrandt portrait', 'degas'],
  },
  {
    category: 'Religious art',
    target: 16,
    cmaQueries: ['virgin', 'madonna', 'crucifixion', 'annunciation', 'saint', 'nativity', 'christ', 'adornation', 'adoration'],
    metQueries: ['annunciation', 'madonna', 'crucifixion', 'el greco', 'nativity'],
  },
];

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function cleanArtistName(raw) {
  if (!raw) return 'Unknown Artist';
  // Remove parenthetical biography when extracting primary name
  const firstLine = String(raw).split('\n')[0].trim();
  const parenIdx = firstLine.indexOf('(');
  if (parenIdx > 2) return firstLine.slice(0, parenIdx).trim();
  return firstLine;
}

function inferStyle(item) {
  const text = `${item.title} ${item.technique} ${item.department} ${item.artist} ${item.date} ${item.description}`.toLowerCase();
  const year = Number(item.year) || 0;
  if (/mondrian|neoplastic|de stijl/.test(text)) return 'De Stijl / Geometric Abstraction';
  if (/kandinsky|expressionis|blaue reiter/.test(text)) return 'Abstract Expressionism / Modernism';
  if (/cubis|braque|picasso|gris|gleizes|villons/.test(text)) return 'Cubism';
  if (/monet|renoir|degas|sisley|pissarro|cassatt|morisot|hassam|impression/.test(text)) return 'Impressionism';
  if (/van gogh|cézanne|cezanne|gauguin|seurat|redon|post-impression/.test(text)) return 'Post-Impressionism';
  if (/el greco|manneris|bronzino|pontormo/.test(text)) return 'Mannerism';
  if (/rembrandt|rubens|caravaggio|zurbarán|zurbaran|velázquez|velazquez|vermeer|baroque|ruysch|kalf|beyeren|heems|de heem/.test(text)) return 'Baroque / Dutch Golden Age';
  if (/botticelli|fra angelico|bellini|titian|mantegna|perugino|raphael|renaissance|florentine|venetian/.test(text)) return 'Renaissance';
  if (/turner|friedrich|cole|bierstadt|church|delacroix|goya|constable|corot|romantic/.test(text)) return 'Romanticism';
  if (/courbet|millet|manet|homer|sargent|realis/.test(text)) return 'Realism';
  if (/tiepolo|boucher|fragonard|rococo|chardin/.test(text)) return 'Rococo / Enlightenment';
  if (/ming|qing|song|yuan|edo|meiji|chinese|japanese|ink on/.test(text)) return 'East Asian Ink & Scroll Painting';
  if (year >= 1910) return 'Modernism';
  if (year >= 1860) return 'Late 19th-Century Painting';
  if (year >= 1800) return '19th-Century Painting';
  if (year >= 1600) return 'Old Master Painting';
  if (year > 0 && year < 1600) return 'Early European Painting';
  return 'Fine Art Painting';
}

function parseSupport(medium) {
  const m = String(medium || '').toLowerCase();
  if (m.includes('canvas')) return 'Canvas';
  if (m.includes('panel') || m.includes('wood') || m.includes('oak') || m.includes('poplar')) return 'Wood panel';
  if (m.includes('paper') || m.includes('cardboard') || m.includes('board')) return 'Paper / Board';
  if (m.includes('silk')) return 'Silk';
  if (m.includes('copper') || m.includes('metal')) return 'Metal / Copper';
  if (m.includes('linen')) return 'Linen';
  return 'Traditional support';
}

function rgbToColorFamily(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2 / 255;
  const d = max - min;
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
  // Resize if wider than 920px so assets stay crisp & lightweight
  execFileSync('convert', [localFilePath, '-auto-orient', '-resize', '920x920>', '-quality', '84', localFilePath]);
  const info = execFileSync('identify', ['-format', '%w %h', localFilePath], { encoding: 'utf8' }).trim();
  const [wStr, hStr] = info.split(' ');
  const width = Number(wStr) || 800;
  const height = Number(hStr) || 600;

  const txt = execFileSync('convert', [localFilePath, '-resize', '120x120>', '-colors', '5', '-unique-colors', 'txt:-'], { encoding: 'utf8' });
  const colors = [];
  const colorFamilies = new Set();
  for (const line of txt.split('\n')) {
    const match = line.match(/\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    const hexMatch = line.match(/#[0-9A-Fa-f]{6}/);
    if (match && hexMatch) {
      const r = Math.round(Number(match[1]));
      const g = Math.round(Number(match[2]));
      const b = Math.round(Number(match[3]));
      colors.push(hexMatch[0].toUpperCase());
      colorFamilies.add(rgbToColorFamily(r, g, b));
    }
  }
  return {
    width,
    height,
    palette: colors.slice(0, 5),
    colorFamilies: Array.from(colorFamilies),
  };
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ArtMindCurator/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadImage(url, outPath) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ArtMindCurator/1.0' } });
  if (!res.ok) throw new Error(`Image HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('image')) throw new Error(`Not an image: ${ct}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 8000) throw new Error(`Image too small (${buf.length} bytes)`);
  fs.writeFileSync(outPath, buf);
}

function isGoodPaintingCandidate(rec) {
  const title = (rec.title || '').toLowerCase();
  const tech = (rec.technique || '').toLowerCase();
  if (!title || title === 'untitled' && !rec.artist) return false;
  if (/fragment|frame|study for|verso|reverse|sketchbook|album leaf|textile|tapestry|vase|bowl|dish|plate/.test(title)) {
    // Allow "vase of flowers" or "still life with bowl"
    if (!/flower|still life|bouquet|iris|rose|peon|fruit|apple/.test(title)) return false;
  }
  if (/ceramic|porcelain|tapestry|embroidery|glass|silver|bronze|sculpture|photograph/.test(tech)) return false;
  return true;
}

async function queryCMA(q, limit = 25) {
  const url = `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(q)}&type=Painting&cc0=1&has_image=1&limit=${limit}`;
  const json = await fetchJson(url);
  return (json.data || []).map((x) => {
    const imgUrl = x.images?.web?.url;
    const creator = x.creators?.[0]?.description || '';
    const artist = cleanArtistName(creator);
    const description = x.wall_description || x.description || x.did_you_know || x.fun_fact || '';
    const year = x.creation_date_latest || x.creation_date_earliest || null;
    return {
      source: 'Cleveland Museum of Art',
      sourceId: `cma-${x.id}`,
      accessionNumber: x.accession_number || `CMA-${x.id}`,
      title: x.title?.trim(),
      artist,
      artistBio: creator,
      date: x.creation_date || (year ? String(year) : 'Date unknown'),
      year: typeof year === 'number' ? year : null,
      technique: x.technique || 'Painting',
      dimensions: x.measurements || null,
      department: x.department || null,
      culture: Array.isArray(x.culture) ? x.culture.join(', ') : null,
      description: description ? String(description).replace(/<[^>]+>/g, '').trim() : '',
      sourceUrl: x.url || `https://www.clevelandart.org/art/${x.accession_number || x.id}`,
      license: 'CC0 1.0 Universal (Public Domain)',
      imageUrl: imgUrl,
    };
  }).filter((x) => x.imageUrl && x.title && x.artist !== 'Unknown Artist' && isGoodPaintingCandidate(x));
}

async function queryMet(q, limit = 15) {
  const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=${encodeURIComponent(q)}&hasImages=true&isPublicDomain=true&medium=Paintings&limit=${limit}`;
  let searchRes;
  try {
    searchRes = await fetchJson(searchUrl);
  } catch {
    return [];
  }
  const ids = (searchRes.objectIDs || []).slice(0, limit);
  const items = [];
  for (const id of ids) {
    try {
      const d = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);
      if (!d.isPublicDomain || !d.primaryImageSmall) continue;
      if (!d.artistDisplayName) continue;
      const rec = {
        source: 'The Metropolitan Museum of Art',
        sourceId: `met-${d.objectID}`,
        accessionNumber: d.accessionNumber || `MET-${d.objectID}`,
        title: d.title?.trim(),
        artist: d.artistDisplayName.trim(),
        artistBio: d.artistDisplayBio ? `${d.artistDisplayName} (${d.artistDisplayBio})` : d.artistDisplayName,
        date: d.objectDate || (d.objectEndDate ? String(d.objectEndDate) : 'Date unknown'),
        year: typeof d.objectEndDate === 'number' ? d.objectEndDate : null,
        technique: d.medium || 'Painting',
        dimensions: d.dimensions || null,
        department: d.department || null,
        culture: d.culture || d.artistNationality || null,
        description: '',
        sourceUrl: d.objectURL || `https://www.metmuseum.org/art/collection/search/${d.objectID}`,
        license: 'CC0 1.0 Universal (Open Access Public Domain)',
        imageUrl: d.primaryImageSmall,
      };
      if (isGoodPaintingCandidate(rec)) items.push(rec);
    } catch {
      // ignore single object fetch error
    }
  }
  return items;
}

function classifyAdditionalCategories(rec, primary) {
  const text = `${rec.title} ${rec.description} ${rec.technique}`.toLowerCase();
  const extra = [];
  if (primary !== 'Landscape' && /landscape|mountain|river|sea|harbor|sky|valley|field|garden/.test(text)) extra.push('Landscape');
  if (primary !== 'Flower and floral art' && /flower|rose|iris|lily|lilies|bouquet|blossom|floral|peony/.test(text)) extra.push('Flower and floral art');
  if (primary !== 'Nature and still life' && /still life|fruit|apple|peach|jug|pitcher|bird|forest|tree|shell/.test(text)) extra.push('Nature and still life');
  if (primary !== 'Figurative and portrait art' && /portrait|woman|man|girl|boy|dancer|figure|seated|standing/.test(text)) extra.push('Figurative and portrait art');
  if (primary !== 'Religious art' && /virgin|madonna|saint|christ|annunciation|nativity|crucifixion|angel|biblical/.test(text)) extra.push('Religious art');
  if (primary !== 'Abstract art' && /abstract|geometric|composition|non-objective|cubist|supremat/.test(text)) extra.push('Abstract art');
  return extra.slice(0, 2);
}

function buildTags(rec, style, primaryCategory) {
  const tags = new Set();
  tags.add(primaryCategory.toLowerCase());
  tags.add(style.toLowerCase());
  const text = `${rec.title} ${rec.technique} ${rec.description}`.toLowerCase();
  const keywords = ['oil', 'canvas', 'panel', 'watercolor', 'tempera', 'ink', 'landscape', 'portrait', 'floral', 'flowers', 'still life', 'abstract', 'geometric', 'religious', 'gold', 'blue', 'mountain', 'sea', 'garden', 'light', 'night', 'interior'];
  for (const kw of keywords) {
    if (text.includes(kw)) tags.add(kw);
  }
  return Array.from(tags).slice(0, 8);
}

async function run() {
  const seenSourceIds = new Set();
  const seenTitles = new Set();
  const curated = [];

  for (const plan of CATEGORY_PLAN) {
    let countForCat = 0;
    const pool = [];

    for (const q of plan.cmaQueries) {
      if (pool.length >= plan.target * 2) break;
      try {
        const res = await queryCMA(q, 20);
        pool.push(...res);
      } catch (e) {
        console.warn(`CMA query ${q} failed:`, e.message);
      }
    }

    if (pool.length < plan.target + 6) {
      for (const q of plan.metQueries) {
        if (pool.length >= plan.target * 2) break;
        try {
          const res = await queryMet(q, 12);
          pool.push(...res);
        } catch (e) {
          console.warn(`Met query ${q} failed:`, e.message);
        }
      }
    }

    for (const candidate of pool) {
      if (countForCat >= plan.target) break;
      const titleKey = `${candidate.title.toLowerCase()}::${candidate.artist.toLowerCase()}`;
      if (seenSourceIds.has(candidate.sourceId) || seenTitles.has(titleKey)) continue;

      const idx = curated.length + 1;
      const slug = `${String(idx).padStart(3, '0')}-${slugify(candidate.title)}`;
      const filename = `${slug}.jpg`;
      const localPath = path.join(ARTWORKS_DIR, filename);

      try {
        await downloadImage(candidate.imageUrl, localPath);
        const { width, height, palette, colorFamilies } = extractPaletteAndResize(localPath);
        if (width < 220 || height < 220) {
          fs.unlinkSync(localPath);
          continue;
        }
        seenSourceIds.add(candidate.sourceId);
        seenTitles.add(titleKey);
        countForCat += 1;

        const style = inferStyle(candidate);
        const additionalCategories = classifyAdditionalCategories(candidate, plan.category);
        const tags = buildTags(candidate, style, plan.category);
        const fallbackDesc = `${candidate.title} by ${candidate.artist}${candidate.date ? ` (${candidate.date})` : ''}, executed in ${candidate.technique.toLowerCase()}. Held in the collection of ${candidate.source}.`;

        curated.push({
          id: `art-${String(idx).padStart(3, '0')}`,
          slug,
          accessionNumber: candidate.accessionNumber,
          title: candidate.title,
          artist: candidate.artist,
          artistBio: candidate.artistBio,
          date: candidate.date,
          year: candidate.year,
          category: plan.category,
          categories: [plan.category, ...additionalCategories],
          style,
          medium: candidate.technique,
          support: parseSupport(candidate.technique),
          dimensions: candidate.dimensions || 'Dimensions not recorded in source archive',
          department: candidate.department || 'Painting Collection',
          culture: candidate.culture || null,
          palette,
          colorFamilies,
          tags,
          description: candidate.description || fallbackDesc,
          historicalContext: candidate.description
            ? `Catalogued by ${candidate.source} (${candidate.accessionNumber}).`
            : `Verified public-domain record from ${candidate.source} (${candidate.accessionNumber}). Historical essay not supplied in upstream archive.`,
          imagePath: `/artworks/${filename}`,
          imageWidth: width,
          imageHeight: height,
          sourceName: candidate.source,
          sourceUrl: candidate.sourceUrl,
          license: candidate.license,
          verificationStatus: 'Verified Museum Open Access',
          relatedIds: [],
        });
        console.log(`[${curated.length}/100] (${plan.category}) ${candidate.title} — ${candidate.artist} [${width}x${height}]`);
      } catch (err) {
        if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
      }
    }
  }

  // Link related artworks by category/style overlap
  for (const item of curated) {
    const related = curated
      .filter((other) => other.id !== item.id && (other.category === item.category || other.style === item.style))
      .sort((a, b) => {
        const aScore = (a.style === item.style ? 2 : 0) + (a.category === item.category ? 2 : 0) + (a.artist === item.artist ? 3 : 0);
        const bScore = (b.style === item.style ? 2 : 0) + (b.category === item.category ? 2 : 0) + (b.artist === item.artist ? 3 : 0);
        return bScore - aScore;
      })
      .slice(0, 6)
      .map((r) => r.id);
    item.relatedIds = related;
  }

  fs.writeFileSync(DATA_OUT, JSON.stringify(curated, null, 2));
  console.log(`\nSuccessfully curated ${curated.length} verified CC0 paintings to ${DATA_OUT}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
