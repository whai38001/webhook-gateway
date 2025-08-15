import React, { useEffect, useMemo, useState } from 'react'
import { Button, Card, Descriptions, Form, Input, Modal, Popconfirm, Space, Switch, Table, Tag, Typography, message } from 'antd'
import { PlusOutlined, ReloadOutlined, CopyOutlined, DeleteOutlined } from '@ant-design/icons'
import api from '../lib/api'

interface InboundItem {
  id: number
  code: string
  token: string
  enabled: boolean
  description?: string
  ip_whitelist?: string
}

const copy = async (text: string) => {
  try { await navigator.clipboard.writeText(text); message.success('已复制') } catch { message.error('复制失败') }
}

export default function Inbounds() {
  const [rows, setRows] = useState<InboundItem[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ code: string; description?: string }>()
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [role, setRole] = useState<string>('viewer')

  const baseOrigin = useMemo(() => {
    const { protocol, host } = window.location
    return `${protocol}//${host}`.replace(/\/$/, '')
  }, [])

  const fetchRows = async () => {
    setLoading(true)
    try {
      const res = await api.get('/api/inbounds')
      setRows(res.data || [])
    } catch { setRows([]) } finally { setLoading(false) }
  }

  useEffect(() => {
    fetchRows()
    try { setApiKey(localStorage.getItem('apiKey')) } catch {}
    // fetch role
    api.get('/api/auth/me').then(r => setRole(r.data?.role || 'viewer')).catch(()=> setRole('viewer'))
  }, [])

  useEffect(() => {
    // Only admin/operator can view api key via /auth/info
    if (role === 'admin' || role === 'operator') {
      ;(async () => {
        try {
          const r = await api.get('/api/auth/info')
          if (r?.data?.api_key) {
            setApiKey(r.data.api_key)
            try { localStorage.setItem('apiKey', r.data.api_key) } catch {}
          }
        } catch {}
      })()
    }
  }, [role])

  const createOne = async () => {
    const values = await form.validateFields()
    try {
      const res = await api.post('/api/inbounds', values)
      ;(window as any).__last_token = res.data?.token
      message.success('创建成功')
      setOpen(false)
      fetchRows()
      if (res.data?.token) message.info('已生成令牌，注意保存')
    } catch (e: any) { message.error(e?.response?.data?.error || '创建失败') }
  }

  const toggle = async (r: InboundItem, enabled: boolean) => {
    try { await api.put(`/api/inbounds/${r.id}`, { enabled }); fetchRows(); } catch { message.error('更新失败') }
  }

  const rotate = async (r: InboundItem) => {
    try { const res = await api.post(`/api/inbounds/${r.id}/rotate`); message.success('已旋转令牌'); fetchRows(); if (res.data?.token) { copy(res.data.token) } } catch { message.error('旋转失败') }
  }

  const remove = async (r: InboundItem) => {
    try { await api.delete(`/api/inbounds/${r.id}`); message.success('已删除'); fetchRows() } catch { message.error('删除失败') }
  }

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={2}>入站端点管理</Typography.Title>
      <Space style={{ marginBottom: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setOpen(true) }}>新建端点</Button>
        <Button icon={<ReloadOutlined />} onClick={fetchRows}>刷新</Button>
      </Space>

      <Table
        rowKey="id"
        dataSource={rows}
        loading={loading}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 80 },
          { title: '代码(code)', dataIndex: 'code' },
          {
            title: '令牌(token)', dataIndex: 'token', render: (t: string) => (
              <Space>
                <span style={{ fontFamily: 'monospace' }}>{t}</span>
                <Button size="small" icon={<CopyOutlined />} onClick={() => copy(t)} />
              </Space>
            )
          },
          {
            title: 'X-API-Key', key: 'x-api-key', render: () => (
              <Space>
                <span style={{ fontFamily: 'monospace' }}>
                  {apiKey || (role==='admin' || role==='operator' ? '（未获取）' : '（无权限显示）')}
                </span>
                {apiKey ? <Button size="small" icon={<CopyOutlined />} onClick={() => copy(apiKey)} /> : null}
                {(!apiKey && (role==='admin' || role==='operator')) ? (
                  <Button size="small" onClick={async()=>{ try{ const r=await api.get('/api/auth/info'); if(r?.data?.api_key){ setApiKey(r.data.api_key); try{ localStorage.setItem('apiKey', r.data.api_key) }catch{} } }catch{} }}>刷新</Button>
                ) : null}
              </Space>
            )
          },
          {
            title: '启用', dataIndex: 'enabled', render: (_: any, r: InboundItem) => (
              <Switch checked={r.enabled} onChange={(v) => toggle(r, v)} />
            )
          },
          { title: '描述', dataIndex: 'description' },
          {
            title: '操作', render: (_: any, r: InboundItem) => (
              <Space>
                <Button size="small" onClick={() => rotate(r)}>旋转令牌</Button>
                <Popconfirm title="确认删除该端点？" onConfirm={() => remove(r)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            )
          },
        ]}
        expandable={{
          expandedRowRender: (r: InboundItem) => (
            <Card size="small">
              <Typography.Text>在对应平台按如下配置：</Typography.Text>
              <Descriptions column={1} size="small" bordered style={{ marginTop: 8 }}>
                <Descriptions.Item label="URL">{`${baseOrigin}/api/webhooks/forward/${r.code}`}</Descriptions.Item>
                <Descriptions.Item label="Headers">
                  <div style={{ display: 'grid', gap: 6 }}>
                    <div><Tag color="blue">Content-Type</Tag> <span>application/json</span></div>
                    <div><Tag color="blue">X-API-Key</Tag> <span>{localStorage.getItem('apiKey') || '（登录后自动携带）'}</span></div>
                    <div><Tag color="blue">X-Forward-Token</Tag> <span>{r.token}</span> <Button size="small" onClick={() => copy(r.token)} icon={<CopyOutlined />}>复制</Button></div>
                    {r.ip_whitelist ? <div><Tag color="purple">IP 白名单</Tag> <span>{r.ip_whitelist}</span></div> : null}
                  </div>
                </Descriptions.Item>
              </Descriptions>
              <Typography.Paragraph style={{ marginTop: 8 }}>或使用 cURL（示例）：</Typography.Paragraph>
              <pre style={{ background:'#f7f7f7', padding:8, borderRadius:6, overflow:'auto' }}>{`curl -X POST ${baseOrigin}/api/webhooks/forward/${r.code} \
  -H 'Content-Type: application/json' \
  -H 'X-API-Key: ${localStorage.getItem('apiKey') || '<YOUR_API_KEY>'}' \
  -H 'X-Forward-Token: ${r.token}' \
  --data '{"type":"demo.event","data":{"hello":"world"}}'`}</pre>
            </Card>
          )
        }}
      />

      <Modal open={open} onCancel={() => setOpen(false)} onOk={createOne} title="新建入站端点" okText="创建">
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="端点代码（仅字母数字）" rules={[{ required: true, message: '请输入代码' }, { pattern: /^[a-zA-Z0-9_-]+$/, message: '仅允许字母/数字/下划线/短横线' }]}>
            <Input placeholder="例如：A 或 github 或 stripe" />
          </Form.Item>
          <Form.Item name="description" label="描述（可选）">
            <Input placeholder="用于备注平台用途" />
          </Form.Item>
          <Form.Item name="ip_whitelist" label="IP 白名单（逗号分隔，可选）">
            <Input placeholder="例如：1.2.3.4,5.6.7.8" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
