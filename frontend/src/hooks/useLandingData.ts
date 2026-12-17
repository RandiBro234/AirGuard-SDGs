import { useEffect, useState } from 'react';

export type KategoriBmkg = {
  kategori_id: number;
  kode_kategori: string;
  nama_kategori: string;
  batas_bawah: number;
  batas_atas: number | null;
  warna_hex: string;
  is_alert: boolean;
  rekomendasi_kesehatan: string;
};

export type EwsItem = {
  kode_kabkota: string;
  nama_kabkota: string;
  provinsi: string;
  latitude: number;
  longitude: number;
  pm25_hari_ini: number;
  kategori_hari_ini: string;
  warna_hari_ini: string;
  wind_speed_10m?: number | null;
  pm25_h1: number | null;
  kategori_h1: string | null;
  warna_h1: string | null;
  pm25_h2: number | null;
  kategori_h2: string | null;
  warna_h2: string | null;
  rekomendasi_h1?: string | null;
  rekomendasi_h2?: string | null;
};

export type Overview = {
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
  top_h1: EwsItem[];
  kategori_bmkg: KategoriBmkg[];
  models: {
    model_id: number;
    nama_model: string;
    jenis_model: string;
    horizon_hari: number;
    versi: string;
    metrics_json?: Record<string, unknown> | null;
  }[];
};

export type EwsSummary = {
  tanggal_observasi: string;
  tanggal_h1: string | null;
  tanggal_h2: string | null;
  provinsi_list: string[];
  distribusi_hari_ini: Record<string, number>;
  distribusi_h1: Record<string, number>;
  distribusi_h2: Record<string, number>;
  items: EwsItem[];
};

export type TrenPoint = {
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
};

export type Tren = {
  kode_kabkota: string | null;
  nama_wilayah: string;
  provinsi: string | null;
  agregasi: string;
  batas_waspada: number;
  batas_bahaya: number;
  tanggal_observasi: string | null;
  titik: TrenPoint[];
};

export type LandingData = {
  loading: boolean;
  isLive: boolean;
  overview: Overview;
  ews: EwsSummary | null;
  tren: Tren;
};

const FALLBACK_TOP: EwsItem[] = [
  {
    kode_kabkota: '33.19',
    nama_kabkota: 'Kabupaten Kudus',
    provinsi: 'Jawa Tengah',
    latitude: -6.805652,
    longitude: 110.842195,
    pm25_hari_ini: 41.2,
    kategori_hari_ini: 'Sedang',
    warna_hari_ini: '#F5A623',
    pm25_h1: 74.0,
    kategori_h1: 'Tidak Sehat',
    warna_h1: '#F5A623',
    pm25_h2: 68.4,
    kategori_h2: 'Tidak Sehat',
    warna_h2: '#F5A623',
  },
  {
    kode_kabkota: '33.21',
    nama_kabkota: 'Kabupaten Demak',
    provinsi: 'Jawa Tengah',
    latitude: -6.891355,
    longitude: 110.638389,
    pm25_hari_ini: 40.8,
    kategori_hari_ini: 'Sedang',
    warna_hari_ini: '#F5A623',
    pm25_h1: 73.1,
    kategori_h1: 'Tidak Sehat',
    warna_h1: '#F5A623',
    pm25_h2: 67.2,
    kategori_h2: 'Tidak Sehat',
    warna_h2: '#F5A623',
  },
  {
    kode_kabkota: '35.17',
    nama_kabkota: 'Kabupaten Jombang',
    provinsi: 'Jawa Timur',
    latitude: -7.556402,
    longitude: 112.23461,
    pm25_hari_ini: 39.4,
    kategori_hari_ini: 'Sedang',
    warna_hari_ini: '#F5A623',
    pm25_h1: 72.5,
    kategori_h1: 'Tidak Sehat',
    warna_h1: '#F5A623',
    pm25_h2: 66.1,
    kategori_h2: 'Tidak Sehat',
    warna_h2: '#F5A623',
  },
  {
    kode_kabkota: '35.76',
    nama_kabkota: 'Kota Mojokerto',
    provinsi: 'Jawa Timur',
    latitude: -7.462815,
    longitude: 112.433446,
    pm25_hari_ini: 38.9,
    kategori_hari_ini: 'Sedang',
    warna_hari_ini: '#F5A623',
    pm25_h1: 72.2,
    kategori_h1: 'Tidak Sehat',
    warna_h1: '#F5A623',
    pm25_h2: 65.8,
    kategori_h2: 'Tidak Sehat',
    warna_h2: '#F5A623',
  },
];

const FALLBACK_OVERVIEW: Overview = {
  total_wilayah: 119,
  total_penduduk: 156000000,
  tanggal_awal: '2022-08-04',
  tanggal_akhir: '2026-12-16',
  tanggal_h1: '2026-12-17',
  tanggal_h2: '2026-12-18',
  total_hari: 1596,
  total_observasi: 189924,
  distribusi_hari_ini: { Baik: 58, Sedang: 61, 'Tidak Sehat': 0 },
  distribusi_h1: { 'Tidak Sehat': 45, Sedang: 68, Baik: 6 },
  distribusi_h2: { 'Tidak Sehat': 39, Sedang: 70, Baik: 10 },
  top_h1: FALLBACK_TOP,
  kategori_bmkg: [
    {
      kategori_id: 1,
      kode_kategori: 'BAIK',
      nama_kategori: 'Baik',
      batas_bawah: 0,
      batas_atas: 15.5,
      warna_hex: '#00A651',
      is_alert: false,
      rekomendasi_kesehatan: 'Udara bersih; aman untuk aktivitas luar ruang.',
    },
    {
      kategori_id: 2,
      kode_kategori: 'SEDANG',
      nama_kategori: 'Sedang',
      batas_bawah: 15.5,
      batas_atas: 55.4,
      warna_hex: '#0072BC',
      is_alert: false,
      rekomendasi_kesehatan: 'Kelompok sensitif sebaiknya membatasi aktivitas berat di luar ruang.',
    },
    {
      kategori_id: 3,
      kode_kategori: 'TIDAK_SEHAT',
      nama_kategori: 'Tidak Sehat',
      batas_bawah: 55.4,
      batas_atas: 150.4,
      warna_hex: '#F5A623',
      is_alert: true,
      rekomendasi_kesehatan: 'Gunakan masker N95/KN95 dan batasi aktivitas luar ruang.',
    },
    {
      kategori_id: 4,
      kode_kategori: 'SANGAT_TIDAK_SEHAT',
      nama_kategori: 'Sangat Tidak Sehat',
      batas_bawah: 150.4,
      batas_atas: 250.4,
      warna_hex: '#D0021B',
      is_alert: true,
      rekomendasi_kesehatan: 'Hindari aktivitas luar ruang; tutup ventilasi dan gunakan pembersih udara.',
    },
    {
      kategori_id: 5,
      kode_kategori: 'BERBAHAYA',
      nama_kategori: 'Berbahaya',
      batas_bawah: 250.4,
      batas_atas: null,
      warna_hex: '#5B2A86',
      is_alert: true,
      rekomendasi_kesehatan: 'Tetap di dalam ruangan; ikuti arahan otoritas kesehatan setempat.',
    },
  ],
  models: [],
};

const FALLBACK_TREN: Tren = {
  kode_kabkota: null,
  nama_wilayah: 'Jawa Timur',
  provinsi: 'Jawa Timur',
  agregasi: 'rata_rata',
  batas_waspada: 15.5,
  batas_bahaya: 55.4,
  tanggal_observasi: '2026-12-16',
  titik: Array.from({ length: 30 }, (_, i) => {
    const day = 17 + i;
    const d = new Date(2026, 10, day);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isFuture = i >= 29;
    const base = 46 + Math.sin(i / 3.2) * 9 + (i % 5) * 1.2;
    const aktual = isFuture ? null : Math.round(base * 100) / 100;
    const pred = Math.round((base + Math.sin(i / 2.1) * 2.4) * 100) / 100;
    return {
      tanggal: iso,
      aktual,
      pred_h1: i < 2 ? null : pred,
      pred_h2: i < 4 ? null : Math.round((pred + Math.cos(i / 2.6) * 2) * 100) / 100,
      band_bawah_h1: i < 2 ? null : Math.round((pred - 8) * 100) / 100,
      band_atas_h1: i < 2 ? null : Math.round((pred + 8) * 100) / 100,
      band_bawah_h2: i < 4 ? null : Math.round((pred - 13) * 100) / 100,
      band_atas_h2: i < 4 ? null : Math.round((pred + 13) * 100) / 100,
      kategori_aktual: null,
      kategori_h1: null,
      kategori_h2: null,
      musim: null,
      is_alert: base > 55.4,
    };
  }),
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:8000';

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function useLandingData(): LandingData {
  const [data, setData] = useState<LandingData>({
    loading: true,
    isLive: false,
    overview: FALLBACK_OVERVIEW,
    ews: null,
    tren: FALLBACK_TREN,
  });

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      fetchJson<Overview>(`${API_BASE}/api/overview`),
      fetchJson<EwsSummary>(`${API_BASE}/api/ews?horizon=1`),
      fetchJson<Tren>(`${API_BASE}/api/tren?provinsi=Jawa%20Timur&days=30`),
    ]).then(([ov, ew, tr]) => {
      if (!alive) return;
      setData({
        loading: false,
        isLive: ov.status === 'fulfilled',
        overview: ov.status === 'fulfilled' ? ov.value : FALLBACK_OVERVIEW,
        ews: ew.status === 'fulfilled' ? ew.value : null,
        tren: tr.status === 'fulfilled' ? tr.value : FALLBACK_TREN,
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  return data;
}

export const KATEGORI_WARNA: Record<string, string> = {
  Baik: '#00A651',
  Sedang: '#0072BC',
  'Tidak Sehat': '#F5A623',
  'Sangat Tidak Sehat': '#D0021B',
  Berbahaya: '#5B2A86',
};

export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  );
}

export function formatTanggalPendek(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

export function formatAngka(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '-';
  return value.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
