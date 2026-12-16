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

export type PwaController = {
  applyUpdate: () => void
  promptInstall: () => Promise<boolean>
  dispose: () => void
}

export function startPwa(onChange: (state: PwaState) => void): PwaController {
  let state = initialPwaState()
  let alive = true
  let registration: ServiceWorkerRegistration | null = null
  let deferredInstall: BeforeInstallPromptEvent | null = null
  let reloading = false

  const emit = (patch: Partial<PwaState>) => {
    if (!alive) return
    state = { ...state, ...patch }
    onChange(state)
  }

  const onOnline = () => emit({ online: true })
  const onOffline = () => emit({ online: false })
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
      window.location.reload()
      return
    }
    if (registration) void verifyCache(registration)
  }

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    const swUrl = resolveAssetUrl(import.meta.env.BASE_URL, 'sw.js')
    void navigator.serviceWorker
      .register(swUrl, { scope: import.meta.env.BASE_URL })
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
              void verifyCache(reg)
            }
          })
        }
        trackInstalling(reg.installing)
        reg.addEventListener('updatefound', () => trackInstalling(reg.installing))
      })
      .catch(() => {
        /* Service worker registration is optional in unsupported contexts. */
      })
  }

  return {
    applyUpdate() {
      if (!registration?.waiting) return
      reloading = true
      registration.waiting.postMessage({ type: 'APPLY_UPDATE' })
    },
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
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      }
    },
  }
}
