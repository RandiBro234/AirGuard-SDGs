"""Hybrid RAG chatbot: SQL tool (angka dari database) + vektor dokumen + LLM."""

import os

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.db import get_conn
from backend.rag import search_documents

router = APIRouter(prefix="/api", tags=["chat"])

ALERT_THRESHOLD = 55.4
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://kenari.id/v1").rstrip("/")
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_CHAT_MODEL = os.getenv("LLM_CHAT_MODEL", "deepseek-v4-1-flash-1214")

DATA_HINTS = (
    "pm2.5", "pm25", "udara", "kualitas", "tertinggi", "terburuk", "tidak sehat",
    "besok", "lusa", "hari ini", "prediksi", "rata-rata", "waspada", "alert",
    "kabupaten", "kota", "provinsi", "jawa", "berapa", "wilayah", "kondisi",
)


class ChatIn(BaseModel):
    message: str
    history: list[dict] | None = None


class Sitasi(BaseModel):
    judul: str
    sumber: str


class ChatOut(BaseModel):
    answer: str
    mode: str
    sitasi: list[Sitasi]


def _latest_obs_id(cur) -> int | None:
    cur.execute("SELECT waktu_id FROM fact_observasi_harian ORDER BY waktu_id DESC LIMIT 1")
    row = cur.fetchone()
    return row["waktu_id"] if row else None


def _find_wilayah(cur, message: str) -> dict | None:
    msg = message.lower()
    cur.execute("SELECT kode_kabkota, nama_kabkota, provinsi, tipe FROM dim_wilayah")
    best = None
    for w in cur.fetchall():
        nama = w["nama_kabkota"].lower()
        short = nama.removeprefix("kabupaten ").removeprefix("kota ")
        if nama in msg:
            score = len(nama)
        elif len(short) >= 4 and short in msg:
            before = msg[: msg.find(short)].rstrip()
            tipe = (w["tipe"] or "").lower()
            # "Kota Malang" tidak boleh cocok ke Kabupaten Malang (dan sebaliknya)
            if (before.endswith("kota") and "kabupaten" in tipe) or (
                before.endswith("kabupaten") and "kota" in tipe and "kabupaten" not in tipe
            ):
                continue
            score = len(short)
        else:
            continue
        if best is None or score > best[0]:
            best = (score, w)
    return best[1] if best else None


def _wilayah_context(cur, kode: str, obs_id: int) -> str:
    cur.execute(
        """
        SELECT w.nama_kabkota, w.provinsi, o.pm2_5, ko.nama_kategori AS kat0,
               p1.pm25_prediksi AS h1, kp1.nama_kategori AS kat1, kp1.rekomendasi_kesehatan AS rek1,
               t1.tanggal AS tgl1,
               p2.pm25_prediksi AS h2, kp2.nama_kategori AS kat2, kp2.rekomendasi_kesehatan AS rek2,
               t2.tanggal AS tgl2
        FROM dim_wilayah w
        JOIN fact_observasi_harian o ON o.wilayah_id = w.wilayah_id AND o.waktu_id = %s
        JOIN dim_kategori_bmkg ko ON o.kategori_id = ko.kategori_id
        LEFT JOIN fact_prediksi_pm25 p1 ON p1.wilayah_id = w.wilayah_id AND p1.waktu_input_id = %s AND p1.horizon_hari = 1
        LEFT JOIN dim_kategori_bmkg kp1 ON p1.kategori_pred_id = kp1.kategori_id
        LEFT JOIN dim_waktu t1 ON p1.waktu_target_id = t1.waktu_id
        LEFT JOIN fact_prediksi_pm25 p2 ON p2.wilayah_id = w.wilayah_id AND p2.waktu_input_id = %s AND p2.horizon_hari = 2
        LEFT JOIN dim_kategori_bmkg kp2 ON p2.kategori_pred_id = kp2.kategori_id
        LEFT JOIN dim_waktu t2 ON p2.waktu_target_id = t2.waktu_id
        WHERE w.kode_kabkota = %s
        """,
        (obs_id, obs_id, obs_id, kode),
    )
    r = cur.fetchone()
    if not r:
        return ""
    return (
        f"Wilayah: {r['nama_kabkota']}, {r['provinsi']}\n"
        f"Hari ini: PM2.5 {r['pm2_5']:.1f} ug/m3, kategori {r['kat0']}\n"
        f"H+1 ({r['tgl1']}): PM2.5 {r['h1']:.1f} ug/m3, kategori {r['kat1']}, saran: {r['rek1']}\n"
        f"H+2 ({r['tgl2']}): PM2.5 {r['h2']:.1f} ug/m3, kategori {r['kat2']}, saran: {r['rek2']}"
    )


def _summary_context(cur, obs_id: int, message: str) -> str:
    prov = None
    msg = message.lower()
    cur.execute("SELECT DISTINCT provinsi FROM dim_wilayah")
    for row in cur.fetchall():
        if row["provinsi"].lower() in msg:
            prov = row["provinsi"]
            break
    prov_sql = "AND w.provinsi = %s" if prov else ""
    params = [obs_id, obs_id, obs_id] + ([prov] if prov else [])
    cur.execute(
        f"""
        SELECT w.nama_kabkota, w.provinsi, o.pm2_5, p1.pm25_prediksi AS h1, p2.pm25_prediksi AS h2
        FROM dim_wilayah w
        JOIN fact_observasi_harian o ON o.wilayah_id = w.wilayah_id AND o.waktu_id = %s
        LEFT JOIN fact_prediksi_pm25 p1 ON p1.wilayah_id = w.wilayah_id AND p1.waktu_input_id = %s AND p1.horizon_hari = 1
        LEFT JOIN fact_prediksi_pm25 p2 ON p2.wilayah_id = w.wilayah_id AND p2.waktu_input_id = %s AND p2.horizon_hari = 2
        WHERE 1=1 {prov_sql}
        """,
        params,
    )
    rows = cur.fetchall()
    if not rows:
        return ""
    n = len(rows)
    avg = lambda k: sum(r[k] or 0 for r in rows) / n
    over = sum(1 for r in rows if max(r["pm2_5"] or 0, r["h1"] or 0, r["h2"] or 0) > ALERT_THRESHOLD)
    top = sorted(rows, key=lambda r: r["h1"] or 0, reverse=True)[:5]
    top_txt = "; ".join(
        f"{r['nama_kabkota']} ({r['provinsi']}) H+1 {r['h1']:.1f}" for r in top if r["h1"] is not None
    )
    h1_over = sorted(
        (r for r in rows if (r["h1"] or 0) > ALERT_THRESHOLD),
        key=lambda r: r["h1"],
        reverse=True,
    )
    h1_over_txt = "; ".join(f"{r['nama_kabkota']} ({r['provinsi']}) {r['h1']:.1f}" for r in h1_over)
    scope = prov or "Pulau Jawa"
    return (
        f"Cakupan: {scope}, {n} kabupaten/kota\n"
        f"Rata-rata PM2.5: hari ini {avg('pm2_5'):.1f}, H+1 {avg('h1'):.1f}, H+2 {avg('h2'):.1f} ug/m3\n"
        f"Jumlah wilayah dengan PM2.5 > {ALERT_THRESHOLD} pada hari ini ATAU H+1 ATAU H+2: {over}\n"
        f"Wilayah dengan prediksi H+1 > {ALERT_THRESHOLD} ({len(h1_over)} wilayah, urut tertinggi): {h1_over_txt}\n"
        f"Top 5 prediksi H+1 tertinggi: {top_txt}"
    )


def _build_data_context(cur, message: str) -> str:
    msg = message.lower()
    if not any(h in msg for h in DATA_HINTS):
        return ""
    obs_id = _latest_obs_id(cur)
    if obs_id is None:
        return ""
    w = _find_wilayah(cur, message)
    if w:
        return _wilayah_context(cur, w["kode_kabkota"], obs_id)
    return _summary_context(cur, obs_id, message)


def _call_llm(system: str, user: str) -> str:
    if not LLM_API_KEY or LLM_API_KEY.startswith("kn-xxx"):
        raise HTTPException(status_code=503, detail="LLM_API_KEY belum diisi di .env")
    payload = {
        "model": LLM_CHAT_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.2,
        # model reasoning bisa menghabiskan token untuk reasoning; beri ruang cukup
        "max_tokens": 4000,
    }
    try:
        with httpx.Client(timeout=60) as client:
            res = client.post(
                f"{LLM_BASE_URL}/chat/completions",
                headers={"Authorization": f"Bearer {LLM_API_KEY}"},
                json=payload,
            )
            res.raise_for_status()
            data = res.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"LLM gagal dipanggil: {exc}") from exc
    msg = data["choices"][0]["message"]
    content = (msg.get("content") or "").strip()
    if not content:
        raise HTTPException(status_code=502, detail="LLM mengembalikan jawaban kosong")
    return content


@router.post("/chat", response_model=ChatOut)
def chat(body: ChatIn):
    message = body.message.strip()
    if not message:
        raise HTTPException(status_code=400, detail="Pesan kosong")

    with get_conn() as conn, conn.cursor() as cur:
        data_ctx = _build_data_context(cur, message)

    docs = search_documents(message, top_k=3)
    doc_ctx = "\n\n".join(f"[{d['judul']}] ({d['sumber']})\n{d['konten']}" for d in docs)
    sitasi = [Sitasi(judul=d["judul"], sumber=d["sumber"]) for d in docs]

    if data_ctx and doc_ctx:
        mode = "hybrid"
    elif data_ctx:
        mode = "database"
    else:
        mode = "dokumen"

    system = (
        "Kamu asisten AirGuard SDGs untuk kualitas udara Pulau Jawa. "
        "Jawab dalam Bahasa Indonesia, ringkas, maksimal 4 kalimat. "
        "WAJIB memakai hanya fakta dan angka dari KONTEKS di bawah. "
        "Jika angka yang ditanya tidak ada di konteks, katakan datanya tidak tersedia; jangan mengarang. "
        "Jangan memberi diagnosis medis. Sebutkan sumber dokumen bila memakai bagian DOKUMEN."
    )
    parts = [f"PERTANYAAN: {message}"]
    if data_ctx:
        parts.append(f"DATA DATABASE (sumber angka resmi):\n{data_ctx}")
    if doc_ctx:
        parts.append(f"DOKUMEN:\n{doc_ctx}")
    answer = _call_llm(system, "\n\n".join(parts))

    return ChatOut(answer=answer, mode=mode, sitasi=sitasi)
