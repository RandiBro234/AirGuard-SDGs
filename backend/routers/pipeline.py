from fastapi import APIRouter, Query

from backend.db import get_conn
from backend.pipeline import run_daily_pipeline
from backend.telegram_bot import broadcast_daily_notifications

router = APIRouter(prefix="/api", tags=["pipeline-telegram"])


@router.post("/pipeline/run")
def trigger_pipeline(
    days_back: int = Query(default=16, ge=1, le=90),
    skip_scrape: bool = Query(default=False),
    send_telegram: bool = Query(default=True),
):
    result = run_daily_pipeline(days_back=days_back, skip_scrape=skip_scrape)
    if send_telegram:
        result["telegram"] = broadcast_daily_notifications()
    return result


@router.get("/telegram/logs")
def get_telegram_logs(limit: int = Query(default=20, ge=1, le=100)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                n.notif_id, t.tanggal, n.tipe_pesan,
                n.jumlah_wilayah_alert, n.daftar_wilayah_json,
                n.status_kirim, n.error_msg, n.sent_at
            FROM fact_notifikasi_telegram n
            JOIN dim_waktu t ON n.waktu_id = t.waktu_id
            ORDER BY n.sent_at DESC
            LIMIT %s
            """,
            (limit,),
        )
        logs = cur.fetchall()
        cur.execute("SELECT COUNT(*) AS total FROM dim_telegram_subscriber WHERE is_active = TRUE")
        active_subs = cur.fetchone()["total"]
    return {"active_subscribers": active_subs, "logs": logs}
