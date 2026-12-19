# Stage 1: Build OntoKit Studio SPA static bundle (root base path '/')
FROM node:22-alpine AS web-builder
WORKDIR /app

COPY web/package.json web/package-lock.json ./web/
RUN npm --prefix /app/web ci

COPY web/ ./web/
COPY artifacts/workbench/workbench-bundle.json ./artifacts/workbench/workbench-bundle.json
RUN npm --prefix /app/web run lint:craft \
    && npm --prefix /app/web run typecheck \
    && npm --prefix /app/web run build

# Stage 2: Minimal pure-stdlib Python runtime hosting API + SPA on port 8765
FROM python:3.12-slim AS runtime
WORKDIR /app

RUN groupadd --system ontokit && useradd --system --gid ontokit --create-home ontokit

COPY pyproject.toml ./
COPY src/ ./src/
COPY bin/ ./bin/
COPY schemas/ ./schemas/
COPY domains/ ./domains/
COPY artifacts/ ./artifacts/

RUN pip install --no-cache-dir . && chown -R ontokit:ontokit /app

COPY --from=web-builder --chown=ontokit:ontokit /app/web/dist ./web/dist

USER ontokit
EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python3 -c "import urllib.request, sys; r = urllib.request.urlopen('http://127.0.0.1:8765/api/v1/healthz', timeout=3); sys.exit(0 if r.status == 200 else 1)"

CMD ["ontokit", "serve", "--host", "0.0.0.0", "--port", "8765", "--static-dir", "/app/web/dist", "--mode", "sandbox"]
