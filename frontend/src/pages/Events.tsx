import React, { useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { Table, Input, Button, Space, Switch, Popconfirm, message, Tag, Typography, Select, DatePicker, Upload, Modal, List } from 'antd'
import { UploadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'

interface EventItem {
  id: number
  event_id: string
  event_type: string
  received_at: string
  processing_status: string
  source_inbound_code?: string
  source_ip?: string
}

export default function Events() {
  const [events, setEvents] = useState<EventItem[]>([])
  const [total, setTotal] = useState<number>(0)
  const [page, setPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(20)
  const [type, setType] = useState('')
  const [q, setQ] = useState('')
  const [auto, setAuto] = useState(true)
  const [role, setRole] = useState<string>('viewer')
  const [types, setTypes] = useState<string[]>([])
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [inbounds, setInbounds] = useState<string[]>([])
  const [inbound, setInbound] = useState<string | undefined>(undefined)
  const [status, setStatus] = useState<string | undefined>(undefined)
  const [sourceIp, setSourceIp] = useState<string>('')
  const [range, setRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importMode, setImportMode] = useState<'append'|'overwrite'>('append')
  // 移除粘贴 CSV/JSON 的导入方式，仅保留文件上传
  const [importFile, setImportFile] = useState<File | null>(null)
  const [jobs, setJobs] = useState<any[]>([])

  const fetchData = () => {
    const params = new URLSearchParams()
    params.set('limit', String(pageSize))
    params.set('offset', String((page - 1) * pageSize))
    if (type) params.set('type', type)
    if (selectedTypes.length) params.set('types', selectedTypes.join(','))
    if (status) params.set('status', status)
    if (inbound) params.set('inbound', inbound)
    if (range) {
      params.set('start', range[0].toISOString())
      params.set('end', range[1].toISOString())
    }
    if (q) params.set('q', q)
    if (sourceIp) params.set('source_ip', sourceIp)
    api.get(`/api/events?${params.toString()}`).then((res) => setEvents(res.data)).catch(() => setEvents([]))
    // fetch count for pagination
    const countParams = new URLSearchParams(params)
    countParams.delete('limit'); countParams.delete('offset')
    api.get(`/api/events/count?${countParams.toString()}`).then(r => setTotal(r.data?.count || 0)).catch(()=> setTotal(0))
  }

  const deleteOne = async (id: number) => {
    try {
      await api.delete(`/api/events/${id}`)
      message.success('已删除')
      fetchData()
    } catch {
      message.error('删除失败')
    }
  }

  const bulkDelete = async (ids: number[]) => {
    if (!ids.length) return
    try {
      await api.post('/api/events/bulk_delete', { ids })
      message.success(`已删除 ${ids.length} 条`)
      fetchData()
    } catch {
      message.error('批量删除失败')
    }
  }

  useEffect(() => {
    fetchData()
  }, [type, page, pageSize, selectedTypes, status, inbound, sourceIp, range, q])

  useEffect(() => {
    if (!auto) return
    const id = setInterval(fetchData, 5000)
    return () => clearInterval(id)
  }, [auto, type, q, selectedTypes, status, range, page, pageSize])

  useEffect(() => {
    // fetch user role for RBAC-driven UI (hide delete for read-only)
    api.get('/api/auth/me')
      .then((r) => setRole(r.data?.role || 'viewer'))
      .catch(() => setRole('viewer'))
    // fetch event types for filter
    api.get('/api/events/types').then((r) => setTypes(r.data || [])).catch(() => setTypes([]))
    api.get('/api/events/inbounds').then((r)=> setInbounds(r.data || [])).catch(()=> setInbounds([]))
    api.get('/api/events/import_jobs').then((r)=> setJobs(r.data || [])).catch(()=> setJobs([]))
    // read inbound from URL params
    try {
      const sp = new URLSearchParams(window.location.search)
      const ib = sp.get('inbound') || undefined
      if (ib) setInbound(ib)
      const sip = sp.get('source_ip') || sp.get('ip') || ''
      if (sip) setSourceIp(sip)
    } catch {}
  }, [])

  const canWrite = role === 'admin' || role === 'operator'

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); message.success('已复制') } catch { message.error('复制失败') }
  }

  const exportSelected = (ids: number[], fmt: 'json' | 'csv') => {
    const selected = events.filter(e => ids.includes(e.id))
    if (!selected.length) return
    if (fmt === 'json') {
      const blob = new Blob([JSON.stringify(selected, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = 'events.json'; a.click(); URL.revokeObjectURL(url)
    } else {
      const header = ['id','event_id','event_type','received_at','processing_status']
      const rows = selected.map(e => [e.id, e.event_id, e.event_type, e.received_at, e.processing_status].map(v => `"${String(v).replaceAll('"','""')}"`).join(','))
      const csv = header.join(',') + '\n' + rows.join('\n')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = 'events.csv'; a.click(); URL.revokeObjectURL(url)
    }
  }

  const doExportAll = async (format: 'json'|'csv'|'ndjson') => {
    try {
      const params = new URLSearchParams()
      if (type) params.set('type', type)
      if (selectedTypes.length) params.set('types', selectedTypes.join(','))
      if (status) params.set('status', status as any)
      if (range) { params.set('start', range[0].toISOString()); params.set('end', range[1].toISOString()) }
      if (q) params.set('q', q)
      if (inbound) params.set('inbound', inbound)
      if (sourceIp) params.set('source_ip', sourceIp)
      const url = `/api/events/export?format=${format}&${params.toString()}`
      const headers: any = {}
      const token = localStorage.getItem('token'); const apiKey = localStorage.getItem('apiKey')
      if (token) headers['Authorization'] = `Bearer ${token}`; else if (apiKey) headers['X-API-Key'] = apiKey
      const res = await fetch(url, { headers })
      if (!res.ok) { message.error('导出失败：未授权或服务器错误'); return }
      const blob = await res.blob()
      // filename from header
      const cd = res.headers.get('Content-Disposition') || ''
      const match = /filename=([^;]+)/i.exec(cd)
      const filename = match ? match[1].replace(/"/g, '') : `events_export.${format}`
      const dl = document.createElement('a')
      const objectUrl = URL.createObjectURL(blob)
      dl.href = objectUrl
      dl.download = filename
      dl.click()
      URL.revokeObjectURL(objectUrl)
    } catch {
      message.error('导出失败')
    }
  }

  return (
    <div style={{ padding: 24 }}>
      <h2>事件列表</h2>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input placeholder="按类型过滤(单值)" value={type} onChange={(e) => setType(e.target.value)} style={{ width: 200 }} />
        <Select
          mode="multiple"
          placeholder="多选类型"
          style={{ width: 240 }}
          options={types.map(t => ({ value: t, label: t }))}
          value={selectedTypes}
          onChange={setSelectedTypes}
        />
        <Select
          allowClear
          placeholder="状态"
          style={{ width: 140 }}
          options={[{value:'queued',label:'queued'},{value:'processed',label:'processed'},{value:'error',label:'error'}]}
          value={status}
          onChange={(v) => setStatus(v || undefined)}
        />
        <Select
          allowClear
          placeholder="来源端点"
          style={{ width: 160 }}
          options={inbounds.map(c => ({ value: c, label: c }))}
          value={inbound}
          onChange={(v) => setInbound(v || undefined)}
        />
        <DatePicker.RangePicker showTime value={range as any} onChange={(v) => setRange(v as any)} />
        <Input placeholder="来源IP（支持包含匹配）" value={sourceIp} onChange={(e)=> setSourceIp(e.target.value)} style={{ width: 200 }} />
        <Input placeholder="搜索 id/类型/内容" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <Button onClick={fetchData}>刷新</Button>
        <Space>
          自动刷新 <Switch checked={auto} onChange={setAuto} />
        </Space>
        <Button type="primary" onClick={() => setImportOpen(true)}>导入数据</Button>
        <Button onClick={() => window.open('/api/events/import_template?format=csv', '_blank')}>下载CSV模板</Button>
        <Button onClick={() => window.open('/api/events/import_template?format=json', '_blank')}>下载JSON模板</Button>
      </Space>
      <Table
        rowKey="id"
        dataSource={events}
        pagination={{ current: page, pageSize, total, showSizeChanger: true, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }}
        rowSelection={{
          onChange: (keys) => ((window as any).__selected = keys),
        }}
        onRow={(record) => ({ onDoubleClick: () => (window.location.href = `/event?id=${record.id}`), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'ID', dataIndex: 'id' },
          { title: '事件ID', dataIndex: 'event_id', render: (v: string) => (
            <Space size={6}>
              <span>{v || '-'}</span>
              {v ? <a onClick={() => copy(v)}>复制</a> : null}
            </Space>
          ) },
          { title: '类型', dataIndex: 'event_type' },
          { title: '来源端点', dataIndex: 'source_inbound_code' },
          { title: '来源IP', dataIndex: 'source_ip' },
          { title: '接收时间', dataIndex: 'received_at', render: (v: string) => new Date(v).toLocaleString() },
          {
            title: '状态',
            dataIndex: 'processing_status',
            render: (s: string, r) => {
              const color = s === 'processed' ? 'green' : s === 'error' ? 'red' : s === 'queued' ? 'blue' : 'default'
              return <Space>
                <Tag color={color}>{s}</Tag>
                {(s === 'error' || s === 'queued') && canWrite ? <a onClick={async()=>{ try{ await api.post(`/api/events/reprocess/${r.id}`); message.success('已重新入队'); fetchData() } catch { message.error('操作失败') } }}>重试</a> : null}
              </Space>
            },
          },
          {
            title: '操作',
            render: (_, r) => (
              <Space>
                <a onClick={() => (window.location.href = `/event?id=${r.id}`)}>查看</a>
                {canWrite && (
                  <Popconfirm title="确认删除？" onConfirm={() => deleteOne(r.id)}>
                    <a>删除</a>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
        expandable={{
          expandedRowRender: (r) => (
            <div style={{ padding: 8 }}>
              <Typography.Text type="secondary">Payload（属性名：内容）：</Typography.Text>
              <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                {Object.keys((r as any).payload || {}).map((k) => (
                  <div key={k} style={{ display: 'flex', gap: 8 }}>
                    <Typography.Text strong>{k}：</Typography.Text>
                    <Typography.Text style={{ wordBreak: 'break-all' }}>{String((r as any).payload?.[k])}</Typography.Text>
                  </div>
                ))}
              </div>
            </div>
          ),
        }}
        footer={() => (
          <Space>
            {canWrite && (
              <Popconfirm title="确认批量删除选中项？" onConfirm={() => bulkDelete(((window as any).__selected || []) as number[])}>
                <Button danger>批量删除</Button>
              </Popconfirm>
            )}
        <Button onClick={() => exportSelected(((window as any).__selected || []) as number[], 'json')}>导出所选 JSON</Button>
        <Button onClick={() => exportSelected(((window as any).__selected || []) as number[], 'csv')}>导出所选 CSV</Button>
        <Space>
        <Popconfirm title="导出当前筛选的全部数据（JSON）？" onConfirm={() => doExportAll('json')}>
          <Button>导出筛选结果（全部JSON）</Button>
        </Popconfirm>
        <Popconfirm title="导出当前筛选的全部数据（CSV）？" onConfirm={() => doExportAll('csv')}>
          <Button>导出筛选结果（全部CSV）</Button>
        </Popconfirm>
        <Popconfirm title="导出当前筛选的全部数据（NDJSON）？" onConfirm={() => doExportAll('ndjson')}>
          <Button>导出筛选结果（全部NDJSON）</Button>
        </Popconfirm>
        </Space>
          </Space>
        )}
      />

      <Modal open={importOpen} onCancel={() => setImportOpen(false)} title="导入数据" okText="开始导入" onOk={async () => {
        try {
          if (!importFile) { message.warning('请选择要上传的文件'); return }
          const fd = new FormData(); fd.append('mode', importMode); fd.append('file', importFile)
          const headers: any = {}
          const token = localStorage.getItem('token'); const apiKey = localStorage.getItem('apiKey')
          if (token) headers['Authorization'] = `Bearer ${token}`; else if (apiKey) headers['X-API-Key'] = apiKey
          const res = await fetch('/api/events/import_file', { method: 'POST', body: fd, headers })
          if (!res.ok) throw new Error('upload failed')
          const j = await res.json(); message.success(`导入完成：${j.imported} 条（${j.mode}）`)
          setImportOpen(false); setImportFile(null); fetchData();
          try { const jr = await api.get('/api/events/import_jobs'); setJobs(jr.data || []) } catch {}
        } catch (e:any) {
          message.error('导入失败：格式不正确或权限不足')
        }
      }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <div>
            <span style={{ marginRight: 8 }}>导入方式：</span>
            <Select value={importMode} onChange={setImportMode} options={[{value:'append',label:'追加'},{value:'overwrite',label:'覆盖'}]} style={{ width: 160 }} />
          </div>
          <Typography.Text type="secondary">请选择导入文件（CSV 或 JSON）：</Typography.Text>
          <Upload
            beforeUpload={(file) => { setImportFile(file); return false }}
            onRemove={() => setImportFile(null)}
            maxCount={1}
            accept=".csv,.json,.txt,application/json,text/csv"
          >
            <Button icon={<UploadOutlined />}>选择文件上传</Button>
          </Upload>
        </Space>
        <Typography.Title level={5}>历史导入记录</Typography.Title>
        <List
          dataSource={jobs}
          renderItem={(item:any) => (
            <List.Item actions={[
              (role==='admin' || role==='operator') ? <a onClick={async()=>{ try{ const r=await api.post(`/api/events/rollback_import/${item.id}`); message.success(`已回滚 ${r.data.rolled_back} 条`); fetchData(); const jr=await api.get('/api/events/import_jobs'); setJobs(jr.data||[]) }catch{ message.error('回滚失败')}}}>回滚</a> : null
            ]}>
              <List.Item.Meta
                title={`#${item.id} - ${item.mode} - ${item.status}`}
                description={`${new Date(item.created_at).toLocaleString()}  ${item.notes||''}`}
              />
            </List.Item>
          )}
        />
      </Modal>
    </div>
  )
}
