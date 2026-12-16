FROM python:3.12-slim

WORKDIR /app

# libgomp1 wajib untuk runtime LightGBM di Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./backend
COPY models ./models
COPY data/kabkota_pulau_jawa.csv ./data/kabkota_pulau_jawa.csv
COPY data/referensi ./data/referensi

EXPOSE 8000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
