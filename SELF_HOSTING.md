# Self-Hosting Guide — Midad (مداد)

> **Midad** is an open-source, self-hosted EPUB Reader & Vocabulary Builder crafted by **[Marawan Labs](https://marawanlabs.com)**.

This guide walks you through deploying Midad on your own home server, VPS, or local machine using **Docker Compose** (recommended) or **bare-metal Node.js + PostgreSQL**.

---

## 1. Prerequisites

- **Docker Engine** 24+ and **Docker Compose** v2+ *(recommended)*
- **Or** for bare-metal installs: **Node.js 20+**, **npm**, and **PostgreSQL 16+**
- **HTTPS domain** (optional for local use, **required** if you want to install Midad as a PWA on iOS/Android)

---

## 2. Option A: Docker Compose (Recommended)

### Step 1 — Clone & Create `.env`

```bash
git clone https://github.com/marawanlabs/midad.git
cd midad
cp .env.example .env
```

Edit `.env` and set a strong `POSTGRES_PASSWORD` (and update `DATABASE_URL` to match if running local commands).

### Step 2 — Build & Start Containers

```bash
docker compose up -d --build
```

This starts two services:
- `db` — PostgreSQL 16 (`postgres:16-alpine`) with a persistent `postgres_data` volume
- `web` — Next.js standalone production server on port `3000` (configurable via `APP_PORT`)

### Step 3 — Push Database Schema

```bash
docker compose exec web npx prisma db push
```

Midad is now running at `http://<your-server-ip>:3000`!

---

## 3. Option B: Bare-Metal / VPS Setup

```bash
# 1. Install dependencies
npm ci

# 2. Configure .env with your PostgreSQL DATABASE_URL
cp .env.example .env

# 3. Generate Prisma client & push schema
npx prisma generate
npx prisma db push

# 4. Build & start production server
npm run build
npm start
```

For production process management, wrap `npm start` with `pm2` or a `systemd` service:

```bash
pm2 start npm --name "midad" -- start
pm2 save
```

---

## 4. Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `POSTGRES_USER` | Yes (Docker) | `epubreader` | PostgreSQL username |
| `POSTGRES_PASSWORD` | Yes (Docker) | `epubreader_secret` | PostgreSQL password — **change in production** |
| `POSTGRES_DB` | Yes (Docker) | `epubreader` | PostgreSQL database name |
| `POSTGRES_PORT` | No | `5432` | Host port exposed for PostgreSQL |
| `DATABASE_URL` | Yes | — | Full PostgreSQL connection string |
| `EPUB_STORAGE_DIR` | No | `./data/epubs` (`/data/epubs` in Docker) | Directory where uploaded EPUBs and covers are stored |
| `DICTIONARY_STORAGE_DIR` | No | `./data/dictionaries` (`/data/dictionaries` in Docker) | Directory for offline StarDict / JSON dictionaries |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | No | *(empty)* | Optional Clerk publishable key for multi-user auth |
| `CLERK_SECRET_KEY` | No | *(empty)* | Optional Clerk secret key |
| `APP_PORT` | No | `3000` | Host port exposed for the web app |

> **Single-User Mode:** If you leave `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` empty, Midad runs in private single-user mode automatically.

---

## 5. Offline Dictionaries Setup

Midad caches dictionaries in your browser's IndexedDB for instant offline lookups. You can add dictionaries in two ways:

1. **In-App Upload:** Go to **Settings → Manage & Upload Dictionaries** and upload `.json` or StarDict (`.ifo` + `.idx` + `.dict`/`.dict.dz`) files.
2. **Disk Folder:** Drop dictionary files directly into `./data/dictionaries` (mounted at `/data/dictionaries` in Docker).

---

## 6. HTTPS & Reverse Proxy (Required for PWA)

Modern browsers require **HTTPS** to register the Service Worker and enable **"Add to Home Screen"** PWA installation.

### Caddy (Automatic HTTPS)

```caddyfile
books.yourdomain.com {
    reverse_proxy localhost:3000
}
```

### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name books.yourdomain.com;

    client_max_body_size 100M; # Allow large EPUB uploads

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Cloudflare Tunnel (Zero Open Ports)

Point a Cloudflare Tunnel public hostname (e.g. `books.yourdomain.com`) directly to `http://localhost:3000`.

---

## 7. Backups & Upgrading

### Backing Up Your Data

Back up three things:
1. **PostgreSQL database:**
   ```bash
   docker compose exec db pg_dump -U epubreader epubreader > midad-backup-$(date +%F).sql
   ```
2. **EPUB library:** `./data/epubs/`
3. **Dictionaries:** `./data/dictionaries/`

### Upgrading to the Latest Version

```bash
git pull origin master
docker compose up -d --build
docker compose exec web npx prisma db push
```

---

Built by **[Marawan Labs](https://marawanlabs.com)**.
