<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/features/Auth/stores/authStore'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const username = ref('')
const password = ref('')
const showPw = ref(false)

async function submit() {
  const ok = await auth.login(username.value.trim(), password.value)
  if (ok) {
    const redirect = route.query.redirect || '/'
    router.replace(String(redirect))
  }
}
</script>

<template>
  <div class="login-view container">
    <div class="restricted-card">
      <div class="restricted-badge">Plataforma privada</div>
      <h1 class="restricted-title">Acceso solo por invitación</h1>
      <p class="restricted-subtitle">
        MangaCliente es una plataforma privada. Necesitas una cuenta autorizada para acceder a la biblioteca de lectura y a tu seguimiento personal.
      </p>
      <form @submit.prevent="submit" class="v-stack gap-3 form-box">
        <div>
          <label class="form-label">Usuario</label>
          <input v-model="username" type="text" class="form-control" required autocomplete="username" />
        </div>
        <div>
          <label class="form-label">Contraseña</label>
          <div class="input-group">
            <input :type="showPw ? 'text' : 'password'" v-model="password" class="form-control" required autocomplete="current-password" />
            <button class="btn btn-outline-secondary" type="button" @click="showPw = !showPw">{{ showPw ? 'Ocultar' : 'Mostrar' }}</button>
          </div>
        </div>
        <div v-if="auth.error" class="alert alert-danger py-2">{{ auth.error }}</div>
        <button class="btn btn-primary w-100" :disabled="auth.loading">
          {{ auth.loading ? 'Verificando...' : 'Entrar con cuenta autorizada' }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.v-stack { display:flex; flex-direction:column; }
.gap-3 { gap:1rem; }
.login-view { min-height: 90vh; display:flex; align-items:center; justify-content:center; padding: 1.5rem 1rem; }
.restricted-card {
  width: 100%;
  max-width: 460px;
  background: var(--ztmo-card, #0f1b26);
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.1));
  border-radius: 12px;
  padding: 2rem;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.35);
}
.restricted-badge {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #fff;
  background: var(--ztmo-accent, #2957ba);
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  margin-bottom: 0.75rem;
}
.restricted-title { font-size: 1.5rem; font-weight: 700; margin-bottom: 0.5rem; }
.restricted-subtitle { color: var(--muted, #9aa6b2); font-size: 0.92rem; margin-bottom: 1.5rem; }
.form-box { width:100%; }
</style>

