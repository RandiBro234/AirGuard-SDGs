"""Embedding lokal + pencarian vektor untuk RAG AirGuard."""

import os
from functools import lru_cache

from backend.db import get_conn

# Kosongkan EMBED_MODEL untuk menonaktifkan RAG (mode chat tetap jalan dari database).
EMBED_MODEL = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-base").strip()


@lru_cache(maxsize=1)
def _model():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(EMBED_MODEL)


def warmup() -> None:
    """Muat model embedding lebih awal supaya request chat pertama tidak cold-start."""
    if not EMBED_MODEL:
        return
    _model().encode(["query: warmup"], normalize_embeddings=True)


def embed_passages(texts: list[str]) -> list[list[float]]:
    vecs = _model().encode(
        [f"passage: {t}" for t in texts],
        normalize_embeddings=True,
        batch_size=16,
    )
    return vecs.tolist()


def embed_query(text: str) -> list[float]:
    vec = _model().encode([f"query: {text}"], normalize_embeddings=True)[0]
    return vec.tolist()


def vector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"


def search_documents(query: str, top_k: int = 3) -> list[dict]:
    if not EMBED_MODEL:
        return []
    vec = vector_literal(embed_query(query))
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT doc_id, sumber, judul, konten, metadata_json,
                   1 - (embedding <=> %s::vector) AS similarity
            FROM rag_documents
            WHERE embedding IS NOT NULL
            ORDER BY embedding <=> %s::vector
            LIMIT %s
            """,
            (vec, vec, top_k),
        )
        return cur.fetchall()
