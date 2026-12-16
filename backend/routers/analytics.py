import csv
from datetime import date, timedelta

import numpy as np
import pandas as pd

from backend.db import ROOT_DIR, get_conn
from backend.schemas import (
    AnalitikOut,
    EpisodePolusi,
    GalatBulanan,
    GalatProvinsi,
    KalenderRisikoCell,
    KorelasiItem,
    ProyeksiOut,
    ProyeksiPoint,
    RegresiMetrik,
    TrenAktualPrediksiPoint,
    TrenLineOut,
    TrenLinePoint,
)

BATAS_WASPADA = 15.5
BATAS_BAHAYA = 55.4
BULAN_ID = [
    "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]
LABELS = ["Baik", "Sedang", "Tidak Sehat", "Sangat Tidak Sehat", "Berbahaya"]


def _kategori_idx(pm: float) -> int:
    if pm <= 15.5:
        return 0
    if pm <= 55.4:
        return 1
    if pm <= 150.4:
        return 2
    if pm <= 250.4:
        return 3
    return 4


def _filter_clause(kode_kabkota: str | None, provinsi: str | None, alias: str = "w") -> tuple[str, list]:
    if kode_kabkota:
        return f"AND {alias}.kode_kabkota = %s", [kode_kabkota]
    if provinsi and provinsi != "Semua":
        return f"AND {alias}.provinsi = %s", [provinsi]
    return "", []


def get_proyeksi(provinsi: str | None = None, kode_kabkota: str | None = None) -> ProyeksiOut:
    extra_obs, obs_params = _filter_clause(kode_kabkota, provinsi, "w")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT t.tanggal, AVG(o.pm2_5) AS pm
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE t.tanggal >= (
                SELECT MAX(t2.tanggal) FROM fact_observasi_harian o2
                JOIN dim_waktu t2 ON o2.waktu_id = t2.waktu_id
            ) - INTERVAL '119 days' {extra_obs}
            GROUP BY t.tanggal
            ORDER BY t.tanggal
            """,
            obs_params,
        )
        hist_rows = cur.fetchall()

        cur.execute(
            f"""
            SELECT t.tahun, t.bulan, AVG(o.pm2_5) AS rata_rata, COUNT(DISTINCT t.tanggal) AS jumlah_hari
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE 1=1 {extra_obs}
            GROUP BY t.tahun, t.bulan
            ORDER BY t.tahun, t.bulan
            """,
            obs_params,
        )
        kalender_rows = cur.fetchall()

        cur.execute(
            f"""
            SELECT t.bulan, t.nama_bulan, AVG(o.pm2_5) AS rata_rata,
                   STDDEV_POP(o.pm2_5) AS std, COUNT(*) AS n
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE 1=1 {extra_obs}
            GROUP BY t.bulan, t.nama_bulan
            ORDER BY t.bulan
            """,
            obs_params,
        )
        klimRows = cur.fetchall()

        cur.execute(
            f"""
            SELECT t.tanggal, o.pm2_5, t.musim
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE t.tanggal >= (
                SELECT MAX(t2.tanggal) FROM fact_observasi_harian o2
                JOIN dim_waktu t2 ON o2.waktu_id = t2.waktu_id
            ) - INTERVAL '119 days' {extra_obs}
            ORDER BY t.tanggal
            """,
            obs_params,
        )
        hist_musim = cur.fetchall()

    musim_map = {r["tanggal"]: r["musim"] for r in hist_musim}
    monthly_stats = {r["bulan"]: (float(r["rata_rata"]), float(r["std"] or 0.0)) for r in klimRows}
    last_hist = hist_rows[-1]["tanggal"] if hist_rows else None

    seri: list[ProyeksiPoint] = []
    for r in hist_rows:
        seri.append(ProyeksiPoint(
            tanggal=r["tanggal"], aktual=round(float(r["pm"]), 2), musim=musim_map.get(r["tanggal"])
        ))

    if last_hist:
        # Proyeksi musiman 30 hari ke depan memakai rata-rata klimatologi bulanan historis
        avg_now = float(hist_rows[-1]["pm"])
        last_month = last_hist.month
        for i in range(1, 31):
            d = last_hist + timedelta(days=i)
            mu, sd = monthly_stats.get(d.month, (avg_now, 0.0))
            # Redam amplitudo agar transisi bulan mulus
            if i <= 7 and d.month != last_month:
                mu = (avg_now * (8 - i) + mu * i) / 8
            elif d.month == last_month:
                mu = (avg_now * 0.4 + mu * 0.6)
            seri.append(ProyeksiPoint(
                tanggal=d, proyeksi=round(mu, 2),
                batas_bawah=round(max(0.0, mu - sd), 2), batas_atas=round(mu + sd, 2),
                musim=None,
            ))

    kalender = [
        KalenderRisikoCell(
            tahun=r["tahun"], bulan=r["bulan"], nama_bulan=BULAN_ID[r["bulan"]],
            rata_rata=round(float(r["rata_rata"]), 2), jumlah_hari=r["jumlah_hari"],
        )
        for r in kalender_rows
    ]

    klimatologi = [
        {"bulan": r["bulan"], "nama_bulan": r["nama_bulan"], "rata_rata": round(float(r["rata_rata"]), 2), "std": round(float(r["std"] or 0.0), 2)}
        for r in klimRows
    ]

    # Rekomendasi kebijakan otomatis berdasarkan klimatologi puncak
    rekomendasi: list[str] = []
    if klimRows:
        top = sorted(klimRows, key=lambda r: float(r["rata_rata"]), reverse=True)[:2]
        for r in top:
            rekomendasi.append(
                f"Bulan {r['nama_bulan']} memiliki rata-rata historis PM2.5 tertinggi ({float(r['rata_rata']):.1f} ug/m3); siapkan penguatan pemantauan dan imbauan batas aktivitas luar ruang."
            )
        terendah = min(klimRows, key=lambda r: float(r["rata_rata"]))
        rekomendasi.append(
            f"Bulan {terendah['nama_bulan']} relatif lebih bersih ({float(terendah['rata_rata']):.1f} ug/m3); waktu baik untuk kampanye mitigasi."
        )

    return ProyeksiOut(
        provinsi=provinsi,
        kode_kabkota=kode_kabkota,
        tanggal_awal_histori=hist_rows[0]["tanggal"] if hist_rows else None,
        tanggal_akhir_histori=last_hist,
        batas_waspada=BATAS_WASPADA,
        batas_bahaya=BATAS_BAHAYA,
        seri_harian=seri,
        kalender_risiko=kalender,
        klimatologi_bulanan=klimatologi,
        rekomendasi=rekomendasi,
    )


def get_analitik(provinsi: str | None = None, kode_kabkota: str | None = None) -> AnalitikOut:
    extra_pred, filt_params = _filter_clause(kode_kabkota, provinsi, "w")
    metrik_list: list[RegresiMetrik] = []

    with get_conn() as conn, conn.cursor() as cur:
        for h in (1, 2):
            cur.execute(
                f"""
                SELECT p.pm25_prediksi, p.pm25_aktual, p.kategori_pred_id,
                       o.pm2_5 AS pm_hari_input, t.tahun, t.bulan, w.provinsi, w.kode_kabkota,
                       w.nama_kabkota, t.tanggal
                FROM fact_prediksi_pm25 p
                JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
                JOIN dim_waktu t ON p.waktu_target_id = t.waktu_id
                JOIN dim_waktu ti ON p.waktu_input_id = ti.waktu_id
                LEFT JOIN fact_observasi_harian o
                       ON o.wilayah_id = p.wilayah_id AND o.waktu_id = p.waktu_input_id
                WHERE p.horizon_hari = %s AND p.pm25_aktual IS NOT NULL {extra_pred}
                ORDER BY t.tanggal, w.kode_kabkota
                """,
                [h, *filt_params],
            )
            rows = cur.fetchall()
            if not rows:
                metrik_list.append(RegresiMetrik(
                    horizon_hari=h, jumlah_sampel=0, labels=LABELS,
                    confusion_matrix=[[0] * 5 for _ in range(5)],
                ))
                continue

            act = np.array([float(r["pm25_aktual"]) for r in rows])
            pred = np.array([float(r["pm25_prediksi"]) for r in rows])
            pers = np.array([float(r["pm_hari_input"]) if r["pm_hari_input"] is not None else np.nan for r in rows])
            err = pred - act

            mae = float(np.mean(np.abs(err)))
            rmse = float(np.sqrt(np.mean(err ** 2)))
            ss_res = float(np.sum(err ** 2))
            ss_tot = float(np.sum((act - act.mean()) ** 2))
            r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else None
            bias = float(np.mean(err))

            valid_pers = ~np.isnan(pers)
            pers_mae = float(np.mean(np.abs(pers[valid_pers] - act[valid_pers]))) if valid_pers.any() else None
            skill = (1.0 - mae / pers_mae) if pers_mae and pers_mae > 0 else None

            act_cls = np.array([_kategori_idx(v) for v in act])
            pred_cls = np.array([_kategori_idx(v) for v in pred])
            cm = [[0] * 5 for _ in range(5)]
            for a, pr in zip(act_cls, pred_cls):
                cm[int(a)][int(pr)] += 1

            # Akurasi & Macro F1 memakai 3 kelas utama (<=15.5, 15.5-55.4, >55.4)
            act3 = np.where(act <= 15.5, 0, np.where(act <= 55.4, 1, 2))
            pred3 = np.where(pred <= 15.5, 0, np.where(pred <= 55.4, 1, 2))
            acc = float(np.mean(act3 == pred3))
            f1s = []
            for c in range(3):
                tp = np.sum((pred3 == c) & (act3 == c))
                fp = np.sum((pred3 == c) & (act3 != c))
                fn = np.sum((pred3 != c) & (act3 == c))
                f1s.append(2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 0.0)
            macro_f1 = float(np.mean(f1s))

            metrik_list.append(RegresiMetrik(
                horizon_hari=h, jumlah_sampel=len(rows),
                mae=round(mae, 4), rmse=round(rmse, 4),
                r2=round(r2, 4) if r2 is not None else None,
                bias=round(bias, 4),
                persistence_mae=round(pers_mae, 4) if pers_mae is not None else None,
                skill_vs_persistence=round(skill, 4) if skill is not None else None,
                akurasi_kategori=round(acc, 4), macro_f1=round(macro_f1, 4),
                labels=LABELS, confusion_matrix=cm,
            ))

        # Tren 90 hari terakhir: aktual vs prediksi H+1/H+2
        cur.execute(
            f"""
            SELECT t.tanggal,
                   AVG(o.pm2_5) AS pm25_aktual,
                   AVG(p1.pm25_prediksi) AS pm25_pred_h1,
                   AVG(p2.pm25_prediksi) AS pm25_pred_h2
            FROM dim_waktu t
            LEFT JOIN fact_observasi_harian o ON o.waktu_id = t.waktu_id
            LEFT JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            LEFT JOIN fact_prediksi_pm25 p1 ON p1.waktu_target_id = t.waktu_id AND p1.horizon_hari = 1
                AND p1.wilayah_id = w.wilayah_id
            LEFT JOIN fact_prediksi_pm25 p2 ON p2.waktu_target_id = t.waktu_id AND p2.horizon_hari = 2
                AND p2.wilayah_id = w.wilayah_id
            WHERE t.tanggal >= (
                SELECT MAX(t2.tanggal) FROM fact_observasi_harian o2
                JOIN dim_waktu t2 ON o2.waktu_id = t2.waktu_id
            ) - INTERVAL '89 days'
              AND t.tanggal <= (
                SELECT MAX(t2.tanggal) FROM fact_observasi_harian o2
                JOIN dim_waktu t2 ON o2.waktu_id = t2.waktu_id
            ) {extra_pred}
            GROUP BY t.tanggal
            ORDER BY t.tanggal
            """,
            filt_params,
        )
        tren_rows = cur.fetchall()

        # Galat per bulan (dari prediksi yang sudah punya aktual)
        cur.execute(
            f"""
            SELECT t.tahun, t.bulan, p.horizon_hari,
                   COUNT(*) AS n, AVG(ABS(p.selisih_error)) AS mae,
                   SQRT(AVG(p.selisih_error * p.selisih_error)) AS rmse,
                   AVG(p.selisih_error) AS bias
            FROM fact_prediksi_pm25 p
            JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON p.waktu_target_id = t.waktu_id
            WHERE p.selisih_error IS NOT NULL {extra_pred}
            GROUP BY t.tahun, t.bulan, p.horizon_hari
            ORDER BY t.tahun, t.bulan, p.horizon_hari
            """,
            filt_params,
        )
        galat_bulan = [
            GalatBulanan(
                tahun=r["tahun"], bulan=r["bulan"], horizon_hari=r["horizon_hari"],
                jumlah_sampel=r["n"], mae=round(float(r["mae"]), 4),
                rmse=round(float(r["rmse"]), 4), bias=round(float(r["bias"]), 4),
            )
            for r in cur.fetchall()
        ]

        # Galat per provinsi (H+1)
        cur.execute(
            f"""
            SELECT w.provinsi, p.horizon_hari, COUNT(*) AS n,
                   AVG(ABS(p.selisih_error)) AS mae,
                   SQRT(AVG(p.selisih_error * p.selisih_error)) AS rmse,
                   AVG(p.selisih_error) AS bias
            FROM fact_prediksi_pm25 p
            JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
            WHERE p.selisih_error IS NOT NULL {extra_pred}
            GROUP BY w.provinsi, p.horizon_hari
            ORDER BY w.provinsi, p.horizon_hari
            """,
            filt_params,
        )
        galat_prov = [
            GalatProvinsi(
                provinsi=r["provinsi"], horizon_hari=r["horizon_hari"],
                jumlah_sampel=r["n"], mae=round(float(r["mae"]), 4),
                rmse=round(float(r["rmse"]), 4), bias=round(float(r["bias"]), 4),
            )
            for r in cur.fetchall()
        ]

        # Korelasi PM2.5 vs polutan & cuaca (pada level observasi 2026)
        cur.execute(
            f"""
            SELECT pm2_5, pm10, carbon_monoxide, nitrogen_dioxide, sulphur_dioxide, ozone,
                   temperature_2m, relative_humidity_2m, precipitation,
                   wind_speed_10m, wind_direction_10m, surface_pressure, cloud_cover
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            WHERE o.pm2_5 IS NOT NULL {extra_pred}
            """
            ,
            filt_params,
        )
        corr_df = pd.DataFrame(cur.fetchall())
        korelasi: list[KorelasiItem] = []
        if not corr_df.empty:
            for col in corr_df.columns[1:]:
                if corr_df[col].notna().sum() >= 30:
                    val = corr_df["pm2_5"].corr(corr_df[col])
                    jenis = "cuaca" if col in (
                        "temperature_2m", "relative_humidity_2m", "precipitation",
                        "wind_speed_10m", "wind_direction_10m", "surface_pressure", "cloud_cover"
                    ) else "polutan"
                    korelasi.append(KorelasiItem(variabel=col, korelasi=round(float(val), 4) if pd.notna(val) else None, jenis=jenis))

        # Episode polusi berturut-turut (> 55.4 ug/m3) sepanjang historis
        cur.execute(
            f"""
            SELECT w.kode_kabkota, w.nama_kabkota, w.provinsi, t.tanggal, o.pm2_5
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE o.pm2_5 > %s {extra_pred}
            ORDER BY w.kode_kabkota, t.tanggal
            """,
            [BATAS_BAHAYA, *filt_params],
        )
        ep_rows = cur.fetchall()

    tren = [
        TrenAktualPrediksiPoint(
            tanggal=r["tanggal"],
            pm25_aktual=round(float(r["pm25_aktual"]), 2) if r["pm25_aktual"] is not None else None,
            pm25_pred_h1=round(float(r["pm25_pred_h1"]), 2) if r["pm25_pred_h1"] is not None else None,
            pm25_pred_h2=round(float(r["pm25_pred_h2"]), 2) if r["pm25_pred_h2"] is not None else None,
        )
        for r in tren_rows
    ]

    # Kelompokkan episode berurutan per kab/kota
    episodes: list[EpisodePolusi] = []
    cur_group: list[dict] = []
    for r in ep_rows:
        if cur_group and (r["kode_kabkota"] != cur_group[-1]["kode_kabkota"] or (r["tanggal"] - cur_group[-1]["tanggal"]).days != 1):
            _append_episode(episodes, cur_group)
            cur_group = []
        cur_group.append(r)
    if cur_group:
        _append_episode(episodes, cur_group)
    episodes.sort(key=lambda e: e.durasi_hari, reverse=True)

    fi_path = ROOT_DIR / "data/data_gabungan/feature_importance.csv"
    fi_list: list[dict] = []
    if fi_path.exists():
        with open(fi_path, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                fi_list.append({"fitur": row["fitur"], "importance": float(row["importance"])})

    return AnalitikOut(
        provinsi=provinsi,
        kode_kabkota=kode_kabkota,
        metrik=metrik_list,
        tren_aktual_vs_prediksi=tren,
        galat_bulanan=galat_bulan,
        galat_provinsi=galat_prov,
        feature_importance=fi_list,
        korelasi=korelasi,
        episode_polusi=episodes[:30],
    )


def get_tren(
    kode_kabkota: str | None = None,
    provinsi: str | None = None,
    days: int = 90,
) -> TrenLineOut:
    """Seri waktu siap pakai untuk grafik line: aktual + prediksi H+1/H+2 + pita residual + ambang."""
    extra, params = _filter_clause(kode_kabkota, provinsi, "w")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT MAX(t.tanggal) AS max_tgl
            FROM fact_observasi_harian o
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            """
        )
        latest = cur.fetchone()["max_tgl"]
        start = latest - timedelta(days=days - 1)

        # Residual kuantil 10-90 per horizon untuk pita ketidakpastian
        cur.execute(
            f"""
            SELECT p.horizon_hari, p.selisih_error
            FROM fact_prediksi_pm25 p
            JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
            WHERE p.selisih_error IS NOT NULL {extra}
            """,
            params,
        )
        err_rows = cur.fetchall()
        q_map: dict[int, tuple[float, float]] = {1: (-15.0, 15.0), 2: (-20.0, 20.0)}
        for h in (1, 2):
            vals = [float(r["selisih_error"]) for r in err_rows if r["horizon_hari"] == h]
            if len(vals) >= 20:
                q_map[h] = (float(np.percentile(vals, 10)), float(np.percentile(vals, 90)))

        if kode_kabkota:
            cur.execute(
                """
                SELECT nama_kabkota, provinsi FROM dim_wilayah WHERE kode_kabkota = %s
                """,
                (kode_kabkota,),
            )
            wrow = cur.fetchone()
            if not wrow:
                raise ValueError(f"Wilayah {kode_kabkota} tidak ditemukan")
            nama_wilayah, prov_out, agregasi = wrow["nama_kabkota"], wrow["provinsi"], "kabkota"

            cur.execute(
                """
                SELECT t.tanggal, o.pm2_5 AS aktual,
                       ko.nama_kategori AS kat_aktual, t.musim
                FROM fact_observasi_harian o
                JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
                JOIN dim_waktu t ON o.waktu_id = t.waktu_id
                JOIN dim_kategori_bmkg ko ON o.kategori_id = ko.kategori_id
                WHERE w.kode_kabkota = %s AND t.tanggal BETWEEN %s AND %s
                ORDER BY t.tanggal
                """,
                (kode_kabkota, start, latest + timedelta(days=2)),
            )
            obs_map = {}
            for r in cur.fetchall():
                obs_map[r["tanggal"]] = {
                    "aktual": float(r["aktual"]),
                    "kat_aktual": r["kat_aktual"],
                    "musim": r["musim"],
                }

            cur.execute(
                """
                SELECT t.tanggal, p.horizon_hari, p.pm25_prediksi,
                       kp.nama_kategori AS kat_pred
                FROM fact_prediksi_pm25 p
                JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
                JOIN dim_waktu t ON p.waktu_target_id = t.waktu_id
                JOIN dim_kategori_bmkg kp ON p.kategori_pred_id = kp.kategori_id
                WHERE w.kode_kabkota = %s AND t.tanggal BETWEEN %s AND %s
                """,
                (kode_kabkota, start, latest + timedelta(days=2)),
            )
            pred_map = {}
            for r in cur.fetchall():
                pred_map[(r["tanggal"], r["horizon_hari"])] = (float(r["pm25_prediksi"]), r["kat_pred"])
        else:
            nama_wilayah = provinsi if (provinsi and provinsi != "Semua") else "Pulau Jawa"
            prov_out = provinsi if (provinsi and provinsi != "Semua") else None
            agregasi = "rata_rata"

            cur.execute(
                f"""
                SELECT t.tanggal, AVG(o.pm2_5) AS aktual
                FROM fact_observasi_harian o
                JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
                JOIN dim_waktu t ON o.waktu_id = t.waktu_id
                WHERE t.tanggal BETWEEN %s AND %s {extra}
                GROUP BY t.tanggal ORDER BY t.tanggal
                """,
                [start, latest + timedelta(days=2), *params],
            )
            obs_map = {r["tanggal"]: {"aktual": float(r["aktual"]), "kat_aktual": None} for r in cur.fetchall()}

            cur.execute(
                f"""
                SELECT t.tanggal, p.horizon_hari, AVG(p.pm25_prediksi) AS pred
                FROM fact_prediksi_pm25 p
                JOIN dim_wilayah w ON p.wilayah_id = w.wilayah_id
                JOIN dim_waktu t ON p.waktu_target_id = t.waktu_id
                WHERE t.tanggal BETWEEN %s AND %s {extra}
                GROUP BY t.tanggal, p.horizon_hari
                """,
                [start, latest + timedelta(days=2), *params],
            )
            pred_map = {(r["tanggal"], r["horizon_hari"]): (float(r["pred"]), None) for r in cur.fetchall()}

        cur.execute(
            """
            SELECT tanggal, musim FROM dim_waktu
            WHERE tanggal BETWEEN %s AND %s ORDER BY tanggal
            """,
            (start, latest + timedelta(days=2)),
        )
        kal = cur.fetchall()

    titik: list[TrenLinePoint] = []
    for kr in kal:
        d = kr["tanggal"]
        o = obs_map.get(d)
        p1 = pred_map.get((d, 1))
        p2 = pred_map.get((d, 2))
        aktual = round(o["aktual"], 2) if o else None
        ph1 = round(p1[0], 2) if p1 else None
        ph2 = round(p2[0], 2) if p2 else None
        is_alert = any(v is not None and v > BATAS_BAHAYA for v in (aktual, ph1, ph2))
        titik.append(TrenLinePoint(
            tanggal=d,
            aktual=aktual,
            pred_h1=ph1,
            pred_h2=ph2,
            band_bawah_h1=round(max(0.0, ph1 + q_map[1][0]), 2) if ph1 is not None else None,
            band_atas_h1=round(ph1 + q_map[1][1], 2) if ph1 is not None else None,
            band_bawah_h2=round(max(0.0, ph2 + q_map[2][0]), 2) if ph2 is not None else None,
            band_atas_h2=round(ph2 + q_map[2][1], 2) if ph2 is not None else None,
            kategori_aktual=o["kat_aktual"] if o else None,
            kategori_h1=p1[1] if p1 else None,
            kategori_h2=p2[1] if p2 else None,
            musim=kr["musim"],
            is_alert=is_alert,
        ))

    return TrenLineOut(
        kode_kabkota=kode_kabkota,
        nama_wilayah=nama_wilayah,
        provinsi=prov_out,
        agregasi=agregasi,
        batas_waspada=BATAS_WASPADA,
        batas_bahaya=BATAS_BAHAYA,
        tanggal_observasi=latest,
        titik=titik,
    )


def _append_episode(episodes: list[EpisodePolusi], group: list[dict]):
    vals = [float(r["pm2_5"]) for r in group]
    episodes.append(EpisodePolusi(
        kode_kabkota=group[0]["kode_kabkota"],
        nama_kabkota=group[0]["nama_kabkota"],
        provinsi=group[0]["provinsi"],
        mulai=group[0]["tanggal"],
        selesai=group[-1]["tanggal"],
        durasi_hari=len(group),
        puncak_pm25=round(max(vals), 2),
        rata_rata_pm25=round(sum(vals) / len(vals), 2),
    ))
