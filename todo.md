# Project TODO Checklist

## Phase 0: Project Initialization & Documentation
- [x] Initialize Git repository
- [x] Read BRD (`personal_epub_reader_brd.md`) and SQL schema (`sql.sql`)
- [x] Generate `design.md`
- [x] Generate `architecture.md`
- [x] Generate `todo.md`

## Phase 1: Infrastructure & Database (Docker)
- [ ] Copy `sql.sql` to `init.sql` for Docker Postgres entrypoint
- [ ] Create `docker-compose.yml` (Next.js app, PostgreSQL 16, volumes for `/data/epubs`, `/data/dictionaries`, `/var/lib/postgresql/data`)
- [ ] Create `Dockerfile` for Next.js production container
- [ ] Create `.env.example` and `.env`
- [ ] Initialize Prisma ORM and define `prisma/schema.prisma` matching `init.sql`
- [ ] Generate Prisma client and `src/lib/db.ts` singleton

## Phase 2: Frontend Scaffolding & UI Foundation
- [ ] Bootstrap Next.js (App Router) with Tailwind CSS and TypeScript
- [ ] Install and configure `shadcn/ui` components (`button`, `drawer`, `dialog`, `input`, `toast`/`sonner`, `dropdown-menu`, `scroll-area`)
- [ ] Configure PWA (`public/manifest.json`, icons, `public/sw.js` service worker, registration component)
- [ ] Integrate Clerk authentication (`@clerk/nextjs`, `src/middleware.ts`, sign-in/sign-up routes)

## Phase 3: Core EPUB Integration & Layout
- [ ] Install `epubjs`
- [ ] Build main `Reader` component with EPUB.js iframe rendering (RTL/LTR support)
- [ ] Add touch-friendly navigation controls (swipe to turn pages, tap edges, center tap HUD)
- [ ] Implement typography controls (font size, font family, line height, Light/Dark/Sepia themes)
- [ ] Implement Outline/TOC drawer using EPUB.js navigation data
- [ ] Connect reading progress syncing (`/api/progress` + debounced CFI updates)

## Phase 4: File Upload & Backend Processing
- [ ] Create Library & Upload Dashboard UI
- [ ] Create `/api/books/upload` route for `multipart/form-data` EPUB uploads
- [ ] Save `.epub` files to `/data/epubs`
- [ ] Parse EPUB metadata (Title, Author, Cover, Language) and insert into `books` table
- [ ] Create `/api/books`, `/api/books/[id]`, `/api/books/[id]/file`, `/api/books/[id]/cover`

## Phase 5: Search Implementation (Global & Local)
- [ ] Implement chapter text extraction utility on upload into `book_contents` (with Arabic normalization)
- [ ] Create `/api/search` route using PostgreSQL `to_tsquery('arabic', query)`
- [ ] Build Global Search UI drawer
- [ ] Implement Local Search bar/drawer inside `Reader` using EPUB.js native search

## Phase 6: Dictionary & Vocabulary Builder
- [ ] Implement local IndexedDB cache (`src/lib/dictionary-db.ts`) for offline dictionary lookups
- [ ] Build `/api/dictionaries` route reading StarDict files from `/data/dictionaries`
- [ ] Implement text selection in `Reader` -> IndexedDB lookup -> bottom drawer definition
- [ ] Add "Save to Vocabulary" button posting to `/api/vocabulary`
- [ ] Create Vocabulary Dashboard page (`/vocabulary`)

## Phase 7: Annotations & Export
- [ ] Implement EPUB.js text highlighting (CFI range + multi-color CSS injection)
- [ ] Build `/api/annotations` and `/api/annotations/[id]` routes
- [ ] Create `/api/export` route supporting Markdown (`.md`) and CSV (`.csv`)
- [ ] Add Export UI modal in Dashboard/Settings

## Phase 8: Final Polish & Testing
- [ ] Verify mobile-first responsive layout, touch targets, and bottom drawers
- [ ] Verify PWA manifest and service worker offline caching
- [ ] Run TypeScript check and Next.js production build (`npm run build`)
- [ ] Update `todo.md` and zip repository (including `.git`, excluding `node_modules`) into `epub-reader-repo.zip`
