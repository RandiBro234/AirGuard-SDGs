"""Self-check pipeline (fungsi murni) + scheduler idempoten + handler/broadcast Telegram.

Tanpa DB dan tanpa jaringan: koneksi & pengiriman di-stub.
Jalankan: python -m backend.test_pipeline_scheduler_selfcheck
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import backend.main as main_mod
import backend.telegram_bot as tg
from backend.pipeline import (
    _ensure_dim_waktu,
    _hourly_to_daily,
    haversine_km,
    kategori_bmkg,
    musim_dari_bulan,
)

WIB = ZoneInfo("Asia/Jakarta")


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn
        self._result = None
        self._rows = None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.conn.executed.append((" ".join(sql.split()), params))

    def executemany(self, sql, rows):
        self.conn.executed.append((" ".join(sql.split()), list(rows)))

    def fetchone(self):
        return self.conn.fetchone_queue.pop(0) if self.conn.fetchone_queue else None

    def fetchall(self):
        return self.conn.fetchall_queue.pop(0) if self.conn.fetchall_queue else []


class FakeConn:
    def __init__(self, fetchone_queue=None, fetchall_queue=None):
        self.fetchone_queue = list(fetchone_queue or [])
        self.fetchall_queue = list(fetchall_queue or [])
        self.executed = []
        self.commits = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        self.commits += 1


def test_pipeline_pure() -> None:
    assert [kategori_bmkg(v) for v in (0, 15.5, 15.6, 55.4, 55.5, 150.4, 150.5, 250.4, 250.5)] == [0, 0, 1, 1, 2, 2, 3, 3, 4]
    assert musim_dari_bulan(12) == "Hujan"
    assert musim_dari_bulan(4) == "Pancaroba"
    assert musim_dari_bulan(7) == "Kemarau"
    assert abs(haversine_km(0, 0, 0, 1) - 111.19) < 0.2
    assert haversine_km(-7.1, 110.4, -7.1, 110.4) == 0

    payload = {
        "hourly": {
            "time": ["2026-12-20T00:00", "2026-12-20T01:00", "2026-12-21T00:00"],
            "pm2_5": [10.0, 20.0, 30.0],
            "precipitation": [1.0, 2.0, 4.0],
        }
    }
    daily = _hourly_to_daily(payload, sum_cols={"precipitation"})
    assert len(daily) == 2
    row0 = daily.iloc[0]
    assert abs(row0["pm2_5"] - 15.0) < 1e-9
    assert abs(row0["precipitation"] - 3.0) < 1e-9
    assert _hourly_to_daily({"hourly": {}}).empty

    conn = FakeConn()
    _ensure_dim_waktu(FakeCursor(conn), [date(2026, 12, 21), date(2026, 12, 20), date(2026, 12, 20)])
    sql, rows = conn.executed[0]
    assert "ON CONFLICT (waktu_id) DO NOTHING" in sql
    assert [r[0] for r in rows] == [20261220, 20261221]
    assert rows[0][8] is True and rows[1][8] is False  # 20 Des 2026 = Minggu, 21 Des = Senin
    assert rows[1][9] == "Hujan"


def test_scheduler_due() -> None:
    day = date(2026, 12, 22)
    before = datetime(2026, 12, 22, 5, 59, tzinfo=WIB)
    after = datetime(2026, 12, 22, 6, 0, tzinfo=WIB)
    assert not main_mod._scheduler_due(before, None, None)
    assert main_mod._scheduler_due(after, None, None)
    assert not main_mod._scheduler_due(after, day, None)
    t0 = datetime(2026, 12, 22, 6, 0, tzinfo=WIB)
    assert not main_mod._scheduler_due(t0 + timedelta(minutes=29), None, t0)
    assert main_mod._scheduler_due(t0 + timedelta(minutes=30), None, t0)
    assert main_mod._scheduler_due(t0 + timedelta(days=1), day, t0 + timedelta(minutes=30))

    conn = FakeConn(fetchone_queue=[{"?column?": 1}])
    orig = main_mod.get_conn
    main_mod.get_conn = lambda: conn
    try:
        assert main_mod._already_broadcast_today(day) is True
    finally:
        main_mod.get_conn = orig
    conn2 = FakeConn(fetchone_queue=[None])
    main_mod.get_conn = lambda: conn2
    try:
        assert main_mod._already_broadcast_today(day) is False
    finally:
        main_mod.get_conn = orig


def test_broadcast_idempotent() -> None:
    sent: list[tuple] = []
    orig = (tg.get_conn, tg._build_java_summary, tg._wilayah_report_text, tg._send_message, tg.ADMIN_CHAT_ID)
    tg._build_java_summary = lambda: (20261222, "<b>Ringkasan</b>", ["Kudus", "Demak"])
    tg._wilayah_report_text = lambda wid: (f"laporan-{wid}", False, "X")
    tg._send_message = lambda chat_id, text, reply_markup=None: (sent.append((chat_id, text)) or (True, None))
    tg.ADMIN_CHAT_ID = "999"
    try:
        # sudah sukses hari ini -> skip, tidak kirim apa pun, tidak insert
        conn_skip = FakeConn(fetchone_queue=[{"status_kirim": "sukses"}])
        tg.get_conn = lambda: conn_skip
        res = tg.broadcast_daily_notifications()
        assert res["skipped"] is True and res["tipe_pesan"] == "alert" and sent == []
        assert len(conn_skip.executed) == 1 and conn_skip.commits == 0

        # belum ada -> kirim ke subscriber + admin, insert ON CONFLICT
        conn = FakeConn(
            fetchone_queue=[None],
            fetchall_queue=[[{"chat_id": 11, "wilayah_id": 1}, {"chat_id": 22, "wilayah_id": 2}]],
        )
        tg.get_conn = lambda: conn
        res = tg.broadcast_daily_notifications()
        assert res["status_kirim"] == "sukses" and res["tipe_pesan"] == "alert"
        assert res["subscriber_terkirim"] == 2 and res["subscriber_gagal"] == 0 and res["error"] is None
        assert sent[0] == (11, "laporan-1") and sent[1] == (22, "laporan-2") and sent[2] == ("999", "<b>Ringkasan</b>")
        assert conn.commits == 1
        insert_sql, insert_params = conn.executed[-1]
        assert "ON CONFLICT (waktu_id, tipe_pesan) DO UPDATE" in insert_sql
        assert insert_params[0] == 20261222 and insert_params[1] == "alert" and insert_params[4] == "sukses"

        # gagal sebagian -> status tetap sukses, error tercatat
        sent.clear()
        conn2 = FakeConn(
            fetchone_queue=[None],
            fetchall_queue=[[{"chat_id": 11, "wilayah_id": 1}]],
        )
        tg.get_conn = lambda: conn2
        tg._send_message = lambda chat_id, text, reply_markup=None: (
            (sent.append((chat_id, text)) or (True, None)) if chat_id == 11 else (False, "chat not found")
        )
        res = tg.broadcast_daily_notifications()
        assert res["status_kirim"] == "sukses" and res["error"] == "chat not found"
        assert conn2.executed[-1][1][4] == "sukses"

        # semua gagal (tanpa admin) -> status gagal
        sent.clear()
        conn3 = FakeConn(
            fetchone_queue=[None],
            fetchall_queue=[[{"chat_id": 11, "wilayah_id": 1}]],
        )
        tg.get_conn = lambda: conn3
        tg.ADMIN_CHAT_ID = ""
        tg._send_message = lambda chat_id, text, reply_markup=None: (False, "Forbidden")
        res = tg.broadcast_daily_notifications()
        assert res["status_kirim"] == "gagal"
        assert res["error"] == "Semua subscriber gagal (1): Forbidden"
        assert conn3.executed[-1][1][4] == "gagal"
    finally:
        tg.get_conn, tg._build_java_summary, tg._wilayah_report_text, tg._send_message, tg.ADMIN_CHAT_ID = orig


def test_handle_update() -> None:
    sent: list[tuple] = []
    orig = (tg.get_conn, tg._send_message, tg._nearest_wilayah, tg._wilayah_report_text)
    tg._send_message = lambda chat_id, text, reply_markup=None: (sent.append((chat_id, text, reply_markup)) or (True, None))
    tg._nearest_wilayah = lambda lat, lon: {"wilayah_id": 7, "nama_kabkota": "Kabupaten Kudus", "jarak_km": 1.2}
    tg._wilayah_report_text = lambda wid: ("<b>Laporan</b>", True, "Kabupaten Kudus")
    try:
        # update tanpa chat -> abaikan
        tg._handle_update({"message": {"text": "/start"}})
        assert sent == []

        # /start -> keyboard minta lokasi
        conn = FakeConn()
        tg.get_conn = lambda: conn
        tg._handle_update({"message": {"chat": {"id": 5}, "text": "/start"}})
        assert len(sent) == 1 and sent[0][0] == 5 and "request_location" in str(sent[0][2])

        # lokasi -> simpan subscriber + kirim laporan
        sent.clear()
        conn_loc = FakeConn()
        tg.get_conn = lambda: conn_loc
        tg._handle_update({"message": {"chat": {"id": 5, "username": "u", "first_name": "F"}, "location": {"latitude": -6.8, "longitude": 110.8}}})
        assert len(sent) == 1 and "Kabupaten Kudus" in sent[0][1] and "Laporan" in sent[0][1]
        loc_sql, loc_params = conn_loc.executed[0]
        assert "ON CONFLICT (chat_id) DO UPDATE" in loc_sql and loc_params[0] == 5 and loc_params[3] == 7
        assert conn_loc.commits == 1

        # /cek belum terdaftar
        sent.clear()
        tg.get_conn = lambda: FakeConn(fetchone_queue=[None])
        tg._handle_update({"message": {"chat": {"id": 6}, "text": "/cek"}})
        assert len(sent) == 1 and "belum terdaftar" in sent[0][1]

        # /cek terdaftar -> laporan wilayah
        sent.clear()
        tg.get_conn = lambda: FakeConn(fetchone_queue=[{"wilayah_id": 7}])
        tg._handle_update({"message": {"chat": {"id": 6}, "text": "/cek"}})
        assert len(sent) == 1 and sent[0][1] == "<b>Laporan</b>"

        # /berhenti -> update is_active FALSE
        sent.clear()
        conn_off = FakeConn()
        tg.get_conn = lambda: conn_off
        tg._handle_update({"message": {"chat": {"id": 6}, "text": "/berhenti"}})
        assert "SET is_active = FALSE" in conn_off.executed[0][0] and conn_off.commits == 1
        assert "dinonaktifkan" in sent[0][1]

        # /help -> daftar perintah
        sent.clear()
        tg.get_conn = lambda: FakeConn()
        tg._handle_update({"message": {"chat": {"id": 6}, "text": "/help"}})
        assert len(sent) == 1 and "/cek" in sent[0][1] and "/berhenti" in sent[0][1]
    finally:
        tg.get_conn, tg._send_message, tg._nearest_wilayah, tg._wilayah_report_text = orig


def main() -> None:
    test_pipeline_pure()
    test_scheduler_due()
    test_broadcast_idempotent()
    test_handle_update()
    print("pipeline + scheduler + telegram selfcheck OK")


if __name__ == "__main__":
    main()
