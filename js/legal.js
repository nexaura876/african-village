// Puts the salon's own details into the legal pages and marks what is still missing.
(async () => {
  window.ui.themeButton(document.getElementById("theme"));
  const { settings, photos, services } = await window.api.site();
  window.ui.fill(settings);
  document.querySelectorAll("[data-missing]").forEach(e => { e.hidden = Boolean(settings[e.dataset.missing]); });
  document.querySelectorAll("[data-stock]").forEach(e => { e.hidden = photos.length > 0 && !services.some(s => s.photo.startsWith("images/")); }); // photo credit, only while example pictures are in use
})();
