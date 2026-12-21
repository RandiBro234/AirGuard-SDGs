"""Self-check router chat: routing data vs dokumen dan grounding angka (butuh DB + rag_documents terisi).

Jalankan: python -m backend.test_chat_selfcheck
"""

from backend.db import get_conn
from backend.rag import search_documents
from backend.routers.chat import _build_data_context, _find_wilayah


def main() -> None:
    with get_conn() as conn, conn.cursor() as cur:
        # pertanyaan konsep -> tidak ada konteks database
        assert _build_data_context(cur, "Apa itu ISPU?") == ""

        # pertanyaan angka wilayah -> ada konteks wilayah
        ctx = _build_data_context(cur, "Berapa PM2.5 di Kudus H+1?")
        assert "Kudus" in ctx and "H+1" in ctx, ctx

        # pertanyaan angka agregat -> ringkasan Jawa
        ctx = _build_data_context(cur, "Wilayah mana yang Tidak Sehat besok?")
        assert "Pulau Jawa" in ctx and "H+1 > 55.4" in ctx, ctx

        # filter provinsi
        ctx = _build_data_context(cur, "Rata-rata PM2.5 Jawa Barat hari ini?")
        assert "Cakupan: Jawa Barat" in ctx, ctx

        # pencocokan wilayah: "Kota Malang" tidak boleh kena "Kabupaten Malang"
        w = _find_wilayah(cur, "Berapa PM2.5 Kota Malang H+2?")
        assert w is None or w["nama_kabkota"] == "Kota Malang", w

    docs = search_documents("apa ambang tidak sehat", top_k=3)
    assert docs and "Ambang" in docs[0]["judul"], docs
    print("chat selfcheck ok")


if __name__ == "__main__":
    main()
