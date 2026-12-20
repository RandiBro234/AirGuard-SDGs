import React from 'react';
import {
  HorizonKey,
  formatSumbuTanggal,
  getTodayWibIso,
} from '../../hooks/useLandingData';

interface TimeToggleProps {
  horizon: HorizonKey;
  onChange: (h: HorizonKey) => void;
  tanggalObs: string | null;
  tanggalH1: string | null;
  tanggalH2: string | null;
  stale: boolean;
}

export const TimeToggle: React.FC<TimeToggleProps> = ({
  horizon,
  onChange,
  tanggalObs,
  tanggalH1,
  tanggalH2,
  stale,
}) => {
  const today = getTodayWibIso();

  const items: { id: HorizonKey; label: string; date: string | null }[] = [
    { id: 'd0', label: 'Aktual', date: tanggalObs },
    { id: 'd1', label: 'Besok', date: tanggalH1 },
    { id: 'd2', label: 'Lusa', date: tanggalH2 },
  ];

  return (
    <div className="map-time-row">
      <div className="map-float-horizon" role="group" aria-label="Pilih tanggal prediksi peta">
        {items.map((item) => {
          const isPast = Boolean(item.date && item.date < today);
          const dateLabel = item.date ? formatSumbuTanggal(item.date) : '—';
          return (
            <button
              key={item.id}
              type="button"
              className={`map-float-horizon__btn${horizon === item.id ? ' is-active' : ''}`}
              aria-pressed={horizon === item.id}
              onClick={() => onChange(item.id)}
            >
              <span className="map-float-horizon__kicker">{item.label}</span>
              <span className="map-float-horizon__date">
                {dateLabel}
                {isPast ? ' · lewat' : ''}
              </span>
            </button>
          );
        })}
      </div>

      {stale && (
        <span
          className="map-stale-chip mono"
          title="Tanggal prediksi saat ini tertinggal dari hari berjalan"
        >
          Tertunda
        </span>
      )}
    </div>
  );
};
