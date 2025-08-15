import React, { useEffect, useState } from 'react'
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import api from '../lib/api'

interface UserItem {
  id: number
  email: string
  role: 'admin' | 'operator' | 'member' | 'viewer'
  created_at: string
}

export default function Users() {
  const [users, setUsers] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [form] = Form.useForm<{ email: string; role: UserItem['role']; password?: string }>()

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/api/users')
      setUsers(res.data)
    } catch {
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openCreate = () => { setEditing(null); form.resetFields(); form.setFieldsValue({ role: 'member' }); setOpen(true) }
  const openEdit = (u: UserItem) => { setEditing(u); form.setFieldsValue({ email: u.email, role: u.role }); setOpen(true) }

  const submit = async () => {
    const values = await form.validateFields()
    try {
      if (editing) {
        await api.put(`/api/users/${editing.id}`, values)
        message.success('已保存')
      } else {
        await api.post('/api/users', values)
        message.success('已创建')
      }
      setOpen(false)
      load()
    } catch (e: any) {
      message.error(e?.response?.data?.error || '操作失败')
    }
  }

  const remove = async (u: UserItem) => {
    try { await api.delete(`/api/users/${u.id}`); message.success('已删除'); load() } catch { message.error('删除失败') }
  }

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={2}>账户管理</Typography.Title>
      <Space style={{ marginBottom: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建用户</Button>
      </Space>
      <Table
        rowKey="id"
        dataSource={users}
        loading={loading}
        columns={[
          { title: 'ID', dataIndex: 'id' },
          { title: '邮箱', dataIndex: 'email' },
          { title: '角色', dataIndex: 'role', render: (r: UserItem['role']) => <Tag>{r}</Tag> },
          { title: '创建时间', dataIndex: 'created_at', render: (v: string) => new Date(v).toLocaleString() },
          { title: '操作', render: (_: any, u: UserItem) => (
            <Space>
              <a onClick={() => openEdit(u)}>编辑</a>
              <Popconfirm title="确认删除该用户？" onConfirm={() => remove(u)}>
                <a style={{ color: '#ff4d4f' }}>删除</a>
              </Popconfirm>
            </Space>
          ) },
        ]}
      />
      <Modal open={open} onCancel={() => setOpen(false)} onOk={submit} title={editing ? '编辑用户' : '新建用户'} okText={editing ? '保存' : '创建'}>
        <Form form={form} layout="vertical">
          <Form.Item name="email" label="邮箱" rules={[{ required: true, message: '请输入邮箱' }]}>
            <Input placeholder="email@example.com" />
          </Form.Item>
          <Form.Item name="role" label="角色" rules={[{ required: true }]}> 
            <Select options={['admin','operator','member','viewer'].map(v => ({ value: v, label: v }))} />
          </Form.Item>
          <Form.Item name="password" label="密码" tooltip={editing ? '不修改请留空' : undefined} rules={editing ? [] : [{ required: true, message: '请输入密码' }]}>
            <Input.Password placeholder={editing ? '留空则不修改' : '至少 8 位强密码'} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
