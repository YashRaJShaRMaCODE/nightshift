// Opens without a network. Pages come from the network first, so a new version shows at once.
const NAME = "nightshift-1";
const FILES = ["./", "style.css", "app.js", "lib.js", "noise.js", "stations.js", "icon.svg", "fonts/jost.woff2", "fonts/oleo.woff2"];
addEventListener("install", (event) => event.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES))));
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
