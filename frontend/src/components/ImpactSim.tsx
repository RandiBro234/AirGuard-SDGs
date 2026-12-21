import React, { useMemo, useState } from 'react';
import {
  BMKG_CATEGORIES,
  EwsRow,
  HorizonKey,
  formatInt,
  formatJutaPenduduk,
  formatPm25,
  formatSigned,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
  kategoriFromValue,
  ringkasKategori,
} from '../hooks/useLandingData';

interface BaseProps {
  items: EwsRow[];
  horizon: HorizonKey;
}

/* ---------- #2 Kartu Dampak Penduduk ---------- */

export const PopulationImpactCard: React.FC<BaseProps> = ({ items, horizon }) => {
  const rows = useMemo(() => {
    const sums: Record<string, number> = { Baik: 0, Sedang: 0, 'Tidak Sehat': 0 };
    for (const r of items) {
      const kat = getRowKategori(r, horizon);
      sums[kat] = (sums[kat] ?? 0) + (Number(r.penduduk) || 0);
    }
    const total = Object.values(sums).reduce((a, b) => a + b, 0);
    return { sums, total };
  }, [items, horizon]);

  return (
    <section className="dash-card" aria-label="Dampak penduduk per kategori">
      <div className="dash-card__head">
        <div>
          <div className="eyebrow">Dampak Penduduk</div>
          <h2 className="dash-card__title">Penduduk terpapar per kategori</h2>
        </div>
        <span className="dash-card__right">{horizon.toUpperCase()}</span>
      </div>

      <div className="impact-pop-list">
        {BMKG_CATEGORIES.map((cat) => {
          const pop = rows.sums[cat.nama] ?? 0;
          const pct = rows.total > 0 ? pop / rows.total : 0;
          return (
            <div key={cat.nama} className="impact-pop-row">
              <div className="impact-pop-row__top">
                <span className="impact-pop-row__name">
                  <span
                    className="impact-pop-row__dot"
                    style={{ background: cat.fill }}
                    aria-hidden="true"
                  />
                  {cat.nama}
                </span>
                <span className="mono impact-pop-row__val">
                  {formatJutaPenduduk(pop)} jiwa
                </span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${Math.min(100, pct * 100)}%`, background: cat.fill }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="impact-note">
        Total penduduk 119 kab/kota: <strong className="mono">{formatJutaPenduduk(rows.total)}</strong>{' '}
        jiwa. Paparan dihitung dari kategori prediksi wilayah; bukan klaim medis.
      </p>
    </section>
  );
};

/* ---------- #1 Simulasi Apa Jika ---------- */

const SCENARIO_MIN = -40;
const SCENARIO_MAX = 20;

function countCategories(items: EwsRow[], horizon: HorizonKey, factor: number) {
  const out: Record<string, number> = { Baik: 0, Sedang: 0, 'Tidak Sehat': 0 };
  for (const r of items) {
    const raw = getRowValue(r, horizon);
    if (raw === null) continue;
    const kat = ringkasKategori(kategoriFromValue(raw * factor)) ?? 'Sedang';
    out[kat] = (out[kat] ?? 0) + 1;
  }
  return out;
}

export const WhatIfCard: React.FC<BaseProps> = ({ items, horizon }) => {
  const [deltaPct, setDeltaPct] = useState(0);

  const sim = useMemo(() => {
    const factor = 1 + deltaPct / 100;
    const baseDist = countCategories(items, horizon, 1);
    const simDist = countCategories(items, horizon, factor);

    let avgBase = 0;
    let avgSim = 0;
    let count = 0;
    let improved = 0;
    let worsened = 0;

    for (const r of items) {
      const raw = getRowValue(r, horizon);
      if (raw === null) continue;
      const next = raw * factor;
      avgBase += raw;
      avgSim += next;
      count += 1;
      const before = getRowKategori(r, horizon);
      const after = ringkasKategori(kategoriFromValue(next)) ?? before;
      const order: Record<string, number> = { Baik: 0, Sedang: 1, 'Tidak Sehat': 2 };
      if ((order[after] ?? 0) < (order[before] ?? 0)) improved += 1;
      if ((order[after] ?? 0) > (order[before] ?? 0)) worsened += 1;
    }

    return {
      baseDist,
      simDist,
      avgBase: count ? avgBase / count : null,
      avgSim: count ? avgSim / count : null,
      improved,
      worsened,
    };
  }, [items, horizon, deltaPct]);

  const simStyle = getKategoriStyle(null, sim.avgSim);

  return (
    <section className="dash-card" aria-label="Simulasi skenario apa jika">
      <div className="dash-card__head">
        <div>
          <div className="eyebrow">Simulasi Apa Jika</div>
          <h2 className="dash-card__title">Jika PM2.5 berubah {formatSigned(deltaPct, 0, '%')}</h2>
        </div>
        <span className="dash-card__right">{horizon.toUpperCase()}</span>
      </div>

      <div className="whatif-slider-wrap">
        <label htmlFor="whatif-range" className="whatif-slider-label">
          Skenario perubahan konsentrasi PM2.5
          <span className="mono">{formatSigned(deltaPct, 0, '%')}</span>
        </label>
        <input
          id="whatif-range"
          type="range"
          className="whatif-range"
          min={SCENARIO_MIN}
          max={SCENARIO_MAX}
          step={5}
          value={deltaPct}
          aria-valuetext={`${formatSigned(deltaPct, 0, '%')} perubahan PM2.5`}
          onChange={(e) => setDeltaPct(Number(e.target.value))}
        />
        <div className="whatif-scale mono" aria-hidden="true">
          <span>{SCENARIO_MIN}%</span>
          <span>0%</span>
          <span>+{SCENARIO_MAX}%</span>
        </div>
      </div>

      <div className="whatif-grid">
        <div className="whatif-cell">
          <div className="whatif-cell__k">Rata-rata</div>
          <div className="whatif-cell__v mono">
            {formatPm25(sim.avgBase)} → {formatPm25(sim.avgSim)}
            <span className="whatif-cell__unit"> µg/m³</span>
          </div>
        </div>
        <div className="whatif-cell">
          <div className="whatif-cell__k">Wilayah Tidak Sehat</div>
          <div className="whatif-cell__v mono">
            {formatInt(sim.baseDist['Tidak Sehat'] ?? 0)} →{' '}
            {formatInt(sim.simDist['Tidak Sehat'] ?? 0)}
            <span className="whatif-cell__unit"> kab/kota</span>
          </div>
        </div>
        <div className="whatif-cell">
          <div className="whatif-cell__k">Pindah ke kategori lebih baik</div>
          <div className="whatif-cell__v mono whatif-cell__v--ok">
            {formatInt(sim.improved)}
            <span className="whatif-cell__unit"> wilayah</span>
          </div>
        </div>
        <div className="whatif-cell">
          <div className="whatif-cell__k">Pindah ke kategori lebih buruk</div>
          <div className="whatif-cell__v mono whatif-cell__v--warn">
            {formatInt(sim.worsened)}
            <span className="whatif-cell__unit"> wilayah</span>
          </div>
        </div>
      </div>

      <div className="whatif-dist">
        {BMKG_CATEGORIES.map((cat) => {
          const base = sim.baseDist[cat.nama] ?? 0;
          const after = sim.simDist[cat.nama] ?? 0;
          const diff = after - base;
          return (
            <div key={cat.nama} className="whatif-dist-row">
              <span className="impact-pop-row__name">
                <span
                  className="impact-pop-row__dot"
                  style={{ background: cat.fill }}
                  aria-hidden="true"
                />
                {cat.nama}
              </span>
              <span className="mono">
                {formatInt(base)} → <strong>{formatInt(after)}</strong>
                {diff !== 0 && (
                  <span className={diff > 0 ? 'delta-up' : 'delta-down'}>
                    {' '}
                    ({formatSigned(diff, 0)})
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <p className="impact-note">
        Ilustrasi linear: semua nilai PM2.5 dikalikan faktor skenario, lalu dipetakan ulang ke 3
        tingkat (Baik ≤ 15,5 · Sedang ≤ 55,4 · Tidak Sehat &gt; 55,4). Bukan prediksi model dan
        bukan klaim medis.
        {simStyle && (
          <>
            {' '}
            Rata-rata skenario: <strong>{simStyle.nama}</strong>.
          </>
        )}
      </p>
    </section>
  );
};
