<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listMangas } from '@/services/mangaService'
import { TRACKING_STATUSES, MEDIA_TYPES, useTrackingStore } from '../stores/trackingStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  entry: { type: Object, default: null },
})

const emit = defineEmits(['close', 'saved'])
const router = useRouter()
const tracking = useTrackingStore()

const form = ref(emptyForm())
const newListName = ref('')
const apiQuery = ref('')
const apiResults = ref([])
const searchingApi = ref(false)

function emptyForm() {
  return {
    id: null,
    title: '',
    type: 'manga',
    status: 'reading',
    chapter: 0,
    totalChapters: '',
    rating: 0,
    list: '',
    coverUrl: '',
    sourcePlatform: '',
    sourceUrl: '',
    notes: '',
    mangaId: null,
    mangaSlug: null,
  }
}

watch(
  () => [props.open, props.entry],
  ([isOpen]) => {
    if (!isOpen) return
    apiResults.value = []
    apiQuery.value = ''
    newListName.value = ''
    if (props.entry) {
      form.value = {
        ...emptyForm(),
        ...props.entry,
        totalChapters: props.entry.totalChapters ?? '',
      }
    } else {
      form.value = emptyForm()
    }
  },
  { immediate: true }
)

function adjustChapter(delta) {
  form.value.chapter = Math.max(0, (Number(form.value.chapter) || 0) + delta)
}

function addCustomList() {
  const name = newListName.value.trim()
  if (!name) return
  tracking.createList(name)
  form.value.list = name
  newListName.value = ''
}

async function searchMangaApi() {
  const q = apiQuery.value.trim()
  if (!q) return
  searchingApi.value = true
  try {
    apiResults.value = await listMangas({ search: q, page_size: 8 })
  } finally {
    searchingApi.value = false
  }
}

function linkMangaApi(m) {
  form.value.mangaId = m.id
  form.value.mangaSlug = m.slug || String(m.id)
  if (!form.value.title) form.value.title = m.titulo || m.title || ''
  if (!form.value.coverUrl && (m.cover_url || m.cover)) {
    form.value.coverUrl = m.cover_url || m.cover
  }
  apiResults.value = []
}

function unlinkMangaApi() {
  form.value.mangaId = null
  form.value.mangaSlug = null
}

function save() {
  if (!form.value.title.trim()) return
  const saved = tracking.upsertEntry({
    ...form.value,
    totalChapters: form.value.totalChapters ? Number(form.value.totalChapters) : null,
  })
  emit('saved', saved)
  emit('close')
}

function remove() {
  if (!form.value.id) return
  if (confirm(`¿Eliminar "${form.value.title}" de tu seguimiento?`)) {
    tracking.removeEntry(form.value.id)
    emit('close')
  }
}

function goToReader() {
  if (!form.value.mangaId && !form.value.mangaSlug) return
  emit('close')
  router.push({ name: 'reader', params: { slug: form.value.mangaSlug || String(form.value.mangaId) } })
}
</script>

<template>
  <div v-if="open" class="trk-overlay" @click.self="emit('close')">
    <div class="trk-modal" role="dialog" aria-modal="true">
      <div class="trk-modal-head">
        <h5 class="m-0">{{ form.id ? 'Editar seguimiento' : 'Registrar obra' }}</h5>
        <button type="button" class="btn-close-x" @click="emit('close')" aria-label="Cerrar">✕</button>
      </div>

      <form @submit.prevent="save" class="trk-modal-body">
        <div class="row g-2">
          <div class="col-12 col-md-8">
            <label class="form-label">Título *</label>
            <input v-model="form.title" type="text" class="form-control" required placeholder="Ej. Berserk, Solo Leveling..." />
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label">Tipo</label>
            <select v-model="form.type" class="form-select">
              <option v-for="t in MEDIA_TYPES" :key="t.id" :value="t.id">{{ t.label }}</option>
            </select>
          </div>
        </div>

        <div class="row g-2 mt-1">
          <div class="col-12 col-md-5">
            <label class="form-label">Estado</label>
            <select v-model="form.status" class="form-select">
              <option v-for="s in TRACKING_STATUSES" :key="s.id" :value="s.id">{{ s.label }}</option>
            </select>
          </div>
          <div class="col-7 col-md-4">
            <label class="form-label">Capítulo actual</label>
            <div class="input-group">
              <button type="button" class="btn btn-outline-secondary" @click="adjustChapter(-1)">-</button>
              <input v-model.number="form.chapter" type="number" min="0" class="form-control text-center" />
              <button type="button" class="btn btn-outline-secondary" @click="adjustChapter(1)">+</button>
            </div>
          </div>
          <div class="col-5 col-md-3">
            <label class="form-label">Total caps</label>
            <input v-model="form.totalChapters" type="number" min="0" class="form-control" placeholder="Opcional" />
          </div>
        </div>

        <div class="row g-2 mt-1 align-items-end">
          <div class="col-12 col-md-5">
            <label class="form-label">Valoración</label>
            <div class="stars-row">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                class="star-btn"
                :class="{ active: n <= form.rating }"
                @click="form.rating = form.rating === n ? 0 : n"
              >★</button>
            </div>
          </div>
          <div class="col-12 col-md-7">
            <label class="form-label">Lista personalizada</label>
            <div class="input-group">
              <select v-model="form.list" class="form-select">
                <option value="">Ninguna</option>
                <option v-for="l in tracking.customLists" :key="l" :value="l">{{ l }}</option>
              </select>
              <input v-model="newListName" type="text" class="form-control" placeholder="Nueva lista..." @keydown.enter.prevent="addCustomList" />
              <button type="button" class="btn btn-outline-primary" @click="addCustomList">+</button>
            </div>
          </div>
        </div>

        <div class="row g-2 mt-1">
          <div class="col-12 col-md-6">
            <label class="form-label">Plataforma / Origen (opcional)</label>
            <input v-model="form.sourcePlatform" type="text" class="form-control" placeholder="MangaDex, Webtoon, Físico..." />
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label">URL externa o Portada (opcional)</label>
            <input v-model="form.coverUrl" type="url" class="form-control" placeholder="https://.../portada.webp" />
          </div>
        </div>

        <div class="mt-2">
          <label class="form-label">Notas personales</label>
          <textarea v-model="form.notes" rows="2" class="form-control" placeholder="Comentarios, último arco leído..."></textarea>
        </div>

        <!-- Vinculación opcional con MangaAPI -->
        <div class="api-link-box mt-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <strong>Vínculo con MangaAPI</strong>
            <div v-if="form.mangaId" class="d-flex gap-2 align-items-center">
              <span class="badge bg-success">Vinculado (#{{ form.mangaId }})</span>
              <button type="button" class="btn btn-sm btn-primary" @click="goToReader">Leer en plataforma</button>
              <button type="button" class="btn btn-sm btn-outline-danger" @click="unlinkMangaApi">Desvincular</button>
            </div>
          </div>
          <div v-if="!form.mangaId" class="input-group input-group-sm">
            <input v-model="apiQuery" type="text" class="form-control" placeholder="Buscar en MangaAPI para vincular (opcional)..." @keydown.enter.prevent="searchMangaApi" />
            <button type="button" class="btn btn-outline-secondary" :disabled="searchingApi" @click="searchMangaApi">
              {{ searchingApi ? 'Buscando...' : 'Buscar' }}
            </button>
          </div>
          <div v-if="apiResults.length" class="api-results mt-2">
            <button
              v-for="m in apiResults"
              :key="m.id"
              type="button"
              class="api-result-item"
              @click="linkMangaApi(m)"
            >
              <span>{{ m.titulo || m.title }}</span>
              <small class="text-muted">{{ m.tipo_serie || m.type || 'manga' }}</small>
            </button>
          </div>
        </div>

        <div class="trk-modal-foot mt-3">
          <button v-if="form.id" type="button" class="btn btn-outline-danger" @click="remove">Eliminar</button>
          <div class="ms-auto d-flex gap-2">
            <button type="button" class="btn btn-secondary" @click="emit('close')">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar</button>
          </div>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.trk-overlay {
  position: fixed; inset: 0; z-index: 1050;
  background: rgba(0, 0, 0, 0.7);
  display: flex; align-items: center; justify-content: center;
  padding: 1rem;
}
.trk-modal {
  width: 100%; max-width: 680px; max-height: 90vh; overflow-y: auto;
  background: var(--ztmo-card, #0f1b26);
  color: var(--ztmo-text, #e9eef6);
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.12));
  border-radius: 12px;
  padding: 1.25rem;
}
.trk-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.btn-close-x { background: transparent; border: none; color: inherit; font-size: 1.2rem; cursor: pointer; }
.stars-row { display: flex; gap: 4px; }
.star-btn { background: transparent; border: none; font-size: 1.4rem; color: var(--muted, #6d7885); cursor: pointer; padding: 0 2px; }
.star-btn.active { color: #f59e0b; }
.api-link-box {
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.1));
  background: var(--ztmo-soft-overlay, rgba(255,255,255,0.03));
}
.api-results { display: flex; flex-direction: column; gap: 4px; max-height: 150px; overflow-y: auto; }
.api-result-item {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0.4rem 0.6rem; border-radius: 6px;
  background: var(--ztmo-bg, #0b1320); color: inherit;
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.08));
  cursor: pointer; text-align: left;
}
.api-result-item:hover { border-color: var(--ztmo-accent, #2957ba); }
.trk-modal-foot { display: flex; align-items: center; gap: 0.5rem; }
</style>
