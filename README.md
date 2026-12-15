# ArtMind AI Portal

An intelligent digital art museum and painting discovery platform built with **React, Vite, JavaScript (JSX), Express, Firebase Firestore/Auth, and the Google GenAI SDK (`@google/genai`)**.

> For complete technical, architectural, security, dataset, testing, and deployment documentation, see **[`doc.md`](./doc.md)**.

---

## Key Capabilities

- **Curated Open-Access Museum Catalogue**: Verified CC0 public-domain paintings sourced from **The Cleveland Museum of Art** and **The Metropolitan Museum of Art** Open Access APIs (currently **100 works** balanced across **6 categories**: *Abstract art*, *Landscape*, *Flower and floral art*, *Nature and still life*, *Figurative and portrait art*, and *Religious art*, stored locally under `public/artworks/*.jpg` with extracted RGB palettes in `src/data/artworks.json`).
- **Natural-Language Smart Search (`/api/search/interpret`)**: Combines instant client-side lexical/synonym filtering (`src/utils/catalogueEngine.js`) with Gemini (`gemini-3.5-flash-lite`) structured intent extraction and automatic deterministic fallback.
- **AI Painting Recognition & Semantic Retrieval (`/api/ai/analyze-image`)**: Client-side image compression (`max 1024px` JPEG), backend MIME/magic-byte validation (`JPEG`/`PNG`/`WebP`, max 6 MB), Gemini Vision classification with explicit confidence caveats, and hybrid similarity matching blending `gemini-embedding-2` semantic vectors (`0.65`) with RGB palette & metadata ranking (`0.35`).
- **Grounded AI Art Assistant (`/api/ai/assistant/stream` & `/api/ai/assistant`)**: Retrieval-augmented museum guide accessible both in a dedicated study view and via a global floating assistant drawer, streaming responses live over Server-Sent Events (SSE) grounded in retrieved catalogue records.
- **Personalized Collector Study & Document Export**: Google Sign-In (`Firebase Auth`) synced with owner-isolated **Cloud Firestore** (`favorites`, `history`, `collections`, `analyses`), guest fallback in `localStorage`, AI-curated recommendations (`/api/ai/recommendations`), and one-click PDF (`jspdf`) / Word (`docx`) accession export (`src/services/exportService.js`).
- **Verified Interaction Analytics (`/api/analytics`)**: Server-recorded interaction telemetry (views, favorites, searches, image analyses, assistant turns, and exports) persisted in `data/analytics.json` with zero synthetic counters.

---

## Architecture Summary

```
React 19 + Vite SPA (src/)
   ├── HTTP / JSON / SSE ──► Express Server (server.js + server/aiProvider.js + server/security.js)
   │                             └── Server-side GEMINI_API_KEY ──► Google Gemini (@google/genai)
   │                                  ├── gemini-3.5-flash-lite (Search, Vision, Insights, Chat, Recs)
   │                                  └── gemini-embedding-2    (Catalogue & Query Embeddings)
   └── Firebase Web SDK  ──► Firebase Auth (Google Popup) & Cloud Firestore (/users/{uid}/...)
```

---

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env` in the project root (never commit `.env`):
```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
GEMINI_CHAT_MODEL="gemini-3.5-flash-lite"
GEMINI_VISION_MODEL="gemini-3.5-flash-lite"
GEMINI_EMBEDDING_MODEL="gemini-embedding-2"
GEMINI_TIMEOUT_MS=60000
PORT=3000
NODE_ENV=development
```

### 2. Install, Verify & Run
```bash
npm install        # Install dependencies
npm test           # Run Node unit test suites (catalogue, recommendations, security, AI provider)
npm run lint       # Run ESLint across JS/JSX and firestore.rules
npm run dev        # Start Express + Vite dev server on http://localhost:3000
```

### 3. Production Build & Start
```bash
npm run build      # Compile frontend bundle into dist/
NODE_ENV=production npm start
```

See **[`doc.md`](./doc.md)** for full architecture diagrams, Firestore security rules & index setup, custom domain authorization steps, API route contracts, and testing notes.
