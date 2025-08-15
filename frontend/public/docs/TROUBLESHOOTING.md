# 排障手册

## 502 网关错误
- 检查 `backend` 是否启动：`docker compose -f docker-compose.prod.yml logs backend` 有监听 `0.0.0.0:8000`
- 前端 Nginx 代理 `/api` 到 `backend:8000`，确认容器间 DNS 正常（compose 网络）。
- 外部反代（1Panel/Nginx）确保 `/` 与 `/api/` 都指向 `127.0.0.1:8080`。

## 数据库列缺失/500 错误
- 后端启动会 `create_all` 并在部分端点尝试补齐新增列；若仍缺失，检查数据库权限与连接串。

## 无法登录 / 验证码 401
- 确认 `/api/auth/captcha` 已在全局中间件白名单（代码已放行）。
- 检查 Redis 是否可用（验证码 5 分钟有效，Redis 连接在 `REDIS_URL`）。

## 列表字段不显示
- 确认 `/api/events` 响应包含 `source_inbound_code`、`source_ip`，并强制刷新前端缓存。

## 导出失败
- 401：未登录或缺少 `X-API-Key`；前端导出会自动携带当前凭证。
- 5xx：检查后端日志与数据库/Redis 可用性。

## Webhook 验证失败
- 核对 `WEBHOOK_SECRET` 与第三方平台一致；时间戳偏移过大也会失败。
- 使用签名转发端点 `/api/webhooks/forward/<code>` 简化对接，并核对 `X-Forward-Token` 与 IP 白名单。
