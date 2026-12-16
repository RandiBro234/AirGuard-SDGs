import json
import math
import os
import time
from datetime import date, datetime, timedelta
from functools import lru_cache
from typing import Any
from zoneinfo import ZoneInfo

import httpx
import joblib
import numpy as np
import pandas as pd

from backend.db import ROOT_DIR, get_conn

WIB = ZoneInfo("Asia/Jakarta")
URL_AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"
URL_WEATHER = "https://api.open-meteo.com/v1/forecast"

AQ_VARS = "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone"
WEATHER_VARS = (
    "temperature_2m,relative_humidity_2m,precipitation,"
    "wind_speed_10m,wind_direction_10m,surface_pressure,cloud_cover"
)
BATCH_SIZE = 15

FITUR = [
    "latitude", "longitude", "elevasi_m", "luas_km2", "penduduk",
    "pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide", "sulphur_dioxide", "ozone",
    "pm2_5_lag_1", "pm2_5_lag_2", "pm2_5_lag_3", "pm2_5_lag_7", "pm2_5_lag_14",
    "pm2_5_rolling_3", "pm2_5_rolling_7", "pm2_5_rolling_14",
    "tahun", "bulan", "hari_dalam_minggu", "hari_dalam_tahun", "akhir_pekan",
]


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


def musim_dari_bulan(b: int) -> str:
    if b in (11, 12, 1, 2, 3):
        return "Hujan"
    if b in (4, 5, 10):
        return "Pancaroba"
    return "Kemarau"


BULAN_ID = [
    "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


@lru_cache(maxsize=1)
def load_models() -> dict[str, Any]:
    return {
        "reg_1": joblib.load(ROOT_DIR / "models/airguard_reg_h1.joblib")["model"],
        "reg_2": joblib.load(ROOT_DIR / "models/airguard_reg_h2.joblib")["model"],
        "cls_1": joblib.load(ROOT_DIR / "models/airguard_model.joblib")["model"],
        "cls_2": joblib.load(ROOT_DIR / "models/airguard_cls_h2.joblib")["model"],
    }


def _fetch_open_meteo(url: str, params: dict[str, Any]) -> list[dict]:
    for attempt in range(4):
        with httpx.Client(timeout=45.0) as client:
            resp = client.get(url, params=params)
        if resp.status_code == 200:
            data = resp.json()
            return data if isinstance(data, list) else [data]
        if resp.status_code == 429 and attempt < 3:
            time.sleep(10 * (2 ** attempt))
            continue
        resp.raise_for_status()
    return []


def _hourly_to_daily(payload: dict, sum_cols: set[str] | None = None) -> pd.DataFrame:
    hourly = payload.get("hourly") or {}
    if not hourly or "time" not in hourly:
        return pd.DataFrame()
    df = pd.DataFrame(hourly)
    df["tanggal"] = pd.to_datetime(df["time"]).dt.date
    cols = [c for c in df.columns if c not in ("time", "tanggal")]
    agg = {c: ("sum" if sum_cols and c in sum_cols else "mean") for c in cols}
    return df.groupby("tanggal", as_index=False).agg(agg)


def scrape_open_meteo(start_date: date, end_date: date) -> pd.DataFrame:
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT wilayah_id, kode_kabkota, latitude, longitude FROM dim_wilayah ORDER BY wilayah_id")
        wilayah_rows = cur.fetchall()

    frames: list[pd.DataFrame] = []
    for i in range(0, len(wilayah_rows), BATCH_SIZE):
        if i > 0:
            time.sleep(0.5)
        batch = wilayah_rows[i:i + BATCH_SIZE]
        lats = ",".join(f"{r['latitude']:.5f}" for r in batch)
        lons = ",".join(f"{r['longitude']:.5f}" for r in batch)

        aq_list = _fetch_open_meteo(URL_AQ, {
            "latitude": lats, "longitude": lons, "hourly": AQ_VARS,
            "start_date": start_date.isoformat(), "end_date": end_date.isoformat(),
            "timezone": "Asia/Jakarta",
        })
        wx_list = _fetch_open_meteo(URL_WEATHER, {
            "latitude": lats, "longitude": lons, "hourly": WEATHER_VARS,
            "start_date": start_date.isoformat(), "end_date": end_date.isoformat(),
            "timezone": "Asia/Jakarta",
        })

        for idx, wil in enumerate(batch):
            df_aq = _hourly_to_daily(aq_list[idx]) if idx < len(aq_list) else pd.DataFrame()
            df_wx = _hourly_to_daily(wx_list[idx], sum_cols={"precipitation"}) if idx < len(wx_list) else pd.DataFrame()
            if df_aq.empty:
                continue
            merged = df_aq.merge(df_wx, on="tanggal", how="left") if not df_wx.empty else df_aq
            merged["wilayah_id"] = wil["wilayah_id"]
            frames.append(merged)

    if not frames:
        return pd.DataFrame()
    return pd.concat(frames, ignore_index=True)


def _ensure_dim_waktu(cur, dates: list[date]):
    rows = [
        (
            int(d.strftime("%Y%m%d")), d, d.year, d.month,
            BULAN_ID[d.month], (d.month - 1) // 3 + 1, d.weekday(),
            d.timetuple().tm_yday, d.weekday() >= 5, musim_dari_bulan(d.month),
        )
        for d in sorted(set(dates))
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


def upsert_observasi(df: pd.DataFrame) -> int:
    if df.empty:
        return 0
    wx_cols = [
        "temperature_2m", "relative_humidity_2m", "precipitation",
        "wind_speed_10m", "wind_direction_10m", "surface_pressure", "cloud_cover",
    ]
    for col in wx_cols:
        if col not in df.columns:
            df[col] = None

    df = df.dropna(subset=["pm2_5"]).copy()
    if df.empty:
        return 0

    rows = []
    for r in df.itertuples(index=False):
        rows.append((
            int(r.wilayah_id),
            int(r.tanggal.strftime("%Y%m%d")),
            kategori_bmkg(float(r.pm2_5)),
            float(r.pm2_5),
            float(r.pm10) if pd.notna(r.pm10) else None,
            float(r.carbon_monoxide) if pd.notna(r.carbon_monoxide) else None,
            float(r.nitrogen_dioxide) if pd.notna(r.nitrogen_dioxide) else None,
            float(r.sulphur_dioxide) if pd.notna(r.sulphur_dioxide) else None,
            float(r.ozone) if pd.notna(r.ozone) else None,
            float(r.temperature_2m) if pd.notna(r.temperature_2m) else None,
            float(r.relative_humidity_2m) if pd.notna(r.relative_humidity_2m) else None,
            float(r.precipitation) if pd.notna(r.precipitation) else None,
            float(r.wind_speed_10m) if pd.notna(r.wind_speed_10m) else None,
            float(r.wind_direction_10m) if pd.notna(r.wind_direction_10m) else None,
            float(r.surface_pressure) if pd.notna(r.surface_pressure) else None,
            float(r.cloud_cover) if pd.notna(r.cloud_cover) else None,
        ))

    with get_conn() as conn, conn.cursor() as cur:
        _ensure_dim_waktu(cur, df["tanggal"].tolist())
        cur.executemany(
            """
            INSERT INTO fact_observasi_harian (
                wilayah_id, waktu_id, kategori_id, pm2_5, pm10,
                carbon_monoxide, nitrogen_dioxide, sulphur_dioxide, ozone,
                temperature_2m, relative_humidity_2m, precipitation,
                wind_speed_10m, wind_direction_10m, surface_pressure, cloud_cover, sumber_data
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'open-meteo-daily')
            ON CONFLICT (wilayah_id, waktu_id) DO UPDATE SET
                kategori_id = EXCLUDED.kategori_id,
                pm2_5 = EXCLUDED.pm2_5,
                pm10 = EXCLUDED.pm10,
                carbon_monoxide = EXCLUDED.carbon_monoxide,
                nitrogen_dioxide = EXCLUDED.nitrogen_dioxide,
                sulphur_dioxide = EXCLUDED.sulphur_dioxide,
                ozone = EXCLUDED.ozone,
                temperature_2m = COALESCE(EXCLUDED.temperature_2m, fact_observasi_harian.temperature_2m),
                relative_humidity_2m = COALESCE(EXCLUDED.relative_humidity_2m, fact_observasi_harian.relative_humidity_2m),
                precipitation = COALESCE(EXCLUDED.precipitation, fact_observasi_harian.precipitation),
                wind_speed_10m = COALESCE(EXCLUDED.wind_speed_10m, fact_observasi_harian.wind_speed_10m),
                wind_direction_10m = COALESCE(EXCLUDED.wind_direction_10m, fact_observasi_harian.wind_direction_10m),
                surface_pressure = COALESCE(EXCLUDED.surface_pressure, fact_observasi_harian.surface_pressure),
                cloud_cover = COALESCE(EXCLUDED.cloud_cover, fact_observasi_harian.cloud_cover),
                ingested_at = NOW()
            """,
            rows,
        )
        conn.commit()
    return len(rows)


def run_inference(input_date: date | None = None, days_back: int = 1) -> dict[str, Any]:
    with get_conn() as conn, conn.cursor() as cur:
        if input_date is None:
            cur.execute(
                """
                SELECT MAX(t.tanggal) AS max_tgl
                FROM fact_observasi_harian o
                JOIN dim_waktu t ON o.waktu_id = t.waktu_id
                """
            )
            input_date = cur.fetchone()["max_tgl"]

        eval_start = input_date - timedelta(days=max(days_back - 1, 0))
        hist_start = eval_start - timedelta(days=20)
        cur.execute(
            """
            SELECT
                w.wilayah_id, w.latitude, w.longitude, w.elevasi_m, w.luas_km2, w.penduduk,
                t.tanggal, o.pm2_5, o.pm10, o.carbon_monoxide,
                o.nitrogen_dioxide, o.sulphur_dioxide, o.ozone
            FROM fact_observasi_harian o
            JOIN dim_wilayah w ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            WHERE t.tanggal BETWEEN %s AND %s
            ORDER BY w.wilayah_id, t.tanggal
            """,
            (hist_start, input_date),
        )
        df = pd.DataFrame(cur.fetchall())
        if df.empty:
            return {"input_date": str(input_date), "predictions_saved": 0}

        cur.execute("SELECT jenis_model, horizon_hari, model_id FROM dim_model WHERE is_active = TRUE")
        model_map = {(r["jenis_model"], r["horizon_hari"]): r["model_id"] for r in cur.fetchall()}

    df["tanggal"] = pd.to_datetime(df["tanggal"])
    g = df.groupby("wilayah_id")["pm2_5"]
    for lag in (1, 2, 3, 7, 14):
        df[f"pm2_5_lag_{lag}"] = g.shift(lag)
    for w in (3, 7, 14):
        df[f"pm2_5_rolling_{w}"] = g.rolling(w).mean().reset_index(level=0, drop=True)

    df["tahun"] = df["tanggal"].dt.year
    df["bulan"] = df["tanggal"].dt.month
    df["hari_dalam_minggu"] = df["tanggal"].dt.dayofweek
    df["hari_dalam_tahun"] = df["tanggal"].dt.dayofyear
    df["akhir_pekan"] = (df["hari_dalam_minggu"] >= 5).astype(int)

    snap = df[df["tanggal"].dt.date >= eval_start].dropna(subset=FITUR).copy()
    if snap.empty:
        return {"input_date": str(input_date), "predictions_saved": 0}

    X = snap[FITUR]
    models = load_models()
    wil_ids = snap["wilayah_id"].astype(int).tolist()
    in_dates = snap["tanggal"].dt.date.tolist()
    needed_dates: set[date] = set(in_dates)

    pred_rows = []
    for h in (1, 2):
        pm_arr = np.clip(models[f"reg_{h}"].predict(X), 0, None)
        cls_arr = models[f"cls_{h}"].predict(X)
        prob_arr = models[f"cls_{h}"].predict_proba(X)
        delta = timedelta(days=h)
        m_reg_id = model_map.get(("regresi", h))
        m_cls_id = model_map.get(("klasifikasi", h))

        for i, (wil_id, d_in) in enumerate(zip(wil_ids, in_dates)):
            tgt_date = d_in + delta
            needed_dates.add(tgt_date)
            pm_val = float(pm_arr[i])
            p = prob_arr[i]
            pred_rows.append((
                wil_id,
                int(d_in.strftime("%Y%m%d")),
                int(tgt_date.strftime("%Y%m%d")),
                h, m_reg_id, m_cls_id,
                kategori_bmkg(pm_val), pm_val, int(cls_arr[i]),
                json.dumps({"baik": round(float(p[0]), 4), "sedang": round(float(p[1]), 4), "tidak_sehat": round(float(p[2]), 4)}),
            ))

    with get_conn() as conn, conn.cursor() as cur:
        _ensure_dim_waktu(cur, list(needed_dates))
        cur.executemany(
            """
            INSERT INTO fact_prediksi_pm25 (
                wilayah_id, waktu_input_id, waktu_target_id, horizon_hari,
                model_reg_id, model_cls_id, kategori_pred_id, pm25_prediksi,
                kategori_cls_id, proba_json
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)
            ON CONFLICT (wilayah_id, waktu_target_id, horizon_hari) DO UPDATE SET
                waktu_input_id = EXCLUDED.waktu_input_id,
                kategori_pred_id = EXCLUDED.kategori_pred_id,
                pm25_prediksi = EXCLUDED.pm25_prediksi,
                kategori_cls_id = EXCLUDED.kategori_cls_id,
                proba_json = EXCLUDED.proba_json,
                created_at = NOW()
            """,
            pred_rows,
        )
        # Backfill pm25_aktual untuk prediksi yang tanggal targetnya kini punya observasi
        cur.execute(
            """
            UPDATE fact_prediksi_pm25 p
            SET pm25_aktual = o.pm2_5,
                selisih_error = p.pm25_prediksi - o.pm2_5
            FROM fact_observasi_harian o
            WHERE p.wilayah_id = o.wilayah_id
              AND p.waktu_target_id = o.waktu_id
              AND (p.pm25_aktual IS NULL OR p.pm25_aktual <> o.pm2_5)
            """
        )
        conn.commit()

    return {"input_date": str(input_date), "predictions_saved": len(pred_rows)}


def run_daily_pipeline(days_back: int = 16, skip_scrape: bool = False) -> dict[str, Any]:
    now_wib = datetime.now(WIB).date()
    obs_count = 0
    if not skip_scrape:
        start_d = now_wib - timedelta(days=days_back)
        df_raw = scrape_open_meteo(start_d, now_wib)
        obs_count = upsert_observasi(df_raw)
    inf_res = run_inference(days_back=1 if skip_scrape else days_back)
    return {
        "ran_at": datetime.now(WIB).isoformat(),
        "observasi_upserted": obs_count,
        **inf_res,
    }


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))
