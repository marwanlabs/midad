# Architecture Document: Self-Hosted Personal EPUB Reader & Vocabulary Builder

## 1. High-Level System Architecture
The application is a self-hosted, single-tenant/family Next.js (App Router) full-stack PWA backed by PostgreSQL 15+ and local Docker volume storage.

```text
[ Mobile / Desktop Browser (PWA) ]
   ├── Service Worker (Offline UI shell & static assets)
   ├── IndexedDB (Offline StarDict dictionary cache + offline reading settings)
   ├── EPUB.js (Client-side EPUB rendering, RTL/LTR pagination, local search, CFI highlights)
   └── HTTPS / HTTP API calls
          │
          ▼
[ Next.js App Container (Node.js 20) ]
   ├── Clerk Middleware (Route & API authentication)
   ├── App Router Pages (/, /read/[bookId], /vocabulary)
   ├── API Routes (/api/*)
   ├── Prisma ORM (PostgreSQL client)
   └── Local Volume I/O (/data/epubs, /data/dictionaries)
          │
          ▼
[ PostgreSQL 15+ Container ]
   ├── Tables: books, book_contents, reading_progress, annotations, vocabulary_builder
   ├── Triggers: auto-updated timestamps & Arabic tsvector generation
   └── GIN Index on book_contents.search_vector
```

## 2. Docker & Volume Structure
Defined in `docker-compose.yml`:
- **`web` service:** Next.js production container exposing port `3000`.
  - Mounts `./data/epubs:/data/epubs` (uploaded `.epub` files and extracted cover images).
  - Mounts `./data/dictionaries:/data/dictionaries` (StarDict `.ifo`/`.idx`/`.dict` or `.json` dictionary files).
- **`db` service:** `postgres:16-alpine` container exposing port `5432`.
  - Mounts `postgres_data:/var/lib/postgresql/data` for persistence.
  - Mounts `./init.sql:/docker-entrypoint-initdb.d/01-init.sql:ro` to initialize tables, triggers, and GIN indexes on first startup.

## 3. Next.js API Routes

| Endpoint | Methods | Purpose |
| :--- | :--- | :--- |
| `/api/books` | `GET` | List all uploaded books with their latest `reading_progress`. |
| `/api/books/upload` | `POST` | Handle `multipart/form-data` EPUB upload, save to `/data/epubs`, parse metadata & cover, insert into `books`, and extract chapter text into `book_contents`. |
| `/api/books/[id]` | `GET`, `DELETE` | Get book metadata & progress, or delete book record and files. |
| `/api/books/[id]/file` | `GET` | Stream the raw `.epub` file from `/data/epubs` to EPUB.js in the browser. |
| `/api/books/[id]/cover` | `GET` | Serve the extracted cover image for a book. |
| `/api/progress` | `GET`, `POST` | Fetch or upsert (`book_id` unique) the current EPUB CFI and `progress_percentage` in `reading_progress`. |
| `/api/search` | `GET` | Global search across `book_contents` (using `to_tsquery('arabic', ...)` + tashkeel-normalized ILIKE fallback) and `annotations`. |
| `/api/dictionaries` | `GET` | Read StarDict (`.ifo`/`.idx`/`.dict`) or JSON dictionary files from `/data/dictionaries` (with built-in starter EN-EN/AR-AR/EN-AR fallback entries if volume is empty) to hydrate browser IndexedDB. |
| `/api/vocabulary` | `GET`, `POST` | List saved vocabulary words (with optional search/book/mastered filters) or save a new word with context & definition. |
| `/api/vocabulary/[id]` | `PATCH`, `DELETE` | Toggle `mastered` status or delete a vocabulary entry. |
| `/api/annotations` | `GET`, `POST` | Fetch highlights/notes for a book or create a new highlight/note with CFI range and color. |
| `/api/annotations/[id]` | `PATCH`, `DELETE` | Update note content/color or delete an annotation. |
| `/api/export` | `GET` | Export highlights, notes, and/or vocabulary in `markdown` (`.md`) or `csv` (`.csv`) format with `Content-Disposition: attachment`. |

## 4. Arabic Text Normalization Strategy
To guarantee *tashkeel*-agnostic search:
- Strip Arabic diacritics (`\u064B-\u065F`, `\u0670`) and tatweel (`\u0640`).
- Normalize Alef variants (`أ`, `إ`, `آ` -> `ا`), Teh Marbuta (`ة` -> `ه`), and Alef Maksura (`ى` -> `ي`).
- Applied both when indexing text into `book_contents` (alongside PostgreSQL's `to_tsvector('arabic', ...)`) and in client-side local search inside EPUB.js.

## 5. PWA & Offline Strategy
- **Web App Manifest (`/manifest.json`):** Configured with `display: "standalone"`, mobile icons, theme color, and start URL `/`.
- **Service Worker (`/sw.js`):**
  - Precaches the app shell and static assets.
  - Network-first strategy for API calls with graceful offline fallback.
  - Cache-first strategy for static assets, fonts, and previously loaded EPUB files (`/api/books/[id]/file`).
- **IndexedDB (`maktaba-dict-db`):** Stores dictionary entries locally in the browser so word lookups work instantaneously and completely offline while reading.

## 6. Authentication (Clerk)
- `@clerk/nextjs` wraps the application in `<ClerkProvider>`.
- `src/middleware.ts` protects application routes (`/`, `/read/*`, `/vocabulary`, `/api/*`) when Clerk environment keys are configured, while allowing graceful local/demo mode if placeholder keys are used during initial setup.
