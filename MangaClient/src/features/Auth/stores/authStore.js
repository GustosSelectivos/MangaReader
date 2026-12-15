// ponytail: sin pinia. Estado compartido con refs globales de Vue.
// Misma API pública que antes — ningún consumidor necesita cambiar.
import { ref, computed, reactive } from 'vue'
import api from '@/services/api'

const token = ref(localStorage.getItem('auth_token') || '')
const user = ref(JSON.parse(localStorage.getItem('auth_user') || 'null'))
const permissions = ref(JSON.parse(localStorage.getItem('auth_permissions') || '[]'))
const loading = ref(false)
const error = ref(null)
const showNsfw = ref(localStorage.getItem('show_nsfw') === 'true')
let sessionVerified = false

function toggleNsfw() {
  showNsfw.value = !showNsfw.value
  localStorage.setItem('show_nsfw', String(showNsfw.value))
}

const isAuthenticated = computed(() => !!token.value)

async function verifySession(force = false) {
  if (!token.value) return false
  if (sessionVerified && !force) return true
  try {
    const { data } = await api.get('auth/me')
    if (!data?.authenticated) {
      logout(false)
      return false
    }
    user.value = {
      id: data.id,
      username: data.username,
      email: data.email,
      is_staff: data.is_staff,
      is_superuser: data.is_superuser,
      groups: data.groups || [],
      profile: data.profile,
    }
    persist()
    sessionVerified = true
    return true
  } catch {
    logout(false)
    return false
  }
}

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
    await verifySession(true)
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

function logout(notifyServer = true) {
  if (notifyServer && token.value) {
    api.post('auth/logout').catch(() => {})
  }
  sessionVerified = false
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
const store = reactive({ token, user, permissions, loading, error, isAuthenticated, showNsfw, toggleNsfw, login, logout, verifySession })

export function useAuthStore() {
  return store
}
