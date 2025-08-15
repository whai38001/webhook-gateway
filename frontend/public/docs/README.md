# Standard Webhooks 平台

基于 Flask + React + PostgreSQL + Redis + Celery 的「收/存/查/转发」一体化 Webhooks 管理平台。内置严格签名校验（Standard Webhooks）、签名转发端点、事件可视化、规则管理、用户与 RBAC、导入导出与图表下载等能力。

## 快速开始
1) 复制 `.env.example` 为 `.env` 并按需修改关键项：`JWT_SECRET`、`WEBHOOK_SECRET`、`DATABASE_URL`、`REDIS_URL`。
2) 开发：
```bash
docker compose up -d
```
3) 生产：
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
更多细节，请参阅本页下方“部署指南”“排障手册”。
