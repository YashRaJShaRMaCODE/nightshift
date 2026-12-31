// Opens without a network. Pages come from the network first, so a new version shows at once.
const NAME = "nightshift-4";
const FILES = ["./", "style.css", "app.js", "lib.js", "noise.js", "stations.js", "room.js", "vendor/three.js", "library.json", "icon.svg", "fonts/jost.woff2", "fonts/shoulders.woff2"];
addEventListener("install", (event) => event.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES))));
addEventListener("activate", (event) => event.waitUntil(caches.keys().then((all) => Promise.all(all.filter((name) => name !== NAME).map((name) => caches.delete(name))))));
addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((reply) => {
        if (reply.ok) event.waitUntil(caches.open(NAME).then((c) => c.put(event.request, reply.clone())));
        return reply.clone();
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});
