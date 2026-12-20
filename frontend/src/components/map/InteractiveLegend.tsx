import React from 'react';
import {
  BMKG_CATEGORIES,
  KategoriName,
  formatInt,
} from '../../hooks/useLandingData';

interface InteractiveLegendProps {
  distribusi: Record<string, number>;
  activeCategories: Set<KategoriName>;
  onToggleCategory: (kat: KategoriName) => void;
  onResetCategories: () => void;
}

export const InteractiveLegend: React.FC<InteractiveLegendProps> = ({
  distribusi,
  activeCategories,
  onToggleCategory,
  onResetCategories,
}) => {
  const allActive = activeCategories.size === BMKG_CATEGORIES.length;

  return (
    <div className="map-float-legend" aria-label="Legenda interaktif kategori BMKG/ISPU">
      <div className="map-float-legend__head">
        <span className="map-float-legend__title">Kategori BMKG / ISPU</span>
        {!allActive && (
          <button
            type="button"
            className="map-legend-reset"
            onClick={onResetCategories}
          >
            Tampilkan semua
          </button>
        )}
      </div>
      <div className="map-legend-grid">
        {BMKG_CATEGORIES.map((cat) => {
          const isOn = activeCategories.has(cat.nama);
          const isOnly = isOn && activeCategories.size === 1;
          return (
            <button
              key={cat.nama}
              type="button"
              className={`map-legend-btn${isOn ? ' is-active' : ' is-off'}`}
              aria-pressed={isOn}
              title={
                isOnly
                  ? 'Minimal satu kategori harus tetap aktif'
                  : isOn
                  ? `Sembunyikan kategori ${cat.nama}`
                  : `Tampilkan kategori ${cat.nama}`
              }
              onClick={() => onToggleCategory(cat.nama)}
            >
              <span className="map-legend-row__left">
                <span className="map-legend-check" aria-hidden="true">
                  {isOn ? '✓' : ''}
                </span>
                <span className="legend-swatch" style={{ background: cat.fill }} />
                <span className="map-legend-name">{cat.nama}</span>
                <span className="mono map-legend-range">{cat.rangeLabel}</span>
              </span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {formatInt(distribusi[cat.nama] ?? 0)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
