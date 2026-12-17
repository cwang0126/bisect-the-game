import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

const PUBLIC_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
]

const PUBLIC_CONTENT_ASSETS = [
  './icons/maskable-512.png',
  './seaside.jpg',
  './seaside-tall.jpg',
  './wood.jpg',
  './ink-rind.jpg',
  './logo.png',
]

function bisectPwaPlugin(): Plugin {
  return {
    name: 'bisect-pwa-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const shellSet = new Set<string>(PUBLIC_SHELL_ASSETS)
      const contentSet = new Set<string>(PUBLIC_CONTENT_ASSETS)
      const hash = createHash('sha256')
      hash.update(pkg.version)

      const entries = Object.values(bundle).sort((a, b) => a.fileName.localeCompare(b.fileName))
      for (const item of entries) {
        if (item.fileName.endsWith('.map')) continue
        if (item.fileName === 'sw.js' || item.fileName === 'offline-manifest.json') continue
        const rel = './' + item.fileName.replace(/^\.\//, '')
        hash.update(rel)
        if (item.type === 'chunk') {
          hash.update(item.code)
          if (item.isEntry) shellSet.add(rel)
          else contentSet.add(rel)
        } else {
          hash.update(typeof item.source === 'string' ? item.source : Buffer.from(item.source))
          if (rel.endsWith('.css') && rel.includes('index')) shellSet.add(rel)
          else if (rel !== './index.html') contentSet.add(rel)
        }
      }

      for (const s of shellSet) contentSet.delete(s)
      const shellAssets = [...shellSet]
      const contentAssets = [...contentSet]
      const allAssets = [...shellAssets, ...contentAssets]
      const digest = hash.digest('hex').slice(0, 8)
      const version = `bisect-${pkg.version}-${digest}`
      const cacheName = `bisect-cache-${version}`

      const manifestJson = JSON.stringify(
        {
          version,
          appVersion: pkg.version,
          shell: shellAssets,
          content: contentAssets,
          all: allAssets,
        },
        null,
        2,
      )

      const swSource = `// Bisect offline service worker (${version})
const CACHE_VERSION = ${JSON.stringify(version)}
const CACHE_NAME = ${JSON.stringify(cacheName)}
const SHELL_ASSETS = ${JSON.stringify(shellAssets)}
const CONTENT_ASSETS = ${JSON.stringify(contentAssets)}
const ALL_ASSETS = [...SHELL_ASSETS, ...CONTENT_ASSETS]

function resolveUrl(rel) {
  return new URL(rel, self.registration.scope).href
}

async function precacheGroup(cache, urls) {
  const batchSize = 6
  for (let i = 0; i < urls.length; i += batchSize) {
    const slice = urls.slice(i, i + batchSize)
    await Promise.all(
      slice.map(async (rel) => {
        const href = resolveUrl(rel)
        const response = await fetch(href, { cache: 'reload' })
        if (!response.ok) throw new Error('Failed to cache ' + rel + ' (' + response.status + ')')
        await cache.put(href, response.clone())
      }),
    )
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      await precacheGroup(cache, SHELL_ASSETS)
      await precacheGroup(cache, CONTENT_ASSETS)
      // Activate immediately only on first install; keep waiting on updates so active games are never disrupted.
      if (!self.registration.active) {
        await self.skipWaiting()
      }
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith('bisect-cache-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'APPLY_UPDATE') {
    event.waitUntil(self.skipWaiting())
    return
  }
  if (data.type === 'GET_CACHE_STATUS' && event.ports && event.ports[0]) {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        let cached = 0
        for (const rel of ALL_ASSETS) {
          const hit = await cache.match(resolveUrl(rel))
          if (hit) cached++
        }
        event.ports[0].postMessage({
          version: CACHE_VERSION,
          ready: cached === ALL_ASSETS.length && ALL_ASSETS.length > 0,
          cached,
          total: ALL_ASSETS.length,
        })
      })(),
    )
  }
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (!url.href.startsWith(self.registration.scope)) return

  if (url.pathname.endsWith('/sw.js')) return

  if (url.pathname.endsWith('/offline-manifest.json')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        try {
          const fresh = await fetch(req, { cache: 'no-cache' })
          if (fresh.ok && fresh.type === 'basic') {
            cache.put(req, fresh.clone()).catch(() => {})
          }
          return fresh
        } catch {
          const hit = await cache.match(req)
          if (hit) return hit
          throw new Error('offline-manifest unavailable offline')
        }
      })(),
    )
    return
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        const cachedIndex =
          (await cache.match(resolveUrl('./index.html'))) ||
          (await cache.match(resolveUrl('./')))
        if (cachedIndex) return cachedIndex
        return fetch(req)
      })(),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      const hit = await cache.match(req)
      if (hit) return hit
      const cleanUrl = new URL(req.url)
      cleanUrl.search = ''
      const cleanHit = await cache.match(cleanUrl.href)
      if (cleanHit) return cleanHit
      const response = await fetch(req)
      if (response.ok && response.type === 'basic') {
        cache.put(req, response.clone()).catch(() => {})
      }
      return response
    })(),
  )
})
`

      this.emitFile({
        type: 'asset',
        fileName: 'offline-manifest.json',
        source: manifestJson,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      })
    },
  }
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [bisectPwaPlugin()],
  build: {
    emptyOutDir: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/@dimforge/')) return 'physics'
          if (id.includes('/three/') && !id.endsWith('/OrbitControls.js')) return 'graphics'
        },
      },
    },
  },
})
