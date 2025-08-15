import React, { useEffect, useMemo, useState } from 'react'
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Typography, message } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons'
import api from '../lib/api'

interface RuleItem {
  id: number
  name: string
  match_event_type: string
  action: 'process' | 'store_only' | 'ignore'
  enabled: boolean
  position: number
}

export default function Rules() {
  const [rules, setRules] = useState<RuleItem[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<RuleItem | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; match_event_type: string; action: RuleItem['action'] }>()

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/api/rules')
      setRules((res.data as RuleItem[]).sort((a, b) => a.position - b.position))
    } catch {
      setRules([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const move = (id: number, direction: 'up' | 'down') => {
    const idx = rules.findIndex((r) => r.id === id)
    if (idx < 0) return
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= rules.length) return
    const next = [...rules]
    const tmp = next[idx]
    next[idx] = next[swapIdx]
    next[swapIdx] = tmp
    setRules(next)
  }

  const saveOrder = async () => {
    try {
      await api.put('/api/rules/reorder', { order: rules.map((r) => r.id) })
      message.success('顺序已保存')
      load()
    } catch {
      message.error('保存失败')
    }
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ action: 'process', match_event_type: '*' })
    setModalOpen(true)
  }

  const openEdit = (r: RuleItem) => {
    setEditing(r)
    form.setFieldsValue({ name: r.name, match_event_type: r.match_event_type, action: r.action })
    setModalOpen(true)
  }

  const submitForm = async () => {
    const values = await form.validateFields()
    try {
      if (editing) {
        await api.put(`/api/rules/${editing.id}`, values)
        message.success('已更新')
      } else {
        await api.post('/api/rules', { ...values, enabled: true, position: rules.length })
        message.success('已创建')
      }
      setModalOpen(false)
      load()
    } catch {
      message.error('操作失败：请检查权限或网络')
    }
  }

  const toggleEnabled = async (rule: RuleItem) => {
    try {
      await api.put(`/api/rules/${rule.id}`, { enabled: !rule.enabled })
      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r)))
    } catch {
      message.error('更新失败')
    }
  }

  const deleteRule = async (rule: RuleItem) => {
    try {
      await api.delete(`/api/rules/${rule.id}`)
      message.success('已删除')
      load()
    } catch {
      message.error('删除失败')
    }
  }

  const seedExamples = async () => {
    try {
      const samples: Array<Omit<RuleItem, 'id'>> = [
        { name: '处理部署成功', match_event_type: 'deploy.succeeded', action: 'process', enabled: true, position: 0 },
        { name: '仅存储心跳', match_event_type: 'system.heartbeat', action: 'store_only', enabled: true, position: 1 },
        { name: '忽略噪声', match_event_type: 'noise.*', action: 'ignore', enabled: true, position: 2 },
      ]
      for (const s of samples) {
        await api.post('/api/rules', s)
      }
      message.success('已填充示例规则')
      load()
    } catch {
      message.error('填充失败')
    }
  }

  const columns = useMemo(
    () => [
      { title: '顺序', dataIndex: 'position', width: 80, render: (_: any, r: RuleItem, index: number) => index + 1 },
      { title: '名称', dataIndex: 'name' },
      { title: '匹配事件类型', dataIndex: 'match_event_type' },
      { title: '动作', dataIndex: 'action', render: (a: RuleItem['action']) => ({
          process: '处理',
          store_only: '仅存储',
          ignore: '忽略',
        }[a]) },
      { title: '启用', dataIndex: 'enabled', width: 100, render: (_: any, r: RuleItem) => (
          <Switch checked={r.enabled} onChange={() => toggleEnabled(r)} />
        ) },
      {
        title: '操作',
        width: 220,
        render: (_: any, r: RuleItem) => (
          <Space>
            <Button icon={<EditOutlined />} onClick={() => openEdit(r)}>编辑</Button>
            <Button icon={<ArrowUpOutlined />} onClick={() => move(r.id, 'up')} disabled={rules[0]?.id === r.id} />
            <Button icon={<ArrowDownOutlined />} onClick={() => move(r.id, 'down')} disabled={rules[rules.length - 1]?.id === r.id} />
            <Popconfirm title={`确认删除「${r.name}」？`} onConfirm={() => deleteRule(r)}>
              <Button danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [rules]
  )

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={2}>规则</Typography.Title>
      <Space style={{ marginBottom: 12 }} wrap>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建规则</Button>
        <Button icon={<SaveOutlined />} onClick={saveOrder}>保存顺序</Button>
        <Button onClick={seedExamples}>填充示例规则</Button>
      </Space>
      <Table
        rowKey="id"
        dataSource={rules}
        columns={columns as any}
        loading={loading}
        pagination={false}
      />

      <Modal
        open={modalOpen}
        title={editing ? '编辑规则' : '新建规则'}
        onCancel={() => setModalOpen(false)}
        onOk={submitForm}
        okText={editing ? '保存' : '创建'}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如：处理部署成功" />
          </Form.Item>
          <Form.Item name="match_event_type" label="匹配事件类型" rules={[{ required: true, message: '请输入匹配模式' }]}>
            <Input placeholder="例如：deploy.succeeded 或 noise.* 或 *" />
          </Form.Item>
          <Form.Item name="action" label="动作" rules={[{ required: true }]}> 
            <Select
              options={[
                { value: 'process', label: '处理' },
                { value: 'store_only', label: '仅存储' },
                { value: 'ignore', label: '忽略' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
