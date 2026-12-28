// Runs in the background on the salon's phone: shows the message about a new booking and opens the bookings on tap.
const panels = () => clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => list.filter(c => c.url.includes("/admin.html")));
addEventListener("install", () => skipWaiting()); // a new version of this file counts at once
addEventListener("push", e => {
  const { title, body, tag } = e.data.json();
  e.waitUntil(registration.showNotification(title, { body, tag, renotify: true, icon: "images/icon-180.png", badge: "images/badge.png" }));
  e.waitUntil(panels().then(list => list.forEach(p => p.postMessage("look")))); // a panel that is open shows the booking right away
});
addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(panels().then(([panel]) => {
    if (!panel) return clients.openWindow("admin.html");
    panel.postMessage("bookings");
    return panel.focus();
  }));
});
