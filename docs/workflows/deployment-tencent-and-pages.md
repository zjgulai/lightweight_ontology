# OntoKit Studio 双端部署运维手册（腾讯云 Docker + GitHub Pages）

本文覆盖 OntoKit Studio 的两套互补运行面：**腾讯云服务器单容器主站（真实 Python 双核 + SPA）** 与 **GitHub Pages 公开演示站（`Web Crypto SHA-256` 同构微内核 + 静态快照）**。

---

## 1. 腾讯云服务器 Docker Compose 部署 SOP

### 1.1 一键构建与启动（默认 `--mode sandbox` 访客写保护）

```bash
git clone https://github.com/zjgulai/lightweight_ontology.git
cd lightweight_ontology

# 默认监听宿主机 8765（可通过 ONTOKIT_PORT 覆盖）
ONTOKIT_PORT=8765 docker compose up -d --build
docker compose ps
```

- 镜像采用两阶段构建：`node:22-alpine` 仅执行 `lint:craft` / `typecheck` / `build` 产出 `/` 静态包，`python:3.12-slim` 以非特权用户 `ontokit` 运行纯标准库 `ThreadingHTTPServer`，无 FastAPI/uvicorn/curl 等多余依赖。
- 默认开启 `security_opt: ["no-new-privileges:true"]` 与内存临时目录 `tmpfs: ["/tmp"]`，全部变异压测、篡改验真与脚手架编译均在临时沙箱完成后即刻销毁，零写入 `domains/` 或 `artifacts/`。

### 1.2 健康检查与实盘验真

```bash
curl -fsS http://127.0.0.1:8765/api/v1/healthz | python3 -m json.tool
```

预期返回 HTTP `200`，且包含 `"status": "healthy"`、`"runtime_mode": "tencent_cloud_sandbox"`、`"visitor_write_protected": true`、`"domain_count": 4`、`"total_governed_items": 173`。

### 1.3 可选：宿主机挂载 `SAGE_HUB` 开启三仓实时只读联验

若同台腾讯云服务器部署了 `AD-Growth` 与 `AD-Agent`，在 `docker-compose.yml` 取消注释以下只读卷与命令覆盖（**严格 `:ro`，零写入**），然后 `docker compose up -d`：

```yaml
    volumes:
      - /path/to/Sage_hub:/sage_hub:ro
    command:
      - "ontokit"
      - "serve"
      - "--host"
      - "0.0.0.0"
      - "--port"
      - "8765"
      - "--static-dir"
      - "/app/web/dist"
      - "--sage-hub"
      - "/sage_hub"
      - "--mode"
      - "sandbox"
```

### 1.4 Nginx HTTPS 反向代理最小配置

```nginx
server {
    listen 443 ssl http2;
    server_name ontology.example.com;

    location /api/ {
        proxy_pass http://127.0.0.1:8765;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 1m;
    }

    location /data/workbench-bundle.json {
        proxy_pass http://127.0.0.1:8765;
        add_header Cache-Control "public, max-age=60";
    }

    location / {
        proxy_pass http://127.0.0.1:8765;
        proxy_set_header Host $host;
    }
}
```

### 1.5 零停机更新与快速回滚

```bash
# 滚动升级
git pull --ff-only origin main
ONTOKIT_PORT=8765 docker compose build && ONTOKIT_PORT=8765 docker compose up -d

# 快速回滚至上一个提交并重建
git checkout <previous_sha>
ONTOKIT_PORT=8765 docker compose up -d --build
```

---

## 2. GitHub Pages 公开演示站运维 SOP

- **自动发布触发**：每次推送至 `main` 分支（或手动触发 `workflow_dispatch`）时，`.github/workflows/deploy-pages.yml` 自动完成 Python 契约核验、`lint:craft`、`typecheck`、`vitest`、子路径构建（`base: "/lightweight_ontology/"`）、写入 `.nojekyll` 与 `404.html` 兜底，随后发布至 `https://zjgulai.github.io/lightweight_ontology/`。
- **首次启用步骤**：打开仓库 `Settings → Pages → Build and deployment → Source`，选择 **`GitHub Actions`** 并保存（若通过 `gh` CLI 自动化已设置为 `build_type=workflow`，无需重复操作）。
- **浏览器端同构验签自检**：
  1. 打开页面后点击右上角 Zone 0 状态舱（显示 `公开演示沙箱 · Pages 同构核`）；
  2. 点击 **`立即重新验签`**，确认 `4/4 锁通过` 与主域指纹 `09456b34...`、工作台快照指纹 `e146b78c...` 一致；
  3. 切至 **`#/runtime-spec`** 查看双核零共享闭包证明（`intersection: []`）与四态切换演练，确认浏览器 Network 面板**零 `/api/v1/*` 请求**。
