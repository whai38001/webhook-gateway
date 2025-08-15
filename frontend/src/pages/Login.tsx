import React, { useEffect, useState } from 'react'
import api from '../lib/api'
import { useSearchParams, Link } from 'react-router-dom'
import { Card, Button, Input, Space, Typography, message } from 'antd'

export default function Login() {
  const [params] = useSearchParams()
  const next = params.get('next') || '/'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [captcha, setCaptcha] = useState<{ id: string; image: string } | null>(null)
  const refreshCaptcha = async () => {
    try { const r = await api.get('/api/auth/captcha'); setCaptcha(r.data) } catch {}
  }

  useEffect(() => { refreshCaptcha() }, [])

  const doLogin = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.post('/api/auth/token', { email, password, captcha_id: captcha?.id, captcha_code: (document.getElementById('captcha_input') as HTMLInputElement)?.value || '' })
      localStorage.setItem('token', res.data.access_token)
      message.success('登录成功')
      window.location.href = next
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Login failed')
      refreshCaptcha()
    } finally {
      setLoading(false)
    }
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('apiKey')
    window.location.reload()
  }

  return (
    <div style={{ padding: 24, display: 'flex', justifyContent: 'center' }}>
      <Card title="登录" style={{ width: 420 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="邮箱" autoComplete="username" />
          <Input.Password value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" autoComplete="current-password" onPressEnter={doLogin} />
          <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
            <Input id="captcha_input" placeholder="验证码" maxLength={6} style={{ flex: 1 }} />
            <img src={captcha?.image} alt="captcha" style={{ height: 40, cursor:'pointer', border:'1px solid #eee', borderRadius: 6 }} onClick={refreshCaptcha} />
            <Button onClick={refreshCaptcha}>换一张</Button>
          </div>
          <Button type="primary" loading={loading} onClick={doLogin} block>
            登录
          </Button>
          {error && <Typography.Text type="danger">{error}</Typography.Text>}
          <Link to="/">返回</Link>
        </Space>
      </Card>
    </div>
  )
}
