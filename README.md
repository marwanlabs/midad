<div align="center">
  <img src="./public/icon.svg" alt="Midad Logo" width="88" height="88" />
  <h1>Midad (مداد)</h1>
  <p><strong>Self-hosted, offline-first EPUB Reader &amp; Vocabulary Builder with native Arabic/English RTL support.</strong></p>
  <p>
    Crafted with care by <a href="https://marawanlabs.com"><strong>Marawan Labs (marawanlabs.com)</strong></a>
  </p>
  <p>
    <a href="./SELF_HOSTING.md">Self-Hosting Guide</a> •
    <a href="#features">Features</a> •
    <a href="#quick-start-docker">Quick Start</a> •
    <a href="#tech-stack">Tech Stack</a>
  </p>
</div>

---

## Features

- **True Bilingual RTL & Arabic Typography** — Native right-to-left pagination, Arabic manuscript & modern fonts (Amiri, Cairo, Tajawal, etc.), Arabic footnote popovers, and 13 curated reading themes including true **OLED Black**.
- **Realistic 3D Page Curl** — Pixel-exact iframe page-curl transitions with 1:1 touch drag support on mobile and desktop.
- **Named-Device Whispersync** — Name each of your devices (`iPhone`, `Work Laptop`, `iPad`). Open a book on another device and jump straight to where you left off, with timestamp-aware **Continue Reading** cards on the Home Screen.
- **Offline-First PWA** — Install Midad on iOS, Android, or Desktop. Download books to IndexedDB, read offline, and automatically sync progress, highlights, and vocabulary when you reconnect.
- **Instant Dictionaries & Vocabulary Builder** — Built-in StarDict & JSON dictionary support cached in IndexedDB, instant word lookup on selection, and automatic vocabulary capture.
- **Full-Text Search, Bookmarks & Highlights** — PostgreSQL full-text search across your entire library, multi-color highlights with notes, Kindle-style jump-back pills, and Markdown/JSON export.
- **100% Private & Self-Hosted** — Your books, notes, and reading history stay on your own server.

---

## Quick Start (Docker)

```bash
# 1. Clone the repository
git clone https://github.com/marawanlabs/midad.git
cd midad

# 2. Configure environment variables
cp .env.example .env

# 3. Start PostgreSQL & Midad
docker compose up -d --build

# 4. Push the Prisma database schema
docker compose exec web npx prisma db push
```

Open **`http://localhost:3000`** (or visit **`http://localhost:3000/welcome`** for the marketing showcase).

For full production deployment instructions — including **Caddy/Nginx/Cloudflare Tunnel HTTPS** (required for PWA installation), **offline StarDict dictionaries**, **optional Clerk authentication**, and **backups** — read the complete **[Self-Hosting Guide](./SELF_HOSTING.md)**.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) & React 19
- **Styling & Motion:** Tailwind CSS v4, shadcn/ui (Radix + Vaul), Motion, NumberFlow
- **Reader Engine:** EPUB.js + custom `PageCurlOverlay`
- **Database:** PostgreSQL 16 + Prisma ORM
- **Offline Storage:** IndexedDB (`idb`) + Service Worker PWA
- **Auth (Optional):** Clerk (or single-user local mode out of the box)

---

## Credits & License

Built and maintained by **[Marawan Labs](https://marawanlabs.com)**.  
Released under the **MIT License**.
