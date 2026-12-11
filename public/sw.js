const CACHE_NAME = "smart-day-shell-v7";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(["/", "/manifest.webmanifest", "/logo.png?v=2"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("smart-day-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match("/");
        if (cached) return cached;
        throw new Error("Smart Day is offline and no cached app shell is available.");
      }),
    );
    return;
  }

  if (/\.(js|css|png|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tag = event.notification.data?.tag || event.notification.tag || "";
  const type = event.notification.data?.type || "alarm";
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  if (target.origin !== self.location.origin) target.href = self.location.origin + "/";
  if (type === "alarm" && tag && target.pathname === "/") target.searchParams.set("alarm", tag);
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of all) {
        if (client.url.startsWith(self.location.origin)) {
          if (new URL(client.url).href !== target.href && "navigate" in client) {
            await client.navigate(target.href);
          }
          client.postMessage({
            type: type === "chat" ? "CHAT_OPEN" : type === "release" ? "APP_UPDATE_OPEN" : "ALARM_OPEN",
            tag,
            requestId: event.notification.data?.requestId,
          });
          if ("focus" in client) return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    const parsed = event.data?.json();
    payload = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    payload = { body: event.data?.text() ?? "" };
  }

  const title = typeof payload.title === "string" && payload.title.trim()
    ? payload.title.slice(0, 120)
    : payload.type === "chat" ? "New Smart Day message" : payload.type === "release" ? "Smart Day has been updated" : "Smart Day alarm";
  const body = typeof payload.body === "string" ? payload.body.slice(0, 240) : "";
  const tag = typeof payload.tag === "string" ? payload.tag : "smartday-background-alarm";
  const type = payload.type === "chat" ? "chat" : payload.type === "release" ? "release" : "alarm";
  const url = typeof payload.url === "string" ? payload.url : "/";
  const target = new URL(url, self.location.origin);
  const safeUrl = target.origin === self.location.origin ? target.href : self.location.origin + "/";
  const options = {
    body,
    tag,
    icon: "/logo.png",
    badge: "/logo.png",
    renotify: type !== "release",
    requireInteraction: true,
    vibrate: type === "release" ? [180, 100, 180] : [400, 180, 400, 180, 700],
    data: { tag, url: safeUrl, type, requestId: payload.requestId, version: payload.version },
  };
  if (type === "release") options.actions = [{ action: "open_app", title: "Check now" }];

  event.waitUntil(
    self.registration.showNotification(title, options),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SHOW_NOTIFICATION") {
    const { title, body, tag } = event.data;
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        tag,
        icon: "/logo.png",
        badge: "/logo.png",
        renotify: true,
        requireInteraction: true,
        vibrate: [400, 180, 400, 180, 700],
        data: { tag },
      }),
    );
  }
});
