import { useMemo, useState } from 'react';
import {
  formatAngka,
  formatTanggal,
  formatTanggalPendek,
  useLandingData,
  type EwsItem,
} from '../hooks/useLandingData';
import { JavaMap } from '../components/JavaMap';
import { TrendChart } from '../components/TrendChart';
import { Spark, IconArrowUpRight, IconPin } from '../components/Marks';
import { kategoriWarna } from './Landing';

type Tab = 'peta' | 'analisis' | 'peringkat' | 'wilayah';
type Mode = 'now' | 'h1' | 'h2';

const TABS: { id: Tab; label: string }[] = [
  { id: 'peta', label: 'Peta' },
  { id: 'analisis', label: 'Analisis' },
  { id: 'peringkat', label: 'Peringkat' },
  { id: 'wilayah', label: 'Semua Wilayah' },
];

const MODES: { id: Mode; label: string; tag: string }[] = [
  { id: 'now', label: 'Aktual', tag: 'AKTUAL (d0)' },
  { id: 'h1', label: 'Besok', tag: 'BESOK (d1)' },
  { id: 'h2', label: 'Lusa', tag: 'LUSA (d2)' },
];

function nilaiMode(it: EwsItem, mode: Mode): number | null {
  return mode === 'now' ? it.pm25_hari_ini : mode === 'h1' ? it.pm25_h1 : it.pm25_h2;
}

function kategoriMode(it: EwsItem, mode: Mode): string | null {
  return mode === 'now'
    ? it.kategori_hari_ini
    : mode === 'h1'
      ? it.kategori_h1
      : it.kategori_h2;
}

export function Dashboard() {
  const { overview, ews, tren, isLive } = useLandingData();
  const [tab, setTab] = useState<Tab>('peta');
  const [mapMode, setMapMode] = useState<Mode>('h1');
  const [selected, setSelected] = useState<EwsItem | null>(null);
  const [showTop5, setShowTop5] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(max-width: 760px)').matches,
  );

  const mapItems = useMemo(() => ews?.items ?? overview.top_h1, [ews, overview.top_h1]);
  const chartPoints = useMemo(() => tren.titik.slice(-24), [tren.titik]);
  const kategoriList = overview.kategori_bmkg;

  const distribusi = useMemo(() => {
    const fromEws: Record<string, number> = {};
    if (ews) {
      for (const it of ews.items) {
        const k = kategoriMode(it, mapMode);
        if (k) fromEws[k] = (fromEws[k] ?? 0) + 1;
      }
      return fromEws;
    }
    return mapMode === 'now'
      ? overview.distribusi_hari_ini
      : mapMode === 'h1'
        ? overview.distribusi_h1
        : overview.distribusi_h2;
  }, [ews, mapMode, overview.distribusi_hari_ini, overview.distribusi_h1, overview.distribusi_h2]);

  const avgNow = useMemo(() => {
    if (!ews || ews.items.length === 0) return null;
    return ews.items.reduce((acc, it) => acc + it.pm25_hari_ini, 0) / ews.items.length;
  }, [ews]);

  const avgH1 = useMemo(() => {
    if (!ews || ews.items.length === 0) return null;
    const vals = ews.items.map((it) => it.pm25_h1).filter((v): v is number => v != null);
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [ews]);

  const alertH1 = useMemo(() => {
    if (ews) return ews.items.filter((it) => (it.pm25_h1 ?? 0) > 55.4).length;
    return Object.entries(overview.distribusi_h1)
      .filter(([nama]) => nama === 'Tidak Sehat' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya')
      .reduce((sum, [, n]) => sum + n, 0);
  }, [ews, overview.distribusi_h1]);

  const ranking = useMemo(
    () =>
      [...(ews?.items ?? overview.top_h1)]
        .filter((it) => nilaiMode(it, mapMode) != null)
        .sort((a, b) => (nilaiMode(b, mapMode) ?? 0) - (nilaiMode(a, mapMode) ?? 0)),
    [ews, overview.top_h1, mapMode],
  );

  const avgH2 = useMemo(() => {
    if (!ews || ews.items.length === 0) return null;
    const vals = ews.items.map((it) => it.pm25_h2).filter((v): v is number => v != null);
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [ews]);

  const alertNow = useMemo(
    () => (ews ? ews.items.filter((it) => it.pm25_hari_ini > 55.4).length : 0),
    [ews],
  );

  const provStats = useMemo(() => {
    const agg = new Map<string, { sum: number; n: number; sumNow: number }>();
    for (const it of ews?.items ?? []) {
      const v = nilaiMode(it, mapMode);
      if (v == null) continue;
      const cur = agg.get(it.provinsi) ?? { sum: 0, n: 0, sumNow: 0 };
      cur.sum += v;
      cur.sumNow += it.pm25_hari_ini;
      cur.n += 1;
      agg.set(it.provinsi, cur);
    }
    return [...agg.entries()]
      .map(([provinsi, a]) => ({
        provinsi,
        avg: a.sum / a.n,
        avgNow: a.sumNow / a.n,
        n: a.n,
      }))
      .sort((a, b) => b.avg - a.avg);
  }, [ews, mapMode]);

  const risers = useMemo(
    () =>
      [...(ews?.items ?? [])]
        .filter((it) => it.pm25_h1 != null)
        .map((it) => ({ it, delta: (it.pm25_h1 ?? 0) - it.pm25_hari_ini }))
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 5),
    [ews],
  );

  const topH1 = useMemo(
    () =>
      [...(ews?.items ?? [])]
        .filter((it) => it.pm25_h1 != null)
        .sort((a, b) => (b.pm25_h1 ?? 0) - (a.pm25_h1 ?? 0))[0] ?? null,
    [ews],
  );

  const totalWilayah = ews?.items.length ?? overview.total_wilayah;
  const deltaAvg =
    avgNow != null && avgH1 != null && avgNow > 0 ? ((avgH1 - avgNow) / avgNow) * 100 : null;
  const pctOf = (n: number) => (totalWilayah > 0 ? (n / totalWilayah) * 100 : 0);

  const reportDate = formatTanggal(overview.tanggal_akhir);
  const h1Date = formatTanggal(overview.tanggal_h1);
  const h2Date = formatTanggal(overview.tanggal_h2);

  const modeDate: Record<Mode, string> = { now: reportDate, h1: h1Date, h2: h2Date };
  const modeDateShort: Record<Mode, string> = {
    now: formatTanggalPendek(overview.tanggal_akhir),
    h1: overview.tanggal_h1 ? formatTanggalPendek(overview.tanggal_h1) : '-',
    h2: overview.tanggal_h2 ? formatTanggalPendek(overview.tanggal_h2) : '-',
  };
  const modeLabel: Record<Mode, string> = { now: 'Hari ini', h1: 'Besok', h2: 'Lusa' };

  const selVal = selected ? nilaiMode(selected, mapMode) : null;
  const selKat = selected ? kategoriMode(selected, mapMode) : null;
  const selKatInfo = kategoriList.find((k) => k.nama_kategori === selKat);
  const selNote =
    mapMode === 'h1'
      ? selected?.rekomendasi_h1
      : mapMode === 'h2'
        ? selected?.rekomendasi_h2
        : selKatInfo?.rekomendasi_kesehatan;

  return (
    <div className="page dashboard-page">
      <header className="dash-top">
        <div className="container dash-top__inner">
          <a className="brand brand--ink" href="/">
            <Spark className="brand__spark" />
            <span>AirGuard SDGs</span>
          </a>
          <nav className="dash-tabs" role="tablist" aria-label="Navigasi dashboard">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`dash-tab ${tab === t.id ? 'dash-tab--on' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div className="dash-top__side">
            <span className={`dash-status ${isLive ? 'dash-status--live' : ''}`}>
              <i />
              {isLive ? 'DATA LIVE' : 'PRATINJAU'} · {reportDate.toUpperCase()}
            </span>
            <a
              className="dash-top__link"
              href="https://t.me/airguard_jawa_ews_bot"
              target="_blank"
              rel="noreferrer"
            >
              Telegram
            </a>
          </div>
        </div>
      </header>

      <main className={tab === 'peta' ? 'dash-main dash-main--map' : 'dash-main dash-main--wide'}>
        {tab === 'peta' && (
          <section className="sat-map" aria-label="Peta risiko wilayah Pulau Jawa">
            <div className="sat-map__stage">
              <JavaMap
                items={mapItems}
                variant="detail"
                colorBy={mapMode}
                selectedKode={selected?.kode_kabkota ?? null}
                onSelect={(it) =>
                  setSelected((prev) =>
                    prev?.kode_kabkota === it.kode_kabkota ? null : it,
                  )
                }
                onClear={() => setSelected(null)}
                basemap="satellite"
                interactive
              />
            </div>

            <div className="sat-control sat-control--horizon" role="tablist" aria-label="Pilih horizon peta">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mapMode === m.id}
                  className={`sat-horizon ${mapMode === m.id ? 'sat-horizon--on' : ''}`}
                  onClick={() => {
                    setMapMode(m.id);
                    setSelected(null);
                  }}
                >
                  <span>{m.label.toUpperCase()}</span>
                  <small className="mono">{modeDateShort[m.id].toUpperCase()}</small>
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`sat-panel-toggle ${showTop5 ? 'sat-panel-toggle--on' : ''}`}
              aria-expanded={showTop5}
              onClick={() => setShowTop5((v) => !v)}
            >
              {showTop5 ? 'Sembunyikan Top 5' : 'Tampilkan Top 5'}
            </button>

            {selected && (
              <aside className="map-detail map-detail--float" aria-label="Detail wilayah terpilih">
                <button
                  type="button"
                  className="map-detail__close"
                  aria-label="Tutup detail wilayah"
                  onClick={() => setSelected(null)}
                >
                  ×
                </button>
                <span className="mono map-detail__label">
                  {modeLabel[mapMode].toUpperCase()} · {modeDate[mapMode].toUpperCase()}
                </span>
                <strong>{selected.nama_kabkota}</strong>
                <small>{selected.provinsi}</small>
                <div className="map-detail__hero">
                  <div>
                    <b className="mono">{formatAngka(selVal)}</b>
                    <span className="mono">µg/m³</span>
                  </div>
                  <em style={{ background: kategoriWarna(selKat), color: kategoriTeks(selKat) }}>
                    {selKat ?? '-'}
                  </em>
                </div>
                {selKatInfo && (
                  <p className="map-detail__range mono">
                    Kisaran kategori {selKatInfo.batas_bawah.toLocaleString('id-ID')}–
                    {selKatInfo.batas_atas == null
                      ? '∞'
                      : selKatInfo.batas_atas.toLocaleString('id-ID')}{' '}
                    µg/m³
                  </p>
                )}
                {selNote && <p className="map-detail__note">{selNote}</p>}
                <div className="map-detail__rows">
                  {MODES.map((m) => {
                    const kat = kategoriMode(selected, m.id);
                    return (
                      <div key={m.id} className={m.id === mapMode ? 'is-active' : ''}>
                        <span>{m.label}</span>
                        <b className="mono">{formatAngka(nilaiMode(selected, m.id))}</b>
                        <em style={{ background: kategoriWarna(kat), color: kategoriTeks(kat) }}>
                          {kat ?? '-'}
                        </em>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}

            <p className="sat-map__disc">
              Data PM2.5: Open-Meteo (model). Kategori: BMKG/ISPU. Bukan klaim medis.
            </p>

            {showTop5 && (
              <aside className="sat-legend">
                <header className="sat-legend__head">
                  <div>
                    <span className="mono sat-legend__tag">TOP 5 WILAYAH · {modeLabel[mapMode].toUpperCase()}</span>
                    <strong>Pulau Jawa</strong>
                  </div>
                  <span className="mono sat-legend__scope">6 PROVINSI · 119 KAB/KOTA</span>
                </header>
                <ol className="sat-top5">
                  {ranking.slice(0, 5).map((it, i) => (
                    <li key={it.kode_kabkota}>
                      <span className="mono sat-top5__no">{i + 1}</span>
                      <span className="sat-top5__name">{it.nama_kabkota}</span>
                      <i style={{ background: kategoriWarna(kategoriMode(it, mapMode)) }} />
                      <b className="mono">{formatAngka(nilaiMode(it, mapMode), 0)}</b>
                    </li>
                  ))}
                </ol>
                <div className="sat-legend__cats">
                  {kategoriList.map((k) => (
                    <span key={k.nama_kategori}>
                      <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                      {k.nama_kategori}
                      <b className="mono">{distribusi[k.nama_kategori] ?? 0}</b>
                    </span>
                  ))}
                </div>
                <p className="sat-legend__disc">Data: Open-Meteo · Kategori: BMKG/ISPU.</p>
              </aside>
            )}
          </section>
        )}

        {tab === 'analisis' && (
          <section className="dash-panel" aria-label="Analisis kualitas udara">
            <header className="panel-head">
              <div>
                <p className="mono dash-card__tag">ANALISIS PM2.5 · PULAU JAWA · 6 PROVINSI · 119 KAB/KOTA</p>
                <h1>Kondisi udara Pulau Jawa</h1>
                <p className="panel-head__meta mono">
                  DATA PER {reportDate.toUpperCase()} · H+1 {h1Date.toUpperCase()} · H+2 {h2Date.toUpperCase()} · 06:00 WIB
                </p>
              </div>
              <div className="map-tabs" role="tablist" aria-label="Pilih horizon analisis">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={mapMode === m.id}
                    className={`map-tab ${mapMode === m.id ? 'map-tab--on' : ''}`}
                    onClick={() => setMapMode(m.id)}
                  >
                    {m.tag}
                  </button>
                ))}
              </div>
            </header>

            <div className="dash-stat-row dash-stat-row--4">
              <div className="dash-stat">
                <span className="mono">RATA-RATA HARI INI</span>
                <strong className="mono">{avgNow == null ? '–' : formatAngka(avgNow)}</strong>
                <small>µg/m³ · {totalWilayah} wilayah</small>
              </div>
              <div className="dash-stat">
                <span className="mono">PREDIKSI BESOK (H+1)</span>
                <strong className="mono">{avgH1 == null ? '–' : formatAngka(avgH1)}</strong>
                <small>
                  {deltaAvg == null ? (
                    'µg/m³ · prediksi model'
                  ) : (
                    <>
                      <b className={deltaAvg >= 0 ? 'delta delta--up' : 'delta delta--down'}>
                        {deltaAvg >= 0 ? '▲' : '▼'} {formatAngka(Math.abs(deltaAvg))}%
                      </b>{' '}
                      vs hari ini
                    </>
                  )}
                </small>
              </div>
              <div className="dash-stat dash-stat--alert">
                <span className="mono">WILAYAH WASPADA H+1</span>
                <strong className="mono">{alertH1}</strong>
                <small>
                  {alertH1 === 0 ? 'tidak ada wilayah > 55,4 µg/m³' : `dari ${totalWilayah} · > 55,4 µg/m³`}
                </small>
              </div>
              <div className="dash-stat">
                <span className="mono">PREDIKSI LUSA (H+2)</span>
                <strong className="mono">{avgH2 == null ? '–' : formatAngka(avgH2)}</strong>
                <small>µg/m³ · prediksi model</small>
              </div>
            </div>

            <article className="insight-card" aria-label="Intisari kondisi udara">
              <span className="mono insight-card__tag">INTISARI</span>
              <p>
                {avgNow != null && avgH1 != null ? (
                  <>
                    Rata-rata PM2.5 Pulau Jawa diprediksi{' '}
                    <b>
                      {avgH1 >= avgNow ? 'naik' : 'turun'}{' '}
                      {formatAngka(Math.abs(deltaAvg ?? 0))}%
                    </b>{' '}
                    besok, dari {formatAngka(avgNow)} ke {formatAngka(avgH1)} µg/m³.{' '}
                  </>
                ) : (
                  'Data prediksi rata-rata Pulau Jawa belum lengkap. '
                )}
                {topH1 && (
                  <>
                    Titik tertinggi H+1 ada di <b>{topH1.nama_kabkota}</b> ({formatAngka(topH1.pm25_h1)} µg/m³,{' '}
                    {topH1.kategori_h1 ?? '-'}).{' '}
                  </>
                )}
                {alertH1 > 0 ? (
                  <>
                    Sebanyak <b>{alertH1} wilayah</b> masuk kategori Tidak Sehat atau lebih buruk besok
                    ({alertNow} wilayah hari ini).
                  </>
                ) : (
                  'Tidak ada wilayah yang melampaui ambang Tidak Sehat besok.'
                )}
              </p>
            </article>

            <div className="analysis-grid">
              <article className="dash-card dash-card--chart">
                <header className="panel-head panel-head--tight">
                  <div>
                    <p className="mono dash-card__tag">
                      TREN 30 HARI · {tren.nama_wilayah.toUpperCase()}
                    </p>
                    <h2>Aktual vs prediksi</h2>
                  </div>
                  <div className="chart-legend" aria-label="Legenda grafik">
                    <span>
                      <i className="line-key line-key--actual" /> Aktual
                    </span>
                    <span>
                      <i className="line-key line-key--h1" /> H+1
                    </span>
                    <span>
                      <i className="line-key line-key--h2" /> H+2
                    </span>
                  </div>
                </header>
                <TrendChart points={chartPoints} batasBahaya={tren.batas_bahaya} />
                <footer className="dash-card__foot">
                  <span>Pita redup = rentang ketidakpastian H+1</span>
                  <span className="mono">Ambang Tidak Sehat 55,4 µg/m³</span>
                </footer>
              </article>

              <article className="dash-card dash-comp">
                <header className="panel-head panel-head--tight">
                  <div>
                    <p className="mono dash-card__tag">KOMPOSISI RISIKO · {modeLabel[mapMode].toUpperCase()}</p>
                    <h2>Sebaran kategori</h2>
                  </div>
                  <span className="mono dash-comp__total">{totalWilayah} wilayah</span>
                </header>
                <div className="dist-rows">
                  {kategoriList.map((k) => {
                    const n = distribusi[k.nama_kategori] ?? 0;
                    const pct = pctOf(n);
                    return (
                      <div key={k.nama_kategori} className="dist-row">
                        <div className="dist-row__head">
                          <span>
                            <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                            {k.nama_kategori}
                          </span>
                          <b className="mono">
                            {n} <small>{formatAngka(pct, 0)}%</small>
                          </b>
                        </div>
                        <div className="dist-row__track">
                          <span
                            style={{
                              width: `${Math.max(pct, n > 0 ? 2 : 0)}%`,
                              background: kategoriWarna(k.nama_kategori),
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="dash-comp__note">
                  {modeLabel[mapMode]}: {distribusi['Tidak Sehat'] ?? 0} wilayah Tidak Sehat,{' '}
                  {(distribusi['Sangat Tidak Sehat'] ?? 0) + (distribusi['Berbahaya'] ?? 0)} wilayah di atasnya.
                  Ambang BMKG/ISPU.
                </p>
              </article>
            </div>

            <div className="analysis-grid analysis-grid--even">
              <article className="dash-card dash-comp">
                <header className="panel-head panel-head--tight">
                  <div>
                    <p className="mono dash-card__tag">RATA-RATA PROVINSI · {modeDate[mapMode].toUpperCase()}</p>
                    <h2>Provinsi paling terdampak</h2>
                  </div>
                </header>
                <div className="prov-list">
                  {provStats.map((p, i) => {
                    const max = provStats[0]?.avg ?? 1;
                    return (
                      <div key={p.provinsi} className="prov-row">
                        <span className="mono prov-row__no">{i + 1}</span>
                        <span className="prov-row__name">
                          <strong>{p.provinsi}</strong>
                          <small>{p.n} wilayah</small>
                        </span>
                        <span className="prov-row__bar">
                          <i
                            style={{
                              width: `${Math.max((p.avg / max) * 100, 4)}%`,
                              background: kategoriWarna(
                                p.avg <= 15.5
                                  ? 'Baik'
                                  : p.avg <= 55.4
                                    ? 'Sedang'
                                    : p.avg <= 150.4
                                      ? 'Tidak Sehat'
                                      : p.avg <= 250.4
                                        ? 'Sangat Tidak Sehat'
                                        : 'Berbahaya',
                              ),
                            }}
                          />
                        </span>
                        <span className="mono prov-row__val">{formatAngka(p.avg)}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="dash-comp__note">
                  Rata-rata PM2.5 tiap provinsi dalam µg/m³. Pilih horizon di atas untuk membandingkan.
                </p>
              </article>

              <article className="dash-card dash-comp">
                <header className="panel-head panel-head--tight">
                  <div>
                    <p className="mono dash-card__tag">PERINGATAN DINI · H+1 VS HARI INI</p>
                    <h2>Kenaikan tertinggi</h2>
                  </div>
                </header>
                <div className="riser-list">
                  {risers.map(({ it, delta }, i) => (
                    <div key={it.kode_kabkota} className="riser-row">
                      <span className="mono prov-row__no">{i + 1}</span>
                      <span className="prov-row__name">
                        <strong>{it.nama_kabkota}</strong>
                        <small>{it.provinsi}</small>
                      </span>
                      <span className="riser-row__vals mono">
                        {formatAngka(it.pm25_hari_ini)} → {formatAngka(it.pm25_h1)}
                      </span>
                      <span
                        className="riser-row__delta mono"
                        style={{ color: delta > 0 ? '#c43d1e' : '#1b7a58' }}
                      >
                        {delta > 0 ? '+' : ''}
                        {formatAngka(delta)}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="dash-comp__note">
                  Selisih prediksi H+1 terhadap nilai hari ini (µg/m³) — wilayah dengan lonjakan terbesar.
                </p>
                <button
                  type="button"
                  className="dash-card__link mono"
                  onClick={() => setTab('peringkat')}
                >
                  LIHAT PERINGKAT LENGKAP →
                </button>
              </article>
            </div>
          </section>
        )}

        {tab === 'peringkat' && (
          <section className="dash-panel" aria-label="Peringkat wilayah">
            <article className="dash-card">
              <header className="panel-head">
                <div>
                  <p className="mono dash-card__tag">
                    PERINGKAT WILAYAH · {modeDate[mapMode].toUpperCase()}
                  </p>
                  <h1>Wilayah prioritas</h1>
                </div>
                <div className="map-tabs" role="tablist" aria-label="Pilih horizon peringkat">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={mapMode === m.id}
                      className={`map-tab ${mapMode === m.id ? 'map-tab--on' : ''}`}
                      onClick={() => setMapMode(m.id)}
                    >
                      {m.tag}
                    </button>
                  ))}
                </div>
              </header>
              <ol className="rank-list">
                {ranking.slice(0, 20).map((it, idx) => {
                  const kat = kategoriMode(it, mapMode);
                  return (
                    <li key={it.kode_kabkota} className="rank-row">
                      <span className="rank-row__no mono">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="rank-row__main">
                        <strong>{it.nama_kabkota}</strong>
                        <small>{it.provinsi}</small>
                      </span>
                      <span className="rank-row__val mono">{formatAngka(nilaiMode(it, mapMode))}</span>
                      <span
                        className="rank-chip"
                        style={{
                          background: kategoriWarna(kat),
                          color: kategoriTeks(kat),
                        }}
                      >
                        {kat ?? '-'}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <footer className="dash-card__foot">
                <span>Rata-rata H+1 Pulau Jawa: {avgH1 == null ? '–' : `${formatAngka(avgH1)} µg/m³`}</span>
                <button type="button" className="dash-card__link mono" onClick={() => setTab('wilayah')}>
                  LIHAT SEMUA WILAYAH →
                </button>
              </footer>
            </article>
          </section>
        )}

        {tab === 'wilayah' && (
          <section className="dash-panel" aria-label="Semua wilayah Pulau Jawa">
            <article className="dash-card dash-table-card">
              <header className="panel-head">
                <div>
                  <p className="mono dash-card__tag">TABEL EWS · PULAU JAWA · 6 PROVINSI</p>
                  <h1>Semua wilayah Pulau Jawa</h1>
                </div>
                <span className="map-card__date mono">{ews?.items.length ?? overview.total_wilayah} wilayah</span>
              </header>
              <div className="table-scroll">
                <table className="ews-table">
                  <thead>
                    <tr>
                      <th>Kabupaten/Kota</th>
                      <th>Provinsi</th>
                      <th className="num">Hari ini</th>
                      <th>Kategori</th>
                      <th className="num">H+1</th>
                      <th>Kategori H+1</th>
                      <th className="num">H+2</th>
                      <th>Kategori H+2</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ews?.items ?? overview.top_h1).map((it) => (
                      <tr key={it.kode_kabkota}>
                        <td className="strong">{it.nama_kabkota}</td>
                        <td>{it.provinsi}</td>
                        <td className="num mono">{formatAngka(it.pm25_hari_ini)}</td>
                        <td>
                          <span
                            className="cat-chip"
                            style={{
                              background: kategoriWarna(it.kategori_hari_ini),
                              color: kategoriTeks(it.kategori_hari_ini),
                            }}
                          >
                            {it.kategori_hari_ini}
                          </span>
                        </td>
                        <td className="num mono">{formatAngka(it.pm25_h1)}</td>
                        <td>
                          {it.kategori_h1 && (
                            <span
                              className="cat-chip"
                              style={{
                                background: kategoriWarna(it.kategori_h1),
                                color: kategoriTeks(it.kategori_h1),
                              }}
                            >
                              {it.kategori_h1}
                            </span>
                          )}
                        </td>
                        <td className="num mono">{formatAngka(it.pm25_h2)}</td>
                        <td>
                          {it.kategori_h2 && (
                            <span
                              className="cat-chip"
                              style={{
                                background: kategoriWarna(it.kategori_h2),
                                color: kategoriTeks(it.kategori_h2),
                              }}
                            >
                              {it.kategori_h2}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <div className="dash-bottom-cta">
              <div>
                <p className="eyebrow">Notifikasi Telegram · @airguard_jawa_ews_bot</p>
                <h2>Terima ringkasan wilayah Anda setiap 06:00 WIB.</h2>
              </div>
              <div className="dash-bottom-cta__actions">
                <a
                  className="btn btn--solid btn--lg"
                  href="https://t.me/airguard_jawa_ews_bot"
                  target="_blank"
                  rel="noreferrer"
                >
                  Mulai di Telegram
                  <IconArrowUpRight />
                </a>
                <a className="btn btn--ghost btn--lg" href="/">
                  <IconPin /> Kembali ke beranda
                </a>
              </div>
            </div>
          </section>
        )}
      </main>

      {tab !== 'peta' && (
        <footer className="footer footer--compact">
          <div className="container footer-bottom">
            <div>
              <p>Sumber data: Open-Meteo · Kategori: BMKG/ISPU</p>
              <p className="footer-disclaimer">
                Data PM2.5: Open-Meteo (model). Kategori: BMKG/ISPU. Bukan klaim medis.
              </p>
            </div>
            <span className="mono">© 2026 AirGuard SDGs</span>
          </div>
        </footer>
      )}
    </div>
  );
}

export function kategoriTeks(nama: string | null): string {
  if (nama === 'Sedang' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya') {
    return '#FFFFFF';
  }
  return '#14212B';
}
