import { useMemo, useState } from 'react';
import {
  formatAngka,
  formatTanggal,
  useLandingData,
  type EwsItem,
} from '../hooks/useLandingData';
import { JavaMap } from '../components/JavaMap';
import { TrendChart } from '../components/TrendChart';
import { Spark, IconArrowUpRight, IconPin, IconWind } from '../components/Marks';
import { kategoriWarna } from './Landing';

export function Dashboard() {
  const { overview, ews, tren, isLive } = useLandingData();
  const [mapMode, setMapMode] = useState<'now' | 'h1' | 'h2'>('h1');
  const [selected, setSelected] = useState<EwsItem | null>(null);

  const mapItems = useMemo(() => ews?.items ?? overview.top_h1, [ews, overview.top_h1]);
  const chartPoints = useMemo(() => tren.titik.slice(-24), [tren.titik]);
  const kategoriList = overview.kategori_bmkg;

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

  const reportDate = formatTanggal(overview.tanggal_akhir);
  const h1Date = formatTanggal(overview.tanggal_h1);

  return (
    <div className="page dashboard-page">
      <header className="dash-top">
        <div className="container dash-top__inner">
          <a className="brand brand--ink" href="/">
            <Spark className="brand__spark" />
            <span>AirGuard SDGs</span>
          </a>
          <nav className="dash-nav" aria-label="Navigasi dashboard">
            <a href="/">Beranda</a>
            <a href="#peta">Peta</a>
            <a href="#tren">Tren</a>
            <a href="#peringkat">Peringkat</a>
            <a href="#semua-wilayah">Semua Wilayah</a>
          </nav>
          <span className={`live-pill live-pill--ink ${isLive ? 'live-pill--on' : ''}`}>
            <span className="dot" />
            {isLive ? 'Data live' : 'Pratinjau'}
          </span>
        </div>
      </header>

      <section className="dash-hero">
        <div className="container dash-hero__inner">
          <div>
            <p className="eyebrow eyebrow--light">Dashboard peringatan dini · Pulau Jawa</p>
            <h1>Kondisi udara dan proyeksi H+1/H+2.</h1>
            <p className="dash-hero__meta mono">
              DATA PER {reportDate.toUpperCase()} · PREDIKSI H+1 {h1Date.toUpperCase()} · 06:00 WIB
            </p>
          </div>
          <div className="dash-kpis">
            <div className="dash-kpi">
              <span className="mono">RATA-RATA HARI INI</span>
              <strong className="mono">{avgNow == null ? '–' : formatAngka(avgNow)}</strong>
              <small>µg/m³ · 119 wilayah</small>
            </div>
            <div className="dash-kpi">
              <span className="mono">RATA-RATA H+1</span>
              <strong className="mono">{avgH1 == null ? '–' : formatAngka(avgH1)}</strong>
              <small>µg/m³ · prediksi</small>
            </div>
            <div className="dash-kpi dash-kpi--alert">
              <span className="mono">ALERT H+1</span>
              <strong className="mono">{alertH1}</strong>
              <small>wilayah &gt; 55,4 µg/m³</small>
            </div>
          </div>
        </div>
      </section>

      <main className="container dash-main">
        <div className="dash-grid" id="tren">
          <article className="dash-card dash-card--chart">
            <header className="dash-card__head">
              <div>
                <p className="mono dash-card__tag">TREN PM2.5 · JAWA TIMUR · 30 HARI</p>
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

          <article className="dash-card dash-card--rank" id="peringkat">
            <header className="dash-card__head">
              <div>
                <p className="mono dash-card__tag">PERINGKAT H+1 · {h1Date.toUpperCase()}</p>
                <h2>Wilayah prioritas</h2>
              </div>
            </header>
            <ol className="rank-list">
              {overview.top_h1.map((it, idx) => (
                <li key={it.kode_kabkota} className="rank-row">
                  <span className="rank-row__no mono">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="rank-row__main">
                    <strong>{it.nama_kabkota}</strong>
                    <small>{it.provinsi}</small>
                  </span>
                  <span className="rank-row__val mono">{formatAngka(it.pm25_h1)}</span>
                  <span
                    className="rank-chip"
                    style={{
                      background: kategoriWarna(it.kategori_h1),
                      color: kategoriTeks(it.kategori_h1),
                    }}
                  >
                    {it.kategori_h1}
                  </span>
                </li>
              ))}
            </ol>
            <footer className="dash-card__foot">
              <span>Rata-rata H+1 Pulau Jawa: {avgH1 == null ? '–' : `${formatAngka(avgH1)} µg/m³`}</span>
              <a className="dash-card__link mono" href="#semua-wilayah">
                LIHAT SEMUA WILAYAH →
              </a>
            </footer>
          </article>
        </div>

        <div className="dash-grid dash-grid--map" id="peta">
          <article className="dash-card dash-card--map">
            <header className="dash-card__head">
              <div>
                <p className="mono dash-card__tag">
                  PETA RISIKO · {mapMode === 'now' ? 'HARI INI' : mapMode === 'h1' ? 'H+1' : 'H+2'}
                </p>
                <h2>Pulau Jawa · 6 provinsi · 119 kabupaten/kota</h2>
              </div>
              <div className="map-tabs" role="tablist" aria-label="Pilih horizon peta">
                {(['now', 'h1', 'h2'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mapMode === m}
                    className={`map-tab ${mapMode === m ? 'map-tab--on' : ''}`}
                    onClick={() => {
                      setMapMode(m);
                      setSelected(null);
                    }}
                  >
                    {m === 'now' ? 'Hari ini' : m === 'h1' ? 'H+1' : 'H+2'}
                  </button>
                ))}
              </div>
            </header>
            <div className="map-card__canvas">
              <JavaMap
                items={mapItems}
                variant="detail"
                colorBy={mapMode}
                selectedKode={selected?.kode_kabkota ?? null}
                onSelect={setSelected}
              />
            </div>
            {selected && (
              <div className="map-selected">
                <div>
                  <span className="mono map-selected__label">WILAYAH TERPILIH</span>
                  <strong>{selected.nama_kabkota}</strong>
                  <small>{selected.provinsi}</small>
                </div>
                <div className="map-selected__vals">
                  <div>
                    <small>Hari ini</small>
                    <span className="mono">{formatAngka(selected.pm25_hari_ini)}</span>
                    <em style={{ background: kategoriWarna(selected.kategori_hari_ini) }}>
                      {selected.kategori_hari_ini}
                    </em>
                  </div>
                  <div>
                    <small>H+1</small>
                    <span className="mono">{formatAngka(selected.pm25_h1)}</span>
                    <em style={{ background: kategoriWarna(selected.kategori_h1) }}>
                      {selected.kategori_h1 ?? '-'}
                    </em>
                  </div>
                  <div>
                    <small>H+2</small>
                    <span className="mono">{formatAngka(selected.pm25_h2)}</span>
                    <em style={{ background: kategoriWarna(selected.kategori_h2) }}>
                      {selected.kategori_h2 ?? '-'}
                    </em>
                  </div>
                </div>
              </div>
            )}
            <footer className="map-card__legend">
              {kategoriList.map((k) => (
                <span key={k.nama_kategori}>
                  <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                  {k.nama_kategori}
                </span>
              ))}
              <span className="map-card__scope mono">Klik kab/kota untuk detail</span>
            </footer>
          </article>

          <aside className="dash-card dash-card--dist">
            <header className="dash-card__head">
              <div>
                <p className="mono dash-card__tag">DISTRIBUSI H+1</p>
                <h2>Sebaran kategori</h2>
              </div>
              <span className="map-card__date mono">{h1Date}</span>
            </header>
            <p className="dist-big">
              <span className="mono">{alertH1}</span>
              <span>wilayah di atas ambang Tidak Sehat</span>
            </p>
            <ul className="dist-list">
              {kategoriList.map((k) => {
                const count = overview.distribusi_h1[k.nama_kategori] ?? 0;
                const pct = Math.round((count / overview.total_wilayah) * 100);
                return (
                  <li key={k.nama_kategori}>
                    <div className="dist-list__top">
                      <span>
                        <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                        {k.nama_kategori}
                      </span>
                      <span className="mono">
                        {count} · {pct}%
                      </span>
                    </div>
                    <div className="dist-bar">
                      <span
                        style={{
                          width: `${Math.max(pct, count > 0 ? 3 : 0)}%`,
                          background: kategoriWarna(k.nama_kategori),
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="disclaimer-compact">
              <IconWind />
              <span>
                Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran. Bukan klaim medis.
              </span>
            </div>
          </aside>
        </div>

        <article className="dash-card dash-table-card" id="semua-wilayah">
          <header className="dash-card__head">
            <div>
              <p className="mono dash-card__tag">TABEL EWS · H+1</p>
              <h2>Semua wilayah Pulau Jawa</h2>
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
      </main>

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
    </div>
  );
}

export function kategoriTeks(nama: string | null): string {
  if (nama === 'Sedang' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya') {
    return '#FFFFFF';
  }
  return '#14212B';
}
