# Spesifikasi Peta Interaktif Risiko Hotspot Kebakaran Lahan — Pulau Jawa

> Status: **tersimpan, belum diimplementasikan.** Disimpan 2026-12-17.
> Cakupan frontend: landing page + dashboard AirGuard SDGs v2.

## 1. Cakupan Wilayah
- Semua data, peta, filter, dan peringkat hanya untuk **Pulau Jawa**.
- 6 provinsi: **Banten, DKI Jakarta, Jawa Barat, Jawa Tengah, DI Yogyakarta, Jawa Timur**.
- Tidak ada provinsi/pulau lain yang dirender atau dihitung.
- Level 1 hanya peta Jawa (bukan seluruh Indonesia):
  - Camera bounds dikunci: **lon `105.0`–`114.8`, lat `-8.9`–`-5.7`**.
  - `maxBounds` mencegah pan keluar wilayah.
- GeoJSON yang dimuat sudah difilter ke feature/provinsi Jawa; data luar Jawa **tidak** di-fetch.
- Agregasi risiko, jumlah sel, hotspot 72 jam, dan peringkat kabupaten hanya menghitung wilayah Jawa.
- Label ringkas UI: **"Pulau Jawa · 6 provinsi · 119 kabupaten/kota"**.

## 2. Stack Teknis
- React + TypeScript + Vite.
- CSS custom properties (tanpa Tailwind/UI kit berat).
- Level 1: **`maplibre-gl`** untuk peta Pulau Jawa.
- Level 2: **SVG isometrik** provinsi di Jawa memakai:
  - `d3-geo` (`geoMercator` + matriks isometrik)
  - `polylabel`
  - `d3-zoom`
  - `d3-selection`

## 3. Kontrak Data
Output model ML: **klasifikasi biner terkalibrasi**.

- **`meta`**: `{ schema_version, generated_at, model_version, model_type: "classification", data_version, stale_after_hours, is_sample, scope: "jawa" }`
- **`risk_d{0..3}`**: GeoJSON FeatureCollection khusus sel di Jawa, berisi:
  - `cell_id`
  - `level` (1–4)
  - `score` (0–1)
  - `province`
  - `island: "Jawa"`
  - `drivers` (maks 3 kalimat awam)
  - `peat_pct`
- **`hotspots_72h`**: titik hotspot 72 jam terakhir hanya di dalam Pulau Jawa:
  - `time_local`
  - `confidence` (`"l"` | `"n"` | `"h"`)
  - `frp`
- **`kabupaten_risk`**: skor & level risiko per kabupaten/kota se-Jawa per horizon.
- **Validasi saat load:** buang feature yang `province` bukan salah satu dari 6 provinsi Jawa.

## 4. Fitur & Tata Letak
### Topbar Kontrol
- Switcher horizon tanpa reload: **`AKTUAL (d0)`**, **`BESOK (d1)`**, **`LUSA (d2)`**, **`TULAT (d3)`**.
- Status pembaruan: badge **`DATA CONTOH`** jika `is_sample`, atau badge **`DATA BASI`** jika umur data > `stale_after_hours`.
- Disclaimer wajib selalu terlihat: *"Hotspot adalah deteksi satelit, bukan konfirmasi kebakaran."*

### Level 1 — Peta Jawa
- Choropleth 4 tingkat: **Rendah, Sedang, Tinggi, Sangat Tinggi** + overlay titik hotspot 72 jam.
- Wilayah lebih sempit → peta lebih besar dan lega di layar; skala/jarak lebih detail.
- Klik sel → panel detail (level, skor %, maks 3 faktor, % gambut).
- Klik provinsi → masuk Level 2 (`#<slug-provinsi>`).

### Level 2 — Diorama Isometrik Provinsi Jawa
- Layout 2 kolom: kiri kanvas SVG isometrik, kanan daftar peringkat kabupaten/kota + ringkasan (independen dari transform peta).
- SVG terdiri dari:
  - lempeng isometrik 3 lapis dinding
  - 1 ellipse bayangan
  - 1 mesh garis batas kabupaten
  - path transparan hit-test
- Piringan risiko di `polylabel` tiap kabupaten.
- Piringan kecil + label nama kabupaten **hanya muncul saat `zoom > 2x`**.
- Callout muncul di kabupaten terpilih dan ikut pan/zoom.
- Kontrol kanan bawah: `+`, `−`, `Reset` (transisi 300ms, aktif saat non-default), chip Legenda buka-tutup (klik luar / `Esc`).
- Keyboard: panah geser, `+`/`−` zoom, `0` reset, `Esc` lepas pilihan.

## 5. Aturan Interaksi & Performa 60fps (Wajib)
- Jangan simpan transform pan/zoom di React state; tulis langsung ke atribut `<g>` lewat `requestAnimationFrame`; sinkron state hanya saat gesture `end`.
- Kompensasi ukuran disc/ring pakai CSS variable `--inv-scale`, bukan render React.
- Saat gesture (`.is-gesturing`):
  - aktifkan `will-change: transform`
  - matikan `pointer-events` path/disc
  - matikan animasi pulse
  - matikan hover/tooltip
- Klik vs drag: pilih hanya jika gerakan `< 4 px`. Klik area kosong melepas pilihan.
- Wheel tanpa `Ctrl` = zoom peta (cegah scroll halaman); `Ctrl + wheel` = scroll halaman.
- Geometri disederhanakan + winding order benar agar hit-area tidak membungkus kanvas.
- Error Boundary + halaman 404 agar tidak pernah blank.

## 6. Tema Visual
Tema terang editorial (clean, kontras tinggi, bahasa Indonesia):
- Latar kertas `#F7F5F0`, kartu `#FFFFFF`/`#FBFAF7`.
- Tinta `#14212B`, muted `#5C6B73`, border `#DDE3E3`.
- Aksen utama teal tua `#0F5C5C`, aksen alert vermilion `#D64B2A`.
- Font: Plus Jakarta Sans (UI/judul) + IBM Plex Mono (angka/metrik).
