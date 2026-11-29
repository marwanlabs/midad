# Claude Code Implementation Plan: Personal EPUB Reader

**Agent Instructions:** 
You are acting as the lead software engineer. You must follow this implementation plan strictly in sequence. Do not jump ahead to later phases until the current phase is fully complete and verified. After completing each phase, briefly report your success and state that you are moving to the next phase.

## Phase 0: Project Initialization & Documentation
*Task: Establish the project structure and architectural documentation.*
1. Read `brd.md` and `init.sql` to understand the full scope.
2. Generate a `design.md` file detailing the UI/UX layout, component hierarchy (using shadcn/ui), and color scheme (Light/Dark/Sepia).
3. Generate an `architecture.md` file detailing the Next.js API routes, PWA service worker strategy, Docker volume structure, and data flow.
4. Generate a `todo.md` checklist containing all steps from this plan to track your own progress.

## Phase 1: Infrastructure & Database (Docker)
*Task: Set up the local backend environment.*
1. Create a `docker-compose.yml` file configuring:
    * A Next.js web container (placeholder for now).
    * A PostgreSQL 15+ database container.
    * Volumes for `/data/epubs`, `/data/dictionaries`, and `/var/lib/postgresql/data`.
2. Configure the Postgres container to run `init.sql` on startup (mount to `/docker-entrypoint-initdb.d/`).
3. Set up the ORM: Initialize Prisma (or Drizzle) in the project, introspect the database schema created by `init.sql`, and generate the client.

## Phase 2: Frontend Scaffolding & UI Foundation
*Task: Initialize the Next.js app and UI components.*
1. Bootstrap a Next.js (App Router) project with Tailwind CSS and TypeScript.
2. Install and configure `shadcn/ui`. Add essential components: `button`, `drawer`, `dialog`, `input`, `toast`, `dropdown-menu`, `scroll-area`.
3. Configure the app as a Progressive Web App (PWA) using `next-pwa` or `serwist`. Generate a basic `manifest.json` and service worker for offline caching.
4. Integrate Clerk for authentication and protect the main application routes.

## Phase 3: Core EPUB Integration & Layout
*Task: Build the reading interface.*
1. Install `epubjs`.
2. Create the main `Reader` component. Implement the EPUB.js iframe rendering.
3. Add touch-friendly navigation controls (swipe to turn pages, tap edges).
4. Implement typography controls (font size, font family, theme toggle).
5. Implement the Outline/TOC drawer using EPUB.js navigation data.
6. Connect reading progress syncing: Listen to EPUB.js location change events, extract the CFI, and debounce a POST request to a Next.js API route to update the `reading_progress` table.

## Phase 4: File Upload & Backend Processing
*Task: Handle BYOB (Bring Your Own Book).*
1. Create an upload dashboard UI.
2. Create a Next.js API route to handle `multipart/form-data` EPUB uploads.
3. Save the `.epub` file to the local Docker volume `/data/epubs`.
4. Parse the EPUB metadata (Title, Author, Cover) using a Node.js library (like `epub2` or `epub-parser`) and insert a new record into the `books` table.

## Phase 5: Search Implementation (Global & Local)
*Task: Implement text extraction and searching.*
1. **Extraction:** After an EPUB is uploaded, write a background utility to extract raw text from each chapter and insert it into the `book_contents` table (triggering the PG Arabic Full-Text Search vector).
2. **Global Search:** Create a search API route that queries `book_contents` using `to_tsquery('arabic', query)`. Build a UI drawer to display global results.
3. **Local Search:** Implement a search bar inside the `Reader` component that utilizes EPUB.js's native search functionality to find and highlight matches in the current DOM.

## Phase 6: Dictionary & Vocabulary Builder
*Task: Offline definitions and word saving.*
1. Implement a local IndexedDB cache on the frontend to store dictionary data for offline use.
2. Build an API route that reads StarDict files from `/data/dictionaries` to populate the frontend cache.
3. Implement text selection in the `Reader` component. On long-press/selection, capture the word, query the local IndexedDB dictionary, and open a bottom drawer with the definition.
4. Add a "Save to Vocabulary" button in the drawer that POSTs the word, context, and definition to the `vocabulary_builder` table.
5. Create a Vocabulary Dashboard page to list all saved words.

## Phase 7: Annotations & Export
*Task: Highlighting and data extraction.*
1. Implement EPUB.js text highlighting (capture CFI range and inject CSS colors).
2. Build an API route to save highlights and notes to the `annotations` table.
3. Create the Export module: Add API routes to fetch user data and convert it to CSV and Markdown.
4. Add a UI modal in the settings or dashboard allowing the user to trigger these downloads.

## Phase 8: Final Polish & Testing
*Task: Ensure mobile-first quality.*
1. Test all swipe interactions and bottom sheets (drawers) on mobile viewports.
2. Ensure the PWA manifest prompts for installation correctly.
3. Verify that offline caching works for the UI and dictionary lookups.