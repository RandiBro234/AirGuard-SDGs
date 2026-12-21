import { useCallback, useEffect, useState } from 'react';
import { BMKG_CATEGORIES, HorizonKey, KategoriName, normalizeKode } from './useLandingData';

export type BasemapMode = 'terang' | 'gelap' | 'satelit';

function parseHorizonParam(raw: string | null): HorizonKey {
  if (!raw) return 'd1';
  const v = raw.trim().toLowerCase();
  if (v === '0' || v === 'd0') return 'd0';
  if (v === '2' || v === 'd2') return 'd2';
  return 'd1';
}

function serializeHorizonParam(h: HorizonKey): string {
  if (h === 'd0') return '0';
  if (h === 'd2') return '2';
  return '1';
}

function parseBasemapParam(raw: string | null): BasemapMode {
  if (raw === 'gelap' || raw === 'terang' || raw === 'satelit') return raw;
  return 'satelit';
}

export interface MapSelectionState {
  selectedKode: string | null;
  setSelectedKode: (kode: string | null) => void;
  horizon: HorizonKey;
  setHorizon: (h: HorizonKey) => void;
  provinsi: string;
  setProvinsi: (prov: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  basemap: BasemapMode;
  setBasemap: (b: BasemapMode) => void;
  activeCategories: Set<KategoriName>;
  toggleCategory: (kat: KategoriName) => void;
  resetAllCategories: () => void;
}

export function useMapSelection(syncUrl = true): MapSelectionState {
  const [selectedKode, setSelectedKodeState] = useState<string | null>(() => {
    const sp = new URLSearchParams(window.location.search);
    const k = sp.get('kode') ?? sp.get('wilayah');
    return k ? normalizeKode(k) : null;
  });

  const [horizon, setHorizonState] = useState<HorizonKey>(() =>
    parseHorizonParam(new URLSearchParams(window.location.search).get('horizon'))
  );

  const [provinsi, setProvinsiState] = useState<string>(
    () => new URLSearchParams(window.location.search).get('provinsi') ?? ''
  );

  const [searchQuery, setSearchQueryState] = useState<string>(
    () => new URLSearchParams(window.location.search).get('q') ?? ''
  );

  const [basemap, setBasemapState] = useState<BasemapMode>(() =>
    parseBasemapParam(new URLSearchParams(window.location.search).get('basemap'))
  );

  const [activeCategories, setActiveCategories] = useState<Set<KategoriName>>(
    () => new Set(BMKG_CATEGORIES.map((c) => c.nama))
  );

  useEffect(() => {
    if (!syncUrl) return;
    const params = new URLSearchParams(window.location.search);

    if (selectedKode) params.set('kode', normalizeKode(selectedKode));
    else params.delete('kode');

    params.set('horizon', serializeHorizonParam(horizon));

    if (provinsi) params.set('provinsi', provinsi);
    else params.delete('provinsi');

    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    else params.delete('q');

    if (basemap !== 'satelit') params.set('basemap', basemap);
    else params.delete('basemap');

    const nextQs = params.toString();
    const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [syncUrl, selectedKode, horizon, provinsi, searchQuery, basemap]);

  const setSelectedKode = useCallback((kode: string | null) => {
    setSelectedKodeState(kode ? normalizeKode(kode) : null);
  }, []);

  const setHorizon = useCallback((h: HorizonKey) => {
    setHorizonState(h);
  }, []);

  const setProvinsi = useCallback((prov: string) => {
    setProvinsiState(prov);
  }, []);

  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryState(q);
  }, []);

  const setBasemap = useCallback((b: BasemapMode) => {
    setBasemapState(b);
  }, []);

  const toggleCategory = useCallback((kat: KategoriName) => {
    setActiveCategories((prev) => {
      if (prev.has(kat)) {
        if (prev.size <= 1) return prev;
        const next = new Set(prev);
        next.delete(kat);
        return next;
      }
      const next = new Set(prev);
      next.add(kat);
      return next;
    });
  }, []);

  const resetAllCategories = useCallback(() => {
    setActiveCategories(new Set(BMKG_CATEGORIES.map((c) => c.nama)));
  }, []);

  return {
    selectedKode,
    setSelectedKode,
    horizon,
    setHorizon,
    provinsi,
    setProvinsi,
    searchQuery,
    setSearchQuery,
    basemap,
    setBasemap,
    activeCategories,
    toggleCategory,
    resetAllCategories,
  };
}
