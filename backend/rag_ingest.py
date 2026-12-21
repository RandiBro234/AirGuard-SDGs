"""Ingest dokumen markdown ke tabel rag_documents (chunk per seksi + embedding lokal).

Jalankan: python -m backend.rag_ingest
"""

import json
import re
from pathlib import Path

from backend.db import ROOT_DIR, get_conn
from backend.rag import embed_passages, vector_literal

DOCS_DIR = ROOT_DIR / "rag_docs"


def chunk_markdown(text: str) -> list[tuple[str, str]]:
    """Pecah markdown per heading level-2. Return list (judul_seksi, konten)."""
    parts = re.split(r"^##\s+", text, flags=re.MULTILINE)
    chunks: list[tuple[str, str]] = []
    for part in parts[1:]:
        lines = part.strip().splitlines()
        if not lines:
            continue
        judul = lines[0].strip()
        konten = "\n".join(lines[1:]).strip()
        if konten:
            chunks.append((judul, konten))
    return chunks


def ingest() -> dict:
    rows: list[tuple[str, str, str, dict]] = []
    files = sorted(DOCS_DIR.glob("*.md"))
    for path in files:
        text = path.read_text(encoding="utf-8")
        doc_title = text.splitlines()[0].lstrip("# ").strip() if text.strip() else path.stem
        for judul, konten in chunk_markdown(text):
            rows.append(
                (
                    path.name,
                    f"{doc_title} - {judul}",
                    konten,
                    {"file": path.name, "seksi": judul},
                )
            )
    if not rows:
        return {"files": len(files), "chunks": 0}

    embeddings = embed_passages([r[2] for r in rows])

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM rag_documents")
        for (sumber, judul, konten, meta), vec in zip(rows, embeddings):
            cur.execute(
                """
                INSERT INTO rag_documents (sumber, judul, konten, metadata_json, embedding)
                VALUES (%s, %s, %s, %s::jsonb, %s::vector)
                """,
                (sumber, judul, konten, json.dumps(meta), vector_literal(vec)),
            )
        conn.commit()

    return {"files": len(files), "chunks": len(rows), "dims": len(embeddings[0])}


if __name__ == "__main__":
    print(ingest())
