from datetime import date
from typing import Any

from pydantic import BaseModel


class HealthOut(BaseModel):
    status: str
    database: str


class KategoriItem(BaseModel):
    kategori_id: int
    kode_kategori: str
    nama_kategori: str
    batas_bawah: float
    batas_atas: float | None
    warna_hex: str
    is_alert: bool
    rekomendasi_kesehatan: str


class ModelInfo(BaseModel):
    model_id: int
    nama_model: str
    jenis_model: str
    horizon_hari: int
    versi: str
    metrics_json: dict[str, Any] | None = None


class EwsRow(BaseModel):
    kode_kabkota: str
    nama_kabkota: str
    provinsi: str
    tipe: str | None = None
    latitude: float
    longitude: float
    penduduk: int | None = None
    zona_klaster: str | None = None
    pm25_hari_ini: float
    kategori_hari_ini: str
    warna_hari_ini: str
    wind_speed_10m: float | None = None
    pm25_h1: float | None = None
    kategori_h1: str | None = None
    warna_h1: str | None = None
    kategori_cls_h1: str | None = None
    proba_h1: dict[str, float] | None = None
    pm25_h2: float | None = None
    kategori_h2: str | None = None
    warna_h2: str | None = None
    kategori_cls_h2: str | None = None
    proba_h2: dict[str, float] | None = None
    rekomendasi_h1: str | None = None
    rekomendasi_h2: str | None = None


class OverviewOut(BaseModel):
    total_wilayah: int
    total_penduduk: int
    tanggal_awal: date
    tanggal_akhir: date
    tanggal_h1: date | None = None
    tanggal_h2: date | None = None
    total_hari: int
    total_observasi: int
    distribusi_hari_ini: dict[str, int]
    distribusi_h1: dict[str, int]
    distribusi_h2: dict[str, int]
    top_h1: list[EwsRow]
    kategori_bmkg: list[KategoriItem]
    models: list[ModelInfo]


class EwsSummaryOut(BaseModel):
    tanggal_observasi: date
    tanggal_h1: date | None = None
    tanggal_h2: date | None = None
    provinsi_list: list[str]
    distribusi_hari_ini: dict[str, int]
    distribusi_h1: dict[str, int]
    distribusi_h2: dict[str, int]
    items: list[EwsRow]


class TrendPoint(BaseModel):
    tanggal: date
    pm25_aktual: float | None = None
    pm25_pred_h1: float | None = None
    pm25_pred_h2: float | None = None
    pm25_ma7: float | None = None
    kategori_aktual: str | None = None


class WilayahDetailOut(BaseModel):
    ringkasan: EwsRow
    tanggal_observasi: date
    tanggal_h1: date | None = None
    tanggal_h2: date | None = None
    batas_waspada: float = 15.5
    batas_bahaya: float = 55.4
    riwayat_harian: list[TrendPoint]


class ProyeksiPoint(BaseModel):
    tanggal: date
    aktual: float | None = None
    proyeksi: float | None = None
    batas_bawah: float | None = None
    batas_atas: float | None = None
    musim: str | None = None


class KalenderRisikoCell(BaseModel):
    tahun: int
    bulan: int
    nama_bulan: str
    rata_rata: float | None = None
    jumlah_hari: int = 0


class ProyeksiOut(BaseModel):
    provinsi: str | None = None
    kode_kabkota: str | None = None
    tanggal_awal_histori: date | None = None
    tanggal_akhir_histori: date | None = None
    batas_waspada: float = 15.5
    batas_bahaya: float = 55.4
    seri_harian: list[ProyeksiPoint]
    kalender_risiko: list[KalenderRisikoCell]
    klimatologi_bulanan: list[dict[str, Any]]
    rekomendasi: list[str]


class RegresiMetrik(BaseModel):
    horizon_hari: int
    jumlah_sampel: int
    mae: float | None = None
    rmse: float | None = None
    r2: float | None = None
    bias: float | None = None
    persistence_mae: float | None = None
    skill_vs_persistence: float | None = None
    akurasi_kategori: float | None = None
    macro_f1: float | None = None
    labels: list[str]
    confusion_matrix: list[list[int]]


class TrenAktualPrediksiPoint(BaseModel):
    tanggal: date
    pm25_aktual: float | None = None
    pm25_pred_h1: float | None = None
    pm25_pred_h2: float | None = None


class GalatBulanan(BaseModel):
    tahun: int
    bulan: int
    horizon_hari: int
    jumlah_sampel: int
    mae: float
    rmse: float
    bias: float


class GalatProvinsi(BaseModel):
    provinsi: str
    horizon_hari: int
    jumlah_sampel: int
    mae: float
    rmse: float
    bias: float


class KorelasiItem(BaseModel):
    variabel: str
    korelasi: float | None = None
    jenis: str


class EpisodePolusi(BaseModel):
    kode_kabkota: str
    nama_kabkota: str
    provinsi: str
    mulai: date
    selesai: date
    durasi_hari: int
    puncak_pm25: float
    rata_rata_pm25: float


class TrenLinePoint(BaseModel):
    tanggal: date
    aktual: float | None = None
    pred_h1: float | None = None
    pred_h2: float | None = None
    band_bawah_h1: float | None = None
    band_atas_h1: float | None = None
    band_bawah_h2: float | None = None
    band_atas_h2: float | None = None
    kategori_aktual: str | None = None
    kategori_h1: str | None = None
    kategori_h2: str | None = None
    musim: str | None = None
    is_alert: bool = False


class TrenLineOut(BaseModel):
    kode_kabkota: str | None = None
    nama_wilayah: str
    provinsi: str | None = None
    agregasi: str
    batas_waspada: float = 15.5
    batas_bahaya: float = 55.4
    tanggal_observasi: date | None = None
    titik: list[TrenLinePoint]


class AnalitikOut(BaseModel):
    provinsi: str | None = None
    kode_kabkota: str | None = None
    metrik: list[RegresiMetrik]
    tren_aktual_vs_prediksi: list[TrenAktualPrediksiPoint]
    galat_bulanan: list[GalatBulanan]
    galat_provinsi: list[GalatProvinsi]
    feature_importance: list[dict[str, Any]]
    korelasi: list[KorelasiItem]
    episode_polusi: list[EpisodePolusi]
