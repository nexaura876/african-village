// Runs in the background on the salon's phone: shows the message about a new booking and opens the panel on tap.
addEventListener("push", e => {
  const { title, body, tag } = e.data.json();
  e.waitUntil(registration.showNotification(title, { body, tag, icon: "images/icon-180.png" }));
});
addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const panel = list.find(c => c.url.includes("/admin.html"));
    return panel ? panel.focus() : clients.openWindow("admin.html");
  }));
});
