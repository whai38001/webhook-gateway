# Standard Webhooks 平台

基于 Flask + React + PostgreSQL + Redis + Celery 的「收/存/查/转发」一体化 Webhooks 管理平台。内置严格签名校验（Standard Webhooks）、签名转发端点、事件可视化、规则管理、用户与 RBAC、导入导出与图表下载等能力。

## 功能特性
- Webhook 接入
  - 严格签名入口 `/api/webhooks/ingest`（HMAC 校验）
  - 签名转发入口 `/api/webhooks/forward[/<code>]`（按端点令牌与 IP 白名单）
- 事件管理
  - 列表/详情/删除/重试、分页/筛选（类型/状态/来源端点/来源 IP/时间范围/关键词）、导出 JSON/CSV/NDJSON
  - 聚合统计：每日趋势、类型分布、状态分布、错误率、来源端点趋势
- 规则管理：CRUD、启用/禁用、拖拽排序、示例填充
- 入站端点：CRUD、启用/禁用、旋转令牌、cURL 示例
- 鉴权与登录：JWT、X-API-Key、登录验证码（Redis 5 分钟有效）
- 前端：Ant Design + Recharts，PNG/CSV 导出

## 架构与目录
- 后端：`backend/`（Flask API、SQLAlchemy、Celery、Redis）
- 前端：`frontend/`（React + Vite + Ant Design + Nginx）
- 数据库：PostgreSQL
- 缓存/队列：Redis
- 编排：`docker-compose.yml`（开发）、`docker-compose.prod.yml`（生产）

## 快速开始
1) 准备配置（可选）
- 复制 `.env.example` 为 `.env` 并按需修改：`JWT_SECRET`、`WEBHOOK_SECRET`、`DATABASE_URL`、`REDIS_URL` ...

2) 本地开发
```bash
# 直接使用开发 compose（前端 Vite 热更新）
docker compose up -d
# 打开 http://localhost:5173 （前端） 与 http://localhost:8000/api/health （后端）
```

3) 生产部署
```bash
# 构建并启动生产镜像（Nginx 提供前端静态资源）
docker compose -f docker-compose.prod.yml up -d --build
# 前端默认监听 8080，后端 8000；将外部 Nginx 反代到 web(8080)
```

更多请见：
- 后端 README：`backend/README.md`
- 前端 README：`frontend/README.md`
- 部署指南：`docs/DEPLOYMENT.md`
- 排障手册：`docs/TROUBLESHOOTING.md`

## 安全与生产注意事项
- 替换 `JWT_SECRET`、`WEBHOOK_SECRET`，并妥善保密
- 关闭演示开关：`ENABLE_DEMO=false`、`VITE_ENABLE_DEMO=false`
- 数据库与 Redis 不对外暴露，仅容器内访问
- 配置外部反向代理（TLS/HTTP2/压缩/缓存/限流）
- Webhook 转发端点务必设置 `ip_whitelist` 并定期旋转令牌
- 建立备份策略（PostgreSQL/Redis 数据持久化卷）

## 许可证
自定义或内部项目可不附带许可证；如需开源，请补充 LICENSE。
