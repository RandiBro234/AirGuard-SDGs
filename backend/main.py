import os
import threading
import time
from contextlib import asynccontextmanager
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from backend.db import get_conn
from backend.pipeline import run_daily_pipeline
from backend.routers.analytics_router import router as analytics_router
from backend.routers.chat import router as chat_router
from backend.routers.ews import router as ews_router
from backend.routers.pipeline import router as pipeline_router
from backend.schemas import HealthOut
from backend.telegram_bot import broadcast_daily_notifications, start_telegram_polling

WIB = ZoneInfo("Asia/Jakarta")


def _already_broadcast_today(today: date) -> bool:
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT 1 FROM fact_notifikasi_telegram
            WHERE (sent_at AT TIME ZONE 'Asia/Jakarta')::date = %s
            LIMIT 1
            """,
            (today,),
        )
        return cur.fetchone() is not None


def _scheduler_due(
    now: datetime,
    last_run_date: date | None,
    last_attempt: datetime | None,
    retry_seconds: int = 1800,
) -> bool:
    if now.hour < 6 or last_run_date == now.date():
        return False
    return last_attempt is None or (now - last_attempt).total_seconds() >= retry_seconds


def _daily_scheduler_loop(stop_event: threading.Event):
    last_run_date: date | None = None
    last_attempt: datetime | None = None
    while not stop_event.is_set():
        now = datetime.now(WIB)
        if _scheduler_due(now, last_run_date, last_attempt):
            last_attempt = now
            try:
                if not _already_broadcast_today(now.date()):
                    run_daily_pipeline()
                    broadcast_daily_notifications()
                last_run_date = now.date()
            except Exception as exc:
                print(f"[scheduler] pipeline error: {exc}")
        stop_event.wait(30)


def _preload_rag_model() -> None:
    try:
        from backend.rag import warmup

        warmup()
    except Exception as exc:
        print(f"[warmup] model embedding gagal dimuat: {exc}")


def _bootstrap_db() -> None:
    try:
        from backend.bootstrap import ensure_db_ready

        ensure_db_ready()
    except Exception as exc:
        print(f"[bootstrap] gagal inisialisasi DB: {exc}")


def _bootstrap_then_scheduler(stop_event: threading.Event) -> None:
    # Dijalankan di background: port HTTP harus bind cepat (Render scan 5 dtk),
    # seed DB baru (~1 menit) tidak boleh menahan uvicorn listen.
    _bootstrap_db()
    _daily_scheduler_loop(stop_event)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event = threading.Event()
    sched = threading.Thread(
        target=_bootstrap_then_scheduler, args=(stop_event,), name="boot-sched", daemon=True
    )
    sched.start()
    threading.Thread(target=_preload_rag_model, name="rag-warmup", daemon=True).start()
    tg_stop = start_telegram_polling()
    try:
        yield
    finally:
        stop_event.set()
        if tg_stop:
            tg_stop.set()


app = FastAPI(
    title="AirGuard SDGs API",
    version="2.0.0",
    description="API Peringatan Dini PM2.5 Pulau Jawa (119 Kab/Kota, H+1 & H+2).",
    lifespan=lifespan,
)

def _allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ews_router)
app.include_router(pipeline_router)
app.include_router(analytics_router)
app.include_router(chat_router)


@app.get("/api/health", response_model=HealthOut, tags=["health"])
def health():
    try:
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute("SELECT 1")
            cur.fetchone()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}") from exc
    return HealthOut(status="ok", database="connected")
