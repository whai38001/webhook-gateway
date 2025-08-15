FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends build-essential curl && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Install local standardwebhooks python package from monorepo
COPY libraries/python /tmp/standardwebhooks
RUN pip install --no-cache-dir /tmp/standardwebhooks

COPY backend /app

EXPOSE 8000
CMD ["bash", "-lc", "python - <<'PY'\nimport time\nfrom sqlalchemy import text\nfrom app.database import engine\n# wait for DB\nfor i in range(30):\n    try:\n        with engine.connect() as conn:\n            conn.execute(text('SELECT 1'))\n        break\n    except Exception as e:\n        print('DB not ready, retrying...', i+1)\n        time.sleep(2)\nfrom app import models\nmodels.Base.metadata.create_all(bind=engine)\nprint('schema ready')\nPY\n\npython -m flask --app app.main:app run --host 0.0.0.0 --port 8000"]
