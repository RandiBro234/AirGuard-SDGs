import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EwsRow,
  EwsSummaryOut,
  HorizonKey,
  OverviewOut,
  addDaysIso,
  getRowValue,
  normalizeKode,
} from './useLandingData';

export type ProfileKey = 'umum' | 'anak' | 'lansia' | 'pelari' | 'asma' | 'pengendara';

export interface ProfileDef {
  key: ProfileKey;
  label: string;
  threshold: number;
  advice: string;
}

export const PROFILES: readonly ProfileDef[] = [
  {
    key: 'umum',
    label: 'Umum',
    threshold: 55.4,
    advice:
      'Aktivitas luar ruangan normal saat udara Baik–Sedang; kurangi aktivitas berat saat Tidak Sehat.',
  },
  {
    key: 'anak',
    label: 'Anak',
    threshold: 35,
    advice:
      'Anak lebih sensitif; batasi bermain di luar saat PM2.5 melewati 35 µg/m³ dan gunakan masker bila keluar.',
  },
  {
    key: 'lansia',
    label: 'Lansia',
    threshold: 35,
    advice:
      'Lansia sebaiknya mengurangi aktivitas luar ruang saat PM2.5 melewati 35 µg/m³ dan menjaga hidrasi.',
  },
  {
    key: 'pelari',
    label: 'Pelari',
    threshold: 55.4,
    advice:
      'Tunda lari jarak jauh saat PM2.5 tinggi; pilih waktu pagi dengan nilai terendah dan durasi lebih singkat.',
  },
  {
    key: 'asma',
    label: 'Asma',
    threshold: 35,
    advice:
      'Penyandang asma sebaiknya siapkan inhaler dan batasi paparan luar ruang saat PM2.5 melewati 35 µg/m³.',
  },
  {
    key: 'pengendara',
    label: 'Pengendara motor',
    threshold: 55.4,
    advice:
      'Gunakan masker filtrasi partikulat saat berkendara motor di jalan raya ketika PM2.5 tinggi.',
  },
] as const;

export type SelectedSource = 'map' | 'lokasi' | null;

const LS_KEY = 'airguard.hero.lokasi.v1';

function readStoredKode(): string | null {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { kode?: string };
    return parsed.kode ? normalizeKode(parsed.kode) : null;
  } catch {
    return null;
  }
}

function writeStoredKode(kode: string | null) {
  try {
    if (kode) window.localStorage.setItem(LS_KEY, JSON.stringify({ kode }));
    else window.localStorage.removeItem(LS_KEY);
  } catch {
    // localStorage unavailable
  }
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestWilayah(rows: EwsRow[], lat: number, lon: number): EwsRow | null {
  let best: EwsRow | null = null;
  let bestDist = Infinity;
  for (const row of rows) {
    if (row.latitude == null || row.longitude == null) continue;
    const d = haversineKm(lat, lon, row.latitude, row.longitude);
    if (d < bestDist) {
      bestDist = d;
      best = row;
    }
  }
  return best;
}

export function useHeroState(ews: EwsSummaryOut, overview: OverviewOut) {
  const [horizon, setHorizonState] = useState<HorizonKey>('d1');
  const [selectedKode, setSelectedKodeState] = useState<string | null>(() => readStoredKode());
  const [selectedSource, setSelectedSource] = useState<SelectedSource>(() =>
    readStoredKode() ? 'lokasi' : null
  );
  const [profile, setProfileState] = useState<ProfileKey>('umum');
  const [playing, setPlaying] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    writeStoredKode(selectedKode);
  }, [selectedKode]);

  const setHorizon = useCallback((h: HorizonKey) => {
    setPlaying(false);
    setHorizonState(h);
  }, []);

  const selectWilayah = useCallback((kode: string | null, source: SelectedSource) => {
    setPlaying(false);
    setSelectedKodeState(kode ? normalizeKode(kode) : null);
    setSelectedSource(kode ? source : null);
  }, []);

  const selectProfile = useCallback((p: ProfileKey) => {
    setProfileState(p);
  }, []);

  const togglePlay = useCallback(() => {
    if (reducedMotion) return;
    setPlaying((v) => !v);
  }, [reducedMotion]);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const id = window.setInterval(() => {
      setHorizonState((prev) => (prev === 'd0' ? 'd1' : prev === 'd1' ? 'd2' : 'd0'));
    }, 2000);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  const dataDate = ews.tanggal_observasi || overview.tanggal_akhir;
  const dates = useMemo(
    () => ({
      d0: dataDate,
      d1: addDaysIso(dataDate, 1),
      d2: addDaysIso(dataDate, 2),
    }),
    [dataDate]
  );

  const selectedRow = useMemo(() => {
    if (!selectedKode) return null;
    const norm = normalizeKode(selectedKode);
    return ews.items.find((r) => normalizeKode(r.kode_kabkota) === norm) ?? null;
  }, [ews.items, selectedKode]);

  const profileDef = useMemo(
    () => PROFILES.find((p) => p.key === profile) ?? PROFILES[0],
    [profile]
  );

  const avgByHorizon = useMemo(() => {
    const calc = (h: HorizonKey) => {
      const vals = ews.items
        .map((r) => getRowValue(r, h))
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    return { d0: calc('d0'), d1: calc('d1'), d2: calc('d2') };
  }, [ews.items]);

  const alertCountByHorizon = useMemo(() => {
    const calc = (h: HorizonKey) =>
      ews.items.filter((r) => {
        const v = getRowValue(r, h);
        return v !== null && v !== undefined && v > 55.4;
      }).length;
    return { d0: calc('d0'), d1: calc('d1'), d2: calc('d2') };
  }, [ews.items]);

  return {
    horizon,
    setHorizon,
    dataDate,
    dates,
    selectedKode,
    selectedRow,
    selectedSource,
    selectWilayah,
    profile,
    profileDef,
    selectProfile,
    playing,
    togglePlay,
    stopPlayback: () => setPlaying(false),
    activeCategory,
    setActiveCategory,
    reducedMotion,
    avgByHorizon,
    alertCountByHorizon,
  };
}
