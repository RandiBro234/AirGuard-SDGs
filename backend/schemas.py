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


class WilayahDetailOut(BaseModel):
    ringkasan: EwsRow
    tanggal_observasi: date
    tanggal_h1: date | None = None
    tanggal_h2: date | None = None
    riwayat_30h: list[TrendPoint]
