# Frontend (React + Vite + Ant Design)

标准 Webhooks 管理前端，提供仪表盘、事件列表/详情、规则、用户、入站端点与 API 文档等页面。支持中英文文案（默认中文），以及图表导出、CSV 导出等增强能力。

## 本地开发

```bash
# 进入项目根目录（包含 frontend/）
docker compose up -d backend db redis
cd frontend
npm install
npm run dev
# 打开 http://localhost:5173
```

- 前端默认通过 Nginx 或 Vite 反向代理访问后端 `/api`。
- 首次在开发模式下，后端会自动种子一个租户与管理员账户（`admin@example.com` / `admin123`）。
- 登录成功后，JWT 会保存在 `localStorage`，必要时也会拉取并缓存当前租户的 `apiKey` 用于 cURL 示例。

## 生产构建

```bash
# 在项目根目录
docker compose -f docker-compose.prod.yml build web
docker compose -f docker-compose.prod.yml up -d web
```

## 主要页面
- 仪表盘：
  - 每日趋势、类型分布（柱状/饼图）、状态分布、错误率、来源端点趋势（多选端点）。
  - 提供 PNG/CSV 导出按钮。
- 事件列表：
  - 支持筛选：类型/多选类型、状态、来源端点、来源 IP、时间范围、关键字搜索（匹配 id/source_ip/event_id/event_type/payload）。
  - 分页、自动刷新、导出（选中项/全部 JSON/CSV/NDJSON）、重试、删除、批量删除。
- 事件详情：
  - 展示来源端点、来源 IP、payload 键值对与原始 JSON，支持跳转筛选列表。
- 规则管理：
  - CRUD、启用/禁用、拖拽排序、示例填充。
- 入站端点管理：
  - 展示端点 code/token、启用/禁用、旋转令牌、删除。
  - 展开可查看接入配置（URL 与 Headers，包括当前登录租户的 X-API-Key）和 cURL 示例。
- API 文档：
  - 分类展示所有常用 API 的 cURL 示例，提供一键复制按钮。
  - 代码块自动换行与断词，避免单行过长。

## 环境变量
- 运行时通过 LocalStorage/SessionStorage 维持登录态与 API Key；构建时可注入 `VITE_ENABLE_DEMO` 等。
- 生产部署时由前端 Nginx 将 `/api` 代理到 `backend:8000`（容器网络）。

## 常见问题
- 无法加载验证码：检查后端 `/api/auth/captcha` 是否放行（已在全局中间件白名单），并确认 Redis 服务运行正常。
- 列表不显示来源端点/来源 IP：确认后端 `/api/events` 返回的字段包含 `source_inbound_code` 与 `source_ip`，以及刷新前端构建缓存。
