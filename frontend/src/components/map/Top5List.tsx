import React from 'react';
import {
  EwsRow,
  HorizonKey,
  formatPm25,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
  normalizeKode,
} from '../../hooks/useLandingData';

interface Top5ListProps {
  open: boolean;
  onToggleOpen: () => void;
  loading: boolean;
  error: string | null;
  rows: EwsRow[];
  horizon: HorizonKey;
  selectedKode: string | null;
  onSelectWilayah: (kode: string) => void;
  onHoverWilayah: (kode: string | null) => void;
}

export const Top5List: React.FC<Top5ListProps> = ({
  open,
  onToggleOpen,
  loading,
  error,
  rows,
  horizon,
  selectedKode,
  onSelectWilayah,
  onHoverWilayah,
}) => {
  const horizonTitle =
    horizon === 'd0' ? 'Aktual' : horizon === 'd1' ? 'Besok (H+1)' : 'Lusa (H+2)';

  return (
    <div className="map-top5-wrap">
      <button
        type="button"
        className="btn btn--ghost btn--sm map-top5-toggle"
        aria-expanded={open}
        onClick={onToggleOpen}
      >
        {open ? 'Sembunyikan Top 5' : 'Tampilkan Top 5'}
      </button>

      {open && (
        <div className="map-top5-card" aria-label={`Top 5 wilayah ${horizonTitle}`}>
          <div className="map-float-legend__title">Top 5 PM2.5 · {horizonTitle}</div>
          {loading ? (
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              Memuat peringkat…
            </div>
          ) : error ? (
            <div style={{ fontSize: 12, color: 'var(--alert)' }}>{error}</div>
          ) : (
            <div className="map-top5-list" style={{ borderBottom: 'none', marginBottom: 0, paddingBottom: 0 }}>
              {rows.map((row, idx) => {
                const kode = normalizeKode(row.kode_kabkota);
                const val = getRowValue(row, horizon);
                const st = getKategoriStyle(getRowKategori(row, horizon), val);
                const isSelected = selectedKode === kode;
                return (
                  <button
                    key={row.kode_kabkota}
                    type="button"
                    className={`map-top5-row${isSelected ? ' is-selected' : ''}`}
                    onMouseEnter={() => onHoverWilayah(kode)}
                    onMouseLeave={() => onHoverWilayah(null)}
                    onFocus={() => onHoverWilayah(kode)}
                    onBlur={() => onHoverWilayah(null)}
                    onClick={() => onSelectWilayah(kode)}
                  >
                    <span className="map-top5-row__left">
                      <span className="map-top5-row__rank">{idx + 1}</span>
                      <span
                        className="legend-swatch"
                        style={{ background: st?.fill ?? '#9aa7aa' }}
                      />
                      <span className="map-top5-row__name">{row.nama_kabkota}</span>
                    </span>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      {formatPm25(val)} µg/m³
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
