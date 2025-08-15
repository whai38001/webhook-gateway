import React, { useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, Legend } from 'recharts'
import { Card, Button, Select, Space, Typography, Tag, Dropdown } from 'antd'

interface EventAgg {
  date: string
  count: number
}

interface TypeAgg {
  type: string
  count: number
}

export default function Dashboard() {
  const [data, setData] = useState<EventAgg[]>([])
  const [types, setTypes] = useState<TypeAgg[]>([])
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('7d')
  const [statusAgg, setStatusAgg] = useState<{status:string,count:number}[]>([])
  const [errorDaily, setErrorDaily] = useState<{date:string,error:number,total:number,rate:number}[]>([])
  const [inboundDaily, setInboundDaily] = useState<Array<{date:string, code:string, count:number}>>([])
  const [selectedCodes, setSelectedCodes] = useState<string[]>([])

  useEffect(() => {
    const load = async () => {
      try {
        const [a, b, s, er, ib] = await Promise.all([
          api.get('/api/events/aggregate/daily', { params: { range } }),
          api.get('/api/events/aggregate/by-type', { params: { range } }),
          api.get('/api/events/aggregate/status'),
          api.get('/api/events/aggregate/error_rate_daily'),
          api.get('/api/events/aggregate/inbound_daily', { params: { range } }),
        ])
        setData(a.data)
        setTypes(b.data)
        setStatusAgg(s.data)
        setErrorDaily(er.data)
        setInboundDaily(ib.data)
      } catch {
        setData([]); setTypes([])
      }
    }
    load()
    const id = setInterval(load, 5000)
    return () => clearInterval(id)
  }, [range])

  const inboundSeries = useMemo(() => {
    const byDate: Record<string, any> = {}
    const codes = new Set<string>()
    for (const r of inboundDaily) {
      const code = r.code || ''
      codes.add(code)
      if (!byDate[r.date]) byDate[r.date] = { date: r.date }
      byDate[r.date][code] = r.count
    }
    const series = Object.values(byDate).sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)))
    const allCodes = Array.from(codes)
    return { series, codes: allCodes }
  }, [inboundDaily])

  useEffect(() => {
    // Default select all codes when data updates
    if (inboundSeries.codes.length && selectedCodes.length === 0) {
      setSelectedCodes(inboundSeries.codes)
    }
  }, [inboundSeries.codes])

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={2}>实时监控</Typography.Title>
      <Space style={{ marginBottom: 12 }}>
        范围：
        <Select
          value={range}
          onChange={(v) => setRange(v)}
          options={[
            { value: '24h', label: '24h' },
            { value: '7d', label: '7天' },
            { value: '30d', label: '30天' },
          ]}
          style={{ width: 120 }}
        />
        <Button onClick={async () => { await api.post('/api/simulate/events', { count: 20, type: 'deploy.succeeded' }) }}>模拟 20 条事件</Button>
      </Space>
      <Card style={{ marginBottom: 16 }} extra={
        <Space>
          <Button onClick={() => exportPng('chart-daily')}>导出PNG</Button>
          <Button onClick={() => exportCsv(data, ['date','count'], 'daily.csv')}>导出CSV</Button>
        </Space>
      }>
        <div style={{ height: 360 }}>
          <ResponsiveContainer id="chart-daily">
            <LineChart data={data} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#1677ff" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div style={{ display: 'flex', gap: 16 }}>
        <Card title="按类型柱状图" style={{ flex: 1 }} extra={<Space><Button onClick={()=>exportPng('chart-type-bar')}>导出PNG</Button><Button onClick={()=> exportCsv(types, ['type','count'], 'by_type.csv')}>导出CSV</Button></Space>}>
          <div style={{ height: 300 }}>
            <ResponsiveContainer id="chart-type-bar">
              <BarChart data={types}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="type" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#52c41a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="按类型饼图" style={{ flex: 1 }} extra={<Space><Button onClick={()=>exportPng('chart-type-pie')}>导出PNG</Button><Button onClick={()=> exportCsv(types, ['type','count'], 'by_type_pie.csv')}>导出CSV</Button></Space>}>
          <div style={{ height: 300 }}>
            <ResponsiveContainer id="chart-type-pie">
              <PieChart>
                <Pie data={types} dataKey="count" nameKey="type" cx="50%" cy="50%" outerRadius={100}>
                  {types.map((_, i) => (
                    <Cell key={i} fill={["#1677ff", "#52c41a", "#faad14", "#eb2f96", "#13c2c2"][i % 5]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div style={{ display: 'flex', gap: 16, marginTop: 16 }}>
        <Card title="状态分布" style={{ flex: 1 }} extra={<Space><Button onClick={()=>exportPng('chart-status')}>导出PNG</Button><Button onClick={()=> exportCsv(statusAgg, ['status','count'], 'status.csv')}>导出CSV</Button></Space>}>
          <div style={{ height: 260 }}>
            <ResponsiveContainer id="chart-status">
              <BarChart data={statusAgg}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="status" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#eb2f96" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="每日错误率" style={{ flex: 1 }} extra={<Space><Button onClick={()=>exportPng('chart-error')}>导出PNG</Button><Button onClick={()=> exportCsv(errorDaily, ['date','error','total','rate'], 'error_daily.csv')}>导出CSV</Button></Space>}>
          <div style={{ height: 260 }}>
            <ResponsiveContainer id="chart-error">
              <LineChart data={errorDaily} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis yAxisId="left" />
                <YAxis yAxisId="right" orientation="right" />
                <Tooltip />
                <Line yAxisId="left" type="monotone" dataKey="error" stroke="#ff4d4f" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="rate" stroke="#faad14" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 按来源端点趋势 */}
      <Card title="按来源端点趋势" style={{ marginTop: 16 }} extra={<Space><Button onClick={()=>exportPng('chart-inbound')}>导出PNG</Button><Button onClick={()=> exportCsv(inboundDaily, ['date','code','count'], 'inbound_daily.csv')}>导出CSV</Button></Space>}>
        <Space style={{ marginBottom: 8 }}>
          端点：
          <Select
            mode="multiple"
            value={selectedCodes}
            onChange={setSelectedCodes as any}
            options={inboundSeries.codes.map(c => ({ value: c || '', label: c || '(空)' }))}
            style={{ minWidth: 240 }}
          />
          <Tag>可点击图例/线条以跳转列表</Tag>
        </Space>
        <div style={{ height: 280 }}>
          <ResponsiveContainer id="chart-inbound">
            {(() => {
              const series = inboundSeries.series
              const codeList = inboundSeries.codes.filter(c => selectedCodes.includes(c))
              const colors = ['#1677ff','#52c41a','#faad14','#eb2f96','#13c2c2','#722ed1','#fa541c']
              return (
                <AreaChart data={series as any} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}
                  onClick={(e:any) => {
                    if (e && e.activeLabel && e.activePayload && e.activePayload[0]) {
                      const dataKey = e.activePayload[0].dataKey
                      if (typeof dataKey === 'string') {
                        window.location.href = `/events?inbound=${encodeURIComponent(dataKey)}`
                      }
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  {codeList.map((c, idx) => (
                    <Area key={c || 'unknown'} type="monotone" dataKey={c || ''} stroke={colors[idx % colors.length]} fill={colors[idx % colors.length]} fillOpacity={0.15} />
                  ))}
                </AreaChart>
              )
            })()}
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  )
}

// helpers
function exportCsv(rows: any[], columns: string[], filename: string) {
  try {
    const header = columns.join(',')
    const lines = rows.map(r => columns.map(c => JSON.stringify(r[c] ?? '')).join(','))
    const csv = [header, ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
  } catch {}
}

async function exportPng(containerId: string) {
  try {
    const el = document.getElementById(containerId)
    if (!el) return
    // Use HTML to canvas via dynamic import to avoid bundle bloat
    const html2canvas = (await import('html2canvas')).default
    const canvas = await html2canvas(el)
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a'); a.href = url; a.download = `${containerId}.png`; a.click()
  } catch {}
}
