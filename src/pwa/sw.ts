/// <reference lib="webworker" />
// Saját service worker: az app összes fájlját elmenti, és addig a régi verziót
// szolgálja ki, amíg a felhasználó meg nem nyomja az „Új verzió elérhető” gombot.
// (A szokásos megoldásnál az app teljes bezárása is életbe léptetné az újat.)
import type { SwStatus } from './messages'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: { url: string; revision: string | null }[]
}

const files = self.__WB_MANIFEST
const scope = self.registration.scope
const indexUrl = new URL('index.html', scope).href

const CACHE_PREFIX = 'edzesnaplo-app-'
const META_CACHE = 'edzesnaplo-meta'
const CURRENT_KEY = new URL('__current-cache', scope).href

// A verzió azonosítója a fájlok listájából számolt ellenőrző összeg.
const ownCache: Promise<string> = (async () => {
  const bytes = new TextEncoder().encode(JSON.stringify(files))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
  return CACHE_PREFIX + hex.slice(0, 16)
})()

async function getCurrentCache(): Promise<string | null> {
  const meta = await caches.open(META_CACHE)
  return (await (await meta.match(CURRENT_KEY))?.text()) ?? null
}

async function setCurrentCache(name: string) {
  const meta = await caches.open(META_CACHE)
  await meta.put(CURRENT_KEY, new Response(name))
}

async function install() {
  const own = await ownCache
  const cache = await caches.open(own)
  const urls = new Map(files.map((f) => [new URL(f.url, scope).href, f.revision]))
  // Ha akár egy fájl is hiányzik, a telepítés meghiúsul, és marad a régi verzió.
  await Promise.all(
    [...urls].map(async ([url, revision]) => {
      const request = new URL(url)
      if (revision) request.searchParams.set('v', revision)
      const response = await fetch(request, { cache: 'reload' })
      if (!response.ok) throw new Error(`${url}: ${response.status}`)
      await cache.put(url, response)
    }),
  )

  const current = await getCurrentCache()
  if (!current || !(await caches.has(current))) await setCurrentCache(own)

  const keep = new Set([own, await getCurrentCache()])
  for (const name of await caches.keys()) {
    if (name.startsWith(CACHE_PREFIX) && !keep.has(name)) await caches.delete(name)
  }
}

async function respond(request: Request): Promise<Response> {
  const current = await getCurrentCache()
  if (current && (await caches.has(current))) {
    const cache = await caches.open(current)
    const key = request.mode === 'navigate' ? indexUrl : request
    const cached = await cache.match(key, { ignoreSearch: true })
    if (cached) return cached
  }
  return fetch(request)
}

self.addEventListener('install', (event) => event.waitUntil(install()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method === 'GET' && request.url.startsWith(scope)) {
    event.respondWith(respond(request))
  }
})

self.addEventListener('message', (event) => {
  const port = event.ports[0]
  if (!port) return
  event.waitUntil(
    (async () => {
      const own = await ownCache
      if (event.data === 'use-this-version' && (await caches.has(own))) {
        await setCurrentCache(own)
        await self.skipWaiting()
      }
      const status: SwStatus = { updateReady: (await getCurrentCache()) !== own }
      port.postMessage(status)
    })(),
  )
})
