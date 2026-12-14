# ArtMind AI Portal — Technical Documentation & Project Defence Guide

> **Scope & Honesty Note:** This document is based on direct inspection of the codebase on disk and local verification runs (`node --test src/utils/*.test.js`, `npm run lint`, `npm run build`, and `curl /api/health`). Whenever a section mentions behavior that was **not** interactively exercised in a live browser during this documentation pass (such as completing an interactive Google OAuth popup login or downloading a generated PDF/DOCX), it is explicitly labeled as **verified by code inspection** rather than **runtime-verified**. No secret values are printed anywhere in this guide.

---

## Table of Contents
1. [Project Overview and Architecture](#1-project-overview-and-architecture)
2. [Project Structure and Execution Flow](#2-project-structure-and-execution-flow)
3. [Firebase Authentication — Trace Everything](#3-firebase-authentication--trace-everything)
4. [Environment Variables, API Keys, and Configuration](#4-environment-variables-api-keys-and-configuration)
5. [Smart Search — Detailed Trace](#5-smart-search--detailed-trace)
6. [AI Chatbot (Art Assistant) — Full Request Trace](#6-ai-chatbot-art-assistant--full-request-trace)
7. [Image Recognition — Detailed Trace](#7-image-recognition--detailed-trace)
8. [Other Important Features](#8-other-important-features)
9. [Database and Data Flow](#9-database-and-data-flow)
10. [Security Review](#10-security-review)
11. [Project Requirements Compliance](#11-project-requirements-compliance)
12. [Testing and Verification](#12-testing-and-verification)
13. [Presentation Defence Guide](#13-presentation-defence-guide)
14. [Prioritized Learning Roadmap](#14-prioritized-learning-roadmap)

---

## 1. Project Overview and Architecture

### What Problem Does ArtMind AI Portal Solve?
Exploring digital museum archives can be intimidating for learners and casual visitors: traditional museum catalogues rely on exact titles, accession numbers, or specialist art-historical terms. **ArtMind AI Portal** combines a curated catalogue of **100 public-domain (CC0 1.0) paintings** (sourced from The Cleveland Museum of Art and The Metropolitan Museum of Art) with AI-assisted discovery tools so users can:
- Search using everyday natural language (e.g., *"Paintings with blue and gold"* or *"Peaceful mountain landscapes"*).
- Upload a painting image to receive an estimated stylistic classification, visual evidence, dominant pigments, and visually similar catalogue works.
- Ask questions or compare two paintings side by side in a grounded **AI Art Assistant**.
- Bookmark favorites, track viewing history, organize custom curated collections, receive transparent personalized recommendations, and export museum accession sheets as **PDF** or **Word (.docx)** files.

### Main Features
1. **Curated Gallery & Faceted Discovery** (`GalleryView.jsx`) — 100 local paintings across 6 core categories (`Abstract art`, `Landscape`, `Flower and floral art`, `Nature and still life`, `Figurative and portrait art`, `Religious art`).
2. **Hybrid Natural-Language Smart Search** (`/api/search/interpret` + `catalogueEngine.js`).
3. **AI Image Recognition & Similarity Retrieval** (`AiRecognitionView.jsx` -> `/api/ai/analyze-image`).
4. **Grounded AI Art Assistant (RAG Chatbot)** (`ArtAssistantView.jsx` -> `/api/ai/assistant`).
5. **Artwork Viewing Room & Curatorial Insights** (`ArtworkDetailModal.jsx` -> `/api/ai/artwork-insight`, zoom inspection, deep links `?artwork=art-001`, PDF/DOCX export).
6. **Personal Study Dashboard & Recommendations** (`DashboardView.jsx` + `recommendations.js`) synced to Firebase Firestore for signed-in users or browser `localStorage` for guests.
7. **Live Interaction Analytics** (`AnalyticsView.jsx` -> `/api/analytics`, backed by `data/analytics.json`).

### Technologies, Libraries, Services, and AI Models
| Layer | Technology / Service | Version (from `package.json`) | Purpose in ArtMind |
| :--- | :--- | :--- | :--- |
| **UI Framework** | React + React DOM (JSX, pure JavaScript) | `^19.0.1` | Builds the interactive single-page user interface using functional components and hooks. |
| **Bundler & Dev Server** | Vite + `@vitejs/plugin-react` | `^8.3.0` | Compiles JSX and CSS for production (`dist/`) and runs in middleware mode inside Express during development. |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | `^4.3.3` | Utility-first styling plus editorial typography (`Cormorant Garamond`, `Plus Jakarta Sans`, `JetBrains Mono`) configured in `src/index.css` and `index.html`. |
| **Icons** | `lucide-react` | `^0.546.0` | Crisp vector icons across navigation, filters, modals, and AI views. |
| **Backend Server** | Express (`server.js` on Node.js ESM) | `^4.21.2` | Serves the catalogue API, proxies all Gemini AI calls securely, serves `public/artworks/*.jpg`, logs analytics, and serves the Vite app. |
| **Authentication & Cloud DB** | Firebase Web SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`) | `^13.5.0` | Google Sign-In popup authentication and per-user cloud persistence in Firestore (`ai-studio-b8115a33-73a5-49c3-8d41-712ced8d5309`). |
| **AI SDK & Models** | `@google/genai` | `^3.9.0` | Calls `gemini-4-hydrogen` (natural-language query parsing, multimodal image analysis, curatorial commentary, RAG chat) and `gemini-embedding-2` (3072-dimension multimodal embeddings). |
| **Document Export** | `jspdf` (`^4.2.1`), `docx` (`^9.16.2`) | Installed client-side | Generates downloadable `.pdf` and `.docx` museum sheets entirely inside the browser. |
| **Env Loading** | `dotenv` | `^17.2.3` | Loads `.env` variables into `process.env` at the top of `server.js`. |
| **Code Quality** | ESLint + `@firebase/eslint-plugin-security-rules` | `^10.17.0` | Checks JavaScript/JSX syntax, React hook rules, and Firestore security rules (`npm run lint`). |

### Browser vs. Server vs. External Services
- **Runs in the Browser (Client)**:
  - All React UI rendering, view switching (`gallery`, `recognition`, `assistant`, `dashboard`, `analytics`), instant deterministic filtering/sorting (`catalogueEngine.js`), personalized recommendations (`recommendations.js`), PDF/DOCX export (`exportService.js`), guest persistence (`localStorage`), and **direct Firebase Auth + Firestore SDK communication**.
- **Runs on the Express Server (`server.js`, Port 3000)**:
  - Serves `src/data/artworks.json` and static images in `public/artworks/`, persists interaction analytics (`data/analytics.json`), caches AI curatorial insights (`data/insights-cache.json`) and artwork vector embeddings (`data/catalogue-embeddings.json`), and acts as the **sole caller to Google's Gemini API** so `GEMINI_API_KEY` never reaches the browser.
- **External Cloud Services**:
  - **Google Gemini API** (called only by `server.js`).
  - **Firebase Auth & Cloud Firestore** (called directly by the browser via `src/services/firebase.js`, enforced by `firestore.rules`).
  - **Google Fonts CDN** (`index.html` lines 18–23, loading `Cormorant Garamond`, `JetBrains Mono`, and `Plus Jakarta Sans`).
  - *(Offline/build-time only)* Cleveland Museum of Art & Metropolitan Museum of Art APIs were used beforehand by `scripts/fetch-collection.mjs` and `scripts/refine-collection.mjs`; at runtime, all 100 images load locally from `/artworks/*.jpg`.

### System Architecture Diagram (Verified from Code)

```mermaid
flowchart LR
    subgraph Browser["Browser Client (React 19 + Vite JSX)"]
        UI["UI Views & Modal<br/>App.jsx, GalleryView, AiRecognitionView,<br/>ArtAssistantView, DashboardView, AnalyticsView"]
        Engine["Client Logic<br/>catalogueEngine.js · recommendations.js<br/>exportService.js (jsPDF / docx)"]
        Guest["localStorage<br/>(Guest favorites, history,<br/>collections, analyses, searches)"]
        FB_SDK["Firebase Web SDK<br/>src/services/firebase.js"]
        UI --> Engine
        UI --> Guest
        UI --> FB_SDK
    end

    subgraph Server["Node.js + Express Server (server.js :3000)"]
        API["REST Endpoints (/api/*)<br/>/api/artworks · /api/search/interpret<br/>/api/ai/analyze-image · /api/ai/artwork-insight<br/>/api/ai/assistant · /api/analytics*"]
        Static["Static Assets & Vite SPA<br/>public/artworks/*.jpg<br/>Vite dev middleware / dist/"]
        JSONStore["Server JSON Files<br/>src/data/artworks.json (read-only)<br/>data/analytics.json<br/>data/insights-cache.json<br/>data/catalogue-embeddings.json"]
        API --> JSONStore
    end

    subgraph External["External Cloud Services"]
        Gemini["Google Gemini API (@google/genai)<br/>gemini-4-hydrogen & gemini-embedding-2"]
        FB_Auth["Firebase Authentication<br/>(Google Sign-In Popup)"]
        Firestore["Cloud Firestore<br/>(firestore.rules enforced)"]
    end

    UI -- "HTTP fetch() JSON / Base64" --> API
    API -- "HTTPS + GEMINI_API_KEY<br/>(server-side only)" --> Gemini
    FB_SDK -- "OAuth Popup & Auth State" --> FB_Auth
    FB_SDK -- "Direct Read/Write<br/>/users/{uid}/..." --> Firestore
```

---

## 2. Project Structure and Execution Flow

### Key Files and Folders
| Path | Role |
| :--- | :--- |
| `server.js` | Unified backend + frontend host (Express routes, Gemini SDK integration, file caches, Vite middleware in dev or `dist/` static files in prod). |
| `index.html` | HTML shell, Google Fonts `<link>`, metadata tags, and `<div id="root"></div>`. |
| `src/main.jsx` | Frontend JavaScript entry point; mounts `<ErrorBoundary><App /></ErrorBoundary>`. |
| `src/App.jsx` | Central coordinator holding app-wide React state (catalogue, filters, modal artwork, auth user, favorites, history, collections, analyses) and wiring handlers to components, Express, and Firebase. |
| `src/index.css` | Tailwind CSS v4 import (`@import "tailwindcss";`) and font/theme tokens. |
| `src/components/*` | UI views: `TopBar.jsx`, `GalleryView.jsx`, `ArtworkDetailModal.jsx`, `AiRecognitionView.jsx`, `ArtAssistantView.jsx`, `DashboardView.jsx`, `AnalyticsView.jsx`, `ArtworkImage.jsx`, `ErrorBoundary.jsx`, `Footer.jsx`. |
| `src/services/firebase.js` | Initializes Firebase App, Auth, and Firestore; exposes auth helpers and CRUD functions for `/users/{userId}` and subcollections. |
| `src/services/exportService.js` | Client-side PDF (`jsPDF`) and Word (`docx`) generators (`exportArtworkAsPdf`, `exportArtworkAsDocx`). |
| `src/utils/catalogueEngine.js` | Pure shared logic used by **both** browser and server: `parseNaturalQuery`, `scoreArtworkRelevance`, `filterAndSortArtworks`, `extractFacets`, `paletteSimilarityScore`, `rankSimilarByMetadataAndPalette`, `cosineSimilarity`. |
| `src/utils/recommendations.js` | Transparent weighted recommendation engine (`buildPersonalizedRecommendations`) with cold-start and signal-based explanations. |
| `src/utils/*.test.js` | Node built-in unit tests (`catalogueEngine.test.js`, `recommendations.test.js`). |
| `src/data/artworks.json` | 100 curated CC0 painting records (`4,698` lines, `~204 KB`). |
| `public/artworks/*.jpg` | 100 local painting JPEGs served statically by Express. |
| `data/*` | Runtime server JSON storage: `analytics.json`, `insights-cache.json`, `catalogue-embeddings.json` (`5.8 MB`, 100 vectors × 3072 dims). |
| `firebase-applet-config.json` | Public Firebase Web SDK configuration object imported directly into `src/services/firebase.js`. |
| `firebase-blueprint.json` | Schema documentation defining the 5 Firestore entity types and paths. |
| `firestore.rules` | Firestore security rules enforcing authentication, email verification, ownership, schema keys, and size bounds. |
| `scripts/*` | Data-gathering utilities (`fetch-collection.mjs`, `refine-collection.mjs`) used offline to build `artworks.json` and download `public/artworks/`. Not executed during runtime. |

### How the Application Starts & Loads
1. **Backend Startup (`server.js:760–788`)**:
   - Reads `src/data/artworks.json` synchronously into memory (`artworks`, `artworksById` Map, and `facets` at lines `29–31`).
   - Loads `data/analytics.json`, `data/insights-cache.json`, and `data/catalogue-embeddings.json` (lines `72–78`).
   - Registers Express JSON body parser (`10mb` limit, line `232`), static asset serving for `public/` (line `233`), and all `/api/*` routes (lines `235–758`).
   - In development (`NODE_ENV !== 'production'`), dynamically imports Vite and mounts `vite.middlewares` in SPA mode (`server.js:761–767`). In production, serves `dist/` and falls back to `dist/index.html` (`server.js:768–774`).
   - Starts listening on `0.0.0.0:3000` (`PORT`, line `776`). If `GEMINI_API_KEY` is configured and `embeddingsCache` is missing, triggers background `ensureCatalogueEmbeddings(ai)` (`lines 778–781`).
2. **Frontend Startup (`index.html` -> `src/main.jsx` -> `src/App.jsx`)**:
   - `index.html:27` loads `/src/main.jsx`.
   - `src/main.jsx:7–13` renders `<App />` inside `<StrictMode>` and `<ErrorBoundary>`.
   - On mount, `App.jsx` runs two `useEffect` hooks:
     - `App.jsx:90–124` fetches `GET /api/artworks`, stores the 100 paintings in state, and checks `window.location.search` for `?artwork=...` to auto-open a painting modal.
     - `App.jsx:127–157` calls `testFirestoreConnection()` and registers Firebase's `subscribeAuth` (`onAuthStateChanged`) listener.

### View Switching (How "Routing" Works)
ArtMind does **not** use `react-router-dom`. Instead, navigation is state-driven inside `App.jsx`:
- `const [activeView, setActiveView] = useState('gallery')` (`src/App.jsx:66`).
- Clicking links in `TopBar.jsx` (`gallery`, `recognition`, `assistant`, `dashboard`, `analytics`) or `Footer.jsx` calls `onNavigate(viewId)` (`setActiveView`).
- `App.jsx:499–557` conditionally renders one of the five main views (`GalleryView`, `AiRecognitionView`, `ArtAssistantView`, `DashboardView`, `AnalyticsView`).
- `App.jsx:167–169` scrolls the window back to `(0, 0)` whenever `activeView` changes.
- Only artwork detail inspection interacts with the browser URL via `?artwork=art-XXX` using `window.history.replaceState` (`App.jsx:240–246`, `283–289`).

### Commands (`package.json:6–13`)
| Task | Command | Notes |
| :--- | :--- | :--- |
| Install dependencies | `npm install` | Installs packages listed in `package.json` (`bun.lock` is also present). |
| Run dev server | `npm run dev` | Runs `node server.js` (Express + Vite middleware on port 3000). |
| Build production bundle | `npm run build` | Runs `vite build` to output static frontend assets into `dist/`. |
| Start production server | `npm start` | Runs `node server.js` (requires `NODE_ENV=production` to serve `dist/` instead of Vite dev middleware). |
| Lint code & Firestore rules | `npm run lint` | Runs `eslint .` using `eslint.config.mjs`. |
| Run unit tests | `node --test src/utils/*.test.js` | Runs the 7 Node built-in unit tests covering `catalogueEngine.js` and `recommendations.js`. |

---

## 3. Firebase Authentication — Trace Everything

### Where Firebase Is Initialized & Config Source
- **Config File**: `/firebase-applet-config.json` (lines `1–12`) stores the Firebase Web project identifiers (`projectId: "helical-diorama-jlhpf"`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId: "ai-studio-b8115a33-73a5-49c3-8d41-712ced8d5309"`, `storageBucket`, `messagingSenderId`, `oAuthClientId`).
- **Initialization** (`src/services/firebase.js:26–40`):
  - Imports `firebaseConfig` directly from `../../firebase-applet-config.json`.
  - Calls `initializeApp(firebaseConfig)` (line `37`).
  - Initializes Firestore against the named database ID: `export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);` (line `38`).
  - Initializes Auth: `export const auth = getAuth(app);` (line `39`) and instantiates `new GoogleAuthProvider()` (line `40`).

### Supported Auth Methods
**Google Sign-In via Popup only.** There is no email/password form, no anonymous login, and no phone auth.
- Trigger buttons:
  - `TopBar.jsx:66–73` (**Sign In** button in header) -> calls `onSignIn` (`App.jsx:447–454`).
  - `DashboardView.jsx:94–102` (**Sign In to Sync Cloud Study** button when `user` is falsy) -> calls `onSignIn`.
- Execution: `App.jsx:450` calls `signInWithGoogle()` -> `src/services/firebase.js:80–82` calls `signInWithPopup(auth, googleProvider)`.
- Note: Registration (signup) and login are the **same Google OAuth popup flow**. On a user's first sign-in, `ensureUserProfile(firebaseUser)` creates `/users/{uid}` in Firestore (`src/services/firebase.js:88–110`).

### Logout Flow
- Clicking **Sign Out (<FirstName>)** in `TopBar.jsx:57–64` calls `onSignOut` (`App.jsx:456–463`) -> `signOutUser()` (`src/services/firebase.js:84–86`) -> Firebase's `signOut(auth)`.
- Firebase triggers the `onAuthStateChanged` listener in `App.jsx:129–155` with `firebaseUser = null`.
- `App.jsx:149–154` clears cloud-loaded arrays from React state and restores whatever guest data exists in `localStorage` (`artmind_guest_*_v1`).

### Session Persistence & Sharing Auth State Across the App
- Firebase Web SDK uses its default browser persistence (`browserLocalPersistence` in IndexedDB/localStorage under the hood) automatically when `getAuth(app)` is called without changing persistence.
- `App.jsx:129` registers `subscribeAuth` (`onAuthStateChanged(auth, callback)` from `src/services/firebase.js:76–78`).
- `App.jsx` stores two pieces of state:
  - `user` (`null` or Firebase `User` object, line `79`).
  - `authReady` (`false` until first `onAuthStateChanged` callback fires, line `80`).
- State is shared **downward via props** (not React Context):
  - `TopBar` receives `user`, `authReady`, `onSignIn`, `onSignOut` (`App.jsx:473–480`).
  - `DashboardView` receives `user`, `onSignIn` (`App.jsx:536–552`).
  - `App.jsx` itself checks `if (user?.uid)` inside `handleOpenArtwork`, `handleToggleFavorite`, `handleCreateCollection`, `handleAddToCollection`, `handleRemoveFromCollection`, `handleDeleteCollection`, and `handleSaveAnalysis` to decide whether to write to **Firestore** or **`localStorage`**.

### User Profile Sync & Protected Data
- **Profile creation** (`src/services/firebase.js:88–110`): `ensureUserProfile(user)` runs on every auth state transition where `firebaseUser?.uid` exists (`App.jsx:134`). It checks `getDoc(doc(db, 'users', user.uid))`. If missing, it calls `setDoc` with `{ userId, displayName, email, preferredCategories: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`.
- **Guest -> Cloud migration?** **No.** Verified by code inspection (`App.jsx:132–145`): when a guest creates favorites/collections locally and *then* signs in with Google, `App.jsx` immediately replaces state with Firestore data (`fetchUserFavorites`, `fetchUserHistory`, `fetchUserCollections`, `fetchUserAnalyses`) **without** merging or uploading prior `localStorage` guest items.
- **Client vs. Server Auth**:
  - **Firestore enforces per-user ownership** via `firestore.rules` (only the authenticated, email-verified user matching `{userId}` can read/write `/users/{userId}` and its subcollections).
  - **Express (`server.js`) does NOT authenticate users at all.** It never receives or verifies Firebase ID tokens (`verifyIdToken`). All Express `/api/*` endpoints are unauthenticated.

### End-to-End Sign-In Trace
```
User clicks "Sign In" (TopBar.jsx:68 or DashboardView.jsx:97)
  -> App.jsx:handleSignIn() (line 447)
  -> src/services/firebase.js:signInWithGoogle() (line 80)
  -> Firebase SDK signInWithPopup(auth, googleProvider)
  -> Google OAuth popup completes; Firebase Auth emits event to subscribeAuth listener
  -> App.jsx:129-148:
       setUser(firebaseUser); setAuthReady(true);
       await ensureUserProfile(firebaseUser); // GET /users/{uid}; if !exists, SET /users/{uid}
       await Promise.all([
         fetchUserFavorites(uid),    // LIST /users/{uid}/favorites
         fetchUserHistory(uid),      // LIST /users/{uid}/history
         fetchUserCollections(uid),  // LIST /users/{uid}/collections
         fetchUserAnalyses(uid),     // LIST /users/{uid}/analyses
       ])
  -> React state updates -> TopBar displays "Sign Out (<FirstName>)" & DashboardView switches from "Guest Session" to "<Name>’s Study"
```

---

## 4. Environment Variables, API Keys, and Configuration

An exhaustive grep across the repository (`process.env`, `import.meta.env`, `GEMINI_API_KEY`, `API_KEY`) found only server-side environment reads in `server.js` and `vite.config.js`, plus public Firebase client configuration in `firebase-applet-config.json`.

### Complete Configuration Inventory

| Name | Where Defined / Referenced | Scope | Purpose | Secret? |
| :--- | :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | `.env.example:4`, `server.js:81-82`, `README.md:90` | **Server-only** (`process.env`) | Authenticates `GoogleGenAI` client in `server.js:83` for all Gemini calls. Checked against empty or placeholder `'MY_GEMINI_API_KEY'`. | **Yes — Private Secret** |
| `PORT` | `.env.example:11`, `server.js:18` | **Server-only** (`process.env`) | HTTP port for Express (`Number(process.env.PORT) \|\| 3000`). | No |
| `NODE_ENV` | `server.js:19` | **Server-only** (`process.env`) | Switches `server.js` between Vite dev middleware (`!IS_PROD`) and static `dist/` serving (`'production'`). | No |
| `DISABLE_HMR` | `vite.config.js:35-36` | **Build/Dev tool only** | Disables Vite Hot Module Replacement and file watching when `'true'`. | No |
| `APP_URL` | `.env.example:8`, `README.md:91` | Documented in `.env.example` | Intended for hosted app URL; **note:** not actually read by `server.js` or `src/` in current code. | No |
| `firebase-applet-config.json` (`apiKey`, `projectId`, `appId`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`) | `firebase-applet-config.json:1-12`, imported in `src/services/firebase.js:26` | **Client bundle** (public Web SDK config) | Identifies the Firebase project, OAuth client, and Firestore database for browser SDK initialization. | **No — Public Web Config** (security relies on `firestore.rules` + OAuth authorized domains) |

### Key Architectural Distinctions (Important for Defence!)
1. **Why is `GEMINI_API_KEY` on the server while Firebase `apiKey` is in the client?**
   - **`GEMINI_API_KEY`** is a **privileged billing & quota credential**. Anyone who extracts it can make arbitrary Gemini API calls billed to your project. Therefore, it is read exclusively via `process.env.GEMINI_API_KEY` inside Node.js (`server.js:81`), never prefixed with `VITE_`, and never sent to the browser.
   - **Firebase `apiKey`** (`AIza...` in `firebase-applet-config.json`) is a **public project identifier** required by Google's Firebase Web SDK so the browser knows which Firebase project to talk to. It does **not** grant database access on its own—access control is enforced server-side by **Firebase Security Rules (`firestore.rules`)** and **OAuth authorized domain checks** in Firebase Console.
2. **`.env.example` vs. actual secrets**: `.env.example` contains only placeholder values (`"MY_GEMINI_API_KEY"`, `"MY_APP_URL"`) and is tracked in Git; `.gitignore:7–8` excludes `.env*` while keeping `!.env.example`.

---

## 5. Smart Search — Detailed Trace

ArtMind implements **two complementary search stages** in `GalleryView.jsx`, `App.jsx`, `server.js`, and `src/utils/catalogueEngine.js`.

### Stage 1: Instant Client-Side Filtering (As You Type)
1. In `GalleryView.jsx:170–177`, the `<input id="gallery-search-input">` is a controlled input bound to `filters.query`.
2. Typing calls `onFilterChange('query', e.target.value)` -> `App.jsx:183–188` updates `filters` immediately (and clears `searchMeta` if the input becomes empty).
3. `App.jsx:173–176` runs `useMemo(() => filterAndSortArtworks(artworks, filters, popularityMap, searchMeta?.intent || null), ...)` immediately in the browser on every keystroke or dropdown change.

### Stage 2: Smart Search Submit (Server + Gemini Intent Parsing)
1. Submitting the form (`Enter` or clicking **Smart Search**, `GalleryView.jsx:190–197`) or clicking one of the 5 example queries (`GalleryView.jsx:213–225`) triggers `onSearchSubmit` -> `App.jsx:handleSearchSubmit` (`App.jsx:195–233`).
2. `App.jsx:203–209` sets `searchLoading = true`, logs `{ type: 'search', query: clean }` to `/api/analytics/event` (fire-and-forget), and prepends the query to `recentSearches` in state and `localStorage` (`artmind_guest_searches_v1`, max 12 items).
3. `App.jsx:212–216` sends `POST /api/search/interpret` with `{ query: clean }`.
4. **Inside `server.js:272–349`**:
   - Validates query is non-empty and `<= 240` chars (lines `274–279`).
   - Runs `parseNaturalQuery(query)` (`line 281`) as a deterministic baseline.
   - If `GEMINI_API_KEY` is configured (`ai` exists, line `282`), calls `ai.models.generateContent` (`server.js:301–322`):
     - **Model**: `gemini-4-hydrogen`
     - **Thinking**: `ThinkingLevel.LOW`
     - **System Instruction**: `'You parse art discovery queries into structured museum filter intents. Never invent filters unrelated to the query.'`
     - **Structured Output (`responseSchema`)**: JSON object requiring `categories`, `styles`, `colors`, `keywords`, `explanation`, plus optional `minYear` / `maxYear`.
   - Parses JSON (`line 324`), computes `filterAndSortArtworks(..., parsedIntent)`, and returns `{ aiInterpreted: true, method, intent: parsedIntent, results }`.
   - **Transparent Fallback** (`lines 284–298` and `332–348`): If `GEMINI_API_KEY` is missing OR the Gemini call throws an error (e.g., quota/network error), `server.js` returns HTTP 200 with `aiInterpreted: false`, uses `parseNaturalQuery` intents instead, and attaches `aiWarning` when an API error occurred.
5. **Back in `App.jsx:217–225`**: Note that `App.jsx` stores `{ aiInterpreted, method, intent, aiWarning }` in `searchMeta` — it does **not** overwrite `artworks`; instead, `useMemo` in `App.jsx:173–176` re-runs `filterAndSortArtworks(artworks, filters, popularityMap, searchMeta.intent)` locally using the returned structured `intent`!
6. `GalleryView.jsx:229–239` displays the interpretation banner explaining *how* the query was interpreted (and any `aiWarning`).

### How Matching & Ranking Actually Work (`src/utils/catalogueEngine.js`)
Let's be very precise about how **deterministic keyword/synonym matching** combines with **AI intent parsing**:
1. **Hard Facet Filters (`filterAndSortArtworks`, lines `182–196`)**: Dropdowns/tabs (`category`, `style`, `artist`, `medium`, `colorFamily`) strictly exclude non-matching paintings first.
2. **Deterministic Parsing (`parseNaturalQuery`, lines `56–102`)**:
   - Regex tables map common words to museum concepts:
     - `COLOR_SYNONYMS` (lines `27–35`): e.g. `blue/cobalt` -> `'Cobalt & Ultramarine'`, `gold/yellow/ochre` -> `'Gold & Ochre'`.
     - `CATEGORY_SYNONYMS` (lines `37–44`): e.g. `mountain/river/peaceful` -> `'Landscape'`, `madonna/virgin` -> `'Religious art'`.
     - `STYLE_SYNONYMS` (lines `46–54`): e.g. `renaissance` -> `'Renaissance'`, `baroque` -> `'Baroque / Dutch Golden Age'`.
   - Splits query into lowercase tokens (`>= 2` chars), removing `STOP_WORDS` (`a`, `the`, `paintings`, `with`, etc., lines `21–25`).
3. **Weighted Scoring (`scoreArtworkRelevance`, lines `104–163`)**:
   - Builds a lowercase `haystack` string from `title`, `artist`, `category`, `categories`, `style`, `medium`, `support`, `description`, `tags`, `colorFamilies`, `culture`, `date`.
   - Exact phrase in `title` (`+18`) or `artist` (`+16`).
   - Each query keyword: `+6` (in title), `+5` (in artist), `+4` (in tags), `+2.5` (anywhere in haystack).
   - Target colors (`aiIntent.colors` if non-empty, else `parsedQuery.inferredColors`): `+5` per match in `artwork.colorFamilies`.
   - Target categories: `+7` per match against `artwork.category` / `artwork.categories`.
   - Target styles: `+6` per substring match against `artwork.style`.
   - AI-extracted `keywords`: `+3` each if found in `haystack`.
   - Optional AI `minYear` / `maxYear`: `+2` each if satisfied.
   - Any artwork with `relevance <= 0` is excluded (`line 201`).
   - When `sortBy === 'relevance'`, results sort descending by `relevance` (`lines 208–210`), otherwise by `title`, `artist`, `date-asc`, `date-desc`, `popularity`, or `id`.

> **Verified Data Caveat Discovered During Investigation!**
> Inspecting `src/data/artworks.json` shows that **`palette` and `colorFamilies` are empty arrays (`[]`) for all 100 artworks** (`withPalette: 0, withColorFamilies: 0`). Why? In `scripts/fetch-collection.mjs:134` and `scripts/refine-collection.mjs:97`, ImageMagick's `txt:-` output was parsed with `/\((\d+),(\d+),(\d+)/` without allowing whitespace/decimals, so pixel extraction returned `[]`.
> **Actual Impact on Smart Search:** Because `artwork.colorFamilies` is `[]`, `scoreArtworkRelevance` lines `137–140` (`+5` color family boost) never matches, and the **Dominant Pigment** `<select>` (`GalleryView.jsx:340–355`) only shows `"All color families"`. Queries like `"Paintings with blue and gold"` still return matching paintings, **but only** because words like `"blue"` or `"gold"` exist in `tags`, `title`, or `description` (and via Gemini's `keywords` array), not via `colorFamilies`.

### Concrete Query Trace: `"Paintings with blue and gold"`
1. `parseNaturalQuery` strips stop words (`paintings`, `with`, `and`) -> `keywords: ['blue', 'gold']`, `inferredColors: ['Cobalt & Ultramarine', 'Gold & Ochre']`.
2. While typing, `scoreArtworkRelevance` scores paintings containing `'blue'` or `'gold'` in their `tags`, `title`, or `description` (e.g., `art-001` has `'blue'` in `tags`, Mondrian's description mentions `"blue"`).
3. On clicking **Smart Search**, `POST /api/search/interpret` asks `gemini-4-hydrogen` to return structured JSON: `{ categories: [], styles: [], colors: ['Cobalt & Ultramarine', 'Gold & Ochre'], keywords: ['blue', 'gold', 'ultramarine', 'gold leaf', ...], explanation: '...' }`.
4. `App.jsx` receives `intent` and re-runs `filterAndSortArtworks` locally, adding `+3` for each Gemini keyword found in an artwork's text (so works mentioning `"ultramarine"` or `"gold leaf"` in descriptions/titles rise to the top even if the user didn't type those synonyms!).

---

## 6. AI Chatbot (Art Assistant) — Full Request Trace

The AI Art Assistant lives in `src/components/ArtAssistantView.jsx` and communicates with `POST /api/ai/assistant` (`server.js:633–723`). It uses **Retrieval-Augmented Generation (RAG)** grounded strictly in the 100-work local catalogue.

### Step-by-Step Request Flow
1. **UI State (`ArtAssistantView.jsx:17–35`)**:
   - Initializes `messages` with a static welcome message from `'assistant'`.
   - Allows pinning up to 2 paintings via dropdowns (`compareA`, `compareB`) or arriving with `initialContextArtwork` from clicking **Ask Assistant** inside `ArtworkDetailModal` (`App.jsx:465–469`).
   - Offers 4 starter prompts (`STARTER_PROMPTS`, lines `5–10`) and a **Compare Selected Paintings** / **Discuss Selected Painting** button (`lines 90–100`).
2. **Client Sends Request (`ArtAssistantView.jsx:42–83`)**:
   - `sendMessage(promptText)` guards against empty text or concurrent `loading`.
   - Optimistically appends `{ role: 'user', text: trimmed, referencedArtworks: [] }` to `messages` (`nextHistory`), clears `input`, sets `loading = true`.
   - Calls `fetch('/api/ai/assistant', { method: 'POST', ... })` with JSON body:
     - `message`: current user question (`trimmed`).
     - `history`: **last 6 messages** (`nextHistory.slice(-6)` mapped to `{ role, text }`).
     - `contextArtworkIds`: array of pinned IDs `[compareA, compareB].filter(Boolean)`.
3. **Server Validation & Grounded RAG Retrieval (`server.js:634–675`)**:
   - Rejects empty messages (`400`) or messages `> 1500` chars (`400`).
   - Checks `getAiClient()` — if `GEMINI_API_KEY` is absent/placeholder, immediately returns `503` (`"Gemini AI assistant is not configured on this server..."`).
   - **Retrieval step (`lines 651–669`)**:
     1. Resolves up to 3 explicit `contextArtworkIds` against `artworksById` (`explicitWorks`).
     2. Runs `filterAndSortArtworks(artworks, { query: cleanMsg }, getPopularityMap()).slice(0, 6)` (`retrievedWorks`) to find catalogue entries matching keywords/styles/categories in the user's question.
     3. Deduplicates via `Map` and caps at **8 grounded works** (`groundedWorks`, line `662`).
     4. Formats each retrieved work as a compact plain-text record (`catalogueContext`, lines `664–669`) with `[id]`, `title`, `artist`, `date`, `category`, `style`, `medium`, `sourceName`, `accessionNumber`, and first 220 chars of `description`.
   - Formats the last 6 conversation turns as `Visitor:` / `Curator:` lines (each truncated to `500` chars, lines `671–674`).
4. **Gemini API Call (`server.js:679–703`)**:
   - **Model**: `gemini-4-hydrogen`
   - **Thinking**: `ThinkingLevel.LOW`
   - **Exact `systemInstruction` (`server.js:684–689`)**: Instructs the model it is the ArtMind AI Curator Assistant over 100 verified public-domain paintings, must ground ArtMind references **only** in the `Retrieved ArtMind Catalogue Records` provided, must never fabricate accession numbers or unretrieved entries, must distinguish verified metadata from AI interpretation, organize comparisons cleanly, and return structured JSON with `"reply"` (no raw HTML) and `"referencedArtworkIds"` (up to 4 IDs).
   - **Structured Output (`responseSchema`, lines `690–701`)**: Forces `{ reply: string, referencedArtworkIds: string[] }`.
5. **Post-Processing & Response (`server.js:705–718`)**:
   - Parses JSON response.
   - **Anti-Hallucination Guard (`line 706`)**: Filters `referencedArtworkIds` through `artworksById.has(id)` and slices to max 4 — so even if Gemini invents a fake ID, it is stripped before reaching the browser!
   - Records `{ type: 'assistant', artworkId: explicitWorks[0]?.id || null, detail: cleanMsg.slice(0, 80) }` in `data/analytics.json` (`lines 708–712`).
   - Returns `{ reply, referencedArtworks, groundedCount }`.
6. **UI Rendering & Error/Retry Handling (`ArtAssistantView.jsx:69–83, 226–299`)**:
   - Appends the assistant message and renders `referencedArtworks` as clickable museum cards that open `ArtworkDetailModal`.
   - If the request fails (`429` quota, `503` key missing, `502` upstream error, or network error), displays an inline `role="alert"` error box with a **Retry** button bound to `lastFailedPrompt` (`lines 285–298`).

### Chatbot Sequence Diagram
```mermaid
sequenceDiagram
    actor User
    participant UI as ArtAssistantView.jsx
    participant API as Express POST /api/ai/assistant
    participant RAG as catalogueEngine.js + artworks.json
    participant AI as Gemini API (gemini-4-hydrogen)

    User->>UI: Types question / pins up to 2 paintings
    UI->>API: POST { message, history (last 6), contextArtworkIds }
    API->>RAG: Resolve contextArtworkIds + filterAndSortArtworks(query)
    RAG-->>API: Up to 8 grounded catalogue records
    API->>AI: generateContent (ThinkingLevel.LOW, JSON schema, systemInstruction + RAG context)
    AI-->>API: JSON { reply, referencedArtworkIds }
    API->>API: Filter IDs via artworksById.has(id) + log analytics
    API-->>UI: 200 { reply, referencedArtworks, groundedCount }
    UI-->>User: Renders editorial prose + clickable artwork cards
```

### Privacy & Security Check for the Chatbot
- **Does `GEMINI_API_KEY` reach the browser?** No — only `server.js` constructs `GoogleGenAI`.
- **Is private user data sent to Gemini?** No — `ArtAssistantView.jsx` sends only `message`, the last 6 chat turns, and pinned `artworkId`s. Neither the user's Firebase `uid`, `email`, `displayName`, favorites, nor browsing history are included in the payload or prompt.
- **Persistence note**: Chat messages exist **only in React component state (`messages`)** inside `ArtAssistantView.jsx:17`. Navigating away from the Art Assistant tab (`activeView !== 'assistant'`) unmounts the component and clears the chat transcript.

---

## 7. Image Recognition — Detailed Trace

Image Recognition is handled by `src/components/AiRecognitionView.jsx` and `POST /api/ai/analyze-image` (`server.js:351–558`).

### Step-by-Step Pipeline
1. **Upload / Sample Selection (`AiRecognitionView.jsx:19–62`)**:
   - Users can drag-and-drop, pick a file via `<input type="file" accept="image/jpeg,image/png,image/webp">`, or click **Load Sample Painting** (fetches `art-034` — *Spring Flowers* — from `/artworks/...` and wraps it in a `File` object).
   - **Client-side validation (`lines 26–33`)**: Enforces MIME type (`image/jpeg`, `image/png`, `image/webp`) and file size `<= 6 MB` (`6 * 1024 * 1024` bytes). Generates a local preview using `URL.createObjectURL(file)`.
2. **Base64 Encoding & Upload (`AiRecognitionView.jsx:64–102`)**:
   - Reads the `File` with `FileReader.readAsDataURL`, strips the `data:image/...;base64,` prefix (`lines 74–76`), and `POST`s `{ imageBase64, mimeType, fileName }` to `/api/ai/analyze-image`.
3. **Server Validation (`server.js:354–372`)**:
   - Re-validates `mimeType` against `ALLOWED_TYPES` (`400` if invalid), checks `imageBase64` string presence, estimates decoded byte size `Math.ceil((imageBase64.length * 3) / 4)` against `6 MB` (`400` if exceeded), and verifies `GEMINI_API_KEY` (`503` if missing).
4. **Stage 1 AI Call — Multimodal Visual Classification (`server.js:374–458`)**:
   - Calls `ai.models.generateContent` using **`gemini-4-hydrogen`** (`ThinkingLevel.LOW`) with two content parts: `{ inlineData: { mimeType, data: imageBase64 } }` and the structured analysis prompt.
   - Uses `responseMimeType: 'application/json'` and `responseSchema` requiring:
     - `likelyStyle` (string)
     - `styleConfidence` (`{ score: number, label: string, caveat: string }` — explicitly instructed never to claim 100% certainty and to state it is an AI visual estimate, not provenance verification)
     - `likelyCategory` (chosen from `CORE_CATEGORIES`)
     - `subjectMatter`
     - `dominantColors` (4–5 `{ hex, name }` items; `server.js:453–458` normalizes `#` prefixes)
     - `visualCharacteristics` (3–5 brushwork/lighting/composition notes)
     - `conciseExplanation`
     - `searchKeywords` (5–8 keywords)
5. **Stage 2 AI + Algorithmic Retrieval — Finding Similar Catalogue Paintings (`server.js:460–541`)**:
   - **Primary Path (Multimodal Embeddings — verified active on disk)**:
     - Checks `embeddingsCache` loaded from `data/catalogue-embeddings.json` (verified on disk: **100 vectors, 3,072 dimensions each**, generated with `gemini-embedding-2` on `2026-12-14T12:34:15.530Z`).
     - Calls `ai.models.embedContent` **twice in parallel** using **`gemini-embedding-2`**:
       1. `textEmbRes`: embeds `likelyStyle + likelyCategory + subjectMatter + visualCharacteristics`.
       2. `imgEmbRes`: embeds the raw uploaded image (`inlineData`).
     - For every artwork (`idx = 0..99`) in `artworks.json`:
       - Computes `embSim = (cosineSimilarity(imgVec, vec) + cosineSimilarity(textVec, vec)) / 2` (`catalogueEngine.js:327–341`).
       - Computes `metaScore` using `rankSimilarByMetadataAndPalette` (`catalogueEngine.js:288–325`).
       - Blends them: **`combined = embSim * 0.65 + metaScore * 0.35`** (`server.js:508`), clamps to `[0, 1]`, sorts descending, and takes the top 6.
   - **Fallback Path (`server.js:521–541`)**:
     - If `embeddingsCache` is unavailable or `embedContent` throws, falls back transparently to `rankSimilarByMetadataAndPalette` (weights: `0.35` category match + `0.25` style match + `0.25` RGB palette distance + up to `0.15` keyword overlap) and labels `retrievalMethod` accordingly.
6. **Analytics & Optional Saving (`server.js:543–546`, `AiRecognitionView.jsx:104–114`)**:
   - Server records `{ type: 'analyze', detail: ... }` to `data/analytics.json`.
   - Clicking **Save Record** in the UI calls `onSaveAnalysis` -> saves summary fields (`fileName`, `likelyStyle`, `likelyCategory`, `explanation`, `similarArtworkIds`) either to Firestore (`/users/{uid}/analyses/{analysisId}`) or `localStorage` (`artmind_guest_analyses_v1`).

### Important Conceptual & Engineering Notes
- **Pretrained Model, Not Custom Training**: ArtMind does **not** train or fine-tune a custom CNN/classifier. It uses Google's pretrained multimodal model (`gemini-4-hydrogen`) with prompt + JSON schema instructions for classification, paired with pretrained multimodal vector embeddings (`gemini-embedding-2`) for similarity search.
- **Cost, Latency & Privacy**:
  - Each analysis makes up to **3 Gemini API requests** (1 vision generation + 2 embedding calls), plus 100 embedding calls once when initially warming `catalogue-embeddings.json`.
  - Uploaded images are **not saved on the Express server disk or in Firebase Storage**. They exist transiently in memory/base64 during the request and as a browser blob URL until refresh. Only the text summary (`fileName`, `likelyStyle`, `likelyCategory`, `explanation`, `similarArtworkIds`) is saved if the user clicks **Save Record**.

---

## 8. Other Important Features

| Feature | Files & Symbols | How It Actually Works |
| :--- | :--- | :--- |
| **Artwork Detail Modal & Deep Links** | `ArtworkDetailModal.jsx`, `App.jsx:106–112, 235–290` | Clicking any card opens `ArtworkDetailModal`, syncs `?artwork=art-XXX` via `window.history.replaceState` (sharing/deep-linking works on reload), logs a `view` event to `/api/analytics/event` + user history, supports click-to-zoom (`scale-150` in `#141210` viewing stage), clipboard/Web Share API sharing, and adding to custom collections. |
| **AI Curatorial Commentary** | `ArtworkDetailModal.jsx:54–68, 105–122`, `server.js:560–631` | Opening a work fetches `GET /api/artworks/:id` to load any pre-cached commentary (`data/insights-cache.json` — currently caches `art-001`). Clicking **Generate AI Interpretation** calls `POST /api/ai/artwork-insight` (`gemini-4-hydrogen` JSON schema grounded in that painting's museum record) and writes the result to `data/insights-cache.json` so future visitors get instant cached responses (`cached: true`). |
| **PDF & Word (.docx) Export** | `src/services/exportService.js`, `ArtworkDetailModal.jsx:124–144` | `exportArtworkAsPdf` uses `jsPDF` (`A4`, portrait) and `exportArtworkAsDocx` uses `docx` + `Packer.toBlob`. Both fetch the local `/artworks/*.jpg` bytes, embed the painting image, print accession metadata, dominant palette hexes, verified archive description, and (if generated/loaded) the AI curatorial commentary. Triggers browser download and logs `{ type: 'export' }`. |
| **Favorites, History & Curated Collections** | `App.jsx:292–445`, `src/services/firebase.js`, `DashboardView.jsx` | Every favorite toggle, modal view, collection create/add/remove/delete, and saved analysis routes dynamically: **if `user?.uid` -> Firestore**, **else -> `localStorage`** (`artmind_guest_*_v1`). Favorites use `artworkId` as the Firestore document ID to prevent duplicates. |
| **Personalized Recommendations** | `src/utils/recommendations.js`, `DashboardView.jsx:41–52` | `buildPersonalizedRecommendations` runs client-side. **Cold start** (no favorites/history/searches): picks 1 highlight from each of the 6 categories (never random). **Active user**: excludes already-favorited works and scores candidates using category weights (`+3` fav / `+1.5` view × `1.4`), style weights (`×1.6`), favorite artist (`+2.5 × 2`), RGB palette similarity (`×3.2`, currently 0 due to empty `palette` in `artworks.json`), search tokens (`+1.2`), popularity (`min(1.5, pop*0.15)`), and unviewed novelty (`+0.4`), attaching human-readable `reason` strings. |
| **Live Interaction Analytics** | `AnalyticsView.jsx`, `server.js:48–184, 725–758`, `data/analytics.json` | Displays totals (`views`, `favorites`, `searches`, `analyses`, `assistantMessages`, `exports`), category distribution bars, top viewed works, recent queries, and the 12 most recent events. Strictly logs genuine interactions into `data/analytics.json` (no synthetic/mock data). |

---

## 9. Database and Data Flow

ArtMind uses **three distinct persistence layers** plus a static JSON catalogue:

### 1. Static Museum Catalogue (`src/data/artworks.json`)
- Read once on Express boot (`server.js:29`), indexed by `id` in `artworksById`, and served via `GET /api/artworks` to the React app.

### 2. Cloud Firestore (`ai-studio-b8115a33-73a5-49c3-8d41-712ced8d5309`) — Authenticated Users
Defined in `firebase-blueprint.json` and enforced by `firestore.rules`:
- `/users/{userId}` (**UserProfile**): `userId`, `displayName`, `email`, `preferredCategories`, `createdAt`, `updatedAt`. (Create/Read/Update allowed; Delete forbidden by rule line `128`).
- `/users/{userId}/favorites/{artworkId}` (**FavoriteArtwork**): `userId`, `artworkId`, `title`, `artist`, `category`, `style`, `createdAt`. Keyed by `artworkId`. (Create/Read/List/Delete; Update forbidden by rule line `138`).
- `/users/{userId}/history/{artworkId}` (**ViewedArtwork**): `userId`, `artworkId`, `title`, `category`, `style`, `viewCount` (`increment(1)`), `viewedAt`. (Full CRUD).
- `/users/{userId}/collections/{collectionId}` (**CuratedCollection**): `userId`, `name`, `notes`, `artworkIds` (max 50), `createdAt`, `updatedAt`. (Full CRUD).
- `/users/{userId}/analyses/{analysisId}` (**ImageAnalysisRecord**): `userId`, `fileName`, `likelyStyle`, `likelyCategory`, `explanation`, `similarArtworkIds` (max 10), `createdAt`. (Create/Read/List/Delete; Update forbidden by rule line `189`).
- `/test/connection` (`firestore.rules:110–112`): public `get` rule used by `testFirestoreConnection()` (`src/services/firebase.js:64–74`).

### 3. Browser `localStorage` — Guest Users & Search Trail
- `artmind_guest_favorites_v1`, `artmind_guest_history_v1` (capped at 40), `artmind_guest_collections_v1`, `artmind_guest_analyses_v1` (capped at 20), and `artmind_guest_searches_v1` (capped at 12; note that `recentSearches` uses `localStorage` **even when signed in**, `App.jsx:205–209`).

### 4. Server-Side JSON Files (`data/`)
- `data/analytics.json`: global atomic-write (`writeJsonSafe` via `.tmp` + `fs.renameSync`, `server.js:42–46`) interaction counters and capped lists (`20` recent searches, `40` recent events).
- `data/insights-cache.json`: persistent cache of AI curatorial commentaries keyed by `artworkId`.
- `data/catalogue-embeddings.json`: cached `gemini-embedding-2` vectors (`100 × 3072` floats).

### Cross-Device Behavior
- **Signed-in users**: Favorites, history, custom collections, and saved AI analyses sync across devices via Firestore (loaded on auth change in `App.jsx:135–145`). Note that there is **no real-time `onSnapshot` listener**—data fetches once upon sign-in and after each mutation (`fetchUserHistory`, `fetchUserCollections`, `fetchUserAnalyses`), while favorites update optimistically (`App.jsx:300, 326`).
- **Guest users**: Data stays strictly in the current browser's `localStorage`.

### Data Flow Diagram
```mermaid
flowchart TD
    UserAction([User Interaction]) --> Choice{Authenticated<br/>user.uid?}

    Choice -- "Yes (Google Sign-In)" --> FS["Firestore (users/{uid}/...)<br/>CRUD via firebase.js + firestore.rules"]
    Choice -- "No (Guest)" --> LS["Browser localStorage<br/>artmind_guest_*_v1"]

    UserAction -- "Search / View / Fav /<br/>Analyze / Chat / Export" --> AnalyticsAPI["POST /api/analytics/event<br/>or server-side AI hook"]
    AnalyticsAPI --> AnalyticsFile[("data/analytics.json")]

    UserAction -- "Smart Search / Analyze /<br/>Insight / Assistant" --> ExpressAI["Express /api/ai/* or /api/search/interpret"]
    ExpressAI --> CacheCheck{"Cached in data/?"}
    CacheCheck -- "Insights / Embeddings Hit" --> CacheFiles[("data/insights-cache.json<br/>data/catalogue-embeddings.json")]
    CacheCheck -- "Cache Miss / Live Request" --> GeminiCloud["Google Gemini API<br/>(server-side GEMINI_API_KEY)"]
```

---

## 10. Security Review

The findings below are derived directly from static inspection of `server.js`, `firestore.rules`, `src/services/firebase.js`, `src/App.jsx`, `src/components/*`, `firebase-applet-config.json`, and `eslint.config.mjs`.

### What Is Already Strong
- **Server-side AI key isolation**: `GEMINI_API_KEY` is read only in `server.js:81`, never prefixed with `VITE_`, and excluded from Git via `.gitignore:7`.
- **Strong Firestore Security Rules (`firestore.rules`)**:
  - Default deny-all fallback (`lines 4–6`).
  - Strict owner + verified email enforcement (`isVerifiedOwner(userId)`, `lines 20–34`).
  - Whitelisted field schemas (`keys().hasAll` + `keys().hasOnly` + `affectedKeys().hasOnly`) preventing shadow-field injection (`isAdmin`, etc.).
  - Document ID regex & length validation (`^[a-zA-Z0-9_-]+$`, `<= 128`), server-timestamp enforcement (`== request.time`), immutable `userId`/`createdAt`, and integer/string bounds.
- **No Raw HTML / XSS Sinks**: Zero occurrences of `innerHTML`, `outerHTML`, `document.write`, or `dangerouslySetInnerHTML`. React escapes all text bindings, including Gemini responses (`systemInstruction` also forbids raw HTML).
- **Upload Validation on Client & Server**: `/api/ai/analyze-image` validates MIME type allowlist (`image/jpeg`, `image/png`, `image/webp`) and `6 MB` size cap on both `AiRecognitionView.jsx:26–33` and `server.js:354–365`.
- **Anti-Hallucination & Error Boundary**: `referencedArtworkIds` are validated against `artworksById` (`server.js:706`); external museum links use `rel="noopener noreferrer"` (`ArtworkDetailModal.jsx:444`).

### Security Concerns & Technical Gaps Found

| Severity | Finding & Location | Impact | Recommended Fix |
| :--- | :--- | :--- | :--- |
| **High** | **Unauthenticated & un-rate-limited `/api/ai/*` and `/api/search/interpret` endpoints** (`server.js:272, 351, 560, 633`) | Any unauthenticated external client that can reach the server URL can invoke `gemini-4-hydrogen` and `gemini-embedding-2` repeatedly, exhausting your `GEMINI_API_KEY` quota or inflating API billing. | Add server-side rate limiting (e.g., `express-rate-limit` per IP) and, for expensive endpoints like image recognition/assistant, consider verifying a Firebase ID token (`firebase-admin` `auth().verifyIdToken`) or session token. |
| **Medium** | **Unauthenticated `POST /api/analytics/event` endpoint** (`server.js:752–758`) | Anyone can `POST` arbitrary numbers of fake events or up to 140-char `detail` strings (`line 176`), corrupting `data/analytics.json` metrics without rate limiting or deduplication. | Add per-IP rate limiting, reject unknown/oversized fields strictly, and optionally require an authenticated session or CSRF/origin check for event writes. |
| **Medium** | **No server-side `express.json` error handler & unvalidated `imageBase64` content** (`server.js:232, 358–365`) | While `mimeType` is checked, `imageBase64` is only checked for `typeof === 'string'` and length—not valid base64 format or magic-byte image headers before forwarding to Gemini. | Validate base64 characters and image magic bytes (`FF D8 FF` for JPEG, `89 50 4E 47` for PNG, `RIFF....WEBP`) on the server before calling Gemini. |
| **Medium** | **Firestore queries combine `where('userId', '==', uid)` + `orderBy(...)` without `firestore.indexes.json`** (`src/services/firebase.js:116–121, 161–166, 208–213, 267–272`) | In Firestore, equality on `userId` paired with `orderBy('createdAt' / 'viewedAt' / 'updatedAt')` normally requires a composite index. Without an index deployed, authenticated `list` queries on non-empty subcollections may fail at runtime with `failed-precondition`. | Either create/deploy `firestore.indexes.json` with those 4 composite indexes, or remove `.where('userId', '==', uid)` only if rules permit—Wait: `firestore.rules` lines `132, 144, 163, 183` explicitly require `resource.data.userId == request.auth.uid`, so keeping the `where` and **deploying the composite indexes** is the clean fix. *(Verified by code inspection; runtime authenticated Firestore query was not tested here).* |
| **Medium** | **Unhandled Promise Rejections on Collection & Analysis Saves** (`src/App.jsx:346–445`, `DashboardView.jsx:70`, `AiRecognitionView.jsx:104–114`) | Unlike Favorites and Profile sync, `handleCreateCollection`, `handleAddToCollection`, `handleRemoveFromCollection`, `handleDeleteCollection`, and `handleSaveAnalysis` lack `try/catch`. A Firestore permission/offline error triggers an unhandled promise rejection with no user feedback. | Wrap those handlers in `try/catch` and update `statusBanner` (or component error state) cleanly on failure. |
| **Low** | **Array Element Validation Gap in `firestore.rules`** (`lines 46, 88, 105`) | Because Firestore Rules lack loops, rules check `array[0] is string && array[0].size() <= 64`, leaving items at index `1..49` unchecked for type/size (though total array length `<= 50` / `<= 6` / `<= 10` is enforced). | Document this known Firestore Rules limitation; optionally perform strict server-side/Cloud Function validation if collections become shared/public later. |
| **Low** | **PII in Browser Console Logs on Firestore Errors** (`src/services/firebase.js:42–62`) | `handleFirestoreError` logs `authInfo` (including user `email` and `uid`) via `console.error`. | Omit `email` from console diagnostics or only log detailed error context in non-production builds. |
| **Low** | **Minor Client Memory Leak & Public Config Visibility** (`AiRecognitionView.jsx:35`, `firebase-applet-config.json`) | `URL.createObjectURL(file)` is never revoked via `URL.revokeObjectURL`; `firebase-applet-config.json` is committed in the repo (normal/expected for Firebase Web SDK public config, provided Google Cloud API key HTTP-referrer restrictions are enabled). | Revoke old blob URLs in `AiRecognitionView.jsx` via `useEffect` cleanup; verify Firebase Console **Authorized Domains** and GCP **HTTP Referrer restrictions** on the browser `apiKey` before public deployment. |

---

## 11. Project Requirements Compliance

### Availability of Formal Project Requirements
I inspected the entire workspace file tree (`/`, `/src`, `/data`, `/scripts`, `README.md`, `security_spec.md`, `firebase-blueprint.json`, `metadata.json`, `package.json`). **No formal school assignment brief or marking rubric document is present in the repository.**

- **What document is needed for a formal grading check:** Your official **module/assignment specification PDF or Markdown file and marking rubric** (so a dedicated `requirements-review.md` can map every grading criterion against the code).
- **What IS documented in the repository right now:** `README.md`, `firebase-blueprint.json`, and `security_spec.md`.

### Compliance Check Against Documented Repository Specifications
| Documented Spec (`README.md` / `firebase-blueprint.json` / `security_spec.md`) | Status | Evidence & Caveats |
| :--- | :--- | :--- |
| React + Vite + JavaScript (JSX), strictly **no TypeScript** source files | **Compliant** | Zero `.ts`/`.tsx` files exist in `src/` or root (`tsconfig.json` and TS devDeps remain unused from initial template). |
| 100 curated CC0 paintings across 6 categories stored locally | **Compliant** | `src/data/artworks.json` verified at `100` works (`16` Abstract, `17` Landscape, `17` Floral, `17` Still Life, `17` Portrait, `16` Religious) with local `/artworks/*.jpg` files. |
| Pigment palette & color family extraction in catalogue | **Gap Found** | `palette` and `colorFamilies` are `[]` across all 100 entries in `artworks.json` due to regex mismatch against ImageMagick `txt:-` output in `scripts/*.mjs`. |
| Natural-language search + Gemini intent + fallback | **Compliant (with caveat)** | Implemented in `server.js:272–349` and `catalogueEngine.js`; works cleanly, though `colorFamilies` boost is inactive until `artworks.json` palettes are populated. |
| AI Image Recognition + Multimodal Embeddings + Confidence Caveat | **Compliant** | Implemented in `AiRecognitionView.jsx` + `server.js:351–558`; `data/catalogue-embeddings.json` is warmed (`100 × 3072` `gemini-embedding-2` vectors). |
| Grounded AI Art Assistant (RAG) | **Compliant** | `ArtAssistantView.jsx` + `server.js:633–723` grounds up to 8 works, strips unverified IDs, handles retries. Chat history is session-in-memory only. |
| Firebase Auth + Firestore Security (`security_spec.md` / `firebase-blueprint.json`) | **Implemented (Auth/CRUD unverified live)** | `firebase.js` & `firestore.rules` enforce all 6 security invariants; composite indexes for `where('userId') + orderBy(...)` and interactive Google sign-in need live verification. |
| Client-side PDF & Word (`.docx`) export | **Implemented (download unverified live)** | `exportService.js` implements both generators using `jsPDF` and `docx`. |
| Real interaction analytics (zero synthetic data) | **Compliant** | `data/analytics.json` records genuine events (`views: 3`, `favorites: 3`, `searches: 1`, `analyses: 5`, `assistantMessages: 2`). |

---

## 12. Testing and Verification

### Automated Checks Actually Executed in This Investigation
1. **Unit Tests (`node --test src/utils/*.test.js`)** — **PASSED (7/7 tests passed, 0 failed)**:
   - `parseNaturalQuery` color/category/style inference (`catalogueEngine.test.js`)
   - `filterAndSortArtworks` category, color, natural query, and chronological sort
   - `extractFacets` counting
   - `paletteSimilarityScore` & `cosineSimilarity` monotonicity
   - `rankSimilarByMetadataAndPalette` ordering
   - `buildPersonalizedRecommendations` cold-start highlights and personalized monet-based recommendations
2. **Linting (`npm run lint` -> `eslint .`)** — **PASSED (0 errors, 0 warnings)**:
   - Validated all JS/JSX files and `firestore.rules` (`@firebase/eslint-plugin-security-rules`).
3. **Production Build (`npm run build` -> `vite build`)** — **PASSED**:
   - Compiled frontend bundle cleanly into `dist/`.
4. **Local Server Health Check (`curl -s http://localhost:3000/api/health`)** — **PASSED**:
   - Returned `{"ok":true,"artworkCount":100,"aiConfigured":true,"models":{"visionAndChat":"gemini-4-hydrogen","embeddings":"gemini-embedding-2"}}`.
5. **Data Artifact Inspection (`data/`)** — **VERIFIED**:
   - `data/catalogue-embeddings.json` (`5.8 MB`, `100` vectors × `3072` dims, `gemini-embedding-2`).
   - `data/insights-cache.json` (`3.3 KB`, cached commentary for `art-001`).
   - `data/analytics.json` (`3.6 KB`, real logged events).

### What Was NOT Executed in This Session (Requires Manual Verification)
The following flows were **verified by reading the code**, not re-tested interactively in a browser during this documentation pass:
- Interactive Google OAuth popup sign-in/sign-out and live Firestore reads/writes (including checking whether Firestore requires composite indexes for `fetchUserFavorites`, `fetchUserHistory`, `fetchUserCollections`, `fetchUserAnalyses`).
- Uploading a custom image file from disk in `AiRecognitionView`, sending a live chat prompt in `ArtAssistantView`, generating fresh AI curatorial commentary for `art-002..art-100`, and opening downloaded `.pdf`/`.docx` files.

### Manual Test Checklist for Your Defence Prep
1. **Auth & Cloud Sync**: Click **Sign In**, complete Google OAuth popup, open DevTools Network/Console to verify `/users/{uid}` is created and no `failed-precondition` (missing composite index) error appears; favorite a painting, reload the page, and confirm the heart stays active and appears in **Dashboard**.
2. **Smart Search**: Type `"Paintings with blue and gold"` and click **Smart Search**; verify the interpretation banner reads *"Gemini natural-language query interpretation + structured museum ranking"*. Also test **Refine Filters** (note the empty *Dominant Pigment* dropdown bug documented in Section 5!).
3. **AI Image Recognition**: Open **AI Recognition**, test both an invalid file (e.g., `.txt` -> validation alert) and **Load Sample Painting** -> **Analyze Painting**; inspect confidence caveat, dominant pigments, and **Similar Paintings in ArtMind** (should report `gemini-embedding-2`). Click **Save Record** and check **Dashboard**.
4. **AI Art Assistant**: Open **Art Assistant**, pin two artworks, click **Compare Selected Paintings**, and click one of the returned **Referenced Works in ArtMind** cards to verify it opens the matching modal.
5. **Modal & Export**: Open any painting, zoom in, click **Generate AI Interpretation**, then test **Export PDF** and **Export Word (.docx)** and open both files locally.

---

## 13. Presentation Defence Guide

### 60-Second Technical Pitch
> "ArtMind AI Portal is a full-stack digital art gallery built with React 19, Vite, plain JavaScript/JSX, Node.js/Express, Firebase, and the Google GenAI SDK. It serves 100 verified CC0 paintings from the Cleveland Museum of Art and the Metropolitan Museum of Art locally, so the gallery works fast and reliably. To make discovery approachable, I paired a deterministic museum search engine (`catalogueEngine.js`) with server-side Gemini AI models: `gemini-4-hydrogen` interprets natural-language search queries, analyzes uploaded paintings with honest confidence caveats, generates curatorial readings, and powers a RAG-grounded Art Assistant, while `gemini-embedding-2` computes 3,072-dimensional multimodal vectors for visual similarity retrieval. All private AI keys stay on the Express server, while user favorites, viewing history, collections, and analyses sync to Firebase Firestore under strict per-user security rules—or fall back seamlessly to `localStorage` for guests."

### Architecture & Technology Rationale (Trade-Offs)
- **Why Express (`server.js`) + React SPA instead of pure frontend?** Keeping Gemini calls on Express protects `GEMINI_API_KEY` from browser inspection, lets the server cache AI insights (`insights-cache.json`) and 3072-dim embeddings (`catalogue-embeddings.json`), and logs live analytics (`analytics.json`) across sessions.
- **Why hybrid search (`parseNaturalQuery` + `/api/search/interpret`) instead of AI-only search?** Instant local filtering gives zero-latency results on every keystroke and guarantees search still works if `GEMINI_API_KEY` is missing or rate-limited.
- **Why Firestore + `localStorage` dual persistence?** Visitors can explore and bookmark immediately without forced login (`localStorage`), while Google Sign-In upgrades storage to owner-isolated Firestore documents.
- **Known Current Limitations (Great Honesty Points in a Viva!)**:
  1. `palette` and `colorFamilies` in `src/data/artworks.json` are empty (`[]`) due to an ImageMagick `txt:-` parsing regex mismatch in `scripts/*.mjs`.
  2. Express `/api/*` routes do not verify Firebase ID tokens or enforce rate limiting yet.
  3. Signing in replaces local guest state with Firestore state rather than auto-migrating guest bookmarks.
  4. AI Art Assistant conversations live in React state and reset on tab switch or refresh.

### 15+ Project Defence Q&A

**Q1. Where is `GEMINI_API_KEY` stored, and how do you guarantee the browser never sees it?**
- *Answer:* It is injected into `process.env.GEMINI_API_KEY` on the Node.js server (`.env.example:4`) and read solely inside `getAiClient()` in `server.js:81`. It does not use Vite's `VITE_` prefix and is never imported in `src/`, so it is completely absent from the frontend JavaScript bundle.

**Q2. How is Firebase configured, and isn't the `apiKey` in `firebase-applet-config.json` a security leak?**
- *Answer:* No. Unlike `GEMINI_API_KEY`, the Firebase Web `apiKey` is a public project routing identifier required by `firebase/app` (`src/services/firebase.js:37`). Actual data security is enforced on Google's servers by `firestore.rules` (`request.auth.uid == userId` and `email_verified == true`) plus OAuth authorized domain allowlists.

**Q3. Why are there both `localStorage` and Firestore in `src/App.jsx`?**
- *Answer:* To support frictionless guest exploration (`artmind_guest_*_v1` keys in `App.jsx:30–36`) while offering cross-device cloud persistence via Firestore (`src/services/firebase.js`) once a user signs in with Google. Every write handler checks `if (user?.uid)` to pick the right backend.

**Q4. Walk me through what happens when a user searches `"Paintings with blue and gold"`.**
- *Answer:* As you type, `GalleryView` updates `filters.query` and `filterAndSortArtworks` (`catalogueEngine.js:165`) scores paintings locally using `parseNaturalQuery`. When you submit **Smart Search**, `App.jsx:212` `POST`s to `/api/search/interpret`. `server.js:301` calls `gemini-4-hydrogen` with a JSON schema to extract structured `categories`, `styles`, `colors`, and `keywords`, and returns `intent` to `App.jsx`, which re-ranks the catalogue locally. If Gemini is unavailable, it transparently falls back to `parseNaturalQuery`.

**Q5. How do you prevent the AI Art Assistant from hallucinating fake paintings or accession numbers?**
- *Answer:* It uses Retrieval-Augmented Generation (`server.js:650–718`). First, `server.js` retrieves up to 8 real catalogue records from `src/data/artworks.json` (combining pinned `contextArtworkIds` and `filterAndSortArtworks` matches) and injects them into the prompt. Second, `systemInstruction` instructs the model to cite only those records. Third, line `706` filters `parsed.referencedArtworkIds` through `artworksById.has(id)` before returning anything to the UI.

**Q6. What actually happens inside `/api/ai/analyze-image`? Did you train your own neural network?**
- *Answer:* No custom training was needed. We use two pretrained Gemini models: first, `gemini-4-hydrogen` inspects the uploaded base64 image using multimodal `inlineData` and returns a structured JSON estimate (`likelyStyle`, `styleConfidence` with an explicit caveat, pigments, traits). Second, `gemini-embedding-2` embeds both the image and its description into 3072-dim vectors and ranks cosine similarity against our precomputed `data/catalogue-embeddings.json` (`0.65` embedding weight + `0.35` metadata/palette weight).

**Q7. How does `firestore.rules` stop a malicious user from writing to someone else's favorites or injecting `isAdmin: true`?**
- *Answer:* Every rule under `/users/{userId}` requires `isVerifiedOwner(userId)` (`request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`), checks `data.userId == userId`, validates document ID characters (`^[a-zA-Z0-9_-]+$`), and uses `data.keys().hasOnly([...])` and `affectedKeys().hasOnly([...])` to reject any unexpected fields like `isAdmin`.

**Q8. Why did you use `window.history.replaceState` for `?artwork=` instead of React Router?**
- *Answer:* The app has five top-level tabs managed cleanly by `activeView` state in `App.jsx:66`, plus a detail overlay modal. Using `URLSearchParams` + `replaceState` (`App.jsx:107, 241`) gives shareable deep links to individual paintings without adding router boilerplate.

**Q9. How does the PDF/Word export work—does the server generate the files?**
- *Answer:* No, `src/services/exportService.js` runs 100% in the browser using `jsPDF` and `docx`. It fetches the local CC0 painting JPEG, embeds the image bytes, formats accession specs, palette hexes, verified description, and optional AI commentary, and triggers a client-side `Blob` download.

**Q10. How do your Personalized Recommendations avoid the "cold-start" problem?**
- *Answer:* In `src/utils/recommendations.js:19–34`, when a visitor has zero favorites, history, and search queries (`!hasSignals`), `buildPersonalizedRecommendations` deterministically selects one highlight from each of the six art categories labeled *"Introductory collection highlight in <Category>"*. Once signals exist, it weights favorites (`+3`), views (`+1.5`), artists (`+2.5`), palette proximity, search tokens, and popularity.

**Q11. Why did you use plain `.js`/`.jsx` instead of TypeScript?**
- *Answer:* The project brief explicitly prohibited TypeScript (`.ts`/`.tsx`). Using modern ES Modules (`"type": "module"`), pure JavaScript functions in `src/utils/`, Node's built-in `node:test`, and ESLint keeps the codebase readable and strictly compliant with that constraint.

**Q12. How do you ensure the analytics shown in `AnalyticsView` are real and not hardcoded?**
- *Answer:* `server.js` initializes counters at zero (`getInitialAnalytics()`, line `48`) and updates `data/analytics.json` only when `/api/analytics/event` receives a real interaction or when `/api/ai/analyze-image` / `/api/ai/assistant` completes (`lines 543, 708`). `AnalyticsView.jsx` fetches live totals from `GET /api/analytics`.

**Q13. What happens if `GEMINI_API_KEY` hits a rate limit (HTTP 429) or isn't set?**
- *Answer:* `formatAiError(err)` (`server.js:93–114`) maps `401/403` to `503` and `429/quota` to `429` with clear messages. Smart Search degrades gracefully to deterministic `parseNaturalQuery` matching (`200` with `aiInterpreted: false`), while AI Recognition, Insights, and Assistant display clear inline error alerts (plus a Retry button in the Assistant).

**Q14. What bugs or limitations did you discover while auditing your own code?**
- *Answer:* First, `palette` and `colorFamilies` in `src/data/artworks.json` are `[]` because ImageMagick `txt:-` parsing in `scripts/fetch-collection.mjs` missed spaces/decimals, disabling the pigment filter dropdown and RGB color matching. Second, Express `/api/ai/*` and `/api/analytics/event` endpoints need rate limiting and server-side auth verification before public deployment. Third, collection/analysis Firestore calls in `App.jsx` need `try/catch` error banners, and `firestore.indexes.json` should be verified for `where('userId') + orderBy` queries.

**Q15. How would you scale or improve ArtMind in a V2 release?**
- *Answer:* Fix the ImageMagick palette parser and re-populate `artworks.json`; add `express-rate-limit` and Firebase Admin ID-token checks on `/api/ai/*`; persist Assistant chat threads to Firestore; merge guest `localStorage` items into Firestore on first login; and deploy `firestore.indexes.json` alongside CI automated Playwright + Firebase Emulator tests.

---

## 14. Prioritized Learning Roadmap

Follow this stage-by-stage path using your own files to master every layer of the stack:

### Stage 1 — Pure JavaScript Logic & React State (Days 1–2)
- **Read:** `src/utils/catalogueEngine.js`, `src/utils/recommendations.js`, `src/main.jsx`, `src/App.jsx`, `src/components/GalleryView.jsx`.
- **Concepts:** ES Modules, `Array.map`/`filter`/`sort`/`reduce`, `Map`/`Set`, React `useState`, `useEffect`, `useMemo`, `useCallback`, controlled inputs.
- **Exercise:** Add a test case in `src/utils/catalogueEngine.test.js` for a new search query (e.g., `"Impressionist flowers"`) and re-run `node --test src/utils/*.test.js`.
- **Self-Check:** Explain why `App.jsx` holds `favorites`, `history`, and `filters` instead of keeping them inside `GalleryView.jsx`.

### Stage 2 — Express Backend, APIs & Caching (Days 3–4)
- **Read:** `server.js` (lines `1–271`, `725–788`) and `src/components/AnalyticsView.jsx`.
- **Concepts:** Express routing (`app.get`, `app.post`), HTTP status codes (`200`, `400`, `404`, `429`, `503`), `fetch()` with `async/await`, atomic JSON writes (`writeJsonSafe`), Vite middleware mode vs. `dist/` serving.
- **Exercise:** Trace a `GET /api/artworks/art-001` request from `ArtworkDetailModal.jsx:57` into `server.js:257–270` and `data/insights-cache.json`.
- **Self-Check:** Explain what `app.use(express.json({ limit: '10mb' }))` does and why `analyze-image` would fail without raising the default `100kb` Express body limit.

### Stage 3 — AI Engineering with `@google/genai` (Days 5–6)
- **Read:** `server.js` (lines `272–723`), `src/components/AiRecognitionView.jsx`, `src/components/ArtAssistantView.jsx`.
- **Concepts:** Server-side API key security (`process.env`), structured JSON output (`responseMimeType` + `responseSchema`), multimodal `inlineData`, Retrieval-Augmented Generation (RAG), and vector embeddings + cosine similarity (`gemini-embedding-2`).
- **Exercise:** Look at `server.js:503–516` and calculate how changing the blend weights (`0.65` embedding vs. `0.35` metadata) would affect results if metadata styles didn't match.
- **Self-Check:** Explain the difference between *classification via prompt/schema* (`gemini-4-hydrogen`) and *semantic retrieval via embeddings* (`gemini-embedding-2`).

### Stage 4 — Firebase Auth, Firestore & Security (Days 7–8)
- **Read:** `src/services/firebase.js`, `firestore.rules`, `firebase-blueprint.json`, `security_spec.md`.
- **Concepts:** OAuth popup flow, `onAuthStateChanged`, Firestore document/subcollection paths, server timestamps (`request.time`), security rules (`hasOnly`, `affectedKeys`, `email_verified`), threat modeling (unauthenticated endpoints, rate limits).
- **Exercise:** Take payload #2 and #3 from `security_spec.md` (`lines 13–14`) and trace which exact lines in `firestore.rules` reject them.
- **Self-Check:** Explain why `isVerifiedOwner` allows a user to create `/users/{uid}/favorites/art-001` only when `request.resource.data.userId == userId` and `createdAt == request.time`.
