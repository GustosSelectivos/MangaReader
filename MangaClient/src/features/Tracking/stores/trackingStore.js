import { ref, computed, watch, reactive } from 'vue'
import { useAuthStore } from '@/features/Auth/stores/authStore'

export const TRACKING_STATUSES = [
  { id: 'pending', label: 'Pendiente', color: '#8b5cf6' },
  { id: 'reading', label: 'Leyendo', color: '#3b82f6' },
  { id: 'completed', label: 'Completado', color: '#10b981' },
  { id: 'paused', label: 'En pausa', color: '#f59e0b' },
  { id: 'dropped', label: 'Abandonado', color: '#ef4444' },
]

export const MEDIA_TYPES = [
  { id: 'manga', label: 'Manga' },
  { id: 'manhwa', label: 'Manhwa' },
  { id: 'manhua', label: 'Manhua' },
  { id: 'comic', label: 'Cómic' },
  { id: 'one_shot', label: 'One Shot' },
  { id: 'novel', label: 'Novela' },
  { id: 'doujinshi', label: 'Doujinshi' },
]

const STATUS_SET = new Set(TRACKING_STATUSES.map(s => s.id))

function storageKeys(userKey) {
  return {
    entries: `mangaclient_tracking_v1:${userKey}`,
    lists: `mangaclient_lists_v1:${userKey}`,
  }
}

function makeId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `trk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

const entries = ref([])
const customLists = ref([])
let activeUserKey = ''

function resolveUserKey(auth) {
  if (!auth.isAuthenticated || !auth.user) return ''
  return String(auth.user.id || auth.user.username || '').trim()
}

function loadForUser(userKey) {
  activeUserKey = userKey
  if (!userKey) {
    entries.value = []
    customLists.value = []
    return
  }
  const keys = storageKeys(userKey)
  try {
    const raw = JSON.parse(localStorage.getItem(keys.entries) || '[]')
    entries.value = Array.isArray(raw) ? raw : []
  } catch {
    entries.value = []
  }
  try {
    const rawLists = JSON.parse(localStorage.getItem(keys.lists) || '[]')
    customLists.value = Array.isArray(rawLists) ? rawLists : []
  } catch {
    customLists.value = []
  }
}

function persistEntries() {
  if (!activeUserKey) return
  localStorage.setItem(storageKeys(activeUserKey).entries, JSON.stringify(entries.value))
}

function persistLists() {
  if (!activeUserKey) return
  localStorage.setItem(storageKeys(activeUserKey).lists, JSON.stringify(customLists.value))
}

const stats = computed(() => {
  const s = { total: entries.value.length, reading: 0, completed: 0, paused: 0, pending: 0, dropped: 0 }
  for (const e of entries.value) {
    if (e.status in s) s[e.status]++
  }
  return s
})

function findByMangaApi(mangaId, slug = null) {
  const idStr = mangaId != null ? String(mangaId) : null
  const slugStr = slug ? String(slug) : null
  return entries.value.find(e =>
    (idStr && e.mangaId != null && String(e.mangaId) === idStr) ||
    (slugStr && e.mangaSlug && String(e.mangaSlug) === slugStr)
  ) || null
}

function upsertEntry(payload) {
  const now = new Date().toISOString()
  const status = STATUS_SET.has(payload.status) ? payload.status : 'pending'

  // Deduplicate by id or linked MangaAPI id/slug
  let existing = payload.id ? entries.value.find(e => e.id === payload.id) : null
  if (!existing && (payload.mangaId != null || payload.mangaSlug)) {
    existing = findByMangaApi(payload.mangaId, payload.mangaSlug)
  }

  if (existing) {
    Object.assign(existing, {
      ...payload,
      id: existing.id,
      status,
      chapter: Math.max(0, Number(payload.chapter ?? existing.chapter) || 0),
      totalChapters: payload.totalChapters !== undefined ? (Number(payload.totalChapters) || null) : existing.totalChapters,
      rating: Math.min(5, Math.max(0, Number(payload.rating ?? existing.rating) || 0)),
      statusUpdatedAt: now,
    })
    persistEntries()
    return existing
  }

  const created = {
    id: makeId(),
    title: String(payload.title || 'Sin título').trim(),
    type: payload.type || 'manga',
    status,
    chapter: Math.max(0, Number(payload.chapter) || 0),
    totalChapters: Number(payload.totalChapters) || null,
    rating: Math.min(5, Math.max(0, Number(payload.rating) || 0)),
    notes: payload.notes ? String(payload.notes) : '',
    list: payload.list ? String(payload.list).trim() : '',
    coverUrl: payload.coverUrl ? String(payload.coverUrl).trim() : '',
    sourcePlatform: payload.sourcePlatform ? String(payload.sourcePlatform).trim() : '',
    sourceUrl: payload.sourceUrl ? String(payload.sourceUrl).trim() : '',
    mangaId: payload.mangaId ?? null,
    mangaSlug: payload.mangaSlug ?? null,
    lastChapterId: payload.lastChapterId ?? null,
    createdAt: now,
    statusUpdatedAt: now,
  }
  entries.value.unshift(created)
  persistEntries()
  return created
}

function removeEntry(id) {
  const idx = entries.value.findIndex(e => e.id === id)
  if (idx !== -1) {
    entries.value.splice(idx, 1)
    persistEntries()
  }
}

function adjustChapter(id, delta) {
  const item = entries.value.find(e => e.id === id)
  if (!item) return null
  item.chapter = Math.max(0, (Number(item.chapter) || 0) + delta)
  item.statusUpdatedAt = new Date().toISOString()
  persistEntries()
  return item
}

function setRating(id, rating) {
  const item = entries.value.find(e => e.id === id)
  if (!item) return null
  item.rating = Math.min(5, Math.max(0, Number(rating) || 0))
  item.statusUpdatedAt = new Date().toISOString()
  persistEntries()
  return item
}

function syncReadingProgress(manga, chapterNumber, chapterId = null) {
  if (!manga) return null
  const existing = findByMangaApi(manga.id, manga.slug)
  if (!existing) return null
  const chNum = Number(chapterNumber) || 0
  if (chNum > (Number(existing.chapter) || 0)) {
    existing.chapter = chNum
  }
  if (chapterId != null) existing.lastChapterId = chapterId
  if (existing.status === 'pending') existing.status = 'reading'
  existing.statusUpdatedAt = new Date().toISOString()
  persistEntries()
  return existing
}

function createList(name) {
  const clean = String(name || '').trim()
  if (!clean || customLists.value.includes(clean)) return false
  customLists.value.push(clean)
  persistLists()
  return true
}

function deleteList(name) {
  customLists.value = customLists.value.filter(l => l !== name)
  for (const e of entries.value) {
    if (e.list === name) e.list = ''
  }
  persistLists()
  persistEntries()
}

function exportBackupJson() {
  const out = {
    version: 3,
    source: 'MangaClient',
    date: new Date().toISOString(),
    lists: customLists.value,
    entries: entries.value,
  }
  return JSON.stringify(out, null, 2)
}

function importBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText)
  let importedCount = 0

  if (Array.isArray(parsed?.lists)) {
    for (const l of parsed.lists) createList(l)
  }

  // Formato MangaClient v3
  if (Array.isArray(parsed?.entries)) {
    for (const item of parsed.entries) {
      if (!item?.title) continue
      upsertEntry(item)
      importedCount++
    }
    return importedCount
  }

  // Compatibilidad con backups v2 de BibliotecaMangas
  if (parsed?.tracking && typeof parsed.tracking === 'object') {
    for (const [id, data] of Object.entries(parsed.tracking)) {
      upsertEntry({
        title: data.customTitle || `Serie #${id}`,
        status: STATUS_SET.has(data.status) ? data.status : 'pending',
        rating: data.rating || 0,
        chapter: data.chapter || 0,
        notes: data.notes || '',
        list: data.list || '',
        coverUrl: data.customCover || '',
      })
      if (data.list) createList(data.list)
      importedCount++
    }
    return importedCount
  }

  throw new Error('Formato de respaldo no reconocido')
}

let watcherInitialized = false

export function useTrackingStore() {
  const auth = useAuthStore()
  if (!watcherInitialized) {
    watcherInitialized = true
    loadForUser(resolveUserKey(auth))
    watch(
      () => resolveUserKey(auth),
      (nextKey) => {
        if (nextKey !== activeUserKey) loadForUser(nextKey)
      }
    )
  }

  return reactive({
    entries,
    customLists,
    stats,
    findByMangaApi,
    upsertEntry,
    removeEntry,
    adjustChapter,
    setRating,
    syncReadingProgress,
    createList,
    deleteList,
    exportBackupJson,
    importBackupJson,
  })
}
