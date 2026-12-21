FROM python:3.12-slim

WORKDIR /app

# libgomp1 wajib untuk runtime LightGBM di Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Pre-cache model embedding supaya container tidak download saat runtime
ARG EMBED_MODEL=intfloat/multilingual-e5-base
ENV EMBED_MODEL=${EMBED_MODEL} \
    HF_HOME=/app/.cache/huggingface
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('${EMBED_MODEL}')"

COPY backend ./backend
COPY rag_docs ./rag_docs
COPY models ./models
COPY data/kabkota_pulau_jawa.csv ./data/kabkota_pulau_jawa.csv
COPY data/referensi ./data/referensi

EXPOSE 8000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
