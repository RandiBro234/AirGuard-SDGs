import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  EwsRow,
  getDistribusi,
  getRowValue,
  normalizeKode,
} from '../../hooks/useLandingData';
import type { BasemapMode, MapSelectionState } from '../../hooks/useMapSelection';
import { JavaMap } from '../JavaMap';
import { DetailPanel } from './DetailPanel';
import { InteractiveLegend } from './InteractiveLegend';
import { ProvinceFilter } from './ProvinceFilter';
import { SearchBox } from './SearchBox';
import { TimeToggle } from './TimeToggle';
import { Top5List } from './Top5List';

interface MapViewProps {
  selection: MapSelectionState;
  ewsItems: EwsRow[];
  ewsLoading: boolean;
  ewsError: string | null;
  provinsiList: string[];
  distribusiSource: {
    distribusi_hari_ini: Record<string, number>;
    distribusi_h1: Record<string, number>;
    distribusi_h2: Record<string, number>;
  } | null;
  tanggalObs: string | null;
  tanggalH1: string | null;
  tanggalH2: string | null;
  stale: boolean;
}

const BASEMAPS: { id: BasemapMode; label: string }[] = [
  { id: 'terang', label: 'Terang' },
  { id: 'gelap', label: 'Gelap' },
  { id: 'satelit', label: 'Satelit' },
];

export const MapView: React.FC<MapViewProps> = ({
  selection,
  ewsItems,
  ewsLoading,
  ewsError,
  provinsiList,
  distribusiSource,
  tanggalObs,
  tanggalH1,
  tanggalH2,
  stale,
}) => {
  const [showTop5, setShowTop5] = useState<boolean>(false);
  const highlightFnRef = useRef<((kode: string | null) => void) | null>(null);

  const registerHighlight = useCallback((fn: (kode: string | null) => void) => {
    highlightFnRef.current = fn;
  }, []);

  const handleHoverFromList = useCallback((kode: string | null) => {
    highlightFnRef.current?.(kode);
  }, []);

  const selectedRow = useMemo(() => {
    if (!selection.selectedKode || !ewsItems.length) return null;
    const norm = normalizeKode(selection.selectedKode);
    return ewsItems.find((r) => normalizeKode(r.kode_kabkota) === norm) ?? null;
  }, [selection.selectedKode, ewsItems]);

  const top5Rows = useMemo(() => {
    const base = selection.provinsi
      ? ewsItems.filter((r) => r.provinsi === selection.provinsi)
      : ewsItems;
    return [...base]
      .sort(
        (a, b) =>
          (getRowValue(b, selection.horizon) ?? -1) - (getRowValue(a, selection.horizon) ?? -1)
      )
      .slice(0, 5);
  }, [ewsItems, selection.horizon, selection.provinsi]);

  const activeDist = useMemo(() => {
    if (!distribusiSource) return {};
    return getDistribusi(distribusiSource, selection.horizon);
  }, [distribusiSource, selection.horizon]);

  return (
    <main className="map-workspace">
      <div className="map-stage">
        {ewsError && !ewsItems.length ? (
          <div className="container" style={{ paddingTop: 40 }}>
            <div className="state-msg state-msg--error">{ewsError}</div>
          </div>
        ) : (
          <JavaMap
            mode="dashboard"
            basemap={selection.basemap}
            items={ewsItems}
            horizon={selection.horizon}
            selectedKode={selection.selectedKode}
            onSelectWilayah={selection.setSelectedKode}
            activeProvince={selection.provinsi}
            activeCategories={selection.activeCategories}
            highlightRegister={registerHighlight}
            bottomLeftSlot={
              <div className="map-desktop-legend">
                <InteractiveLegend
                  distribusi={activeDist}
                  activeCategories={selection.activeCategories}
                  onToggleCategory={selection.toggleCategory}
                  onResetCategories={selection.resetAllCategories}
                />
              </div>
            }
          />
        )}

        {/* Top-left floating stack: TimeToggle, SearchBox + ProvinceFilter */}
        <div className="map-top-left">
          <TimeToggle
            horizon={selection.horizon}
            onChange={selection.setHorizon}
            tanggalObs={tanggalObs}
            tanggalH1={tanggalH1}
            tanggalH2={tanggalH2}
            stale={stale}
          />
          <div className="map-filter-row">
            <SearchBox
              items={ewsItems}
              horizon={selection.horizon}
              query={selection.searchQuery}
              onQueryChange={selection.setSearchQuery}
              onSelectWilayah={(kode) => selection.setSelectedKode(kode)}
            />
            <ProvinceFilter
              provinsiList={provinsiList}
              value={selection.provinsi}
              onChange={(prov) => {
                selection.setProvinsi(prov);
                selection.setSelectedKode(null);
              }}
            />
          </div>
        </div>

        {/* Top-right floating stack: Basemap toggle + Top 5 */}
        <div className="map-top-right">
          <div className="map-basemap-switch" role="group" aria-label="Pilih basemap peta">
            {BASEMAPS.map((bm) => (
              <button
                key={bm.id}
                type="button"
                className={`map-basemap-btn${selection.basemap === bm.id ? ' is-active' : ''}`}
                aria-pressed={selection.basemap === bm.id}
                onClick={() => selection.setBasemap(bm.id)}
              >
                {bm.label}
              </button>
            ))}
          </div>
          <Top5List
            open={showTop5}
            onToggleOpen={() => setShowTop5((v) => !v)}
            loading={ewsLoading}
            error={ewsError}
            rows={top5Rows}
            horizon={selection.horizon}
            selectedKode={selection.selectedKode}
            onSelectWilayah={(kode) => selection.setSelectedKode(kode)}
            onHoverWilayah={handleHoverFromList}
          />
        </div>

        {/* Bottom-right attribution chip (shifts automatically with .map-stage when drawer opens) */}
        <div className="map-attribution-chip">
          Data PM2.5: Open-Meteo (grid CAMS ~40 km). Kategori: BMKG/ISPU. Bukan klaim medis.
        </div>
      </div>

      {/* Mobile legend placed cleanly below map stage so map canvas never clogs */}
      <div className="map-mobile-legend">
        <InteractiveLegend
          distribusi={activeDist}
          activeCategories={selection.activeCategories}
          onToggleCategory={selection.toggleCategory}
          onResetCategories={selection.resetAllCategories}
        />
      </div>

      {/* Desktop 380px Side Drawer / Mobile 3-snap Bottom Sheet */}
      <DetailPanel
        row={selectedRow}
        horizon={selection.horizon}
        tanggalObs={tanggalObs}
        tanggalH1={tanggalH1}
        tanggalH2={tanggalH2}
        onClose={() => selection.setSelectedKode(null)}
      />
    </main>
  );
};
