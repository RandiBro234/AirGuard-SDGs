"""Bootstrap DB otomatis saat startup (Render/VPS baru): schema + seed bila kosong."""

from pathlib import Path

from backend.db import ROOT_DIR, get_conn


def ensure_db_ready() -> None:
    schema_path = ROOT_DIR / "db" / "schema.sql"
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT to_regclass('public.dim_wilayah') AS t")
        if cur.fetchone()["t"] is None:
            cur.execute(schema_path.read_text(encoding="utf-8"))
            conn.commit()
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) AS n FROM dim_wilayah")
        empty = cur.fetchone()["n"] == 0
    if not empty:
        return
    from db import seed

    seed.main()
