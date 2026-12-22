# AirGuard SDGs

Sistem prediksi dan pemetaan risiko PM2.5 harian untuk 119 kabupaten/kota di Pulau Jawa (H+1 dan H+2), mendukung SDG 3 (Kesehatan), SDG 11 (Kota Berkelanjutan), dan SDG 13 (Aksi Iklim).

Disclaimer: `Data PM2.5: Open-Meteo · Kategori: BMKG/ISPU. Bukan klaim medis.`

## Tampilan

### Landing page
![Landing page AirGuard SDGs](docs/screenshots/landing.png)

### Dashboard — tab Peta
![Dashboard AirGuard SDGs tab Peta](docs/screenshots/dashboard-peta.png)

### Verifikasi alert Telegram
![Halaman verifikasi alert Telegram](docs/screenshots/verifikasi-alert.png)

### Mobile (PWA Android/iOS)
<img src="docs/screenshots/landing-mobile.png" alt="Landing page mobile" width="300"> <img src="docs/screenshots/dashboard-mobile.png" alt="Dashboard mobile" width="300">

Aplikasi ini adalah **PWA installable**: buka di Chrome Android (menu → *Install app* / *Add to Home Screen*) atau Safari iOS (Share → *Add to Home Screen*). Butuh HTTPS atau `localhost`/`127.0.0.1`. Setelah terpasang, berjalan standalone tanpa address bar, punya ikon sendiri, cache shell untuk offline (data `/api/*` tetap selalu live, tidak pernah di-cache), dan mendukung safe-area notch via `viewport-fit=cover`. Saat browser mendukung (`beforeinstallprompt`), tombol **Install App** muncul di navbar landing/dashboard.

## Fitur

- **Landing page (`/`)** — hero interaktif: peta choropleth 119 kab/kota, timeline Aktual/H+1/H+2 + autoplay, cek wilayah (autocomplete + geolokasi), KPI count-up, insight line, legenda sorot, Top 3, klik wilayah → kartu mini; fitur, dampak SDG, cara kerja, notifikasi Telegram.
- **Dashboard (`/dashboard`)** — 5 tab: Peta (basemap satelit, horizon, panel detail, Top 5), Analisis, Proyeksi, Evaluasi Model, Semua Wilayah.
- **Verifikasi alert (`/verifikasi-alert`)** — audit log pengiriman Telegram.
- **Chatbot Hybrid RAG** — `POST /api/chat`: konteks angka dari SQL + dokumen `rag_docs/` via pgvector, dengan sitasi.
- **Kategori risiko 3 tingkat di UI** — Baik / Sedang / Tidak Sehat (remap dari 5 ambang BMKG/ISPU di backend).

## Stack

React 19 + TypeScript + Vite 6 (CSS custom properties, tanpa UI kit) · FastAPI · PostgreSQL 16 + pgvector · LightGBM (regressor H+1/H+2 + classifier pendukung) · Telegram Bot · `sentence-transformers` (embedding lokal).

## Menjalankan

1. Salin `.env.example` → `.env`, isi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (opsional), `LLM_API_KEY` (untuk chat), dan `POSTGRES_PORT` bila bentrok.
2. Database + backend:
   ```powershell
   docker compose up -d --build
   ```
   Skema (`db/schema.sql`) terpasang otomatis saat volume baru; seed data historis: `python -m db.seed` (lihat `db/seed.py`). Backend container mendengarkan di `127.0.0.1:8000` (hentikan uvicorn lokal dulu bila bentrok).
   Alternatif tanpa container backend — jalankan DB saja (`docker compose up -d db`) lalu backend lokal (butuh Python 3.12+ dengan `backend/requirements.txt`):
   ```powershell
   python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
   Ingest dokumen RAG setelah DB siap: `python -m backend.rag_ingest`.
3. Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Vite di `http://127.0.0.1:5173`, proxy `/api` → `http://127.0.0.1:8000`. `frontend/.env` (template di `frontend/.env.example`): `VITE_CHAT_ENABLED=true` menyalakan widget chat.

Pipeline data + prediksi + broadcast Telegram berjalan otomatis tiap 06:00 WIB selama backend hidup (idempoten, catch-up bila backend baru hidup setelah 06:00). Container backend punya healthcheck `/api/health` dan memuat model embedding di background saat startup (`rag.warmup`) agar request chat pertama tidak cold-start.

## Perintah penting

| Tugas | Perintah |
|---|---|
| Ambil data mentah | `python src/data/ambil_data_airguard_baru.py` |
| Training/evaluasi model | lihat `MODELING_DASHBOARD_GUIDE.md` |
| Self-check backend | `python -m backend.test_chat_selfcheck`, `python -m backend.test_telegram_bot_selfcheck`, `python -m backend.test_pipeline_scheduler_selfcheck` |
| Typecheck + build frontend | `cd frontend; npx tsc --noEmit; npx vite build` |
| Preview build produksi (PWA aktif) | `cd frontend; npx vite preview --host 127.0.0.1 --port 4173` |

## Struktur

- `frontend/src/pages/` — `Landing.tsx`, `Dashboard.tsx`, `AlertVerification.tsx`
- `frontend/src/components/` — `JavaMap.tsx`, `ChatWidget.tsx`, `Marks.tsx`, `hero/`, `map/`
- `frontend/src/hooks/` — `useLandingData.ts`, `useHeroState.ts`, `useMapSelection.ts`
- `backend/` — `main.py`, `pipeline.py`, `telegram_bot.py`, `rag.py`, `rag_ingest.py`, `routers/`
- `models/` — model LightGBM tersimpan
- `db/` — `schema.sql`, `seed.py`
- `rag_docs/` — dokumen sumber RAG
- `data/`, `data_mentah/`, `data_gabungan/` — data mentah & turunan
- `docs/screenshots/` — tangkapan layar aplikasi

## Deploy Frontend ke Vercel

Repo sudah berisi `vercel.json` + `.vercelignore` (root repo, tidak perlu set Root Directory manual).

1. Vercel → **Add New → Project** → import repo `RandiBro234/AirGuard-SDGs`.
2. Framework terdeteksi Vite (install/build/output diatur `vercel.json`: build `frontend`, output `frontend/dist`).
3. Tambah **Environment Variables** di Vercel:
   - `VITE_API_URL` = URL backend FastAPI produksi (mis. `https://api.airguard-xxxx.up.railway.app`, tanpa slash akhir)
   - `VITE_CHAT_ENABLED` = `true` (opsional; matikan bila backend belum siap)
4. Deploy → dapat `https://<project>.vercel.app`. Rewrite SPA sudah diatur (`/dashboard`, `/verifikasi-alert` → `index.html`), `sw.js` no-cache, `manifest.webmanifest` MIME benar.
5. Di backend, set `ALLOWED_ORIGINS=https://<project>.vercel.app` (pisahkan koma bila ada domain lain/preview), lalu restart backend. Tanpa ini browser kena CORS error.

Backend (FastAPI + PostgreSQL/pgvector) tidak bisa di Vercel serverless; jalankan di VPS/Railway/Fly.io dengan Docker Compose yang sama.

## Deploy Backend ke Render

Repo sudah berisi `render.yaml` (Blueprint): 1 web service Docker (`airguard-api`) + 1 PostgreSQL 16 free (`airguard-db`, pgvector didukung).

1. Render → **New → Blueprint** → pilih repo `RandiBro234/AirGuard-SDGs` → Apply.
2. Isi env var yang diminta (`sync: false`):
   - `ALLOWED_ORIGINS` = `https://<project>.vercel.app` (boleh lebih dari satu, pisahkan koma)
   - `LLM_API_KEY` (opsional, untuk chat)
   - `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (opsional; jangan dipakai bersamaan dengan backend lokal yang polling bot yang sama)
3. Tunggu deploy. URL service: `https://airguard-api-xxxx.onrender.com`. Cek `https://airguard-api-xxxx.onrender.com/api/health` → `{"status":"ok","database":"connected"}`.
4. **DB kosong otomatis diisi saat startup pertama** (`backend/bootstrap.py`): schema dibuat kalau belum ada, lalu seed 119 wilayah + observasi + prediksi (~1 menit, jalan di thread background supaya port tetap cepat bind). Redeploy berikutnya tidak seed ulang.
5. Salin URL Render ke `VITE_API_URL` di Vercel, lalu redeploy frontend.

Catatan paket free Render:
- Web service tidur setelah 15 menit tanpa trafik → scheduler pipeline 06:00 WIB tidak jalan saat tidur. Untuk demo, panggil `/api/health` berkala dari cron eksternal (mis. cron-job.org tiap 10 menit) atau pakai instance berbayar.
- `EMBED_MODEL` dikosongkan di `render.yaml` karena RAM 512 MB tidak muat model e5-base (~1 GB). Chat tetap jalan mode database dari DB; isi `EMBED_MODEL` + upgrade plan bila mau RAG dokumen.
- PostgreSQL free Render kedaluwarsa setelah 30 hari (data terhapus); backup/upgrade sebelum itu.

## Dokumen

- `PRD.md` — lingkup produk
- `DESIGN_WEBSITE.md` — spesifikasi UI, token warna, kontrak data
- `PROGRESS.md` — log milestone pengerjaan
- `MODELING_DASHBOARD_GUIDE.md` — alur pemodelan & evaluasi

## Tim

Naufal, Randi (data & EDA) · Chris, Amel (pemodelan) · Zura (dashboard).
