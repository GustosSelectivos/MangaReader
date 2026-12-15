<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { TRACKING_STATUSES, MEDIA_TYPES, useTrackingStore } from '../stores/trackingStore'
import TrackingModal from '../components/TrackingModal.vue'

const router = useRouter()
const tracking = useTrackingStore()

const activeTab = ref('all')
const search = ref('')
const typeFilter = ref('')
const listFilter = ref('')
const sortBy = ref('status_desc')

const modalOpen = ref(false)
const editingEntry = ref(null)
const fileInput = ref(null)
const feedback = ref('')

const statusMap = Object.fromEntries(TRACKING_STATUSES.map(s => [s.id, s]))

const filteredEntries = computed(() => {
  const q = search.value.trim().toLowerCase()
  let list = tracking.entries.filter(e => {
    if (activeTab.value !== 'all' && e.status !== activeTab.value) return false
    if (typeFilter.value && e.type !== typeFilter.value) return false
    if (listFilter.value && e.list !== listFilter.value) return false
    if (q) {
      const hay = `${e.title} ${e.notes || ''} ${e.sourcePlatform || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  list = [...list]
  if (sortBy.value === 'title_asc') list.sort((a, b) => a.title.localeCompare(b.title))
  else if (sortBy.value === 'title_desc') list.sort((a, b) => b.title.localeCompare(a.title))
  else if (sortBy.value === 'chapter_desc') list.sort((a, b) => (b.chapter || 0) - (a.chapter || 0))
  else if (sortBy.value === 'rating_desc') list.sort((a, b) => (b.rating || 0) - (a.rating || 0))
  else list.sort((a, b) => String(b.statusUpdatedAt || '').localeCompare(String(a.statusUpdatedAt || '')))

  return list
})

function openNew() {
  editingEntry.value = null
  modalOpen.value = true
}

function openEdit(entry) {
  editingEntry.value = entry
  modalOpen.value = true
}

function goToReader(entry) {
  router.push({ name: 'reader', params: { slug: entry.mangaSlug || String(entry.mangaId) } })
}

function exportJson() {
  const json = tracking.exportBackupJson()
  const blob = new Blob([json], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `mangatrack_backup_${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

function triggerImport() {
  fileInput.value?.click()
}

function onImportFile(evt) {
  const file = evt.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const count = tracking.importBackupJson(String(reader.result || ''))
      feedback.value = `Se importaron ${count} obras correctamente.`
      setTimeout(() => { feedback.value = '' }, 4000)
    } catch (e) {
      alert(e?.message || 'Archivo inválido')
    } finally {
      evt.target.value = ''
    }
  }
  reader.readAsText(file)
}
</script>

<template>
  <div class="tracking-page container py-3">
    <div class="trk-header">
      <div>
        <h2 class="m-0">Mi Seguimiento</h2>
        <small class="text-muted">Biblioteca personal privada · funciona con obras de MangaAPI o externas</small>
      </div>
      <div class="trk-actions">
        <button class="btn btn-primary" @click="openNew">+ Agregar obra</button>
        <button class="btn btn-outline-secondary" @click="exportJson" title="Exportar respaldo JSON">Exportar</button>
        <button class="btn btn-outline-secondary" @click="triggerImport" title="Importar respaldo JSON (compatible con BibliotecaMangas)">Importar</button>
        <input ref="fileInput" type="file" accept="application/json,.json" class="d-none" @change="onImportFile" />
      </div>
    </div>

    <div v-if="feedback" class="alert alert-success py-2 mt-2">{{ feedback }}</div>

    <!-- Stats bar (BibliotecaMangas) -->
    <div class="stats-bar mt-3">
      <div class="stat-pill"><strong>{{ tracking.stats.total }}</strong><span>Total</span></div>
      <div class="stat-pill"><strong style="color:#3b82f6">{{ tracking.stats.reading }}</strong><span>Leyendo</span></div>
      <div class="stat-pill"><strong style="color:#10b981">{{ tracking.stats.completed }}</strong><span>Completado</span></div>
      <div class="stat-pill"><strong style="color:#f59e0b">{{ tracking.stats.paused }}</strong><span>En pausa</span></div>
      <div class="stat-pill"><strong style="color:#8b5cf6">{{ tracking.stats.pending }}</strong><span>Pendiente</span></div>
      <div class="stat-pill"><strong style="color:#ef4444">{{ tracking.stats.dropped }}</strong><span>Abandonado</span></div>
    </div>

    <!-- Category Tabs -->
    <div class="trk-tabs mt-3">
      <button class="trk-tab" :class="{ active: activeTab === 'all' }" @click="activeTab = 'all'">Todas</button>
      <button
        v-for="s in TRACKING_STATUSES"
        :key="s.id"
        class="trk-tab"
        :class="{ active: activeTab === s.id }"
        @click="activeTab = s.id"
      >{{ s.label }}</button>
    </div>

    <!-- Filters -->
    <div class="trk-filters mt-3">
      <input v-model="search" type="search" class="form-control" placeholder="Buscar en tu seguimiento..." />
      <select v-model="typeFilter" class="form-select">
        <option value="">Todos los tipos</option>
        <option v-for="t in MEDIA_TYPES" :key="t.id" :value="t.id">{{ t.label }}</option>
      </select>
      <select v-model="listFilter" class="form-select">
        <option value="">Todas las listas</option>
        <option v-for="l in tracking.customLists" :key="l" :value="l">{{ l }}</option>
      </select>
      <select v-model="sortBy" class="form-select">
        <option value="status_desc">Más recientes</option>
        <option value="title_asc">Título (A-Z)</option>
        <option value="title_desc">Título (Z-A)</option>
        <option value="chapter_desc">Mayor capítulo</option>
        <option value="rating_desc">Mejor valorados</option>
      </select>
    </div>

    <!-- Grid -->
    <div v-if="filteredEntries.length === 0" class="empty-box mt-4">
      <p class="mb-2">No hay obras en esta vista todavía.</p>
      <button class="btn btn-primary btn-sm" @click="openNew">Registrar primera obra</button>
    </div>

    <div v-else class="trk-grid mt-3">
      <article v-for="entry in filteredEntries" :key="entry.id" class="trk-card">
        <div class="trk-cover" @click="openEdit(entry)">
          <img v-if="entry.coverUrl" :src="entry.coverUrl" :alt="entry.title" loading="lazy" />
          <div v-else class="trk-cover-placeholder">
            <span>{{ (entry.type || 'M').slice(0, 2).toUpperCase() }}</span>
          </div>
          <span class="trk-status-badge" :style="{ background: statusMap[entry.status]?.color || '#64748b' }">
            {{ statusMap[entry.status]?.label || entry.status }}
          </span>
          <span v-if="entry.mangaId" class="trk-linked-badge" title="Disponible en MangaAPI">MangaAPI</span>
        </div>

        <div class="trk-body">
          <h6 class="trk-title text-truncate" :title="entry.title" @click="openEdit(entry)">{{ entry.title }}</h6>
          <div class="trk-meta">
            <span class="text-uppercase">{{ entry.type }}</span>
            <span v-if="entry.rating">★ {{ entry.rating }}/5</span>
          </div>
          <div v-if="entry.list || entry.sourcePlatform" class="trk-tags">
            <span v-if="entry.list" class="trk-tag">📁 {{ entry.list }}</span>
            <span v-if="entry.sourcePlatform" class="trk-tag">{{ entry.sourcePlatform }}</span>
          </div>

          <div class="trk-progress mt-auto">
            <div class="d-flex align-items-center gap-1">
              <button class="btn btn-sm btn-outline-secondary px-2" @click.stop="tracking.adjustChapter(entry.id, -1)">-</button>
              <span class="trk-ch">Cap. {{ entry.chapter || 0 }}<template v-if="entry.totalChapters"> / {{ entry.totalChapters }}</template></span>
              <button class="btn btn-sm btn-outline-secondary px-2" @click.stop="tracking.adjustChapter(entry.id, 1)">+</button>
            </div>
            <button v-if="entry.mangaId" class="btn btn-sm btn-primary" @click.stop="goToReader(entry)">Leer</button>
          </div>
        </div>
      </article>
    </div>

    <TrackingModal :open="modalOpen" :entry="editingEntry" @close="modalOpen = false" />
  </div>
</template>

<style scoped>
.trk-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; }
.trk-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.stats-bar { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.stat-pill {
  background: var(--ztmo-card, #0f1b26);
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.08));
  border-radius: 8px;
  padding: 0.45rem 0.85rem;
  display: flex; align-items: baseline; gap: 0.4rem;
  font-size: 0.85rem;
}
.trk-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.trk-tab {
  background: var(--ztmo-card, #0f1b26);
  color: inherit;
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.1));
  border-radius: 999px;
  padding: 0.35rem 0.9rem;
  font-size: 0.85rem;
  cursor: pointer;
}
.trk-tab.active { background: var(--ztmo-accent, #2957ba); color: #fff; border-color: transparent; }
.trk-filters { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 0.5rem; }
@media (max-width: 768px) { .trk-filters { grid-template-columns: 1fr 1fr; } }
.trk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 1rem; }
.trk-card {
  background: var(--ztmo-card, #0f1b26);
  border: 1px solid var(--ztmo-border, rgba(255,255,255,0.08));
  border-radius: 10px;
  overflow: hidden;
  display: flex; flex-direction: column;
}
.trk-cover { position: relative; aspect-ratio: 2 / 3; cursor: pointer; background: #141c2b; overflow: hidden; }
.trk-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.trk-cover-placeholder {
  width: 100%; height: 100%;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.75rem; font-weight: 700; color: var(--muted, #9aa6b2);
}
.trk-status-badge {
  position: absolute; top: 8px; left: 8px;
  font-size: 0.7rem; font-weight: 600; color: #fff;
  padding: 2px 8px; border-radius: 999px;
}
.trk-linked-badge {
  position: absolute; top: 8px; right: 8px;
  font-size: 0.65rem; font-weight: 700; color: #fff;
  background: rgba(16, 185, 129, 0.9);
  padding: 2px 6px; border-radius: 4px;
}
.trk-body { padding: 0.7rem; display: flex; flex-direction: column; gap: 0.35rem; flex: 1; }
.trk-title { margin: 0; cursor: pointer; font-weight: 600; }
.trk-meta { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--muted, #9aa6b2); }
.trk-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.trk-tag {
  font-size: 0.7rem; padding: 1px 6px; border-radius: 4px;
  background: var(--ztmo-soft-overlay, rgba(255,255,255,0.06));
}
.trk-progress { display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; padding-top: 0.4rem; }
.trk-ch { font-size: 0.8rem; font-weight: 600; min-width: 52px; text-align: center; }
.empty-box {
  text-align: center; padding: 2.5rem 1rem;
  border: 1px dashed var(--ztmo-border, rgba(255,255,255,0.15));
  border-radius: 10px;
}
</style>
