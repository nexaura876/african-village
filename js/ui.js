// Small helpers for all pages. Text always goes in as text, so nothing a customer types can become HTML.
window.ui = (() => {
  const { t } = window.i18n, SVG = "http://www.w3.org/2000/svg";
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag), { value, ...rest } = props;
    for (const [k, v] of Object.entries(rest)) {
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (typeof v === "boolean") e.toggleAttribute(k, v);
      else if (v != null) e.setAttribute(k, v);
    }
    e.append(...kids.flat(2).filter(x => x != null && x !== false));
    if (value != null) e.value = value; // after the children, so it also works for <select>
    return e;
  };
  const icon = name => {
    const s = document.createElementNS(SVG, "svg"), u = document.createElementNS(SVG, "use");
    s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "images/icons.svg#" + name); s.append(u); return s;
  };
  const https = u => (/^https:\/\//.test(u) ? u : "");
  // Numbers as people write them ("0170 ...", "+45 ...", eight Danish digits) in the form WhatsApp needs.
  const intl = phone => {
    const p = phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
    if (p.startsWith("+")) return p.slice(1);
    if (p.startsWith("00")) return p.slice(2);
    return p.startsWith("0") ? "49" + p.slice(1) : p.length === 8 ? "45" + p : p;
  };
  const tel = phone => "tel:" + phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  const whatsapp = (phone, message = "") => `https://wa.me/${intl(phone)}${message && "?text=" + encodeURIComponent(message)}`;

  // Puts the salon's own details in: data-s="phone" gets the text, data-link="phone" the link, data-if="phone" is only shown when filled in.
  const fill = s => {
    const links = { phone: tel(s.phone), whatsapp: whatsapp(s.whatsapp), email: "mailto:" + s.email, maps_url: https(s.maps_url), facebook: https(s.facebook), instagram: https(s.instagram) };
    document.querySelectorAll("[data-s]").forEach(e => { e.textContent = s[e.dataset.s]; });
    document.querySelectorAll("[data-link]").forEach(e => { e.href = links[e.dataset.link] || "#"; e.hidden = !s[e.dataset.link]; });
    document.querySelectorAll("[data-if]").forEach(e => { e.hidden = !s[e.dataset.if]; });
  };
  // Translates the fixed texts of a page: data-t="key", or data-label="key" for buttons that only show an icon.
  const texts = () => {
    document.documentElement.lang = window.i18n.lang; document.documentElement.classList.remove("wait");
    document.querySelectorAll("[data-t]").forEach(e => { e.textContent = t(e.dataset.t); });
    document.querySelectorAll("[data-label]").forEach(e => { e.setAttribute("aria-label", t(e.dataset.label)); e.title = t(e.dataset.label); });
  };
  const themeButton = b => {
    const show = () => b.setAttribute("aria-pressed", document.documentElement.dataset.theme === "dark");
    b.addEventListener("click", window.toggleTheme); window.addEventListener("theme", show); show(); return b;
  };
  return { h, icon, tel, intl, whatsapp, fill, texts, themeButton };
})();
