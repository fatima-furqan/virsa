FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    VERTEX_PROJECT_ID=gdp-event-cu4iit \
    VERTEX_LOCATION=us-central1 \
    FIRESTORE_DATABASE_ID=ai-studio-5e552750-1bd6-456d-b9d9-83d88d866d9a

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY static /app/static

EXPOSE 8080

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
