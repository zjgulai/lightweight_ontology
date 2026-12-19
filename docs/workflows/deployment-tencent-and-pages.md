# OntoKit Studio 双端部署运维手册（腾讯云 Docker + GitHub Pages）

本文覆盖 OntoKit Studio 的两套互补运行面：**腾讯云服务器单容器主站（真实 Python 双核 + SPA）** 与 **GitHub Pages 公开演示站（`Web Crypto SHA-256` 同构微内核 + 静态快照）**。

---

## 1. 腾讯云服务器 Docker Compose 部署 SOP

### 1.1 一键构建与启动（默认 `127.0.0.1:8765` 回环 + `--mode sandbox` 只读根文件系统）

```bash
# 直连 GitHub 环境：
git clone https://github.com/zjgulai/lightweight_ontology.git /opt/ontokit-studio
cd /opt/ontokit-studio

# 若国内宿主机直连 github.com/pypi.org 受限，可通过 git bundle 同步后传国内镜像构建参数：
NPM_REGISTRY=https://registry.npmmirror.com \
PIP_INDEX_URL=https://mirrors.cloud.tencent.com/pypi/simple/ \
ONTOKIT_PORT=8765 docker compose up -d --build
docker compose ps
```

- 镜像采用两阶段构建：`node:22-alpine` 仅执行 `lint:craft` / `typecheck` / `build` 产出 `/` 静态包，`python:3.12-slim` 以非特权用户 `ontokit` 运行纯标准库 `ThreadingHTTPServer`，无 FastAPI/uvicorn/curl 等多余依赖。
- 默认绑定 `127.0.0.1:8765`（严禁直曝公网）、独立桥接网络 `ontokit-studio-net`、`read_only: true` 根文件系统、`security_opt: ["no-new-privileges:true"]` 与 `tmpfs: ["/tmp:rw,noexec,nosuid,size=128m"]`，全部变异压测、篡改验真与脚手架编译均在内存临时沙箱完成后即刻销毁。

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

### 1.4 Nginx HTTPS 反向代理与证书签发

标准生产配置已沉淀于 [`deploy/nginx/ontology.sagegogo.com.conf`](../../deploy/nginx/ontology.sagegogo.com.conf)（支持 HTTP/2、HSTS、安全响应头去重与 dotfile `404` 拦截）。首次部署按两步签发 Let's Encrypt 证书：

```bash
# 1) 临时下发 80 段 ACME 校验配置并重载 Nginx，签发证书
certbot certonly --webroot -w /var/www/letsencrypt -d ontology.sagegogo.com --non-interactive --agree-tos
# 2) 安装完整 80->443 配置并校权重载
cp /opt/ontokit-studio/deploy/nginx/ontology.sagegogo.com.conf /etc/nginx/conf.d/ontology.sagegogo.com.conf
nginx -t && nginx -s reload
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
