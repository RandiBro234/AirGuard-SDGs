import React, { useMemo, useRef, useState } from 'react';
import {
  EwsRow,
  HorizonKey,
  formatPm25,
  getRowKategori,
  getRowValue,
  normalizeKode,
} from '../../hooks/useLandingData';
import { CategoryChip, CloseIcon } from '../Marks';

interface SearchBoxProps {
  items: EwsRow[];
  horizon: HorizonKey;
  query: string;
  onQueryChange: (q: string) => void;
  onSelectWilayah: (kode: string) => void;
}

function fuzzyScore(text: string, q: string): number {
  const t = text.toLowerCase();
  const s = q.toLowerCase().trim();
  if (!s) return 0;
  if (t.startsWith(s)) return 3;
  if (t.includes(s)) return 2;
  // Subsequence fuzzy match
  let qi = 0;
  for (let i = 0; i < t.length && qi < s.length; i++) {
    if (t[i] === s[qi]) qi++;
  }
  return qi === s.length ? 1 : 0;
}

export const SearchBox: React.FC<SearchBoxProps> = ({
  items,
  horizon,
  query,
  onQueryChange,
  onSelectWilayah,
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return items
      .map((row) => ({
        row,
        score: Math.max(fuzzyScore(row.nama_kabkota, q), fuzzyScore(row.provinsi, q) * 0.5),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.row.nama_kabkota.localeCompare(b.row.nama_kabkota))
      .slice(0, 6)
      .map((x) => x.row);
  }, [items, query]);

  const listboxId = 'map-wilayah-listbox';

  const commitPick = (row: EwsRow) => {
    onSelectWilayah(normalizeKode(row.kode_kabkota));
    onQueryChange(row.nama_kabkota);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(Math.max(0, matches.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && matches.length > 0) {
      e.preventDefault();
      commitPick(matches[activeIndex] ?? matches[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div
      ref={wrapRef}
      className="map-search-box"
      onBlur={(e) => {
        if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <div className="map-search-input-wrap">
        <input
          type="text"
          inputMode="search"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label="Cari kabupaten atau kota"
          aria-activedescendant={
            open && matches[activeIndex]
              ? `map-opt-${matches[activeIndex].kode_kabkota}`
              : undefined
          }
          className="map-search-input"
          placeholder="Cari kab/kota…"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button
            type="button"
            className="map-search-clear"
            aria-label="Hapus pencarian wilayah"
            onClick={() => {
              onQueryChange('');
              setOpen(false);
            }}
          >
            <CloseIcon size={10} />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <ul id={listboxId} role="listbox" className="map-search-list">
          {matches.length === 0 ? (
            <li className="map-search-empty">Wilayah tidak ditemukan.</li>
          ) : (
            matches.map((row, idx) => {
              const val = getRowValue(row, horizon);
              const kat = getRowKategori(row, horizon);
              return (
                <li
                  key={row.kode_kabkota}
                  id={`map-opt-${row.kode_kabkota}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`map-search-opt${idx === activeIndex ? ' is-active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitPick(row);
                  }}
                >
                  <div className="map-search-opt__main">
                    <span className="map-search-opt__name">{row.nama_kabkota}</span>
                    <span className="map-search-opt__prov">{row.provinsi}</span>
                  </div>
                  <div className="map-search-opt__right">
                    <span className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
                      {formatPm25(val)}
                    </span>
                    <CategoryChip kategori={kat} fallbackValue={val} />
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
