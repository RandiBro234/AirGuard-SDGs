import { useMemo, useState } from 'react';
import {
  formatAngka,
  formatTanggal,
  useLandingData,
} from '../hooks/useLandingData';
import { JavaMap } from '../components/JavaMap';
import {
  ContourBackdrop,
  IconActivity,
  IconArrowRight,
  IconArrowUpRight,
  IconBell,
  IconLayers,
  IconLeaf,
  IconPin,
  IconWind,
  Spark,
} from '../components/Marks';

const FEATURES = [
  {
    no: '01',
    title: 'Peringatan Dini H+1 & H+2',
    desc: 'Prediksi angka dan kategori risiko dua hari ke depan untuk 119 kabupaten/kota di Pulau Jawa.',
    icon: <IconBell />,
    href: '/dashboard',
    cta: 'Buka dashboard',
  },
  {
    no: '02',
    title: 'Peta Risiko PM2.5',
    desc: 'Choropleth risiko kualitas udara 119 kabupaten/kota di Pulau Jawa, bukan pulau lain.',
    icon: <IconLayers />,
    href: '/dashboard',
    cta: 'Lihat peta risiko',
  },
  {
    no: '03',
    title: 'Proyeksi Musiman',
    desc: 'Pola bulanan dan kalender risiko untuk perencanaan jangka menengah.',
    icon: <IconActivity />,
    href: '#sdg',
    cta: 'Pelajari cakupan',
  },
  {
    no: '04',
    title: 'Telegram Berbasis GPS',
    desc: 'Bagikan lokasi, terima laporan personal setiap pukul 06:00 WIB.',
    icon: <IconPin />,
    href: '#telegram',
    cta: 'Aktifkan notifikasi',
  },
];

export function Landing() {
  const { overview, ews, isLive } = useLandingData();
  const [mapMode, setMapMode] = useState<'now' | 'h1' | 'h2'>('h1');
  const [activeNav, setActiveNav] = useState<string>('beranda');

  const scrollToSection = (id: string) => {
    setActiveNav(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const mapItems = useMemo(() => ews?.items ?? overview.top_h1, [ews, overview.top_h1]);
  const top = overview.top_h1[0];

  const alertH1 = useMemo(() => {
    if (ews) {
      return ews.items.filter((it) => (it.pm25_h1 ?? 0) > 55.4).length;
    }
    return Object.entries(overview.distribusi_h1)
      .filter(([nama]) => nama === 'Tidak Sehat' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya')
      .reduce((sum, [, n]) => sum + n, 0);
  }, [ews, overview.distribusi_h1]);

  const kategoriList = overview.kategori_bmkg;
  const h1Date = formatTanggal(overview.tanggal_h1);

  return (
    <div className="page landing-page">
      <nav className="nav-pill" aria-label="Navigasi utama">
        <a
          className="brand"
          href="#beranda"
          aria-label="AirGuard SDGs — kembali ke atas"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection('beranda');
          }}
        >
          <Spark className="brand__spark" />
          <span>AirGuard SDGs</span>
        </a>
        <div className="nav-pill__links">
          {[
            { id: 'beranda', label: 'Ringkasan' },
            { id: 'fitur', label: 'Fitur' },
            { id: 'sdg', label: 'Dampak' },
            { id: 'cara-kerja', label: 'Cara Kerja' },
            { id: 'telegram', label: 'Notifikasi' },
          ].map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={activeNav === item.id ? 'is-active' : ''}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
        </div>
        <a className="btn btn--solid btn--sm" href="/dashboard">
          Buka Dashboard
        </a>
      </nav>

      <section className="hero-shell" id="beranda">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-eyebrow">
              <span className="dot dot--live" aria-hidden="true" />
              Peringatan dini kualitas udara · Pulau Jawa
            </p>
            <h1 className="hero-title">
              Lihat wilayah yang perlu <span className="hero-title__accent">siaga lebih dulu.</span>
            </h1>
            <p className="hero-lead">
              Sistem peringatan dini PM2.5 dan risiko kebakaran lahan untuk 119 kabupaten/kota di
              Pulau Jawa. Prediksi H+1 dan H+2 siap setiap pukul 06:00 WIB.
            </p>
            <div className="hero-actions">
              <a className="btn btn--solid btn--lg" href="/dashboard">
                Buka peta wilayah
                <IconArrowRight />
              </a>
              <a
                className="btn btn--ghost btn--lg"
                href="#cara-kerja"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('cara-kerja');
                }}
              >
                Lihat cara kerja
              </a>
            </div>
            <p className="hero-note">
              Peringatan risiko adalah estimasi model untuk kewaspadaan dini, bukan klaim medis.
            </p>
          </div>

          <div className="hero-map-stage">
            <div className="hero-map-head">
              <div className="hero-map-head__title">
                <span className="mono hero-map-head__tag">PETA RISIKO WILAYAH</span>
                <strong>
                  {mapMode === 'now' ? 'Aktual' : mapMode === 'h1' ? 'Besok · H+1' : 'Lusa · H+2'}
                </strong>
              </div>
              <div className="map-tabs" role="tablist" aria-label="Pilih horizon peta">
                {(['now', 'h1', 'h2'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mapMode === m}
                    className={`map-tab ${mapMode === m ? 'map-tab--on' : ''}`}
                    onClick={() => setMapMode(m)}
                  >
                    {m === 'now' ? 'Aktual' : m === 'h1' ? 'Besok' : 'Lusa'}
                  </button>
                ))}
              </div>
            </div>
            <JavaMap items={mapItems} variant="hero" colorBy={mapMode} />
            <div className="hero-map-legend" aria-label="Legenda kategori kualitas udara">
              {kategoriList.map((k) => (
                <span key={k.nama_kategori}>
                  <i style={{ background: kategoriWarna(k.nama_kategori) }} />
                  {k.nama_kategori}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="dark-band" aria-label="Ringkasan cakupan sistem">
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
              <p className="eyebrow eyebrow--light">Dari data ke peringatan</p>
              <h2 className="section-title section-title--light">
                Sebelum Anda keluar rumah,
                <br />
                risikonya sudah terbaca.
              </h2>
            </div>
            <div className="band-head__side">
              <p>
                Observasi harian bertemu prediksi H+1 dan H+2. Semua wilayah dihitung dengan
                jendela riwayat yang sama, lalu diringkas menjadi peringatan yang mudah dibaca.
              </p>
              <div className="band-actions">
                <a className="btn btn--light" href="/dashboard">
                  Buka Dashboard
                  <IconArrowRight />
                </a>
                <span className={`live-pill ${isLive ? 'live-pill--on' : ''}`}>
                  <span className="dot" />
                  {isLive ? 'Data live' : 'Pratinjau data'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="features section" id="fitur">
        <div className="container">
          <div className="feature-head">
            <div>
              <p className="eyebrow">Fitur unggulan</p>
              <h2 className="section-title">Empat lapis perlindungan untuk udara Jawa.</h2>
            </div>
            <p className="section-lead">
              Bukan sekadar angka di layar. Setiap lapis menjawab pertanyaan berbeda: apa kondisi
              sekarang, apa yang mungkin terjadi besok, dan kapan harus bertindak.
            </p>
          </div>

          <div className="feature-cards">
            {FEATURES.map((f) => (
              <a className={`feature-card feature-card--${f.no}`} href={f.href} key={f.no}>
                <div className="feature-card__top">
                  <span className="feature-card__no mono">{f.no}</span>
                  <span className="feature-card__icon">{f.icon}</span>
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
                <span className="feature-card__cta">
                  {f.cta}
                  <IconArrowRight />
                </span>
              </a>
            ))}
          </div>

          <div className="feature-note">
            <IconWind />
            <span>
              Dirancang khusus untuk Pulau Jawa: 6 provinsi, 119 kabupaten/kota. Tidak ada wilayah
              di luar Jawa dalam cakupan data.
            </span>
            <span className="mono feature-note__meta">
              DISTRIBUSI H+1 · {h1Date.toUpperCase()} · {alertH1} WILAYAH &gt; 55,4 µg/m³
            </span>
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
                Data terbuka per kabupaten/kota membantu perencanaan transportasi, tata ruang, dan
                respons lingkungan.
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
                Pemantauan risiko PM2.5 dan pola musiman mendukung respons lebih awal terhadap
                polusi udara musiman.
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

      <section className="cta-section section" id="telegram">
        <div className="container">
          <div className="cta-card">
            <ContourBackdrop className="cta-contour" />
            <div className="cta-copy">
              <p className="eyebrow eyebrow--light">Notifikasi Telegram · @airguard_jawa_ews_bot</p>
              <h2 className="section-title section-title--light">Aktifkan notifikasi wilayah Anda.</h2>
              <p className="section-lead section-lead--light">
                Ketik <span className="mono">/start</span>, bagikan lokasi GPS, dan bot mencocokkan
                koordinat ke kabupaten/kota terdekat. Laporan personal dikirim setiap pukul 06:00 WIB
                atau kapan saja lewat <span className="mono">/cek</span>.
              </p>
              <div className="cta-actions">
                <a
                  className="btn btn--light btn--lg"
                  href="https://t.me/airguard_jawa_ews_bot"
                  target="_blank"
                  rel="noreferrer"
                >
                  Mulai di Telegram
                  <IconArrowUpRight />
                </a>
                <a className="btn btn--ghost-light btn--lg" href="/dashboard">
                  Lihat dashboard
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
              <p>Peringatan dini kualitas udara dan risiko kebakaran lahan untuk Pulau Jawa.</p>
              <p className="mono footer-scope">Pulau Jawa · 6 provinsi · 119 kabupaten/kota</p>
            </div>
            <div className="footer-col">
              <span className="mono footer-col__title">PLATFORM</span>
              <a href="#beranda">Beranda</a>
              <a href="#fitur">Fitur</a>
              <a href="/dashboard">Peta Risiko</a>
              <a href="/dashboard">Dashboard</a>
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
                Data PM2.5: Open-Meteo · Kategori: BMKG/ISPU. Bukan klaim medis.
              </p>
            </div>
            <span className="mono">© 2026 AirGuard SDGs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function kategoriWarna(nama: string | null): string {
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

export function kategoriTeks(nama: string | null): string {
  if (nama === 'Sedang' || nama === 'Sangat Tidak Sehat' || nama === 'Berbahaya') {
    return '#FFFFFF';
  }
  return '#14212B';
}
