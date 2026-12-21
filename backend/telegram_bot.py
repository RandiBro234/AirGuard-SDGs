import html
import json
import os
import threading
import time
from typing import Any

import httpx

from backend.db import get_conn
from backend.pipeline import haversine_km

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
ADMIN_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "").strip()
API_BASE = f"https://api.telegram.org/bot{BOT_TOKEN}" if BOT_TOKEN else ""


def _send_message(chat_id: int | str, text: str, reply_markup: dict | None = None) -> tuple[bool, str | None]:
    if not BOT_TOKEN:
        return False, "TELEGRAM_BOT_TOKEN belum diset di .env"
    payload: dict[str, Any] = {"chat_id": chat_id, "text": text, "parse_mode": "HTML"}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    try:
        with httpx.Client(timeout=15.0) as client:
            r = client.post(f"{API_BASE}/sendMessage", json=payload)
        if r.status_code == 200 and r.json().get("ok"):
            return True, None
        return False, r.text[:300]
    except Exception as exc:
        return False, str(exc)[:300]


def _nearest_wilayah(lat: float, lon: float) -> dict:
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT wilayah_id, kode_kabkota, nama_kabkota, provinsi, latitude, longitude FROM dim_wilayah")
        rows = cur.fetchall()
    best = min(rows, key=lambda r: haversine_km(lat, lon, r["latitude"], r["longitude"]))
    best["jarak_km"] = round(haversine_km(lat, lon, best["latitude"], best["longitude"]), 1)
    return best


def _wilayah_report_text(wilayah_id: int) -> tuple[str, bool, str]:
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT o.waktu_id, t.tanggal
            FROM fact_observasi_harian o
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            ORDER BY o.waktu_id DESC LIMIT 1
            """
        )
        latest = cur.fetchone()
        if not latest:
            return "Data observasi belum tersedia.", False, ""
        obs_id = latest["waktu_id"]

        cur.execute(
            """
            SELECT
                w.nama_kabkota, w.provinsi,
                o.pm2_5 AS pm_now, ko.nama_kategori AS kat_now, ko.rekomendasi_kesehatan AS rek_now,
                p1.pm25_prediksi AS pm_h1, kp1.nama_kategori AS kat_h1, kp1.rekomendasi_kesehatan AS rek_h1,
                p2.pm25_prediksi AS pm_h2, kp2.nama_kategori AS kat_h2, kp2.rekomendasi_kesehatan AS rek_h2
            FROM dim_wilayah w
            JOIN fact_observasi_harian o ON o.wilayah_id = w.wilayah_id AND o.waktu_id = %s
            JOIN dim_kategori_bmkg ko ON o.kategori_id = ko.kategori_id
            LEFT JOIN fact_prediksi_pm25 p1 ON p1.wilayah_id = w.wilayah_id AND p1.waktu_input_id = %s AND p1.horizon_hari = 1
            LEFT JOIN dim_kategori_bmkg kp1 ON p1.kategori_pred_id = kp1.kategori_id
            LEFT JOIN fact_prediksi_pm25 p2 ON p2.wilayah_id = w.wilayah_id AND p2.waktu_input_id = %s AND p2.horizon_hari = 2
            LEFT JOIN dim_kategori_bmkg kp2 ON p2.kategori_pred_id = kp2.kategori_id
            WHERE w.wilayah_id = %s
            """,
            (obs_id, obs_id, obs_id, wilayah_id),
        )
        r = cur.fetchone()

    if not r:
        return "Data wilayah belum tersedia.", False, ""

    is_alert = any(
        v is not None and v > 55.4
        for v in (r["pm_now"], r["pm_h1"], r["pm_h2"])
    )
    header = "<b>PERINGATAN DINI PM2.5 (TIDAK SEHAT)</b>" if is_alert else "<b>Laporan Harian AirGuard SDGs</b>"
    rek = html.escape(str(r["rek_h1"] if (r["pm_h1"] or 0) >= (r["pm_now"] or 0) else r["rek_now"] or ""))
    lines = [
        header,
        f"Wilayah: <b>{html.escape(str(r['nama_kabkota']))}</b> ({html.escape(str(r['provinsi']))})",
        f"Tanggal Data: {latest['tanggal']}",
        "",
        f"Hari Ini : <b>{r['pm_now']:.1f} ug/m3</b> ({html.escape(str(r['kat_now']))})",
        f"Besok H+1: <b>{r['pm_h1']:.1f} ug/m3</b> ({html.escape(str(r['kat_h1']))})" if r["pm_h1"] is not None else "Besok H+1: -",
        f"Lusa H+2 : <b>{r['pm_h2']:.1f} ug/m3</b> ({html.escape(str(r['kat_h2']))})" if r["pm_h2"] is not None else "Lusa H+2 : -",
        "",
        f"Anjuran: {rek}",
    ]
    return "\n".join(lines), is_alert, r["nama_kabkota"]


def _build_java_summary() -> tuple[int, str, list[str]]:
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT o.waktu_id, t.tanggal
            FROM fact_observasi_harian o
            JOIN dim_waktu t ON o.waktu_id = t.waktu_id
            ORDER BY o.waktu_id DESC LIMIT 1
            """
        )
        latest = cur.fetchone()
        obs_id = latest["waktu_id"]

        cur.execute(
            """
            SELECT
                w.nama_kabkota, o.pm2_5 AS pm_now,
                p1.pm25_prediksi AS pm_h1, kp1.nama_kategori AS kat_h1,
                p2.pm25_prediksi AS pm_h2
            FROM dim_wilayah w
            JOIN fact_observasi_harian o ON o.wilayah_id = w.wilayah_id AND o.waktu_id = %s
            LEFT JOIN fact_prediksi_pm25 p1 ON p1.wilayah_id = w.wilayah_id AND p1.waktu_input_id = %s AND p1.horizon_hari = 1
            LEFT JOIN dim_kategori_bmkg kp1 ON p1.kategori_pred_id = kp1.kategori_id
            LEFT JOIN fact_prediksi_pm25 p2 ON p2.wilayah_id = w.wilayah_id AND p2.waktu_input_id = %s AND p2.horizon_hari = 2
            ORDER BY COALESCE(p1.pm25_prediksi, o.pm2_5) DESC
            """,
            (obs_id, obs_id, obs_id),
        )
        rows = cur.fetchall()

    avg_now = sum(r["pm_now"] for r in rows) / max(len(rows), 1)
    alert_cities = [
        r["nama_kabkota"] for r in rows
        if any(v is not None and v > 55.4 for v in (r["pm_now"], r["pm_h1"], r["pm_h2"]))
    ]
    top5 = "\n".join(
        f"- {html.escape(r['nama_kabkota'])}: H+1 <b>{r['pm_h1']:.1f}</b> | H+2 <b>{r['pm_h2']:.1f} ug/m3</b>"
        for r in rows[:5] if r["pm_h1"] is not None and r["pm_h2"] is not None
    )
    msg = (
        f"<b>Ringkasan Harian AirGuard Jawa ({latest['tanggal']})</b>\n"
        f"Rata-rata PM2.5 hari ini: <b>{avg_now:.1f} ug/m3</b> (119 kab/kota)\n"
        f"Wilayah melewati ambang Tidak Sehat (&gt;55.4): <b>{len(alert_cities)}</b>\n\n"
        f"<b>Top 5 Prediksi Tertinggi:</b>\n{top5}"
    )
    return obs_id, msg, alert_cities


def _compose_error_msg(
    status: str,
    failed_subs: int,
    total_subs: int,
    first_sub_err: str | None,
    admin_err: str | None,
) -> str | None:
    parts: list[str] = []
    if failed_subs:
        first_err = first_sub_err or "pesan ditolak Telegram"
        if status == "sukses":
            parts.append(f"{failed_subs}/{total_subs} subscriber gagal: {first_err}")
        else:
            parts.append(f"Semua subscriber gagal ({total_subs}): {first_err}")
    if admin_err:
        parts.append(admin_err)
    return "; ".join(parts) if parts else None


def broadcast_daily_notifications() -> dict[str, Any]:
    obs_id, summary_msg, alert_cities = _build_java_summary()
    tipe = "alert" if alert_cities else "ringkasan"

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT status_kirim FROM fact_notifikasi_telegram WHERE waktu_id = %s AND tipe_pesan = %s",
            (obs_id, tipe),
        )
        existing = cur.fetchone()
        if existing and existing["status_kirim"] == "sukses":
            return {
                "status_kirim": "sukses",
                "tipe_pesan": tipe,
                "jumlah_wilayah_alert": len(alert_cities),
                "subscriber_terkirim": 0,
                "subscriber_gagal": 0,
                "error": None,
                "skipped": True,
            }

    sent_subs = 0
    failed_subs = 0

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT chat_id, wilayah_id FROM dim_telegram_subscriber WHERE is_active = TRUE")
        subs = cur.fetchall()

    sub_errors: list[str] = []
    for s in subs:
        txt, _, _ = _wilayah_report_text(s["wilayah_id"])
        ok, err = _send_message(s["chat_id"], txt)
        if ok:
            sent_subs += 1
        else:
            failed_subs += 1
            if err:
                sub_errors.append(err)

    admin_ok, admin_err = (True, None)
    if ADMIN_CHAT_ID:
        admin_ok, admin_err = _send_message(ADMIN_CHAT_ID, summary_msg)
    elif not subs:
        admin_ok, admin_err = False, "Belum ada subscriber GPS & TELEGRAM_CHAT_ID kosong"

    tipe = "alert" if alert_cities else "ringkasan"
    status = "sukses" if (sent_subs > 0 or (ADMIN_CHAT_ID and admin_ok)) else "gagal"

    error_msg = _compose_error_msg(
        status,
        failed_subs,
        len(subs),
        sub_errors[0] if sub_errors else None,
        admin_err,
    )

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO fact_notifikasi_telegram (
                waktu_id, tipe_pesan, jumlah_wilayah_alert, daftar_wilayah_json, status_kirim, error_msg
            ) VALUES (%s, %s, %s, %s::jsonb, %s, %s)
            ON CONFLICT (waktu_id, tipe_pesan) DO UPDATE SET
                jumlah_wilayah_alert = EXCLUDED.jumlah_wilayah_alert,
                daftar_wilayah_json = EXCLUDED.daftar_wilayah_json,
                status_kirim = EXCLUDED.status_kirim,
                error_msg = EXCLUDED.error_msg,
                sent_at = NOW()
            """,
            (obs_id, tipe, len(alert_cities), json.dumps(alert_cities[:25]), status, error_msg),
        )
        conn.commit()

    return {
        "status_kirim": status,
        "tipe_pesan": tipe,
        "jumlah_wilayah_alert": len(alert_cities),
        "subscriber_terkirim": sent_subs,
        "subscriber_gagal": failed_subs,
        "error": error_msg,
    }


def _handle_update(upd: dict):
    msg = upd.get("message") or {}
    chat = msg.get("chat") or {}
    chat_id = chat.get("id")
    if not chat_id:
        return

    text = (msg.get("text") or "").strip()
    loc = msg.get("location")

    if loc:
        wil = _nearest_wilayah(float(loc["latitude"]), float(loc["longitude"]))
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO dim_telegram_subscriber (chat_id, username, first_name, wilayah_id, latitude, longitude, is_active)
                VALUES (%s, %s, %s, %s, %s, %s, TRUE)
                ON CONFLICT (chat_id) DO UPDATE SET
                    username = EXCLUDED.username,
                    first_name = EXCLUDED.first_name,
                    wilayah_id = EXCLUDED.wilayah_id,
                    latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude,
                    is_active = TRUE,
                    updated_at = NOW()
                """,
                (chat_id, chat.get("username"), chat.get("first_name"), wil["wilayah_id"], loc["latitude"], loc["longitude"]),
            )
            conn.commit()

        report, _, _ = _wilayah_report_text(wil["wilayah_id"])
        _send_message(
            chat_id,
            f"Lokasi tersimpan: <b>{html.escape(str(wil['nama_kabkota']))}</b> (~{wil['jarak_km']} km).\nNotifikasi harian aktif pukul 06:00 WIB.\n\n{report}",
            reply_markup={"remove_keyboard": True},
        )
        return

    if text.startswith("/start"):
        _send_message(
            chat_id,
            "Selamat datang di <b>AirGuard SDGs EWS</b>.\nBagikan lokasi GPS agar sistem memantau kualitas udara kab/kota terdekat Anda:",
            reply_markup={
                "keyboard": [[{"text": "Kirim Lokasi Saya", "request_location": True}]],
                "resize_keyboard": True,
                "one_time_keyboard": True,
            },
        )
    elif text.startswith("/cek"):
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute("SELECT wilayah_id FROM dim_telegram_subscriber WHERE chat_id = %s", (chat_id,))
            row = cur.fetchone()
        if not row:
            _send_message(chat_id, "Lokasi belum terdaftar. Ketik /start lalu kirim lokasi GPS.")
        else:
            report, _, _ = _wilayah_report_text(row["wilayah_id"])
            _send_message(chat_id, report)
    elif text.startswith("/berhenti"):
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute("UPDATE dim_telegram_subscriber SET is_active = FALSE WHERE chat_id = %s", (chat_id,))
            conn.commit()
        _send_message(chat_id, "Notifikasi harian dinonaktifkan. Ketik /start kapan saja untuk aktifkan kembali.")
    elif text.startswith("/help"):
        _send_message(
            chat_id,
            "Perintah tersedia:\n/start - daftarkan atau perbarui lokasi GPS\n/cek - laporan PM2.5 wilayah Anda\n/berhenti - nonaktifkan notifikasi harian",
        )


def _polling_loop(stop_event: threading.Event):
    offset = 0
    while not stop_event.is_set():
        try:
            with httpx.Client(timeout=35.0) as client:
                r = client.get(f"{API_BASE}/getUpdates", params={"offset": offset, "timeout": 25})
            if r.status_code == 200:
                for upd in r.json().get("result", []):
                    offset = upd["update_id"] + 1
                    _handle_update(upd)
        except Exception:
            time.sleep(5)


def start_telegram_polling() -> threading.Event | None:
    if not BOT_TOKEN:
        return None
    try:
        with httpx.Client(timeout=10.0) as client:
            client.post(
                f"{API_BASE}/setMyCommands",
                json={
                    "commands": [
                        {"command": "start", "description": "Daftarkan atau perbarui lokasi GPS"},
                        {"command": "cek", "description": "Laporan PM2.5 wilayah Anda"},
                        {"command": "berhenti", "description": "Nonaktifkan notifikasi harian"},
                        {"command": "help", "description": "Daftar perintah"},
                    ]
                },
            )
    except Exception:
        pass
    stop_event = threading.Event()
    t = threading.Thread(target=_polling_loop, args=(stop_event,), daemon=True)
    t.start()
    return stop_event
