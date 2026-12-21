import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EwsRow,
  HorizonKey,
  formatPm25,
  getRowKategori,
  getRowValue,
  normalizeKode,
} from '../../hooks/useLandingData';
import { findNearestWilayah } from '../../hooks/useHeroState';
import { ArrowRightIcon, CategoryChip, CloseIcon } from '../Marks';

interface LocationCheckProps {
  rows: EwsRow[];
  horizon: HorizonKey;
  selectedRow: EwsRow | null;
  onSelect: (kode: string) => void;
  onClear: () => void;
  profileLabel?: string;
  profileAdvice?: string | null;
}

type GeoStatus = 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable';

export const LocationCheck: React.FC<LocationCheckProps> = ({
  rows,
  horizon,
  selectedRow,
  onSelect,
  onClear,
  profileLabel,
  profileAdvice,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedRow) return;
    setQuery(selectedRow.nama_kabkota);
  }, [selectedRow]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return rows
      .filter((r) => {
        const hay = `${r.nama_kabkota} ${r.provinsi}`.toLowerCase();
        return hay.includes(q) || hay.replace(/kabupaten|kota/g, '').includes(q);
      })
      .sort((a, b) => a.nama_kabkota.localeCompare(b.nama_kabkota))
      .slice(0, 7);
  }, [rows, query]);

  const pick = (row: EwsRow) => {
    onSelect(normalizeKode(row.kode_kabkota));
    setQuery(row.nama_kabkota);
    setOpen(false);
  };

  const handleGeolocate = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('unavailable');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = findNearestWilayah(rows, pos.coords.latitude, pos.coords.longitude);
        if (!nearest) {
          setGeoStatus('unavailable');
          return;
        }
        onSelect(normalizeKode(nearest.kode_kabkota));
        setQuery(nearest.nama_kabkota);
        setGeoStatus('ok');
        setOpen(false);
      },
      (err) => {
        setGeoStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 }
    );
  };

  const val = selectedRow ? getRowValue(selectedRow, horizon) : null;
  const kat = selectedRow ? getRowKategori(selectedRow, horizon) : null;
  const horizonLabel = horizon === 'd0' ? 'Hari ini' : horizon === 'd1' ? 'Besok' : 'Lusa';

  return (
    <div className="hero-loc" ref={wrapRef}>
      <label className="hero-loc__label" htmlFor="hero-loc-input">
        Cek wilayahmu
      </label>
      <div className="hero-loc__row">
        <div className="hero-loc__input-wrap">
          <input
            id="hero-loc-input"
            type="text"
            role="combobox"
            aria-expanded={open && matches.length > 0}
            aria-controls="hero-loc-listbox"
            aria-autocomplete="list"
            aria-activedescendant={open && matches[activeIdx] ? `hero-loc-opt-${activeIdx}` : undefined}
            className="hero-loc__input"
            placeholder="Ketik nama kabupaten/kota…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActiveIdx(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={(e) => {
              if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(Math.max(0, matches.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && matches[activeIdx]) {
                e.preventDefault();
                pick(matches[activeIdx]);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="map-search-clear"
              aria-label="Hapus pencarian wilayah"
              onClick={() => {
                setQuery('');
                onClear();
                setOpen(false);
              }}
            >
              <CloseIcon size={10} />
            </button>
          )}
          {open && query.trim() && (
            <ul id="hero-loc-listbox" role="listbox" className="hero-loc__list">
              {matches.length === 0 ? (
                <li className="hero-loc__empty">Wilayah tidak ditemukan.</li>
              ) : (
                matches.map((row, idx) => (
                  <li
                    key={row.kode_kabkota}
                    id={`hero-loc-opt-${idx}`}
                    role="option"
                    aria-selected={idx === activeIdx}
                    className={`hero-loc__opt${idx === activeIdx ? ' is-active' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pick(row);
                    }}
                  >
                    <span className="hero-loc__opt-name">{row.nama_kabkota}</span>
                    <span className="hero-loc__opt-prov">{row.provinsi}</span>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
        <button
          type="button"
          className="btn btn--ghost btn--sm hero-loc__geo"
          onClick={handleGeolocate}
          disabled={geoStatus === 'locating'}
        >
          {geoStatus === 'locating' ? 'Mencari…' : 'Pakai lokasiku'}
        </button>
      </div>

      {geoStatus === 'denied' && (
        <div className="hero-loc__msg hero-loc__msg--warn" role="status">
          Izin lokasi ditolak. Tidak apa-apa, ketik nama wilayah di atas.
        </div>
      )}
      {geoStatus === 'unavailable' && (
        <div className="hero-loc__msg hero-loc__msg--warn" role="status">
          Lokasi tidak tersedia. Silakan pilih wilayah lewat kolom pencarian.
        </div>
      )}

      {selectedRow && (
        <div className="hero-loc__result" aria-live="polite">
          <div className="hero-loc__result-top">
            <strong>
              {horizonLabel} di {selectedRow.nama_kabkota}:{' '}
              <span className="mono">{formatPm25(val)} µg/m³</span>
            </strong>
            <CategoryChip kategori={kat} fallbackValue={val} />
          </div>
          <p className="hero-loc__advice">
            {profileAdvice
              ? `Profil ${profileLabel}: ${profileAdvice}`
              : horizon !== 'd2'
              ? selectedRow.rekomendasi_h1 ?? selectedRow.rekomendasi_h2
              : selectedRow.rekomendasi_h2 ?? selectedRow.rekomendasi_h1}
          </p>
          <a
            href={`/dashboard?wilayah=${encodeURIComponent(normalizeKode(selectedRow.kode_kabkota))}`}
            className="hero-loc__link"
          >
            Lihat detail di dashboard <ArrowRightIcon size={12} />
          </a>
        </div>
      )}
    </div>
  );
};
