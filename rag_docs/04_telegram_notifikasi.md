# Notifikasi Telegram AirGuard

## Cara mendaftar

1. Buka bot Telegram @airguard_jawa_ews_bot.
2. Kirim /start lalu tekan tombol "Kirim Lokasi Saya".
3. Bot mencari kabupaten/kota terdekat dari titik GPS dan menyimpan langganan.
4. Bot langsung membalas laporan PM2.5 hari ini, H+1, dan H+2 untuk wilayah tersebut.

## Perintah bot

- /start: daftar atau perbarui lokasi GPS.
- /cek: minta laporan PM2.5 wilayah yang tersimpan.
- /berhenti: nonaktifkan notifikasi harian.
- /help: daftar perintah.

## Jadwal broadcast

Bot mengirim laporan harian setelah pipeline pukul 06:00 WIB selesai. Satu log broadcast dicatat per tanggal data dan tipe pesan (alert atau ringkasan). Broadcast tidak dikirim dua kali untuk tanggal dan tipe yang sama.

## Dua jenis penerima

- Subscriber: pengguna yang mengirim lokasi GPS; menerima laporan satu wilayah saja.
- Admin (TELEGRAM_CHAT_ID): menerima satu ringkasan Pulau Jawa berisi rata-rata PM2.5, jumlah wilayah melewati ambang 55,4 µg/m³, dan top 5 prediksi tertinggi.

Halaman /verifikasi-alert menampilkan log broadcast, status kirim, pesan galat, daftar wilayah alert, dan verifikasi silang jumlah wilayah terhadap data /api/ews.
