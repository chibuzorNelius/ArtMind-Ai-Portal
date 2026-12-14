# ArtMind AI Portal

An intelligent digital art museum and painting discovery platform built with **React, Vite, JavaScript (JSX), Express, Firebase Firestore/Auth, and the Google GenAI SDK (`@google/genai`)**.

---

## 1. Curated Artwork Collection (100 Verified Public-Domain Paintings)

ArtMind includes **100 verified CC0 public-domain paintings** sourced from:
- **The Cleveland Museum of Art Open Access API** (`CC0 1.0 Universal`)
- **The Metropolitan Museum of Art Open Access API** (`CC0 1.0 Universal`)

Balanced distribution across the 6 project disciplines:
- **Abstract art** (16 works — e.g., Piet Mondrian, Paul Klee, Georgia O'Keeffe, Charles Demuth, María Blanchard, August Macke)
- **Landscape** (17 works — e.g., Thomas Cole, Frederic Edwin Church, Jacob van Ruisdael, Thomas Gainsborough, Robert S. Duncanson, Bada Shanren)
- **Flower and floral art** (17 works — e.g., Claude Monet, Odilon Redon, Henri Fantin-Latour, Pierre-Auguste Renoir, Ambrosius Bosschaert, Sesshū Tōyō)
- **Nature and still life** (17 works — e.g., Jean-Siméon Chardin, Willem Kalf, Luis Meléndez, Abraham van Beyeren, Chaïm Soutine, Preston Dickinson)
- **Figurative and portrait art** (17 works — e.g., Rembrandt van Rijn, Diego Velázquez, John Singer Sargent, Frans Hals, Peter Paul Rubens, Amedeo Modigliani)
- **Religious art** (16 works — e.g., Leonardo da Vinci, Sandro Botticelli, Fra Angelico, Fra Filippo Lippi, Hans Memling, Francisco de Zurbarán)

All images are stored locally under `public/artworks/*.jpg` (optimized via ImageMagick, with RGB dominant hex palettes extracted directly from image pixels) and catalogued in `src/data/artworks.json`.

---

## 2. Architecture Overview

```
+-------------------------------------------------------------------+
|                     React + Vite Frontend (JSX)                   |
|  GalleryView · ArtworkDetailModal · AiRecognitionView             |
|  ArtAssistantView · DashboardView · AnalyticsView                 |
+-----------------------+--------------------------+----------------+
                        |                          |
         REST / JSON    |                          | Firebase Web SDK
                        v                          v
+-------------------------------+    +------------------------------+
|     Express Server (server.js)|    | Firebase Auth & Firestore    |
|  - /api/artworks              |    | - Google Sign-In Popup       |
|  - /api/search/interpret      |    | - /users/{uid}               |
|  - /api/ai/analyze-image      |    | - /users/{uid}/favorites     |
|  - /api/ai/artwork-insight    |    | - /users/{uid}/history       |
|  - /api/ai/assistant          |    | - /users/{uid}/collections  |
|  - /api/analytics             |    | - /users/{uid}/analyses      |
+---------------+---------------+    +------------------------------+
                |
                v
+-------------------------------+
|  Google GenAI SDK (@google/genai)
|  - gemini-4-hydrogen (Vision, Chat, Structured Intent)
|  - gemini-embedding-2 (Multimodal Embeddings for Visual Similarity)
+-------------------------------+
```

---

## 3. Logical Data Model

- **Catalogue Entity (`src/data/artworks.json`)**: `id`, `slug`, `accessionNumber`, `title`, `artist`, `artistBio`, `date`, `year`, `category`, `categories`, `style`, `medium`, `support`, `dimensions`, `department`, `culture`, `palette`, `colorFamilies`, `tags`, `description`, `historicalContext`, `imagePath`, `imageWidth`, `imageHeight`, `sourceName`, `sourceUrl`, `license`, `verificationStatus`, `relatedIds`.
- **Firestore User Entities (`firebase-blueprint.json`, enforced by `firestore.rules`)**:
  - `/users/{userId}` — `UserProfile`
  - `/users/{userId}/favorites/{artworkId}` — `FavoriteArtwork` (keyed by `artworkId` to prevent duplicates)
  - `/users/{userId}/history/{artworkId}` — `ViewedArtwork` (`viewCount`, `viewedAt`)
  - `/users/{userId}/collections/{collectionId}` — `CuratedCollection` (`name`, `notes`, bounded `artworkIds`)
  - `/users/{userId}/analyses/{analysisId}` — `ImageAnalysisRecord`
- **Server Interaction Log (`data/analytics.json`)**: Records genuine views, favorites, searches, AI analyses, assistant queries, and document exports with ISO timestamps.

---

## 4. Actual AI & Algorithmic Methods Used

1. **Natural-Language Discovery (`/api/search/interpret` + `src/utils/catalogueEngine.js`)**:
   - Deterministic baseline: `parseNaturalQuery` extracts color families, categories, styles, and tokens, scoring title/artist/tag/description/palette matches.
   - AI semantic query interpretation: `gemini-4-hydrogen` with structured `responseSchema` parses expressions (e.g., `"Paintings with blue and gold"`) into structured museum filter intents. If `GEMINI_API_KEY` is unavailable, falls back transparently to deterministic matching.
2. **AI Image Recognition & Visual Similarity (`/api/ai/analyze-image`)**:
   - Validates JPEG/PNG/WebP MIME type and 6 MB limit on both client and server.
   - Uses `gemini-4-hydrogen` multimodal vision (`inlineData` + JSON schema) to estimate style/movement (with explicit confidence caveat), category, subject matter, dominant pigments, and visual traits.
   - **Similarity Retrieval**: Computes multimodal embeddings (`gemini-embedding-2`) for the uploaded image + description and ranks cosine similarity against cached catalogue embeddings (`data/catalogue-embeddings.json`), blended with RGB palette distance and metadata overlap (`rankSimilarByMetadataAndPalette`). Falls back honestly to metadata + RGB palette distance if embeddings are unavailable.
3. **Personalized Recommendations (`src/utils/recommendations.js`)**:
   - Weighted signal model combining favorited categories/styles/artists, viewed history, dominant palette proximity, recent search tokens, and recorded popularity, returning human-readable reasons. Cold-start visitors receive introductory cross-discipline highlights rather than random picks.
4. **AI Art Assistant (`/api/ai/assistant`)**:
   - Retrieval-augmented generation (RAG) over `src/data/artworks.json`: retrieves relevant catalogue records + up to 2 user-pinned comparison artworks and instructs `gemini-4-hydrogen` to separate verified museum facts from AI commentary and return valid clickable `referencedArtworkIds`.
5. **Document Export (`src/services/exportService.js`)**:
   - Client-side PDF (`jspdf`) and Word (`docx`) generation embedding the public-domain CC0 image, accession metadata, palette hexes, verified description, optional AI commentary, and source attribution.

---

## 5. Setup, Verification, and Deployment

### Environment Variables (`.env.example`)
- `GEMINI_API_KEY` — Server-side Gemini API key (configured via Secrets in AI Studio or `.env`).
- `APP_URL` — Application base URL.
- `PORT` — Server port (`3000`).

### Commands
- Install dependencies: `npm install`
- Run unit tests: `node --test src/utils/*.test.js`
- Lint JS/JSX and `firestore.rules`: `npm run lint`
- Run development server: `npm run dev`
- Build production bundle: `npm run build`
- Start production server: `npm start`

### Known Scope & Limitations
- Guest visitors persist favorites, history, collections, and analyses in browser `localStorage`; signing in with Google enables cross-device persistence in Firebase Firestore.
- AI Image Recognition, AI Curatorial Commentary, Smart Query Interpretation, and the AI Art Assistant require `GEMINI_API_KEY` on the server; when absent or rate-limited, endpoints return explicit errors or transparent deterministic fallbacks rather than fabricated AI results.
- Global analytics strictly reflect recorded interactions since server initialization with zero synthetic traffic.

---

## 6. Demonstration Video Recording Guide

1. **Gallery Discovery (0:00–0:45)**: Show the Exhibition Hero, browse categories (`Abstract art` through `Religious art`), open **Refine Filters**, filter by movement/pigment, and test natural-language search (`"Paintings with blue and gold"`).
2. **Accession Detail & Export (0:45–1:30)**: Open a painting, inspect zoom in the dark viewing room, review accession metadata & dominant palette, toggle **Save to Favorites**, generate **AI Curatorial Commentary**, and export **PDF** / **Word (.docx)**.
3. **AI Image Recognition (1:30–2:15)**: Navigate to **AI Recognition**, upload a painting (or load the sample canvas), run **Analyze Painting**, and inspect style prediction, confidence caveat, and **Similar Paintings in ArtMind**.
4. **AI Art Assistant (2:15–2:55)**: Open **Art Assistant**, select two artworks to compare side by side, ask a technique/comparison question, and click a referenced artwork card in the response.
5. **Collector Dashboard & Analytics (2:55–3:30)**: Visit **Dashboard** to view Favorites, Recently Viewed, Personalized Recommendations, and Custom Collections, then open **Analytics** to inspect live recorded interaction metrics.
