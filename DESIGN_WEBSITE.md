# DESIGN_WEBSITE.md — AirGuard SDGs v2

**Status:** spesifikasi final untuk implementasi ulang frontend (v1.1)  
**Untuk:** agent baru yang belum tahu proyek ini — baca dokumen ini + `PRD.md`, lalu bisa langsung membangun frontend  
**Cakupan:** Landing Page publik + Dashboard operator/peneliti, Pulau Jawa (6 provinsi · 119 kabupaten/kota)  
**Stack terkunci:** React 19 + TypeScript + Vite 6, CSS custom properties (tanpa Tailwind/UI kit), SVG peta & chart buatan sendiri

---

## 0. Brief Singkat untuk Agent Baru

### 0.1 Apa yang dibangun
Dua permukaan dalam satu aplikasi frontend:

1. **Landing page (`/`)** — halaman publik satu scroll, 5 seksi full-viewport + footer, navbar sticky yang scroll ke seksi di halaman yang sama (bukan pindah halaman):
   `Ringkasan · Fitur · Dampak · Cara Kerja · Notifikasi`, plus tombol `Buka Dashboard`.
2. **Dashboard (`/dashboard`)** — ruang kerja operator/peneliti dengan **5 tab penuh**:
   `Peta · Analisis · Proyeksi · Evaluasi Model · Semua Wilayah`.
3. **Chatbot Hybrid RAG aktif** — `ChatWidget` mengambang di landing dan dashboard (menyala via `VITE_CHAT_ENABLED=true`), kartu fitur ke-6 berstatus `AKTIF`.

### 0.2 Kunci keputusan (jangan diubah tanpa persetujuan)
- **5 tab dashboard penuh** (bukan 3 tab).
- **6 kartu fitur di landing**: semuanya `AKTIF` saat `VITE_CHAT_ENABLED=true`; kartu 06 (Asisten Tanya AirGuard) jatuh ke `RANCANGAN` bila flag mati.
- **Landing dan dashboard terpisah** (`/` vs `/dashboard`), berbagi token visual yang sama.
- **Navbar landing = scroll dalam halaman** ke seksi `#beranda`, `#fitur`, `#sdg`, `#cara-kerja`, `#telegram`.
- **Tema:** permukaan putih, border hairline `#e0e7e5`/`#e1e8e6`, bayangan halus, teal `#0f5c5c`, alert vermilion `#c43d1e`. Bukan neo-brutalis.
- **Tanpa dependency UI tambahan.** Hanya `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`.
- **Tanpa kata "hotspot" di UI.** **Tanpa klaim medis.**
- **Kategori risiko tampilan = 3 tingkat** (Baik/Sedang/Tidak Sehat) hasil remap 5 ambang BMKG/ISPU di backend (§3.2); classifier 3 kelas hanya pendukung.
- **Data nyata dari API**; jika API gagal, landing memakai fallback berlabel `Pratinjau data`, dashboard menampilkan pesan gagal per kartu.

### 0.3 Aset yang sudah disediakan (wajib dipakai, jangan dibuat ulang)
| File | Isi | Pemakaian |
|---|---|---|
| `frontend/public/jawa-kabkota.json` | GeoJSON FeatureCollection 119 kab/kota; `properties: { kode, nama }` (kode format `33.19`) | Poligon choropleth peta |
| `frontend/src/assets/jawa-provinsi.json` | GeoJSON FeatureCollection 6 provinsi; `properties: { kode, nama }` | Outline batas provinsi |
| `frontend/public/jawa-satelit-102.jpg` | Citra satelit Pulau Jawa, bbox `102.0–117.5 BT`, `-11.2–-3.6 LS` | Basemap satelit tab Peta |

Catatan: jika source frontend lain masih ada di repo, anggap belum ada — bangun ulang dari nol dan hanya pertahankan 3 aset di atas.

### 0.4 Backend yang sudah berjalan (jangan diubah untuk pekerjaan frontend)
- API FastAPI: `http://127.0.0.1:8000` (prefix semua endpoint `/api`).
- PostgreSQL di `localhost:5435`, database `airguard`.
- `/api/health` → `{ "status": "ok", "database": "connected" }`.
- CORS sudah diatur di `backend/main.py`.
- Frontend memanggil API lewat path relatif `/api/*` (same-origin). Vite dev/preview mem-proxy `/api` ke `http://127.0.0.1:8000` (`vite.config.ts`); override lewat `VITE_API_URL` bila API beda origin.

### 0.5 Perintah kerja
```powershell
# dari root repo
cd frontend
npm install
npm run dev        # Vite di http://127.0.0.1:5173
npx tsc --noEmit   # cek tipe
npx vite build     # build produksi
```
- `frontend/vite.config.ts`: `server: { port: 5173, host: '127.0.0.1' }`.
- Routing cukup berbasis `window.location.pathname` (`/` → Landing, `/dashboard` → Dashboard). Tanpa react-router.

### 0.6 File yang diharapkan
```text
frontend/
  index.html                      # font preconnect + Google Fonts
  package.json
  tsconfig.json                   # strict, jsx react-jsx, resolveJsonModule
  vite.config.ts
  public/
    jawa-kabkota.json
    jawa-satelit-102.jpg
  src/
    main.tsx
    App.tsx                       # route / vs /dashboard
    vite-env.d.ts
    styles.css                    # seluruh token + komponen + responsive
    assets/jawa-provinsi.json
    hooks/useLandingData.ts       # tipe, fetch API, fallback, formatter, warna kategori
    components/
      JavaMap.tsx                 # peta SVG interaktif
      TrendChart.tsx              # grafik tren analitik
      Marks.tsx                   # ikon SVG + dekorasi
    pages/
      Landing.tsx
      Dashboard.tsx
```
Nama internal boleh berbeda selama perilaku, tampilan, dan kontrak data sesuai dokumen ini.

---

## 1. Prinsip Desain

1. **Data jadi hero, bukan dekorasi.** Angka PM2.5, peta, dan status wilayah memegang area terbesar. Ikon dan ornamen hanya pendukung.
2. **Dua permukaan, satu bahasa visual.**
   - **Landing** = publik, naratif, scroll per seksi, menjelaskan *apa, kenapa, bagaimana*.
   - **Dashboard** = alat kerja, padat, 5 tab, menjelaskan *di mana, seberapa, seberapa yakin*.
   - Keduanya berbagi token warna, tipografi, radius, dan bayangan yang sama.
3. **Hairline editorial.** Permukaan putih, garis 1 px `#e0e7e5`, bayangan sangat halus. Bukan neo-brutalis (tanpa border hitam tebal, tanpa offset shadow).
4. **Jujur soal ketidakpastian.** Setiap angka prediksi punya konteks: horizon (H+1/H+2), ambang BMKG/ISPU, sumber Open-Meteo (grid CAMS ~40 km), dan disclaimer bukan klaim medis.
5. **Aksesibel tanpa mode khusus.** Kontras teks AA, fokus terlihat, status tidak hanya lewat warna, peta punya padanan tabel.
6. **Ringan.** Tanpa dependencies UI tambahan, tanpa font lebih dari dua keluarga, grafik SVG inline.

---

## 2. Bahasa & Nada

- Bahasa Indonesia baku, ringkas, operasional. Hindari hiperbola dan klaim medis.
- Istilah baku di seluruh UI:
  - **Kategori risiko:** `Baik`, `Sedang`, `Tidak Sehat` (3 tingkat tampilan, hijau/kuning/merah) — remap UI dari 5 ambang BMKG/ISPU di backend (`Sangat Tidak Sehat` + `Berbahaya` digabung ke `Tidak Sehat`).
  - **Horizon:** `Aktual` (hari ini, H+0), `Besok` (H+1), `Lusa` (H+2). Tag teknis memakai `H+1`/`H+2`.
  - **Wilayah:** `kabupaten/kota`, `Pulau Jawa · 6 provinsi · 119 kabupaten/kota`.
  - **Ambang alert:** `> 55,4 µg/m³` (= mulai kategori Tidak Sehat).
- **Dilarang muncul di UI:** kata "hotspot", klaim medis/diagnosis, "AI memprediksi dengan pasti", angka tanpa periode data, emoji dekoratif.
- **Badge kejujuran data:**
  - API hidup → `Data live`
  - Fallback/pratinjau → `Pratinjau data`
  - Data tertinggal dari hari ini → tampilkan tanggal data eksplisit dan label `Data per <tanggal>` (bukan pura-pura live). Di dashboard, jika `tanggal_h1 < hari ini`, tampilkan pill status `DATA TERTUNDA · <tanggal>` + banner tipis.

---

## 3. Token Warna

### 3.1 Permukaan & tinta

| Token | Nilai | Pemakaian |
|---|---|---|
| `--bg` | `#edf1ef` | Latar halaman dashboard & landing (seksi selang-seling) |
| `--surface` | `#ffffff` | Kartu, topbar, panel detail, seksi putih |
| `--surface-soft` | `#f7faf9` | Kartu sekunder, isi mock chat, track bar |
| `--ink` | `#102028` | Teks utama, angka |
| `--muted` | `#5c6d72` | Teks sekunder, deskripsi |
| `--faint` | `#7a898d` | Label mikro, metadata, catatan |
| `--line` | `#e0e7e5` | Border hairline kartu/panel |
| `--line-soft` | `#edf1ef` | Pemisah baris dalam kartu |
| `--line-strong` | `#dbe4e2` | Border input, kontrol |
| `--dark` | `#0d2b2d` | Panel CTA Telegram, kartu gelap |
| `--teal` | `#0f5c5c` | Aksi utama, tag, garis aktif, tautan |
| `--teal-deep` | `#0a4444` | Hover aksi utama |
| `--teal-soft` | `#e7f2f0` | Latar ikon/badge netral |
| `--alert` | `#c43d1e` | Peringatan, ambang alert, delta naik |
| `--alert-soft` | `#fff7f4` | Latar kartu waspada, border `#f2d6ca` |
| `--ok` | `#1f9d6b` | Titik live, delta turun (`#1b7a58`) |

### 3.2 Palet kategori risiko (3 tingkat tampilan) — satu sumber warna

Backend tetap menyimpan 5 ambang BMKG/ISPU; UI hanya menampilkan 3 tingkat (hijau/kuning/merah). `Sangat Tidak Sehat` + `Berbahaya` digabung ke `Tidak Sehat`.

| Kategori UI | Rentang (µg/m³) | Warna isi peta | Warna teks chip |
|---|---|---|---|
| Baik | 0 – 15,5 | `#3aa873` | `#1c6b46` |
| Sedang | 15,6 – 55,4 | `#e8a52f` | `#7a4f06` |
| Tidak Sehat | > 55,4 | `#d24c3b` | `#9a2c1f` |

Aturan pemakaian:
- **Peta:** isi opak (0,92 di basemap kertas; 0,68 di atas citra satelit) + garis batas putih tipis. Wilayah tanpa data = `#d7dedb`.
- **Chip/label kategori:** latar = warna kategori pada opasitas ~14%, teks = varian gelap di atas, titik bulat warna kategori. Jangan menaruh teks putih di atas warna kategori (kontras gagal).
- **Chart:** garis kategori memakai warna isi; pita ketidakpastian memakai teal/alert transparan, bukan warna kategori.
- Warna tidak boleh jadi satu-satunya pembeda — selalu ada teks kategori.
- Warna dari API (`warna_h1`, `warna_h2`, `warna_hex`) **tidak dipakai langsung**; UI memetakan `nama_kategori` ke palet ini.

### 3.3 Warna khusus peta
- Basemap kertas (non-satelit): laut `#d9e5e3`, garis pantai `#0b2f36`, garis grid `#0b2f36` 14%, label laut/provinsi `rgba(15,28,36,0.62)` dengan halo `rgba(251,250,245,0.78)`.
- Basemap satelit: latar `#0c2130` → `#14313f`, outline provinsi putih 55%, garis kab/kota putih 72% (aktif: putih penuh, tebal 2,4).

---

## 4. Tipografi

| Peran | Font | Ukuran | Berat | Catatan |
|---|---|---|---|---|
| Hero title | Plus Jakarta Sans | `clamp(2.2rem, min(4.6vw, 7.4vh), 4.6rem)` | 700 | line-height 1.02, tracking −0.045em |
| Section title | Plus Jakarta Sans | `clamp(1.8rem, 3vw, 2.6rem)` | 700 | line-height 1.1, tracking −0.035em |
| Judul kartu | Plus Jakarta Sans | 17–18 px | 700 | tracking −0.02em |
| Body | Plus Jakarta Sans | 13–15 px | 400–500 | line-height 1.55–1.65 |
| Lead | Plus Jakarta Sans | 14–15 px | 400 | `--muted`, max-width 420–480 px |
| Eyebrow/tag | IBM Plex Mono | 9–10 px | 600 | uppercase, tracking 0.1em, `--teal` |
| Angka metrik | IBM Plex Mono | 28–34 px | 600 | `tabular-nums`, tracking −0.04em |
| Label tabel | IBM Plex Mono | 9 px | 600 | uppercase, tracking 0.07em |
| Sumbu grafik | IBM Plex Mono | 9 px | 400 | `--faint` |

Aturan:
- Semua angka dinamis (PM2.5, persen, tanggal, jumlah) memakai kelas `.mono` + `font-variant-numeric: tabular-nums`.
- Format angka: `toLocaleString('id-ID')`; 1 desimal untuk PM2.5; 0 desimal untuk ringkasan/peringkat; koma desimal.
- Format tanggal: `20 Des 2026` (pendek) dan `20 Desember 2026` (panjang). Sumbu grafik: `20 Des`.
- Muat font via preconnect Google Fonts: `Plus Jakarta Sans` (400–800) + `IBM Plex Mono` (400–600).

---

## 5. Tata Letak, Spasi, Bentuk

- **Grid:** 12 kolom konseptual; gap utama 16 px; gap rapat 10–14 px.
- **Container:** `min(1360px, calc(100% - 48px))` untuk landing dan dashboard lebar; topbar dashboard `min(1440px, calc(100% - 48px))`; mobile `calc(100% - 28px)`.
- **Skala spasi:** 4 → 8 → 12 → 16 → 22 → 28 → 36 → 56 → 84 px.
- **Seksi landing:** padding vertikal 84 px desktop / 56 px mobile; tiap seksi `min-height: calc(100svh - 68px)`.
- **Radius:** chip/pill 999 px; tombol pill 999 px; kartu 16–18 px; kartu besar/panel 20–22 px; input 999 px; sel kalender 8 px.
- **Border:** selalu 1 px `--line`; aksen kiri 3 px hanya untuk panel intisari dan catatan.
- **Bayangan:**
  - Kartu diam: `0 1px 2px rgba(16,32,40,.03)`
  - Kartu hover: `0 12px 28px rgba(16,32,40,.08)`
  - Panel mengambang di peta: `0 16px 40px rgba(3,17,24,.22)`
- **Ikon:** SVG stroke 1.6, ukuran 18 px (14–16 px di dalam tombol/chip), warna `currentColor`.

---

## 6. Komponen Inti

### 6.1 Tombol `.btn`
- Varian: `solid` (teal), `ghost` (putih + border), `light` (putih di atas gelap), `ghost-light` (outline putih di atas gelap).
- Ukuran: `sm` (10×16 px, 12,5 px), default (12×22 px, 13,5 px), `lg` (15×28 px, 14,5 px).
- State: hover ganti latar; `:focus-visible` outline 2 px `--teal` offset 2 px; disabled opasitas 0,5.

### 6.2 Navbar Landing
- Sticky top 0, tinggi 68 px, latar putih 90% + blur kuat (`backdrop-filter: blur(14px)`), border bawah hairline.
- Grid 3 kolom: brand kiri · 5 link seksi di tengah · tombol `Buka Dashboard` di kanan.
- Link: `Ringkasan` (`#beranda`) · `Fitur` (`#fitur`) · `Dampak` (`#sdg`) · `Cara Kerja` (`#cara-kerja`) · `Notifikasi` (`#telegram`).
- Perilaku: klik link = `scrollIntoView({ behavior: 'smooth', block: 'start' })` ke seksi ber-id, `preventDefault`, set link aktif (underline 2 px teal). Bukan navigasi ke halaman lain.
- Setiap seksi `scroll-margin-top: 68px`; target mendarat tepat di bawah navbar.
- **Mobile (<760 px):** navbar jadi 2 baris (brand + tombol `Buka Dashboard` di atas, lalu link scroll horizontal di bawah); tinggi ±94 px; `scroll-margin-top: 104px`.
- Klik `Buka Dashboard` → `/dashboard`.

### 6.3 Tab/pill horizon `.map-tabs`
- Kontainer pill `#f1f5f4`, border hairline, padding 4 px.
- Item aktif: latar putih, teks `--ink`, shadow tipis.
- Di peta satelit: kontrol horizon mengambang berbentuk pill putih, dua baris teks (`BESOK` + tanggal mono).

### 6.4 Kartu statistik `.dash-stat`
- Label mono uppercase, angka 28–34 px mono, keterangan kecil.
- Varian alert: latar `--alert-soft`, border `#f2d6ca`, angka `--alert`.
- Varian delta: naik = `--alert`, turun = `#1b7a58`, pakai tanda `+`/`−`.

### 6.5 Kartu `.dash-card`
- Putih, hairline, radius 18 px, padding 24×26 px (18×14 px mobile).
- Header: eyebrow mono + judul 18 px + slot kanan (total/aksi).
- State: loading → teks `Memuat …`; error → `… gagal dimuat.`; kosong → `Belum ada data …`.

### 6.6 Tabel `.ews-table`
- Header mono uppercase `--faint`, border bawah `#dbe4e2`.
- Sel 11×14 px, border baris `#eff3f2`, hover baris `#f7faf9`.
- Chip kategori di dalam sel: lihat 3.2. Kolom angka rata kanan memakai tabular-nums.
- Mobile: tabel di dalam `.table-scroll` (overflow-x otomatis), bukan dipecah jadi kartu.

### 6.7 Panel detail peta `.map-detail`
- Mengambang kanan atas di atas peta, lebar `min(300px, calc(100% - 48px))`.
- Isi: label horizon+tanggal, nama wilayah, provinsi, angka besar + chip kategori, rentang ambang, rekomendasi, metadata (angin, penduduk, klaster), baris 3 horizon.
- Tombol tutup bulat 26 px. Klik peta kosong = tutup panel.

### 6.8 Kontrol peta `.jawa-map__controls`
- Tumpukan tombol 42×42 px: `+`, `−`, `⟲` (reset muncul hanya saat peta digeser/di-zoom).
- Peta interaktif: drag, wheel zoom, pinch via pointer events; klik wilayah memilih; gerakan >4 px dianggap drag.
- **Wajib:** `setPointerCapture` baru dipanggil setelah gerakan melewati ambang >4 px, agar klik kab/kota tetap kena ke `<path>`; `onClick` pada path memanggil `e.stopPropagation()` dan diabaikan jika sedang drag.

### 6.9 Chip status `.tag`
- `tag`: latar `--teal-soft`, teks `--teal` (`AKTIF`).
- `tag--soon`: latar `#f1f3f2`, teks `#6c7c80` (`RANCANGAN`).
- Selalu berpasangan dengan teks status, bukan hanya warna.

### 6.10 Mock chat
- Bubble pengguna di kanan (teal), bubble bot di kiri (putih di atas gelap; putih ber-border di atas terang).
- Dipakai di landing: contoh notifikasi Telegram dan contoh jawaban Hybrid RAG.

---

## 7. Landing Page

Satu halaman, 5 seksi + footer. Navigasi hanya scroll di dalam halaman. Tiap seksi minimal satu viewport di bawah navbar; saat diklik, hanya seksi itu yang memenuhi layar (seksi berikutnya tidak mengintip).

### 7.1 Hero — `#beranda` ("Ringkasan")
Latar putih `--surface`, border bawah hairline, `min-height: calc(100svh - 69px)`; padding/margin vertikal memakai `clamp()` berbasis `vh` sehingga seluruh konten muat satu layar desktop (1440×900, 1366×768, 1280×720) tanpa terpotong. Container `max-width: 1200px`; desktop `≥1024 px` grid 2 kolom (`5fr` kiri teks / `7fr` kanan MapCard).
- **Kolom kiri (rata kiri):**
  - Baris eyebrow: dot hijau berdenyut + `EARLY WARNING · PULAU JAWA · 119 KAB/KOTA` (fallback: `PRATINJAU DATA · …`), badge `Tertunda N hari` hanya bila data tertinggal >1 hari, dan satu keterangan `Data per <tanggal>`.
  - Judul `<h1>`: `Tahu kualitas udara besok, sebelum keluar rumah.` (`clamp(2rem, min(4vw, 5.2vh), 3.25rem)`, weight 700, line-height 1.1, tracking `-0.02em`, `text-wrap: balance`).
  - Subteks: `Prediksi PM2.5 harian per kabupaten/kota, diperbarui setiap pukul 06:00 WIB, dibandingkan dengan ambang BMKG/ISPU.` (`--muted`, `max-width: 460px`).
  - **Cek wilayahmu (`LocationCheck`):** input `role="combobox"` autocomplete 119 kab/kota + tombol `Pakai lokasiku` (Geolocation API → wilayah terdekat via haversine); tombol X (`CloseIcon`) terpusat vertikal di dalam input; pesan ramah bila izin ditolak/tidak tersedia; kartu hasil berisi nilai µg/m³, chip kategori, anjuran `rekomendasi_h1`/`h2`, tautan `/dashboard?wilayah=<kode>`. Pilihan disimpan di `localStorage` (`airguard.hero.lokasi.v1`).
  - Tiga KPI card (`KpiCard`): count-up saat masuk viewport (sekali; tanpa animasi bila reduced-motion), label kecil di bawah angka, tombol tooltip `?` (`> 55,4 µg/m³ = Tidak Sehat`):
    - `Rata-rata <horizon>` (µg/m³)
    - `Wilayah waspada <horizon>` (angka `--alert` bila `> 0`)
    - `Wilayah dipantau` (`119`)
  - CTA: `Buka Dashboard` (solid teal, `/dashboard`) + tautan teks `Lihat cara kerja` (smooth-scroll ke `#cara-kerja`).
  - Catatan (`12 px --faint`): `Estimasi model dari data Open-Meteo (grid ~40 km), bukan klaim medis.`
- **Kolom kanan (`MapCard`):**
  - Kartu radius `20 px`, border `1 px --line`, shadow halus, latar `--surface`, padding bawah `clamp(16px, 2.6vh, 22px)`.
  - Header: eyebrow `Peta Risiko · <tanggal>` + judul horizon (`Aktual · Hari Ini` / `Besok · H+1` / `Lusa · H+2`) di kiri; **TimelineSlider** satu baris di kanan: tombol Play/Pause (autoplay 2 detik, nonaktif saat reduced-motion) + range 3 titik (`Aktual`/`H+1`/`H+2`) dengan label dan tanggal pendek di bawah tiap titik. Satu sumber kebenaran horizon + tanggal turunan (`useHeroState`, `addDaysIso`) dipakai bersama KPI, insight, peta, dan Top 3.
  - **InsightLine:** `{n} dari 119 wilayah diprediksi Tidak Sehat besok, {naik/turun} {d} dari hari ini.` dengan ikon panah.
  - Peta choropleth 119 kab/kota (`JavaMap mode="paper"`): `PaperKabLayer` memoized (119 path tidak re-render saat hover); hover menampilkan outline + tooltip (nama, µg/m³, kategori); klik poligon flyTo/zoom ke bbox wilayah (jump saat reduced-motion) dan menampilkan `RegionMiniCard` berisi nilai, chip kategori, anjuran, tautan `/dashboard?wilayah=<kode>`; pulse halus khusus kategori `Tidak Sehat` (nonaktif saat reduced-motion); outline tebal + garis penunjuk untuk wilayah tertinggi dengan callout `Tertinggi: <nama> <nilai> µg/m³`; transisi `fill 400ms ease` saat ganti horizon; kategori alert beropasitas kuat, `Baik`/`Sedang` lebih lembut.
  - Legend di bawah peta: tombol kategori (`Baik` / `Sedang` / `Tidak Sehat`) dengan jumlah sesuai horizon; klik untuk menyorot satu kategori dan meredupkan lainnya (toggle), plus `AMBANG 55,4 µg/m³`.
  - Strip `Top 3 wilayah (<horizon>)`: 3 baris kompak (nomor `01–03`, nama singkat, nilai, `CategoryChip`) yang berganti dengan animasi masuk saat horizon berubah.
  - Tidak ada pemilih profil sensitif di hero (dihapus untuk mengurangi kepadatan).
- Data: `/api/overview`, `/api/ews`. Fallback: data pratinjau + label `PRATINJAU DATA`.

### 7.2 Fitur — `#fitur`
- Judul: `Satu platform, dari prediksi sampai tindakan.` + lead: `Setiap fitur menjawab pertanyaan berbeda: apa kondisi sekarang, apa yang mungkin terjadi besok, seberapa andal modelnya, dan harus berbuat apa.`
- Grid 3×2 kartu (2 kolom di ≤1100 px, 1 kolom di ≤760 px). Tiap kartu: nomor mono (`01`–`06`), ikon soft-teal, judul + tag status, deskripsi 1–2 kalimat, tautan aksi dengan panah.
- Daftar kartu (wajib 6):

| No | Judul | Status | Aksi | Deskripsi inti |
|---|---|---|---|---|
| 01 | Peringatan Dini H+1 & H+2 | `AKTIF` | `/dashboard` | Angka & kategori risiko PM2.5 dua hari ke depan untuk 119 kab/kota, diperbarui 06:00 WIB |
| 02 | Peta Risiko PM2.5 | `AKTIF` | `/dashboard` | Peta choropleth 119 kab/kota di atas citra satelit, bisa digeser/diperbesar, klik wilayah untuk detail |
| 03 | Proyeksi Musiman | `AKTIF` | `/dashboard#proyeksi` | Pola bulanan, kalender risiko, proyeksi 30 hari untuk perencanaan jangka menengah |
| 04 | Evaluasi Model Terbuka | `AKTIF` | `/dashboard#evaluasi` | MAE, RMSE, R², skill vs persistence, confusion matrix, feature importance untuk dua horizon |
| 05 | Notifikasi Telegram GPS | `AKTIF` | scroll `#telegram` | Bagikan lokasi, bot mencocokkan kab/kota terdekat dan mengirim laporan personal tiap pagi |
| 06 | Asisten Tanya AirGuard | `AKTIF` (bila `VITE_CHAT_ENABLED=true`) | `/dashboard` | Chatbot hybrid: pertanyaan wilayah dari database, pertanyaan konsep dari dokumen dengan sitasi |

- Tidak ada kartu yang menjual fitur belum ada tanpa label `RANCANGAN` (kartu 06 mengikuti flag `CHAT_ENABLED`).

### 7.3 Dampak — `#sdg`
- Latar putih, border atas-bawah hairline, judul tengah: `Tiga tujuan global, satu layar untuk Pulau Jawa.` eyebrow `Dampak yang bisa diukur`.
- 3 kartu SDG: SDG 03 Kesehatan (`Kesehatan yang lebih terlindungi`, meta `159,3 jt` penduduk tercakup), SDG 11 Kota Berkelanjutan (`Kota yang lebih berkelanjutan`, meta `119` kab/kota · 6 provinsi), SDG 13 Aksi Iklim (`Aksi iklim yang lebih cepat`, meta `1.596` hari observasi historis). Angka diambil dari `/api/overview`.
- Strip 4 statistik: `119` Kabupaten/Kota · `6` Provinsi Pulau Jawa · `4` Model LightGBM · `06:00 WIB` Pembaruan Harian.

### 7.4 Cara Kerja — `#cara-kerja`
- Judul: `Dari satelit ke ponsel Anda dalam empat langkah.` + lead: rangkaian otomatis tiap 06:00 WIB, disimpan di PostgreSQL Star Schema.
- 4 kartu langkah bernomor:
  1. `01` Data Open-Meteo — polutan & cuaca harian 119 titik, agregasi per jam, inkremental — tag `GRID CAMS ~40 KM`
  2. `02` Fitur per Wilayah — lag 1/2/3/7/14 & rolling 3/7/14 per kab/kota tanpa data masa depan — tag `TANPA LEAKAGE`
  3. `03` 4 Model LightGBM — dua regressor (H+1, H+2) + dua classifier pendukung kategori — tag `REGRESI + KLASIFIKASI`
  4. `04` Alert Telegram — GPS dicocokkan ke kab/kota terdekat, ringkasan & peringatan dikirim — tag `AMBANG 55,4 µg/M³`
- Catatan bawah (aksen kiri teal): kategori risiko memakai 3 tingkat ringkas hasil pemetaan dari 5 ambang BMKG/ISPU atas prediksi regresi; bukan diagnosis medis.

### 7.5 Notifikasi — `#telegram`
Muatan harus muat dalam satu viewport (target tinggi total konten ≤ ±790 px di layar 900 px). Jika lebih, padatkan padding/ukuran mock sebelum menambah tinggi seksi.
- **Kartu gelap Telegram** (`#0d2b2d`, radius 22 px, 2 kolom):
  - Kiri: eyebrow `Notifikasi Telegram · @airguard_jawa_ews_bot`, judul `Aktifkan notifikasi wilayah Anda.`, lead berisi `/start`, tombol `Mulai di Telegram` (`https://t.me/airguard_jawa_ews_bot`, target blank) + `Lihat dashboard`, daftar 3 langkah: `/start` buka menu & tombol lokasi · `GPS` cocok otomatis ke kab/kota terdekat · `/cek` cek ulang · `/berhenti` nonaktifkan.
  - Kanan mock chat: bubble user `Mengirim lokasi saya…`, bubble bot: `Lokasi tersimpan: <wilayah>` + `<provinsi> · notifikasi harian aktif`, 3 sel angka (Hari ini / Besok H+1 / Lusa H+2), em `rekomendasi_h1`.
- **Kartu RAG (aktif bila `VITE_CHAT_ENABLED=true`):** eyebrow `Aktif · Asisten Tanya AirGuard`, judul `Tanya angka, atau tanya konsep.`, penjelasan hybrid, tag `Aktif di dashboard`, mock percakapan 2 putaran (lihat §8.6).

### 7.6 Footer
- 4 kolom: brand + `Peringatan dini kualitas udara untuk Pulau Jawa. Bukan klaim medis.` + `Pulau Jawa · 6 provinsi · 119 kabupaten/kota`; PLATFORM (link seksi + Dashboard); DATA (Open-Meteo, Grid CAMS ~40 km, Ambang BMKG/ISPU, 4 Model LightGBM); SDG 3/11/13.
- Baris bawah: `Data PM2.5: Open-Meteo (model) · Kategori: BMKG/ISPU · Bukan klaim medis.` + `© 2026 AirGuard SDGs`.

---

## 8. Dashboard

Halaman `/dashboard` terpisah dari landing. Topbar sticky 68 px: brand (link ke `/`), 5 tab, status `DATA LIVE · <TANGGAL>` (saat fresh) atau `API TERPUTUS`, tautan `Telegram`. Peringatan data tertunda hanya tampil satu kali melalui banner tipis `.stale-banner` (dapat di-dismiss per sesi via `sessionStorage`; kuning untuk 1–2 hari, merah untuk >2 hari) dan badge kecil `Tertunda` di sisi `TimeToggle`. Tab aktif memakai underline teal dan disimpan di URL hash (`#analisis`, `#proyeksi`, `#evaluasi`, `#wilayah`; tanpa hash = Peta).

### 8.1 Tab 1 — Peta
- **Basemap & proyeksi:** memakai citra satelit `jawa-satelit-102.jpg` (bbox `102.0–117.5 BT`, `-11.2–-3.6 LS`) sebagai basemap default tanpa switcher tambahan, agar citra satelit + choropleth 119 kab/kota tetap fokus.
- **Gradasi intensitas & seleksi:** dalam tiap kategori BMKG/ISPU, opasitas/intensitas bergradasi `0,55 → 0,95` dari batas bawah ke batas atas (`getCategoryFill`). Tanpa marker pulse. Wilayah terpilih diberi outline tebal `3 px #ffffff` dengan glow gelap dan diangkat ke layer teratas, wilayah lain diredupkan, klik wilayah menganimasikan viewBox ke bbox poligon (600 ms atau instan pada `prefers-reduced-motion`). Hover menampilkan tooltip kursor tanpa me-re-render 119 poligon (`React.memo` + overlay terpisah).
- **Toolbar peta terpadu (satu baris di atas kanvas peta, tidak menumpuk di atas poligon):**
  - Kiri: `TimeToggle` (label tanggal prediksi Aktual/Besok/Lusa + keterangan `lewat` bila sudah lewat + badge `Tertunda`).
  - Kanan: `SearchBox` (`role="combobox"`/`listbox`, maks 6 hasil fuzzy + keyboard navigasi), `ProvinceFilter` (zoom ke bbox provinsi + redupkan luar provinsi), dan tombol `Top5List` (daftar Top 5 jatuh tepat di bawah tombol; hover highlight poligon, klik zoom & buka detail).
- **Elemen di dalam kanvas peta:**
  - Kiri bawah: tombol zoom `+ − ⟲` tepat di atas `InteractiveLegend` (klik baris untuk menyembunyikan/menampilkan kategori di peta, minimal 1 aktif).
  - Kanan bawah: chip atribusi semi-solid putih (`Data PM2.5: Open-Meteo (grid CAMS ~40 km). Kategori: BMKG/ISPU. Bukan klaim medis.`), ikut bergeser ke kiri saat drawer kanan terbuka.
- **Panel detail (`DetailPanel`) & sinkronisasi URL:**
  - Desktop (`≥1024 px`): side drawer kanan `380 px` yang menggeser/me-resize kanvas peta sehingga seluruh Pulau Jawa tetap terlihat; tanpa scroll internal pada viewport tinggi `≥768 px`; berisi nama, provinsi, nilai besar + `CategoryChip`, rentang ambang, saran 1 kalimat (collapsible pada tinggi sempit), metadata (angin, penduduk, klaster), sparkline riwayat 30 hari dari `GET /api/ews/{kode}` (`riwayat_harian[].pm25_aktual`), serta mini sparkline tren Aktual/H+1/H+2 + 3 nilainya. Tutup dengan tombol `×`, `Esc`, atau klik area peta kosong.
  - Mobile (`<1024 px`): bottom sheet 3 posisi (`closed`, `half`, `full`) dengan drag handle pointer events dan swipe down / tombol `×`.
  - `useMapSelection` menyinkronkan `kode`, `horizon` (`0`/`1`/`2`), `provinsi`, `q`, dan `basemap` ke query string URL via `history.replaceState` tanpa mengganggu hash tab. Deep link `?kode=33.19` tetap didukung.

### 8.2 Tab 2 — Analisis
- Header: eyebrow `ANALISIS PM2.5 · PULAU JAWA · 6 PROVINSI · 119 KAB/KOTA`, judul `Kondisi udara Pulau Jawa`, meta `DATA PER <tanggal> · H+1 <tanggal> · H+2 <tanggal> · 06:00 WIB`, pill horizon.
- 4 kartu KPI: Rata-rata hari ini · Prediksi H+1 (+delta % vs hari ini) · Wilayah waspada H+1 (jumlah > 55,4) · Prediksi H+2 (+jumlah Tidak Sehat).
- Panel intisari 1 paragraf naratif yang dihitung dari data: rata-rata horizon terpilih, jumlah `Tidak Sehat`, provinsi dengan rata-rata tertinggi.
- Grid kartu:
  - Simulasi apa jika (`WhatIfCard`): slider skenario `-40%` s/d `+20%` perubahan PM2.5 linear; menampilkan rata-rata sebelum→sesudah, jumlah wilayah `Tidak Sehat` sebelum→sesudah, jumlah wilayah pindah ke kategori lebih baik/buruk, dan distribusi 3 tingkat sebelum→sesudah. Ilustrasi linear, bukan prediksi model.
  - Dampak penduduk (`PopulationImpactCard`): jumlah penduduk per kategori (Baik/Sedang/Tidak Sehat) dihitung dari `penduduk` × kategori horizon terpilih, plus total penduduk 119 wilayah; bukan klaim medis.
  - Grafik tren 30 hari (`/api/tren?days=30`): aktual (garis gelap), H+1 (teal putus), H+2 (abu titik), pita ketidakpastian H+1, garis ambang 55,4 + label, penanda `hari ini`.
  - Komposisi risiko 3 tingkat: bar distribusi + persentase dari 119.
  - Urutan provinsi: bar rata-rata per provinsi (dihitung dari `ews.items`).
  - 5 wilayah naik tercepat: `pm25_hari_ini → pm25_h1` + delta. Dua kartu terakhir berada di baris grid terpisah di bawah kartu simulasi/dampak.
- Data: `/api/tren?days=30`, `/api/ews?horizon=1` (items sudah memuat `penduduk`).

### 8.3 Tab 3 — Proyeksi
- Filter provinsi di header (`Semua provinsi` + `provinsi_list`).
- Grafik seri harian 120 hari historis + proyeksi 30 hari (`seri_harian`: `aktual`, `proyeksi`, `batas_bawah/atas`) dengan pita simpangan dan garis ambang 55,4.
- Klimatologi bulanan: 12 bar rata-rata historis (`klimatologi_bulanan`: `bulan`, `nama_bulan`, `rata_rata`, `std`), urut menurun, label nilai.
- Kalender risiko: grid sel bulan-tahun (`kalender_risiko` 24 terakhir), angka berwarna menurut kategori, tooltip `nama_bulan tahun: nilai µg/m³`.
- Panel rekomendasi: daftar `rekomendasi[]` + catatan bahwa proyeksi musiman = klimatologi historis, bukan prediksi harian model.
- Data: `/api/proyeksi?provinsi=`.

### 8.4 Tab 4 — Evaluasi Model
- Header: eyebrow `EVALUASI MODEL · LIGHTGBM REGRESI H+1 & H+2`, judul `Transparansi kinerja model`, meta `SPLIT KRONOLOGIS · TRAIN 2022–2024 · VALIDASI 2025 · TEST 2026`.
- 2 kartu metrik (H+1 dan H+2) dari `analitik.metrik[]`:
  - Nilai: MAE, RMSE, R², Bias, Skill vs persistence, Akurasi kategori, Macro F1, Persistence MAE.
  - Label confusion matrix: `CONFUSION MATRIX 3 KATEGORI (baris: aktual, kolom: prediksi)`; matriks 5×5 dari API digabung jadi 3×3 (akurasi & Macro F1 dihitung ulang); diagonal diberi tint teal; sel 0 ditampilkan `·`.
  - Catatan: confusion matrix dihitung dari prediksi regresi yang dipetakan ke 5 ambang BMKG; classifier 3 kelas (Baik/Sedang/Tidak Sehat) adalah model pendukung, bukan sumber confusion matrix ini.
- Feature importance top 10: bar horizontal (`fitur`, `importance`), skala relatif terhadap nilai terbesar.
- Galat per provinsi (H+1, `galat_provinsi`): bar MAE urut terburuk + jumlah sampel.
- Tabel episode polusi (`episode_polusi`): wilayah, provinsi, mulai, selesai, durasi, puncak, rata-rata, tombol `Riwayat` → buka strip 14 hari terakhir dari `/api/ews/{kode_kabkota}` (bar mini per hari berwarna kategori).
- Opsional: panel korelasi (`korelasi[]`).
- Data: `/api/analitik`, `/api/ews/{kode_kabkota}`.

### 8.5 Tab 5 — Semua Wilayah
- Toolbar: input cari nama, filter provinsi, pill urutan (`Aktual`/`Besok`/`Lusa`), jumlah wilayah terfilter, tombol `Ekspor CSV`.
- Tabel 119 baris: `#`, Kabupaten/Kota, Provinsi, Hari ini, H+1, H+2 (nilai + chip kategori), aksi `Peta` (pindah ke tab Peta dengan wilayah terpilih).
- Sort default: horizon terpilih menurun. Pencarian case-insensitive pada `nama_kabkota`.
- Ekspor CSV: data terfilter/terurut, kolom `kode_kabkota, nama_kabkota, provinsi, pm25_hari_ini, kategori_hari_ini, pm25_h1, kategori_h1, pm25_h2, kategori_h2`; nama file `airguard_<horizon>_<tanggal_akhir>.csv`.

### 8.6 Verifikasi Alert Telegram - `/verifikasi-alert`

**Status:** aktif (21 Des 2026). Halaman terpisah, tidak mengubah 5 tab dashboard.

- Route `/verifikasi-alert` (`frontend/src/pages/AlertVerification.tsx`, didaftarkan di `App.tsx`); link masuk dari tombol `Verifikasi Alert` di topbar dashboard dan tombol `Verifikasi alert` di seksi Notifikasi landing.
- Data: `GET /api/telegram/logs?limit=50` (`active_subscribers`, `logs[]`: `notif_id`, `tanggal`, `tipe_pesan`, `jumlah_wilayah_alert`, `daftar_wilayah_json`, `status_kirim`, `error_msg`, `sent_at`) + `GET /api/ews?horizon=1` untuk mapping nama ke kode dan verifikasi silang.
- Isi: 4 KPI (subscriber aktif, total broadcast, sukses, gagal), tabel log (waktu kirim WIB, tanggal data, tipe `ALERT`/`RINGKASAN`, jumlah wilayah, status, aksi), filter `Semua/Sukses/Gagal`, tombol `Unduh CSV`, panel detail per baris (status, pesan galat bila gagal, daftar wilayah sebagai chip ke `/dashboard?kode=<kode>&horizon=1`, `Salin JSON`).
- Verifikasi silang: untuk log bertanggal sama dengan observasi terakhir, bandingkan `jumlah_wilayah_alert` dengan hitungan `/api/ews` (hari ini / H+1 / H+2 > 55,4 µg/m³); badge `cocok` atau tampilkan selisih.
- Catatan yang ditampilkan: `daftar_wilayah_json` disimpan backend maksimal 25 nama (`alert_cities[:25]`); log global per broadcast, bukan status per subscriber; isi pesan tidak disimpan di DB.
- Responsif: 1440×900 `scrollWidth=1425`; mobile 390×844 `scrollWidth=390`, kartu KPI 2 kolom, tabel scroll horizontal, panel detail menumpuk di bawah.
- Tidak ada perubahan backend/DB.

### 8.7 Chatbot Hybrid RAG - Desain UI

**Status:** aktif. Backend punya `POST /api/chat` (`backend/routers/chat.py`), dokumen terindeks di `rag_documents` (6 dokumen / 21 chunk), dan `VITE_CHAT_ENABLED=true` di `frontend/.env` menyalakan widget. Kartu fitur 06 di landing berubah tag `AKTIF` + tautan `Buka di dashboard`; kartu di seksi Notifikasi berlabel `Aktif di dashboard`.

**A. Kartu di landing (bagian dari seksi Notifikasi):**
- Kartu putih 2 kolom: kiri eyebrow `Aktif · Asisten Tanya AirGuard`, judul `Tanya angka, atau tanya konsep.`, lead hybrid, tag `Aktif di dashboard` (tag `RANCANGAN`/`tag--soon` hanya bila flag mati).
- Kanan mock percakapan `aria-hidden="true"` 2 putaran (badge rute `QUERY DATABASE` / `RAG DOKUMEN` + sitasi, baris input palsu).

**B. Widget chat (`ChatWidget`) — landing dan dashboard:**
- Flag `VITE_CHAT_ENABLED` (template di `frontend/.env.example`). Jika `false`, tombol chat tidak dirender. Jika `true`, render tombol bulat `Tanya AirGuard` kanan bawah + panel mengambang `right: 22px; bottom: 22px; width: min(400px, …); height: min(620px, …); border-radius: 20px`.
- Header: avatar spark, `Tanya AirGuard`, subjudul `Hybrid RAG · angka dari database`, tombol tutup (`CloseIcon`).
- Isi:
  - Daftar pesan (user kanan teal, bot kiri teks polos di panel putih).
  - Tiap jawaban bot menampilkan badge rute: `QUERY DATABASE` (teal), `HYBRID`, atau `RAG DOKUMEN` (gelap) + daftar sitasi bernomor bila ada.
  - Initial state: sapaan + 3 chip pertanyaan saran (`Wilayah mana yang Tidak Sehat besok?`, `Berapa PM2.5 di Kudus H+1?`, `Bagaimana ambang BMKG/ISPU?`).
  - Loading: teks `Mengambil jawaban…`.
  - Error (404/500/network): `Asisten belum aktif atau gagal menjawab. Coba lagi nanti.` tanpa stack trace.
- Kontrak API (aktif):
  - `POST /api/chat` body `{ "message": string, "history"?: { "role": "user"|"assistant", "content": string }[] }`
  - Response `{ "answer": string, "mode": "database"|"dokumen"|"hybrid", "sitasi": { "judul": string, "sumber": string }[] }`
- Aturan keamanan UX: angka PM2.5 wajib berasal dari database (jangan tampilkan angka karangan); jangan beri diagnosis medis; jika pertanyaan di luar cakupan, jawab singkat dan arahkan ke fitur yang ada; tombol kirim nonaktif saat input kosong atau request berjalan.

---

## 9. Kontrak Data per Elemen UI

| Endpoint | Dipakai di | Field kunci |
|---|---|---|
| `GET /api/health` | Indikator status | `status`, `database` |
| `GET /api/overview` | Hero landing, KPI, distribusi | `total_wilayah`, `total_penduduk`, `tanggal_awal`, `tanggal_akhir`, `tanggal_h1`, `tanggal_h2`, `total_hari`, `total_observasi`, `distribusi_hari_ini/h1/h2` (dict nama kategori → jumlah), `top_h1` (EwsRow[]), `kategori_bmkg[]` (`nama_kategori`, `batas_bawah`, `batas_atas`, `rekomendasi_kesehatan`), `models[]` |
| `GET /api/ews?horizon=1&provinsi=` | Peta, Analisis, tabel, ranking | `tanggal_observasi`, `tanggal_h1`, `tanggal_h2`, `provinsi_list[]`, `distribusi_*`, `items[]` |
| `GET /api/ews/{kode_kabkota}` | Detail riwayat episode | `ringkasan` (EwsRow), `tanggal_observasi`, `tanggal_h1`, `tanggal_h2`, `batas_waspada` (15.5), `batas_bahaya` (55.4), `riwayat_harian[]` (`tanggal`, `pm25_aktual`, `pm25_pred_h1`, `pm25_pred_h2`, `pm25_ma7`, `kategori_aktual`) |
| `GET /api/tren?days=30&provinsi=` | Grafik tren Analisis | `nama_wilayah`, `agregasi`, `batas_waspada`, `batas_bahaya`, `tanggal_observasi`, `titik[]` (`tanggal`, `aktual`, `pred_h1`, `pred_h2`, `band_bawah_h1`, `band_atas_h1`, `band_bawah_h2`, `band_atas_h2`, `kategori_aktual`, `kategori_h1`, `kategori_h2`, `musim`, `is_alert`) |
| `GET /api/analitik` | Tab Evaluasi Model | `metrik[]` (lihat di bawah), `tren_aktual_vs_prediksi[]`, `galat_bulanan[]`, `galat_provinsi[]`, `feature_importance[]`, `korelasi[]`, `episode_polusi[]` |
| `GET /api/proyeksi?provinsi=` | Tab Proyeksi | `provinsi`, `kode_kabkota`, `tanggal_awal_histori`, `tanggal_akhir_histori`, `batas_waspada`, `batas_bahaya`, `seri_harian[]` (`tanggal`, `aktual`, `proyeksi`, `batas_bawah`, `batas_atas`, `musim`), `kalender_risiko[]` (`tahun`, `bulan`, `nama_bulan`, `rata_rata`, `jumlah_hari`), `klimatologi_bulanan[]` (`bulan`, `nama_bulan`, `rata_rata`, `std`), `rekomendasi[]` |
| `GET /api/geojson` | Cadangan peta/ekspor | FeatureCollection 119 fitur `{ properties: { kode, nama } }` |
| `POST /api/pipeline/run?days_back=16&skip_scrape=false&send_telegram=true` | (tidak wajib di UI) | trigger pipeline manual |
| `GET /api/telegram/logs?limit=20` | (opsional) | log notifikasi Telegram |

**EwsRow (item):**
`kode_kabkota`, `nama_kabkota`, `provinsi`, `tipe`, `latitude`, `longitude`, `penduduk`, `zona_klaster`, `pm25_hari_ini`, `kategori_hari_ini`, `warna_hari_ini` (abaikan), `wind_speed_10m`, `pm25_h1`, `kategori_h1`, `warna_h1` (abaikan), `kategori_cls_h1`, `proba_h1` (`{baik, sedang, tidak_sehat}`), `pm25_h2`, `kategori_h2`, `warna_h2` (abaikan), `kategori_cls_h2`, `proba_h2`, `rekomendasi_h1`, `rekomendasi_h2`.

**Metrik (`analitik.metrik[]`):**
`horizon_hari`, `jumlah_sampel`, `mae`, `rmse`, `r2`, `bias`, `persistence_mae`, `skill_vs_persistence` (rasio 0–1), `akurasi_kategori` (rasio 0–1), `macro_f1`, `labels` (5 kategori asli API), `confusion_matrix` (5×5 asli API; diremap ke 3×3 di frontend lewat `ringkasConfusion`).

**Item pendukung:**
- `galat_provinsi[]`: `provinsi`, `horizon_hari`, `jumlah_sampel`, `mae`, `rmse`, `bias`.
- `galat_bulanan[]`: `tahun`, `bulan`, `horizon_hari`, `jumlah_sampel`, `mae`, `rmse`, `bias`.
- `feature_importance[]`: `fitur`, `importance`.
- `korelasi[]`: `variabel`, `korelasi`, `jenis`.
- `episode_polusi[]`: `kode_kabkota`, `nama_kabkota`, `provinsi`, `mulai`, `selesai`, `durasi_hari`, `puncak_pm25`, `rata_rata_pm25`.

Aturan:
- Semua endpoint mengembalikan JSON; tanggal format `YYYY-MM-DD`.
- Status loading/error/kosong wajib punya tampilan teks, bukan spinner tanpa konteks.
- Bila fetch gagal: landing memakai data fallback (struktur sama, nilai wajar) + label `Pratinjau data`; dashboard menampilkan pesan gagal per kartu.
- Semua nilai persen/delta diformat di frontend (`id-ID`). `skill_vs_persistence` dan `akurasi_kategori` dikali 100 untuk ditampilkan sebagai persen.
- `GET /api/analitik` bisa memakan ~3–4 detik; jangan anggap error sebelum timeout wajar (mis. 15 detik). Siapkan state loading yang jelas.
- Peta kab/kota diambil dari aset lokal `jawa-kabkota.json`, bukan dari `/api/geojson`.

---

## 10. Gap yang Ditutup (vs Riset & Produk Sebelumnya)

| Gap | Bukti lama | Penutup di desain baru |
|---|---|---|
| Dashboard statis, data tidak update | Streamlit + CSV berhenti di Oktober 2026 | Landing + dashboard membaca API Postgres; badge live/stale; pipeline 06:00 WIB |
| Hanya klasifikasi 3 kelas | `airguard_model.joblib` (Baik/Sedang/Tidak Sehat) | Regresi kontinu H+1/H+2 → 5 kategori BMKG/ISPU; classifier 3 kelas jadi pendukung |
| Ambang tidak sesuai BMKG | Batas 15 / 55 | Ambang resmi 15,5 / 55,4 / 150,4 / 250,4; label kategori konsisten di peta, tabel, chip |
| Tidak ada transparansi model | Metrik tersembunyi di notebook | Tab Evaluasi Model: MAE/RMSE/R²/bias/skill vs persistence, confusion matrix, feature importance, galat provinsi, episode |
| Tidak ada ketidakpastian prediksi | Satu angka point estimate | Pita ketidakpastian di grafik tren & proyeksi; skill vs persistence |
| Tidak ada aksi warga | Hanya tampilan | Bot Telegram GPS: lokasi → kab/kota terdekat, alert >55,4, rekomendasi kesehatan |
| Tidak ada sudut musiman | Analisis harian saja | Tab Proyeksi: klimatologi bulanan, kalender risiko, proyeksi 30 hari |
| Tidak ada narasi SDG | Tidak ada | Seksi Dampak SDG 3/11/13 dengan angka nyata |
| Produk kompetitor (IQAir/Nafas/hotspot.id) fokus kota besar | Granularitas terbatas | 119 kab/kota Jawa, ambang BMKG, H+1/H+2, terbuka tanpa login |
| Chatbot belum ada | — | Hybrid RAG aktif: `POST /api/chat` + `ChatWidget` di landing/dashboard (konteks SQL + dokumen pgvector + sitasi) |
| Layer hotspot belum ada | Kontrak data hotspot ML belum siap | Tidak dijanjikan di UI; slot layer disiapkan untuk fase berikutnya |

---

## 11. Aksesibilitas

- Kontras teks utama `#102028` di atas putih `#ffffff` ≈ 15:1; teks sekunder `#5c6d72` ≈ 5,2:1; label kecil minimal `#6c7c80`.
- Jangan pakai teks putih di atas warna kategori terang; pakai chip tint + teks gelap.
- Fokus keyboard: `:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }` untuk semua tombol, link, tab, input, sel tabel.
- Tab dashboard: `role="tablist"`, `role="tab"`, `aria-selected`; bisa dioperasikan dengan Enter/Spasi.
- Peta: `role="img"` + `aria-label`; semua informasi peta tersedia di tab Semua Wilayah; tiap path punya `<title>` berisi nama + nilai + kategori.
- Status live/waspada selalu punya teks, bukan hanya titik warna.
- `prefers-reduced-motion: reduce` → matikan smooth scroll, pulse marker, dan transisi.
- Target sentuh minimum 40×40 px di mobile.

---

## 12. Responsif

| Breakpoint | Perilaku |
|---|---|
| ≥1100 px | Landing hero 2 kolom, fitur 3 kolom, SDG 3 kolom, langkah 4 kolom, KPI 4 kolom |
| 900–1100 px | Fitur/SDG 2 kolom, langkah 2 kolom, KPI 2 kolom, grafik+peta detail 1 kolom, topbar dashboard 2 baris |
| 760–900 px | Hero & CTA & RAG 1 kolom, tab dashboard scroll horizontal |
| <760 px | Navbar landing 2 baris (tinggi ±94 px, scroll-margin 104 px), stats strip 2 kolom, semua grid 1 kolom, peta satelit `100svh - 104px`, Top 5 pindah ke bawah, kalender 4 kolom, tabel scroll horizontal |

Aturan: tidak boleh ada overflow horizontal (`documentElement.scrollWidth <= innerWidth`) di 390 px maupun 1440 px.

---

## 13. Gerak & Transisi

- Durasi 150–200 ms, easing `ease`; tanpa bounce/spring.
- Hover kartu: border menguat + shadow naik; hover tombol: ganti latar.
- Animasi pulse hanya pada penanda wilayah tertinggi di peta; mati saat reduced-motion.
- Smooth scroll hanya untuk navigasi seksi landing.

---

## 14. Do / Don't

**Do**
- Pakai token CSS dari dokumen ini; jangan hardcode warna baru tanpa menambah token.
- Selalu tampilkan tanggal data dan sumber di dekat angka prediksi.
- Tampilkan ambang 55,4 µg/m³ di grafik dan legenda.
- Bedakan `AKTIF` vs `RANCANGAN` untuk fitur yang belum jadi.
- Ambil aset peta dari 3 file yang sudah disediakan.

**Don't**
- Tailwind, UI kit, icon library tambahan, font ketiga, react-router (routing cukup pathname).
- Border hitam tebal, offset shadow, gradien mencolok, emoji dekoratif.
- Kata "hotspot", klaim medis, `US_AQI` sebagai fitur, atau klaim data sensor langsung.
- Menampilkan skor model tanpa konteks split kronologis dan baseline persistence.
- Pura-pura data live saat API gagal atau tanggal data sudah lewat.
- Menampilkan drawer RAG sebagai fitur aktif padahal backend chat belum ada.

---

## 15. Keputusan Terkunci

1. **5 tab dashboard penuh:** Peta, Analisis, Proyeksi, Evaluasi Model, Semua Wilayah.
2. **6 kartu fitur landing:** semuanya `AKTIF` saat `VITE_CHAT_ENABLED=true`; kartu 06 berlabel `RANCANGAN` hanya bila flag mati.
3. **Palet kategori tunggal (3 tingkat tampilan):** `#3aa873` (Baik), `#e8a52f` (Sedang), `#d24c3b` (Tidak Sehat) (6.2/3.2), dipakai konsisten di peta, chip, legenda, grafik. Backend tetap 5 ambang BMKG/ISPU; remap di frontend via `ringkasKategori`.
4. **UX data tertunda:** pill status `DATA TERTUNDA · <tanggal>` + banner tipis di dashboard bila `tanggal_h1 < hari ini`.
5. **Classifier 3 kelas** diselaraskan nanti ke ≤15,5 / ≤55,4; label `Tidak Sehat` dibaca sebagai `≥ Tidak Sehat`; UI memakai 3 tingkat yang sama.
6. **Layer hotspot 2 tingkat** menunggu kontrak data ML; tidak masuk UI.
7. **Chatbot RAG** aktif via `VITE_CHAT_ENABLED=true` di `frontend/.env` (gitignored; template di `frontend/.env.example`). Tanpa flag, widget tidak dirender dan kartu 06 berlabel `RANCANGAN`.
8. **Hero landing interaktif:** TimelineSlider (Aktual/H+1/H+2 + autoplay) + LocationCheck + InsightLine + legenda sorot + Top 3; tanpa pemilih profil sensitif.

---

## 16. Checklist Implementasi & Verifikasi

**Fungsional**
- [x] `/` menampilkan landing 5 seksi (`#beranda`, `#fitur`, `#sdg`, `#cara-kerja`, `#telegram`) + footer.
- [x] Navbar sticky: klik tiap link smooth-scroll dan seksi mendarat di bawah navbar (desktop `top ≈ 68`, mobile `top ≈ 104`); link aktif ter-underline.
- [x] Tiap seksi landing minimal 1 viewport; seksi `#telegram` muat 1 layar di 1440×900.
- [x] Landing menampilkan 6 kartu fitur dengan status benar.
- [x] Hero menampilkan peta choropleth + timeline Aktual/H+1/H+2, cek wilayah, insight, legenda sorot, Top 3 dari data.
- [x] Mock Telegram dan kartu RAG tampil; widget chat aktif hanya bila `VITE_CHAT_ENABLED=true`.
- [x] `/dashboard` punya 5 tab dengan URL hash; reload tetap di tab yang sama.
- [x] Tab Peta: satelit tampil, horizon switch, drag/zoom/klik wilayah, panel detail, Top 5 toggle, tutup panel, tanpa mengganggu klik path.
- [x] Tab Analisis: 4 KPI, intisari, grafik tren, distribusi 3 tingkat, ranking provinsi, 5 naik tercepat.
- [x] Tab Proyeksi: filter provinsi, grafik aktual+proyeksi, klimatologi, kalender risiko, rekomendasi.
- [x] Tab Evaluasi: metrik H+1/H+2, confusion matrix, feature importance, galat provinsi, episode + riwayat.
- [x] Tab Semua Wilayah: cari, filter provinsi, sort horizon, ekspor CSV, aksi `Peta` membuka wilayah di tab Peta.
- [x] Fallback landing (`Pratinjau data`) dan state error/loading dashboard berfungsi saat API dimatikan (diverifikasi headless: blokir `/api/*`; landing `PRATINJAU DATA`, 5 tab dashboard menampilkan pesan gagal per kartu tanpa crash).
- [x] Tidak ada teks "hotspot" atau klaim medis di UI.

**Teknis**
- [x] `npx tsc --noEmit` lulus tanpa error.
- [x] `npx vite build` lulus.
- [x] Vite dev jalan di `http://127.0.0.1:5173`.
- [x] Verifikasi desktop 1440×900 dan mobile 390×844: tidak ada overflow horizontal (`scrollWidth <= innerWidth`).
- [x] Semua tombol/link/tab punya `:focus-visible` dan aria yang sesuai (Tab walk 41 elemen landing + 30 dashboard, 0 tanpa indikator; tab dashboard punya `role=tab`/`aria-selected`/`aria-controls`/`tabpanel` + navigasi panah/Home/End).
- [x] `prefers-reduced-motion` mematikan animasi/scroll halus (autoplay hero mati, tombol Putar disabled, durasi animasi ~0, `scroll-behavior: auto`).
- [x] `.env` tidak di-commit; `.gitignore` mengabaikan `.env` dan sekarang melacak template `.env.example`.


## 17. Mobile & PWA (Android/iOS)

- **Installable PWA:** `frontend/public/manifest.webmanifest` (`display: standalone`, ikon `icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png`) dan `apple-touch-icon.png`; meta iOS (`apple-mobile-web-app-*`) + `viewport-fit=cover`.
- **Service worker (`frontend/public/sw.js`):** cache shell `/`, manifest, ikon; navigasi network-first fallback shell offline; aset statis cache-first; `/api/*` selalu network (tidak di-cache). Register hanya di build produksi.
- **Safe area:** CSS `env(safe-area-inset-*)` di `.landing-nav`, `.dash-topbar`, `.chat-fab`, `.chat-drawer`, `.map-detail-drawer`; chat drawer mobile pakai `100dvh`.
- **Alasan PWA (bukan Capacitor):** tanpa dependency baru, satu basis kode untuk Android + iOS, bisa di-install dari browser. Upgrade path: bungkus dengan Capacitor untuk APK/IPA bila perlu rilis store.
