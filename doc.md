# ArtMind AI Portal — Technical & Project Documentation

This document provides the complete technical reference, architecture guide, security specification, data model, verification log, and deployment manual for **ArtMind AI Portal**.

---

## 1. Project Overview & Goals

**ArtMind AI Portal** is an intelligent digital art museum, painting discovery platform, and collector study workspace built around verified open-access museum holdings and server-side Google Gemini AI capabilities.

### Core Objectives
1. **Curated Visual Discovery**: Enable visitors to explore verified CC0 public-domain paintings across six core visual disciplines using instant structured filtering, sorting, deep-linkable accession sheets, and natural-language queries.
2. **Responsible Multimodal AI**: Provide AI painting recognition, curatorial interpretation, personalized recommendations, and conversational guidance powered by Google Gemini on the backend—while explicitly separating verified archival facts from probabilistic AI commentary.
3. **Cloud-Backed Collector Workspace**: Persist favorites, viewing history, curated collections, and image-recognition records cleanly in Firebase Cloud Firestore for signed-in Google users, with transparent `localStorage` continuity for guest visitors.
4. **Submission & Production Readiness**: Maintain strict secret isolation (`GEMINI_API_KEY` stays strictly server-side), clean error boundaries, real recorded interaction analytics, PDF/DOCX archival exports, and portable Node.js + Vite hosting.

---

## 2. System Architecture

ArtMind runs as a unified Node.js/Express application serving both the backend API routes (`/api/*`) and the React/Vite single-page application (Vite dev middleware when `NODE_ENV !== 'production'`, static `dist/` bundle when `NODE_ENV === 'production'`).

```
+-------------------------------------------------------------------------+
|                       Browser Client (React 19 + Vite)                  |
|  Views: GalleryView · AiRecognitionView · ArtAssistantView              |
|         DashboardView · AnalyticsView · ArtworkDetailModal              |
|         FloatingAiAssistant · TopBar · Footer · ErrorBoundary           |
+----------------------------+-----------------------------+--------------+
                             |                             |
             REST / JSON/SSE |                             | Firebase Web SDK
             (/api/* routes) |                             | (Client Auth & DB)
                             v                             v
+----------------------------------------+   +----------------------------+
|       Express Server (server.js)       |   |  Firebase Auth & Firestore |
|  - server/aiProvider.js                |   |  - Google Sign-In Popup    |
|  - server/security.js                  |   |  - /users/{uid}            |
|  - src/utils/catalogueEngine.js        |   |  - .../favorites/{id}      |
|  - data/analytics.json                 |   |  - .../history/{id}        |
|  - data/insights-cache.json            |   |  - .../collections/{id}    |
|  - data/catalogue-embeddings.json      |   |  - .../analyses/{id}       |
+--------------------+-------------------+   +----------------------------+
                     |
                     | @google/genai (server-side GEMINI_API_KEY only)
                     v
+----------------------------------------+
|          Google Gemini API             |
|  - gemini-3.5-flash-lite               |
|    (Interactions API: JSON + SSE Chat) |
|  - gemini-embedding-2                  |
|    (embedContent semantic vectors)     |
+----------------------------------------+
```

### Key Architectural Principles
- **No AI keys in client bundles**: Browser components communicate exclusively with `/api/*` endpoints via `src/services/apiClient.js`.
- **Resilient non-blocking baselines**: Gallery filtering (`catalogueEngine.js`) and baseline recommendations (`recommendations.js`) run deterministically even if Gemini is unconfigured, throttled, or offline.
- **Writable cache directory fallback**: `server.js` stores runtime JSON caches in `./data` when writable and automatically falls back to `path.join(os.tmpdir(), 'artmind-data')` in read-only deployment containers.

---

## 3. Tech Stack & Dependencies

| Layer | Technology / Package | Version (`package.json`) | Purpose |
| :--- | :--- | :--- | :--- |
| **UI Framework** | `react`, `react-dom` | `^19.0.1` | Component UI & state management |
| **Build Tool** | `vite`, `@vitejs/plugin-react` | `^8.3.0`, `^6.1.1` | Frontend bundling & dev middleware |
| **Styling** | `tailwindcss`, `@tailwindcss/vite` | `^4.3.3` | Tailwind CSS v4 editorial theme (`src/index.css`) |
| **Icons** | `lucide-react` | `^0.546.0` | Crisp monochrome iconography |
| **Document Export** | `jspdf`, `docx` | `^4.2.1`, `^9.16.2` | Client-side PDF & Word (`.docx`) accession sheet generation |
| **Backend Server** | `express`, `dotenv` | `^4.21.2`, `^17.2.3` | REST API, SSE streaming, static assets, `.env` loading |
| **AI SDK** | `@google/genai` | `^2.4.0` | Official Google GenAI SDK (`interactions.create` + `models.embedContent`) |
| **Cloud Backend** | `firebase` | `^13.5.0` | Firebase Authentication (Google) & Cloud Firestore |
| **Linting & Tests** | `eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `@firebase/eslint-plugin-security-rules`, `node --test` | `^10.17.0` (ESLint) | Code quality, React Hooks checks, Firestore security rules linting, and Node unit tests |

---

## 4. Project Directory & File Structure

```text
.
├── .env.example                    # Environment variable template (no real secrets)
├── .gitignore                      # Ignores node_modules, dist, .env*, logs, tmp, .playwright-cli
├── eslint.config.mjs               # Flat ESLint config for JS/JSX + firestore.rules security lints
├── firebase-applet-config.json     # Public Firebase Web SDK configuration & database ID
├── firebase-blueprint.json         # Formal JSON Schema & collection blueprint for Firestore
├── firestore.indexes.json          # Composite Firestore indexes for favorites/history/collections/analyses
├── firestore.rules                 # Strict owner-isolated, verified-email Cloud Firestore rules
├── index.html                      # Root HTML document (Cormorant Garamond, Plus Jakarta Sans, JetBrains Mono fonts)
├── metadata.json                   # Application metadata descriptor
├── package.json                    # Scripts (dev, start, build, preview, clean, test, lint) & deps
├── README.md                       # Plain-English guide & quickstart
├── doc.md                          # Complete technical documentation (this file)
├── server.js                       # Express + Vite/dist standalone Node HTTP server
├── vercel.json                     # Vercel build, static SPA, and /api/* serverless routing
├── vite.config.js                  # Vite configuration with @tailwindcss/vite & DISABLE_HMR support
├── api/
│   └── index.js                    # Vercel Serverless Function entrypoint exporting Express app
├── data/                           # Server runtime JSON stores (auto-created / tmp fallback)
│   ├── analytics.json              # Recorded real interaction telemetry
│   ├── catalogue-embeddings.json   # Cached Gemini catalogue vector embeddings
│   └── insights-cache.json         # Cached Gemini curatorial insights per artwork ID
├── public/
│   └── artworks/                   # Verified local public-domain painting JPEGs (e.g. 001-composition-with-red-yellow-and-blue.jpg ... )
├── scripts/
│   └── fetch-collection.mjs        # Open-access museum importer (CMA + Met APIs + palette extractor)
├── server/
│   ├── app.js                      # Shared Express API routes, caches, and middleware
│   ├── aiProvider.js               # Modular Gemini SDK wrapper, prompt orchestration, fallback logic
│   ├── aiProvider.test.js          # Unit tests for Gemini helpers, model fallback, and error mapping
│   ├── security.js                 # Magic-byte image validation, rate limiters, headers, catalogue hash
│   └── security.test.js            # Unit tests for security helpers and rate limiter
└── src/
    ├── App.jsx                     # Root state coordinator, deep linking, Firebase sync, modal/drawer wiring
    ├── index.css                   # Tailwind v4 import, editorial fonts, custom palette & animations
    ├── main.jsx                    # React 19 root mount wrapped in ErrorBoundary
    ├── data/
    │   └── artworks.json           # Curated museum metadata catalogue with extracted RGB palettes
    ├── hooks/
    │   └── useAssistantChat.js     # Stateful chat history, comparison slots, SSE stream consumer
    ├── services/
    │   ├── apiClient.js            # Safe JSON fetch + SSE stream client with timeouts & ApiRequestError
    │   ├── exportService.js        # PDF & DOCX accession sheet builders embedding images & commentary
    │   └── firebase.js             # Firebase init, Google Auth, typed Firestore CRUD & safe error messages
    ├── utils/
    │   ├── catalogueEngine.js      # Query parser, filtering, sorting, facet extraction, cosine/RGB similarity
    │   ├── catalogueEngine.test.js # Unit tests for search, filtering, facets, and similarity metrics
    │   ├── recommendations.js      # Cold-start + weighted personalized collector recommendations
    │   └── recommendations.test.js # Unit tests for cold-start and signal-driven recommendations
    └── components/
        ├── AiRecognitionView.jsx   # Image upload studio, client compression, style & similar-works results
        ├── AnalyticsView.jsx       # Live server interaction metrics, category bars, searches & event log
        ├── ArtAssistantView.jsx    # Full-page conversational curator & side-by-side comparison controls
        ├── ArtworkDetailModal.jsx  # Dark viewing stage, zoom inspection, AI insight, collections & export
        ├── ArtworkImage.jsx        # Resilient artwork frame with referrer policy & editorial fallback card
        ├── AssistantChatPanel.jsx  # Shared chat UI (markdown-aware prose, suggested prompts, artwork chips)
        ├── DashboardView.jsx       # Personal collector study: KPIs, AI recs, favorites, history, collections
        ├── ErrorBoundary.jsx       # Global React render error fallback with recovery reload
        ├── FloatingAiAssistant.jsx # Global bottom-right assistant launcher & slide-over dialog drawer
        ├── FormattedMessage.jsx    # Safe React formatter for **bold**, *italic*, headings, & lists
        ├── GalleryView.jsx         # Hero showcase, Smart Search bar, category tabs, facet filters & grid
        └── TopBar.jsx              # Sticky editorial header navigation, mobile menu & Google Sign-In UI
```

---

## 5. Features & Functional Flows

### 5.1 Curated Gallery & Smart Search (`GalleryView.jsx`)
- **Progressive Catalogue Browsing**: Loads the catalogue once from `GET /api/artworks` and initially renders batches of **24** works with `"Load 24 More Paintings"` and `"Show All 100"` controls, ensuring fast rendering regardless of catalogue size.
- **Multi-Facet Filtering**: Supports live filtering by **Category** (6 discipline tabs), **Style/Movement**, **Artist**, **Support/Medium**, **Color Family**, and **Sort Order** (`Best Match`, `Title A–Z`, `Artist A–Z`, `Earliest Date`, `Latest Date`, `Most Popular`).
- **Dual-Stage Natural-Language Search**:
  1. Typing updates results immediately via deterministic query parsing (`parseNaturalQuery`) in the browser.
  2. Clicking **Smart Search** (or pressing `Enter` / selecting a prompt suggestion) sends `POST /api/search/interpret` to Gemini, displays a banner explaining the inferred categories/styles/colors/period, and re-ranks results via `scoreArtworkRelevance`.

### 5.2 Artwork Detail Modal & Exports (`ArtworkDetailModal.jsx`)
- **Deep Linking & History Sync**: Opening a work updates `?artwork=<id>` via `window.history.replaceState` so direct links reopen that modal automatically.
- **High-Inspection Viewing Stage**: Dark gallery stage with click-to-toggle **Inspect Zoom** (`150%` panning inside an `overflow-auto` frame) and Escape-key dismissal.
- **Verified Metadata vs. AI Commentary**: Clearly separates verified museum archive descriptions, dimensions, accession number, source attribution, and RGB swatch palette from the on-demand **AI Curatorial Commentary** card (`POST /api/ai/artwork-insight`, cached server-side in `insights-cache.json`).
- **Collection Assignment & Document Exports**:
  - Save/unsave favorites or add a work to any personal curated collection.
  - Export formatted accession sheets as **PDF** (`exportArtworkAsPdf`) or **Word (`.docx`)** (`exportArtworkAsDocx`), automatically embedding the painting JPEG, metadata table, verified description, and any generated AI insight.

### 5.3 AI Painting Recognition Studio (`AiRecognitionView.jsx`)
- Accepts **JPEG, PNG, or WebP** uploads up to **6 MB** (via drag-and-drop, file picker, or the built-in **Load Sample Painting** action).
- Compresses images over `300 KB` in-browser via HTML `<canvas>` (`maxEdge = 1024px`, JPEG `0.84`) before uploading to `POST /api/ai/analyze-image`.
- Displays probabilistic style classification, confidence score & explicit caveat, category estimate, subject summary, extracted pigment swatches, visual evidence bullets, and up to **6** visually/thematically related catalogue paintings.
- Signed-in collectors can save analysis records to Firebase Firestore; unauthenticated users are redirected to `/signin` before accessing AI Recognition.

### 5.4 Art Assistant & Artwork Comparison (`ArtAssistantView.jsx`, `FloatingAiAssistant.jsx`, `useAssistantChat.js`)
- **Dual Surfaces**: Full-page study view (**Art Assistant** tab) plus a persistent **Ask ArtMind AI** bottom-right floating launcher & drawer on all other tabs. When already on the dedicated Assistant page, the launcher focuses the active composer instead of spawning a duplicate drawer.
- **Pinning & Comparison**: Users can pin a primary work (**Context A**) and an optional second work (**Compare B**), or jump straight from any artwork modal via **Ask ArtMind AI**.
- **Live SSE Streaming**: Streams token deltas over `POST /api/ai/assistant/stream` (`text/event-stream`), renders headings, bullets, ordered lists, bold emphasis, and italicized titles via `FormattedMessage.jsx`, and attaches clickable catalogue work cards referenced in the answer.

### 5.5 Collector Dashboard & Analytics (`DashboardView.jsx`, `AnalyticsView.jsx`)
- **Collector Study**: Displays live KPIs (`Saved Favorites`, `Recently Viewed`, `Curated Collections`, `AI Analyses Logged`), personalized recommendations (`buildPersonalizedRecommendations` upgraded via `/api/ai/recommendations`), category/movement affinities, custom collection creation/removal, and saved AI recognition logs.
- **Collection Analytics**: Queries `GET /api/analytics` to display real cumulative interaction counts, catalogue-vs-views distribution bars across all 6 disciplines, most viewed works, recent search queries, and the live event log.

---

## 6. Artwork Collection & Data Model

### Museum Data Sources
All works in `src/data/artworks.json` are sourced exclusively from **CC0 1.0 Universal (Public Domain)** museum APIs via `scripts/fetch-collection.mjs`:
- **The Cleveland Museum of Art Open Access API** (`https://openaccess-api.clevelandart.org/api/artworks`)
- **The Metropolitan Museum of Art Collection API** (`https://collectionapi.metmuseum.org/public/collection/v1`)

### Current Curated Catalogue Snapshot
- **Total Verified Works**: **100 paintings** stored locally as slugged JPEG files under `public/artworks/` (for example `001-composition-with-red-yellow-and-blue.jpg` through `112-still-life-with-wild-flowers.jpg`; zero missing image files verified).
- **Discipline Distribution**:
  - `Abstract art`: 16
  - `Landscape`: 17
  - `Flower and floral art`: 17
  - `Nature and still life`: 17
  - `Figurative and portrait art`: 17
  - `Religious art`: 16
- **Enriched Fields per Record**:
  - Core accession fields: `id`, `slug`, `title`, `artist`, `artistBio`, `date`, `year`, `category`, `categories`, `style`, `medium`, `support`, `dimensions`, `department`, `culture`, `accessionNumber`, `sourceName`, `sourceUrl`, `license`, `description`, `historicalContext`, `imagePath`, `imageWidth`, `imageHeight`
  - Visual & retrieval fields: `palette` (pixel-extracted hexes), `colorFamilies` (mapped across 8 palette families), `tags`, `relatedIds`

### Dynamic Dataset Scaling (No Fixed Size Cap)
ArtMind is **not hardcoded** to 100 artworks:
- `server.js` loads `src/data/artworks.json` dynamically (`artworks.length`), computes `computeCatalogueHash(artworks)` over the full dataset, and automatically invalidates and regenerates `data/catalogue-embeddings.json` whenever items are added, edited, or removed.
- `GalleryView.jsx` pages results progressively (`24` per batch + dynamic `"Show All ({artworks.length})"`), `src/services/firebase.js` sets high query limits (`favorites: 500`, `history: 100`, `collections: 50`, `analyses: 50`), and UI/prompt labels interpolate `artworks.length` dynamically.

---

## 7. AI Features & Gemini Integration Details

All AI features live inside **`server/aiProvider.js`** using `@google/genai`:

| Feature | Endpoint | Model Default | SDK Method | Timeout & Caching |
| :--- | :--- | :--- | :--- | :--- |
| **Natural-Language Search** | `POST /api/search/interpret` | `gemini-3.5-flash-lite` | `ai.interactions.create` (JSON Schema) | `60s` timeout (min floor `45s`), LRU cache (150 queries / 30 min) + deterministic fallback |
| **Artwork Image Recognition** | `POST /api/ai/analyze-image` | `gemini-3.5-flash-lite` | `ai.interactions.create` (Multimodal image + JSON Schema) | `60s` timeout, validated base64 payload, rate-limited |
| **Semantic Catalogue Embeddings** | Background warm-up & similarity retrieval | `gemini-embedding-2` | `ai.models.embedContent` (batches of 25) | Persisted to `data/catalogue-embeddings.json` keyed by `catalogueHash` + model |
| **Curatorial Artwork Insight** | `POST /api/ai/artwork-insight` | `gemini-3.5-flash-lite` | `ai.interactions.create` (JSON Schema) | Persisted in `data/insights-cache.json` by `artworkId` + in-flight deduplication |
| **AI Art Assistant (Streaming)** | `POST /api/ai/assistant/stream` | `gemini-3.5-flash-lite` | `ai.interactions.create` (`stream: true`) | SSE chunked streaming (`step.delta`), `AbortController` disconnect propagation |
| **AI Art Assistant (JSON)** | `POST /api/ai/assistant` | `gemini-3.5-flash-lite` | `ai.interactions.create` (JSON Schema) | Fallback/non-streaming JSON endpoint with structured `referencedArtworkIds` |
| **Personalized Recommendations** | `POST /api/ai/recommendations` | `gemini-3.5-flash-lite` | `ai.interactions.create` (JSON Schema) | Shortlisted to 16 candidates, LRU cache (80 entries / 15 min) + deterministic fallback |

### Latency, Grounding & Resilience Controls
- **Model & Alias Guardrails**: `normalizeModelName()` validates `GEMINI_CHAT_MODEL`, `GEMINI_VISION_MODEL`, and `GEMINI_EMBEDDING_MODEL`, blocks legacy deprecated model names (`gemini-1.5-*`, `gemini-2.0-*`, `gpt-*`), and enforces a minimum timeout floor of `45000ms` (default `60000ms`, max `120000ms`).
- **Low-Latency Thinking Config**: `gemini-3.5-flash-lite` uses `thinking_level: 'minimal'` (`'low'` on heavier custom overrides), with `store: false` on all Interactions API calls.
- **Automatic Rate-Limit Fallback**: If a custom override model encounters `429` / `408` / `503` / `504` / timeout before streaming begins, `runWithModelFallback()` retries once against `gemini-3.5-flash-lite`.
- **Grounding Rules**: Both Assistant and Recommendation prompts strictly forbid inventing unretrieved catalogue IDs or archival provenance. Referenced IDs are verified against `artworksById` before being returned to the client.

---

## 8. Image Recognition & Similarity Retrieval Pipeline

1. **Client Pre-Processing (`src/components/AiRecognitionView.jsx`)**:
   - Enforces `JPEG`/`PNG`/`WebP` MIME check and `<= 6 MB` file size prior to reading.
   - Images larger than `300 KB` are downscaled in-browser via HTML `<canvas>` to a maximum edge of `1024px` (`image/jpeg`, quality `0.84`) to minimize upload latency and model payload size.
2. **Backend Validation (`server/security.js`)**:
   - `validateImagePayload` verifies allowed MIME type, strict base64 character set, `<= 6 MB` decoded byte ceiling, and actual binary **file magic bytes** (`FF D8 FF` for JPEG, `89 50 4E 47 0D 0A 1A 0A` for PNG, `RIFF...WEBP` for WebP).
3. **Multimodal Analysis**:
   - Sends base64 image + scholarly art-historical prompt to Gemini Vision (`gemini-3.5-flash-lite`), returning structured `likelyStyle`, bounded `styleConfidence` (`0.05`–`0.95` with caveat disclaimer), `likelyCategory`, `subjectMatter`, normalized `#RRGGBB` `dominantColors`, `visualCharacteristics`, `conciseExplanation`, and `searchKeywords`.
4. **Hybrid Similarity Retrieval (`server.js` + `catalogueEngine.js`)**:
   - When `data/catalogue-embeddings.json` is ready and compatible with `gemini-embedding-2` and `catalogueHash`, computes a query embedding for the visual analysis and blends:
     - **65%** Cosine similarity against cached catalogue vectors (`cosineSimilarity`)
     - **35%** Deterministic metadata + Euclidean RGB color palette similarity (`rankSimilarByMetadataAndPalette`)
   - Returns top **6** similar catalogue works, automatically falling back to pure metadata + RGB palette ranking if embeddings are unavailable.

---

## 9. Natural-Language Search & Recommendation Logic

### Natural-Language Search (`src/utils/catalogueEngine.js`)
- **`parseNaturalQuery(rawQuery)`**: Tokenizes the query, strips museum stopwords (`painting`, `artwork`, `show`, `me`, etc.), and detects regex-mapped signals for the **8 Color Families**, **6 Core Categories**, and **7 Art-Historical Styles** (`Renaissance`, `Baroque / Dutch Golden Age`, `Impressionism`, `Post-Impressionism`, `Romanticism`, `Realism`, `Modernism`).
- **`scoreArtworkRelevance(artwork, parsedQuery, aiIntent)`**: Weighs exact title/artist substring matches (`+18`/`+16`), token hits across title/artist/tags/description, matched color families (`+5`), categories (`+7`), styles (`+6`), Gemini-expanded keywords (`+3`), and optional `minYear`/`maxYear` historical bounds (`+2`).

### Personalized Recommendations (`src/utils/recommendations.js` + `/api/ai/recommendations`)
- **Cold-Start Visitors**: Deterministically curates 1 work per category (up to 6) with clear introductory explanations—no random shuffling.
- **Active Visitors / Signed-In Collectors**:
  - Computes instant weighted scores in-browser (`+3` per favorite category/style, `+2.5` favorite artist, `+1.5` view history, Euclidean RGB palette affinity, search keyword overlap, plus subtle popularity & unseen novelty boosts).
  - When `GEMINI_API_KEY` is configured and user signals exist, `DashboardView.jsx` upgrades the list asynchronously via `POST /api/ai/recommendations` (15-minute server LRU cache, candidate shortlist capped to 16 works, excluding already-favorited IDs).

---

## 10. Authentication & Cloud Data Persistence

Firebase integration lives in `src/services/firebase.js`, initialized from `firebase-applet-config.json` with schema documented in `firebase-blueprint.json` and composite indexes in `firestore.indexes.json`.

### Authentication Flow
- **Google Sign-In Popup (`signInWithGoogle`)**: Uses `GoogleAuthProvider` + `signInWithPopup` (zero custom server auth secrets required).
- **Access Control & Route Guards**: Unauthenticated visitors may browse the public gallery, perform local filtering/search, and inspect individual artwork records/exports. Protected routes (`/recognition`, `/assistant`, `/dashboard`, `/analytics`) and protected backend endpoints (`/api/ai/*`, `/api/analytics*`, `/api/search/interpret`) verify Firebase ID tokens (`server/auth.js`) against Google's official Firebase public X.509 certificates and redirect unauthenticated browser requests to `/signin` with intended destination preservation.

### Cloud Firestore Schema
Named Firestore database ID configured in `firebase-applet-config.json`: `ai-studio-b8115a33-73a5-49c3-8d41-712ced8d5309`.

| Collection Path | Key Fields | Client Limit / Indexing |
| :--- | :--- | :--- |
| `/users/{userId}` | `userId`, `displayName`, `email`, `preferredCategories`, `createdAt`, `updatedAt` | Profile doc created on first sign-in (`ensureUserProfile`) |
| `/users/{userId}/favorites/{artworkId}` | `userId`, `artworkId`, `title`, `artist`, `category`, `style`, `createdAt` | Query `limit(500)`, ordered by `createdAt DESC` |
| `/users/{userId}/history/{artworkId}` | `userId`, `artworkId`, `title`, `category`, `style`, `viewCount`, `viewedAt` | Query `limit(100)`, ordered by `viewedAt DESC` |
| `/users/{userId}/collections/{collectionId}` | `userId`, `name`, `notes`, `artworkIds` (max 50), `createdAt`, `updatedAt` | Query `limit(50)`, ordered by `updatedAt DESC` |
| `/users/{userId}/analyses/{analysisId}` | `userId`, `fileName`, `likelyStyle`, `likelyCategory`, `explanation`, `similarArtworkIds`, `createdAt` | Query `limit(50)`, ordered by `createdAt DESC` |

---

## 11. Security Architecture & Protections

1. **API Key Isolation**:
   - `GEMINI_API_KEY` is read strictly inside `server/aiProvider.js` on the Node server, never prefixed with `VITE_`, and never echoed in `formatAiError` responses (`server/aiProvider.test.js` verifies leaked key substrings are stripped).
   - `.env*` files are excluded from version control via `.gitignore`.
2. **HTTP Security Headers (`server/security.js` `applySecurityHeaders`)**:
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `X-XSS-Protection: 0`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
   - `app.disable('x-powered-by')`
3. **Sliding-Window IP Rate Limiting**:
   - AI endpoints (`/api/ai/*`): `25` requests / `60s`
   - Search interpreter (`/api/search/interpret`): `40` requests / `60s`
   - Analytics recorder (`/api/analytics/event`): `90` requests / `60s`
   - Returns HTTP `429` with `Retry-After` header and `RATE_LIMITED` JSON body when exceeded.
4. **Input & Payload Validation**:
   - Express JSON body cap (`10mb`) with structured `400` / `413` error handler (`Malformed JSON` / `entity.too.large`).
   - Query lengths capped (`search <= 240 chars`, `assistant <= 1500 chars`), image MIME/base64/6 MB/magic-byte verification, and analytics event whitelist checking against known `artworksById`.
   - User-safe Firestore error translation in `handleFirestoreError()` logs diagnostics cleanly to console without surfacing raw UID/path JSON dumps in UI errors.
5. **Strict Cloud Firestore Security Rules (`firestore.rules`)**:
   - Default deny (`allow read, write: if false;` on `/{document=**}`).
   - Requires `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId` on all writes/deletes.
   - Enforces immutable ownership fields (`userId`, `createdAt`), server-timestamp equality (`request.time`), strict field allowlists (`hasOnly`), string length bounds, ID format regex, and collection size limits.
   - Only exception is read-only health document `/test/connection` (`allow get: if true;`).

---

## 12. Analytics & Tracking Design

Analytics in ArtMind are **100% real-event driven**—no seeded mock counters or simulated spikes exist anywhere in the codebase.

- **Tracked Event Types (`POST /api/analytics/event`)**:
  - `view` (modal open, increments `viewsByArtwork`, `viewsByCategory`, `viewsByStyle`)
  - `favorite` / `unfavorite` (increments/decrements `favoritesByArtwork`)
  - `search` (records deduplicated recent search queries, up to 20)
  - `analyze` (automatically logged on successful `/api/ai/analyze-image` completion)
  - `assistant` (automatically logged on successful `/api/ai/assistant` or `/stream` completion)
  - `export` (logged when user downloads PDF or Word `.docx` accession sheet)
- **Persistence**: Atomic write-and-rename (`writeJsonSafe`) to `data/analytics.json` (or `os.tmpdir()/artmind-data/analytics.json`), keeping up to `40` most recent interaction events and surfacing aggregated totals via `GET /api/analytics`.

---

## 13. Environment Variables & Configuration

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for live AI) | `—` | Server-side Google Gemini API key. App starts cleanly without it and falls back to deterministic search/recommendations while returning `503` on AI-only endpoints. |
| `GEMINI_CHAT_MODEL` | No | `gemini-3.5-flash-lite` | Override Gemini model for search, assistant, insights, and recommendations. |
| `GEMINI_VISION_MODEL` | No | `gemini-3.5-flash-lite` | Override Gemini model for image recognition. |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-2` | Override Gemini embedding model (`gemini-embedding-2` or `gemini-embedding-001`). |
| `GEMINI_TIMEOUT_MS` | No | `60000` | Upstream Gemini request timeout in ms (enforced bounds: `45000`–`120000`). |
| `PORT` | No | `3000` | Express server listen port. |
| `NODE_ENV` | No | `development` | Set to `production` to serve built `dist/` files with static cache headers. |
| `APP_URL` | No | `—` | Optional public base URL reference. |

> **Client Firebase Config**: Public Web SDK identifiers live in `firebase-applet-config.json` (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`). Firebase API keys for client web SDKs are public identifiers protected by Firestore Rules and Firebase Authorized Domains—not private server secrets.

---

## 14. Local Setup, Commands, & Verification

### Prerequisites
- **Node.js `>= 20`** (uses built-in `node:test`, ESM imports, `fetch`, and `node:crypto`)
- **npm**

### Commands
```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set GEMINI_API_KEY="<your-gemini-api-key>"

# 3. Run unit tests (21 test cases across 4 suites)
npm test

# 4. Run ESLint (all JS/JSX files + firestore.rules security checks)
npm run lint

# 5. Start development server (Express API + Vite middleware on port 3000)
npm run dev

# 6. Build & run production bundle
npm run build
NODE_ENV=production npm start
```

### Health Check Endpoint
`GET /api/health` returns JSON confirming catalogue count, AI provider status, active models, and whether semantic embeddings are warmed:
```json
{
  "ok": true,
  "artworkCount": 100,
  "provider": "gemini",
  "aiConfigured": true,
  "embeddingsReady": true,
  "models": {
    "chat": "gemini-3.5-flash-lite",
    "vision": "gemini-3.5-flash-lite",
    "embeddings": "gemini-embedding-2"
  }
}
```

---

## 15. Deployment Guide & Production Hosting Notes

1. **Choose a Node.js or Serverless-Capable Host**:
   - **Vercel** (`vercel.json` + `api/index.js`): Builds `dist/` via `npm run build` and routes `/api/*` requests to the shared Express app (`server/app.js`) with a `60s` function timeout and `src/data/artworks.json` + `data/*.json` bundled.
   - **Full Node.js hosts** (**Render, Railway, Fly.io, Google Cloud Run, DigitalOcean App Platform, or a Node VPS**): Execute `npm start` (`node server.js`, `NODE_ENV=production`) on port `3000` (or platform-injected `PORT`).
   - Static-only hosts (GitHub Pages, plain S3) **cannot** execute `/api/*` routes.
2. **Set Secrets in Host Environment**:
   - Configure `GEMINI_API_KEY` (and `NODE_ENV=production` on Node hosts) in your hosting provider's Environment Variables / Secret Manager rather than uploading `.env`.
3. **Configure Firebase for Your Production Domain**:
   - In **Firebase Console → Authentication → Settings → Authorized domains**, add your deployed production hostname (for example `art-mind-ai-portal.vercel.app`) or Google Sign-In popups will be rejected on the new origin.
   - If deploying your own Firebase project instead of reusing `firebase-applet-config.json`:
     1. Replace `firebase-applet-config.json` with your project's Web App config and Firestore database ID.
     2. Deploy `firestore.rules` and `firestore.indexes.json` via `firebase deploy --only firestore`.
4. **Ephemeral vs. Persistent Disks**:
   - `public/artworks/*.jpg` and `src/data/artworks.json` are bundled in the repository and read-only at runtime.
   - `data/analytics.json`, `data/insights-cache.json`, and `data/catalogue-embeddings.json` seed read-only deployments (like Vercel) while writing runtime updates to `os.tmpdir()` (`artmind-data`). Attach a persistent volume at `./data` on long-lived Node hosts if server analytics and caches should survive redeploys.

---

## 16. Testing Strategy & Verified Check Results

ArtMind combines automated Node unit tests, static linting, production Vite bundling checks, live HTTP/SSE API verification, and headless Chromium Playwright end-to-end inspection:

1. **Automated Unit Tests (`npm test`)**: `node --test src/utils/*.test.js server/*.test.js` (`21/21` assertions across 4 test modules):
   - `src/utils/catalogueEngine.test.js`: natural-language color/category/style parsing, filtering/sorting, facet counts, palette similarity, cosine similarity, metadata/RGB ranking.
   - `src/utils/recommendations.test.js`: cold-start curated showcase and signal-based recommendation ordering + favorite exclusion.
   - `server/security.test.js`: JPEG/PNG/WebP magic-byte verification, base64/MIME rejection, sliding-window rate limiter (`429` + `Retry-After`), deterministic catalogue hash invalidation.
   - `server/aiProvider.test.js`: API key validation, model alias/deprecation guardrails, `formatAiError` key redaction, strict JSON schema parsing, 429 automatic model fallback, multimodal payload formatting, streaming SSE chunk handling, and batch embedding schema.
2. **Static Linting (`npm run lint`)**:
   - Zero errors across all `.js`, `.jsx`, `.mjs` source files and `firestore.rules` via `@firebase/eslint-plugin-security-rules`.
3. **Production Build (`npm run build`)**:
   - Vite production compilation succeeds cleanly into `dist/`.
4. **Live API & Headless Browser Checks (Playwright Chromium)**:
   - Verified `/api/health`, `/api/artworks` (`100` works), `404` on unknown `/api/*` paths, and `400` validation rejections on empty search, invalid image MIME (`image/svg+xml`), and malformed analytics events.
   - Verified zero broken images (`0` failed `<img>` elements), zero console/page errors, live Gemini Smart Search, live Gemini Vision (`Load Sample Painting` → `Analyze Painting` → `Save Record`), live SSE Art Assistant streaming & markdown formatting (`headings`, `ul`, `ol`, `strong`, `em`), Modal inspect zoom & deep linking, PDF/DOCX export invocation, Dashboard collection creation/deletion, Analytics metric updates, and zero horizontal overflow across responsive viewports (`320px` through `1440px`).

---

## 17. Known Limitations & Honest Engineering Trade-offs

- **Authenticated Google Sign-In Popup Flow**: Interactive Google OAuth popup sign-in requires a real Google user session in the browser, so backend token verification (`server/auth.js`) and HTTP route access control (`server/app.js`) are verified via Node unit/integration tests using RS256 test keys alongside ESLint Firebase security rules linting.
- **Protected Analytics & AI Endpoints**: `/api/analytics`, `/api/analytics/event`, `/api/search/interpret`, and all `/api/ai/*` endpoints require a verified Firebase Bearer ID token (`401 AUTH_REQUIRED` when missing, `403 EMAIL_UNVERIFIED` if email is unverified).
- **No Offline Service Worker**: ArtMind requires the Express server for `/api/*` endpoints and Gemini calls; there is currently no PWA service worker cache for offline browsing.
- **No Synthetic AI Provenance Guarantees**: Gemini artwork recognition (`AiRecognitionView`) and AI curatorial commentary (`ArtworkDetailModal`) produce visual style estimates and interpretative prose clearly labeled as AI-generated and must not be treated as physical conservation authentication.
- **Single-Instance File Persistence**: Runtime caches (`data/analytics.json`, `data/insights-cache.json`, `data/catalogue-embeddings.json`) and in-memory LRU caches assume a single Node.js instance; scaling horizontally across multiple replicas would benefit from shared Redis/database storage.

---

## 18. Maintenance & Future Extension Guide

- **Refreshing or Expanding the Painting Catalogue**:
  - Run or extend `scripts/fetch-collection.mjs` to pull additional CC0 records from museum APIs, update `src/data/artworks.json`, and store matching JPEGs under `public/artworks/`.
  - On next server restart, `computeCatalogueHash` automatically detects the change and regenerates `data/catalogue-embeddings.json` (when `GEMINI_API_KEY` is configured).
- **Switching or Upgrading Gemini Models**:
  - Override `GEMINI_CHAT_MODEL`, `GEMINI_VISION_MODEL`, or `GEMINI_EMBEDDING_MODEL` in `.env` without modifying application code (`server/aiProvider.js` centralizes all `@google/genai` client logic).
- **Running Re-Verification After Any Change**:
  ```bash
  npm test && npm run lint && npm run build
  ```
