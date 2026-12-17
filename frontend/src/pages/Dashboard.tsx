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

type Tab = 'peta' | 'tren' | 'peringkat' | 'wilayah';
type Mode = 'now' | 'h1' | 'h2';

const TABS: { id: Tab; label: string }[] = [
  { id: 'peta', label: 'Peta' },
  { id: 'tren', label: 'Tren' },
  { id: 'peringkat', label: 'Peringkat' },
  { id: 'wilayah', label: 'Semua Wilayah' },
];

const MODES: { id: Mode; label: string; tag: string }[] = [
  { id: 'now', label: 'Aktual', tag: 'AKTUAL (d0)' },
  { id: 'h1', label: 'Besok', tag: 'BESOK (d1)' },
  { id: 'h2', label: 'Lusa', tag: 'LUSA (d2)' },
];

const LAYERS: { id: 'sat' | 'risk' | 'label'; label: string }[] = [
  { id: 'sat', label: 'Citra satelit' },
  { id: 'risk', label: 'Risiko' },
  { id: 'label', label: 'Label' },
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
  const [layers, setLayers] = useState({ sat: true, risk: true, label: true });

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
          <section
            className={`sat-map ${layers.sat ? '' : 'sat-map--paper'}`}
            aria-label="Peta risiko wilayah Pulau Jawa"
          >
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
                basemap={layers.sat ? 'satellite' : 'paper'}
                showRisk={layers.risk}
                showLabels={layers.label}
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

            <div className="sat-control sat-control--layers" aria-label="Layer peta">
              {LAYERS.map((l) => (
                <label key={l.id} className="sat-toggle">
                  <input
                    type="checkbox"
                    checked={layers[l.id]}
                    onChange={(e) => setLayers((prev) => ({ ...prev, [l.id]: e.target.checked }))}
                  />
                  <span className="sat-toggle__box" aria-hidden="true">
                    ✓
                  </span>
                  {l.label}
                </label>
              ))}
            </div>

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
                <span className="mono map-detail__label">WILAYAH TERPILIH</span>
                <strong>{selected.nama_kabkota}</strong>
                <small>{selected.provinsi}</small>
                <div className="map-detail__rows">
                  {MODES.map((m) => {
                    const kat = kategoriMode(selected, m.id);
                    return (
                      <div key={m.id} className={m.id === mapMode ? 'is-active' : ''}>
                        <span>{m.label}</span>
                        <b className="mono">{formatAngka(nilaiMode(selected, m.id))}</b>
                        <em style={{ background: kategoriWarna(kat) }}>{kat ?? '-'}</em>
                      </div>
                    );
                  })}
                </div>
                {(mapMode === 'h1'
                  ? selected.rekomendasi_h1
                  : mapMode === 'h2'
                    ? selected.rekomendasi_h2
                    : null) && (
                  <p className="map-detail__note">
                    {mapMode === 'h1' ? selected.rekomendasi_h1 : selected.rekomendasi_h2}
                  </p>
                )}
              </aside>
            )}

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
              <p className="sat-legend__note">Angka lingkaran = rata-rata PM2.5 provinsi (µg/m³).</p>
              <p className="sat-legend__disc">
                Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran. Bukan klaim medis.
              </p>
            </aside>
          </section>
        )}

        {tab === 'tren' && (
          <section className="dash-panel" aria-label="Tren kualitas udara">
            <header className="panel-head">
              <div>
                <p className="mono dash-card__tag">TREN PM2.5 · {tren.nama_wilayah.toUpperCase()} · 30 HARI</p>
                <h1>Aktual vs prediksi</h1>
                <p className="panel-head__meta mono">
                  DATA PER {reportDate.toUpperCase()} · H+1 {h1Date.toUpperCase()} · H+2 {h2Date.toUpperCase()} · 06:00 WIB
                </p>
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

            <div className="dash-stat-row">
              <div className="dash-stat">
                <span className="mono">RATA-RATA HARI INI</span>
                <strong className="mono">{avgNow == null ? '–' : formatAngka(avgNow)}</strong>
                <small>µg/m³ · 119 wilayah</small>
              </div>
              <div className="dash-stat">
                <span className="mono">RATA-RATA H+1</span>
                <strong className="mono">{avgH1 == null ? '–' : formatAngka(avgH1)}</strong>
                <small>µg/m³ · prediksi</small>
              </div>
              <div className="dash-stat dash-stat--alert">
                <span className="mono">ALERT H+1</span>
                <strong className="mono">{alertH1}</strong>
                <small>wilayah &gt; 55,4 µg/m³</small>
              </div>
            </div>

            <article className="dash-card dash-card--chart">
              <TrendChart points={chartPoints} batasBahaya={tren.batas_bahaya} />
              <footer className="dash-card__foot">
                <span>Pita redup = rentang ketidakpastian H+1</span>
                <span className="mono">Ambang Tidak Sehat 55,4 µg/m³</span>
              </footer>
            </article>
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
                Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran. Bukan klaim medis.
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
