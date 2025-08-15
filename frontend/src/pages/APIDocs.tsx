import React, { useMemo } from 'react'
import { Card, Typography, Space, Button, Tag } from 'antd'

function CodeBlock({ code }: { code: string }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); } catch {}
  }
  return (
    <div style={{ position: 'relative' }}>
      <pre style={{
        background: '#0f172a',
        color: '#e2e8f0',
        padding: 12,
        borderRadius: 8,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        fontFamily: 'Menlo, Consolas, Monaco, Courier New, monospace',
        lineHeight: 1.5,
      }}>{code}</pre>
      <Button size="small" onClick={copy} style={{ position: 'absolute', top: 8, right: 8 }}>复制</Button>
    </div>
  )
}

export default function APIDocs() {
  const origin = useMemo(() => `${window.location.protocol}//${window.location.host}`.replace(/\/$/, ''), [])
  const token = localStorage.getItem('token') || '<ACCESS_TOKEN>'
  const apiKey = localStorage.getItem('apiKey') || '<X_API_KEY>'

  return (
    <div style={{ padding: 24, display: 'grid', gap: 16 }}>
      <Typography.Title level={2}>API 文档与示例</Typography.Title>
      <Typography.Paragraph>
        所有接口前缀为 <Tag color="blue">/api</Tag>。除登录与健康检查外，均需携带 <Tag>Authorization: Bearer &lt;token&gt;</Tag> 或 <Tag>X-API-Key</Tag>。
      </Typography.Paragraph>

      <Card title="参数说明" bodyStyle={{ display:'grid', gap: 8 }}>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>认证：<Tag>Authorization: Bearer &lt;token&gt;</Tag> 或 <Tag>X-API-Key</Tag></li>
          <li>内容类型：<Tag>Content-Type: application/json</Tag>（POST/PUT）</li>
          <li>Webhook 严格签名（/api/webhooks/ingest）：<Tag>webhook-id</Tag>、<Tag>webhook-timestamp</Tag>、<Tag>webhook-signature</Tag></li>
          <li>签名转发（/api/webhooks/forward/&lt;code&gt;）：<Tag>X-Forward-Token</Tag></li>
          <li>事件筛选参数（/api/events）：<Tag>type</Tag>、<Tag>types</Tag>、<Tag>status</Tag>、<Tag>inbound</Tag>、<Tag>source_ip</Tag>、<Tag>start</Tag>、<Tag>end</Tag>、<Tag>q</Tag>、<Tag>limit</Tag>、<Tag>offset</Tag></li>
        </ul>
      </Card>

      <Card title="认证 Authentication" bodyStyle={{ display:'grid', gap: 12 }} extra={<a href="/docs" >更多文档</a>}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Typography.Text strong>获取 Token</Typography.Text>
          <CodeBlock code={`curl -X POST ${origin}/api/auth/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"admin123"}'`}/>
          <Typography.Text strong>当前用户</Typography.Text>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' ${origin}/api/auth/me`}/>
        </Space>
      </Card>

      <Card title="事件 Events" bodyStyle={{ display:'grid', gap: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Typography.Text strong>列表与统计</Typography.Text>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events?limit=20'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/count'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/types'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/aggregate/daily?range=7d'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/aggregate/by-type?range=7d'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/aggregate/status'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/aggregate/error_rate_daily'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/aggregate/inbound_daily?range=7d'`}/>

          <Typography.Text strong>导入模板与导入</Typography.Text>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/import_template?format=csv'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/events/import_template?format=json'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' -H 'Content-Type: application/json' \
  -X POST '${origin}/api/events/import' \
  -d '{"mode":"append","events":[{"event_type":"demo.event","payload":{"ok":true}}]}'`}/>
        </Space>
      </Card>

      <Card title="规则 Rules" bodyStyle={{ display:'grid', gap: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/rules'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' -H 'Content-Type: application/json' \
  -X POST '${origin}/api/rules' \
  -d '{"name":"仅存储心跳","match_event_type":"system.heartbeat","action":"store_only"}'`}/>
        </Space>
      </Card>

      <Card title="用户 Users" bodyStyle={{ display:'grid', gap: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/users'`}/>
        </Space>
      </Card>

      <Card title="入站端点 Inbounds" bodyStyle={{ display:'grid', gap: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' '${origin}/api/inbounds'`}/>
          <CodeBlock code={`curl -H 'Authorization: Bearer ${token}' -H 'Content-Type: application/json' \
  -X POST '${origin}/api/inbounds' \
  -d '{"code":"github","description":"GitHub Webhooks"}'`}/>
        </Space>
      </Card>

      <Card title="Webhook 接入（签名/转发）" bodyStyle={{ display:'grid', gap: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Typography.Text strong>签名转发（推荐做兼容层）：/api/webhooks/forward/&lt;code&gt;</Typography.Text>
          <CodeBlock code={`curl -X POST '${origin}/api/webhooks/forward/A' \
  -H 'Content-Type: application/json' \
  -H 'X-API-Key: ${apiKey}' \
  -H 'X-Forward-Token: <FORWARD_TOKEN>' \
  --data '{"type":"order.paid","data":{"amount":100}}'`}/>
          <Typography.Text strong>严格签名入口（Standard Webhooks）：/api/webhooks/ingest</Typography.Text>
          <CodeBlock code={`# 需计算 HMAC-SHA256 签名（v1,base64）
# Headers: webhook-id / webhook-timestamp / webhook-signature
curl -X POST '${origin}/api/webhooks/ingest' \
  -H 'Content-Type: application/json' \
  -H 'X-API-Key: ${apiKey}' \
  -H 'webhook-id: msg_123' \
  -H 'webhook-timestamp: $(date +%s)' \
  -H 'webhook-signature: v1,<SIGNATURE>' \
  --data '{"type":"demo.event","data":{"hello":"world"}}'`}/>
        </Space>
      </Card>
    </div>
  )
}
