// PlanIT by Harsh Khatri (@Harsh02709)
// The build supplies a closed list of static demo resources. Never cache runtime requests.
const scope = self.registration.scope
const prefix = 'plan-it-static-' + scope + ':'
const current = prefix + version
const allowed = new Set(shell.map((path) => new URL(path, scope).href))
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(current)
      .then((cache) =>
        cache.addAll([...allowed].map((url) => new Request(url, { credentials: 'omit', cache: 'reload' }))),
      ),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((k) => k.startsWith(prefix) && k !== current).map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('Authorization')) return
  const url = new URL(request.url)
  url.hash = ''
  const key = url.href === scope ? new URL('index.html', scope).href : url.href
  if (!allowed.has(key)) return
  event.respondWith(
    caches
      .open(current)
      .then((cache) => cache.match(key))
      .then((hit) => hit || fetch(request)),
  )
})
