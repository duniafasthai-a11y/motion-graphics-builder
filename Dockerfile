FROM python:3.12-slim

WORKDIR /app
COPY . /app

ENV MG_HOST=0.0.0.0
ENV PORT=8787
ENV MG_DB_PATH=/app/backend/data/mgbuilder.db

EXPOSE 8787

CMD ["sh", "-c", "python backend/server.py --host 0.0.0.0 --port ${PORT:-8787} --db ${MG_DB_PATH:-backend/data/mgbuilder.db}"]
