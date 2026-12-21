# Metodologi Pemodelan PM2.5

## Tujuan

Model memprediksi konsentrasi PM2.5 (µg/m³) untuk besok (H+1) dan lusa (H+2) di setiap kabupaten/kota. Ini masalah regresi deret waktu; kategori risiko hanya lapisan interpretasi dari angka prediksi.

## Fitur

- Lag PM2.5 per kabupaten/kota: lag 1, 2, 3, 7, 14 hari.
- Rolling average per kabupaten/kota: 3, 7, 14 hari (hanya data historis).
- Fitur kalender: tahun, bulan, hari dalam minggu, hari dalam tahun.
- Fitur polutan lain dan cuaca (kecepatan angin, tekanan, tutupan awan).

Aturan anti-kebocoran data: lag dan rolling dihitung per wilayah, tidak memakai data masa depan, dan US AQI tidak dipakai sebagai fitur karena terlalu dekat dengan target.

## Model

Empat model LightGBM:

- LightGBM Regressor H+1 (MAE test 8,72; RMSE 11,77; R² 0,74).
- LightGBM Regressor H+2 (MAE test 10,89; RMSE 14,60; R² 0,61).
- LightGBM Classifier H+1 (akurasi test 82,1%; macro F1 76,1%).
- LightGBM Classifier H+2 (akurasi test 77,0%; macro F1 69,5%).

## Pembagian data

Pembagian berbasis waktu, bukan acak: training 2022–2024, validasi 2025, pengujian 2026. Model dibandingkan dengan baseline persistence (besok = hari ini) dan baseline rolling.

## Evaluasi

Metrik yang dicatat: MAE, RMSE, R², akurasi, dan macro F1. Di dashboard, matriks evaluasi ditampilkan dalam 3 tingkat kategori setelah penggabungan kategori tinggi.
