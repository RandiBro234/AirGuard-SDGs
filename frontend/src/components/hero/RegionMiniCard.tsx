import React from 'react';
import { EwsRow, HorizonKey, formatPm25, getRowKategori, getRowValue, normalizeKode } from '../../hooks/useLandingData';
import { ArrowRightIcon, CategoryChip, CloseIcon } from '../Marks';

interface RegionMiniCardProps {
  row: EwsRow;
  horizon: HorizonKey;
  onClose: () => void;
}

export const RegionMiniCard: React.FC<RegionMiniCardProps> = ({ row, horizon, onClose }) => {
  const val = getRowValue(row, horizon);
  const kat = getRowKategori(row, horizon);
  const advice =
    horizon === 'd2'
      ? row.rekomendasi_h2
      : row.rekomendasi_h1 ?? row.rekomendasi_h2;
  return (
    <div className="hero-mini-card" role="dialog" aria-label={`Detail ${row.nama_kabkota}`}>
      <div className="hero-mini-card__head">
        <div>
          <div className="hero-mini-card__name">{row.nama_kabkota}</div>
          <div className="hero-mini-card__prov">{row.provinsi}</div>
        </div>
        <button
          type="button"
          className="map-detail__close"
          aria-label="Tutup kartu wilayah"
          onClick={onClose}
        >
          <CloseIcon size={12} />
        </button>
      </div>
      <div className="hero-mini-card__row">
        <span className="mono hero-mini-card__val">{formatPm25(val)} µg/m³</span>
        <CategoryChip kategori={kat} fallbackValue={val} />
      </div>
      {advice && <p className="hero-mini-card__advice">{advice}</p>}
      <a
        href={`/dashboard?wilayah=${encodeURIComponent(normalizeKode(row.kode_kabkota))}`}
        className="hero-mini-card__link"
      >
        Lihat detail di dashboard <ArrowRightIcon size={12} />
      </a>
    </div>
  );
};
