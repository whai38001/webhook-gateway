import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom'
import { ConfigProvider, Layout, Menu, theme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import './i18n'
import './styles.css'
import Dashboard from './pages/Dashboard'
import Events from './pages/Events'
import EventDetail from './pages/EventDetail'
import Login from './pages/Login'
import Rules from './pages/Rules'
import Users from './pages/Users'
import Inbounds from './pages/Inbounds'
import APIDocs from './pages/APIDocs'
import Docs from './pages/Docs'
import React, { useEffect } from 'react'

function App() {
  return (
    <ConfigProvider locale={zhCN} theme={{ algorithm: theme.defaultAlgorithm }}>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </ConfigProvider>
  )
}

function Shell() {
  const { Header, Content } = Layout
  const [isAuthed, setIsAuthed] = React.useState<boolean>(Boolean(localStorage.getItem('token') || localStorage.getItem('apiKey')))
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname || '/'
  const selectedKey = (() => {
    if (path === '/' ) return 'dashboard'
    if (path.startsWith('/events') || path.startsWith('/event')) return 'events'
    if (path.startsWith('/rules')) return 'rules'
    if (path.startsWith('/users')) return 'users'
    if (path.startsWith('/inbounds')) return 'inbounds'
    if (path.startsWith('/api-docs')) return 'api'
    if (path.startsWith('/docs')) return 'docs'
    return ''
  })()
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center' }}>
        <div style={{ color: '#fff', fontWeight: 600, marginRight: 24 }}>标准 Webhooks 仪表盘</div>
        <Menu
          mode="horizontal"
          theme="dark"
          selectedKeys={selectedKey ? [selectedKey] : []}
          style={{ flex: 1 }}
          items={[
            { key: 'dashboard', label: <Link to="/">仪表盘</Link> },
            { key: 'events', label: <Link to="/events">事件</Link> },
            { key: 'rules', label: <Link to="/rules">规则</Link> },
            { key: 'users', label: <Link to="/users">账户</Link> },
            { key: 'inbounds', label: <Link to="/inbounds">入站端点</Link> },
            { key: 'api', label: <Link to="/api-docs">API</Link> },
            { key: 'docs', label: <Link to="/docs">文档</Link> },
          ]}
        />
        {isAuthed ? (
          <button
            onClick={() => {
              try {
                localStorage.removeItem('token')
                localStorage.removeItem('apiKey')
                sessionStorage.removeItem('demo_bootstrap_attempted')
              } catch {}
              setIsAuthed(false)
              navigate('/login')
            }}
            style={{ marginLeft: 12, background: 'transparent', color: '#fff', border: '1px solid #fff', borderRadius: 6, padding: '4px 10px' }}
          >退出登录</button>
        ) : (
          <Link to="/login" style={{ marginLeft: 12, color: '#fff' }}>登录</Link>
        )}
      </Header>
      <Content style={{ padding: 24 }}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/events" element={<Events />} />
          <Route path="/event" element={<EventDetail />} />
          <Route path="/login" element={<Login />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/users" element={<Users />} />
          <Route path="/inbounds" element={<Inbounds />} />
          <Route path="/api-docs" element={<APIDocs />} />
          <Route path="/oauth/callback" element={<OAuthCallback />} />
          <Route path="/docs" element={<Docs />} />
        </Routes>
      </Content>
    </Layout>
  )
}

function OAuthCallback() {
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('oauth') === 'ok') {
      const email = url.searchParams.get('email') || ''
      alert(`OAuth success for ${email}. Now request a token via password or admin grant.`)
    }
  }, [])
  return <div style={{ padding: 24 }}>OAuth completed. You can close this page.</div>
}

createRoot(document.getElementById('root')!).render(<App />)
