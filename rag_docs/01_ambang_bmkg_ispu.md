# Ambang Kategori PM2.5 (BMKG/ISPU)

## Kategori operasional

Kategori risiko pada AirGuard SDGs mengikuti ambang BMKG/ISPU untuk PM2.5 (µg/m³):

- Baik: 0 sampai 15,5 µg/m³
- Sedang: 15,6 sampai 55,4 µg/m³
- Tidak Sehat: 55,5 sampai 150,4 µg/m³
- Sangat Tidak Sehat: 150,5 sampai 250,4 µg/m³
- Berbahaya: 250,5 µg/m³ ke atas

## Ringkasan 3 tingkat di tampilan

Dashboard dan peta memakai ringkasan 3 tingkat agar mudah dibaca:

- Baik (hijau): ≤ 15,5 µg/m³
- Sedang (kuning): > 15,5 sampai 55,4 µg/m³
- Tidak Sehat (merah): > 55,4 µg/m³

Kategori "Sangat Tidak Sehat" dan "Berbahaya" dari API digabung ke "Tidak Sehat" di tampilan. Backend tetap menyimpan 5 kategori asli.

## Ambang waspada dan alert

Ambang alert notifikasi Telegram adalah 55,4 µg/m³. Sebuah wilayah masuk daftar alert bila PM2.5 hari ini ATAU H+1 ATAU H+2 melewati 55,4 µg/m³.

## Catatan penting

Ambang ini adalah definisi operasional untuk dashboard, bukan diagnosis medis dan bukan klaim kesehatan. Saran yang ditampilkan bersifat umum untuk kelompok sensitif (anak, lansia, penderita asma).
