# ArtMind AI Portal

An intelligent digital art museum and painting discovery platform built with **React, Vite, JavaScript (JSX), Express, Firebase Firestore/Auth, and the Google GenAI SDK (`@google/genai`)**.

---

## 1. Curated Artwork Collection (100 Verified Public-Domain Paintings)

ArtMind includes **100 verified CC0 public-domain paintings** sourced from:
- **The Cleveland Museum of Art Open Access API** (`CC0 1.0 Universal`)
- **The Metropolitan Museum of Art Open Access API** (`CC0 1.0 Universal`)

Balanced distribution across 6 disciplines:
- **Abstract art** (16 works)
- **Landscape** (17 works)
- **Flower and floral art** (17 works)
- **Nature and still life** (17 works)
- **Figurative and portrait art** (17 works)
- **Religious art** (16 works)

All images are stored locally under `public/artworks/*.jpg` with pixel-extracted RGB hex palettes and color families in `src/data/artworks.json`.

---

## 2. Architecture Overview

```
+-------------------------------------------------------------------+
|                     React + Vite Frontend (JSX)                   |
|  GalleryView · ArtworkDetailModal · AiRecognitionView             |
|  ArtAssistantView · FloatingAiAssistant · DashboardView           |
|  AnalyticsView                                                    |
+-----------------------+--------------------------+----------------+
                        |                          |
         REST / JSON    |                          | Firebase Web SDK
                        v                          v
+-------------------------------+    +------------------------------+
|  Express Server (server.js)   |    | Firebase Auth & Firestore    |
|  + server/aiProvider.js       |    | - Google Sign-In Popup       |
|  + server/security.js         |    | - /users/{uid}               |
|  - /api/artworks              |    | - /users/{uid}/favorites     |
|  - /api/search/interpret      |    | - /users/{uid}/history       |
|  - /api/ai/analyze-image      |    | - /users/{uid}/collections  |
|  - /api/ai/artwork-insight    |    | - /users/{uid}/analyses      |
|  - /api/ai/assistant (/stream)|    +------------------------------+
|  - /api/ai/recommendations    |
|  - /api/analytics*            |
+---------------+---------------+
                |  Server-side only (GEMINI_API_KEY in .env)
                v
+-------------------------------+
|  Google Gemini (@google/genai)|
|  - gemini-3.5-flash-lite      |
|    (Streaming Chat, Vision)   |
|  - gemini-embedding-2         |
|    (Semantic Similarity)      |
+-------------------------------+
```

---

## 3. Actual AI & Algorithmic Methods Used

1. **Natural-Language Discovery (`/api/search/interpret` + `src/utils/catalogueEngine.js`)**:
   - Instant deterministic baseline (`parseNaturalQuery`, `scoreArtworkRelevance`) runs locally on every keystroke.
   - Smart Search calls `gemini-3.5-flash-lite` via `ai.interactions.create` with structured JSON `response_format` and LRU query caching. Falls back transparently to deterministic matching when `GEMINI_API_KEY` is unavailable or rate-limited.
2. **AI Image Recognition & Similarity Retrieval (`/api/ai/analyze-image`)**:
   - Compresses large uploaded images client-side (`max 1024px` JPEG) and validates MIME type (`JPEG`/`PNG`/`WebP`), 6 MB size limit, base64 syntax, and file magic bytes on the backend (`server/security.js`).
   - Uses `gemini-3.5-flash-lite` multimodal image input (`ai.interactions.create` with strict JSON schema) to estimate style/movement with an explicit confidence caveat, subject matter, dominant pigments, and visual traits.
   - Uses `gemini-embedding-2` (`ai.models.embedContent`) embeddings of the visual analysis matched against cached catalogue embeddings (`data/catalogue-embeddings.json`), blended `0.65 / 0.35` with RGB palette & metadata ranking (`rankSimilarByMetadataAndPalette`), falling back gracefully when embeddings are uncached.
3. **Personalized Recommendations (`/api/ai/recommendations` + `src/utils/recommendations.js`)**:
   - Cold-start visitors receive introductory cross-discipline highlights deterministically.
   - Active users receive instant baseline recommendations upgraded by Gemini (`gemini-3.5-flash-lite`) curated picks grounded strictly in the 100-work catalogue (cached in memory for 15 minutes per preference signature).
4. **AI Art Assistant (`/api/ai/assistant/stream` & `/api/ai/assistant`)**:
   - Retrieval-augmented generation (RAG) over `src/data/artworks.json`: retrieves up to 6 relevant artworks plus up to 2 user-pinned comparison works and streams grounded responses live over SSE (`stream: true`). Accessible globally via the floating AI launcher and dedicated Art Assistant page.
5. **Document Export (`src/services/exportService.js`)**:
   - Client-side PDF (`jspdf`) and Word (`docx`) generation embedding the public-domain artwork image, accession metadata, palette hexes, verified archive description, and optional AI commentary.

---

## 4. Environment Variables & Deployment Guide

### Environment Variables (`.env`)
Copy `.env.example` to `.env` in the project root (never commit `.env` to source control):
- `GEMINI_API_KEY` *(required for AI features)* — Your Google Gemini API key (server-side only; never exposed to browser bundles).
- `GEMINI_CHAT_MODEL` *(optional, default `gemini-3.5-flash-lite`)*
- `GEMINI_VISION_MODEL` *(optional, default `gemini-3.5-flash-lite`)*
- `GEMINI_EMBEDDING_MODEL` *(optional, default `gemini-embedding-2`)*
- `GEMINI_TIMEOUT_MS` *(optional, default `60000`, min floor `45000`)*
- `PORT` *(optional, default `3000`)*
- `NODE_ENV` *(`development` or `production`)*

### Local Development & Verification Commands
- Install dependencies: `npm install` (or `bun install`)
- Run all unit tests: `npm test`
- Lint JS/JSX and `firestore.rules`: `npm run lint`
- Run development server: `npm run dev`
- Build production bundle: `npm run build`
- Start production server: `npm start`

### Production Hosting Notes
- **Runtime requirements**: Designed for a Node.js server host (e.g., Render, Railway, Fly.io, Cloud Run, or a VPS) because `server.js` runs Express + stateful file caches (`data/`). Static-only hosts (GitHub Pages / plain S3) cannot run `/api/*` routes.
- **Read-only filesystem fallback**: If `./data` is not writable in a container, `server.js` automatically falls back to `os.tmpdir()/artmind-data` for runtime caches (`analytics.json`, `insights-cache.json`, `catalogue-embeddings.json`), though ephemeral containers reset `/tmp` on restart.
- **Firebase Console setup for custom domains**: If deploying to a new domain or using your own Firebase project, update `firebase-applet-config.json`, deploy `firestore.rules` and `firestore.indexes.json`, and add your production hostname to **Firebase Authentication → Settings → Authorized domains**.
