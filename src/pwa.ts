import type { Route } from './scenario'

export type PwaState = {
  supported: boolean
  online: boolean
  offlineReady: boolean
  cacheVersion: string
  cachedCount: number
  totalCount: number
  updateReady: boolean
  canInstall: boolean
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function initialPwaState(): PwaState {
  return {
    supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    offlineReady: false,
    cacheVersion: '',
    cachedCount: 0,
    totalCount: 0,
    updateReady: false,
    canInstall: false,
  }
}

/**
 * Updates are only surfaced or applied at safe exit points outside an active
 * solo cut or in-progress local match turn.
 */
export function isSafeUpdateView(view: Route['view']): boolean {
  return view === 'menu' || view === 'levels' || view === 'practice' || view === 'match-setup'
}

export function resolveAssetUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'
  return normalizedBase + path.replace(/^\//, '')
}

type CacheStatusReply = {
  version?: string
  ready?: boolean
  cached?: number
  total?: number
}

function queryWorkerStatus(worker: ServiceWorker): Promise<CacheStatusReply | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timeout = window.setTimeout(() => resolve(null), 4000)
    channel.port1.onmessage = (event) => {
      clearTimeout(timeout)
      resolve((event.data as CacheStatusReply) ?? null)
    }
    try {
      worker.postMessage({ type: 'GET_CACHE_STATUS' }, [channel.port2])
    } catch {
      clearTimeout(timeout)
      resolve(null)
    }
  })
}

export const AUTO_RELOAD_STORAGE_KEY = 'bisect:pwa-auto-reload-at'
export const AUTO_RELOAD_COOLDOWN_MS = 15_000
const UPDATE_CHECK_COOLDOWN_MS = 30_000

/**
 * Prevents automatic reload loops if a browser repeatedly reports a waiting
 * worker shortly after reloading. Manual updates bypass this guard.
 */
export function shouldAutoReloadForUpdate(
  storage: Pick<Storage, 'getItem'> | null,
  nowMs: number,
  cooldownMs = AUTO_RELOAD_COOLDOWN_MS,
): boolean {
  if (!storage) return true
  try {
    const raw = storage.getItem(AUTO_RELOAD_STORAGE_KEY)
    if (!raw) return true
    const last = Number(raw)
    if (!Number.isFinite(last)) return true
    return nowMs - last >= cooldownMs
  } catch {
    return true
  }
}

export function markAutoReloadForUpdate(
  storage: Pick<Storage, 'setItem'> | null,
  nowMs: number,
): void {
  if (!storage) return
  try {
    storage.setItem(AUTO_RELOAD_STORAGE_KEY, String(nowMs))
  } catch {
    /* Session storage may be blocked in strict privacy modes. */
  }
}

function getSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

export type PwaController = {
  applyUpdate: (options?: { auto?: boolean }) => boolean
  checkForUpdate: (force?: boolean) => void
  promptInstall: () => Promise<boolean>
  dispose: () => void
}

export function startPwa(onChange: (state: PwaState) => void): PwaController {
  let state = initialPwaState()
  let alive = true
  let registration: ServiceWorkerRegistration | null = null
  let deferredInstall: BeforeInstallPromptEvent | null = null
  let reloading = false
  let hasReloaded = false
  let lastCheckAt = 0

  const emit = (patch: Partial<PwaState>) => {
    if (!alive) return
    state = { ...state, ...patch }
    onChange(state)
  }

  const triggerReload = () => {
    if (hasReloaded) return
    hasReloaded = true
    window.location.reload()
  }

  const checkForUpdate = (force = false) => {
    if (!alive || !registration) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    const now = Date.now()
    if (!force && now - lastCheckAt < UPDATE_CHECK_COOLDOWN_MS) return
    lastCheckAt = now
    void registration.update().catch(() => {
      /* Ignore transient network failures during background update checks. */
    })
  }

  const onOnline = () => {
    emit({ online: true })
    checkForUpdate(true)
  }
  const onOffline = () => emit({ online: false })
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') checkForUpdate(false)
  }
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) checkForUpdate(true)
  }
  const onFocus = () => checkForUpdate(false)
  const onBeforeInstall = (e: Event) => {
    e.preventDefault()
    deferredInstall = e as BeforeInstallPromptEvent
    emit({ canInstall: true })
  }
  const onInstalled = () => {
    deferredInstall = null
    emit({ canInstall: false })
  }

  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('beforeinstallprompt', onBeforeInstall)
  window.addEventListener('appinstalled', onInstalled)

  async function verifyCache(reg: ServiceWorkerRegistration) {
    const worker = reg.active ?? navigator.serviceWorker.controller
    if (!worker) return
    const reply = await queryWorkerStatus(worker)
    if (!alive || !reply) return
    emit({
      offlineReady: Boolean(reply.ready),
      cacheVersion: typeof reply.version === 'string' ? reply.version : '',
      cachedCount: typeof reply.cached === 'number' ? reply.cached : 0,
      totalCount: typeof reply.total === 'number' ? reply.total : 0,
    })
  }

  const onControllerChange = () => {
    if (reloading) {
      triggerReload()
      return
    }
    if (registration) void verifyCache(registration)
  }

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    const swUrl = resolveAssetUrl(import.meta.env.BASE_URL, 'sw.js')
    void navigator.serviceWorker
      .register(swUrl, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      })
      .then((reg) => {
        if (!alive) return
        registration = reg
        if (reg.waiting && navigator.serviceWorker.controller) {
          emit({ updateReady: true })
        }
        if (reg.active) {
          void verifyCache(reg)
        }
        const trackInstalling = (sw: ServiceWorker | null) => {
          if (!sw) return
          sw.addEventListener('statechange', () => {
            if (!alive) return
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              emit({ updateReady: true })
            } else if (sw.state === 'activated') {
              if (reloading) {
                triggerReload()
                return
              }
              void verifyCache(reg)
            }
          })
        }
        trackInstalling(reg.installing)
        reg.addEventListener('updatefound', () => trackInstalling(reg.installing))
        checkForUpdate(true)
      })
      .catch(() => {
        /* Service worker registration is optional in unsupported contexts. */
      })
  }

  return {
    applyUpdate(options) {
      const waiting = registration?.waiting
      if (!waiting || reloading) return false
      if (options?.auto) {
        const storage = getSessionStorage()
        const now = Date.now()
        if (!shouldAutoReloadForUpdate(storage, now)) return false
        markAutoReloadForUpdate(storage, now)
      }
      reloading = true
      waiting.addEventListener('statechange', () => {
        if (reloading && waiting.state === 'activated') triggerReload()
      })
      waiting.postMessage({ type: 'APPLY_UPDATE' })
      return true
    },
    checkForUpdate,
    async promptInstall() {
      if (!deferredInstall) return false
      try {
        await deferredInstall.prompt()
        const choice = await deferredInstall.userChoice
        if (choice.outcome === 'accepted') {
          deferredInstall = null
          emit({ canInstall: false })
          return true
        }
      } catch {
        /* Prompt dismissed or unsupported. */
      }
      return false
    },
    dispose() {
      alive = false
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      }
    },
  }
}
