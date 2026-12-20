import React, { useEffect, useMemo, useState } from 'react';
import { JavaMap } from '../components/JavaMap';
import {
  AirGuardLogoMark,
  ArrowRightIcon,
  BellAlertIcon,
  CalendarSeasonIcon,
  ChartEvalIcon,
  MapLayerIcon,
  PinSendIcon,
  SparkChatIcon,
  CategoryChip,
} from '../components/Marks';
import {
  BMKG_CATEGORIES,
  HorizonKey,
  formatInt,
  formatJutaPenduduk,
  formatPm25,
  formatTanggalPendek,
  getDistribusi,
  getRowKategori,
  getRowValue,
  isDataStale,
  useLandingData,
} from '../hooks/useLandingData';

const NAV_ITEMS = [
  { id: 'beranda', label: 'Ringkasan' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'sdg', label: 'Dampak' },
  { id: 'cara-kerja', label: 'Cara Kerja' },
  { id: 'telegram', label: 'Notifikasi' },
] as const;

type SectionId = (typeof NAV_ITEMS)[number]['id'];

function scrollToSection(id: SectionId) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

export const Landing: React.FC = () => {
  const { isFallback, overview, ews } = useLandingData();
  const [horizon, setHorizon] = useState<HorizonKey>('d1');
  const [activeNav, setActiveNav] = useState<SectionId>('beranda');

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveNav(entry.target.id as SectionId);
          }
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  const stale = !isFallback && isDataStale(overview.tanggal_h1);

  const avgH1 = useMemo(() => {
    const vals = ews.items
      .map((r) => r.pm25_h1)
      .filter((v): v is number => v !== null && v !== undefined);
    if (!vals.length) return 44.2;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [ews.items]);

  const alertCountH1 = useMemo(() => {
    const dist = overview.distribusi_h1;
    const fromDist =
      (dist['Tidak Sehat'] ?? 0) +
      (dist['Sangat Tidak Sehat'] ?? 0) +
      (dist['Berbahaya'] ?? 0);
    if (fromDist > 0 || Object.keys(dist).length > 0) return fromDist;
    return ews.items.filter((r) => (r.pm25_h1 ?? 0) > 55.4).length;
  }, [overview.distribusi_h1, ews.items]);

  const horizonDate = useMemo(() => {
    if (horizon === 'd0') return ews.tanggal_observasi || overview.tanggal_akhir;
    if (horizon === 'd1') return ews.tanggal_h1 || overview.tanggal_h1;
    return ews.tanggal_h2 || overview.tanggal_h2;
  }, [horizon, ews, overview]);

  const horizonHeading =
    horizon === 'd0' ? 'Aktual · Hari Ini' : horizon === 'd1' ? 'Besok · H+1' : 'Lusa · H+2';

  const top3Rows = useMemo(() => {
    return [...ews.items]
      .sort((a, b) => (getRowValue(b, horizon) ?? -1) - (getRowValue(a, horizon) ?? -1))
      .slice(0, 3);
  }, [ews.items, horizon]);

  const activeDist = useMemo(() => getDistribusi(overview, horizon), [overview, horizon]);

  const previewRow = useMemo(() => {
    return ews.items[0] ?? overview.top_h1[0];
  }, [ews.items, overview.top_h1]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: SectionId) => {
    e.preventDefault();
    setActiveNav(id);
    scrollToSection(id);
  };

  return (
    <div className="landing-page">
      {/* Sticky Navbar */}
      <header className="landing-nav">
        <div className="container landing-nav__inner">
          <a
            href="#beranda"
            className="brand"
            onClick={(e) => handleNavClick(e, 'beranda')}
          >
            <span className="brand__mark">
              <AirGuardLogoMark size={18} />
            </span>
            <span className="brand__text">
              <span>AirGuard SDGs</span>
              <span className="brand__sub">Pulau Jawa · PM2.5 EWS</span>
            </span>
          </a>

          <nav className="landing-nav__links" aria-label="Navigasi halaman utama">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={`landing-nav__link${activeNav === item.id ? ' is-active' : ''}`}
                onClick={(e) => handleNavClick(e, item.id)}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="landing-nav__cta">
            <a href="/dashboard" className="btn btn--solid btn--sm">
              Buka Dashboard
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* Seksi 1: Hero */}
        <section id="beranda" className="landing-section landing-section--hero">
          <div className="container hero-grid">
            <div className="hero-narrative">
              <div className={`status-pill${stale ? ' status-pill--stale' : ''}`}>
                <span
                  className={`status-dot${
                    isFallback ? ' status-dot--preview' : stale ? ' status-dot--warn' : ''
                  }`}
                />
                <span>
                  {isFallback
                    ? 'Pratinjau data · Pulau Jawa · 6 provinsi · 119 kab/kota'
                    : stale
                    ? `Data per ${formatTanggalPendek(overview.tanggal_akhir)} · Pulau Jawa · 6 provinsi · 119 kab/kota`
                    : 'Data live · Pulau Jawa · 6 provinsi · 119 kab/kota'}
                </span>
              </div>

              <h1 className="hero-title">
                Lihat wilayah yang perlu{' '}
                <span className="hero-title__accent">siaga lebih dulu.</span>
              </h1>

              <p className="hero-lead">
                Sistem peringatan dini PM2.5 untuk 119 kabupaten/kota di Pulau Jawa. Prediksi H+1
                dan H+2 disiapkan setiap pukul 06:00 WIB, dengan kategori ambang BMKG/ISPU.
              </p>

              <div className="hero-actions">
                <a href="/dashboard" className="btn btn--solid btn--lg">
                  Buka peta wilayah
                  <ArrowRightIcon size={16} />
                </a>
                <a
                  href="#cara-kerja"
                  className="btn btn--ghost btn--lg"
                  onClick={(e) => handleNavClick(e, 'cara-kerja')}
                >
                  Lihat cara kerja
                </a>
              </div>

              <div className="hero-snapshots">
                <div>
                  <div className="hero-snap__label">Rata-rata H+1</div>
                  <div className="hero-snap__val">
                    {formatPm25(avgH1, 1)}
                    <span className="hero-snap__unit">µg/m³</span>
                  </div>
                </div>
                <div>
                  <div className="hero-snap__label">Wilayah waspada H+1</div>
                  <div
                    className={`hero-snap__val${
                      alertCountH1 > 0 ? ' hero-snap__val--alert' : ''
                    }`}
                  >
                    {formatInt(alertCountH1)}
                    <span className="hero-snap__unit">/ {formatInt(overview.total_wilayah)}</span>
                  </div>
                </div>
                <div>
                  <div className="hero-snap__label">Data per</div>
                  <div className="hero-snap__val" style={{ fontSize: 16, paddingTop: 3 }}>
                    {formatTanggalPendek(overview.tanggal_akhir)}
                  </div>
                </div>
              </div>

              <p className="hero-note">
                Peringatan risiko adalah estimasi model untuk kewaspadaan dini, bukan klaim medis.
                Data Open-Meteo berbasis grid atmosfer (~40 km).
              </p>
            </div>

            <div className="hero-map-card">
              <div className="hero-map-card__head">
                <div>
                  <div className="eyebrow">
                    PETA RISIKO WILAYAH · {formatTanggalPendek(horizonDate).toUpperCase()}
                  </div>
                  <h2 className="hero-map-card__title">{horizonHeading}</h2>
                </div>

                <div className="map-tabs" role="group" aria-label="Pilih horizon peta">
                  <button
                    type="button"
                    className={`map-tabs__btn${horizon === 'd0' ? ' is-active' : ''}`}
                    onClick={() => setHorizon('d0')}
                  >
                    Aktual
                  </button>
                  <button
                    type="button"
                    className={`map-tabs__btn${horizon === 'd1' ? ' is-active' : ''}`}
                    onClick={() => setHorizon('d1')}
                  >
                    Besok · H+1
                  </button>
                  <button
                    type="button"
                    className={`map-tabs__btn${horizon === 'd2' ? ' is-active' : ''}`}
                    onClick={() => setHorizon('d2')}
                  >
                    Lusa · H+2
                  </button>
                </div>
              </div>

              <div className="hero-map-stage">
                <JavaMap mode="paper" items={ews.items} horizon={horizon} />

                <div className="hero-top3">
                  <div className="hero-top3__title">3 Wilayah Tertinggi ({horizon.toUpperCase()})</div>
                  {top3Rows.map((row) => {
                    const val = getRowValue(row, horizon);
                    const kat = getRowKategori(row, horizon);
                    const shortName = row.nama_kabkota.replace(/^Kabupaten\s+/i, 'Kab. ');
                    return (
                      <div key={row.kode_kabkota} className="hero-top3__row">
                        <span className="hero-top3__name" title={row.nama_kabkota}>
                          {shortName}
                        </span>
                        <span className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
                          {formatPm25(val)}
                        </span>
                        <CategoryChip kategori={kat} fallbackValue={val} />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="hero-map-legend">
                <div className="legend-items">
                  {BMKG_CATEGORIES.slice(0, 3).map((cat) => (
                    <span key={cat.nama} className="legend-item">
                      <span className="legend-swatch" style={{ background: cat.fill }} />
                      <span>{cat.nama}</span>
                      <span className="mono" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                        ({formatInt(activeDist[cat.nama] ?? 0)})
                      </span>
                    </span>
                  ))}
                </div>
                <span className="eyebrow" style={{ color: 'var(--alert)' }}>
                  AMBANG 55,4 <span style={{ textTransform: 'none' }}>µg/m³</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Seksi 2: Fitur */}
        <section id="fitur" className="landing-section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">Kemampuan Platform</div>
              <h2 className="section-title">Satu platform, dari prediksi sampai tindakan.</h2>
              <p className="section-lead">
                Setiap fitur menjawab pertanyaan berbeda: apa kondisi sekarang, apa yang mungkin
                terjadi besok, seberapa andal modelnya, dan harus berbuat apa.
              </p>
            </div>

            <div className="features-grid">
              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <BellAlertIcon size={18} />
                    </span>
                    <span className="feature-card__num">01</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Peringatan Dini H+1 &amp; H+2</h3>
                    <span className="tag">AKTIF</span>
                  </div>
                  <p className="feature-card__desc">
                    Angka kontinu dan kategori risiko PM2.5 dua hari ke depan untuk 119
                    kabupaten/kota, diperbarui otomatis setiap pukul 06:00 WIB.
                  </p>
                </div>
                <a href="/dashboard" className="feature-card__link">
                  Lihat peringatan <ArrowRightIcon size={14} />
                </a>
              </article>

              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <MapLayerIcon size={18} />
                    </span>
                    <span className="feature-card__num">02</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Peta Risiko PM2.5</h3>
                    <span className="tag">AKTIF</span>
                  </div>
                  <p className="feature-card__desc">
                    Peta choropleth 119 kabupaten/kota di atas citra satelit Pulau Jawa. Bisa
                    digeser, diperbesar, dan diklik untuk detail tiap wilayah.
                  </p>
                </div>
                <a href="/dashboard" className="feature-card__link">
                  Buka peta satelit <ArrowRightIcon size={14} />
                </a>
              </article>

              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <CalendarSeasonIcon size={18} />
                    </span>
                    <span className="feature-card__num">03</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Proyeksi Musiman</h3>
                    <span className="tag">AKTIF</span>
                  </div>
                  <p className="feature-card__desc">
                    Pola klimatologi bulanan, kalender risiko lintas tahun, dan proyeksi 30 hari
                    untuk perencanaan jangka menengah pemerintah daerah.
                  </p>
                </div>
                <a href="/dashboard#proyeksi" className="feature-card__link">
                  Buka proyeksi <ArrowRightIcon size={14} />
                </a>
              </article>

              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <ChartEvalIcon size={18} />
                    </span>
                    <span className="feature-card__num">04</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Evaluasi Model Terbuka</h3>
                    <span className="tag">AKTIF</span>
                  </div>
                  <p className="feature-card__desc">
                    MAE, RMSE, R², skill vs persistence, confusion matrix 5 kategori, serta
                    feature importance terbuka untuk kedua horizon prediksi.
                  </p>
                </div>
                <a href="/dashboard#evaluasi" className="feature-card__link">
                  Lihat metrik model <ArrowRightIcon size={14} />
                </a>
              </article>

              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <PinSendIcon size={18} />
                    </span>
                    <span className="feature-card__num">05</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Notifikasi Telegram GPS</h3>
                    <span className="tag">AKTIF</span>
                  </div>
                  <p className="feature-card__desc">
                    Bagikan lokasi GPS satu kali di Telegram; bot mencocokkan kabupaten/kota
                    terdekat dan mengirim ringkasan serta peringatan tiap pagi.
                  </p>
                </div>
                <a
                  href="#telegram"
                  className="feature-card__link"
                  onClick={(e) => handleNavClick(e, 'telegram')}
                >
                  Aktifkan notifikasi <ArrowRightIcon size={14} />
                </a>
              </article>

              <article className="feature-card">
                <div>
                  <div className="feature-card__top">
                    <span className="feature-card__icon">
                      <SparkChatIcon size={18} />
                    </span>
                    <span className="feature-card__num">06</span>
                  </div>
                  <div className="feature-card__head" style={{ marginTop: 14 }}>
                    <h3 className="feature-card__title">Asisten Tanya AirGuard</h3>
                    <span className="tag tag--soon">RANCANGAN</span>
                  </div>
                  <p className="feature-card__desc">
                    Chatbot hybrid: pertanyaan angka wilayah diambil dari database, sementara
                    pertanyaan konsep dijawab dari dokumen resmi dengan sitasi.
                  </p>
                </div>
                <a
                  href="#telegram"
                  className="feature-card__link"
                  onClick={(e) => handleNavClick(e, 'telegram')}
                >
                  Lihat rancangan UI <ArrowRightIcon size={14} />
                </a>
              </article>
            </div>
          </div>
        </section>

        {/* Seksi 3: Dampak SDG */}
        <section id="sdg" className="landing-section landing-section--white">
          <div className="container">
            <div className="section-head section-head--center">
              <div className="eyebrow">Dampak yang bisa diukur</div>
              <h2 className="section-title">Tiga tujuan global, satu layar untuk Pulau Jawa.</h2>
              <p className="section-lead">
                Seluruh metrik wilayah, kependudukan, dan histori observasi ditarik dari gudang
                data PostgreSQL yang diperbarui harian.
              </p>
            </div>

            <div className="sdg-grid">
              <article className="sdg-card">
                <span className="tag">SDG 03 · KESEHATAN</span>
                <h3 className="feature-card__title">Kesehatan yang lebih terlindungi</h3>
                <p className="feature-card__desc">
                  Peringatan dini ambang Tidak Sehat (&gt; 55,4 µg/m³) memberi waktu warga dan
                  kelompok sensitif menyesuaikan aktivitas luar ruang sebelum paparan terjadi.
                </p>
                <div className="sdg-card__meta">
                  {formatJutaPenduduk(overview.total_penduduk)} penduduk tercakup
                </div>
              </article>

              <article className="sdg-card">
                <span className="tag">SDG 11 · KOTA BERKELANJUTAN</span>
                <h3 className="feature-card__title">Kota yang lebih berkelanjutan</h3>
                <p className="feature-card__desc">
                  Pemetaan granular 119 kabupaten/kota membantu pemerintah daerah memantau wilayah
                  prioritas tanpa terbatas pada beberapa stasiun kota besar saja.
                </p>
                <div className="sdg-card__meta">
                  {formatInt(overview.total_wilayah)} kab/kota · 6 provinsi
                </div>
              </article>

              <article className="sdg-card">
                <span className="tag">SDG 13 · AKSI IKLIM</span>
                <h3 className="feature-card__title">Aksi iklim yang lebih cepat</h3>
                <p className="feature-card__desc">
                  Rekaman observasi historis lintas musim dan proyeksi 30 hari mendukung mitigasi
                  episode polusi berulang saat kemarau dan peralihan musim.
                </p>
                <div className="sdg-card__meta">
                  {formatInt(overview.total_hari)} hari observasi historis
                </div>
              </article>
            </div>

            <div className="stats-strip">
              <div className="stats-strip__item">
                <div className="stats-strip__val">{formatInt(overview.total_wilayah)}</div>
                <div className="stats-strip__label">Kabupaten/Kota</div>
              </div>
              <div className="stats-strip__item">
                <div className="stats-strip__val">6</div>
                <div className="stats-strip__label">Provinsi Pulau Jawa</div>
              </div>
              <div className="stats-strip__item">
                <div className="stats-strip__val">4</div>
                <div className="stats-strip__label">Model LightGBM</div>
              </div>
              <div className="stats-strip__item">
                <div className="stats-strip__val">06:00 WIB</div>
                <div className="stats-strip__label">Pembaruan Harian</div>
              </div>
            </div>
          </div>
        </section>

        {/* Seksi 4: Cara Kerja */}
        <section id="cara-kerja" className="landing-section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">Alur Pipeline Otomatis</div>
              <h2 className="section-title">Dari satelit ke ponsel Anda dalam empat langkah.</h2>
              <p className="section-lead">
                Rangkaian otomatis berjalan tiap pukul 06:00 WIB, menyimpan data observasi dan
                prediksi secara terstruktur di PostgreSQL Star Schema.
              </p>
            </div>

            <div className="steps-grid">
              <article className="step-card">
                <div className="step-card__num">01</div>
                <h3 className="step-card__title">Data Open-Meteo</h3>
                <p className="step-card__desc">
                  Polutan dan cuaca harian untuk 119 titik wilayah ditarik per jam, diagregasi ke
                  nilai harian, dan disimpan secara inkremental.
                </p>
                <div>
                  <span className="tag">GRID CAMS ~40 KM</span>
                </div>
              </article>

              <article className="step-card">
                <div className="step-card__num">02</div>
                <h3 className="step-card__title">Fitur per Wilayah</h3>
                <p className="step-card__desc">
                  Lag 1/2/3/7/14 hari dan rata-rata bergerak 3/7/14 hari dihitung per kabupaten/kota
                  tanpa kebocoran data masa depan maupun fitur US AQI.
                </p>
                <div>
                  <span className="tag">TANPA LEAKAGE</span>
                </div>
              </article>

              <article className="step-card">
                <div className="step-card__num">03</div>
                <h3 className="step-card__title">4 Model LightGBM</h3>
                <p className="feature-card__desc" style={{ margin: 0, flex: 1 }}>
                  Dua model regresi memprediksi nilai kontinu PM2.5 untuk H+1 dan H+2, didampingi
                  dua model klasifikasi sebagai pendukung kategori.
                </p>
                <div>
                  <span className="tag">REGRESI + KLASIFIKASI</span>
                </div>
              </article>

              <article className="step-card">
                <div className="step-card__num">04</div>
                <h3 className="step-card__title">Alert Telegram</h3>
                <p className="step-card__desc">
                  Lokasi GPS pengguna dicocokkan ke kabupaten/kota terdekat untuk mengirimkan
                  ringkasan harian dan peringatan ambang kewaspadaan.
                </p>
                <div>
                  <span className="tag tag--alert">
                    AMBANG 55,4 <span style={{ textTransform: 'none' }}>µg/m³</span>
                  </span>
                </div>
              </article>
            </div>

            <div className="method-note">
              Kategori risiko memakai 5 ambang BMKG/ISPU (Baik, Sedang, Tidak Sehat, Sangat Tidak
              Sehat, Berbahaya) yang dipetakan dari prediksi regresi; bukan diagnosis medis.
            </div>
          </div>
        </section>

        {/* Seksi 5: Notifikasi Telegram + Rancangan RAG */}
        <section id="telegram" className="landing-section landing-section--telegram">
          <div className="container telegram-stack">
            <div className="telegram-dark-card">
              <div>
                <div className="eyebrow">Notifikasi Telegram · @airguard_jawa_ews_bot</div>
                <h2 className="telegram-dark-card__title">Aktifkan notifikasi wilayah Anda.</h2>
                <p className="telegram-dark-card__lead">
                  Kirim perintah <code>/start</code> ke bot Telegram untuk menerima ringkasan harian
                  pukul 06:00 WIB dan peringatan otomatis saat prediksi melampaui 55,4 µg/m³.
                </p>

                <div className="telegram-dark-card__actions">
                  <a
                    href="https://t.me/airguard_jawa_ews_bot"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn--light btn--sm"
                  >
                    Mulai di Telegram
                    <ArrowRightIcon size={14} />
                  </a>
                  <a href="/dashboard" className="btn btn--ghost-light btn--sm">
                    Lihat dashboard
                  </a>
                </div>

                <ul className="telegram-cmd-list">
                  <li>
                    <code>/start</code> — buka menu utama &amp; tombol kirim lokasi
                  </li>
                  <li>
                    <code>GPS</code> — cocokkan lokasi otomatis ke kab/kota terdekat
                  </li>
                  <li>
                    <code>/cek</code> &amp; <code>/berhenti</code> — cek status ulang atau
                    nonaktifkan langganan
                  </li>
                </ul>
              </div>

              <div className="mock-chat" aria-hidden="true">
                <div className="mock-bubble mock-bubble--user">Mengirim lokasi saya…</div>
                <div className="mock-bubble mock-bubble--bot-dark">
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    Lokasi tersimpan: {previewRow?.nama_kabkota ?? 'Kabupaten Kudus'}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    {previewRow?.provinsi ?? 'Jawa Tengah'} · notifikasi harian aktif
                  </div>

                  <div className="mock-cells">
                    <div className="mock-cell">
                      <div className="mock-cell__label">Hari ini</div>
                      <div className="mock-cell__val">
                        {formatPm25(previewRow?.pm25_hari_ini ?? 60.5)}
                      </div>
                    </div>
                    <div className="mock-cell">
                      <div className="mock-cell__label">Besok H+1</div>
                      <div className="mock-cell__val">
                        {formatPm25(previewRow?.pm25_h1 ?? 63.1)}
                      </div>
                    </div>
                    <div className="mock-cell">
                      <div className="mock-cell__label">Lusa H+2</div>
                      <div className="mock-cell__val">
                        {formatPm25(previewRow?.pm25_h2 ?? 57.4)}
                      </div>
                    </div>
                  </div>

                  <em style={{ fontSize: 11.5, color: 'var(--muted)', fontStyle: 'italic' }}>
                    {previewRow?.rekomendasi_h1 ??
                      'Gunakan masker N95/KN95 di luar ruangan; kelompok rentan batasi aktivitas luar ruang.'}
                  </em>
                </div>
              </div>
            </div>

            <div className="rag-card">
              <div>
                <div className="eyebrow">Rancangan · Asisten Tanya AirGuard</div>
                <h3 className="rag-card__title">Tanya angka, atau tanya konsep.</h3>
                <p className="rag-card__lead">
                  Hybrid chatbot: pertanyaan wilayah dijawab lewat query terparameterisasi ke
                  database, pertanyaan konsep diambil dari dokumen resmi dengan sitasi. Angka
                  selalu berasal dari database, bukan tebakan model bahasa.
                </p>
                <span className="tag tag--soon">Desain UI · belum aktif</span>
              </div>

              <div className="rag-mock" aria-hidden="true">
                <div className="rag-mock__head">
                  <span className="rag-mock__brand">
                    <span className="brand__mark" style={{ width: 22, height: 22, borderRadius: 6 }}>
                      <SparkChatIcon size={13} />
                    </span>
                    <span>AirGuard</span>
                  </span>
                  <span className="eyebrow" style={{ color: 'var(--faint)' }}>
                    HYBRID RAG
                  </span>
                </div>

                <div className="mock-bubble mock-bubble--user">
                  Wilayah mana saja di Jawa Barat yang Tidak Sehat besok?
                </div>
                <div className="mock-bubble mock-bubble--bot-light">
                  <span className="rag-route">QUERY DATABASE · fact_prediksi_pm25</span>
                  <div>
                    Ada 5 kabupaten/kota di Jawa Barat diprediksi Tidak Sehat besok (H+1).
                    Tertinggi: Kabupaten Bekasi, Kabupaten Karawang, Kabupaten Bogor.
                  </div>
                  <div className="rag-chips">
                    <span className="rag-chip">Bekasi · 71,2</span>
                    <span className="rag-chip">Karawang · 68,4</span>
                    <span className="rag-chip">Bogor · 62,8</span>
                  </div>
                </div>

                <div className="mock-bubble mock-bubble--user">
                  Kenapa H+1 masih di atas 55,4?
                </div>
                <div className="mock-bubble mock-bubble--bot-light">
                  <span className="rag-route rag-route--doc">RAG DOKUMEN · 2 sitasi</span>
                  <div>
                    Pola musiman dan lag PM2.5 menjadi pendorong utama; ambang 55,4 masuk kategori
                    Tidak Sehat menurut BMKG/ISPU.
                  </div>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--teal)', marginTop: 4 }}>
                    [1] Metodologi Model · [2] Ambang BMKG/ISPU
                  </div>
                </div>

                <div className="rag-input-fake">
                  <span>Tanya wilayah atau konsep…</span>
                  <span className="rag-send-fake">
                    <ArrowRightIcon size={13} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <div className="brand">
                <span className="brand__mark">
                  <AirGuardLogoMark size={18} />
                </span>
                <span>AirGuard SDGs</span>
              </div>
              <p style={{ margin: '12px 0 6px', fontSize: 13, color: 'var(--muted)', maxWidth: 320 }}>
                Peringatan dini kualitas udara untuk Pulau Jawa. Bukan klaim medis.
              </p>
              <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                Pulau Jawa · 6 provinsi · 119 kabupaten/kota
              </div>
            </div>

            <div>
              <h4 className="footer-col__head">Platform</h4>
              <ul className="footer-col__list">
                <li>
                  <a href="#beranda" onClick={(e) => handleNavClick(e, 'beranda')}>
                    Ringkasan
                  </a>
                </li>
                <li>
                  <a href="#fitur" onClick={(e) => handleNavClick(e, 'fitur')}>
                    Fitur
                  </a>
                </li>
                <li>
                  <a href="#cara-kerja" onClick={(e) => handleNavClick(e, 'cara-kerja')}>
                    Cara Kerja
                  </a>
                </li>
                <li>
                  <a href="/dashboard">Dashboard</a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="footer-col__head">Data</h4>
              <ul className="footer-col__list">
                <li>Open-Meteo</li>
                <li>Grid CAMS ~40 km</li>
                <li>Ambang BMKG/ISPU</li>
                <li>4 Model LightGBM</li>
              </ul>
            </div>

            <div>
              <h4 className="footer-col__head">SDG</h4>
              <ul className="footer-col__list">
                <li>SDG 3 · Kesehatan</li>
                <li>SDG 11 · Kota Berkelanjutan</li>
                <li>SDG 13 · Aksi Iklim</li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>Data PM2.5: Open-Meteo (model) · Kategori: BMKG/ISPU · Bukan klaim medis.</span>
            <span className="mono">© 2026 AirGuard SDGs</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
