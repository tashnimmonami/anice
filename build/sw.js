/* global self, caches, fetch, Request, URL, Response, shellVersion, shellFiles */
const prefix = "anice-shell-";
const cacheName = prefix + shellVersion;
const shell = new URL("index.html", self.registration.scope).href;
const known = new Map(
  shellFiles.map(([path, integrity]) => [
    new URL(path, self.registration.scope).href,
    integrity,
  ]),
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        await cache.addAll(
          [...known].map(
            ([url, integrity]) =>
              new Request(url, { cache: "reload", integrity }),
          ),
        );
      } catch (error) {
        await caches.delete(cacheName);
        throw error;
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      );
    })(),
  );
});

// The browser activates a waiting worker when the previous worker has no clients.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  )
    return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        const saved = await cache.match(shell);
        if (saved) return saved;
        try {
          return await fetch(request);
        } catch {
          return new Response(
            "The app shell is unavailable. Reconnect to open the workspace.",
            {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            },
          );
        }
      })(),
    );
  } else if (known.has(request.url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(request.url)) ?? fetch(request);
      })(),
    );
  }
});
