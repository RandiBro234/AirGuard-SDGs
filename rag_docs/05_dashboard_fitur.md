# Fitur Dashboard AirGuard

Dashboard /dashboard memiliki lima tab:

- Peta: peta choropleth 119 kabupaten/kota di atas basemap satelit, filter horizon Aktual / H+1 / H+2, pencarian wilayah, filter provinsi, top 5, dan panel detail wilayah berisi nilai PM2.5, kategori, saran, metadata, serta sparkline riwayat 30 hari.
- Analisis: simulasi apa jika (slider perubahan PM2.5 -40% sampai +20%), dampak penduduk per kategori, tren 30 hari aktual vs prediksi, komposisi risiko, rata-rata per provinsi, dan 5 wilayah naik tercepat.
- Proyeksi: proyeksi musiman per provinsi.
- Evaluasi Model: perbandingan model, metrik, feature importance, dan matriks confusion 3 tingkat.
- Semua Wilayah: tabel 119 wilayah dengan pencarian, filter provinsi, urutan horizon, dan ekspor CSV.

Semua tab memakai data dari API backend FastAPI yang membaca PostgreSQL. Data diperbarui sekali sehari pukul 06:00 WIB, bukan real-time.
