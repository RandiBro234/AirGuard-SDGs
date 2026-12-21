CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- DIMENSION TABLES (Star Schema)
-- ============================================================

CREATE TABLE IF NOT EXISTS dim_wilayah (
    wilayah_id    SERIAL PRIMARY KEY,
    kode_kabkota  TEXT UNIQUE NOT NULL,
    kode_provinsi INT,
    provinsi      TEXT NOT NULL,
    nama_kabkota  TEXT NOT NULL,
    tipe          TEXT,
    ibukota       TEXT,
    latitude      DOUBLE PRECISION NOT NULL,
    longitude     DOUBLE PRECISION NOT NULL,
    elevasi_m     DOUBLE PRECISION,
    luas_km2      DOUBLE PRECISION,
    penduduk      BIGINT,
    zona_klaster  TEXT,
    grid_id       TEXT
);

CREATE TABLE IF NOT EXISTS dim_waktu (
    waktu_id          INT PRIMARY KEY,           -- format YYYYMMDD
    tanggal           DATE UNIQUE NOT NULL,
    tahun             SMALLINT NOT NULL,
    bulan             SMALLINT NOT NULL,
    nama_bulan        TEXT NOT NULL,
    kuartal           SMALLINT NOT NULL,
    hari_dalam_minggu SMALLINT NOT NULL,         -- 0=Senin .. 6=Minggu
    hari_dalam_tahun  SMALLINT NOT NULL,
    akhir_pekan       BOOLEAN NOT NULL,
    musim             TEXT NOT NULL              -- Hujan | Pancaroba | Kemarau
);

CREATE TABLE IF NOT EXISTS dim_kategori_bmkg (
    kategori_id           SMALLINT PRIMARY KEY,
    kode_kategori         TEXT UNIQUE NOT NULL,
    nama_kategori         TEXT NOT NULL,
    batas_bawah           DOUBLE PRECISION NOT NULL,
    batas_atas            DOUBLE PRECISION,      -- NULL = tak terbatas (> 250.4)
    warna_hex             TEXT NOT NULL,
    is_alert              BOOLEAN NOT NULL DEFAULT FALSE,
    rekomendasi_kesehatan TEXT NOT NULL
);

INSERT INTO dim_kategori_bmkg (
    kategori_id, kode_kategori, nama_kategori, batas_bawah, batas_atas, warna_hex, is_alert, rekomendasi_kesehatan
) VALUES
    (0, 'baik', 'Baik', 0.0, 15.5, '#10B981', FALSE, 'Aktivitas luar ruangan aman dilakukan; tidak diperlukan perlindungan khusus.'),
    (1, 'sedang', 'Sedang', 15.6, 55.4, '#F59E0B', FALSE, 'Kelompok sensitif (anak, lansia, penderita asma) sebaiknya kurangi aktivitas berat di luar ruangan.'),
    (2, 'tidak_sehat', 'Tidak Sehat', 55.5, 150.4, '#EF4444', TRUE, 'Gunakan masker N95/KN95 di luar ruangan; siswa TK/SD dan kelompok rentan batasi aktivitas fisik luar ruang.'),
    (3, 'sangat_tidak_sehat', 'Sangat Tidak Sehat', 150.5, 250.4, '#8B5CF6', TRUE, 'Hindari aktivitas luar ruangan; nyalakan penyaring udara dalam ruang dan siapkan obat asma rutin.'),
    (4, 'berbahaya', 'Berbahaya', 250.5, NULL, '#7F1D1D', TRUE, 'Kondisi darurat polusi udara; seluruh warga tetap di dalam ruangan dengan ventilasi tertutup.')
ON CONFLICT (kategori_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS dim_model (
    model_id      SERIAL PRIMARY KEY,
    nama_model    TEXT NOT NULL,
    jenis_model   TEXT NOT NULL CHECK (jenis_model IN ('regresi', 'klasifikasi')),
    horizon_hari  SMALLINT NOT NULL CHECK (horizon_hari IN (1, 2)),
    versi         TEXT NOT NULL,
    metrics_json  JSONB,
    trained_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (nama_model, horizon_hari, versi)
);

CREATE TABLE IF NOT EXISTS dim_telegram_subscriber (
    chat_id       BIGINT PRIMARY KEY,
    username      TEXT,
    first_name    TEXT,
    wilayah_id    INT NOT NULL REFERENCES dim_wilayah(wilayah_id),
    latitude      DOUBLE PRECISION NOT NULL,
    longitude     DOUBLE PRECISION NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- FACT TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS fact_observasi_harian (
    observasi_id         BIGSERIAL PRIMARY KEY,
    wilayah_id           INT NOT NULL REFERENCES dim_wilayah(wilayah_id),
    waktu_id             INT NOT NULL REFERENCES dim_waktu(waktu_id),
    kategori_id          SMALLINT REFERENCES dim_kategori_bmkg(kategori_id),
    pm2_5                DOUBLE PRECISION NOT NULL,
    pm10                 DOUBLE PRECISION,
    carbon_monoxide      DOUBLE PRECISION,
    nitrogen_dioxide     DOUBLE PRECISION,
    sulphur_dioxide      DOUBLE PRECISION,
    ozone                DOUBLE PRECISION,
    temperature_2m       DOUBLE PRECISION,
    relative_humidity_2m DOUBLE PRECISION,
    precipitation        DOUBLE PRECISION,
    wind_speed_10m       DOUBLE PRECISION,
    wind_direction_10m   DOUBLE PRECISION,
    surface_pressure     DOUBLE PRECISION,
    cloud_cover          DOUBLE PRECISION,
    sumber_data          TEXT NOT NULL DEFAULT 'open-meteo',
    ingested_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (wilayah_id, waktu_id)
);

CREATE TABLE IF NOT EXISTS fact_prediksi_pm25 (
    prediksi_id       BIGSERIAL PRIMARY KEY,
    wilayah_id        INT NOT NULL REFERENCES dim_wilayah(wilayah_id),
    waktu_input_id    INT NOT NULL REFERENCES dim_waktu(waktu_id),
    waktu_target_id   INT NOT NULL REFERENCES dim_waktu(waktu_id),
    horizon_hari      SMALLINT NOT NULL CHECK (horizon_hari IN (1, 2)),
    model_reg_id      INT REFERENCES dim_model(model_id),
    model_cls_id      INT REFERENCES dim_model(model_id),
    kategori_pred_id  SMALLINT REFERENCES dim_kategori_bmkg(kategori_id), -- hasil mapping angka regresi
    pm25_prediksi     DOUBLE PRECISION,
    kategori_cls_id   SMALLINT REFERENCES dim_kategori_bmkg(kategori_id), -- hasil classifier langsung
    proba_json        JSONB,
    pm25_aktual       DOUBLE PRECISION,
    selisih_error     DOUBLE PRECISION,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (wilayah_id, waktu_target_id, horizon_hari)
);

CREATE TABLE IF NOT EXISTS fact_notifikasi_telegram (
    notif_id             BIGSERIAL PRIMARY KEY,
    waktu_id             INT NOT NULL REFERENCES dim_waktu(waktu_id),
    tipe_pesan           TEXT NOT NULL CHECK (tipe_pesan IN ('ringkasan', 'alert')),
    jumlah_wilayah_alert INT NOT NULL DEFAULT 0,
    daftar_wilayah_json  JSONB,
    status_kirim         TEXT NOT NULL CHECK (status_kirim IN ('sukses', 'gagal')),
    error_msg            TEXT,
    sent_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotensi: satu log per (tanggal data, tipe pesan)
CREATE UNIQUE INDEX IF NOT EXISTS uq_fact_notif_waktu_tipe
ON fact_notifikasi_telegram (waktu_id, tipe_pesan);

-- ============================================================
-- VECTOR STORE (Hybrid RAG Chatbot)
-- ============================================================

-- ponytail: VECTOR(768) untuk Gemini text-embedding-004; ubah ke 1536 jika pakai OpenAI text-embedding-3-small
CREATE TABLE IF NOT EXISTS rag_documents (
    doc_id        SERIAL PRIMARY KEY,
    sumber        TEXT NOT NULL,
    judul         TEXT NOT NULL,
    konten        TEXT NOT NULL,
    metadata_json JSONB,
    embedding     VECTOR(768),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_obs_waktu_wilayah
    ON fact_observasi_harian (waktu_id DESC, wilayah_id);

CREATE INDEX IF NOT EXISTS idx_pred_target_horizon_wilayah
    ON fact_prediksi_pm25 (waktu_target_id DESC, horizon_hari, wilayah_id);

CREATE INDEX IF NOT EXISTS idx_pred_wilayah_target
    ON fact_prediksi_pm25 (wilayah_id, waktu_target_id DESC);

CREATE INDEX IF NOT EXISTS idx_rag_embedding_cosine
    ON rag_documents USING hnsw (embedding vector_cosine_ops);
