# Project TODO Checklist

## Phase 0: Project Initialization & Documentation
- [x] Initialize Git repository
- [x] Read BRD (`personal_epub_reader_brd.md`) and SQL schema (`sql.sql`)
- [x] Generate `design.md`
- [x] Generate `architecture.md`
- [x] Generate `todo.md`

## Phase 1: Infrastructure & Database (Docker)
- [x] Copy `sql.sql` to `init.sql` for Docker Postgres entrypoint
- [x] Create `docker-compose.yml` (Next.js app, PostgreSQL 16, volumes for `/data/epubs`, `/data/dictionaries`, `/var/lib/postgresql/data`)
- [x] Create `Dockerfile` for Next.js production container
- [x] Create `.env.example` and `.env`
- [x] Initialize Prisma ORM and define `prisma/schema.prisma` matching `init.sql`
- [x] Generate Prisma client and `src/lib/db.ts` singleton

## Phase 2: Frontend Scaffolding & UI Foundation
- [x] Bootstrap Next.js (App Router) with Tailwind CSS and TypeScript
- [x] Install and configure `shadcn/ui` components (`button`, `drawer`, `dialog`, `input`, `sonner`, `dropdown-menu`, `scroll-area`)
- [x] Configure PWA (`public/manifest.json`, icons, `public/sw.js` service worker, registration component)
- [x] Integrate Clerk authentication (`@clerk/nextjs`, `src/middleware.ts`, sign-in/sign-up routes)

## Phase 3: Core EPUB Integration & Layout
- [x] Install `epubjs`
- [x] Build main `Reader` component with EPUB.js iframe rendering (RTL/LTR support)
- [x] Add touch-friendly navigation controls (swipe to turn pages, tap edges, center tap HUD)
- [x] Implement typography controls (font size, font family, line height, Light/Dark/Sepia themes)
- [x] Implement Outline/TOC drawer using EPUB.js navigation data
- [x] Connect reading progress syncing (`/api/progress` + debounced CFI updates)

## Phase 4: File Upload & Backend Processing
- [x] Create Library & Upload Dashboard UI
- [x] Create `/api/books/upload` route for `multipart/form-data` EPUB uploads
- [x] Save `.epub` files to `/data/epubs`
- [x] Parse EPUB metadata (Title, Author, Cover, Language) and insert into `books` table
- [x] Create `/api/books`, `/api/books/[id]`, `/api/books/[id]/file`, `/api/books/[id]/cover`

## Phase 5: Search Implementation (Global & Local)
- [x] Implement chapter text extraction utility on upload into `book_contents` (with Arabic normalization)
- [x] Create `/api/search` route using PostgreSQL `to_tsquery('arabic', query)`
- [x] Build Global Search UI drawer
- [x] Implement Local Search bar/drawer inside `Reader` using EPUB.js native search

## Phase 6: Dictionary & Vocabulary Builder
- [x] Implement local IndexedDB cache (`src/lib/dictionary-db.ts`) for offline dictionary lookups
- [x] Build `/api/dictionaries` route reading StarDict files from `/data/dictionaries`
- [x] Implement text selection in `Reader` -> IndexedDB lookup -> bottom drawer definition
- [x] Add "Save to Vocabulary" button posting to `/api/vocabulary`
- [x] Create Vocabulary Dashboard page (`/vocabulary`)

## Phase 7: Annotations & Export
- [x] Implement EPUB.js text highlighting (CFI range + multi-color CSS injection)
- [x] Build `/api/annotations` and `/api/annotations/[id]` routes
- [x] Create `/api/export` route supporting Markdown (`.md`) and CSV (`.csv`)
- [x] Add Export UI modal in Dashboard/Settings

## Phase 8: Final Polish & Testing
- [x] Verify mobile-first responsive layout, touch targets, and bottom drawers
- [x] Verify PWA manifest and service worker offline caching
- [x] Run TypeScript check and Next.js production build (`npm run build`)
- [x] Update `todo.md` and zip repository (including `.git`, excluding `node_modules`) into `epub-reader-repo.zip`
