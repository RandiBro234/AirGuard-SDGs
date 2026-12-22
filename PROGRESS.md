# Progress Log — AirGuard SDGs v2

**Branch:** `exp/react-fastapi-postgres`  
**Acuan:** `PRD.md`

---

## Checklist Fase

- [x] **Persiapan & Pembersihan Repo** (`941f54b`)
- [x] **Modeling 4/4 Lengkap (H+1 & H+2)** (`5646213`)
- [x] **Infrastruktur DB & Container (Schema + Docker)** (`b214774`)
- [x] **Slice 1b:** Seed CSV historis ke PostgreSQL (`db/seed.py`) + verifikasi Docker DB (`2b16306`)
- [x] **Slice 1c:** Backend FastAPI inti (`/api/overview`, `/api/ews`, `/api/geojson`)
- [x] **Slice 1d:** Frontend React + Vite (Landing 5 seksi + Dashboard 5 tab sesuai `DESIGN_WEBSITE.md`)
- [x] **Slice 2:** Pipeline harian 06:00 WIB (Open-Meteo polutan+cuaca, inferensi 4 model, Telegram Bot GPS)
- [x] **Slice 3:** Endpoint Proyeksi Musiman, Analitik/Evaluasi, dan Tren Grafik Line (`/api/tren`)
- [ ] **Slice 4:** Hybrid Chatbot (SQL Tool + `pgvector` RAG)

---

## Log Pekerjaan

### 1. Pembersihan Repo & PRD (`941f54b`)
- Menghapus folder kosong, cache, skrip legacy 10-kota, dan dashboard Streamlit v1/v2 dari branch eksperimen (`main` tetap utuh di `fdbba49`).
- Memindahkan `batas_kabkota_jawa.geojson` dan `batas_provinsi_jawa.geojson` ke `data/referensi/`.
- Menyusun `PRD.md` sebagai spesifikasi platform real-time 119 kab/kota Pulau Jawa.

### 2. Pelatihan 4 Model ML (`5646213`)
Semua 4 model memakai **LightGBM** dengan 24 fitur polutan + lag/rolling + kalender + atribut statis wilayah (tanpa file `.joblib` preprocessor tambahan karena LightGBM berbasis *tree* dan fitur dihitung deterministik di Python).

| Model | File | Metrik Test 2026 | Catatan |
|---|---|---|---|
| Klasifikasi H+1 | `models/airguard_model.joblib` | Acc `0.8210`, Macro F1 `0.7613` | Sudah ada dari `KLASIFIKASI.ipynb` |
| Regresi H+1 | `models/airguard_reg_h1.joblib` | MAE `8.7163`, RMSE `11.7678`, R² `0.7434` (mapping Acc `0.8364`, Macro F1 `0.7655`) | Skrip: `src/models/train_reg_h1.py` |
| Regresi H+2 | `models/airguard_reg_h2.joblib` | MAE `10.8937`, RMSE `14.5965`, R² `0.6050` (mapping Acc `0.7942`, Macro F1 `0.6730`) | Skrip: `src/models/train_reg_h2.py` |
| Klasifikasi H+2 | `models/airguard_cls_h2.joblib` | Acc `0.7698`, BalAcc `0.7161`, Macro F1 `0.6945`, Recall Tidak Sehat `0.6988` | Skrip: `src/models/train_cls_h2.py` |

*(Artefak klastering opsional: `src/models/kmeans_clustering.joblib`, `src/models/scaler_clustering.joblib`.)*

### 3. Infrastruktur DB & Container (`b214774`)
- **`db/schema.sql`:** Skema Star Schema PostgreSQL + ekstensi `pgvector`.
  - Dimensi: `dim_wilayah` (119 kab/kota + zona klaster), `dim_waktu` (kalender + musim), `dim_kategori_bmkg` (5 ambang BMKG/ISPU + flag `is_alert` mulai `> 55.4 µg/m³` terisi otomatis), `dim_model` (metadata 4 model).
  - Fakta: `fact_observasi_harian` (unik per `(wilayah_id, waktu_id)` untuk `UPSERT`), `fact_prediksi_pm25` (menyimpan angka & kategori regresi + label & probabilitas klasifikasi untuk H+1/H+2), `fact_notifikasi_telegram` (audit kirim bot).
  - RAG & Indeks: `rag_documents` (`VECTOR(768)` + indeks HNSW cosine) serta indeks komposit pada kolom query utama.
- **`Dockerfile`:** Image `python:3.12-slim` + `libgomp1` untuk runtime LightGBM + FastAPI di port `8000`.
- **`docker-compose.yml`:** Service `db` (`pgvector/pgvector:pg16`, port `5432`, auto-init `db/schema.sql`, volume `pgdata`) dan service `backend` (terhubung ke `db`, baca `.env`, timezone `Asia/Jakarta`). Validasi `docker compose config` lulus.
- **`.gitignore`:** Ditambah `.env`.

### 4. Seed Database & Aktivasi Docker (`airguard_db`)
- **File baru:** `.env.example` dan `db/seed.py` (bulk-load via `COPY` + staging temp table + `ON CONFLICT DO NOTHING`).
- **Docker:** Menjalankan Docker Desktop, menghentikan 20 container lama yang memakai port `5432`/`8000`, lalu menyalakan `airguard_db` (`pgvector/pgvector:pg16`, status `healthy` di port `5432`).
- **Hasil seed terverifikasi:**
  - `dim_wilayah`: `119` baris (gabungan `kabkota_pulau_jawa.csv` + `clustering_wilayah.csv`)
  - `dim_waktu`: `1.976` baris (`2022-08-04` s/d `2027-12-31`)
  - `dim_kategori_bmkg`: `5` baris
  - `dim_model`: `4` baris (Regresi H+1/H+2 & Klasifikasi H+1/H+2)
  - `fact_observasi_harian`: `183.379` baris (`2022-08-04` s/d `2026-10-22`)
  - `fact_prediksi_pm25`: `70.210` baris (`2026-01-01` s/d target `2026-10-23` & `2026-10-24`)
- **Verifikasi query:** Join Star Schema `input_date = 2026-10-22` (H+1 -> `2026-10-23`) mengembalikan 6 teratas sekitar `85,41 - 85,71 µg/m³` (`Tidak Sehat`).

### 5. Backend FastAPI Inti (Slice 1c)
- **File baru:** `backend/requirements.txt`, `backend/__init__.py`, `backend/db.py`, `backend/schemas.py`, `backend/routers/ews.py`, `backend/main.py`.
- **Endpoint aktif & terverifikasi via `TestClient` ke `airguard_db`:**
  - `GET /api/health` → `{"status":"ok","database":"connected"}`
  - `GET /api/overview` → KPI `119` wilayah, `183.379` observasi, distribusi hari ini/H+1/H+2, top 4 H+1, kategori BMKG, metadata 4 model.
  - `GET /api/ews?provinsi=&horizon=` → data EWS seluruh 119 kab/kota (filter provinsi & urut H+1/H+2), `37` wilayah `Tidak Sehat` & `82` `Sedang` pada target `2026-10-23`.
  - `GET /api/ews/{kode_kabkota}` → detail wilayah + riwayat 30 hari aktual vs prediksi H+1/H+2.
  - `GET /api/geojson` → GeoJSON 119 kab/kota Pulau Jawa (`@lru_cache`).

### 6. Pipeline Harian & Telegram Bot Berbasis GPS (Slice 2)
- **Update konsep:** `PRD.md` dan `db/schema.sql` ditambah tabel `dim_telegram_subscriber` (diterapkan juga ke `airguard_db` yang sedang berjalan).
- **File baru:**
  - `backend/pipeline.py` — crawler inkremental Open-Meteo (polutan + cuaca per jam → agregasi harian + `UPSERT`), hitung 24 fitur + inferensi 4 model (H+1 & H+2), backfill `pm25_aktual` & `selisih_error`.
  - `backend/telegram_bot.py` — Long Polling (`getUpdates`) di localhost tanpa webhook; user `/start` → kirim lokasi GPS → cocokkan kab/kota terdekat via *Haversine* → simpan `dim_telegram_subscriber`; kirim laporan harian personal + alert `> 55,4 µg/m³` + ringkasan Jawa ke admin jika diset.
  - `backend/routers/pipeline.py` — `POST /api/pipeline/run` (trigger manual) & `GET /api/telegram/logs` (audit `fact_notifikasi_telegram`).
  - `backend/main.py` — pasang `lifespan` untuk scheduler harian jam `06:00 WIB` + polling bot Telegram.
- **Verifikasi & Backfill Live (2026-12-16):**
  - Menambahkan parameter `days_back` (1–90) pada `POST /api/pipeline/run` dan dukungan multi-hari di `run_inference`.
  - Menjalankan backfill Open-Meteo `days_back=56` (`2026-10-21` s/d `2026-12-16`): `6.783` observasi polutan + cuaca masuk (`total_obs = 189.924`) dan `13.328` prediksi H+1/H+2 tersimpan (target `2026-12-17` & `2026-12-18`).
  - Uji bot Telegram `@airguard_jawa_ews_bot` berhasil: share GPS tersimpan di `dim_telegram_subscriber` (`Kota Malang`), broadcast sukses (`subscriber_terkirim: 1`, `jumlah_wilayah_alert: 52`).

### 7. Endpoint Proyeksi, Analitik & Tren Grafik Line (Slice 3)
- **File baru:** `backend/routers/analytics.py`, `backend/routers/analytics_router.py`; update `backend/schemas.py`, `backend/routers/ews.py`, `backend/main.py`.
- **`GET /api/proyeksi?provinsi=&kode_kabkota=`:** seri harian 120 hari historis + proyeksi musiman 30 hari ke depan (rata-rata & pita simpangan baku klimatologi bulanan), garis ambang `15.5`/`55.4 µg/m³`, kalender risiko bulanan per tahun (`53` sel), klimatologi 12 bulan, dan rekomendasi kebijakan otomatis.
- **`GET /api/analitik?provinsi=&kode_kabkota=`:** metrik Test 2026 (N=41.531 H+1 / 41.412 H+2):
  - H+1: MAE `8.6316`, RMSE `11.6466`, R² `0.7463`, Bias `-1.978`, Skill vs Persistence `0.0481`, Acc `0.8360`, Macro F1 `0.7718`.
  - H+2: MAE `10.6569`, RMSE `14.3083`, R² `0.6173`, Bias `-3.1999`, Skill vs Persistence `0.0945`, Acc `0.7956`, Macro F1 `0.6813`.
  - Termasuk `confusion_matrix` 5 kategori BMKG, tren aktual vs prediksi 90 hari, galat per bulan & provinsi, feature importance, korelasi polutan/cuaca, dan episode polusi beruntun.
- **`GET /api/tren?kode_kabkota=&provinsi=&days=90`:** endpoint khusus grafik line berisi aktual, prediksi H+1, prediksi H+2 (termasuk titik terusan `2026-12-17` & `2026-12-18`), pita residual empiris 10–90%, kategori BMKG, musim, dan flag alert `> 55.4`.
- **Update `GET /api/ews/{kode_kabkota}`:** tambah `pm25_ma7`, `kategori_aktual`, garis ambang `batas_waspada`/`batas_bahaya`, dan `riwayat_harian` (nilai dibulatkan 2 desimal).
- **Verifikasi:** Semua endpoint (`/api/proyeksi`, `/api/analitik`, `/api/tren`, `/api/ews/{kode}`) lulus uji `TestClient` dan sudah aktif di `http://localhost:8000/docs` (10 path).

### 8. Frontend React — Landing Page (Slice 1d awal)
- **Stack:** React 19 + TypeScript + Vite 6, CSS custom properties (tanpa Tailwind/UI kit), font Plus Jakarta Sans + IBM Plex Mono (`tabular-nums`).
- **Tema:** editorial terang — kertas `#F7F5F0`, ink `#14212B`, teal `#0F5C5C`, alert `#D64B2A`, aksen BMKG semantik.
- **File baru di `frontend/`:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `src/hooks/useLandingData.ts`, `src/components/JavaMap.tsx`, `src/components/TrendChart.tsx`, `src/components/Marks.tsx`, `src/assets/jawa-provinsi.json`.
- **Fitur landing page:**
  - Navbar pil gelap, hero lengkung dengan peta SVG Pulau Jawa (6 provinsi, batas bingkai `105.0–114.8 BT`, `-8.9 s/d -5.7 LS`) + titik risiko H+1.
  - Pita kontras teal dengan 4 statistik, pratinjau grafik garis (aktual solid, H+1 putus-putus, H+2 titik-titik, pita ketidakpastian, ambang `55,4`), dan peringkat 4 wilayah prioritas.
  - 4 baris fitur bernomor, kartu distribusi kategori H+1, peta risiko detail, disclaimer hotspot, 3 kartu SDG, 4 langkah cara kerja, pernyataan tipografi besar, kartu CTA Telegram dengan mock percakapan bot, footer lengkap.
- **Data:** memanggil `GET /api/overview`, `/api/ews?horizon=1`, `/api/tren?provinsi=Jawa%20Timur&days=30` (fallback data pratinjau jika API mati).
- **Verifikasi:** `npm run build` lulus; render dicek di viewport `1440×1100` dan tangkapan penuh.

### 9. Frontend React — Revisi Landing + Halaman Dashboard
- **Landing (`frontend/src/pages/Landing.tsx`):** hero dirombak agar muat dalam satu layar (padding ringkas, peta penuh, tanpa kartu mengambang), judul & konten semua rata tengah, kontras dinaikkan (border ink `1.5px`, teks lebih tegas, aksen off-set), hanya memuat informasi & fitur unggulan.
- **Dashboard (`frontend/src/pages/Dashboard.tsx`, rute `/dashboard`):** halaman terpisah berisi KPI, grafik tren 30 hari `/api/tren`, peringkat H+1, peta risiko, distribusi kategori, tabel EW S 119 wilayah, dan CTA Telegram.
- **Data (`useLandingData.ts`):** tambah `tren` dengan fallback dan fetch `/api/tren?provinsi=Jawa%20Timur&days=30`; tombol "Buka Dashboard" mengarah ke `/dashboard`.
- **Verifikasi:** `npm run build` lulus; render dicek desktop 1440 (landing & dashboard) dan mobile 560.

### 10. Peta Choropleth Kabupaten/Kota + Hero Full-Width
- **Peta (`frontend/src/components/JavaMap.tsx`):** diganti dari ilustrasi provinsi menjadi choropleth 119 kabupaten/kota (GeoJSON di `frontend/public/jawa-kabkota.json`, dimuat lazy via `fetch` + cache), latar laut + grid koordinat + label laut/provinsi + skala + arah utara, kode EWS dinormalisasi (`Number(kode)`) agar `32.1` cocok dengan `32.10`.
- **Hero (`frontend/src/pages/Landing.tsx`, `styles.css`):** shell jadi full-bleed 100% (bukan kartu 1320px), peta lebar penuh, kontur dekoratif dihapus, tinggi peta adaptif agar landing satu layar tanpa hero terpotong.
- **Dashboard:** tab horizon Hari ini/H+1/H+2 di panel peta + klik wilayah untuk detail; legenda dan tipografi chip dipertegas.

### 11. Hero Split-Layout ala hotspot.id
- **Struktur:** hero jadi 2 kolom (kiri narasi + garis aksen alert, kanan kartu peta dengan tab Aktual/Besok/Lusa) mengikuti referensi hotspot.id; semua chip "titik risiko tertinggi" dan "data per" dihapus.
- **Navbar:** header bar terang lebar penuh (logo kiri, pil link di tengah, tombol Buka Dashboard kanan), bukan pil gelap mengambang.
- **Outline:** hero-shell kembali jadi kartu ber-border ink dengan sudut bulat, tinggi viewport penuh, tanpa elemen terpotong.
- **Tombol liar dihapus:** CTA ganda di bawah peta ("Lihat Fitur Unggulan" + fakta 119/6/4/06:00) dan seksi peta terpisah dibuang; label titik di peta hero ikut dihilangkan, legenda tetap.
- **Ikatan:** link `#tujuan` yang mati diperbaiki ke `#sdg`, link `#peta` diarahkan ke `/dashboard`.

### 12. Dashboard Tab-Bar, Peta Jadi Halaman Utama
- **Navigasi tab:** topbar dashboard kini berisi tab `Peta · Tren · Peringkat · Semua Wilayah` + status live + tombol Telegram; hero gelap dan KPI besar dihapus.
- **Peta utama:** tab default `Peta` menampilkan kartu peta penuh lebar (119 kab/kota, basemap, skala, arah utara) dengan switcher horizon ala spesifikasi `AKTUAL (d0) / BESOK (d1) / LUSA (d2)`, meta tanggal, panel detail wilayah mengambang saat klik (tutup dengan ×), legenda berisi jumlah wilayah per kategori, dan disclaimer selalu terlihat.
- **Tab lain:** `Tren` = 3 kartu statistik + grafik aktual vs prediksi; `Peringkat` = top 20 wilayah per horizon; `Semua Wilayah` = tabel EWS 119 baris + CTA Telegram.
- **Catatan spesifikasi:** kontrak data hotspot (`risk_d0..3`, `hotspots_72h`, `kabupaten_risk`, `TULAT/d3`) dan Level 2 diorama isometrik belum diimplementasikan karena data/endpoint-nya belum ada di backend PM2.5 saat ini.

### 13. Dashboard Peta Satelit Elegan (referensi hotspot.id)
- **Basemap satelit:** `frontend/public/jawa-satelit.jpg` (citra Esri World Imagery, bbox 103.6–116.0 BT / -10.8–-3.8 LS) diproyeksikan sesuai sistem koordinat peta; layer `Citra satelit / Risiko / Label` bisa di-toggle.
- **Layout:** peta memenuhi layar di bawah navbar putih ramping (tab teks bergaris bawah, status `DATA LIVE · tanggal`, tautan Telegram). Switcher horizon pill kiri-atas (`AKTUAL/BESOK/LUSA` + tanggal), legenda mengambang kiri-bawah berisi Top 5 wilayah per horizon + jumlah kategori + disclaimer.
- **Bubble provinsi:** lingkaran putih berisi rata-rata PM2.5 per provinsi (6 titik) dengan ring warna kategori, mirip bubble hotspot.id.
- **Interaksi:** drag pan + wheel zoom + tombol `+/−/reset` (klik vs drag < 4 px), klik kab/kota membuka panel detail mengambang.
- **Tema:** navbar, kartu, tab, tabel, dan panel diganti ke gaya bersih elegan (putih, border tipis, bayangan halus, aksen teal tua) — tidak lagi garis ink tebal/komik. Tab Tren/Peringkat/Semua Wilayah ikut disesuaikan.
- **Mobile:** peta dapat digeser & di-zoom (drag/pointer), tombol `+/−/⟲` tetap tersedia; Top 5 tersembunyi default dengan tombol `Tampilkan Top 5`.
- **Revisi (17 Des):** citra satelit jadi basemap default penuh (bbox diperluas 102.0–117.5 BT / -11.2–-3.6 LS agar pulau sekitar ikut terlihat), checkbox layer kanan-atas dihapus, bubble provinsi dihapus, kartu Top 5 diperkecil + bisa disembunyikan/dimunculkan, peta dinamis (drag pan, wheel zoom, zoom berbasis viewBox).
- **Revisi 2 (17 Des):** buang semua teks "hotspot" di UI (ganti disclaimer jadi `Data PM2.5: Open-Meteo (model). Kategori: BMKG/ISPU. Bukan klaim medis.`, judul kartu landing `Peta Risiko PM2.5`). Peta dibuat benar-benar bergerak: viewBox menyimpan `w`+`h` dengan rasio kanvas (`preserveAspectRatio="none"`), tampilan awal mode *cover* (penuhi kanvas tanpa celah) + ruang geser di dalam bbox citra, zoom maks 8×, reset ke tampilan awal. Citra disimpan sebagai `frontend/public/jawa-satelit-102.jpg`. Catatan: batas kab/kota memang sudah presisi terhadap citra (bbox 102.0–117.5 / -11.2–-3.6); selisih yang terlihat sebelumnya karena proyeksi SVG lama (meet/slice) memotong/menggeser citra.
- **Revisi 3 (17 Des):** klik kab/kota kini memunculkan panel detail (nilai PM2.5 besar + chip kategori + kisaran ambang BMKG + rekomendasi + baris Aktual/Besok/Lusa). Bug klik sebelumnya: `setPointerCapture` diambil saat `pointerdown` sehingga event `click` di path tidak pernah kena — capture baru diambil setelah pointer bergerak > 4 px. Tab `Tren` diganti jadi **`Analisis`**: 4 KPI (rata-rata hari ini, prediksi H+1 + delta %, wilayah waspada H+1, prediksi H+2), kartu Intisari naratif, grafik tren 30 hari, komposisi risiko per kategori (bar + %), rata-rata per provinsi, dan daftar kenaikan tertinggi H+1 vs hari ini. Horizon switcher di tab Analisis memengaruhi komposisi & provinsi.

### 14. Landing Tema Elegan Selaras Dashboard (18 Des)
- **Cakupan:** seluruh restyle landing di-scope ke `.landing-page` (`Landing.tsx` root + blok CSS baru di akhir `styles.css`), jadi halaman dashboard tidak berubah.
- **Navbar & hero:** topbar putih ramping 68 px dengan garis bawah hairline, link teks + underline aktif, tombol teal solid. Hero-shell full-width putih-ke-abu lembut, judul weight 700 + aksen vermilion `#c43d1e`, kartu peta putih border `#e0e7e5` + shadow halus, switcher horizon pill lembut.
- **Seksi lain:** dark-band jadi panel `#0d2b2d` radius 22 px dengan stats card transparan; kartu fitur/SDG/langkah jadi kartu putih terpisah (gap 16 px, radius 18 px, shadow tipis, ikon soft teal); CTA Telegram & mock chat diselaraskan; footer putih hairline.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; screenshot CDP desktop 1440×900 dan mobile 390×844 bersih tanpa overflow horizontal (`scrollWidth 390`).

### 15. Navigasi Landing Per-Seksi + Hapus Statement (18 Des)
- **Navbar:** urutan link jadi `Ringkasan · Fitur · Dampak · Cara Kerja · Notifikasi`; tiap klik smooth-scroll ke seksi terkait (sticky topbar putih) dengan `scroll-margin-top`, dan tiap seksi (`fitur`, `sdg`, `cara-kerja`, `telegram`) dibuat `min-height: calc(100svh - 68px)` agar saat diklik hanya seksi itu yang memenuhi layar; ringkasan hero juga mengisi viewport sehingga pita gelap di bawahnya tidak mengintip.
- **Mobile:** navbar dua baris (brand + tombol di atas, link tab horizontal-scroll di bawah) sehingga semua seksi tetap bisa diakses; `scroll-margin-top: 104px`.
- **Dihapus:** seksi statement `PANTAU ✳ PERINGATKAN ✳ LINDUNGI` beserta garis koordinatnya.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; cek CDP desktop 1440×900 tiap klik nav menempatkan seksi tepat di bawah navbar (top 68, bottom 900 tanpa seksi lain terlihat) dan mobile 390×844 tanpa overflow horizontal.

### 16. Checkpoint + Keputusan Kategori PM2.5 (18 Des)
- **Status kerja:** branch `exp/react-fastapi-postgres` sinkron dengan `origin`, working tree bersih. Backend Slice 1c–3 + dashboard peta satelit + landing v2 (navbar per-seksi, statement dihapus) selesai.
- **Kategori BMKG/ISPU:** 5 level (`Baik 0–15,5`, `Sedang 15,6–55,4`, `Tidak Sehat 55,5–150,4`, `Sangat Tidak Sehat 150,5–250,4`, `Berbahaya >250,4` µg/m³).
- **Model saat ini:** regresi kontinu (dipetakan ke 5 kategori BMKG di backend) + classifier 3 kelas (`Baik (Aman) ≤15`, `Sedang (Waspada) ≤55`, `Tidak Sehat (Bahaya) >55`). Dataset sangat imbalance (`Sangat Tidak Sehat` 12 baris, `Berbahaya` 0).
- **Keputusan arah (belum diimplementasikan):**
  - Regresi = sumber utama kategori 5 level BMKG untuk peta/dashboard.
  - Classifier tetap 3 kelas pembantu, tetapi ambang disamakan ke BMKG (`≤15,5`, `≤55,4`, `>55,4`), label `Tidak Sehat` berarti "≥ Tidak Sehat".
  - Tampilkan satu kategori utama (dari regresi) per horizon; probabilitas classifier hanya pendukung; dokumentasikan perbedaan cakupan 3 vs 5 kategori.
  - 5-class classifier baru dipertimbangkan jika data ekstrem cukup.
- **Blocker:** RAG Slice 4 butuh `LLM_API_KEY`; kontrak data hotspot 2 level belum ada.

### 17. Rebuild Total Frontend React 19 + Dashboard 5 Tab (20 Des)
- **Reset bersih:** seluruh `frontend/` (termasuk `node_modules` & `dist`) dihapus lalu dibangun ulang dari nol dengan mempertahankan 3 artefak peta (`frontend/public/jawa-kabkota.json`, `frontend/public/jawa-satelit-102.jpg`, `frontend/src/assets/jawa-provinsi.json`).
- **Stack terkunci:** React 19 + TypeScript + Vite 6 tanpa dependency UI tambahan (`styles.css` custom properties, `Plus Jakarta Sans` + `IBM Plex Mono` `tabular-nums`, SVG peta & grafik buatan sendiri, routing `window.location.pathname`).
- **Landing page (`/`):** 5 seksi full-viewport (`#beranda`, `#fitur`, `#sdg`, `#cara-kerja`, `#telegram`) + footer; navbar sticky scroll dalam halaman; hero choropleth 119 kab/kota + switch Aktual/Besok/Lusa + Top 3; 6 kartu fitur (5 `AKTIF` + 1 `RANCANGAN` Asisten Tanya AirGuard); kartu Telegram gelap + mock Hybrid RAG (`aria-hidden`); fallback berlabel `Pratinjau data`.
- **Dashboard (`/dashboard`):** 5 tab penuh berbasis URL hash — `Peta` (citra satelit interaktif, pan/zoom dengan `setPointerCapture` setelah >4 px agar klik poligon aman, panel detail, Top 5 toggle), `Analisis` (4 KPI, intisari naratif, tren 30 hari, komposisi 5 kategori, ranking provinsi, 5 naik tercepat), `Proyeksi` (filter provinsi, seri 120+30 hari, klimatologi 12 bulan, kalender risiko 24 bulan, rekomendasi), `Evaluasi Model` (metrik & confusion matrix H+1/H+2, feature importance top 10, galat provinsi, episode polusi + riwayat 14 hari), dan `Semua Wilayah` (tabel 119 kab/kota, cari, filter provinsi, sort horizon, ekspor CSV, aksi buka di tab Peta).
- **Kejujuran data & palet tunggal:** 5 warna kategori BMKG/ISPU tunggal (`#3aa873`, `#3f90c6`, `#e8a52f`, `#d24c3b`, `#8258b3`) dipakai konsisten; status `DATA TERTUNDA` + banner tipis otomatis tampil saat `tanggal_h1` tertinggal dari tanggal berjalan; drawer RAG `ProposedChatDrawer` tersembunyi di balik `VITE_CHAT_ENABLED=false`.
- **Verifikasi:** `npx tsc --noEmit` & `npx vite build` lulus; verifikasi headless Chrome (Playwright) pada desktop `1440×900` dan mobile `390×844` lulus tanpa console/page error maupun overflow horizontal (`scrollWidth <= innerWidth`), seluruh anchor navbar mendarat di bawah navbar, dan ke-5 tab dashboard render dengan data API nyata.

### 18. Revisi Hero Landing Page — 2 Kolom Editorial + MapCard Interaktif (20 Des)
- **Lingkup:** memperbarui Hero (`#beranda`) dan navbar di `frontend/src/pages/Landing.tsx`, tooltip hover & transisi 300 ms di `frontend/src/components/JavaMap.tsx`, styling Hero/navbar di `frontend/src/styles.css`, serta spesifikasi §6.2 & §7.1 di `DESIGN_WEBSITE.md`.
- **Navbar:** sticky putih 90% + `backdrop-filter: blur(14px)`, hanya brand + 5 link seksi (tombol `Buka Dashboard` di navbar dihapus agar tidak ada CTA ganda).
- **Hero 2 kolom (`max-width: 1200px`, `5fr / 7fr`, muat 1 layar `1440×900`):**
  - Kolom kiri rata kiri: eyebrow mono + dot status (dan badge `DATA BELUM DIPERBARUI` saat `isDataStale`), headline `Tahu kualitas udara besok, sebelum keluar rumah.`, subteks, 3 `KpiCard` besar (`tabular-nums` + tooltip `?` ambang `55,4 µg/m³`), CTA tunggal `Buka Dashboard →` + teks `Lihat cara kerja`, serta footnote.
  - Kolom kanan (`MapCard`): header + segmented control `Aktual | Besok · H+1 | Lusa · H+2`, peta choropleth `JavaMap` (warna kategori alert kuat, `Baik`/`Sedang` lembut namun tetap berwarna, label provinsi di luar poligon, hover tooltip wilayah, pulse + callout `Tertinggi`, transisi `fill 300ms ease`), legend 5 kategori, dan strip `TopRegions` 3 baris di bawah legenda.
- **Koneksi backend & verifikasi:** terhubung ke FastAPI `http://127.0.0.1:8000` (`/api/health` connected ke PostgreSQL `airguard_db`, `/api/overview`, `/api/ews?horizon=1`); `npx tsc --noEmit` & `npx vite build` lulus; verifikasi headless Chrome (`1440×900` dan `390×844`) lulus tanpa error konsol/overflow, horizon switch memperbarui KPI/peta/legend/Top 3, hover tooltip muncul, klik poligon Dashboard tetap berfungsi, fallback API-mati menampilkan `PRATINJAU DATA`.

**Status saat ini:** Frontend rebuild v2 + Hero 2 kolom selesai dan terverifikasi terhubung ke backend FastAPI/PostgreSQL di branch `exp/react-fastapi-postgres`. Siap lanjut ke **Slice 4** (Hybrid Chatbot RAG) setelah `LLM_API_KEY` tersedia.

### 19. Integrasi Frontend–Backend via Proxy Vite (20 Des)
- **Masalah:** frontend memanggil `http://127.0.0.1:8000` langsung (cross-origin); bergantung pada daftar CORS backend dan gagal bila origin/port beda (mis. preview build, host lain).
- **Perbaikan:** `frontend/vite.config.ts` menambah proxy `/api` → `http://127.0.0.1:8000` untuk `server` dan `preview`; `API_BASE` di `frontend/src/hooks/useLandingData.ts` default `''` (same-origin), tetap bisa di-override `VITE_API_URL`. `DESIGN_WEBSITE.md` §0.4 diperbarui.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; lewat proxy di `5173` semua endpoint 200 (`/api/health`, `/api/overview`, `/api/ews`, `/api/ews/33.19`, `/api/tren`, `/api/proyeksi?provinsi=`, `/api/analitik`); headless Chrome: landing menampilkan data nyata (KPI 49,1 / 45 / 119, Top 3 Kudus/Demak/Jombang), Dashboard 5 tab render tanpa `.empty`/console error, mobile 390×844 tanpa overflow. Data `tanggal_h1=2026-12-17` < hari ini sehingga badge `DATA BELUM DIPERBARUI` tampil (benar).

### 20. Perombakan Tab Peta Dashboard: Drawer, Basemap Satelit Default, Toolbar Terpadu, & Filter (20 Des)
- **Komponen baru (`frontend/src/components/map/` + `frontend/src/hooks/useMapSelection.ts`):** `MapView.tsx`, `TimeToggle.tsx`, `SearchBox.tsx` (`role="combobox"`/`listbox` fuzzy maks 6 hasil + navigasi keyboard), `ProvinceFilter.tsx`, `InteractiveLegend.tsx` (toggle kategori dengan minimal 1 aktif), `Top5List.tsx`, `DetailPanel.tsx` (side drawer `380 px` desktop tanpa scroll internal pada `≥768 px` tinggi + bottom sheet 3 posisi drag-handle mobile), dan `DataStatusBanner.tsx` (single banner dismissible per sesi `sessionStorage` + warna kuning 1–2 hari / merah >2 hari).
- **Basemap satelit default & toolbar terpadu:** memakai citra satelit `jawa-satelit-102.jpg` sebagai basemap default tanpa switcher Terang/Gelap/Satelit, serta menyatukan `TimeToggle` + badge `Tertunda` + `SearchBox` + `ProvinceFilter` + tombol `Top5List` dalam satu toolbar hairline rapi di atas kanvas peta agar tidak menumpuk di atas poligon.
- **Gradasi & interaksi `JavaMap.tsx`:** gradasi intensitas `0,55 → 0,95` per kategori (`getCategoryFill`), outline terpilih `3 px #ffffff` di layer teratas, zoom animasi `600 ms` ke bbox wilayah/provinsi + resize fit saat drawer terbuka, kontrol zoom `+ − ⟲` pindah ke kiri bawah di atas legenda, hover terisolasi (0 mutasi DOM pada 119 poligon), dan chip atribusi semi-solid di kanan bawah.
- **Verifikasi:** `npx tsc --noEmit` & `npx vite build` lulus; verifikasi headless Chrome (`1440×900` & `390×844`) lulus tanpa error konsol/overflow, toolbar terpadu `61 px`, mutasi DOM 119 poligon saat hover = `0`, drawer `380 px` tanpa scroll internal, bottom sheet drag 3 posisi berjalan, dismiss banner bertahan setelah reload, dan `DESIGN_WEBSITE.md` §8.1 diperbarui.

### 21. Kategori Risiko Ringkas 3 Tingkat: Hijau/Kuning/Merah (21 Des)
- **Keputusan:** backend + DB tetap 5 ambang BMKG/ISPU (tanpa migrasi/retrain). UI memetakan ke 3 tingkat: Baik `#3aa873` (0-15,5), Sedang `#e8a52f` (15,6-55,4), Tidak Sehat `#d24c3b` (>55,4); `Sangat Tidak Sehat` + `Berbahaya` digabung ke `Tidak Sehat`.
- **Frontend:** `useLandingData.ts` - `KategoriName`/`BMKG_CATEGORIES` jadi 3 entri, helper `ringkasKategori`, `ringkasDistribusi` (dipanggil di `getDistribusi`), `ringkasConfusion` (remap 5x5 API ke 3x3 + hitung ulang akurasi & Macro F1), `CATEGORY_BOUNDS` 3 entri; `getRowKategori` selalu mengembalikan nama ringkas. `Dashboard.tsx` - tab Evaluasi pakai `ringkasConfusion` (label + matriks 3x3), kartu Analisis "Komposisi risiko 3 tingkat", `activeTidakSehat` dari distribusi ringkas, CSV pakai `getRowKategori`. `Landing.tsx` - salinan 3 tingkat. `JavaMap.tsx` - `isAlertCat` cukup `Tidak Sehat`. `styles.css` - variabel kategori jadi palet 3 tingkat. `DESIGN_WEBSITE.md` §3.2, §10, §15, §16 + `PRD.md` §4.2/4.5 diselaraskan.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; headless Chrome 1440x900: landing path fill hanya `["#3aa873","#e8a52f","#d24c3b"]`, legend `Baik(6) / Sedang(68) / Tidak Sehat(45)` cocok API, tab Analisis "Komposisi risiko 3 tingkat", tab Evaluasi matriks 3x3 (akurasi 83,6% H+1 / 79,6% H+2 dari remap), map legend 3 baris, 0 console error, `scrollWidth=1425`.

### 22. Halaman Verifikasi Alert Telegram (21 Des)
- **Fitur baru:** route `/verifikasi-alert` (`frontend/src/pages/AlertVerification.tsx`) menampilkan audit pengiriman notifikasi Telegram dari `GET /api/telegram/logs?limit=50` + mapping/cek silang dari `GET /api/ews?horizon=1`.
- **Isi halaman:** 4 KPI (subscriber aktif, total broadcast, sukses, gagal), tabel log dengan filter status (`Semua/Sukses/Gagal`), tombol `Unduh CSV`, panel detail (tipe pesan, status, `error_msg`, daftar wilayah chip yang menaut ke `/dashboard?kode=...&horizon=1`, `Salin JSON`), dan verifikasi silang jumlah wilayah alert log vs hitungan `/api/ews` (hari ini/H+1/H+2 > 55,4).
- **Integrasi:** route di `frontend/src/App.tsx`; tombol `Verifikasi Alert` di topbar `Dashboard.tsx`; tombol `Verifikasi alert` di seksi Notifikasi `Landing.tsx`; gaya di `styles.css`; `DESIGN_WEBSITE.md` §8.7.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; headless Chrome: KPI `1/3/2/1`, 3 baris log, detail #3 17 chip + verifikasi silang `17 = 17`, filter Gagal menampilkan `Belum ada subscriber GPS & TELEGRAM_CHAT_ID kosong`, mobile 390 tanpa overflow, 0 console error, `scrollWidth=1425` desktop.

### 23. Tiga Fitur Demo: Simulasi Apa Jika, Dampak Penduduk, Sparkline Riwayat (21 Des)
- **`frontend/src/components/ImpactSim.tsx` (baru):** `WhatIfCard` (slider -40% s/d +20%, hitung ulang rating linear + distribusi 3 tingkat + jumlah wilayah naik/turun kategori) dan `PopulationImpactCard` (penduduk per kategori dari `ews.items[].penduduk`). Dipasang di tab Analisis sebagai satu baris `dash-grid-2` di atas grid tren/distribusi.
- **`frontend/src/components/map/DetailPanel.tsx`:** sparkline riwayat 30 hari (`HistorySparkline`) dari `GET /api/ews/{kode}` (`riwayat_harian[].pm25_aktual`), fetch saat wilayah dipilih, garis ambang 55,4 putus, titik terakhir berwarna kategori; placeholder saat memuat/kosong.
- **`frontend/src/styles.css`:** gaya `.impact-*`, `.whatif-*`, `.map-detail__history`, `.detail-history__empty`; `.whatif-grid` 1 kolom di mobile.
- **`DESIGN_WEBSITE.md` §8.1–8.2 + `PROGRESS.md` §23; tanpa dependency baru, tanpa perubahan backend.**
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; Chrome headless 1440×900: tab Analisis 6 kartu, dampak penduduk `4,5 jt / 134,0 jt / 20,8 jt jiwa`, slider -30% → rata-rata `36,6 → 25,6`, Tidak Sehat `15 → 0`, 36 wilayah membaik; drawer Kudus menampilkan 2 sparkline, `clientHeight=scrollHeight=831` (tanpa scroll internal); mobile `/dashboard#analisis` dan `?kode=33.19&horizon=1` `scrollWidth=390`; 0 console error.

### 24. Penuntasan Telegram Bot & Verifikasi Alert (21 Des)
- **`backend/telegram_bot.py`:**
  - Escape HTML (`html.escape`) pada nama wilayah, provinsi, nama kategori, dan teks anjuran di `_wilayah_report_text` dan `_build_java_summary` agar nama dengan `&`/`<` tidak memecah `parse_mode=HTML`.
  - `_compose_error_msg(...)` menyatukan galat: kegagalan sebagian subscriber (`1/3 subscriber gagal: ...`) dan galat admin tetap tercatat di `error_msg` walau `status_kirim = 'sukses'`; kasus semua subscriber gagal -> `Semua subscriber gagal (N): ...`.
  - Perintah `/help` ditambah; `start_telegram_polling()` mendaftarkan `setMyCommands` (`start`, `cek`, `berhenti`, `help`) ke BotFather menu.
- **`frontend/src/pages/AlertVerification.tsx` + `styles.css`:** panel detail menampilkan kotak peringatan kuning (`Peringatan sebagian`) bila `status_kirim === 'sukses'` tetapi `error_msg` tidak kosong.
- **`backend/test_telegram_bot_selfcheck.py` (baru):** self-check assert untuk `_compose_error_msg` (5 kasus + fallback pesan ditolak).
- **Verifikasi:** `python -m backend.test_telegram_bot_selfcheck` lulus; `_wilayah_report_text(105)` menghasilkan laporan Kota Malang valid; uvicorn di-restart, `/api/health` ok, `getMyCommands` mengembalikan 4 perintah, `/api/telegram/logs` tetap 3 log; `npx tsc --noEmit` + `npx vite build` lulus.
- **Catatan:** `TELEGRAM_CHAT_ID` tetap kosong (admin ringkasan belum aktif) dan subscriber masih 1; RAG ditunda ke akhir.

### 25. Idempotensi Scheduler Harian & Catch-up (21 Des)
- **`db/schema.sql`:** unique index `uq_fact_notif_waktu_tipe` pada `fact_notifikasi_telegram (waktu_id, tipe_pesan)` (sudah diterapkan ke `airguard_db`).
- **`backend/telegram_bot.py`:** `broadcast_daily_notifications()` cek dulu apakah log `(obs_id, tipe)` sudah `sukses` -> skip (`skipped: true`, tidak kirim ulang). Insert memakai `ON CONFLICT (waktu_id, tipe_pesan) DO UPDATE` sehingga log `gagal` bisa diperbaiki/di-retry tanpa duplikat.
- **`backend/main.py`:** `_daily_scheduler_loop` tidak lagi terikat jendela 06:00-06:09. Setelah jam 06:00 WIB, selama `_already_broadcast_today()` (log dengan `sent_at` tanggal WIB hari ini) belum ada, scheduler menjalankan pipeline + broadcast (catch-up kalau backend baru hidup siang/malam). Kegagalan dicoba ulang tiap >= 30 menit; setelah sukses atau sudah ada log hari ini, `last_run_date` di-set agar tidak jalan lagi hari itu. Restart di jam berapa pun tidak bikin broadcast dobel.
- **Verifikasi:** `_already_broadcast_today(2026-12-21)=True`, `(2026-12-22)=False`; `broadcast_daily_notifications()` langsung dipanggil -> `skipped: true`, jumlah log tetap 3; `POST /api/pipeline/run?skip_scrape=true&send_telegram=true` -> `predictions_saved: 238`, telegram `skipped: true`, log tetap 3; uvicorn restart jam 22:25 WIB tidak memicu broadcast ulang; constraint diuji via transaksi `ON CONFLICT` (rollback) -> tetap 3 baris.

### 26. Hybrid RAG Chatbot Aktif (21 Des)
- **`rag_docs/` (baru, 6 dokumen):** `01_ambang_bmkg_ispu.md`, `02_sumber_data_keterbatasan.md`, `03_metodologi_model.md`, `04_telegram_notifikasi.md`, `05_dashboard_fitur.md`, `06_kesehatan_umum.md`.
- **`backend/rag.py` (baru):** embedding lokal `intfloat/multilingual-e5-base` (sentence-transformers, 768 dim, prefix `query:`/`passage:`, `normalize_embeddings=True`), `search_documents()` cosine via pgvector HNSW.
- **`backend/rag_ingest.py` (baru):** chunk markdown per heading `##`, embed, ganti isi `rag_documents`. Hasil: 6 file -> 21 chunk, 768 dim. Uji retrieval: query ambang -> seksi ambang (0.846), query grid -> seksi keterbatasan grid (0.833), query jadwal bot -> seksi jadwal broadcast (0.886).
- **`backend/routers/chat.py` (baru) + `backend/main.py`:** `POST /api/chat` -> `{answer, mode, sitasi}`. Heuristik kata kunci data + pencocokan wilayah/provinsi -> konteks SQL terparameterisasi (observasi terbaru, H+1/H+2, daftar wilayah > 55,4 H+1, top 5, filter provinsi); selalu tambah top-3 dokumen. LLM OpenAI-compatible kenari (`deepseek-v4-1-flash-1214`, `max_tokens=4000` karena model reasoning; 1200 sempat balas `content` kosong). System prompt: hanya fakta dari konteks, tanpa diagnosis medis.
- **`frontend/`:** `frontend/.env` baru `VITE_CHAT_ENABLED=true`; badge `HYBRID` di `Dashboard.tsx`; `Landing.tsx` kartu 06 + seksi Notifikasi mengikuti flag (tag `AKTIF`, tautan `/dashboard`).
- **`backend/test_chat_selfcheck.py` (baru):** assert routing data vs dokumen, filter provinsi, pencocokan wilayah, retrieval dokumen.
- **Verifikasi:** `POST /api/chat` 5 pertanyaan uji -> mode `hybrid`/`dokumen` benar, angka Kudus `49,8` H+1 cocok dengan DB, daftar 15 wilayah H+1 > 55,4, pertanyaan di luar cakupan ditolak sopan; `python -m backend.test_chat_selfcheck` lulus; `npx tsc --noEmit` + `npx vite build` lulus; uvicorn restart, `/api/health` ok.
- **Catatan:** `LLM_API_KEY` kenari asli sudah ada di `.env` (tidak di-commit); router masih heuristik kata kunci (belum function calling); `sentence-transformers` ditambah ke environment Python (belum di `requirements`).

### 27. Chat Widget di Landing + Ikon Tombol Presisi (22 Des)
- **`frontend/src/components/ChatWidget.tsx` (baru):** drawer `Tanya AirGuard` dipindah dari `Dashboard.tsx` jadi komponen bersama; dipakai di `/dashboard` dan landing (`Landing.tsx` render `{CHAT_ENABLED && <ChatWidget />}`).
- **`frontend/src/components/Marks.tsx` + `styles.css` + halaman terkait:** ganti glyph teks (`×`, `+`, `−`, `⟲`) dengan SVG (`CloseIcon`, `PlusIcon`, `MinusIcon`, `ResetViewIcon`), `padding: 0`, `line-height: 0`, `svg { display: block }`; tombol tutup detail `/verifikasi-alert` diseragamkan ke `.map-detail__close`.
- **Verifikasi:** audit headless semua tombol ikon `dx=0, dy=0`; landing FAB `Tanya AirGuard` muncul 1, drawer 380px, jawaban `/api/chat` tampil (`Kudus H+1 49,8 Sedang`), mobile 390 tanpa overflow (`sw=390`), dashboard tetap punya FAB, 0 console error; `npx tsc --noEmit` + `npx vite build` lulus.

### 28. Hero Landing Interaktif (22 Des)
- **Hook baru `frontend/src/hooks/useHeroState.ts`:** satu sumber kebenaran `horizon` + tanggal turunan dari `tanggal_observasi` (`addDaysIso`: Aktual/H+1/H+2), `selectedKode` (persist `localStorage` key `airguard.hero.lokasi.v1` dengan try/catch), `profile` (6 profil sensitif + ambang sorotan), autoplay 2 detik, deteksi `prefers-reduced-motion`, `avgByHorizon`/`alertCountByHorizon`, `findNearestWilayah` (haversine).
- **Komponen baru `frontend/src/components/hero/`:** `KpiCard` (count-up via IntersectionObserver, hormati reduced-motion), `LocationCheck` (autocomplete 119 wilayah + Geolocation API + pesan izin ditolak + kartu hasil), `TimelineSlider` (range 3 titik + Play/Pause), `InsightLine` (kalimat dinamis + ikon panah), `ProfileChips` (Umum/Anak/Lansia/Pelari/Asma/Pengendara motor + catatan panduan umum), `RegionMiniCard` (kartu wilayah di peta + deep link).
- **`JavaMap.tsx` mode paper:** `PaperKabLayer` memoized (119 path tidak re-render saat hover), hover overlay terisolasi + tooltip, klik poligon flyTo/zoom (jump saat reduced-motion), outline tebal wilayah tertinggi + garis penunjuk ke callout, pulse halus khusus kategori Tidak Sehat (nonaktif saat reduced-motion), sorot kategori legend (redupkan lainnya), outline kuning `#e8b923` untuk wilayah ≥ ambang profil.
- **`Landing.tsx`:** hero dirakit ulang pakai komponen baru; segmented control lama diganti `TimelineSlider`; legenda jadi tombol sorot; badge `Tertunda N hari` (hanya jika >1 hari) + satu keterangan `Data per ...`; `handleMapSelect` via `useCallback`; `Landing.tsx` tidak lagi mendefinisikan KPI/Top3/MapCard inline.
- **Deep link:** `useMapSelection.ts` menerima `?wilayah=` selain `?kode=`; link dashboard dari hero memakai `/dashboard?wilayah=...`.
- **`Marks.tsx`:** tambah `ArrowUpIcon`, `ArrowDownIcon`, `PlayIcon`, `PauseIcon`.
- **`styles.css`:** tambah blok `.hero-timeline`, `.hero-loc`, `.hero-insight`, `.hero-profiles`, `.hero-mini-card`, `.hero-legend__btn`, `.java-map-paper__poly.is-pulse`, judul hero `clamp(2.25rem, 4vw, 3.25rem)` line-height 1.1; transisi fill 400ms.
- **Catatan:** prompt meminta Tailwind + palet 5 warna; proyek tidak memakai Tailwind dan tetap memakai palet 3 tingkat (Baik/Sedang/Tidak Sehat) sesuai kontrak UI. Data hero memakai API live (`/api/overview`, `/api/ews`), bukan mock.
- **Verifikasi headless (1440×1000 + 390×844):** KPI count-up, timeline 3 titik + autoplay, insight `15 dari 119 ... naik 9`, 6 chip profil, 119 poligon (15 pulse), hover hanya 1 mutasi DOM, klik Kudus → mini card + viewBox zoom, legenda sorot/redup, profil Asma 59 outline kuning, input `malang` → hasil + persist localStorage + pulih setelah reload, deep link `?wilayah=33.19` membuka detail dashboard, mobile tanpa overflow (`sw=390`), 0 console error; `npx tsc --noEmit` + `npx vite build` lulus.

### 29. Hero Fit Satu Layar + Presisi Tombol X (22 Des)
- **Hero muat satu viewport desktop:** padding/margin/ukuran vertikal memakai `clamp()` berbasis `vh` (`.landing-section--hero`, `.hero-title`, `.hero-lead`, `.hero-kpis`, `.hero-kpi-card`, `.hero-actions`, `.hero-note`, `.hero-loc`, `.hero-insight`, `.hero-profiles`, `.hero-map-card`, `.hero-map-meta`, `.hero-top3-strip`); judul `clamp(2rem, min(4vw, 5.2vh), 3.25rem)`; `.landing-section--hero` `min-height: calc(100svh - 69px)`.
- **Tinggi dicek headless (termasuk kartu hasil lokasi terbuka):** 1366×768 → kartu peta bawah 718 px (< 768), 1440×900 → 791 px (< 900), 1280×720 → 691 px (< 720), tanpa overflow horizontal (mobile 390/360 tetap `scrollWidth = innerWidth`).
- **Tombol X search bar:** `.hero-loc__input-wrap` jadi flex center, `.hero-loc__input-wrap .map-search-clear` `top: 50%; transform: translateY(-50%)`. Hasil ukur: offset pusat ikon ke input `dy=0`, ikon ke tombol `dx=0`, jarak kanan 8 px (sebelumnya `dy=-8`).

### 30. Ringkas Hero: Slider Kompak, Profil Dihapus (22 Des)
- **TimelineSlider** jadi satu baris: tombol Play/Pause di kiri + track 240 px (`range` 3 titik dengan rail di tengah) + label `Aktual / H+1 / H+2` sejajar di bawah tiap titik (tanggal pendek tanpa tahun, tooltip tanggal lengkap). Tinggi turun dari 71 px → 33 px.
- **Profil sensitif dihapus** dari hero: `ProfileChips.tsx` dihapus; `PROFILES`/`profile`/`profileDef`/`selectProfile` dihapus dari `useHeroState.ts`; props `profileLabel`/`profileAdvice` dihapus dari `LocationCheck.tsx`; prop `highlightThreshold` + outline kuning `#e8b923` dihapus dari `JavaMap.tsx` (`PaperKabLayer`). Saran wilayah kembali memakai `rekomendasi_h1`/`rekomendasi_h2`.
- **Napas kartu peta:** padding bawah kartu `clamp(16px, 2.6vh, 22px)` (sebelumnya 10–18 px), jarak insight ke peta `clamp(8px, 1.4vh, 12px)`. Jarak Top 3 ke tepi bawah kartu kini 21–23 px (sebelumnya ~13 px).
- **Hasil ukur headless:** 1440×900 kartu 231–737 px (hero 69–900), 1366×768 kartu 171–665 px (hero 69–768), 390×844 tanpa overflow (`scrollWidth=390`), 0 console error; timeline, autoplay, lokasi, mini card, legenda tetap berfungsi; `tsc --noEmit` + `vite build` lulus.

### 31. Sinkronisasi Dokumen & Bersih-bersih (22 Des)
- **DESIGN_WEBSITE.md:** §0.1/§0.2/§7.1/§7.2/§7.4/§7.5/§8.7/§10/§15/§16 diselaraskan dengan implementasi terkini — hero interaktif (TimelineSlider, LocationCheck, InsightLine, legenda sorot, tanpa profil), RAG aktif via `VITE_CHAT_ENABLED`, `ChatWidget` bersama di landing/dashboard, palet 3 tingkat, checklist §16 dicentang untuk butir yang sudah terverifikasi.
- **PRD.md:** §4.5 hero & 6 kartu fitur, §4.6 komponen chat, catatan kategori 3 tingkat, fase 4 widget chat bersama.
- **README.md:** ditulis ulang — ringkasan fitur, stack, cara jalankan (DB, backend, frontend, RAG ingest), perintah penting, struktur folder, dokumen, tim; menghapus artefak `[cite: ...]` dan mojibake dari dokumen lama.
- **`styles.css`:** hapus aturan mati `.hero-horizon-tabs` (termasuk di media query mobile), `.hero-kpi-card__sub`, `.status-dot--preview`.
- **`Landing.tsx`:** tag kartu RAG memakai `tag--soon` hanya saat `CHAT_ENABLED` mati; komentar seksi 5 dirapikan.
- **`.gitignore`:** hapus `.env.example` dari daftar abaikan sehingga `.env.example` root dan `frontend/.env.example` ikut ter-commit sebagai template (`.env` asli tetap diabaikan).
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; `python -m backend.test_telegram_bot_selfcheck` dan `python -m backend.test_chat_selfcheck` lulus.

### 32. Migrasi ke Repo Sendiri + Screenshot README (22 Des)
- **Repo:** dibuat `RandiBro234/AirGuard-SDGs` (public). `origin` sekarang ke repo ini; repo lama dipindah jadi `upstream` (tidak diubah). Branch `exp/telegram-scheduler-idempotent` di-push utuh beserta riwayat commit-nya; `main` di repo baru dibuat dari branch ini (isi kode terkini, termasuk Dockerfile/compose RAG + `.dockerignore`).
- **README.md:** tambah seksi Tampilan dengan 4 screenshot (`docs/screenshots/landing.png`, `dashboard-peta.png`, `verifikasi-alert.png`, `landing-mobile.png`) hasil render headless 1440x900 / 390x844 dari data live; rapikan daftar fitur & struktur folder.
- **Dockerfile/compose:** `COPY rag_docs`, pre-cache model embedding, teruskan env LLM/EMBED, `.dockerignore` baru.

- **Verifikasi container (22 Des):** image `airguard-sdgs-backend:latest` di-run (`docker run` ke host DB `5435`): `/api/health` 200 `database: connected`, `/api/overview` 119 wilayah, `POST /api/chat` mode `dokumen` + 3 sitasi (embedding termuat dari cache build, tanpa download ulang). Catatan: request chat pertama di container bisa >90 dtk (cold load model + embedding query + LLM); tunggu respons, bukan timeout 90 dtk.

### 33. Jalankan Backend via Docker di Port 8000 + Gitignore Data Besar (22 Des)
- **Port:** uvicorn lokal di `127.0.0.1:8000` dihentikan, lalu `docker compose up -d backend` dijalankan; `airguard_backend` mendengarkan `0.0.0.0:8000->8000/tcp` dan terhubung ke `airguard_db` (`5435->5432`). Vite proxy `/api` tetap `127.0.0.1:8000`; `/api/health` dan `/api/overview` lewat proxy `5173` OK.
- **Data besar:** `data/data_gabungan/airguard_preprocessed.csv` (60,6 MB) di-`git rm --cached` + masuk `.gitignore`; file tetap ada di disk lokal.
- **README:** langkah menjalankan diperbarui (opsi Docker `docker compose up -d --build` vs backend lokal).


### 34. Audit 3 Checklist Frontend + A11y Tab Dashboard (22 Des)
- **API mati (headless, blokir `/api/*`):** landing masuk mode `PRATINJAU DATA · PULAU JAWA · 119 KAB/KOTA`, tanpa overflow, tanpa console error; dashboard 5 tab (`peta`, `analisis`, `proyeksi`, `evaluasi`, `wilayah`) menampilkan pesan gagal sesuai kartu (`Data wilayah/proyeksi/evaluasi model gagal dimuat.`), tidak blank, tanpa error.
- **Focus-visible/aria (Tab keyboard CDP):** 41 elemen landing + 30 dashboard dikunjungi via `Tab`, semuanya `:focus-visible` dengan outline/box-shadow; ikon-only button punya `aria-label`; input punya label. Dashboard tablist dilengkapi `id`, `aria-controls`, `tabIndex` roving, `role="tabpanel"` + `aria-labelledby` di 5 panel, dan navigasi `ArrowLeft/ArrowRight/Home/End` (`Dashboard.tsx`, `MapView.tsx`).
- **Reduced motion:** `Emulation.setEmulatedMedia(prefers-reduced-motion: reduce)` — horizon tidak berubah setelah 2,6 dtk (autoplay mati), tombol play `disabled`, durasi animasi ~0, `scroll-behavior: auto`.
- **Verifikasi:** `npx tsc --noEmit` + `npx vite build` lulus; headless check errs 0. Checklist `DESIGN_WEBSITE.md` §16 semua `[x]`.


### 35. Test Pipeline, Scheduler Idempoten & Handler Telegram (22 Des)
- **`backend/test_pipeline_scheduler_selfcheck.py`** (baru, tanpa DB/jaringan, stub koneksi + `_send_message`):
  - pipeline murni: ambang `kategori_bmkg` (5 kelas), `musim_dari_bulan`, `haversine_km`, `_hourly_to_daily` (mean + sum precipitation), `_ensure_dim_waktu` (dedup, urut, weekend/musim).
  - scheduler: `_scheduler_due` (sebelum 06:00 WIB tidak jalan, sudah jalan hari ini tidak jalan, retry >=30 menit, hari berikutnya jalan lagi) + `_already_broadcast_today`.
  - broadcast: skip bila log hari ini `sukses` (tanpa kirim/insert), kirim ke subscriber + admin + `ON CONFLICT (waktu_id, tipe_pesan) DO UPDATE`, gagal sebagian tetap `sukses` + error tercatat, semua gagal -> `gagal`.
  - handler update: tanpa chat diabaikan, `/start` (keyboard `request_location`), kirim lokasi (upsert subscriber + laporan), `/cek` belum terdaftar vs terdaftar, `/berhenti`, `/help`.
- **`backend/main.py`:** logika jadwal diekstrak ke `_scheduler_due(now, last_run_date, last_attempt)` agar bisa diuji tanpa menunggu jam 06:00; perilaku loop tidak berubah.
- **Verifikasi:** ketiga selfcheck (`test_chat_selfcheck`, `test_telegram_bot_selfcheck`, `test_pipeline_scheduler_selfcheck`) lulus; `airguard_backend` di-restart dan `/api/health` OK.


### 36. Bersihkan Riwayat Repo dari CSV 60 MB (22 Des)
- **Backup lokal:** `data/data_gabungan/airguard_preprocessed.csv` + `airguard_harian_kualitas_udara_jawa.csv` disalin ke `%TEMP%\airguard_bigfiles\` sebelum rewrite (file asli di disk tetap ada).
- **`git filter-repo`** (`--invert-paths`): hapus `data/data_gabungan/airguard_preprocessed.csv` dan `dashboard/sample/airguard_preprocessed.csv` dari seluruh riwayat (semua branch), lalu `reflog expire` + `gc --prune=now --aggressive`.
- **Hasil:** blob 60,4 MB hilang dari history; tidak ada file >50 MB di riwayat (terbesar tersisa `airguard_harian_kualitas_udara_jawa.csv` 34 MB, dipakai `db/seed.py`); hash commit ditulis ulang (`2c0bc65` = HEAD baru).
- **Remote:** `origin` (repo sendiri) di-force-push semua branch; `upstream` (repo teman) tidak disentuh.


### 37. Healthcheck Backend + Warm-up Model Embedding (22 Des)
- **`docker-compose.yml`:** backend sekarang punya `healthcheck` (`python -c` buka `http://127.0.0.1:8000/api/health`, interval 15s, timeout 10s, retries 5, start_period 30s).
- **Warm-up embedding:** `backend/rag.py` tambah `warmup()` (load model + encode query dummy); `backend/main.py` lifespan menjalankan `_preload_rag_model()` di thread daemon `rag-warmup` saat startup supaya request chat pertama tidak cold-start dan boot API tidak tertahan.
- **Verifikasi:** `docker compose build backend` + `up -d`; status container `healthy`; `POST /api/chat` pertama setelah restart selesai 48,7 dtk (mode `hybrid`); selfcheck backend lulus. README diperbarui.


### 38. Versi Mobile Android/iOS via PWA (22 Des)
- **Manifest:** `frontend/public/manifest.webmanifest` (`display: standalone`, `theme_color #0f5c5c`, `background_color #edf1ef`, ikon 192/512/512-maskable) + ikon PNG di `frontend/public/icons/` (192, 512, maskable, apple-touch 180) dibuat via PIL dari mark logo.
- **Service worker:** `frontend/public/sw.js` — cache app shell (`/`, manifest, ikon), network-first untuk navigasi dengan fallback shell offline, cache-first untuk aset statis ter-hash; `/api/*` **tidak pernah di-cache** (data tetap live). Registrasi di `main.tsx` hanya saat `import.meta.env.PROD`.
- **iOS/meta:** `viewport-fit=cover`, `theme-color`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-mobile-web-app-title`, `apple-touch-icon`, `description`; CSS safe-area (`env(safe-area-inset-*)`) untuk navbar, topbar, chat fab/drawer, sheet peta; `100dvh` untuk drawer chat mobile.
- **Verifikasi (preview produksi `4173`, emulasi 390x844 mobile):** manifest + ikon 200, SW aktif scope `/`, landing/dashboard/verifikasi tanpa overflow horizontal (`sw=iw=390`), offline reload memakai shell cache lalu menampilkan fallback `PRATINJAU DATA` (API live gagal), 0 console error. Screenshot mobile dashboard `docs/screenshots/dashboard-mobile.png` ditambah ke README.
- **Catatan:** PWA installable di Android (Chrome) & iOS (Safari Add to Home Screen); butuh HTTPS/localhost. Bila nanti butuh APK/IPA native di Play Store/App Store, langkah berikutnya bungkus dengan Capacitor.


### 39. Poles PWA Mobile (22 Des)
- **Tombol Install App:** `frontend/src/components/InstallButton.tsx` (listen `beforeinstallprompt`, tampil di nav landing + topbar dashboard, hilang setelah `appinstalled`).
- **Target sentuh (pointer: coarse):** perbesar `hero-kpi-tip-btn` (32px), `hero-timeline__play` (36px), slider range/thumb (28/22px), tick timeline, legend, `map-tabs__btn`, `map-legend-btn`, `map-detail__close` (38px), `map-search-clear`, `alert-filter__btn`, `alert-linkbtn`, `btn--sm`, link nav/footer.
- **Topbar dashboard mobile:** brand jadi mark saja (tanpa teks, `aria-label` tetap ada), tombol kanan satu baris (294px) + status-pill live disembunyikan di mobile (error `API TERPUTUS` tetap tampil), tab baris sendiri di bawah; tinggi topbar turun 189px → 146px. Matikan `brand__sub` di mobile.
- **iOS Safari:** input diberi `font-size: 16px` di mobile agar tidak auto-zoom saat fokus; chat drawer pakai `calc(100dvh - 16px)`; tabel `-webkit-overflow-scrolling: touch`.
- **Verifikasi (preview produksi 4173, emulasi 390x844 sentuh):** tidak ada elemen overflow horizontal di landing/dashboard/verifikasi; tap peta buka drawer detail (Pamekasan) & tombol tutup 38x38 jalan; chat drawer 360x828 bottom 836 ≤ 844; tombol Install App muncul; offline shell tetap jalan; 0 console error.


### 40. Konfigurasi Deploy Frontend ke Vercel (22 Des)
- **`vercel.json`** (root repo): framework vite, install/build via `npm --prefix frontend ...`, output `frontend/dist`, rewrite SPA (kecuali aset/ikon/sw/manifest/json/jpg), header `sw.js` no-cache, `manifest.webmanifest` MIME, aset `immutable`.
- **`.vercelignore`**: buang backend/data/models/notebooks/db/docs/rag_docs/scripts/csv/ipynb dari upload build; `.env` tetap tidak ikut.
- **Frontend:** `frontend/.env.example` tambah `VITE_API_URL` (sudah dibaca `API_BASE` di `useLandingData.ts`; kosong = proxy Vite dev).
- **Backend CORS dinamis:** `ALLOWED_ORIGINS` env (default localhost dev) di `backend/main.py`; docs di `.env.example` + README bagian deploy.


### 41. Konfigurasi Deploy Backend ke Render (22 Des)
- **`render.yaml`:** blueprint web service Docker `airguard-api` (plan free, region singapore, healthcheck `/api/health`) + Postgres 16 free `airguard-db` (pgvector didukung) dengan `DATABASE_URL` dari database, env wajib `sync: false` (ALLOWED_ORIGINS, LLM_API_KEY, Telegram), `EMBED_MODEL=""` (RAG nonaktif di RAM 512 MB), `TZ=Asia/Jakarta`.
- **Dockerfile:** `PORT` env dihormati (`--port ${PORT:-8000}`, Render inject 10000), pre-cache model embedding jadi opsional (ARG default kosong; Docker Compose tetap kirim model), salin `db/` + 2 CSV seed (`airguard_harian_kualitas_udara_jawa.csv`, `clustering_wilayah.csv`) ke image; `.dockerignore` izinkan 2 CSV itu.
- **`backend/bootstrap.py`:** auto-init DB baru (schema.sql bila belum ada + seed bila `dim_wilayah` kosong); dipanggil di thread background sebelum scheduler (lifespan tidak tahan bind port). Diuji di DB kosong lokal: seed 60,5 dtk (119 wilayah, 183.379 observasi, 70.210 prediksi), panggilan kedua 0,08 dtk no-op.
- **`backend/rag.py`:** `EMBED_MODEL=""` menonaktifkan pencarian dokumen (warmup no-op, `search_documents` → []) supaya chat tetap jalan mode database.
- **Verifikasi:** selfcheck backend lulus; `docker build` tanpa model (mode Render) sukses, tes RAG disabled ok.


### 42. Deploy Vercel Pertama + Fix Rewrite SPA (22 Des)
- Frontend live di https://airguard-sdgs.vercel.app/ (landing/manifest/sw/ikon 200).
- Bug: /dashboard dan /verifikasi-alert 404 karena rewrite source pakai regex lookahead (tidak didukung path-to-regexp Vercel). Fix: source /(.*) ke /index.html (rewrite Vercel jalan setelah cek file statis, jadi aset tetap aman). Push memicu auto-deploy Vercel.


### 43. Fix Rewrite SPA untuk cleanUrls (22 Des)
- Rewrite ke /index.html tetap 404 karena cleanUrls: true membuang ekstensi .html dari rule; destination diganti /index (sesuai docs Vercel). Test /dashboard dan /verifikasi-alert setelah deploy.


### 44. Fix Chat Drawer Kepotong Atas di HP (23 Des)
- **Penyebab:** di mobile drawer pakai height calc(100dvh - 16px) + bottom max(8px, safe-area). Saat safe-area bawah > 8px (iPhone notch/home bar) top jadi negatif: vh - 34 - (vh - 16) = -18px, header drawer kepotong.
- **Fix:** <=760px drawer di-anchor top+bottom+left+right (masing-masing max(8px, env(safe-area))), width/height auto; body min-height 0. Diuji 390x844, 360x640, 390x500 (keyboard): drawer selalu y=8, bottom <= vh, foot di dalam layar.
