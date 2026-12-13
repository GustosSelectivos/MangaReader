// ponytail: sin pinia. Estado compartido con refs globales de Vue.
// Misma API pública que antes — ningún consumidor necesita cambiar.
import { ref, computed, reactive } from 'vue'
import api from '@/services/api'

const token = ref(localStorage.getItem('auth_token') || '')
const user = ref(JSON.parse(localStorage.getItem('auth_user') || 'null'))
const permissions = ref(JSON.parse(localStorage.getItem('auth_permissions') || '[]'))
const loading = ref(false)
const error = ref(null)

const isAuthenticated = computed(() => !!token.value)

async function login(username, password) {
  loading.value = true
  error.value = null
  try {
    const body = new URLSearchParams({ username, password })
    const { data } = await api.post('auth/token', body, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    token.value = data?.access || data?.token || data?.key || ''
    if (!token.value) throw new Error('Token inválido')
    user.value = { username, ...('user' in (data || {}) ? data.user : {}) }
    persist()
    try { api.defaults.headers.common['Authorization'] = `Bearer ${token.value}` } catch {}
    try {
      const rPerm = await api.get('auth/permissions')
      permissions.value = rPerm?.data?.permissions || []
      localStorage.setItem('auth_permissions', JSON.stringify(permissions.value))
    } catch {
      permissions.value = []
      try { localStorage.removeItem('auth_permissions') } catch {}
    }
    return true
  } catch (e) {
    error.value = e?.response?.data?.detail || e.message || 'Error de autenticación'
    return false
  } finally {
    loading.value = false
  }
}

function logout() {
  token.value = ''
  user.value = null
  permissions.value = []
  localStorage.removeItem('auth_token')
  localStorage.removeItem('auth_user')
  localStorage.removeItem('auth_permissions')
  try { delete api.defaults.headers.common['Authorization'] } catch {}
}

function persist() {
  if (token.value) localStorage.setItem('auth_token', token.value)
  if (user.value) localStorage.setItem('auth_user', JSON.stringify(user.value))
  if (permissions.value) localStorage.setItem('auth_permissions', JSON.stringify(permissions.value))
}

// reactive() unwraps refs for all consumers (LoginView, NavBar, HomeView)
const store = reactive({ token, user, permissions, loading, error, isAuthenticated, login, logout })

export function useAuthStore() {
  return store
}
