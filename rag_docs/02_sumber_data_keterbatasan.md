# Sumber Data dan Keterbatasan Grid Atmosfer

## Sumber data

Data kualitas udara berasal dari Open-Meteo Air Quality API (endpoint air-quality-api.open-meteo.com/v1/air-quality). Variabel yang diambil: PM2.5, PM10, karbon monoksida, nitrogen dioksida, sulfur dioksida, dan ozon. Data cuaca (kecepatan angin, arah angin, tekanan permukaan, tutupan awan) diambil dari Open-Meteo Forecast API.

Untuk wilayah Indonesia (Pulau Jawa), Open-Meteo memakai CAMS Global Atmospheric Composition Forecast: resolusi spasial sekitar 0,4 derajat atau ~45 km, resolusi waktu 3 jam, panjang forecast 5 hari, dan diperbarui setiap 12 jam. Open-Meteo bukan data sensor PM2.5 lapangan.

## Cakupan wilayah

AirGuard memantau 119 kabupaten/kota di 6 provinsi Pulau Jawa: Banten, DKI Jakarta, Jawa Barat, Jawa Tengah, DI Yogyakarta, dan Jawa Timur. Total penduduk yang dicakup sekitar 159 juta jiwa.

## Keterbatasan yang wajib dijelaskan

- Data adalah estimasi model atmosfer berbasis grid, bukan pembacaan sensor langsung di tiap kabupaten/kota.
- Satu titik grid dapat dipakai beberapa kabupaten/kota, sehingga nilai PM2.5 wilayah bertetangga bisa identik. Dari 119 wilayah, hanya sekitar 111 titik grid unik.
- Korelasi tidak berarti sebab-akibat.
- Nilai prediksi adalah estimasi model, bukan pengukuran.
- Kategori risiko bukan klaim medis.

## Pembaruan data

Pipeline harian berjalan pukul 06:00 WIB: ambil data Open-Meteo, agregasi harian, inferensi model, simpan ke PostgreSQL, lalu kirim notifikasi Telegram. Karena CAMS Global diperbarui tiap 12 jam, data pagi adalah versi terbaru yang tersedia saat itu.
