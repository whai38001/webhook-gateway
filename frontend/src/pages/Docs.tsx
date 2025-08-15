import React, { useEffect, useState } from 'react'
import { Card, Typography, Space, Button, message } from 'antd'

function Markdown({ src }: { src: string }) {
  const [text, setText] = useState('')
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(src)
        if (!res.ok) throw new Error('load failed')
        setText(await res.text())
      } catch {
        setText('# 文档加载失败\n请稍后重试。')
      }
    })()
  }, [src])
  return (
    <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', background:'#fff', padding: 0, margin: 0 }}>{text}</pre>
  )
}

export default function Docs() {
  const download = async (name: string, path: string) => {
    try {
      const res = await fetch(path)
      if (!res.ok) throw new Error('download failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
    } catch { message.error('下载失败') }
  }

  return (
    <div style={{ padding: 24, display: 'grid', gap: 16 }}>
      <Typography.Title level={2}>项目文档</Typography.Title>

      <Card title="快速开始" extra={<Space>
        <Button onClick={()=> download('README.md', '/docs/README.md')}>下载</Button>
      </Space>} bodyStyle={{ maxHeight: 300, overflow:'auto' }}>
        <Markdown src="/docs/README.md" />
      </Card>

      <Card title="部署指南" extra={<Space>
        <Button onClick={()=> download('DEPLOYMENT.md', '/docs/DEPLOYMENT.md')}>下载</Button>
      </Space>} bodyStyle={{ maxHeight: 300, overflow:'auto' }}>
        <Markdown src="/docs/DEPLOYMENT.md" />
      </Card>

      <Card title="排障手册" extra={<Space>
        <Button onClick={()=> download('TROUBLESHOOTING.md', '/docs/TROUBLESHOOTING.md')}>下载</Button>
      </Space>} bodyStyle={{ maxHeight: 300, overflow:'auto' }}>
        <Markdown src="/docs/TROUBLESHOOTING.md" />
      </Card>
    </div>
  )
}
