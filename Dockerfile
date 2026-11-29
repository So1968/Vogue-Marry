FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
ENV VITE_VOGUE_MARRY_API=/
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-venv ffmpeg nginx-light tini ca-certificates libgomp1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Image d'essai CPU : Pyannote et les poids de modèles ne sont pas embarqués.
RUN python3 -m venv /app/.venv-transcription \
    && /app/.venv-transcription/bin/pip install --no-cache-dir faster-whisper==1.2.1
COPY --from=frontend /app/node_modules ./node_modules
COPY --from=frontend /app/dist ./dist
COPY package.json ./
COPY backend ./backend
COPY docker ./docker
RUN mkdir -p /home/node/VOGUE-MERRY-DONNEES /home/node/.config/vogue-merry /home/node/.cache \
    && chown -R node:node /home/node
ENV HOME=/home/node NODE_ENV=production PYTHONUTF8=1 PYTHONIOENCODING=utf-8 \
    VOGUE_WHISPER_DEVICE=cpu VOGUE_WHISPER_COMPUTE=int8 \
    HF_HUB_DISABLE_TELEMETRY=1 PYANNOTE_METRICS_ENABLED=0
USER node
EXPOSE 5173
HEALTHCHECK --interval=15s --timeout=25s --start-period=40s --retries=3 \
    CMD ["node", "docker/healthcheck.mjs"]
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bash", "docker/start.sh"]
