# Design Document: Self-Hosted Personal EPUB Reader & Vocabulary Builder

## 1. Design Philosophy & Mobile-First Principles
- **Kindle-Inspired Minimalism:** Distraction-free reading canvas. Controls fade away while reading and reveal smoothly on center-tap.
- **Thumb-First Ergonomics:** Primary navigation, typography controls, TOC, dictionary lookups, and highlight tools use swipeable bottom sheets (`shadcn/ui` Drawer / Vaul) instead of desktop popovers.
- **Bilingual & Bidirectional (RTL/LTR):** First-class Arabic (RTL) and English (LTR) support, including optimized Arabic web fonts (`Amiri`, `Noto Naskh Arabic`, `Cairo`) alongside English serif/sans fonts (`Literata`, `Inter`, `Georgia`).
- **PWA Native Feel:** Standalone display mode (`display: "standalone"`), safe-area insets for notched phones, and tactile touch targets (minimum `44x44px`).

## 2. Color Schemes & Reading Themes

| Token | Light Theme | Sepia Theme | Dark Theme |
| :--- | :--- | :--- | :--- |
| Canvas Background | `#FFFFFF` | `#F4ECD8` | `#121212` |
| Surface / Drawer | `#F8FAFC` | `#EAE0C8` | `#1E1E1E` |
| Primary Text | `#1A1A1A` | `#3B2F2F` | `#E5E5E5` |
| Muted Text | `#64748B` | `#7A6A58` | `#A1A1AA` |
| Accent / Primary | `#2563EB` | `#8B5A2B` | `#60A5FA` |
| Border | `#E2E8F0` | `#D8CBB0` | `#2E2E2E` |

### Highlight Colors
- **Yellow:** `rgba(253, 224, 71, 0.45)` (`yellow`)
- **Green:** `rgba(134, 239, 172, 0.45)` (`green`)
- **Blue:** `rgba(147, 197, 253, 0.45)` (`blue`)
- **Pink:** `rgba(249, 168, 212, 0.45)` (`pink`)

## 3. UI/UX Layout & Screen Architecture

### 3.1. Library Dashboard (`/`)
- **Top App Bar:** App title ("Maktaba"), Global Search trigger button, Vocabulary Dashboard link, Export modal trigger, and Clerk `UserButton`.
- **Upload Area:** Prominent "Upload EPUB" button / drag-and-drop trigger opening the Upload Dialog.
- **Book Grid:** Responsive grid (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5`) displaying book cover thumbnails, title, author, language badge (`AR`/`EN`), and reading progress bar.
- **Bottom Navigation Bar (Mobile):** Quick tabs for Library, Search, Vocabulary, and Export/Settings.

### 3.2. Reader View (`/read/[bookId]`)
- **Full-Viewport Canvas:** EPUB.js rendition iframe occupying `100dvh`.
- **Touch Zones:**
  - Left 20% tap: Previous page (LTR) / Next page (RTL).
  - Right 20% tap: Next page (LTR) / Previous page (RTL).
  - Center 60% tap: Toggle Top & Bottom HUD overlays.
  - Horizontal Swipe: Turn pages naturally respecting book direction (`rtl` vs `ltr`).
- **Top HUD Overlay:** Back to Library, Book Title, Local Search button, Bookmark toggle, TOC Drawer trigger, Typography Drawer trigger.
- **Bottom HUD Overlay:** Interactive progress scrubber slider, current percentage, and chapter label.
- **Drawers (Bottom Sheets):**
  - **TOC / Outline Drawer:** Scrollable nested chapter list (`ScrollArea`) + Bookmarks tab + Highlights tab.
  - **Typography & Theme Drawer:** Theme pills (Light / Sepia / Dark), Font Family selector, Font Size `-`/`+`, Line Height slider, Margin slider.
  - **Local Search Drawer:** Input with Arabic-normalized matching and jump-to-CFI result list.
  - **Selection / Dictionary / Annotation Drawer:** Triggered on text selection/long-press:
    - Shows selected word/phrase.
    - Offline IndexedDB dictionary lookup result (EN-EN, AR-AR, EN-AR).
    - "Save to Vocabulary" button (persists word, context sentence, definition).
    - Multi-color Highlight buttons + optional Note textarea + Save Highlight button.

### 3.3. Vocabulary Dashboard (`/vocabulary`)
- **Header & Filters:** Search saved words, filter by All / Learning / Mastered, filter by Book, and Export trigger.
- **Word Cards:** Displays word, language badge, definition/translation, original context sentence, book title, "Mastered" toggle, and delete action.

### 3.4. Global Search Drawer
- Accessible from the Library and Top Bar.
- Queries PostgreSQL Full-Text Search (`to_tsvector('arabic', ...)` + normalized text fallback) across all books, annotations, and bookmarks.
- Displays highlighted snippets with direct "Open in Reader" links.

### 3.5. Export Modal (`Dialog`)
- Select data scope: Highlights & Notes, Vocabulary List, or Both.
- Select format: **Markdown (`.md`)** for Obsidian/Zettelkasten or **CSV (`.csv`)** for Anki/Spreadsheets.
- Triggers instant browser file download.

## 4. Component Hierarchy (shadcn/ui)

```text
RootLayout (ClerkProvider, ThemeProvider, Toaster)
├── LibraryPage (/)
│   ├── AppHeader (GlobalSearchDrawer, ExportDialog, UserButton)
│   ├── UploadBookDialog (Dialog, Input, Button)
│   ├── BookGrid -> BookCard (Progress bar, language badge, delete action)
│   └── MobileBottomNav
├── ReaderPage (/read/[bookId])
│   └── EpubReader
│       ├── ReaderTopBar (Button, DropdownMenu)
│       ├── ReaderCanvas (EPUB.js iframe + touch/swipe overlay)
│       ├── ReaderBottomBar (Progress scrubber)
│       ├── TocDrawer (Drawer, ScrollArea, Tabs: Chapters / Highlights)
│       ├── TypographyDrawer (Drawer, Button)
│       ├── LocalSearchDrawer (Drawer, Input, ScrollArea)
│       └── SelectionDrawer (Drawer, Button, Input - Dictionary + Highlight/Note)
└── VocabularyPage (/vocabulary)
    ├── AppHeader
    ├── VocabFilterBar (Input, Button)
    └── VocabList -> VocabCard (Button)
```
