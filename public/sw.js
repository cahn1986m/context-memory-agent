// ملف خدمة "ملاحظة": يلزم لتثبيت التطبيق على الهاتف ولإشعارات التذكير.
// لا يخزّن أي صفحة أو بيانات: كل شيء يُطلب من الإنترنت كالعادة.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// يلزم وجوده حتى يقبل كروم التثبيت، ويمرر الطلب كما هو
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Molahaza", {
      body: d.body || "",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: d.tag || undefined,
      // تذكير المهمة: يرجّ ويبقى على الشاشة حتى يُلمس. الصوت حسب إعدادات إشعارات كروم في الهاتف
      vibrate: d.important ? [300, 150, 300, 150, 300] : [200],
      requireInteraction: !!d.important,
      renotify: !!(d.important && d.tag),
      data: { url: d.url || "/patient" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/patient";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
