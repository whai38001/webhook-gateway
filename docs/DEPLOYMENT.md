# 部署指南（Docker Compose）

本文档指导你使用 docker-compose 快速部署本项目到一台服务器。

## 前置条件
- Docker 24+ 与 Docker Compose v2
- 一台具备公网访问能力的服务器
- 外部反向代理（如 Nginx/1Panel）用于暴露 443 并反向代理到前端容器 `web:8080`

## 准备环境
1. 复制 `.env.example` 为 `.env`，填充：
   - `JWT_SECRET`：JWT 签发密钥（强随机）
   - `WEBHOOK_SECRET`：Standard Webhooks 签名密钥（Base64/ASCII 皆可）
   - `DATABASE_URL`：PostgreSQL 连接串（与 compose 保持一致）
   - `REDIS_URL`：Redis 地址
   - 其余开关：`ENABLE_DEMO=false`、`ALLOW_UNSIGNED_WEBHOOKS=false` 等

2. 初始化 compose 网络与卷（首次自动创建）。

## 启动服务（生产）
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
- 前端容器 `web` 暴露 `8080`；反向代理将 `https://your-domain/` 与 `/api/` 均转发到 `127.0.0.1:8080`。
- 内部 Nginx 再将 `/api` 转发到容器 `backend:8000`。

## 健康检查
- 打开前端域名；若首屏加载正常且 API 调用 200/401，说明服务运行正常。
- 后端健康：`curl http://127.0.0.1:8000/api/health` -> `{"ok":true}`

## 升级与回滚
- 拉取新代码并重建：
```bash
docker compose -f docker-compose.prod.yml build backend web
docker compose -f docker-compose.prod.yml up -d backend web
```
- 回滚：保留上一版镜像标签或使用 `docker image ls` 指定旧镜像 `docker compose up -d`。

## 备份与数据
- PostgreSQL 数据卷：`pg_data` 持久化；请做好周期备份（pg_dump/冷备）。
- Redis：无需持久化关键数据，但可通过卷映射保留快照。

## 安全建议
- 强制 HTTPS；限制仅 `web` 对外暴露，`backend/db/redis` 仅内网。
- 旋转前端点令牌（X-Forward-Token），并配置 IP 白名单。
- 控制台用户设置强密码；必要时关闭 `ENABLE_DEMO`。
