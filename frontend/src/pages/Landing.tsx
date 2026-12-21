import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { JavaMap } from '../components/JavaMap';
import { ChatWidget } from '../components/ChatWidget';
import { KpiCard } from '../components/hero/KpiCard';
import { LocationCheck } from '../components/hero/LocationCheck';
import { TimelineSlider } from '../components/hero/TimelineSlider';
import { InsightLine } from '../components/hero/InsightLine';
import { ProfileChips } from '../components/hero/ProfileChips';
import { RegionMiniCard } from '../components/hero/RegionMiniCard';
import { useHeroState } from '../hooks/useHeroState';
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
  CHAT_ENABLED,
  formatInt,
  formatJutaPenduduk,
  formatPm25,
  formatTanggalPendek,
  getRowKategori,
  getRowValue,
  getStaleDaysCount,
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
  const hero = useHeroState(ews, overview);
  const {
    horizon,
    setHorizon,
    dataDate,
    dates,
    selectedKode,
    selectedRow,
    selectWilayah,
    profile,
    profileDef,
    selectProfile,
    playing,
    togglePlay,
    activeCategory,
    setActiveCategory,
    reducedMotion,
    avgByHorizon,
    alertCountByHorizon,
  } = hero;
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

  const staleDays = isFallback ? 0 : getStaleDaysCount(dataDate);
  const stale = staleDays > 1;

  const horizonAvg = avgByHorizon[horizon];
  const horizonAlertCount = alertCountByHorizon[horizon];
  const horizonHeading =
    horizon === 'd0' ? 'Aktual · Hari Ini' : horizon === 'd1' ? 'Besok · H+1' : 'Lusa · H+2';
  const horizonShort = horizon === 'd0' ? 'Aktual' : horizon === 'd1' ? 'H+1' : 'H+2';
  const horizonDate = dates[horizon];

  const activeDist = useMemo(() => {
    const out: Record<string, number> = { Baik: 0, Sedang: 0, 'Tidak Sehat': 0 };
    for (const r of ews.items) {
      const kat = getRowKategori(r, horizon);
      out[kat] = (out[kat] ?? 0) + 1;
    }
    return out;
  }, [ews.items, horizon]);

  const top3Rows = useMemo(() => {
    return [...ews.items]
      .sort((a, b) => (getRowValue(b, horizon) ?? -1) - (getRowValue(a, horizon) ?? -1))
      .slice(0, 3);
  }, [ews.items, horizon]);

  const previewRow = useMemo(() => {
    return ews.items[0] ?? overview.top_h1[0];
  }, [ews.items, overview.top_h1]);

  const handleMapSelect = useCallback(
    (kode: string | null) => {
      if (kode) selectWilayah(kode, 'map');
    },
    [selectWilayah]
  );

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
          <div className="hero-container hero-split">
            <div className="hero-left">
              <div className="hero-eyebrow-row hero-anim" style={{ animationDelay: '0ms' }}>
                <span className="hero-eyebrow">
                  <span
                    className={`hero-eyebrow__dot${
                      isFallback ? ' is-preview' : stale ? ' is-stale' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {isFallback
                      ? 'PRATINJAU DATA · PULAU JAWA · 119 KAB/KOTA'
                      : 'EARLY WARNING · PULAU JAWA · 119 KAB/KOTA'}
                  </span>
                </span>
                {stale && (
                  <span className="hero-stale-badge">Tertunda {staleDays} hari</span>
                )}
                <span className="hero-data-date mono">
                  Data per {formatTanggalPendek(dataDate)}
                </span>
              </div>

              <h1 className="hero-title hero-anim" style={{ animationDelay: '80ms' }}>
                Tahu kualitas udara besok, sebelum keluar rumah.
              </h1>

              <p className="hero-lead hero-anim" style={{ animationDelay: '160ms' }}>
                Prediksi PM2.5 harian per kabupaten/kota, diperbarui setiap pukul 06:00 WIB,
                dibandingkan dengan ambang BMKG/ISPU.
              </p>

              <LocationCheck
                rows={ews.items}
                horizon={horizon}
                selectedRow={selectedRow}
                onSelect={(kode) => selectWilayah(kode, 'lokasi')}
                onClear={() => selectWilayah(null, null)}
                profileLabel={profileDef.label}
                profileAdvice={profile === 'umum' ? null : profileDef.advice}
              />

              <div className="hero-kpis">
                <KpiCard
                  value={horizonAvg}
                  decimals={1}
                  unit="µg/m³"
                  label={`Rata-rata ${horizonShort}`}
                  tooltipText="Ambang > 55,4 µg/m³ = Tidak Sehat (BMKG/ISPU)."
                  delayMs={240}
                  reducedMotion={reducedMotion}
                />
                <KpiCard
                  value={horizonAlertCount}
                  decimals={0}
                  label={`Wilayah waspada ${horizonShort}`}
                  isAlert={horizonAlertCount > 0}
                  tooltipText="Jumlah kabupaten/kota dengan PM2.5 > 55,4 µg/m³ (Tidak Sehat ke atas)."
                  delayMs={320}
                  reducedMotion={reducedMotion}
                />
                <KpiCard
                  value={overview.total_wilayah}
                  decimals={0}
                  label="Wilayah dipantau"
                  tooltipText="Total kabupaten/kota di Pulau Jawa yang dipantau."
                  delayMs={400}
                  reducedMotion={reducedMotion}
                />
              </div>

              <div className="hero-actions hero-anim" style={{ animationDelay: '320ms' }}>
                <a href="/dashboard" className="btn btn--solid btn--lg">
                  Buka Dashboard
                  <ArrowRightIcon size={16} />
                </a>
                <a
                  href="#cara-kerja"
                  className="hero-text-link"
                  onClick={(e) => handleNavClick(e, 'cara-kerja')}
                >
                  Lihat cara kerja
                </a>
              </div>

              <p className="hero-note hero-anim" style={{ animationDelay: '400ms' }}>
                Estimasi model dari data Open-Meteo (grid ~40 km), bukan klaim medis.
              </p>
            </div>

            <div className="hero-right">
              <div className="hero-map-card hero-anim" style={{ animationDelay: '160ms' }}>
                <div className="hero-map-card__head">
                  <div>
                    <div className="eyebrow">Peta Risiko · {formatTanggalPendek(horizonDate)}</div>
                    <h2 className="hero-map-card__title">{horizonHeading}</h2>
                  </div>
                  <TimelineSlider
                    horizon={horizon}
                    dates={dates}
                    onChange={setHorizon}
                    playing={playing}
                    onTogglePlay={togglePlay}
                    reducedMotion={reducedMotion}
                  />
                </div>

                <InsightLine
                  alertCount={alertCountByHorizon.d1}
                  total={overview.total_wilayah}
                  delta={alertCountByHorizon.d1 - alertCountByHorizon.d0}
                />

                <ProfileChips active={profile} onChange={selectProfile} />

                <div className="hero-map-stage">
                  <JavaMap
                    mode="paper"
                    items={ews.items}
                    horizon={horizon}
                    selectedKode={selectedKode}
                    onSelectWilayah={handleMapSelect}
                    activeCategory={activeCategory}
                    highlightThreshold={profile === 'umum' ? null : profileDef.threshold}
                    reducedMotion={reducedMotion}
                  />
                  {selectedRow && (
                    <RegionMiniCard
                      row={selectedRow}
                      horizon={horizon}
                      onClose={() => selectWilayah(null, null)}
                    />
                  )}
                </div>

                <div className="hero-map-meta">
                  <div className="hero-legend" role="group" aria-label="Sorot kategori peta">
                    {BMKG_CATEGORIES.map((cat) => {
                      const on = activeCategory === cat.nama;
                      const dim = activeCategory !== null && !on;
                      return (
                        <button
                          key={cat.nama}
                          type="button"
                          className={`hero-legend__item hero-legend__btn${on ? ' is-active' : ''}${
                            dim ? ' is-dim' : ''
                          }`}
                          aria-pressed={on}
                          onClick={() =>
                            setActiveCategory((curr) => (curr === cat.nama ? null : cat.nama))
                          }
                          title={`Sorot wilayah kategori ${cat.nama}`}
                        >
                          <span
                            className="hero-legend__dot"
                            style={{ background: cat.fill }}
                          />
                          <span>{cat.nama}</span>
                          <span className="hero-legend__count">
                            ({formatInt(activeDist[cat.nama] ?? 0)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <span className="hero-legend__threshold">
                    AMBANG 55,4 <span style={{ textTransform: 'none' }}>µg/m³</span>
                  </span>
                </div>

                <div className="hero-top3-strip" aria-label="Tiga wilayah PM2.5 tertinggi">
                  <div className="hero-top3-strip__head">
                    Top 3 wilayah ({horizon === 'd0' ? 'Aktual' : horizon === 'd1' ? 'H+1' : 'H+2'})
                  </div>
                  <div className="hero-top3-list" key={horizon}>
                    {top3Rows.map((row, idx) => {
                      const val = getRowValue(row, horizon);
                      const kat = getRowKategori(row, horizon);
                      const shortName = row.nama_kabkota.replace(/^Kabupaten\s+/i, 'Kab. ');
                      return (
                        <div key={row.kode_kabkota} className="hero-top3-item hero-top3-item--in">
                          <span className="hero-top3-item__rank mono">0{idx + 1}</span>
                          <span className="hero-top3-item__name" title={row.nama_kabkota}>
                            {shortName}
                          </span>
                          <span className="hero-top3-item__val mono">
                            {formatPm25(val)} µg/m³
                          </span>
                          <CategoryChip kategori={kat} fallbackValue={val} />
                        </div>
                      );
                    })}
                  </div>
                </div>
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
                    MAE, RMSE, R², skill vs persistence, confusion matrix 3 kategori, serta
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
                    <span className={`tag${CHAT_ENABLED ? '' : ' tag--soon'}`}>
                      {CHAT_ENABLED ? 'AKTIF' : 'RANCANGAN'}
                    </span>
                  </div>
                  <p className="feature-card__desc">
                    Chatbot hybrid: pertanyaan angka wilayah diambil dari database, sementara
                    pertanyaan konsep dijawab dari dokumen resmi dengan sitasi.
                  </p>
                </div>
                <a
                  href={CHAT_ENABLED ? '/dashboard' : '#telegram'}
                  className="feature-card__link"
                  onClick={
                    CHAT_ENABLED
                      ? undefined
                      : (e) => handleNavClick(e, 'telegram')
                  }
                >
                  {CHAT_ENABLED ? 'Buka di dashboard' : 'Lihat rancangan UI'}{' '}
                  <ArrowRightIcon size={14} />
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
              Kategori risiko memakai 3 tingkat ringkas dari 5 ambang BMKG/ISPU (Baik, Sedang,
              Tidak Sehat) yang dipetakan dari prediksi regresi; bukan diagnosis medis.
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
                  <a href="/verifikasi-alert" className="btn btn--ghost-light btn--sm">
                    Verifikasi alert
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
                        {formatPm25(previewRow?.pm25_hari_ini)}
                      </div>
                    </div>
                    <div className="mock-cell">
                      <div className="mock-cell__label">Besok H+1</div>
                      <div className="mock-cell__val">
                        {formatPm25(previewRow?.pm25_h1)}
                      </div>
                    </div>
                    <div className="mock-cell">
                      <div className="mock-cell__label">Lusa H+2</div>
                      <div className="mock-cell__val">
                        {formatPm25(previewRow?.pm25_h2)}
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
                <div className="eyebrow">
                  {CHAT_ENABLED ? 'Aktif' : 'Rancangan'} · Asisten Tanya AirGuard
                </div>
                <h3 className="rag-card__title">Tanya angka, atau tanya konsep.</h3>
                <p className="rag-card__lead">
                  Hybrid chatbot: pertanyaan wilayah dijawab lewat query terparameterisasi ke
                  database, pertanyaan konsep diambil dari dokumen resmi dengan sitasi. Angka
                  selalu berasal dari database, bukan tebakan model bahasa.
                </p>
                <span className="tag tag--soon">
                  {CHAT_ENABLED ? 'Aktif di dashboard' : 'Desain UI · belum aktif'}
                </span>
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
      {CHAT_ENABLED && <ChatWidget />}
    </div>
  );
};
