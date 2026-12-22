FROM python:3.12-slim

WORKDIR /app

# libgomp1 wajib untuk runtime LightGBM di Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Pre-cache model embedding supaya container tidak download saat runtime.
# Kosongkan EMBED_MODEL (build arg "") untuk menonaktifkan RAG di RAM kecil.
ARG EMBED_MODEL=
ENV EMBED_MODEL=${EMBED_MODEL} \
    HF_HOME=/app/.cache/huggingface
RUN if [ -n "${EMBED_MODEL}" ]; then \
      python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('${EMBED_MODEL}')"; \
    fi

COPY backend ./backend
COPY rag_docs ./rag_docs
COPY models ./models
COPY db ./db
COPY data/kabkota_pulau_jawa.csv ./data/kabkota_pulau_jawa.csv
COPY data/referensi ./data/referensi
COPY data/data_gabungan/airguard_harian_kualitas_udara_jawa.csv ./data/data_gabungan/airguard_harian_kualitas_udara_jawa.csv
COPY data/data_gabungan/clustering_wilayah.csv ./data/data_gabungan/clustering_wilayah.csv

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
