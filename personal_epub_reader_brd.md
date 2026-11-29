# Business Requirements Document (BRD)
## Project: Self-Hosted Personal EPUB Reader & Vocabulary Builder

### 1. Project Overview
The objective is to build a self-hosted, mobile-first web application for reading EPUB files, modeled after the Kindle experience. The application will heavily emphasize Arabic language support (including RTL layouts and *tashkeel*-agnostic search) alongside English. It will feature offline capabilities, a robust vocabulary builder with local dictionary support, and extensive annotation tools.

**Target Audience:** Personal use (Single-tenant or family use).
**Primary Interface:** Mobile devices (touchscreens) on the go, necessitating a Progressive Web App (PWA) architecture.

### 2. Technology Stack
*   **Development Tool:** Claude Code
*   **Frontend Ecosystem:** Next.js (React), Tailwind CSS, shadcn/ui.
*   **Architecture:** Progressive Web App (PWA) for native-like mobile experience and offline caching.
*   **EPUB Rendering Engine:** EPUB.js (Handles RTL, pagination, and DOM injection).
*   **Backend & API:** Next.js API Routes / Node.js backend.
*   **Database & Search:** PostgreSQL (Self-hosted via Docker) utilizing native Full-Text Search and Arabic dictionaries.
*   **Authentication:** Clerk (for simple, secure personal access).
*   **Deployment:** Self-hosted Docker stack (Docker Compose encompassing the app, PostgreSQL database, and local volume mounts for books and dictionaries).

### 3. Core Features & Requirements

#### 3.1. Library & Content Management (BYOB)
*   **Upload:** Users can upload DRM-free EPUB files directly to the platform.
*   **Storage:** EPUB files are stored in a local Docker volume.
*   **Parsing:** Upon upload, a backend worker extracts the book's metadata (Title, Author, Cover), table of contents (outline), and raw text for database indexing.

#### 3.2. Reading Experience & Typography
*   **Engine:** Powered by EPUB.js within an iframe/view, natively handling Arabic (RTL) and English (LTR) page progression.
*   **Customization:** 
    *   Font family selection (including optimized Arabic web fonts).
    *   Font size, line height, and margin adjustments.
    *   Background and font color pickers (including preset themes: Light, Dark, Sepia).
*   **Navigation:** Swipe-to-turn pages, progress bar, and Table of Contents (Outline) viewer.
*   **Sync:** Reading progress (tracked via EPUB CFIs) is synced to PostgreSQL so the user can resume exactly where they left off.

#### 3.3. Advanced Search Capabilities
*   **Arabic Text Normalization:** Search must ignore *tashkeel* (vocalization diacritics) and normalize characters (e.g., treating أ, إ, آ as ا). A search for a non-vocalized word must match its vocalized equivalent in the text.
*   **Global Search:** Querying the PostgreSQL database to find keywords across *all* uploaded books, notes, and bookmarks.
*   **Local Search:** In-browser search using EPUB.js to find keywords within the currently open book without requiring a server roundtrip.

#### 3.4. Dictionary & Vocabulary Builder
*   **Local Dictionaries:** Support for uploading/mounting standard dictionary files (e.g., StarDict format) via Docker. Must include EN-EN, AR-AR, and EN-AR.
*   **Offline Access:** Dictionary data is fetched and cached locally in the browser via IndexedDB for offline, on-the-go lookups.
*   **Lookup & Save:** Long-pressing a word highlights it, triggers a bottom sheet (shadcn/ui drawer) with the definition, and automatically saves the word and its context to the Vocabulary Builder.
*   **Vocabulary Dashboard:** A dedicated screen to review saved words, their definitions, and the original sentence where they were found.

#### 3.5. Annotations & Export
*   **Highlighting & Notes:** Users can select text to highlight (with multi-color support) and attach personal text notes.
*   **Bookmarks:** Ability to bookmark specific pages/CFIs for quick reference.
*   **Dual-Format Export:** Users can export their highlights, notes, and vocabulary lists. The UI will provide a choice to export as:
    1.  **Markdown (.md):** Formatted for personal knowledge bases (e.g., Obsidian, Zettelkasten).
    2.  **CSV:** For spreadsheet analysis or flashcard generation (e.g., Anki).

### 4. UI/UX & Mobile-First Constraints
*   **Touch Optimization:** All interactive elements must be sized for thumbs. Menus will utilize swipeable bottom sheets (Drawers) rather than desktop-style popovers.
*   **PWA Installability:** The app must include a Web App Manifest and Service Workers to allow installation to a mobile home screen, hiding the browser address bar.
*   **Responsiveness:** While optimized for mobile, the UI must fluidly adapt to tablet and desktop screens.

### 5. Infrastructure & Deployment (Docker)
*   **Container 1:** Next.js Web App (Frontend + API).
*   **Container 2:** PostgreSQL Database (Configured with pg_trgm and Arabic dictionaries).
*   **Volumes:** 
    *   `/data/epubs` for uploaded books.
    *   `/data/dictionaries` for StarDict files.
    *   `/data/postgres` for database persistence.
*   **Environment Variables:** Configured in a `.env` file (Clerk keys, Database connection strings, etc.).