import axios from 'axios'

// Attach Authorization: Bearer <token> or fallback X-API-Key
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  const apiKey = localStorage.getItem('apiKey')
  config.headers = config.headers || {}
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
    // Remove X-API-Key if present
    if ('X-API-Key' in config.headers) delete (config.headers as any)['X-API-Key']
  } else if (apiKey) {
    config.headers['X-API-Key'] = apiKey
  }
  return config
})

axios.interceptors.response.use(
  (res) => res,
  async (err) => {
    const status = err?.response?.status
    const hasToken = Boolean(localStorage.getItem('token'))
    const bootstrapAttempted = sessionStorage.getItem('demo_bootstrap_attempted') === '1'
    const enableDemo = (import.meta as any)?.env?.VITE_ENABLE_DEMO === 'true'

    // Try demo bootstrap once on 401/403 when no token exists
    if (enableDemo && (status === 401 || status === 403) && !hasToken && !bootstrapAttempted) {
      try {
        sessionStorage.setItem('demo_bootstrap_attempted', '1')
        const r = await fetch('/api/demo/bootstrap')
        if (r.ok) {
          const j = await r.json()
          if (j?.access_token) {
            localStorage.setItem('token', j.access_token)
            if (j?.api_key) localStorage.setItem('apiKey', j.api_key)
            location.reload()
            return
          }
        }
      } catch {}
    }

    if (status === 401) {
      const current = window.location.pathname + window.location.search
      if (!current.startsWith('/login')) {
        window.location.href = `/login?next=${encodeURIComponent(current)}`
      }
    }
    return Promise.reject(err)
  }
)

export default axios
