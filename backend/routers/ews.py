import json
from functools import lru_cache

from fastapi import APIRouter, HTTPException, Query

from backend.db import ROOT_DIR, get_conn
from backend.schemas import (
    EwsRow,
    EwsSummaryOut,
    KategoriItem,
    ModelInfo,
    OverviewOut,
    TrendPoint,
    WilayahDetailOut,
)

router = APIRouter(prefix="/api", tags=["ews"])


def _distribusi(items: list[dict], key: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    for r in items:
        v = r.get(key)
        if v:
            counts[v] = counts.get(v, 0) + 1
    return counts


def _fetch_latest_ews_rows(cur, provinsi: str | None = None) -> tuple[dict, list[dict]]:
    cur.execute(
        """
        SELECT o.waktu_id AS obs_id, t.tanggal AS tanggal_observasi
        FROM fact_observasi_harian o
        JOIN dim_waktu t ON o.waktu_id = t.waktu_id
        ORDER BY o.waktu_id DESC
        LIMIT 1
        """
    )
    latest = cur.fetchone()
    if not latest:
        raise HTTPException(status_code=404, detail="Belum ada data observasi di database.")

    obs_id = latest["obs_id"]
    params: list = [obs_id, obs_id, obs_id]
    prov_filter = ""
    if provinsi and provinsi != "Semua":
        prov_filter = "AND w.provinsi = %s"
        params.append(provinsi)

    cur.execute(
        f"""
        SELECT
            w.kode_kabkota, w.nama_kabkota, w.provinsi, w.tipe,
            w.latitude, w.longitude, w.penduduk, w.zona_klaster,
            o.pm2_5 AS pm25_hari_ini,
            ko.nama_kategori AS kategori_hari_ini,
            ko.warna_hex AS warna_hari_ini,
            o.wind_speed_10m,
            p1.pm25_prediksi AS pm25_h1,
            kp1.nama_kategori AS kategori_h1,
            kp1.warna_hex AS warna_h1,
            kp1.rekomendasi_kesehatan AS rekomendasi_h1,
            kc1.nama_kategori AS kategori_cls_h1,
            p1.proba_json AS proba_h1,
            t1.tanggal AS tanggal_h1,
            p2.pm25_prediksi AS pm25_h2,
            kp2.nama_kategori AS kategori_h2,
            kp2.warna_hex AS warna_h2,
            kp2.rekomendasi_kesehatan AS rekomendasi_h2,
            kc2.nama_kategori AS kategori_cls_h2,
            p2.proba_json AS proba_h2,
            t2.tanggal AS tanggal_h2
        FROM dim_wilayah w
        JOIN fact_observasi_harian o
            ON o.wilayah_id = w.wilayah_id AND o.waktu_id = %s
        JOIN dim_kategori_bmkg ko
            ON o.kategori_id = ko.kategori_id
        LEFT JOIN fact_prediksi_pm25 p1
            ON p1.wilayah_id = w.wilayah_id AND p1.waktu_input_id = %s AND p1.horizon_hari = 1
        LEFT JOIN dim_kategori_bmkg kp1 ON p1.kategori_pred_id = kp1.kategori_id
        LEFT JOIN dim_kategori_bmkg kc1 ON p1.kategori_cls_id = kc1.kategori_id
        LEFT JOIN dim_waktu t1 ON p1.waktu_target_id = t1.waktu_id
        LEFT JOIN fact_prediksi_pm25 p2
            ON p2.wilayah_id = w.wilayah_id AND p2.waktu_input_id = %s AND p2.horizon_hari = 2
        LEFT JOIN dim_kategori_bmkg kp2 ON p2.kategori_pred_id = kp2.kategori_id
        LEFT JOIN dim_kategori_bmkg kc2 ON p2.kategori_cls_id = kc2.kategori_id
        LEFT JOIN dim_waktu t2 ON p2.waktu_target_id = t2.waktu_id
        WHERE 1=1 {prov_filter}
        ORDER BY COALESCE(p1.pm25_prediksi, o.pm2_5) DESC, w.nama_kabkota ASC
        """,
        params,
    )
    rows = cur.fetchall()
    meta = {
        "tanggal_observasi": latest["tanggal_observasi"],
        "tanggal_h1": rows[0]["tanggal_h1"] if rows else None,
        "tanggal_h2": rows[0]["tanggal_h2"] if rows else None,
    }
    return meta, rows


@router.get("/overview", response_model=OverviewOut)
def get_overview():
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT COUNT(*) AS total_wilayah, COALESCE(SUM(penduduk), 0) AS total_penduduk
            FROM dim_wilayah
            """
        )
        wil_stat = cur.fetchone()

        cur.execute(
            """
            SELECT
                MIN(t.tanggal) AS tanggal_awal,
                MAX(t.tanggal) AS tanggal_akhir,
                COUNT(DISTINCT o.waktu_id) AS total_hari,
                COUNT(*) AS total_observasi
            FROM fact_observasi_harian o
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            """
        )
        obs_stat = cur.fetchone()

        cur.execute("SELECT * FROM dim_kategori_bmkg ORDER BY kategori_id")
        kategori = [KategoriItem(**r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT model_id, nama_model, jenis_model, horizon_hari, versi, metrics_json
            FROM dim_model
            WHERE is_active = TRUE
            ORDER BY jenis_model, horizon_hari
            """
        )
        models = [ModelInfo(**r) for r in cur.fetchall()]

        meta, rows = _fetch_latest_ews_rows(cur)

    ews_items = [EwsRow(**r) for r in rows]
    return OverviewOut(
        total_wilayah=wil_stat["total_wilayah"],
        total_penduduk=wil_stat["total_penduduk"],
        tanggal_awal=obs_stat["tanggal_awal"],
        tanggal_akhir=obs_stat["tanggal_akhir"],
        tanggal_h1=meta["tanggal_h1"],
        tanggal_h2=meta["tanggal_h2"],
        total_hari=obs_stat["total_hari"],
        total_observasi=obs_stat["total_observasi"],
        distribusi_hari_ini=_distribusi(rows, "kategori_hari_ini"),
        distribusi_h1=_distribusi(rows, "kategori_h1"),
        distribusi_h2=_distribusi(rows, "kategori_h2"),
        top_h1=ews_items[:4],
        kategori_bmkg=kategori,
        models=models,
    )


@router.get("/ews", response_model=EwsSummaryOut)
def get_ews(
    provinsi: str | None = Query(default=None),
    horizon: int = Query(default=1, ge=1, le=2),
):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT DISTINCT provinsi FROM dim_wilayah ORDER BY provinsi")
        provinsi_list = [r["provinsi"] for r in cur.fetchall()]
        meta, rows = _fetch_latest_ews_rows(cur, provinsi=provinsi)

    sort_key = "pm25_h1" if horizon == 1 else "pm25_h2"
    rows.sort(key=lambda r: (r.get(sort_key) is not None, r.get(sort_key) or 0.0), reverse=True)

    return EwsSummaryOut(
        tanggal_observasi=meta["tanggal_observasi"],
        tanggal_h1=meta["tanggal_h1"],
        tanggal_h2=meta["tanggal_h2"],
        provinsi_list=provinsi_list,
        distribusi_hari_ini=_distribusi(rows, "kategori_hari_ini"),
        distribusi_h1=_distribusi(rows, "kategori_h1"),
        distribusi_h2=_distribusi(rows, "kategori_h2"),
        items=[EwsRow(**r) for r in rows],
    )


@router.get("/ews/{kode_kabkota}", response_model=WilayahDetailOut)
def get_ews_detail(kode_kabkota: str):
    with get_conn() as conn, conn.cursor() as cur:
        meta, rows = _fetch_latest_ews_rows(cur)
        match = next((r for r in rows if r["kode_kabkota"] == kode_kabkota), None)
        if not match:
            raise HTTPException(status_code=404, detail=f"Wilayah {kode_kabkota} tidak ditemukan.")

        cur.execute(
            """
            SELECT
                t.tanggal,
                o.pm2_5 AS pm25_aktual,
                ko.nama_kategori AS kategori_aktual,
                p1.pm25_prediksi AS pm25_pred_h1,
                p2.pm25_prediksi AS pm25_pred_h2
            FROM dim_wilayah w
            JOIN fact_observasi_harian o ON o.wilayah_id = w.wilayah_id
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            JOIN dim_kategori_bmkg ko ON o.kategori_id = ko.kategori_id
            LEFT JOIN fact_prediksi_pm25 p1
                ON p1.wilayah_id = w.wilayah_id AND p1.waktu_target_id = o.waktu_id AND p1.horizon_hari = 1
            LEFT JOIN fact_prediksi_pm25 p2
                ON p2.wilayah_id = w.wilayah_id AND p2.waktu_target_id = o.waktu_id AND p2.horizon_hari = 2
            WHERE w.kode_kabkota = %s
            ORDER BY t.tanggal DESC
            LIMIT 30
            """,
            (kode_kabkota,),
        )
        hist = list(reversed(cur.fetchall()))

    # Moving average 7 hari untuk melengkapi grafik line aktual
    aktual_vals = [h["pm25_aktual"] for h in hist]
    for idx, h in enumerate(hist):
        if h["pm25_aktual"] is not None:
            h["pm25_aktual"] = round(float(h["pm25_aktual"]), 2)
        if h["pm25_pred_h1"] is not None:
            h["pm25_pred_h1"] = round(float(h["pm25_pred_h1"]), 2)
        if h["pm25_pred_h2"] is not None:
            h["pm25_pred_h2"] = round(float(h["pm25_pred_h2"]), 2)
        if idx >= 6 and all(v is not None for v in aktual_vals[idx - 6:idx + 1]):
            h["pm25_ma7"] = round(sum(aktual_vals[idx - 6:idx + 1]) / 7, 2)

    return WilayahDetailOut(
        ringkasan=EwsRow(**match),
        tanggal_observasi=meta["tanggal_observasi"],
        tanggal_h1=meta["tanggal_h1"],
        tanggal_h2=meta["tanggal_h2"],
        batas_waspada=15.5,
        batas_bahaya=55.4,
        riwayat_harian=[TrendPoint(**h) for h in hist],
    )


@lru_cache(maxsize=1)
def _load_geojson() -> dict:
    path = ROOT_DIR / "data/referensi/batas_kabkota_jawa.geojson"
    with open(path, encoding="utf-8") as f:
        return json.load(f)


@router.get("/geojson")
def get_geojson():
    return _load_geojson()
