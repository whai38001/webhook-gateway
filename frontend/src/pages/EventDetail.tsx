import React, { useEffect, useState } from 'react'
import api from '../lib/api'
import { useSearchParams } from 'react-router-dom'
import { Card, Descriptions, Typography, Divider } from 'antd'

export default function EventDetail() {
  const [params] = useSearchParams()
  const id = params.get('id')
  const [event, setEvent] = useState<any>(null)

  useEffect(() => {
    api
      .get(`/api/events/${id}`)
      .then((res) => setEvent(res.data))
      .catch(() => setEvent(null))
  }, [id])

  if (!id) return <div style={{ padding: 24 }}>缺少 id</div>
  if (!event) return <div style={{ padding: 24 }}>加载中...</div>

  const renderPairs = (obj: any, parentKey = ''): JSX.Element[] => {
    const entries: JSX.Element[] = []
    Object.keys(obj || {}).forEach((key) => {
      const val = obj[key]
      const label = parentKey ? `${parentKey}.${key}` : key
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        entries.push(...renderPairs(val, label))
      } else {
        entries.push(
          <div key={label} style={{ display: 'flex', gap: 8 }}>
            <Typography.Text strong>{label}：</Typography.Text>
            <Typography.Text style={{ wordBreak: 'break-all' }}>
              {Array.isArray(val) ? JSON.stringify(val) : String(val)}
            </Typography.Text>
          </div>
        )
      }
    })
    return entries
  }

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={3}>事件详情 #{event.id}</Typography.Title>
      <Card style={{ marginBottom: 16 }}>
        <Descriptions bordered column={1} size="middle">
          <Descriptions.Item label="事件ID">{event.event_id || '-'}</Descriptions.Item>
          <Descriptions.Item label="类型">{event.event_type}</Descriptions.Item>
          <Descriptions.Item label="来源端点">
            {event.source_inbound_code ? <a onClick={()=> (window.location.href = `/events?inbound=${encodeURIComponent(event.source_inbound_code)}`)}>{event.source_inbound_code}</a> : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="来源IP">{event.source_ip || '-'}</Descriptions.Item>
          <Descriptions.Item label="接收时间">{new Date(event.received_at).toLocaleString()}</Descriptions.Item>
          <Descriptions.Item label="状态">{event.processing_status}</Descriptions.Item>
          {event.error_message ? (
            <Descriptions.Item label="错误信息">{event.error_message}</Descriptions.Item>
          ) : null}
        </Descriptions>
      </Card>

      <Card title="Payload（属性名：内容）">
        <div style={{ display: 'grid', gap: 8 }}>{renderPairs(event.payload || {})}</div>
        <Divider />
        <Typography.Text type="secondary">原始 JSON：</Typography.Text>
        <pre style={{ background: '#f7f7f7', padding: 12, borderRadius: 8 }}>
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      </Card>
    </div>
  )
}
