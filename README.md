# AirGuard SDGs

Sistem prediksi dan pemetaan risiko PM2.5 harian untuk 119 kabupaten/kota di Pulau Jawa (H+1 dan H+2), mendukung SDG 3 (Kesehatan), SDG 11 (Kota Berkelanjutan), dan SDG 13 (Aksi Iklim).

- **Landing page (`/`)** — hero interaktif (peta choropleth, timeline Aktual/H+1/H+2, cek wilayah + geolokasi, KPI, insight, legend sorot, Top 3), fitur, dampak SDG, cara kerja, notifikasi Telegram, widget chat.
- **Dashboard (`/dashboard`)** — 5 tab: Peta, Analisis, Proyeksi, Evaluasi Model, Semua Wilayah.
- **Verifikasi alert (`/verifikasi-alert`)** — audit log pengiriman Telegram.
- **Chatbot Hybrid RAG** — `POST /api/chat`: konteks angka dari SQL + dokumen `rag_docs/` via pgvector.

Disclaimer: `Data PM2.5: Open-Meteo · Kategori: BMKG/ISPU. Bukan klaim medis.`

## Stack

React 19 + TypeScript + Vite 6 (CSS custom properties, tanpa UI kit) · FastAPI · PostgreSQL 16 + pgvector · LightGBM (regressor H+1/H+2 + classifier pendukung) · Telegram Bot · `sentence-transformers` (embedding lokal).

## Menjalankan

1. Salin `.env.example` → `.env`, isi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (opsional), `LLM_API_KEY` (untuk chat), dan `POSTGRES_PORT` bila bentrok.
2. Database:
   ```powershell
   docker compose up -d db
   ```
   Skema (`db/schema.sql`) terpasang otomatis saat volume baru. Seed data historis: `python -m db.seed` (lihat `db/seed.py`).
3. Backend (butuh Python 3.12+ dengan `backend/requirements.txt`):
   ```powershell
   python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
   Ingest dokumen RAG setelah DB siap: `python -m backend.rag_ingest`.
4. Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Vite di `http://127.0.0.1:5173`, proxy `/api` → `http://127.0.0.1:8000`. `frontend/.env` (template di `frontend/.env.example`): `VITE_CHAT_ENABLED=true` menyalakan widget chat.

Pipeline data + prediksi + broadcast Telegram berjalan otomatis tiap 06:00 WIB selama backend hidup (idempoten, catch-up bila backend baru hidup setelah 06:00).

## Perintah penting

| Tugas | Perintah |
|---|---|
| Ambil data mentah | `python src/data/ambil_data_airguard_baru.py` |
| Training/evaluasi model | lihat `MODELING_DASHBOARD_GUIDE.md` |
| Self-check backend | `python -m backend.test_chat_selfcheck`, `python -m backend.test_telegram_bot_selfcheck` |
| Typecheck + build frontend | `cd frontend; npx tsc --noEmit; npx vite build` |

## Struktur

- `frontend/src/pages/` — `Landing.tsx`, `Dashboard.tsx`, `AlertVerification.tsx`
- `frontend/src/components/` — `JavaMap.tsx`, `ChatWidget.tsx`, `Marks.tsx`, `hero/`, `map/`
- `frontend/src/hooks/` — `useLandingData.ts`, `useHeroState.ts`, `useMapSelection.ts`
- `backend/` — `main.py`, `pipeline.py`, `telegram_bot.py`, `rag.py`, `rag_ingest.py`, `routers/`
- `models/` — model LightGBM tersimpan
- `db/` — `schema.sql`, `seed.py`
- `rag_docs/` — dokumen sumber RAG
- `data/`, `data_mentah/`, `data_gabungan/` — data mentah & turunan

## Dokumen

- `PRD.md` — lingkup produk
- `DESIGN_WEBSITE.md` — spesifikasi UI, token warna, kontrak data
- `PROGRESS.md` — log milestone pengerjaan
- `MODELING_DASHBOARD_GUIDE.md` — alur pemodelan & evaluasi

## Tim

Naufal, Randi (data & EDA) · Chris, Amel (pemodelan) · Zura (dashboard).
