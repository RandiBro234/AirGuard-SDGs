import { useEffect, useState } from 'react';

export const API_BASE: string =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export const CHAT_ENABLED: boolean =
  String(import.meta.env.VITE_CHAT_ENABLED ?? 'false').toLowerCase() === 'true';

export const ALERT_THRESHOLD = 55.4;
export const WASPADA_THRESHOLD = 15.5;

export type HorizonKey = 'd0' | 'd1' | 'd2';

export type KategoriName = 'Baik' | 'Sedang' | 'Tidak Sehat';

export interface KategoriStyle {
  nama: KategoriName;
  fill: string;
  chipText: string;
  chipBg: string;
  rangeLabel: string;
  rekomendasiDefault: string;
}

/* UI ringkas 3 tingkat (hijau/kuning/merah); backend tetap 5 ambang BMKG/ISPU. */
export const BMKG_CATEGORIES: readonly KategoriStyle[] = [
  {
    nama: 'Baik',
    fill: '#3aa873',
    chipText: '#1c6b46',
    chipBg: 'rgba(58, 168, 115, 0.14)',
    rangeLabel: '0 – 15,5 µg/m³',
    rekomendasiDefault:
      'Aktivitas luar ruangan dapat dilakukan normal; pemantauan berkala tetap disarankan.',
  },
  {
    nama: 'Sedang',
    fill: '#e8a52f',
    chipText: '#7a4f06',
    chipBg: 'rgba(232, 165, 47, 0.16)',
    rangeLabel: '15,6 – 55,4 µg/m³',
    rekomendasiDefault:
      'Kelompok sensitif (anak, lansia, penderita gangguan pernapasan) sebaiknya mengurangi aktivitas berat di luar ruangan.',
  },
  {
    nama: 'Tidak Sehat',
    fill: '#d24c3b',
    chipText: '#9a2c1f',
    chipBg: 'rgba(210, 76, 59, 0.14)',
    rangeLabel: '> 55,4 µg/m³',
    rekomendasiDefault:
      'Gunakan masker filtrasi partikulat (N95/KN95) saat beraktivitas di luar dan batasi olahraga luar ruang.',
  },
] as const;

export const NO_DATA_FILL = '#d7dedb';

const CATEGORY_MAP = new Map<string, KategoriStyle>(
  BMKG_CATEGORIES.map((c) => [c.nama.toLowerCase(), c])
);

/* Petakan nama 5 tingkat BMKG dari API ke 3 tingkat UI. */
export function ringkasKategori(nama: string | null | undefined): KategoriName | null {
  const key = (nama || '').trim().toLowerCase();
  if (!key) return null;
  if (key === 'baik') return 'Baik';
  if (key === 'sedang') return 'Sedang';
  if (key === 'tidak sehat' || key === 'tidak_sehat') return 'Tidak Sehat';
  if (
    key === 'sangat tidak sehat' ||
    key === 'sangat_tidak_sehat' ||
    key === 'berbahaya'
  ) {
    return 'Tidak Sehat';
  }
  return null;
}

export function kategoriFromValue(value: number | null | undefined): KategoriName | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  if (value <= 15.5) return 'Baik';
  if (value <= 55.4) return 'Sedang';
  return 'Tidak Sehat';
}

export function getKategoriStyle(
  nama: string | null | undefined,
  fallbackValue?: number | null
): KategoriStyle | null {
  const mapped = ringkasKategori(nama);
  if (mapped) return CATEGORY_MAP.get(mapped.toLowerCase())!;
  const derived = kategoriFromValue(fallbackValue);
  return derived ? CATEGORY_MAP.get(derived.toLowerCase()) ?? null : null;
}

export function normalizeKode(kode: string | number | null | undefined): string {
  if (kode === null || kode === undefined) return '';
  const raw = String(kode).trim();
  const parts = raw.split('.');
  if (parts.length === 2 && parts[1].length === 1) {
    return `${parts[0]}.${parts[1]}0`;
  }
  return raw;
}

const BULAN_PENDEK = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const BULAN_PANJANG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function parseIsoParts(iso: string | null | undefined): [number, number, number] | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function addDaysIso(iso: string | null | undefined, days: number): string {
  const p = parseIsoParts(iso);
  if (!p) return '';
  const ms = Date.UTC(p[0], p[1] - 1, p[2]) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function formatTanggalPendek(iso: string | null | undefined): string {
  const p = parseIsoParts(iso);
  if (!p) return '—';
  const [y, m, d] = p;
  return `${d} ${BULAN_PENDEK[m - 1] ?? ''} ${y}`;
}

export function formatTanggalPanjang(iso: string | null | undefined): string {
  const p = parseIsoParts(iso);
  if (!p) return '—';
  const [y, m, d] = p;
  return `${d} ${BULAN_PANJANG[m - 1] ?? ''} ${y}`;
}

export function formatSumbuTanggal(iso: string | null | undefined): string {
  const p = parseIsoParts(iso);
  if (!p) return '';
  const [, m, d] = p;
  return `${d} ${BULAN_PENDEK[m - 1] ?? ''}`;
}

export function getTodayWibIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

export function isDataStale(tanggalH1: string | null | undefined): boolean {
  if (!tanggalH1) return false;
  return tanggalH1 < getTodayWibIso();
}

export function getStaleDaysCount(tanggalObservasi: string | null | undefined): number {
  const obsParts = parseIsoParts(tanggalObservasi);
  const todayParts = parseIsoParts(getTodayWibIso());
  if (!obsParts || !todayParts) return 0;
  const obsMs = Date.UTC(obsParts[0], obsParts[1] - 1, obsParts[2]);
  const todayMs = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  return Math.max(0, Math.round((todayMs - obsMs) / 86_400_000));
}

const CATEGORY_BOUNDS: Record<KategoriName, [number, number]> = {
  Baik: [0, 15.5],
  Sedang: [15.5, 55.4],
  'Tidak Sehat': [55.4, 150.4],
};

export function getCategoryFill(
  nama: string | null | undefined,
  value: number | null | undefined
): { fill: string; opacity: number } {
  const st = getKategoriStyle(nama, value);
  if (!st) return { fill: NO_DATA_FILL, opacity: 0.75 };
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { fill: st.fill, opacity: 0.78 };
  }
  const [lo, hi] = CATEGORY_BOUNDS[st.nama];
  const t = Math.max(0, Math.min(1, (value - lo) / Math.max(1, hi - lo)));
  const opacity = Number((0.55 + t * 0.4).toFixed(3));
  return { fill: st.fill, opacity };
}

export function formatPm25(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatInt(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return Math.round(val).toLocaleString('id-ID');
}

export function formatDecimal(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(ratio: number | null | undefined, decimals = 1): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `${(ratio * 100).toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatSigned(val: number | null | undefined, decimals = 1, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  const abs = Math.abs(val).toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${abs}${suffix}`;
}

export function formatJutaPenduduk(total: number | null | undefined): string {
  if (!total || Number.isNaN(total)) return '159,3 jt';
  const jt = total / 1_000_000;
  return `${jt.toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} jt`;
}

/* ---------- API Schemas ---------- */

export interface HealthOut {
  status: string;
  database: string;
}

export interface KategoriItem {
  kategori_id: number;
  kode_kategori: string;
  nama_kategori: string;
  batas_bawah: number;
  batas_atas: number | null;
  warna_hex: string;
  is_alert: boolean;
  rekomendasi_kesehatan: string;
}

export interface ModelInfo {
  model_id: number;
  nama_model: string;
  jenis_model: string;
  horizon_hari: number;
  versi: string;
  metrics_json?: Record<string, unknown> | null;
}

export interface EwsRow {
  kode_kabkota: string;
  nama_kabkota: string;
  provinsi: string;
  tipe?: string | null;
  latitude: number;
  longitude: number;
  penduduk?: number | null;
  zona_klaster?: string | null;
  pm25_hari_ini: number;
  kategori_hari_ini: string;
  warna_hari_ini?: string;
  wind_speed_10m?: number | null;
  pm25_h1: number | null;
  kategori_h1: string | null;
  warna_h1?: string | null;
  kategori_cls_h1?: string | null;
  proba_h1?: Record<string, number> | null;
  pm25_h2: number | null;
  kategori_h2: string | null;
  warna_h2?: string | null;
  kategori_cls_h2?: string | null;
  proba_h2?: Record<string, number> | null;
  rekomendasi_h1?: string | null;
  rekomendasi_h2?: string | null;
}

export interface OverviewOut {
  total_wilayah: number;
  total_penduduk: number;
  tanggal_awal: string;
  tanggal_akhir: string;
  tanggal_h1: string | null;
  tanggal_h2: string | null;
  total_hari: number;
  total_observasi: number;
  distribusi_hari_ini: Record<string, number>;
  distribusi_h1: Record<string, number>;
  distribusi_h2: Record<string, number>;
  top_h1: EwsRow[];
  kategori_bmkg: KategoriItem[];
  models: ModelInfo[];
}

export interface EwsSummaryOut {
  tanggal_observasi: string;
  tanggal_h1: string | null;
  tanggal_h2: string | null;
  provinsi_list: string[];
  distribusi_hari_ini: Record<string, number>;
  distribusi_h1: Record<string, number>;
  distribusi_h2: Record<string, number>;
  items: EwsRow[];
}

export interface TrendPoint {
  tanggal: string;
  pm25_aktual: number | null;
  pm25_pred_h1: number | null;
  pm25_pred_h2: number | null;
  pm25_ma7: number | null;
  kategori_aktual: string | null;
}

export interface WilayahDetailOut {
  ringkasan: EwsRow;
  tanggal_observasi: string;
  tanggal_h1: string | null;
  tanggal_h2: string | null;
  batas_waspada: number;
  batas_bahaya: number;
  riwayat_harian: TrendPoint[];
}

export interface TrenLinePoint {
  tanggal: string;
  aktual: number | null;
  pred_h1: number | null;
  pred_h2: number | null;
  band_bawah_h1: number | null;
  band_atas_h1: number | null;
  band_bawah_h2: number | null;
  band_atas_h2: number | null;
  kategori_aktual: string | null;
  kategori_h1: string | null;
  kategori_h2: string | null;
  musim: string | null;
  is_alert: boolean;
}

export interface TrenLineOut {
  kode_kabkota: string | null;
  nama_wilayah: string;
  provinsi: string | null;
  agregasi: string;
  batas_waspada: number;
  batas_bahaya: number;
  tanggal_observasi: string | null;
  titik: TrenLinePoint[];
}

export interface ProyeksiPoint {
  tanggal: string;
  aktual: number | null;
  proyeksi: number | null;
  batas_bawah: number | null;
  batas_atas: number | null;
  musim: string | null;
}

export interface KalenderRisikoCell {
  tahun: number;
  bulan: number;
  nama_bulan: string;
  rata_rata: number | null;
  jumlah_hari: number;
}

export interface KlimatologiBulan {
  bulan: number;
  nama_bulan: string;
  rata_rata: number;
  std: number;
}

export interface ProyeksiOut {
  provinsi: string | null;
  kode_kabkota: string | null;
  tanggal_awal_histori: string | null;
  tanggal_akhir_histori: string | null;
  batas_waspada: number;
  batas_bahaya: number;
  seri_harian: ProyeksiPoint[];
  kalender_risiko: KalenderRisikoCell[];
  klimatologi_bulanan: KlimatologiBulan[];
  rekomendasi: string[];
}

export interface RegresiMetrik {
  horizon_hari: number;
  jumlah_sampel: number;
  mae: number | null;
  rmse: number | null;
  r2: number | null;
  bias: number | null;
  persistence_mae: number | null;
  skill_vs_persistence: number | null;
  akurasi_kategori: number | null;
  macro_f1: number | null;
  labels: string[];
  confusion_matrix: number[][];
}

export interface GalatProvinsi {
  provinsi: string;
  horizon_hari: number;
  jumlah_sampel: number;
  mae: number;
  rmse: number;
  bias: number;
}

export interface FeatureImportanceItem {
  fitur: string;
  importance: number;
}

export interface KorelasiItem {
  variabel: string;
  korelasi: number | null;
  jenis: string;
}

export interface EpisodePolusi {
  kode_kabkota: string;
  nama_kabkota: string;
  provinsi: string;
  mulai: string;
  selesai: string;
  durasi_hari: number;
  puncak_pm25: number;
  rata_rata_pm25: number;
}

export interface AnalitikOut {
  provinsi: string | null;
  kode_kabkota: string | null;
  metrik: RegresiMetrik[];
  galat_provinsi: GalatProvinsi[];
  feature_importance: FeatureImportanceItem[];
  korelasi: KorelasiItem[];
  episode_polusi: EpisodePolusi[];
}

export async function fetchApi<T>(path: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/* ---------- Horizon Accessors ---------- */

export function getRowValue(row: EwsRow, horizon: HorizonKey): number | null {
  if (horizon === 'd0') return row.pm25_hari_ini;
  if (horizon === 'd1') return row.pm25_h1;
  return row.pm25_h2;
}

export function getRowKategori(row: EwsRow, horizon: HorizonKey): string {
  const raw =
    horizon === 'd0'
      ? row.kategori_hari_ini
      : horizon === 'd1'
      ? row.kategori_h1 || kategoriFromValue(row.pm25_h1)
      : row.kategori_h2 || kategoriFromValue(row.pm25_h2);
  return ringkasKategori(raw) ?? 'Sedang';
}

function ringkasDistribusi(raw: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { Baik: 0, Sedang: 0, 'Tidak Sehat': 0 };
  for (const [k, v] of Object.entries(raw || {})) {
    const mapped = ringkasKategori(k);
    if (mapped) out[mapped] = (out[mapped] ?? 0) + (Number(v) || 0);
  }
  return out;
}

export function getDistribusi(
  source: {
    distribusi_hari_ini: Record<string, number>;
    distribusi_h1: Record<string, number>;
    distribusi_h2: Record<string, number>;
  },
  horizon: HorizonKey
): Record<string, number> {
  const raw =
    horizon === 'd0'
      ? source.distribusi_hari_ini
      : horizon === 'd1'
      ? source.distribusi_h1
      : source.distribusi_h2;
  return ringkasDistribusi(raw);
}

/* Remap confusion matrix 5x5 dari API menjadi 3x3; hitung ulang akurasi & macro F1. */
export function ringkasConfusion(m: RegresiMetrik): {
  labels: KategoriName[];
  matrix: number[][];
  akurasi: number | null;
  macroF1: number | null;
} {
  const targets = BMKG_CATEGORIES.map((c) => c.nama);
  const srcLabels = m.labels ?? [];
  const idx = new Map<string, number>();
  srcLabels.forEach((lbl) => {
    const mapped = ringkasKategori(lbl);
    if (mapped && !idx.has(mapped)) idx.set(mapped, targets.indexOf(mapped));
  });
  const matrix = targets.map(() => targets.map(() => 0));
  (m.confusion_matrix ?? []).forEach((rowVals, ri) => {
    const rTarget = idx.get(ringkasKategori(srcLabels[ri]) ?? '');
    if (rTarget === undefined) return;
    rowVals.forEach((cell, ci) => {
      const cTarget = idx.get(ringkasKategori(srcLabels[ci]) ?? '');
      if (cTarget === undefined) return;
      matrix[rTarget][cTarget] += Number(cell) || 0;
    });
  });
  const total = matrix.reduce((s, r) => s + r.reduce((a, b) => a + b, 0), 0);
  const trace = matrix.reduce((s, r, i) => s + r[i], 0);
  const f1s: number[] = [];
  targets.forEach((_, i) => {
    const tp = matrix[i][i];
    const rowSum = matrix[i].reduce((a, b) => a + b, 0);
    const colSum = matrix.reduce((s, r) => s + r[i], 0);
    const denom = rowSum + colSum;
    f1s.push(denom > 0 ? (2 * tp) / denom : 0);
  });
  return {
    labels: targets,
    matrix,
    akurasi: total > 0 ? trace / total : null,
    macroF1: f1s.length ? f1s.reduce((a, b) => a + b, 0) / f1s.length : null,
  };
}

/* ---------- Fallback Preview Data (Landing Only) ---------- */

const PREVIEW_ROWS: EwsRow[] = [
  {
    kode_kabkota: '32.16',
    nama_kabkota: 'Kabupaten Bekasi',
    provinsi: 'Jawa Barat',
    latitude: -6.265,
    longitude: 107.145,
    penduduk: 3250000,
    zona_klaster: 'padat-industri',
    pm25_hari_ini: 68.4,
    kategori_hari_ini: 'Tidak Sehat',
    wind_speed_10m: 3.1,
    pm25_h1: 71.2,
    kategori_h1: 'Tidak Sehat',
    pm25_h2: 64.5,
    kategori_h2: 'Tidak Sehat',
    rekomendasi_h1:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
    rekomendasi_h2:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
  },
  {
    kode_kabkota: '32.15',
    nama_kabkota: 'Kabupaten Karawang',
    provinsi: 'Jawa Barat',
    latitude: -6.322,
    longitude: 107.337,
    penduduk: 2520000,
    zona_klaster: 'padat-industri',
    pm25_hari_ini: 65.9,
    kategori_hari_ini: 'Tidak Sehat',
    wind_speed_10m: 3.4,
    pm25_h1: 68.4,
    kategori_h1: 'Tidak Sehat',
    pm25_h2: 61.8,
    kategori_h2: 'Tidak Sehat',
    rekomendasi_h1:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
    rekomendasi_h2:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
  },
  {
    kode_kabkota: '33.19',
    nama_kabkota: 'Kabupaten Kudus',
    provinsi: 'Jawa Tengah',
    latitude: -6.805,
    longitude: 110.842,
    penduduk: 877821,
    zona_klaster: 'sedang-musiman',
    pm25_hari_ini: 60.5,
    kategori_hari_ini: 'Tidak Sehat',
    wind_speed_10m: 4.2,
    pm25_h1: 63.1,
    kategori_h1: 'Tidak Sehat',
    pm25_h2: 57.4,
    kategori_h2: 'Tidak Sehat',
    rekomendasi_h1:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
    rekomendasi_h2:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
  },
  {
    kode_kabkota: '32.01',
    nama_kabkota: 'Kabupaten Bogor',
    provinsi: 'Jawa Barat',
    latitude: -6.597,
    longitude: 106.806,
    penduduk: 5620000,
    zona_klaster: 'urban-tinggi',
    pm25_hari_ini: 58.9,
    kategori_hari_ini: 'Tidak Sehat',
    wind_speed_10m: 2.9,
    pm25_h1: 62.8,
    kategori_h1: 'Tidak Sehat',
    pm25_h2: 54.6,
    kategori_h2: 'Sedang',
    rekomendasi_h1:
      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.',
    rekomendasi_h2:
      'Kelompok sensitif sebaiknya kurangi aktivitas berat di luar ruangan.',
  },
  {
    kode_kabkota: '31.73',
    nama_kabkota: 'Kota Jakarta Barat',
    provinsi: 'DKI Jakarta',
    latitude: -6.167,
    longitude: 106.763,
    penduduk: 2430000,
    zona_klaster: 'urban-tinggi',
    pm25_hari_ini: 53.2,
    kategori_hari_ini: 'Sedang',
    wind_speed_10m: 4.6,
    pm25_h1: 54.8,
    kategori_h1: 'Sedang',
    pm25_h2: 49.5,
    kategori_h2: 'Sedang',
  },
  {
    kode_kabkota: '35.78',
    nama_kabkota: 'Kota Surabaya',
    provinsi: 'Jawa Timur',
    latitude: -7.257,
    longitude: 112.752,
    penduduk: 2920000,
    zona_klaster: 'pesisir-urban',
    pm25_hari_ini: 39.4,
    kategori_hari_ini: 'Sedang',
    wind_speed_10m: 6.1,
    pm25_h1: 41.2,
    kategori_h1: 'Sedang',
    pm25_h2: 38.7,
    kategori_h2: 'Sedang',
  },
  {
    kode_kabkota: '34.71',
    nama_kabkota: 'Kota Yogyakarta',
    provinsi: 'DI Yogyakarta',
    latitude: -7.795,
    longitude: 110.369,
    penduduk: 415000,
    zona_klaster: 'sedang-musiman',
    pm25_hari_ini: 27.6,
    kategori_hari_ini: 'Sedang',
    wind_speed_10m: 5.0,
    pm25_h1: 29.1,
    kategori_h1: 'Sedang',
    pm25_h2: 26.8,
    kategori_h2: 'Sedang',
  },
  {
    kode_kabkota: '36.71',
    nama_kabkota: 'Kota Tangerang',
    provinsi: 'Banten',
    latitude: -6.178,
    longitude: 106.631,
    penduduk: 1930000,
    zona_klaster: 'urban-tinggi',
    pm25_hari_ini: 51.8,
    kategori_hari_ini: 'Sedang',
    wind_speed_10m: 4.1,
    pm25_h1: 56.2,
    kategori_h1: 'Tidak Sehat',
    pm25_h2: 50.4,
    kategori_h2: 'Sedang',
  },
];

export const FALLBACK_OVERVIEW: OverviewOut = {
  total_wilayah: 119,
  total_penduduk: 159300000,
  tanggal_awal: '2022-08-04',
  tanggal_akhir: '2026-12-16',
  tanggal_h1: '2026-12-17',
  tanggal_h2: '2026-12-18',
  total_hari: 1596,
  total_observasi: 189924,
  distribusi_hari_ini: { Baik: 14, Sedang: 77, 'Tidak Sehat': 28, 'Sangat Tidak Sehat': 0, Berbahaya: 0 },
  distribusi_h1: { Baik: 10, Sedang: 75, 'Tidak Sehat': 34, 'Sangat Tidak Sehat': 0, Berbahaya: 0 },
  distribusi_h2: { Baik: 12, Sedang: 81, 'Tidak Sehat': 26, 'Sangat Tidak Sehat': 0, Berbahaya: 0 },
  top_h1: PREVIEW_ROWS.slice(0, 4),
  kategori_bmkg: [],
  models: [],
};

export const FALLBACK_EWS: EwsSummaryOut = {
  tanggal_observasi: '2026-12-16',
  tanggal_h1: '2026-12-17',
  tanggal_h2: '2026-12-18',
  provinsi_list: ['Banten', 'DI Yogyakarta', 'DKI Jakarta', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur'],
  distribusi_hari_ini: FALLBACK_OVERVIEW.distribusi_hari_ini,
  distribusi_h1: FALLBACK_OVERVIEW.distribusi_h1,
  distribusi_h2: FALLBACK_OVERVIEW.distribusi_h2,
  items: PREVIEW_ROWS,
};

export interface LandingDataState {
  loading: boolean;
  isFallback: boolean;
  overview: OverviewOut;
  ews: EwsSummaryOut;
}

export function useLandingData(): LandingDataState {
  const [state, setState] = useState<LandingDataState>({
    loading: true,
    isFallback: false,
    overview: FALLBACK_OVERVIEW,
    ews: FALLBACK_EWS,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchApi<OverviewOut>('/api/overview'),
      fetchApi<EwsSummaryOut>('/api/ews?horizon=1'),
    ])
      .then(([overview, ews]) => {
        if (!active) return;
        setState({
          loading: false,
          isFallback: false,
          overview,
          ews,
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          loading: false,
          isFallback: true,
          overview: FALLBACK_OVERVIEW,
          ews: FALLBACK_EWS,
        });
      });

    return () => {
      active = false;
    };
  }, []);

  return state;
}
