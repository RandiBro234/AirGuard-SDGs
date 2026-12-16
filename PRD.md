# PRD: AirGuard SDGs v2 (Real-Time EWS Platform)

**Branch:** `exp/react-fastapi-postgres`  
**Cakupan:** 119 Kabupaten/Kota di Pulau Jawa (6 Provinsi)  
**Target Stack:** React.js (Vite) · FastAPI · PostgreSQL (Star Schema + pgvector) · LightGBM Regressor · Telegram Bot · Hybrid RAG/SQL Chatbot

---

## 1. Latar Belakang & Tujuan

AirGuard v1 berjalan secara statis dengan Streamlit dan model klasifikasi 3 kelas untuk H+1 (`models/airguard_model.joblib`) yang membaca CSV historis sampai 22 Oktober 2026.  
AirGuard v2 mengubah sistem menjadi platform peringatan dini (*Early Warning System*) **real-time harian** dengan pemisahan arsitektur frontend, backend API, pipeline ML otomatis, database warehouse (Star Schema), notifikasi proaktif Telegram, dan asisten tanya-jawab berbasis data + dokumen.

### Tujuan Utama
1. Mengotomatiskan pengambilan data polutan dan cuaca harian untuk 119 kab/kota Pulau Jawa setiap pukul **06:00 WIB**.
2. Memprediksi **nilai kontinu PM2.5 (µg/m³)** untuk **besok (H+1)** dan **lusa (H+2)** menggunakan model regresi ML, lalu memetakan hasilnya ke ambang kategori BMKG/ISPU.
3. Menyimpan seluruh observasi harian dan hasil prediksi historis-berjalan ke PostgreSQL lokal berstruktur **Star Schema**.
4. Mengirim **ringkasan harian + alert bahaya otomatis** ke Telegram ketika wilayah terdeteksi atau diprediksi melewati ambang Tidak Sehat (`> 55,4 µg/m³`).
5. Mengganti dashboard Streamlit (`dashboard_ews`) dengan web app **React.js + FastAPI** serta menambahkan **Chatbot Hybrid (Query DB + RAG Dokumen)**.

---

## 2. Pengguna & Kasus Penggunaan

| Segmen | Kebutuhan Utama |
|---|---|
| **Masyarakat Umum & Kelompok Rentan** | Cek status & angka PM2.5 hari ini, besok (H+1), lusa (H+2), serta rekomendasi kesehatan dan alert Telegram. |
| **DLH / BPBD / Pemerintah Daerah** | Pantau peta risiko 119 kab/kota, daftar wilayah kritis, zona klaster jangka panjang, dan proyeksi musiman. |
| **Tim Peneliti / Akademisi** | Evaluasi kinerja model (MAE, RMSE, R², skill vs persistence), feature importance, episode polusi, dan tren. |

---

## 3. Arsitektur Sistem

```text
[Open-Meteo APIs] (Air Quality CAMS + Weather Forecast/Archive)
       │  (Cron / APScheduler tiap 06:00 WIB)
       ▼
[FastAPI Worker / Ingestion Pipeline]
  ├─ Hitung fitur (polutan, cuaca, lag 1/2/3/7/14, rolling 3/7/14, kalender)
  ├─ Inferensi LightGBM Regressor H+1 & H+2  ──▶  [PostgreSQL: Star Schema]
  └─ Evaluasi ambang BMKG (> 55,4 µg/m³)     ──▶  [Telegram Bot API]
                                                         ▲
[React.js Web App] ◀── REST JSON ── [FastAPI Server] ────┤
  ├─ Beranda & EWS (Peta GeoJSON + H+1/H+2 + Rekomendasi)│
  ├─ Proyeksi Musiman & Kalender Risiko                  │
  ├─ Analitik & Evaluasi Model                           │
  └─ Chatbot Hybrid (Text-to-SQL Postgres + pgvector RAG) ◀─ [Cloud LLM API]
```

---

## 4. Lingkup Fitur & Kebutuhan Fungsional

### 4.1 Pipeline Scraping & Data Ingestion (Harian 06:00 WIB)
- **Sumber data:**
  - Polutan (`air-quality-api.open-meteo.com/v1/air-quality`): `pm2_5`, `pm10`, `carbon_monoxide`, `nitrogen_dioxide`, `sulphur_dioxide`, `ozone`.
  - Cuaca (`api.open-meteo.com/v1/forecast` / `archive-api`): `temperature_2m`, `relative_humidity_2m`, `precipitation`, `wind_speed_10m`, `wind_direction_10m`, `surface_pressure`, `cloud_cover`.
- **Mode inkremental:**
  - Tarik data per jam untuk window `max(tanggal_terakhir - 15 hari, ...)` hingga hari berjalan (`date.today()`), agregasi menjadi rata-rata harian (`precipitation` dijumlahkan).
  - Menggantikan perilaku skrip lama (`src/data/ambil_data_airguard_baru.py`) yang memakai jeda `-7 hari` dan menarik dari `2022-08-04`.
  - Tetap mempertahankan batching (`BATCH_SIZE = 10`), exponential backoff HTTP `429`, dan pencatatan kuota API.
- **Idempotency:** `UPSERT` pada kunci unik `(wilayah_id, tanggal_id)` agar re-run di hari yang sama tidak menduplikasi baris.
- **Seed awal:** Migrasi data historis `data/data_gabungan/airguard_preprocessed.csv` (2022–2026) ke PostgreSQL sekali saat inisialisasi.

### 4.2 Pemodelan ML Regresi (H+1 dan H+2)
- **Target:**
  - `target_pm25_h1`: konsentrasi PM2.5 hari berikutnya (`t + 1`).
  - `target_pm25_h2`: konsentrasi PM2.5 lusa (`t + 2`).
- **Pendekatan:** Dua model **LightGBM Regressor** terpisah (horizon H+1 dan H+2) dengan pembagian kronologis (Train: 2022–2024, Validation: 2025, Test: 2026+) dan evaluasi wajib melawan baseline *persistence* serta *rolling-7* (MAE, RMSE, R², plus akurasi kategori hasil pemetaan ambang).
- **Fitur:** Polutan hari ini, cuaca hari ini, lag PM2.5 (`1, 2, 3, 7, 14`), rolling PM2.5 (`3, 7, 14`), fitur kalender, dan atribut statis wilayah (dihitung per `kode_kabkota`, tanpa *future leakage* dan tanpa `us_aqi`).
- **Aturan Pemetaan Ambang BMKG / ISPU (KLHK P.14/2020):**
  - `0,0 – 15,5 µg/m³` → **Baik** (Aman)
  - `15,6 – 55,4 µg/m³` → **Sedang** (Waspada)
  - `55,5 – 150,4 µg/m³` → **Tidak Sehat** (Alert Trigger)
  - `150,5 – 250,4 µg/m³` → **Sangat Tidak Sehat** (Alert Trigger)
  - `> 250,4 µg/m³` → **Berbahaya** (Alert Trigger)

### 4.3 Notifikasi & Alert Telegram Harian (Berbasis GPS Lokal + Ringkasan)
- **Mode Koneksi Lokal:** Menggunakan **Telegram Long Polling (`getUpdates`)** via `httpx` di dalam FastAPI sehingga berjalan di `localhost` tanpa domain publik/HTTPS webhook.
- **Alur Berbasis Lokasi GPS User:**
  1. User mengirim `/start` -> bot menampilkan tombol **"Kirim Lokasi Saya"** (`request_location: true`).
  2. Saat user membagikan lokasi GPS `(latitude, longitude)`, backend mencari titik terdekat di `dim_wilayah` (jarak *Haversine*), menyimpannya ke `dim_telegram_subscriber`, lalu langsung membalas status PM2.5 **hari ini**, **H+1**, **H+2**, dan anjuran kesehatan wilayah tersebut.
  3. Perintah tambahan: `/cek` (cek ulang kota tersimpan) dan `/berhenti` (nonaktifkan langganan harian).
- **Jadwal Harian (06:00 WIB):**
  - **Personal (per subscriber GPS):** kirim laporan wilayah masing-masing + alert tegas jika hari ini, H+1, atau H+2 `> 55,4 µg/m³`.
  - **Ringkasan Jawa (opsional `TELEGRAM_CHAT_ID`):** kirim 1 ringkasan Pulau Jawa (rata-rata PM2.5, distribusi status hari ini/H+1/H+2, top 5 wilayah tertinggi, plus daftar wilayah alert `> 55,4 µg/m³`).
- **Endpoint & Audit:** `POST /api/pipeline/run` (tes manual), `GET /api/telegram/logs` (baca `fact_notifikasi_telegram`).

### 4.4 Skema Database PostgreSQL (Star Schema)
Menggunakan arsitektur Star Schema untuk memisahkan entitas deskriptif (*dimension*) dari data deret waktu pengukuran dan prediksi (*fact*):

- **Tabel Dimensi:**
  1. `dim_wilayah` (`wilayah_id` PK, `kode_kabkota` UNIQUE, `nama_kabkota`, `provinsi`, `tipe`, `latitude`, `longitude`, `elevasi_m`, `luas_km2`, `penduduk`, `zona_klaster`, `grid_id`)
  2. `dim_waktu` (`waktu_id` PK YYYYMMDD, `tanggal` DATE UNIQUE, `tahun`, `bulan`, `nama_bulan`, `kuartal`, `hari_dalam_minggu`, `hari_dalam_tahun`, `akhir_pekan`, `musim`)
  3. `dim_kategori_bmkg` (`kategori_id` PK, `kode_kategori`, `nama_kategori`, `batas_bawah`, `batas_atas`, `warna_hex`, `is_alert`, `rekomendasi_kesehatan`)
  4. `dim_model` (`model_id` PK, `nama_model`, `jenis_model`, `horizon_hari` [1|2], `versi`, `metrics_json`, `trained_at`, `is_active`)
  5. `dim_telegram_subscriber` (`chat_id` PK, `username`, `first_name`, `wilayah_id` FK, `latitude`, `longitude`, `is_active`, `updated_at`)
- **Tabel Fakta:**
  1. `fact_observasi_harian` (`observasi_id` PK, `wilayah_id` FK, `waktu_id` FK, `kategori_id` FK, `pm2_5`, `pm10`, `carbon_monoxide`, `nitrogen_dioxide`, `sulphur_dioxide`, `ozone`, `temperature_2m`, `relative_humidity_2m`, `precipitation`, `wind_speed_10m`, `wind_direction_10m`, `surface_pressure`, `cloud_cover`, `sumber_data`, `ingested_at`) — UNIQUE `(wilayah_id, waktu_id)`
  2. `fact_prediksi_pm25` (`prediksi_id` PK, `wilayah_id` FK, `waktu_input_id` FK, `waktu_target_id` FK, `horizon_hari` [1|2], `model_id` FK, `kategori_pred_id` FK, `pm25_prediksi`, `pm25_aktual` NULLABLE, `selisih_error` NULLABLE, `created_at`) — UNIQUE `(wilayah_id, waktu_target_id, horizon_hari, model_id)`
  3. `fact_notifikasi_telegram` (`notif_id` PK, `waktu_id` FK, `tipe_pesan` ['ringkasan'|'alert'], `jumlah_wilayah_alert`, `daftar_wilayah_json`, `status_kirim`, `error_msg`, `sent_at`)
- **Tabel RAG (ekstensi `pgvector`):**
  - `rag_documents` (`doc_id` PK, `sumber`, `judul`, `konten`, `metadata_json`, `embedding VECTOR(...)`)

### 4.5 Web Dashboard React.js (Migrasi dari `dashboard_ews`)
Mengadopsi visualisasi inti dan identitas biru-bersih dari `dashboard_ews`, dipecah menjadi halaman terstruktur dengan filter Provinsi/Kabkota dan penandaan jelas batas estimasi grid CAMS (~40 km) & disclaimer non-medis:

1. **Beranda (Overview):**
   - Hero status terbaru + pratinjau cepat H+1 & H+2.
   - 4 KPI utama (jumlah wilayah, penduduk tercakup, rentang hari historis, akurasi/MAE model aktif).
   - Panduan 5 ambang BMKG/ISPU & keterkaitan SDGs (3, 11, 13).
2. **EWS Harian (H+1 & H+2):**
   - Filter Provinsi, pilih Kab/Kota detail, toggle horizon **Besok (H+1)** vs **Lusa (H+2)**, dan ekspor CSV.
   - 4 kartu ringkasan jumlah wilayah per status + delta terhadap hari ini.
   - Kartu status kota-kota besar berpenduduk terbanyak.
   - **Peta Interaktif GeoJSON Jawa** (`dashboard/referensi/batas_kabkota_jawa.geojson`) dengan toggle **Status Prediksi** vs **Zona Klaster K-Means** (`rendah-stabil`, `sedang-musiman`, `tinggi-persisten`).
   - **Kartu Detail Wilayah:** angka PM2.5 hari ini vs prediksi H+1 & H+2, tren perubahan, kecepatan angin + indikator ventilasi udara (`lemah < 7,2 km/jam`, `sedang`, `baik ≥ 14,4 km/jam`), serta rekomendasi kesehatan dinamis.
   - **Peringkat Top 10** kab/kota dengan prediksi PM2.5 tertinggi.
3. **Proyeksi Musiman:**
   - Grafik garis tren historis 120 hari terakhir + proyeksi musiman tahun berjalan/berikutnya beserta pita simpangan baku, garis batas bahaya, dan latar zona musim (Hujan, Pancaroba, Kemarau).
   - Heatmap kalender risiko bulanan per Provinsi atau Kab/Kota pilihan + rekomendasi kebijakan otomatis.
4. **Analitik & Evaluasi:**
   - Metrik regresi model H+1 & H+2 (MAE, RMSE, R², Bias, Skill vs Persistence) + confusion matrix dari pemetaan kategori BMKG.
   - Tren Aktual vs Prediksi, galat per bulan & per provinsi, grafik *feature importance*, korelasi PM2.5 dengan variabel cuaca & polutan lain, serta riwayat episode polusi berturut-turut (`> 55,4 µg/m³`).

### 4.6 Chatbot / Hybrid RAG Assistant
- **Akses:** Panel drawer/widget mengambang di semua halaman React atau halaman khusus Tanya AirGuard.
- **Arsitektur Hybrid:**
  1. **Structured Query Tool (Database):** Router LLM memanggil fungsi/tool FastAPI yang terikat ke query terparameterisasi pada `fact_observasi_harian`, `fact_prediksi_pm25`, dan `dim_wilayah` (aman dari SQL injection; tidak memberi akses write). Menjawab pertanyaan seperti: *"Berapa prediksi PM2.5 Kota Bekasi besok dan lusa?"*, *"Wilayah mana saja di Jawa Barat yang berstatus Tidak Sehat hari ini?"*.
  2. **Vector RAG (`pgvector`):** Mengambil konteks dari dokumen internal (ambang BMKG/ISPU, pedoman WHO, profil klaster K-Means, metodologi model, dokumentasi keterbatasan grid CAMS).
- **LLM Backend:** Cloud LLM API (Gemini API / OpenAI) lewat variabel environment di FastAPI (`LLM_API_KEY`, `LLM_PROVIDER`) dengan *grounding* ketat: angka PM2.5 wajib berasal dari hasil query database, bukan halucinasi model bahasa.

---

## 5. Rencana Tahapan Pengerjaan

| Fase | Deliverable | Status Target |
|---|---|---|
| **Fase 1: Infrastruktur & Database** | `docker-compose.yml` (Postgres + pgvector), skema Star Schema SQL/Alembic, skrip seed historis dari CSV. | Fondasi DB siap |
| **Fase 2: Pipeline Data & Regresi ML** | Pelatihan ulang LightGBM Regressor H+1 & H+2 (+ evaluasi vs persistence), crawler inkremental polutan+cuaca, scheduler 06:00 WIB. | Data & prediksi H+1/H+2 terisi |
| **Fase 3: Backend FastAPI & Telegram** | Endpoint REST (`/ews`, `/proyeksi`, `/analitik`, `/geojson`), integrasi Telegram Bot harian + alert `> 55,4 µg/m³`. | API & bot aktif |
| **Fase 4: Frontend React.js** | Migrasi tampilan & grafik dari `dashboard_ews` (Beranda, EWS H+1/H+2, Proyeksi, Analitik) memakai Tailwind + Leaflet/Plotly. | Dashboard web jalan |
| **Fase 5: Hybrid Chatbot / RAG** | Indexing dokumen ke `pgvector`, tool query Postgres, endpoint `/chat`, komponen UI chat di React. | Asisten AI aktif |

---

## 6. Kebutuhan Non-Fungsional & Batasan Penting
- **Transparansi Data:** Semua tampilan UI dan respons chatbot wajib menjaga catatan bahwa data bersumber dari model grid atmosfer CAMS (~40 km) sehingga wilayah bertetangga dapat memiliki nilai identik, dan kategori status bukan merupakan diagnosis medis.
- **Time-Series Integrity:** Pelatihan ulang model wajib menjaga urutan kronologis dan perhitungan fitur lag/rolling per `kode_kabkota`.
- **Keamanan:** Kredensial Postgres, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan `LLM_API_KEY` disimpan di `.env` (masuk `.gitignore`, tidak pernah di-commit).
- **Latensi API:** Endpoint dashboard `< 500 ms` menggunakan indeks komposit pada `(waktu_target_id, wilayah_id)` di tabel fakta.
