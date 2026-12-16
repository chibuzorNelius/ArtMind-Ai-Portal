# ArtMind AI Portal

ArtMind AI Portal is a web-based digital art museum and study tool where visitors can browse 100 public-domain paintings, search using everyday language, upload a painting image for AI style analysis, and chat with an AI art guide.

For deeper technical notes on API routes, database rules, and system design, see [doc.md](./doc.md).

---

## 1. About the Project

Many online museum archives store valuable art records, but they can feel overwhelming if you do not already know formal art-history terms or the exact artist's name.

ArtMind AI Portal solves this by pairing verified museum painting records with helpful AI discovery tools:

- **Students and casual art lovers** can search by mood, color, or topic (for example, *"peaceful mountain landscapes"* or *"paintings with blue and gold"*), inspect zoomed artwork details, and save favorites.
- **Learners and researchers** can upload an image of a painting to see a visual style estimate, color palette breakdown, and visually similar works from the museum collection, or export formatted PDF and Word study sheets.

---

## 2. Main Features

- **Curated Painting Gallery**: Browse 100 public-domain paintings organized into 6 categories (*Abstract art*, *Landscape*, *Flower and floral art*, *Nature and still life*, *Figurative and portrait art*, and *Religious art*), with filters for movement, artist, medium/support, dominant color family, and sort order.
- **Smart Search**: Filters instantly as you type, and can also use Google Gemini to interpret natural-language questions (falling back cleanly to built-in keyword/color matching if AI is unavailable).
- **Artwork Detail View & Document Export**: Open any painting in a high-contrast inspection modal with zoom controls, verified museum metadata, color swatches, optional AI commentary, and one-click **PDF** or **Word (`.docx`)** downloads.
- **AI Painting Recognition Studio**: Upload a JPEG, PNG, or WebP painting image (or try the built-in sample painting) to get a visual style estimate, explanation, extracted colors, and up to 6 matching artworks from the collection.
- **AI Art Assistant (Full Page + Floating Drawer)**: Ask questions about painting techniques, compare two selected works side by side, and view live streaming answers with links back to paintings in the catalogue.
- **Personal Study Dashboard (Sign-In Required)**: Save favorites, track recently viewed paintings, organize custom themed collections, view personalized artwork recommendations, and review saved AI image analyses synced to Firebase Firestore.
- **Collection Analytics (Sign-In Required)**: View real recorded counts for artwork views, favorites, searches, image analyses, assistant messages, and document exports.

---

## 3. How It Works

ArtMind runs as one unified web application with a React frontend and a Node.js (Express) backend:

1. **Frontend (Browser)**: Allows visitors to browse the public gallery, filter/search locally, and inspect individual artwork records. Signing in with Google unlocks AI Recognition, Art Assistant, AI Smart Search, Personal Dashboard, Favorites/Collections, and Collection Analytics synced via Firebase Firestore and verified Bearer tokens.
2. **Museum Catalogue Data**: The 100 paintings and their images are stored locally inside the project (`src/data/artworks.json` and `public/artworks/`), so gallery browsing and image loading work reliably without relying on third-party image servers at runtime.
3. **Backend Server (`server.js`)**: Serves the app and handles `/api/*` requests. It validates uploads, enforces rate limits, records real usage analytics (`data/analytics.json`), caches AI insights and embeddings, and connects safely to Google Gemini using the server-side `GEMINI_API_KEY`.

---

## 4. Technologies Used

- **Frontend**: React 19, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js (20+), Express 4
- **AI Integration**: Google GenAI SDK (`@google/genai` with `gemini-3.5-flash-lite` and `gemini-embedding-2`)
- **Authentication & Cloud Storage**: Firebase Authentication (Google Sign-In) and Cloud Firestore
- **Document Exports**: `jspdf` (PDF) and `docx` (Word documents)
- **Testing & Code Quality**: Built-in Node test runner (`node --test`) and ESLint (including Firebase security rules linting)

---

## 5. Getting Started

### Prerequisites

- **Node.js version 20 or higher** (includes `npm`)
- Optional: A **Google Gemini API key** (required only for live AI search interpretation, image recognition, live AI chat, and AI-generated insights/recommendations)

### Installation

1. Clone or download the project folder and open a terminal inside it.
2. Install the required packages:

   ```bash
   npm install
   ```

---

## 6. Environment Configuration

1. Copy `.env.example` to `.env` in the project root:

   ```bash
   cp .env.example .env
   ```

2. Open `.env` and add your server-side Gemini API key if you want live AI features enabled:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_CHAT_MODEL=
   GEMINI_EMBEDDING_MODEL=
   GEMINI_TIMEOUT_MS=
   GEMINI_VISION_MODEL=
   PORT=3000
   NODE_ENV=development
   ```

   - Never commit your `.env` file or share your `GEMINI_API_KEY` publicly. It stays strictly on the server and is never sent to the browser.
   - Leave the optional model fields blank to use the tested defaults (`gemini-3.5-flash-lite` and `gemini-embedding-2`).
   - Firebase client settings are already configured in `firebase-applet-config.json`. If you deploy to a custom domain, add that domain under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works there.

---

## 7. How to Run

### Start in Development Mode

Starts both the Express backend and Vite frontend together on port `3000`:

```bash
npm run dev
```

Then open `http://localhost:3000` in your browser.

### Run Automated Tests and Linting

```bash
npm test      # Runs unit tests for search, recommendations, security checks, and AI helpers
npm run lint  # Checks JS/JSX code and Firestore security rules
```

### Build and Run for Production

```bash
npm run build
NODE_ENV=production npm start
```

### Deploying to Vercel

This repository includes `vercel.json` and `api/index.js` so Vercel serves the built Vite frontend (`dist/`) alongside the Express `/api/*` serverless routes:

1. Push the updated repository to GitHub and redeploy on Vercel.
2. In **Vercel Project Settings → Environment Variables**, add `GEMINI_API_KEY` (and redeploy).
3. In **Firebase Console → Authentication → Settings → Authorized domains**, add your Vercel domain (e.g., `art-mind-ai-portal.vercel.app`) so Google Sign-In works there.

---

## 8. Known Limitations

- **AI features require an API key**: Without `GEMINI_API_KEY` set on the server, the public gallery, filtering, deterministic search, verified metadata exports, and authenticated study/analytics features still work, while AI-only actions return a clear configuration notice.
- **No physical authentication of artworks**: AI image recognition and curatorial commentary are educational visual estimates generated by Gemini, clearly labeled as AI-assisted rather than certified art conservation opinions.
- **Google Sign-In required for interactive AI & personal features**: Browsing the public gallery and inspecting artwork records is open to all visitors; protected routes (`/dashboard`, `/analytics`, `/assistant`, `/recognition`) and `/api/ai/*`, `/api/analytics*`, and `/api/search/interpret` endpoints require a verified Google Sign-In session.
- **Single-server file caches**: Server analytics (`data/analytics.json`), AI insight caches (`data/insights-cache.json`), and embeddings (`data/catalogue-embeddings.json`) are stored as local JSON files on disk, which assumes a single Node.js server instance with persistent disk if caches need to survive restarts.

---

## 9. Credits and Acknowledgements

- **Artwork Images and Museum Records**: Sourced under **CC0 1.0 Universal (Public Domain)** from **The Cleveland Museum of Art Open Access API** and **The Metropolitan Museum of Art Collection API**.
- **AI & Cloud Platform**: Powered by Google Gemini (`@google/genai`) and Firebase.
