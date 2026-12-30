// Replaces the old Studio's offline copy: clears it and removes itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('elyvris-')) await caches.delete(name);
  await self.registration.unregister();
})()));
