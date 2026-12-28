// The public page: shows what the salon has set in its panel and takes bookings.
(async () => {
  const $ = id => document.getElementById(id), api = window.api;
  const { h, icon, fill, texts, whatsapp, themeButton } = window.ui, { t, name, eur, dur, date, clock } = window.i18n;
  const DAY = { weekday: "long", day: "numeric", month: "long" }, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const pick = { service: null, length: null, day: null, start: null };
  let site = null, month = null, booked = null;

  const quote = () => api.quote(site, pick.service, pick.length);
  const free = day => api.slots(site, day, quote().minutes);
  const radio = (group, value, checked, choose, kids, more = {}) => h("label", { class: "opt" }, h("input", { type: "radio", name: group, value, checked, onchange: choose, ...more }), h("span", {}, kids));

  // A price that changes moves a little, so nobody misses it.
  const put = (e, text) => {
    const before = e.textContent; if (before === text) return;
    e.textContent = text;
    if (before && !calm.matches) e.animate([{ opacity: .2, transform: "translateY(.35rem)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
  };

  /* ---- Booking ---- */
  // Cards with pictures, or a plain list as long as no style has one.
  function styles() {
    const list = site.services, pictures = list.some(s => s.photo);
    if (!list.some(s => s.id === pick.service)) pick.service = list[0]?.id;
    $("styles").classList.toggle("pictures", pictures); $("samples").hidden = !list.some(s => s.photo.startsWith("images/"));
    $("styles").replaceChildren(...list.map(s => radio("style", s.id, s.id === pick.service, () => { pick.service = s.id; lengths(); when(); }, [
      pictures && h("span", { class: "pic" + (s.photo ? "" : " mark") }, h("img", { src: s.photo ? api.photoUrl(s.photo) : "images/icon.svg", alt: "", width: 480, height: 480, loading: "lazy", fetchpriority: "low" })),
      h("b", {}, name(s)), h("span", { class: "cost" }, s.price_cents ? (s.by_length && site.lengths.length ? t("from") + " " : "") + eur(s.price_cents) : t("on_request")), h("small", {}, dur(s.minutes)),
      pictures && h("span", { class: "tick" }, icon("check"))])));
  }
  function lengths() {
    if (!site.lengths.some(l => l.id === pick.length)) pick.length = site.lengths[0]?.id;
    $("lengthBox").hidden = !quote()?.length;
    $("lengths").replaceChildren(...site.lengths.map(l => radio("length", l.id, l.id === pick.length, () => { pick.length = l.id; when(); }, name(l) + (l.add_cents ? " +" + eur(l.add_cents) : ""))));
  }
  function when() {
    const today = api.now().day, open = site.settings.booking_on && Boolean(quote());
    if (open && !(pick.day && free(pick.day).length)) {
      pick.day = null;
      for (let i = 0; i <= site.settings.days_ahead && !pick.day; i++) if (free(api.addDays(today, i)).length) pick.day = api.addDays(today, i);
      month = (pick.day || today).slice(0, 7);
    }
    const possible = open && Boolean(pick.day);
    $("dayBox").hidden = $("timeBox").hidden = $("finish").hidden = !possible;
    $("paused").hidden = possible; $("pausedText").textContent = t(site.settings.booking_on ? "none" : "off");
    if (possible) { calendar(); times(); }
    bar();
  }
  function calendar() {
    const today = api.now().day, last = api.addDays(today, site.settings.days_ahead), cells = [];
    const start = month + "-01", monday = api.addDays(today, -((api.dow(today) + 6) % 7)), first = start > monday ? start : monday; // weeks that are over are left out
    for (let d = first; d.startsWith(month); d = api.addDays(d, 1)) {
      const ok = d >= today && d <= last && free(d).length > 0;
      cells.push(radio("day", d, d === pick.day, () => { pick.day = d; times(); }, String(+d.slice(8)), { disabled: !ok, "aria-label": date(d, DAY) + (ok ? "" : ", " + t("full")) }));
    }
    cells[0].style.gridColumnStart = ((api.dow(first) + 6) % 7) + 1;
    $("month").textContent = date(first, { month: "long", year: "numeric" });
    $("prev").disabled = month <= today.slice(0, 7); $("next").disabled = month >= last.slice(0, 7);
    $("cal").replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map(i => h("small", { "aria-hidden": "true" }, date("2024-01-0" + (i + 1), { weekday: "short" }))), ...cells); // 1 January 2024 was a Monday
  }
  function times() {
    const list = free(pick.day);
    if (!list.includes(pick.start)) pick.start = null;
    $("dayName").textContent = date(pick.day, DAY);
    $("times").replaceChildren(...list.map(m => radio("time", m, m === pick.start, () => { pick.start = m; $("error").textContent = ""; summary(); }, clock(m).slice(0, 5))));
    summary();
  }
  const chosen = () => { const q = quote(); return { style: name(q.service) + (q.length ? ", " + name(q.length) : ""), when: `${date(pick.day, DAY)}, ${clock(pick.start ?? 0)}`, cost: `${q.service.price_cents ? eur(q.cents) : t("on_request")}, ${dur(q.minutes)}` }; };
  function summary() {
    const c = chosen();
    $("sumStyle").textContent = $("barStyle").textContent = c.style; put($("sumPrice"), c.cost); put($("barPrice"), c.cost);
    $("sumWhen").textContent = pick.start === null ? t("pick") : c.when;
    $("send").textContent = t(site.settings.auto_confirm ? "send_now" : "send");
  }
  const turn = n => { const [y, m] = month.split("-").map(Number); month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); calendar(); };
  $("prev").addEventListener("click", () => turn(-1));
  $("next").addEventListener("click", () => turn(1));

  // Phone: the bar at the bottom is there while somebody is choosing, and goes away when the form comes into view.
  const seen = {};
  function bar() { $("bar").hidden = !seen.choose || seen.finish || $("finish").hidden || Boolean(booked); }
  const watch = new IntersectionObserver(list => { for (const e of list) seen[e.target.classList[0]] = e.isIntersecting; bar(); }, { rootMargin: "-30% 0px -20% 0px" });
  document.querySelectorAll(".choose, .finish").forEach(e => watch.observe(e));
  $("barGo").addEventListener("click", () => {
    const next = [...document.querySelectorAll(".choose > fieldset:not([hidden])"), $("finish")].find(e => e.getBoundingClientRect().top > innerHeight / 2); // the first question below the one on the screen
    if (next === $("finish") && pick.start === null) { $("barStyle").textContent = t("pick"); return $("times").querySelector("input").focus(); }
    next?.scrollIntoView(); if (next !== $("finish")) next?.querySelector("input:checked, input:enabled")?.focus({ preventScroll: true });
  });

  const say = (key, field) => { $("error").textContent = t(key); field?.focus(); };
  $("form").addEventListener("submit", async e => {
    e.preventDefault(); $("error").textContent = "";
    if ($("website").value) return; // people never see this field, only robots fill it in
    const who = $("name").value.trim(), phone = $("phone").value.trim(), digits = phone.replace(/\D/g, "").length;
    if (pick.start === null) return say("pick", $("times").querySelector("input"));
    if (who.length < 2) return say("e_name", $("name"));
    if (digits < 6 || digits > 16) return say("e_phone", $("phone"));
    if (!$("consent").checked) return say("e_consent", $("consent"));
    $("send").disabled = true; $("send").textContent = t("sending");
    try {
      const status = await api.book({ ...pick, name: who, phone, note: $("note").value.trim(), lang: window.i18n.lang });
      booked = { status, who, day: pick.day, start: pick.start, end: pick.start + quote().minutes, ...chosen() }; pick.start = null;
      result(); $("done").focus({ preventScroll: true }); $("done").scrollIntoView({ block: "center" }); // Safari does not scroll to it by itself
    } catch (x) {
      if (["unavailable", "changed", "off"].includes(x.message)) await refresh();
      say(window.i18n.has("e_" + x.message) ? "e_" + x.message : "e_network");
    } finally { $("send").disabled = false; if (site) summary(); }
  });
  // The appointment as a file for the calendar of the phone. Times without a time zone mean the clock on the wall.
  function calendarFile(b) {
    const cfg = site.settings, text = s => s.replace(/[\\;,]/g, "\\$&"), at = m => `${b.day.replaceAll("-", "")}T${clock(Math.min(m, 1439), "en").replace(":", "")}00`, made = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    return URL.createObjectURL(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//African Village//Booking//EN", "BEGIN:VEVENT", `UID:${made}-${b.start}@african-village`, `DTSTAMP:${made}`, `DTSTART:${at(b.start)}`, `DTEND:${at(b.end)}`,
      `SUMMARY:${text(`${cfg.name}: ${b.style}`)}`, `LOCATION:${text(`${cfg.street}, ${cfg.city}`)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n")], { type: "text/calendar" }));
  }
  function result() {
    $("form").hidden = Boolean(booked); $("done").hidden = !booked; bar(); if (!booked) return;
    const sure = booked.status === "confirmed", cfg = site.settings;
    $("doneTitle").textContent = t(sure ? "ok_now_h" : "ok_h"); $("doneWhen").textContent = `${booked.style}, ${booked.when}`;
    $("doneText").textContent = t(!api.connected ? "ok_demo" : sure ? "ok_now_p" : "ok_p");
    $("doneCalendar").hidden = !sure; if (sure) $("doneCalendar").href = booked.file ??= calendarFile(booked);
    $("doneWhatsapp").hidden = !cfg.whatsapp || !api.connected; $("doneWhatsapp").href = whatsapp(cfg.whatsapp, t("wa_text", { style: booked.style, when: booked.when, name: booked.who }));
  }
  $("again").addEventListener("click", async () => { booked = null; $("note").value = ""; result(); await refresh(); $("book").scrollIntoView(); });

  /* ---- Photos, opening hours, contact ---- */
  function photos() {
    const [cover, ...rest] = site ? site.photos : [], hero = $("hero"), src = cover ? api.photoUrl(cover.path) : "images/hero.webp";
    hero.alt = t(cover ? "photo_alt" : "hero_alt");
    if (hero.getAttribute("src") !== src) {
      $("heroSmall").srcset = cover ? "" : "images/hero-small.webp"; hero.src = src; hero.hidden = false;
      hero.decode().catch(() => {}).then(() => hero.classList.add("ready"));
    }
    $("photos").hidden = $("navPhotos").hidden = !rest.length;
    $("gallery").replaceChildren(...rest.map(p => h("button", { type: "button", "aria-label": t("photo_big"), onclick: () => zoom(p) }, h("img", { src: api.photoUrl(p.path), alt: t("photo_alt"), loading: "lazy" }))));
  }
  const slide = n => $("gallery").scrollBy({ left: n * $("gallery").clientWidth * .8 });
  $("photosBack").addEventListener("click", () => slide(-1));
  $("photosMore").addEventListener("click", () => slide(1));
  new ResizeObserver(() => { $("arrows").hidden = $("gallery").scrollWidth <= $("gallery").clientWidth; }).observe($("gallery"));
  function zoom(p) {
    const d = h("dialog", { class: "big", "aria-label": t("photo_alt"), onclick: () => d.close(), onclose: () => d.remove() }, h("button", { type: "button", class: "icon-btn", "aria-label": t("close") }, icon("x")), h("img", { src: api.photoUrl(p.path), alt: t("photo_alt") }));
    document.body.append(d); d.showModal();
  }
  function visit() {
    $("map").hidden = !/todsen\D*7\b/i.test(site.settings.street) || !site.settings.city.includes("24937"); // the drawn map shows this one address only
    const n = api.now(), on = d => (site.closed.includes(d) ? [] : site.hours.filter(o => o.dow === api.dow(d)));
    const open = on(n.day).find(o => o.open_min <= n.min && n.min < o.close_min);
    let line = open ? t("open_until", { time: clock(open.close_min) }) : "";
    for (let i = 0; i < 90 && !line; i++) {
      const d = api.addDays(n.day, i), o = on(d).find(x => i > 0 || x.open_min > n.min);
      if (o) line = t("opens", { day: i < 2 ? t(i ? "tomorrow" : "today").toLowerCase() : date(d, i < 7 ? { weekday: "long" } : DAY), time: clock(o.open_min) });
    }
    $("status").textContent = line;
    $("hours").replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map(w => {
      const list = site.hours.filter(o => o.dow === w).map(o => h("div", {}, `${clock(o.open_min).slice(0, 5)} - ${clock(o.close_min)}`));
      return h("tr", w === api.dow(n.day) ? { class: "today" } : {}, h("th", { scope: "row" }, date("2024-01-0" + (w || 7), { weekday: "long" })), h("td", {}, list.length ? list : t("closed")));
    }));
    const soon = site.closed.filter(d => d >= n.day && d <= api.addDays(n.day, 60) && site.hours.some(o => o.dow === api.dow(d))), short = { day: "numeric", month: "long" };
    $("off").textContent = soon.length ? `${t("off_days")} ${api.ranges(soon).map(([a, b]) => date(a, short) + (a === b ? "" : ` ${t("to")} ${date(b, short)}`)).join(", ")}` : "";
  }
  // Search engines may only list the page once the salon has opened it. Then they also get address and opening hours.
  function searchEngines() {
    const s = site.settings, [, zip, town] = s.city.match(/^(\d+)\s+(.*)$/) || [, "", s.city];
    if (!s.live || !api.connected) return document.head.append(h("meta", { name: "robots", content: "noindex" }));
    document.head.append(h("script", { type: "application/ld+json" }, JSON.stringify({
      "@context": "https://schema.org", "@type": "HairSalon", name: s.name, telephone: s.phone, email: s.email, url: location.origin + location.pathname, ...(site.photos[0] ? { image: api.photoUrl(site.photos[0].path) } : {}),
      address: { "@type": "PostalAddress", streetAddress: s.street, postalCode: zip, addressLocality: town, addressCountry: "DE" },
      openingHoursSpecification: site.hours.map(o => ({ "@type": "OpeningHoursSpecification", dayOfWeek: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][o.dow], opens: clock(o.open_min, "en"), closes: clock(Math.min(o.close_min, 1439), "en") })),
    })));
  }

  /* ---- Everything together ---- */
  function draw() {
    texts(); $("lang").value = window.i18n.lang; document.title = t("title", { name: site ? site.settings.name : "African Village" });
    photos(); if (!site) return;
    const cfg = site.settings;
    fill(cfg); $("about").textContent = cfg.about || t("shop_p");
    $("preview").textContent = t(api.connected ? "preview" : "preview_demo"); $("preview").hidden = cfg.live && api.connected;
    styles(); lengths(); when(); visit(); result();
  }
  async function refresh() { site = await api.site(); photos(); await null; draw(); } // the big photo is on its way before the rest is drawn

  themeButton($("theme"));
  $("lang").addEventListener("change", e => { window.i18n.lang = e.target.value; draw(); });
  texts(); $("lang").value = window.i18n.lang;
  try { await refresh(); searchEngines(); }
  catch { draw(); $("styles").replaceChildren(); $("paused").hidden = false; $("pausedText").textContent = t("e_network"); }
})();
