/* StampCraft service worker: installability, Web Push and notification routing. */
const VERSION = "stampcraft-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Network-first for navigations with a tiny offline fallback. API calls are never cached.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  event.respondWith(
    fetch(req).catch(
      () =>
        new Response(
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<body style="font-family:system-ui;background:#FAF8F2;color:#18181B;display:grid;place-items:center;min-height:100vh;margin:0">' +
            '<div style="text-align:center;padding:24px"><p style="font-size:18px;margin:0 0 8px">You are offline</p>' +
            '<p style="color:#57534E;margin:0">Check your connection and try again.</p></div></body>',
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    ),
  );
});

// How long the "Stamped · Undo" confirmation stays in the notification tray.
var CONFIRM_MS = 30000;
var ICON = "/icons/icon-192.png";
var BADGE = "/icons/badge-72.png";

/** Options for a counter-request notification: Accept and Decline buttons (Android shows them). */
function requestNotificationOptions(data) {
  var options = {
    body: data.body,
    tag: data.tag,
    renotify: Boolean(data.tag),
    requireInteraction: true,
    icon: ICON,
    badge: BADGE,
    data: {
      url: data.url || "/admin",
      requestId: data.requestId,
      requestType: data.requestType,
      customerName: data.customerName,
      title: data.title,
      body: data.body,
    },
  };
  if (data.requestId) {
    options.actions = [
      { action: "approve", title: "Accept" },
      { action: "decline", title: "Decline" },
    ];
  }
  return options;
}

self.addEventListener("push", (event) => {
  let data = { title: "StampCraft", body: "New request at the counter", url: "/admin", tag: undefined };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(self.registration.showNotification(data.title, requestNotificationOptions(data)));
});

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  event.notification.close();
  if (data.requestId && (event.action === "approve" || event.action === "decline" || event.action === "undo")) {
    event.waitUntil(handleRequestAction(data, event.action).then(closeConfirmationLater));
    return;
  }
  event.waitUntil(openAdmin(data.url || "/admin"));
});

async function openAdmin(target) {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of all) {
    const url = new URL(client.url);
    if (url.pathname.startsWith("/admin") && "focus" in client) {
      await client.focus();
      if ("navigate" in client && url.pathname !== target) await client.navigate(target);
      return;
    }
  }
  await self.clients.openWindow(target);
}

/** A short status notification that replaces the request's notification (same tag). */
function showStatus(title, body, data, extra) {
  return self.registration.showNotification(title, {
    body: body,
    tag: data.requestId,
    icon: ICON,
    badge: BADGE,
    silent: true,
    data: { ...data },
    ...(extra || {}),
  });
}

/**
 * Accept, decline or undo a counter request straight from the notification, signed in
 * with the browser's own session. Returns what to close later, or null.
 */
async function handleRequestAction(data, action) {
  const id = encodeURIComponent(data.requestId);
  const name = data.customerName || "Customer";
  let res;
  try {
    res = await fetch(action === "undo" ? `/api/merchant/requests/${id}/undo` : `/api/merchant/requests/${id}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "undo" ? {} : { action }),
    });
  } catch (e) {
    await showStatus("Couldn't reach StampCraft", "Check the connection, then open the queue to try again.", data);
    return null;
  }
  if (res.status === 401) {
    await self.clients.openWindow("/login?next=%2Fadmin");
    return null;
  }
  let payload = {};
  try {
    payload = await res.json();
  } catch (e) {
    payload = {};
  }

  if (!res.ok) {
    if (payload.code === "ALREADY_HANDLED") {
      await showStatus("Already handled", `${name}'s request was already accepted or declined.`, data);
    } else if (payload.code === "EXPIRED") {
      await showStatus("Request expired", `${name}'s request timed out.`, data);
    } else {
      await showStatus("Couldn't finish that", payload.error || "Open the queue to try again.", data);
    }
    return null;
  }

  if (action === "undo") {
    if (payload.status === "PENDING") {
      // Back in the queue: offer Accept and Decline again, quietly.
      const again = requestNotificationOptions({ ...data, tag: data.requestId, title: data.title, body: data.body });
      await self.registration.showNotification(data.title || "Counter request", { ...again, renotify: false, silent: true });
    } else {
      await showStatus("Undone", `${name}'s request was reversed.`, data);
    }
    return null;
  }

  const doneAt = Date.now();
  const title =
    action === "decline" ? `Declined · ${name}` : data.requestType === "REDEEM" ? `Reward given · ${name}` : `Stamped · ${name}`;
  await showStatus(title, "Tap Undo if that was a mistake.", { ...data, doneAt }, { actions: [{ action: "undo", title: "Undo" }] });
  return { tag: data.requestId, doneAt };
}

/** Clears the "Stamped · Undo" notification once Undo is no longer offered. */
async function closeConfirmationLater(info) {
  if (!info) return;
  await new Promise((resolve) => setTimeout(resolve, CONFIRM_MS));
  const list = await self.registration.getNotifications({ tag: info.tag });
  list.forEach((n) => {
    if (n.data && n.data.doneAt === info.doneAt) n.close();
  });
}
