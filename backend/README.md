# Backend (Flask API)

Flask + SQLAlchemy + Redis + Celery 后端，提供 Webhook 接入、事件存储/查询、规则与入站端点管理、鉴权与图形验证码、统计与导出等功能。使用官方 `standard-webhooks` Python 库进行严格签名校验。

## 鉴权
- Bearer JWT：登录后通过 `/api/auth/token` 获取，默认有效期 8 小时
- X-API-Key：每个租户一把永久 Key，用于服务间调用或 Webhook 转发
- 图形验证码：`GET /api/auth/captcha`（公开）；登录时需携带 `captcha_id` + `captcha_code`

## 主要端点（节选）
- 健康检查：`GET /api/health`
- 登录/用户信息：
  - `GET /api/auth/captcha` 获取验证码（公开）
  - `POST /api/auth/token` 登录（需要验证码）
  - `GET /api/auth/me` 当前用户信息
  - `GET /api/auth/info` 当前租户信息（含 `api_key`，仅 admin/operator）

- Webhook 接入：
  - `POST /api/webhooks/ingest` 标准签名入口，需 HMAC 头与 `X-API-Key`
  - `POST /api/webhooks/forward` / `POST /api/webhooks/forward/<code>` 签名转发入口（需 `X-API-Key` + `X-Forward-Token`）

- 事件 Events：
  - 列表：`GET /api/events?limit=&offset=&type=&types=&status=&inbound=&source_ip=&start=&end=&q=`
  - 总数：`GET /api/events/count`
  - 详情/删除：`GET /api/events/<id>` / `DELETE /api/events/<id>`
  - 重试：`POST /api/events/reprocess/<id>`
  - 类型列表：`GET /api/events/types`
  - 来源端点列表：`GET /api/events/inbounds`
  - 聚合：
    - 每日：`GET /api/events/aggregate/daily?range=24h|7d|30d`
    - 按类型：`GET /api/events/aggregate/by-type`
    - 按状态：`GET /api/events/aggregate/status`
    - 错误率：`GET /api/events/aggregate/error_rate_daily`
    - 来源端点趋势：`GET /api/events/aggregate/inbound_daily?range=...`
  - 导出：`GET /api/events/export?format=json|csv|ndjson`（携带当前筛选）
  - 导入：
    - `POST /api/events/import`（JSON 数组或 CSV 文本）
    - `POST /api/events/import_file`（上传 CSV/JSON 文件）
    - 模板：`GET /api/events/import_template?format=csv|json`
    - 作业列表/回滚：`GET /api/events/import_jobs` / `POST /api/events/rollback_import/<job_id>`

- 规则 Rules：`GET/POST/PUT/DELETE /api/rules`
- 入站端点 Inbounds：
  - 列表/创建：`GET /api/inbounds` / `POST /api/inbounds`
  - 更新/删除：`PUT/DELETE /api/inbounds/<id>`
  - 旋转令牌：`POST /api/inbounds/<id>/rotate`
- 用户 Users：`GET /api/users` 等

## 过滤与搜索说明（/api/events）
- `type` 单值类型；`types` 多值逗号分隔
- `status` 事件状态；`inbound` 来源端点代码
- `source_ip` 或 `ip`：来源 IP 包含匹配
- `start`/`end` ISO8601 时间（支持 `Z`）
- `q` 通用搜索：匹配 `id`/`source_ip`/`event_id`/`event_type`/`payload`

## 运行
开发：
```bash
docker compose up -d
```

生产：
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

> 提示：生产前请配置 `.env` 或环境变量，尤其是 `JWT_SECRET`、`WEBHOOK_SECRET`、数据库/Redis 地址；参见根目录 `.env.example`。
