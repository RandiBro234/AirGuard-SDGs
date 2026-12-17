import { useMemo } from 'react';
import {
  formatAngka,
  formatTanggal,
  useLandingData,
  type EwsItem,
} from './hooks/useLandingData';
import { JavaMap, type MapPoint } from './components/JavaMap';
import { TrendChart } from './components/TrendChart';
import {
  ContourBackdrop,
  HeroScribbleLeft,
  HeroScribbleRight,
  IconActivity,
  IconArrowRight,
  IconArrowUpRight,
  IconBell,
  IconLayers,
  IconLeaf,
  IconPin,
  IconWind,
  Spark,
} from './components/Marks';

const FEATURES = [
  {
    no: '01',
    title: 'Peringatan Dini H+1 & H+2',
    desc: 'Prediksi angka dan kategori risiko dua hari ke depan untuk 119 kabupaten/kota.',
    icon: <IconBell />,
    href: '#dashboard',
  },
  {
    no: '02',
    title: 'Peta Risiko Hotspot',
    desc: 'Pemantauan sel risiko spasial dan titik panas Pulau Jawa, bukan pulau lain.',
    icon: <IconLayers />,
    href: '#peta',
  },
  {
    no: '03',
    title: 'Proyeksi Musiman',
    desc: 'Pola bulanan dan kalender risiko untuk perencanaan jangka menengah.',
    icon: <IconActivity />,
    href: '#fitur',
  },
  {
    no: '04',
    title: 'Telegram Berbasis GPS',
    desc: 'Bagikan lokasi, terima laporan personal setiap pukul 06:00 WIB.',
    icon: <IconPin />,
    href: '#telegram',
  },
];

function toMapPoints(items: EwsItem[]): MapPoint[] {
  return items.slice(0, 4).map((it) => ({
    id: it.kode_kabkota,
    nama: it.nama_kabkota,
    provinsi: it.provinsi,
    kategori: it.kategori_h1,
    value: it.pm25_h1,
    lat: it.latitude,
    lon: it.longitude,
  }));
}

function App() {
  const { overview, ews, tren, isLive } = useLandingData();

  const mapPoints = useMemo(() => toMapPoints(overview.top_h1), [overview.top_h1]);
  const top = overview.top_h1[0];

  const avgNow = useMemo(() => {
    if (!ews || ews.items.length === 0) return 46.5;
    return ews.items.reduce((acc, it) => acc + it.pm25_hari_ini, 0) / ews.items.length;
  }, [ews]);

  const avgH1 = useMemo(() => {
    if (!ews || ews.items.length === 0) return 49.8;
    const vals = ews.items.map((it) => it.pm25_h1).filter((v): v is number => v != null);
    if (vals.length === 0) return 49.8;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [ews]);

  const alertH1 = useMemo(() => {
    if (ews) {
      return ews.items.filter((it) => (it.pm25_h1 ?? 0) > 55.4).length;
    }
    return Object.entries(overview.distribusi_h1)
      .filter(([nama]) => nama === 'Tidak Sehat' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya')
      .reduce((sum, [, n]) => sum + n, 0);
  }, [ews, overview.distribusi_h1]);

  const kategoriList = overview.kategori_bmkg;
  const chartPoints = useMemo(() => tren.titik.slice(-24), [tren.titik]);
  const reportDate = formatTanggal(overview.tanggal_akhir);
  const h1Date = formatTanggal(overview.tanggal_h1);

  return (
    <div className="page">
      <section className="hero-shell" id="beranda">
        <nav className="nav-pill" aria-label="Navigasi utama">
          <div className="nav-pill__links nav-pill__links--left">
            <a href="#beranda">Beranda</a>
            <a href="#peta">Peta Risiko</a>
            <a href="#fitur">Fitur</a>
          </div>
          <a className="brand" href="#beranda" aria-label="AirGuard SDGs — kembali ke atas">
            <Spark className="brand__spark" />
            <span>AirGuard SDGs</span>
          </a>
          <div className="nav-pill__links nav-pill__links--right">
            <a href="#cara-kerja">Cara Kerja</a>
            <a href="#sdg">SDG</a>
            <a className="btn btn--solid btn--sm" href="#dashboard">
              Buka Dashboard
            </a>
          </div>
        </nav>

        <div className="hero-content">
          <p className="hero-eyebrow">
            <span className="dot dot--live" aria-hidden="true" />
            Peringatan dini kualitas udara · Pulau Jawa
          </p>
          <h1 className="hero-title">
            Memantau Udara Jawa,
            <br />
            <span className="hero-title__accent">Sebelum Risiko Memburuk</span>
          </h1>

          <div className="hero-grid">
            <div className="hero-side hero-side--left">
              <HeroScribbleLeft />
              <p className="hero-lead">
                Sistem peringatan dini PM2.5 dan risiko kebakaran lahan untuk 119 kabupaten/kota
                di Pulau Jawa. Prediksi H+1 dan H+2 disiapkan setiap pagi, sebelum Anda memilih
                aktivitas di luar ruang.
              </p>
              <ul className="hero-facts">
                <li>
                  <span className="mono">06:00</span> WIB pembaruan harian
                </li>
                <li>
                  <span className="mono">4</span> model LightGBM aktif
                </li>
                <li>
                  <span className="mono">119</span> wilayah · 6 provinsi
                </li>
              </ul>
            </div>

            <div className="hero-visual">
              <ContourBackdrop className="hero-contour" />
              <div className="hero-map-stage">
                <div className="hero-map-topline">
                  <span className="mono">PULAU JAWA</span>
                  <span className="mono">105.0°–114.8° BT</span>
                </div>
                <JavaMap points={mapPoints} variant="hero" />
                <div className="hero-map-legend" aria-label="Legenda kategori kualitas udara">
                  {kategoriList.map((k) => (
                    <span key={k.nama_kategori}>
                      <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                      {k.nama_kategori}
                    </span>
                  ))}
                </div>
              </div>

              <div className="hero-data-chip">
                <span className="mono">DATA PER</span>
                <strong>{reportDate}</strong>
                <span className="hero-data-chip__sub">Diperbarui 06:00 WIB</span>
              </div>

              {top && (
                <div className="hero-top-chip">
                  <span className="dot" style={{ background: kategoriWarna(top.kategori_h1) }} />
                  <div>
                    <span className="hero-top-chip__label">Titik risiko tertinggi H+1</span>
                    <strong>{top.nama_kabkota}</strong>
                    <span className="hero-top-chip__value mono">
                      {formatAngka(top.pm25_h1)} µg/m³ · {top.kategori_h1}
                    </span>
                  </div>
                </div>
              )}

              <div className="hero-actions">
                <a className="btn btn--solid" href="#dashboard">
                  Lihat Peringatan Dini
                  <IconArrowRight />
                </a>
                <a className="btn btn--ghost" href="#cara-kerja">
                  Pelajari Sistem
                </a>
              </div>
            </div>

            <div className="hero-side hero-side--right">
              <HeroScribbleRight />
              <div className="hero-mark-row" aria-hidden="true">
                <Spark />
                <Spark />
                <Spark />
                <Spark />
                <Spark />
              </div>
              <p className="hero-kpi-label">Horizon prediksi</p>
              <p className="hero-kpi-value">
                H+1 <span>&amp;</span> H+2
              </p>
              <p className="hero-kpi-desc">
                Besok dan lusa, lengkap dengan kategori BMKG dan anjuran kesehatan per wilayah.
              </p>
              <div className="hero-mini-rule" />
              <p className="hero-kpi-meta mono">
                {formatAngka(avgH1)} µg/m³ rata-rata H+1
                <br />
                {alertH1} wilayah di atas 55,4
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="dark-band" id="dashboard">
        <div className="container">
          <div className="stats-strip">
            <div className="stat">
              <p className="stat__value mono">119</p>
              <p className="stat__label">Kabupaten/Kota</p>
            </div>
            <div className="stat">
              <p className="stat__value mono">6</p>
              <p className="stat__label">Provinsi di Jawa</p>
            </div>
            <div className="stat">
              <p className="stat__value mono">4</p>
              <p className="stat__label">Model LightGBM</p>
            </div>
            <div className="stat">
              <p className="stat__value mono">
                06:00 <span>WIB</span>
              </p>
              <p className="stat__label">Pembaruan Harian</p>
            </div>
          </div>

          <div className="band-head">
            <div>
              <p className="eyebrow eyebrow--light">Pratinjau dashboard</p>
              <h2 className="section-title section-title--light">
                Dari data ke peringatan,
                <br />
                sebelum Anda keluar rumah.
              </h2>
            </div>
            <div className="band-head__side">
              <p>
                Angka observasi hari ini bertemu prediksi H+1 dan H+2. Semua wilayah dihitung
                dengan jendela riwayat yang sama, lalu diringkas menjadi peringkat yang mudah
                dibaca.
              </p>
              <span className={`live-pill ${isLive ? 'live-pill--on' : ''}`}>
                <span className="dot" />
                {isLive ? 'Terhubung ke API lokal' : 'Pratinjau data'}
              </span>
            </div>
          </div>

          <div className="band-grid">
            <article className="preview-card preview-card--chart">
              <header className="preview-card__head">
                <div>
                  <p className="mono preview-card__tag">TREN PM2.5 · JAWA TIMUR</p>
                  <h3>Aktual vs prediksi</h3>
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
              <footer className="preview-card__foot">
                <span>Pita redup = rentang ketidakpastian H+1</span>
                <span className="mono">Ambang 55,4 µg/m³</span>
              </footer>
            </article>

            <article className="preview-card preview-card--ranking">
              <header className="preview-card__head">
                <div>
                  <p className="mono preview-card__tag">PERINGKAT H+1 · {h1Date.toUpperCase()}</p>
                  <h3>Wilayah prioritas</h3>
                </div>
                <span className="rank-count mono">{formatAngka(avgH1)} µg/m³</span>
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
              <footer className="preview-card__foot preview-card__foot--dark">
                <span>Rata-rata H+1 Pulau Jawa: {formatAngka(avgH1)} µg/m³</span>
                <span className="mono">N=119</span>
              </footer>
            </article>
          </div>
        </div>
      </section>

      <section className="features section" id="fitur">
        <div className="container feature-grid">
          <div className="feature-intro">
            <p className="eyebrow">Yang bisa Anda lakukan</p>
            <h2 className="section-title">Empat lapis perlindungan untuk udara Jawa.</h2>
            <p className="section-lead">
              Bukan sekadar angka di layar. Setiap lapis menjawab pertanyaan berbeda: apa kondisi
              sekarang, apa yang mungkin terjadi besok, dan kapan harus bertindak.
            </p>
            <div className="feature-note">
              <IconWind />
              <span>Dirancang untuk Pulau Jawa saja: 6 provinsi, 119 kabupaten/kota.</span>
            </div>
          </div>

          <div className="feature-list">
            {FEATURES.map((f) => (
              <a className="feature-row" href={f.href} key={f.no}>
                <span className="feature-row__no mono">{f.no}</span>
                <span className="feature-row__icon">{f.icon}</span>
                <span className="feature-row__body">
                  <strong>{f.title}</strong>
                  <small>{f.desc}</small>
                </span>
                <IconArrowRight className="feature-row__arrow" />
              </a>
            ))}
          </div>

          <aside className="feature-aside">
            <div className="feature-aside__head">
              <span className="mono">DISTRIBUSI H+1</span>
              <span className="mono">{h1Date}</span>
            </div>
            <p className="feature-aside__big">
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
                      <span className="mono">{count}</span>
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
            <p className="feature-aside__foot mono">
              Batas Baik ≤ 15,5 · Tidak Sehat &gt; 55,4 µg/m³
            </p>
          </aside>
        </div>
      </section>

      <section className="map-section section" id="peta">
        <div className="container map-layout">
          <div className="map-card">
            <header className="map-card__head">
              <div>
                <p className="mono map-card__tag">PETA RISIKO · H+1</p>
                <h3>Pulau Jawa · 6 provinsi · 119 kabupaten/kota</h3>
              </div>
              <span className="map-card__date mono">{reportDate}</span>
            </header>
            <div className="map-card__canvas">
              <ContourBackdrop className="map-card__contour" />
              <JavaMap points={mapPoints} variant="detail" />
            </div>
            <footer className="map-card__legend">
              {kategoriList.map((k) => (
                <span key={k.nama_kategori}>
                  <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                  {k.nama_kategori}
                </span>
              ))}
              <span className="map-card__scope mono">Hanya wilayah Jawa</span>
            </footer>
          </div>

          <div className="map-copy">
            <p className="eyebrow">Peta &amp; peringatan</p>
            <h2 className="section-title">Risiko terbaca per wilayah, bukan sekadar angka rata-rata.</h2>
            <p className="section-lead">
              Setiap titik membawa nilai observasi hari ini dan prediksi H+1. Warna mengikuti
              ambang BMKG/ISPU, bukan sekadar peringkat visual.
            </p>

            <div className="map-metrics">
              <div>
                <span className="mono map-metrics__label">RATA-RATA HARI INI</span>
                <p className="mono map-metrics__value">{formatAngka(avgNow)}</p>
                <small>µg/m³ · 119 wilayah</small>
              </div>
              <div>
                <span className="mono map-metrics__label">ALERT H+1</span>
                <p className="mono map-metrics__value map-metrics__value--alert">{alertH1}</p>
                <small>wilayah &gt; 55,4 µg/m³</small>
              </div>
            </div>

            <div className="disclaimer-box">
              <IconLeaf />
              <div>
                <strong>“Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran.”</strong>
                <p>
                  Peringatan risiko adalah estimasi model untuk membantu kewaspadaan dini dan
                  bukan klaim medis.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sdg-section section" id="sdg">
        <div className="container">
          <div className="section-head-center">
            <p className="eyebrow">Dampak yang bisa diukur</p>
            <h2 className="section-title">Tiga tujuan global, satu layar untuk Pulau Jawa.</h2>
          </div>
          <div className="sdg-grid">
            <article className="sdg-card">
              <div className="sdg-card__top">
                <span className="mono">SDG 03</span>
                <span className="sdg-card__icon">
                  <IconLeaf />
                </span>
              </div>
              <h3>Kesehatan yang lebih terlindungi</h3>
              <p>
                Peringatan dini membantu kelompok rentan mengatur aktivitas luar ruang sebelum
                paparan PM2.5 meningkat.
              </p>
              <div className="sdg-card__meta">
                <span className="mono">119</span>
                <small>wilayah terpantau</small>
              </div>
            </article>
            <article className="sdg-card">
              <div className="sdg-card__top">
                <span className="mono">SDG 11</span>
                <span className="sdg-card__icon">
                  <IconPin />
                </span>
              </div>
              <h3>Kota yang lebih berkelanjutan</h3>
              <p>
                Data terbuka per kabupaten/kota membantu perencanaan transportasi, tata ruang,
                dan respons lingkungan.
              </p>
              <div className="sdg-card__meta">
                <span className="mono">6</span>
                <small>provinsi di Jawa</small>
              </div>
            </article>
            <article className="sdg-card">
              <div className="sdg-card__top">
                <span className="mono">SDG 13</span>
                <span className="sdg-card__icon">
                  <IconWind />
                </span>
              </div>
              <h3>Aksi iklim yang lebih cepat</h3>
              <p>
                Pemantauan hotspot dan pola musiman mendukung respons lebih awal terhadap
                kebakaran lahan dan polusi musiman.
              </p>
              <div className="sdg-card__meta">
                <span className="mono">H+1 · H+2</span>
                <small>horizon prediksi</small>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="steps-section section" id="cara-kerja">
        <div className="container">
          <div className="steps-head">
            <div>
              <p className="eyebrow">Cara kerja</p>
              <h2 className="section-title">Dari satelit ke ponsel Anda dalam empat langkah.</h2>
            </div>
            <p className="section-lead">
              Rangkaian yang sama berjalan otomatis setiap pagi pukul 06:00 WIB.
            </p>
          </div>
          <ol className="steps-grid">
            <li>
              <span className="mono steps-no">01</span>
              <h3>Data Open-Meteo</h3>
              <p>Polutan dan cuaca per jam untuk 119 titik, diagregasi menjadi harian.</p>
              <span className="mono steps-tag">16 HARI TERAKHIR</span>
            </li>
            <li>
              <span className="mono steps-no">02</span>
              <h3>4 Model LightGBM</h3>
              <p>Regresi dan klasifikasi untuk horizon satu hari dan dua hari ke depan.</p>
              <span className="mono steps-tag">H+1 &amp; H+2</span>
            </li>
            <li>
              <span className="mono steps-no">03</span>
              <h3>Prediksi Harian</h3>
              <p>Fitur lag dan rolling per wilayah dihitung ulang tanpa data masa depan.</p>
              <span className="mono steps-tag">06:00 WIB</span>
            </li>
            <li>
              <span className="mono steps-no">04</span>
              <h3>Alert Telegram</h3>
              <p>Lokasi GPS dicocokkan ke kab/kota terdekat, lalu ringkasan dikirim langsung.</p>
              <span className="mono steps-tag">GPS · 55,4 µg/m³</span>
            </li>
          </ol>
        </div>
      </section>

      <section className="statement-section" aria-label="Pantau, peringatkan, lindungi">
        <div className="container">
          <div className="statement-rule" />
          <p className="statement-text">
            PANTAU <Spark className="statement-spark" /> PERINGATKAN{' '}
            <Spark className="statement-spark" /> LINDUNGI
          </p>
          <div className="statement-rule statement-rule--bottom" />
          <p className="statement-coord mono">
            05.7°S — 08.9°S · 105.0°E — 114.8°E · PULAU JAWA
          </p>
        </div>
      </section>

      <section className="cta-section section" id="telegram">
        <div className="container">
          <div className="cta-card">
            <ContourBackdrop className="cta-contour" />
            <div className="cta-copy">
              <p className="eyebrow">Notifikasi Telegram · @airguard_jawa_ews_bot</p>
              <h2 className="section-title">Aktifkan notifikasi wilayah Anda.</h2>
              <p className="section-lead">
                Ketik <span className="mono">/start</span>, bagikan lokasi GPS, dan bot mencocokkan
                koordinat ke kabupaten/kota terdekat. Laporan personal dikirim setiap pukul 06:00
                WIB atau kapan saja lewat <span className="mono">/cek</span>.
              </p>
              <div className="cta-actions">
                <a
                  className="btn btn--solid"
                  href="https://t.me/airguard_jawa_ews_bot"
                  target="_blank"
                  rel="noreferrer"
                >
                  Mulai di Telegram
                  <IconArrowUpRight />
                </a>
                <a className="btn btn--ghost" href="#dashboard">
                  Lihat contoh laporan
                </a>
              </div>
            </div>

            <div className="chat-mock" aria-hidden="true">
              <div className="chat-mock__bar">
                <span className="chat-mock__avatar">
                  <Spark />
                </span>
                <div>
                  <strong>AirGuard Jawa EWS</strong>
                  <small>bot · online</small>
                </div>
                <span className="mono chat-mock__time">06:00</span>
              </div>
              <div className="chat-mock__bubble chat-mock__bubble--user">
                <IconPin /> Mengirim lokasi saya…
              </div>
              <div className="chat-mock__bubble chat-mock__bubble--bot">
                <strong>Lokasi tersimpan: {top?.nama_kabkota ?? 'Kabupaten Kudus'}</strong>
                <span>Jawa Tengah · notifikasi harian aktif</span>
                <div className="chat-mock__rows">
                  <div>
                    <small>Hari ini</small>
                    <span className="mono">{formatAngka(top?.pm25_hari_ini)} µg/m³</span>
                  </div>
                  <div>
                    <small>Besok H+1</small>
                    <span className="mono">{formatAngka(top?.pm25_h1)} µg/m³</span>
                  </div>
                  <div>
                    <small>Lusa H+2</small>
                    <span className="mono">{formatAngka(top?.pm25_h2)} µg/m³</span>
                  </div>
                </div>
                <em>Anjuran: gunakan masker N95/KN95 dan batasi aktivitas luar ruang.</em>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="container">
          <div className="footer-top">
            <div className="footer-brand">
              <a className="brand brand--footer" href="#beranda">
                <Spark className="brand__spark" />
                <span>AirGuard SDGs</span>
              </a>
              <p>
                Peringatan dini kualitas udara dan risiko kebakaran lahan untuk Pulau Jawa.
              </p>
              <p className="mono footer-scope">Pulau Jawa · 6 provinsi · 119 kabupaten/kota</p>
            </div>
            <div className="footer-col">
              <span className="mono footer-col__title">PLATFORM</span>
              <a href="#beranda">Beranda</a>
              <a href="#peta">Peta Risiko</a>
              <a href="#dashboard">Peringatan Dini</a>
              <a href="#fitur">Proyeksi</a>
              <a href="#dashboard">Analitik</a>
            </div>
            <div className="footer-col">
              <span className="mono footer-col__title">DATA</span>
              <span>Open-Meteo</span>
              <span>Ambang BMKG/ISPU</span>
              <span>4 Model LightGBM</span>
              <span>Bot Telegram GPS</span>
            </div>
            <div className="footer-col">
              <span className="mono footer-col__title">SDG</span>
              <span>SDG 3 · Kesehatan</span>
              <span>SDG 11 · Kota Berkelanjutan</span>
              <span>SDG 13 · Aksi Iklim</span>
            </div>
          </div>
          <div className="footer-bottom">
            <div>
              <p>Sumber data: Open-Meteo · Kategori: BMKG/ISPU</p>
              <p className="footer-disclaimer">
                Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran. Bukan klaim medis.
              </p>
            </div>
            <span className="mono">© 2026 AirGuard SDGs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function kategoriWarna(nama: string | null): string {
  switch (nama) {
    case 'Baik':
      return '#00A651';
    case 'Sedang':
      return '#0072BC';
    case 'Tidak Sehat':
      return '#F5A623';
    case 'Sangat Tidak Sehat':
      return '#D0021B';
    case 'Berbahaya':
      return '#5B2A86';
    default:
      return '#D64B2A';
  }
}

function kategoriTeks(nama: string | null): string {
  if (nama === 'Sedang' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya') {
    return '#FFFFFF';
  }
  return '#14212B';
}

export default App;
