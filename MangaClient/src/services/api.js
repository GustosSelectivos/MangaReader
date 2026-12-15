/**
 * Axios API service (Adaptado para FastAPI)
 */

import axios from 'axios'

const DEFAULT_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/'

const api = axios.create({
  baseURL: DEFAULT_BASE,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token')
    // FastAPI generalmente usa Bearer para OAuth2
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const config = error?.config || {}

    // Manejo global para errores 422 de Pydantic/FastAPI
    if (status === 422) {
      console.warn('[FastAPI Validation Error]:', error.response.data?.detail)
    }

    // Si el token expiró o es inválido (excepto en login), cerrar sesión y redirigir a acceso restringido
    const reqUrl = String(config.url || '')
    if (status === 401 && !reqUrl.includes('auth/token')) {
      import('@/features/Auth/stores/authStore').then(({ useAuthStore }) => {
        try { useAuthStore().logout(false) } catch { localStorage.removeItem('auth_token') }
      }).catch(() => {
        localStorage.removeItem('auth_token')
      })
      import('@/router').then(({ default: router }) => {
        const cur = router.currentRoute.value
        if (cur?.name !== 'login') {
          router.replace({ name: 'login', query: cur?.fullPath ? { redirect: cur.fullPath } : {} })
        }
      }).catch(() => {})
    }
    return Promise.reject(error)
  }
)

export default api
