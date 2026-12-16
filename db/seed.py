import json
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import psycopg
from dotenv import load_dotenv

load_dotenv()

ROOT = Path(__file__).resolve().parent.parent
DB_URL = os.getenv("DATABASE_URL", "postgresql://airguard:airguard123@localhost:5432/airguard")

BULAN_ID = [
    "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]

FITUR = [
    "latitude", "longitude", "elevasi_m", "luas_km2", "penduduk",
    "pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide", "sulphur_dioxide", "ozone",
    "pm2_5_lag_1", "pm2_5_lag_2", "pm2_5_lag_3", "pm2_5_lag_7", "pm2_5_lag_14",
    "pm2_5_rolling_3", "pm2_5_rolling_7", "pm2_5_rolling_14",
    "tahun", "bulan", "hari_dalam_minggu", "hari_dalam_tahun", "akhir_pekan",
]


def musim_dari_bulan(b: int) -> str:
    if b in (11, 12, 1, 2, 3):
        return "Hujan"
    if b in (4, 5, 10):
        return "Pancaroba"
    return "Kemarau"


def kategori_bmkg(pm: float) -> int:
    if pm <= 15.5:
        return 0
    if pm <= 55.4:
        return 1
    if pm <= 150.4:
        return 2
    if pm <= 250.4:
        return 3
    return 4


def kategori_cls_ke_bmkg(cls_kode: int) -> int:
    # Model klasifikasi 3-kelas memakai 0=Baik, 1=Sedang, 2=Tidak Sehat
    return int(cls_kode)


def seed_wilayah(cur) -> dict[str, int]:
    wil = pd.read_csv(ROOT / "data/kabkota_pulau_jawa.csv")
    kl = pd.read_csv(ROOT / "data/data_gabungan/clustering_wilayah.csv")[["kode_kabkota", "nama_cluster"]]
    wil["kode_kabkota"] = wil["kode_kabkota"].astype(str)
    kl["kode_kabkota"] = kl["kode_kabkota"].astype(str)
    wil = wil.merge(kl, on="kode_kabkota", how="left")

    rows = [
        (
            r.kode_kabkota, int(r.kode_provinsi), r.provinsi, r.nama_kabkota,
            r.tipe, r.ibukota, float(r.latitude), float(r.longitude),
            float(r.elevasi_m), float(r.luas_km2), int(r.penduduk),
            r.nama_cluster if pd.notna(r.nama_cluster) else None,
            f"{r.latitude:.2f},{r.longitude:.2f}",
        )
        for r in wil.itertuples(index=False)
    ]
    cur.executemany(
        """
        INSERT INTO dim_wilayah (
            kode_kabkota, kode_provinsi, provinsi, nama_kabkota, tipe, ibukota,
            latitude, longitude, elevasi_m, luas_km2, penduduk, zona_klaster, grid_id
        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (kode_kabkota) DO UPDATE SET
            zona_klaster = EXCLUDED.zona_klaster,
            penduduk = EXCLUDED.penduduk
        """,
        rows,
    )
    cur.execute("SELECT kode_kabkota, wilayah_id FROM dim_wilayah")
    return dict(cur.fetchall())


def seed_waktu(cur, start="2022-08-04", end="2027-12-31"):
    dates = pd.date_range(start, end, freq="D")
    rows = [
        (
            int(d.strftime("%Y%m%d")), d.date(), d.year, d.month,
            BULAN_ID[d.month], (d.month - 1) // 3 + 1, d.dayofweek,
            d.dayofyear, d.dayofweek >= 5, musim_dari_bulan(d.month),
        )
        for d in dates
    ]
    cur.executemany(
        """
        INSERT INTO dim_waktu (
            waktu_id, tanggal, tahun, bulan, nama_bulan, kuartal,
            hari_dalam_minggu, hari_dalam_tahun, akhir_pekan, musim
        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (waktu_id) DO NOTHING
        """,
        rows,
    )


def seed_model(cur) -> dict[tuple[str, int], int]:
    models_meta = [
        ("LightGBM Regressor H+1", "regresi", 1, "v2.0", {"mae_test": 8.7163, "rmse_test": 11.7678, "r2_test": 0.7434}),
        ("LightGBM Regressor H+2", "regresi", 2, "v2.0", {"mae_test": 10.8937, "rmse_test": 14.5965, "r2_test": 0.6050}),
        ("LightGBM Classifier H+1", "klasifikasi", 1, "v1.0", {"acc_test": 0.8210, "macro_f1_test": 0.7613}),
        ("LightGBM Classifier H+2", "klasifikasi", 2, "v2.0", {"acc_test": 0.7698, "bal_acc_test": 0.7161, "macro_f1_test": 0.6945}),
    ]
    for nama, jenis, h, ver, met in models_meta:
        cur.execute(
            """
            INSERT INTO dim_model (nama_model, jenis_model, horizon_hari, versi, metrics_json, is_active)
            VALUES (%s, %s, %s, %s, %s::jsonb, TRUE)
            ON CONFLICT (nama_model, horizon_hari, versi) DO UPDATE SET
                metrics_json = EXCLUDED.metrics_json,
                is_active = TRUE
            """,
            (nama, jenis, h, ver, json.dumps(met)),
        )
    cur.execute("SELECT jenis_model, horizon_hari, model_id FROM dim_model WHERE is_active = TRUE")
    return {(j, h): mid for j, h, mid in cur.fetchall()}


def seed_observasi(cur, wil_map: dict[str, int]) -> pd.DataFrame:
    df = pd.read_csv(ROOT / "data/data_gabungan/airguard_harian_kualitas_udara_jawa.csv", parse_dates=["tanggal"])
    df["kode_kabkota"] = df["kode_kabkota"].astype(str)
    df = df.sort_values(["kode_kabkota", "tanggal"]).reset_index(drop=True)

    cur.execute(
        """
        CREATE TEMP TABLE tmp_obs (
            wilayah_id INT, waktu_id INT, kategori_id SMALLINT,
            pm2_5 DOUBLE PRECISION, pm10 DOUBLE PRECISION,
            carbon_monoxide DOUBLE PRECISION, nitrogen_dioxide DOUBLE PRECISION,
            sulphur_dioxide DOUBLE PRECISION, ozone DOUBLE PRECISION,
            sumber_data TEXT
        ) ON COMMIT DROP
        """
    )

    wil_ids = df["kode_kabkota"].map(wil_map).astype(int)
    waktu_ids = df["tanggal"].dt.strftime("%Y%m%d").astype(int)
    kat_ids = df["pm2_5"].map(kategori_bmkg).astype(int)

    records = zip(
        wil_ids.tolist(), waktu_ids.tolist(), kat_ids.tolist(),
        df["pm2_5"].tolist(), df["pm10"].tolist(), df["carbon_monoxide"].tolist(),
        df["nitrogen_dioxide"].tolist(), df["sulphur_dioxide"].tolist(), df["ozone"].tolist(),
        ["open-meteo-seed"] * len(df),
    )
    with cur.copy(
        "COPY tmp_obs (wilayah_id, waktu_id, kategori_id, pm2_5, pm10, carbon_monoxide, nitrogen_dioxide, sulphur_dioxide, ozone, sumber_data) FROM STDIN"
    ) as copy:
        for row in records:
            copy.write_row(row)

    cur.execute(
        """
        INSERT INTO fact_observasi_harian (
            wilayah_id, waktu_id, kategori_id, pm2_5, pm10,
            carbon_monoxide, nitrogen_dioxide, sulphur_dioxide, ozone, sumber_data
        )
        SELECT * FROM tmp_obs
        ON CONFLICT (wilayah_id, waktu_id) DO NOTHING
        """
    )
    return df


def seed_prediksi_2026(cur, df_all: pd.DataFrame, wil_map: dict[str, int], model_map: dict[tuple[str, int], int]):
    df = df_all.copy()
    g = df.groupby("kode_kabkota")["pm2_5"]
    for lag in (1, 2, 3, 7, 14):
        df[f"pm2_5_lag_{lag}"] = g.shift(lag)
    for w in (3, 7, 14):
        df[f"pm2_5_rolling_{w}"] = g.rolling(w).mean().reset_index(level=0, drop=True)

    df["tahun"] = df["tanggal"].dt.year
    df["bulan"] = df["tanggal"].dt.month
    df["hari_dalam_minggu"] = df["tanggal"].dt.dayofweek
    df["hari_dalam_tahun"] = df["tanggal"].dt.dayofyear
    df["akhir_pekan"] = (df["hari_dalam_minggu"] >= 5).astype(int)

    # Aktual lookup (kode_kabkota, date) -> pm2_5
    aktual_map = dict(zip(zip(df["kode_kabkota"], df["tanggal"].dt.date), df["pm2_5"]))

    sub = df[df["tanggal"] >= "2026-01-01"].dropna(subset=FITUR).copy()
    X = sub[FITUR]

    reg_h1 = joblib.load(ROOT / "models/airguard_reg_h1.joblib")["model"]
    reg_h2 = joblib.load(ROOT / "models/airguard_reg_h2.joblib")["model"]
    cls_h1 = joblib.load(ROOT / "models/airguard_model.joblib")["model"]
    cls_h2 = joblib.load(ROOT / "models/airguard_cls_h2.joblib")["model"]

    preds = {
        1: (np.clip(reg_h1.predict(X), 0, None), cls_h1.predict(X), cls_h1.predict_proba(X)),
        2: (np.clip(reg_h2.predict(X), 0, None), cls_h2.predict(X), cls_h2.predict_proba(X)),
    }

    cur.execute(
        """
        CREATE TEMP TABLE tmp_pred (
            wilayah_id INT, waktu_input_id INT, waktu_target_id INT, horizon_hari SMALLINT,
            model_reg_id INT, model_cls_id INT, kategori_pred_id SMALLINT, pm25_prediksi DOUBLE PRECISION,
            kategori_cls_id SMALLINT, proba_json JSONB, pm25_aktual DOUBLE PRECISION, selisih_error DOUBLE PRECISION
        ) ON COMMIT DROP
        """
    )

    kodes = sub["kode_kabkota"].tolist()
    tgl_inputs = sub["tanggal"].tolist()

    with cur.copy(
        """
        COPY tmp_pred (
            wilayah_id, waktu_input_id, waktu_target_id, horizon_hari,
            model_reg_id, model_cls_id, kategori_pred_id, pm25_prediksi,
            kategori_cls_id, proba_json, pm25_aktual, selisih_error
        ) FROM STDIN
        """
    ) as copy:
        for h in (1, 2):
            pm_arr, cls_arr, prob_arr = preds[h]
            m_reg_id = model_map[("regresi", h)]
            m_cls_id = model_map[("klasifikasi", h)]
            delta = pd.Timedelta(days=h)
            for idx, (kode, t_in) in enumerate(zip(kodes, tgl_inputs)):
                t_tgt = (t_in + delta).date()
                pm_pred = float(pm_arr[idx])
                akt = aktual_map.get((kode, t_tgt))
                err = (pm_pred - float(akt)) if akt is not None else None
                p = prob_arr[idx]
                proba_str = json.dumps({"baik": round(float(p[0]), 4), "sedang": round(float(p[1]), 4), "tidak_sehat": round(float(p[2]), 4)})
                copy.write_row((
                    wil_map[kode],
                    int(t_in.strftime("%Y%m%d")),
                    int(t_tgt.strftime("%Y%m%d")),
                    h,
                    m_reg_id,
                    m_cls_id,
                    kategori_bmkg(pm_pred),
                    pm_pred,
                    kategori_cls_ke_bmkg(cls_arr[idx]),
                    proba_str,
                    float(akt) if akt is not None else None,
                    err,
                ))

    cur.execute(
        """
        INSERT INTO fact_prediksi_pm25 (
            wilayah_id, waktu_input_id, waktu_target_id, horizon_hari,
            model_reg_id, model_cls_id, kategori_pred_id, pm25_prediksi,
            kategori_cls_id, proba_json, pm25_aktual, selisih_error
        )
        SELECT * FROM tmp_pred
        ON CONFLICT (wilayah_id, waktu_target_id, horizon_hari) DO NOTHING
        """
    )


def main():
    with psycopg.connect(DB_URL, autocommit=False) as conn:
        with conn.cursor() as cur:
            wil_map = seed_wilayah(cur)
            seed_waktu(cur)
            model_map = seed_model(cur)
            df_all = seed_observasi(cur, wil_map)
            seed_prediksi_2026(cur, df_all, wil_map, model_map)
            conn.commit()

            for tbl in ("dim_wilayah", "dim_waktu", "dim_kategori_bmkg", "dim_model", "fact_observasi_harian", "fact_prediksi_pm25"):
                cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                print(f"{tbl:25s}: {cur.fetchone()[0]:,}")


if __name__ == "__main__":
    main()
