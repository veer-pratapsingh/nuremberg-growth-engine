# The worker (python -m engine worker). The website runs on Vercel.
FROM node:22-slim AS font
RUN npm install --prefix /f @fontsource-variable/figtree@6.0.1

FROM python:3.12-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/browsers PYTHONUTF8=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/*
COPY --from=font /f/node_modules/@fontsource-variable/figtree web/node_modules/@fontsource-variable/figtree
COPY . .
RUN useradd -m worker && mkdir -p .cache outputs && chown -R worker .cache outputs
USER worker
CMD ["python", "-m", "engine", "worker"]
