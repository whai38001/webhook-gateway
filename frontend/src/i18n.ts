import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const resources = {
  zh: {
    translation: {
      app: {
        title: '标准 Webhooks 仪表盘',
        dashboard: '仪表盘',
        events: '事件',
        rules: '规则',
        login: '登录',
        logout: '退出登录',
      },
      dashboard: {
        realtime: '实时监控',
        range: '范围',
        byType: '按类型统计',
        simulate: '模拟 20 条事件',
      },
      events: {
        title: '事件列表',
        filterType: '按类型过滤',
        search: '搜索 id/类型/内容',
        refresh: '刷新',
        auto: '自动刷新',
      },
      login: {
        email: '邮箱',
        password: '密码',
        submit: '登录',
      }
    }
  }
}

i18n.use(initReactI18next).init({
  resources,
  lng: 'zh',
  fallbackLng: 'zh',
  interpolation: { escapeValue: false },
})

export default i18n
