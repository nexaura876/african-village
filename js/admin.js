// The salon panel. Everything works the same way: tap a line, change it, save. After every change everything is loaded again.
(() => {
  if (window.top !== window.self) return; // never inside somebody else's page
  const api = window.api, i18n = window.i18n, { h, icon, tel, whatsapp, texts, themeButton } = window.ui, { t, date, eur, dur, clock } = i18n;
  const $ = id => document.getElementById(id), view = $("view"), tabs = $("tabs");
  const TABS = { bookings: "calendar-check", customers: "users", money: "wallet", website: "globe" }; // the menu at the bottom of a phone
  const PARTS = { prices: "tag", hours: "clock", photos: "images" }; // pages inside "Website"; a wide screen shows them in the menu, too
  const DAY = { weekday: "long", day: "numeric", month: "long" }, WEEK = [1, 2, 3, 4, 5, 6, 0], BREAK = 99;
  const unfolded = new Set(), here = () => { const key = location.hash.slice(1); return TABS[key] || PARTS[key] ? key : "bookings"; };
  let tab = here(), site = null, bookings = [], push = null, people = null, accounts = null, month = api.now().day.slice(0, 7), since = 31, past = false, sorting = false, ticking = false, search = "";

  /* ---- Building blocks ---- */
  const hm = m => clock(m, "en");
  const minutes = text => { const [a, b] = text.split(":").map(Number); return a * 60 + b; };
  const weekday = d => date("2024-01-0" + (d || 7), { weekday: "long" }); // 1 January 2024 was a Monday
  // "49,90", "49.90 €" and "1.200" the way people type them
  const cents = text => Math.round((parseFloat(text.replace(/[^\d.,]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0) * 100);
  const euros = c => String(c / 100).replace(".", ",");

  const button = (label, onclick, { kind = "", ic, ...props } = {}) => h("button", { type: "button", class: `btn ${kind}`, onclick, ...props }, ic && icon(ic), h("span", {}, label));
  const link = (label, href, ic, more = {}) => h("a", { class: "btn quiet small", href, ...(href.startsWith("https") ? { target: "_blank", rel: "noopener" } : {}), ...more }, icon(ic), label);
  const tool = (ic, label, onclick, props = {}) => h("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, onclick, ...props }, icon(ic));
  const field = (label, input, hint) => h("label", { class: "field" }, h("span", {}, label), input, hint && h("small", {}, hint));
  const group = (label, ...kids) => h("div", { class: "field", role: "group", "aria-label": label }, h("span", {}, label), kids);
  const toggle = (label, hint, checked, change) => h("label", { class: "toggle" }, h("span", {}, h("b", {}, label), hint && h("small", {}, hint)), h("input", { type: "checkbox", role: "switch", checked, onchange: e => change?.(e.target.checked) }));
  const isOn = el => el.querySelector("input").checked;
  const select = (options, value, props = {}) => h("select", { ...props, value }, options.map(([v, label]) => h("option", { value: v }, label)));
  const input = (value, props = {}) => h("input", { ...props, value });
  const head = (title, ...more) => h("div", { class: "head" }, title, more);
  const rows = kids => h("div", { class: "rows" }, kids);
  const thumb = path => h("span", { class: "thumb" }, path ? h("img", { src: api.photoUrl(path), alt: "", loading: "lazy" }) : icon("images"));
  // A line to tap: name on the left, value on the right, a small picture before the name if there is one.
  const line = (label, hint, value, open, off = false, photo = null) => h("button", { type: "button", class: `row ${off ? "off" : ""} ${photo === null ? "" : "with-photo"}`, onclick: open }, photo !== null && thumb(photo), h("span", {}, h("b", {}, label), hint && h("small", {}, hint)), h("span", { class: "value" }, value), icon("caret-right"));
  const back = () => h("button", { type: "button", class: "link back", onclick: () => go("website") }, icon("caret-left"), t("tab_website")); // only on the phone
  const option = (name, label, checked, onchange) => h("label", { class: "opt" }, h("input", { type: "radio", name, checked, onchange }), h("span", {}, label));
  const removeLink = (label, onclick) => h("button", { type: "button", class: "link bad", onclick }, icon("trash"), label);
  // Hours and minutes as two lists, so nobody has to calculate.
  function duration(m) {
    const a = select([...Array(13).keys()].map(x => [x, `${x} ${t("hours")}`]), Math.floor(m / 60), { "aria-label": t("hours") });
    const b = select([...new Set([0, 15, 30, 45, m % 60])].sort((x, y) => x - y).map(x => [x, `${x} ${t("min")}`]), m % 60, { "aria-label": t("min") });
    return { el: h("div", { class: "pair" }, a, b), get: () => a.value * 60 + +b.value, set: x => { a.value = Math.floor(x / 60); b.value = x % 60; } };
  }
  const form = (save, ...parts) => {
    const b = h("button", { class: "btn" }, t("save"));
    return h("form", { class: "stack", onsubmit: async e => { e.preventDefault(); b.disabled = true; await save(); b.disabled = false; } }, parts, b);
  };

  /* ---- Messages and sheets ---- */
  const front = () => [...document.querySelectorAll("dialog[open]")].at(-1) || document.body; // the sheet on top, otherwise the page
  function toast(text, bad = false, stay = false) {
    document.querySelectorAll(".toast").forEach(e => e.remove());
    const e = h("div", { class: "toast" + (bad ? " bad" : ""), role: bad ? "alert" : "status" }, icon(bad ? "x" : "check"), text);
    front().append(e);
    if (!stay) setTimeout(() => e.remove(), bad ? 7000 : 3000);
  }
  function sheet(title, build, onclose) {
    const d = h("dialog", { class: "sheet", "aria-label": title, onclose: () => { front().append(...d.querySelectorAll(".toast")); d.remove(); onclose?.(); } }), close = () => d.close();
    d.append(h("header", {}, h("h2", {}, title), tool("x", t("close"), close)), ...[build(close)].flat().filter(Boolean));
    document.body.append(d); d.showModal();
  }
  const ask = (title, text, yes) => new Promise(answer => sheet(title, close => [h("p", {}, text), h("div", { class: "acts" }, button(yes, () => { answer(true); close(); }), button(t("cancel_no"), close, { kind: "quiet" }))], () => answer(false)));
  function fail(e) {
    if (e.message === "login") return login(t("err_again"));
    if (!i18n.has("err_" + e.message)) console.error(e);
    toast(t(i18n.has("err_" + e.message) ? "err_" + e.message : "err_network"), true);
  }
  // Every change goes through here: do it, load everything again, say whether it worked.
  async function act(work, message = t("saved"), redraw = true) {
    try { await work(); await load(); } catch (e) { if (redraw && site) draw(); fail(e); return false; }
    if (redraw) draw();
    if (message) toast(message);
    return true;
  }
  const recent = () => api.bookings(api.addDays(api.now().day, -since)); // the last month and everything to come
  async function load() {
    const key = tab, m = month, more = key === "customers" ? api.history() : key === "money" ? api.accounts(turn(m, -1) + "-01", api.addDays(turn(m, 1) + "-01", -1)) : null; // these two only when somebody looks at them
    const [s, b, p, x] = await Promise.all([api.site(true), recent(), api.pushState(), more]);
    site = s; bookings = b; push = p;
    if (key === "customers") people = x;
    if (key === "money" && m === month) accounts = { month: m, ...x };
  }

  /* ---- Bookings ---- */
  const dayLabel = d => { const n = api.now().day; return (d === n ? t("today") + ", " : d === api.addDays(n, 1) ? t("tomorrow") + ", " : "") + date(d, DAY) + (site.closed.includes(d) ? ` (${t("closed_day")})` : ""); };
  const message = (b, what) => i18n.in(b.lang, "msg_" + what, { name: b.name, salon: site.settings.name, day: date(b.day, DAY, b.lang), time: clock(b.start_min, b.lang), style: b.style && ", " + b.style, url: new URL("./", location.href).href });
  // After confirming, cancelling or moving: a ready message in the customer's language.
  function tell(b, what) {
    if (b.phone) sheet(t("tell_" + what), close => [h("p", {}, t("tell_p", { name: b.name })), h("div", { class: "stack" },
      link(t("by_whatsapp"), whatsapp(b.phone, message(b, what)), "whatsapp-logo", { class: "btn", onclick: close }), link(`${t("call")}: ${b.phone}`, tel(b.phone), "phone", { class: "btn quiet" }), button(t("later"), close, { kind: "quiet" }))]);
  }
  const begun = (b, n = api.now()) => b.status === "confirmed" && b.places !== BREAK && (b.day < n.day || (b.day === n.day && b.start_min <= n.min));
  const unticked = () => bookings.filter(b => begun(b) && b.day < api.now().day);
  const confirm = async b => { if (await act(() => api.setStatus(b.id, "confirmed"), t("confirmed"))) tell(b, "confirmed"); };
  const decline = async b => {
    if (await ask(t("decline"), t("decline_p", { name: b.name, day: date(b.day, DAY), time: clock(b.start_min) }), t("decline_yes")) && await act(() => api.setStatus(b.id, "cancelled"), t("cancelled"))) tell(b, "cancelled");
  };
  const erase = async (table, id, text = t("remove_p")) => await ask(t("remove"), text, t("remove_yes")) && act(() => api.remove(table, id), t("removed"));

  function card(b) {
    const fresh = b.status === "pending", done = b.status === "done", gone = ["missed", "cancelled"].includes(b.status), rest = b.places === BREAK, over = begun(b), open = fresh || unfolded.has(b.id), small = { kind: "quiet small" };
    const top = fresh
      ? h("div", { class: "facts" }, h("h3", {}, `${dayLabel(b.day)}, ${hm(b.start_min)}`), h("span", {}, h("b", {}, b.name)), h("small", {}, `${b.style}, ${dur(b.end_min - b.start_min)}`))
      : h("button", { type: "button", "aria-expanded": String(open), onclick: () => { unfolded[open ? "delete" : "add"](b.id); draw(); } }, h("time", {}, hm(b.start_min), h("small", {}, hm(b.end_min))),
        h("span", {}, h("b", {}, b.name || t("no_name")), b.style && h("small", {}, b.style), b.status === "missed" && h("small", {}, t("missed")), done && h("small", { class: "ticked" }, icon("check"), eur(b.price_cents))), icon("caret-down"));
    return h("article", { class: `card booking ${fresh ? "new" : ""} ${gone ? "gone" : ""} ${rest ? "break" : ""}` }, top,
      over && h("div", { class: "acts" }, button(t("finish"), () => finish(b), { kind: "small", ic: "check" }), button(t("missed"), () => act(() => api.setStatus(b.id, "missed"), t("missed_ok")), small)),
      open && [
        (b.price_cents > 0 || b.phone || b.note) && h("div", { class: "facts" }, h("span", {}, [b.price_cents > 0 && !done && eur(b.price_cents), b.phone].filter(Boolean).join(", ")), b.note && h("q", {}, b.note)),
        fresh && h("div", { class: "acts" }, button(t("confirm"), () => confirm(b), { ic: "check" }), button(t("decline"), () => decline(b), { kind: "quiet", ic: "x" })),
        b.phone && h("div", { class: "acts" }, link(t("call"), tel(b.phone), "phone"), link("WhatsApp", whatsapp(b.phone), "whatsapp-logo"), b.status === "confirmed" && !over && link(t("remind"), whatsapp(b.phone, message(b, "reminder")), "bell")),
        !fresh && h("div", { class: "acts" },
          gone ? button(t("restore"), () => act(() => api.setStatus(b.id, "confirmed")), small) : button(t("change"), () => editBooking(b), small),
          done ? button(t("undo"), () => act(() => api.setStatus(b.id, "confirmed")), small) : gone || rest || over ? button(t("remove"), () => erase("bookings", b.id), small) : button(t("decline"), () => decline(b), small)),
      ]);
  }
  // The appointment is over: the final price counts as income.
  const finish = b => sheet(t("finish"), close => {
    const price = input(b.price_cents ? euros(b.price_cents) : "", { inputmode: "decimal", required: true });
    return [form(async () => { if (await act(() => api.setStatus(b.id, "done", cents(price.value)), t("finished"))) close(); }, h("p", {}, [b.name, b.style].filter(Boolean).join(", ")), field(t("finish_price"), price, t("finish_price_p"))),
      b.status === "done" && h("button", { type: "button", class: "link", onclick: async () => { if (await act(() => api.setStatus(b.id, "confirmed"))) close(); } }, t("undo"))];
  });
  async function finishAll(list, sum) {
    if (await ask(t("finish_all_h"), t("finish_all_p", { n: list.length, sum }), t("finish_all_yes"))) await act(() => api.finish(list.map(b => b.id)), t("finished"));
  }
  const byDay = list => [...new Set(list.map(b => b.day))].map(d => [h("h3", { class: "day" }, dayLabel(d)), rows(list.filter(b => b.day === d).map(card))]);

  // Before the start: what to look at, and the button that opens the website.
  function startCard() {
    const todo = [["prices", PARTS.prices, () => go("prices")], ["hours", PARTS.hours, () => go("hours")], ["photos", PARTS.photos, () => go("photos"), site.photos.length > 0 && !site.services.some(s => s.active && isSample(s.photo))], ["owner", "storefront", () => editShop("legal"), hasOwner()], ...(site.push ? [["push", "bell", () => go("website"), push === "on"]] : [])];
    return h("div", { class: "card new" }, h("h2", {}, t("start_h")), h("p", {}, t(api.connected ? "start_p" : "demo_p")),
      h("ul", { class: "todo" }, todo.map(([key, ic, open, ok]) => h("li", {}, h("button", { type: "button", onclick: open }, icon(ic), t("start_" + key), icon(ok ? "check" : "caret-right"))))), button(t("go_live"), goLive),
      !api.connected && bookings.length > 0 && h("button", { type: "button", class: "link", onclick: async () => { if (await ask(t("demo_clear"), t("demo_clear_p"), t("remove_yes"))) await act(api.clear, t("removed")); } }, icon("trash"), t("demo_clear")));
  }
  const hasOwner = () => site.settings.owner_name.trim().length > 2, isSample = path => path.startsWith("images/");
  async function goLive() {
    if (!hasOwner()) return editShop("legal", t("need_owner"), goLive);
    if (await ask(t("go_live"), t("go_live_p"), t("go_live_yes"))) await act(() => api.saveSettings({ live: true }), t("is_live"));
  }

  function bookingsPage() {
    const today = api.now().day, coming = bookings.filter(b => b.day >= today), is = (...s) => coming.filter(b => s.includes(b.status)), fresh = is("pending"), next = is("confirmed", "done"), gone = is("missed", "cancelled");
    const open = unticked(), priced = open.filter(b => b.price_cents > 0), sum = eur(priced.reduce((n, b) => n + b.price_cents, 0));
    const start = !site.settings.live && startCard();
    return [
      !fresh.length && start,
      head(h("h1", {}, t("tab_bookings")), button(t("add_booking"), () => editBooking(), { ic: "plus", kind: "small" })),
      fresh.length > 0 && h("section", {}, h("h2", {}, t("new_h")), rows(fresh.map(card))),
      fresh.length > 0 && start, // somebody who waits for an answer comes first
      open.length > 0 && h("section", {}, h("button", { type: "button", class: "row", "aria-expanded": String(ticking), onclick: () => { ticking = !ticking; draw(); } }, h("span", {}, h("b", {}, t("open_h")), h("small", {}, t("open_p"))), h("span", { class: "value" }, String(open.length)), icon("caret-down")),
        ticking && [priced.length > 1 && button(t("finish_all", { n: priced.length, sum }), () => finishAll(priced, sum), { kind: "quiet", ic: "check" }), ...byDay(open.reverse())]),
      next.length > 0 && h("section", {}, h("h2", {}, t("next_h")), byDay(next)),
      !fresh.length && !next.length && h("p", { class: "empty" }, t("none_h")),
      gone.length > 0 && h("section", {}, h("h2", {}, t("gone_h")), byDay(gone)),
      past && h("section", {}, byDay(bookings.filter(b => b.day < today && b.day >= api.addDays(today, -31)).reverse())),
      h("div", {}, h("button", { type: "button", class: "link", onclick: () => { past = !past; draw(); } }, t(past ? "past_hide" : "past"))),
    ];
  }

  // person: a customer from the list, whose name and number are filled in already
  function editBooking(b = null, person = {}) {
    let rest = b?.places === BREAK;
    const n = api.now(), open = site.hours.some(o => o.dow === api.dow(n.day) && o.open_min <= n.min && n.min < o.close_min), first = b?.start_min ?? (open ? n.min - n.min % 15 : site.hours[0]?.open_min ?? 600); // somebody is standing in the shop right now
    sheet(t(b ? "change" : "add_booking"), close => {
      const day = input(b?.day ?? n.day, { type: "date", required: true }), start = input(hm(first), { type: "time", required: true }), end = input(hm(Math.min(b?.end_min ?? first + 60, 1439)), { type: "time", required: true });
      const who = input(rest ? "" : b?.name ?? person.name ?? "", { maxlength: 80 }), phone = input(b?.phone ?? person.phone ?? "", { type: "tel", maxlength: 30 }), note = h("textarea", { rows: 2, maxlength: 500, value: b?.note ?? "" });
      const time = duration(b ? b.end_min - b.start_min : 60), price = input(euros(b?.price_cents ?? 0), { inputmode: "decimal" });
      const services = site.services.map(s => [s.id, s.name]), other = ["", b?.style || t("other_style")];
      const style = select(b ? [other, ...services] : [...services, other], b ? "" : services[0]?.[0] ?? "", { onchange: () => apply() }), length = select(site.lengths.map(l => [l.id, l.name]), site.lengths[0]?.id, { onchange: () => apply() });
      const quote = () => api.quote(site, style.value, length.value), lengthField = field(t("length"), length);
      const apply = () => { const q = quote(); lengthField.hidden = !q?.length; if (q) { time.set(q.minutes); price.value = euros(q.cents); } };
      const forCustomer = [field(t("style"), style), lengthField, group(t("b_length"), time.el), field(t("name"), who), field(t("b_phone"), phone), field(t("b_price"), price), field(t("b_note"), note)];
      const forBreak = [field(t("b_to"), end), h("p", { class: "muted" }, t("break_p"))];
      const at = field("", start), show = () => { at.firstChild.textContent = t(rest ? "b_from" : "b_time"); forCustomer.forEach(e => { e.hidden = rest; }); forBreak.forEach(e => { e.hidden = !rest; }); if (!rest) lengthField.hidden = !quote()?.length; };
      const kind = !b && h("div", { class: "pair" }, [["kind_customer", false], ["kind_break", true]].map(([key, value]) => option("kind", t(key), value === rest, () => { rest = value; show(); })));
      if (!b) apply(); show();

      return form(async () => {
        const q = quote(), from = minutes(start.value);
        const row = { id: b?.id, day: day.value, start: from, minutes: rest ? minutes(end.value) - from : time.get(), isBreak: rest, name: rest ? t("kind_break") : who.value.trim(), phone: rest ? "" : phone.value.trim(), note: rest ? "" : note.value.trim(),
          style: rest ? "" : q ? q.service.name + (q.length ? ", " + q.length.name : "") : b?.style ?? "", cents: rest ? 0 : cents(price.value) };
        if (!row.name) { who.focus(); return toast(t("err_invalid"), true); }
        if (!(row.minutes > 0)) return toast(t("err_times"), true);
        try { await api.saveBooking(row); }
        catch (e) {
          if (e.message !== "overlap") return fail(e);
          if (!(await ask(t("overlap_h"), t("overlap_p"), t("overlap_yes")))) return;
          try { await api.saveBooking(row, true); } catch (x) { return fail(x); }
        }
        close();
        if (await act(() => {}) && b && !rest && (b.day !== row.day || b.start_min !== row.start)) tell({ ...b, ...row, start_min: row.start }, "moved");
      }, kind, h("div", { class: "pair when" }, field(t("b_day"), day), at), forCustomer, forBreak);
    });
  }

  /* ---- Customers: everybody who has an appointment appears here ---- */
  const visited = b => b.status === "done" || (b.status === "confirmed" && b.day < api.now().day), total = list => list.reduce((n, b) => n + b.price_cents, 0);
  const when = d => date(d, { day: "numeric", month: "long", ...(d.slice(0, 4) === api.now().day.slice(0, 4) ? {} : { year: "numeric" }) });
  function persons() { // whoever was here last comes first
    const all = new Map();
    for (const b of people.bookings) {
      if (!all.has(b.key)) all.set(b.key, { key: b.key, name: b.name, phone: b.phone, note: people.notes[b.key] ?? "", list: [] });
      all.get(b.key).list.push(b);
    }
    return [...all.values()].map(p => ({ ...p, visits: p.list.filter(visited) }));
  }
  const visits = p => (p.visits.length ? `${t(p.visits.length === 1 ? "visit_1" : "visits", { n: p.visits.length })}, ${t("c_last", { day: when(p.visits[0].day) })}` : t("c_new"));
  function customersPage() {
    const title = h("h1", {}, t("tab_customers")); if (!people) return [title, h("p", { class: "muted" }, t("loading"))];
    const all = persons(), list = rows([]), find = input(search, { type: "search", autocomplete: "off", oninput: () => { search = find.value; show(); } });
    let full = false; const rest = button("", () => { full = true; show(); }, { kind: "quiet" });
    const show = () => {
      const text = search.trim().toLowerCase(), digits = text.replace(/\D/g, "").replace(/^0+/, ""), hits = all.filter(p => p.name.toLowerCase().includes(text) || (digits.length > 2 && p.key.includes(digits)));
      const some = full ? hits : hits.slice(0, 50); // hundreds of lines at once would make an old phone slow
      rest.hidden = some.length === hits.length; rest.lastChild.textContent = t("c_all", { n: hits.length });
      list.replaceChildren(...(hits.length ? some.map(p => line(p.name, visits(p), "", () => customer(p))) : [h("p", { class: "empty" }, t("c_nobody"))]));
    };
    if (all.length) show();
    return [title, all.length ? [field(t("c_search"), find), list, rest] : h("p", { class: "empty" }, t("c_none"))];
  }
  function customer(p) {
    const paid = total(p.list.filter(b => b.status === "done")), missed = p.list.filter(b => b.status === "missed").length;
    sheet(p.name, close => {
      const text = h("textarea", { rows: 2, maxlength: 1000, value: p.note }), note = form(async () => { if (await act(() => api.saveNote(p.key, text.value))) close(); }, field(t("c_note"), text, t("c_note_p")));
      note.lastChild.classList.add("quiet");
      return [
        h("div", { class: "facts" }, p.phone && h("b", {}, p.phone), h("span", { class: "muted" }, [visits(p), paid > 0 && t("c_total", { sum: eur(paid) }), missed > 0 && t("c_missed", { n: missed })].filter(Boolean).join(", "))),
        p.phone && h("div", { class: "acts" }, link(t("call"), tel(p.phone), "phone"), link("WhatsApp", whatsapp(p.phone), "whatsapp-logo")),
        h("div", { class: "acts" }, button(t("add_booking"), () => { close(); editBooking(null, p); }, { ic: "plus" })),
        note,
        h("section", { class: "stack" }, h("h3", {}, t("tab_bookings")), rows(p.list.map(b => h("div", { class: "row" + (visited(b) ? "" : " off") }, h("span", {}, h("b", {}, `${when(b.day)}, ${hm(b.start_min)}`), h("small", {}, b.style)), h("span"), h("span", { class: "value" }, b.status === "done" ? eur(b.price_cents) : t("st_" + b.status)))))),
        removeLink(t("c_forget"), async () => { if (await ask(t("c_forget"), t("c_forget_p", { name: p.name }), t("remove_yes")) && await act(() => api.forget(p.key), t("removed"))) close(); }),
      ];
    });
  }

  /* ---- Money: an overview, not a cash register (the reason is in schema.sql) ---- */
  const KINDS = { out: ["goods", "rent", "wages", "power", "other_out"], in: ["walk_in", "sale", "other_in"] }, FIXED = ["rent", "wages", "power"];
  const turn = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7), lastDay = m => api.addDays(turn(m, 1) + "-01", -1);
  const monthName = (m, style = { month: "long", year: "numeric" }) => date(m + "-01", style);
  const openMonth = m => { month = m; act(() => {}, ""); };
  function moneyPage() {
    const top = head(h("h1", {}, t("tab_money")), button(t("add_entry"), () => editEntry(), { ic: "plus", kind: "small" })); if (!accounts) return [top, h("p", { class: "muted" }, t("loading"))];
    const now = api.now().day.slice(0, 7), { month: shown, months } = accounts, sum = m => months.find(x => x.month === m) ?? { month: m, earned: 0, spent: 0 }, { earned, spent } = sum(shown);
    const list = accounts.entries.filter(e => e.day.startsWith(shown)), open = accounts.open, fixed = m => accounts.entries.filter(e => e.day.startsWith(m) && FIXED.includes(e.category));
    const again = shown === now && !fixed(now).length ? fixed(turn(now, -1)) : []; // rent and wages are usually the same every month
    const figure = (label, cents, kind) => h("div", { class: kind }, h("dt", {}, label), h("dd", {}, eur(cents)));
    return [
      top,
      h("div", { class: "month" }, tool("caret-left", t("prev"), () => openMonth(turn(shown, -1)), { disabled: !months.some(x => x.month < shown) }), h("b", { role: "status" }, monthName(shown)), tool("caret-right", t("next"), () => openMonth(turn(shown, 1)), { disabled: shown >= now && !months.some(x => x.month > shown) })),
      h("dl", { class: "card sums" }, figure(t("left"), earned - spent, "all"), figure(t("earned"), earned, "in"), figure(t("spent"), spent, "out")),
      open > 0 && line(t("open_h"), t("open_p"), String(open), () => { go("bookings"); ticking = true; since = 365; act(() => {}, ""); }), // also the ones that were forgotten months ago
      again.length > 0 && button(t("copy_fixed", { month: monthName(turn(now, -1), { month: "long" }), sum: eur(-again.reduce((n, e) => n + e.cents, 0)) }), () => act(() => api.addEntries(again.map(({ day, cents, category, note }) => ({ day: [now + day.slice(7), lastDay(now)].sort()[0], cents, category, note })))), { kind: "quiet", ic: "copy" }),
      months.length > 0 && chart(shown, now, sum),
      h("section", {}, h("h2", {}, t("entries_h")), list.length ? rows(list.map(e => {
        const own = e.category !== "booking"; return line(own ? t("cat_" + e.category) : e.note || t("cat_booking"), [when(e.day), own ? e.note : t("cat_booking")].filter(Boolean).join(", "), (e.cents > 0 ? "+" : "") + eur(e.cents), () => (own ? editEntry(e) : finish({ id: e.id, style: e.note, price_cents: e.cents, status: "done" })));
      })) : h("p", { class: "empty" }, t("money_none"))),
      months.length > 0 && h("div", {}, button(t("file_h"), () => files(shown), { kind: "quiet", ic: "download-simple" })),
      h("p", { class: "muted" }, t("money_p")),
    ];
  }
  // Six months as pairs of columns. Tapping a pair opens the month, and the same numbers are there as a table.
  function chart(shown, now, sum) {
    const end = shown > now || shown <= turn(now, -6) ? shown : now, six = [5, 4, 3, 2, 1, 0].map(n => sum(turn(end, -n))), most = Math.max(...six.flatMap(x => [x.earned, x.spent])); if (!most) return null;
    const unit = 10 ** Math.floor(Math.log10(most)), top = [1, 2, 4, 6, 8, 10].find(n => n * unit >= most) * unit, year = end.slice(0, 4), all = accounts.months.filter(x => x.month.startsWith(year)), add = key => all.reduce((n, x) => n + x[key], 0);
    const whole = [...six, ...all].every(x => x.earned % 100 === 0 && x.spent % 100 === 0); // one style for all numbers in the table
    const bar = (kind, cents) => { const e = h("i", { class: kind }); e.style.height = `${(100 * cents) / top}%`; return e; }, words = x => `${t("earned")} ${eur(x.earned)}, ${t("spent")} ${eur(x.spent)}`;
    const cells = (label, x) => h("tr", {}, h("th", { scope: "row" }, label), [x.earned, x.spent, x.earned - x.spent].map(c => h("td", {}, eur(c, !whole))));
    return h("section", {}, h("h2", {}, t("six_h")), h("figure", { class: "card chart" },
      h("figcaption", {}, h("span", { class: "in" }, t("earned")), h("span", { class: "out" }, t("spent"))),
      h("div", { class: "plot" }, h("div", { class: "scale", "aria-hidden": "true" }, [top, top / 2, 0].map(c => h("span", {}, eur(c)))),
        six.map(x => h("button", { type: "button", "aria-label": `${monthName(x.month)}: ${words(x)}`, "aria-current": x.month === shown ? "true" : null, onclick: () => openMonth(x.month) },
          h("span", { class: "bars" }, bar("in", x.earned), bar("out", x.spent)), h("span", {}, monthName(x.month, { month: "short" })), h("span", { class: "tip" }, h("b", {}, eur(x.earned)), t("earned"), h("b", {}, eur(x.spent)), t("spent"))))),
      h("details", {}, h("summary", { class: "link" }, t("as_table"), icon("caret-down")), h("div", { class: "scroll", role: "region", tabindex: 0, "aria-label": t("six_h") }, h("table", {}, h("thead", {}, h("tr", {}, ["month", "earned", "spent", "left"].map(key => h("th", { scope: "col" }, t(key))))),
        h("tbody", {}, six.map(x => cells(monthName(x.month, { month: "short", year: "2-digit" }), x))), h("tfoot", {}, cells(t("year", { y: year }), { earned: add("earned"), spent: add("spent") })))))));
  }
  function editEntry(e = null) {
    let kind = e?.cents > 0 ? "in" : "out", what = e?.category ?? KINDS.out[0];
    sheet(t(e ? "change" : "add_entry"), close => {
      const today = api.now().day, amount = input(e ? euros(Math.abs(e.cents)) : "", { inputmode: "decimal", required: true }), day = input(e?.day ?? (month === today.slice(0, 7) ? today : lastDay(month)), { type: "date", required: true }), note = input(e?.note ?? "", { maxlength: 200 });
      const list = h("div", { class: "chips" }), show = () => { if (!KINDS[kind].includes(what)) what = KINDS[kind][0]; list.replaceChildren(...KINDS[kind].map(key => option("what", t("cat_" + key), key === what, () => { what = key; }))); };
      show();
      return [form(async () => {
        const c = cents(amount.value); if (!c) return toast(t("err_invalid"), true);
        const before = month; month = day.value.slice(0, 7);
        if (await act(() => api.save("entries", { id: e?.id, day: day.value, cents: kind === "in" ? c : -c, category: what, note: note.value.trim() }))) close(); else month = before;
      }, h("div", { class: "pair" }, ["out", "in"].map(key => option("kind", t("kind_" + key), key === kind, () => { kind = key; show(); }))), field(t("e_amount"), amount), group(t("e_for"), list), field(t("b_day"), day), field(t("b_note"), note)),
      e && removeLink(t("remove"), async () => { if (await erase("entries", e.id)) close(); })];
    });
  }
  // A list for the tax adviser that opens in Excel: always in German, with semicolons and decimal commas.
  function csv(list) {
    const de = key => i18n.in("de", key), text = s => `"${(/^[=+\-@\t]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"`; // Excel would run a text that starts with = as a formula
    return new Blob(["\ufeff" + [["Datum", "Art", "Wofür", "Notiz", "Betrag in Euro"].join(";"), ...[...list].reverse().map(e => [date(e.day, { day: "2-digit", month: "2-digit", year: "numeric" }, "de"), de(e.cents > 0 ? "kind_in" : "kind_out"), text(de("cat_" + e.category)), text(e.note), (e.cents / 100).toFixed(2).replace(".", ",")].join(";")), ""].join("\r\n")], { type: "text/csv" });
  }
  async function files(m) {
    const y = m.slice(0, 4); let year; try { year = (await api.accounts(y + "-01-01", y + "-12-31")).entries; } catch (e) { return fail(e); }
    const file = (label, name, list) => {
      const f = new File([csv(list)], `African-Village-${name}.csv`, { type: "text/csv" }), href = URL.createObjectURL(f);
      return h("a", { class: "btn quiet", href, download: f.name, onclick: e => { // a phone offers mail and WhatsApp, a computer saves the file
        if (!matchMedia("(pointer: coarse)").matches || !navigator.canShare?.({ files: [f] })) return;
        e.preventDefault(); navigator.share({ files: [f] }).catch(x => { if (x.name !== "AbortError") location.assign(href); });
      } }, icon("download-simple"), label);
    };
    sheet(t("file_h"), () => [h("p", {}, t("file_p")), h("div", { class: "stack" }, file(monthName(m), m, year.filter(e => e.day.startsWith(m))), file(t("year", { y }), y, year))]);
  }

  /* ---- Prices ---- */
  function pricesPage() {
    const list = site.services, move = (i, n) => { const ids = list.map(s => s.id); [ids[i], ids[i + n]] = [ids[i + n], ids[i]]; act(() => api.sortServices(ids), ""); };
    return [
      back(), head(h("h1", {}, t("tab_prices")), button(t("add_style"), () => editStyle(), { ic: "plus", kind: "small" })),
      !list.length && h("p", { class: "empty" }, t("no_styles")),
      rows(list.map((s, i) => sorting
        ? h("div", { class: "row" }, h("b", {}, s.name), tool("arrow-up", t("up"), () => move(i, -1), { disabled: i === 0 }), tool("arrow-down", t("down"), () => move(i, 1), { disabled: i === list.length - 1 }))
        : line(s.name, dur(s.minutes) + (s.active ? "" : `, ${t("hidden")}`), s.price_cents ? eur(s.price_cents) : t("on_request"), () => editStyle(s), !s.active, s.photo))),
      list.length > 1 && h("div", {}, h("button", { type: "button", class: "link", onclick: () => { sorting = !sorting; draw(); } }, t(sorting ? "done" : "sort"))),
      h("section", {}, head(h("h2", {}, t("lengths_h")), button(t("add_length"), () => editLength(), { ic: "plus", kind: "quiet small" })), h("p", { class: "muted" }, t("lengths_p")),
        rows(site.lengths.map(l => line(l.name, l.add_minutes ? "+" + dur(l.add_minutes) : "", "+" + eur(l.add_cents), () => editLength(l))))),
    ];
  }
  const languages = (en, da) => h("details", {}, h("summary", { class: "link" }, t("more"), icon("caret-down")), h("div", { class: "stack" }, field(t("name_en"), en, t("more_p")), field(t("name_da"), da)));
  const saveIn = async (table, row, close) => { if (await act(() => api.save(table, row))) close(); };

  // The picture of a style. It is uploaded when the sheet is saved, not before.
  function photoField(old) {
    let path = old, blob = null;
    const box = h("div", { class: "style-photo" });
    const pick = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => {
      if (!pick.files.length) return;
      try { blob = await shrink(pick.files[0], 960); path = "new"; show(URL.createObjectURL(blob)); } catch (e) { fail(e); }
      pick.value = "";
    } });
    const show = (src = path && api.photoUrl(path)) => box.replaceChildren(...[src ? h("img", { src, alt: "" }) : h("span", { class: "thumb" }, icon("images")), h("div", {},
      button(t(src ? "ph_change" : "ph_pick"), () => pick.click(), { kind: "quiet small", ic: "camera-plus" }),
      src && button(t("ph_off"), () => { path = ""; blob = null; show(); }, { kind: "quiet small", ic: "trash" })), isSample(path) && h("small", {}, t("ph_sample"))].filter(Boolean));
    show();
    return { el: group(t("s_photo"), box, pick), save: async () => (blob ? api.upload(blob) : path) };
  }
  function editStyle(s = null) {
    sheet(s ? s.name : t("new_style"), close => {
      const photo = photoField(s?.photo ?? "");
      const name = input(s?.name ?? "", { required: true, maxlength: 80 }), en = input(s?.name_en ?? "", { maxlength: 80 }), da = input(s?.name_da ?? "", { maxlength: 80 });
      const price = input(s ? euros(s.price_cents) : "", { inputmode: "decimal", required: true }), time = duration(s?.minutes ?? 120);
      const longer = toggle(t("s_by_length"), t("s_by_length_p"), s?.by_length ?? false), active = toggle(t("s_active"), t("s_active_p"), s?.active ?? true);
      return [form(async () => {
        if (time.get() < 15) return toast(t("err_invalid"), true);
        const row = { id: s?.id, name: name.value.trim(), name_en: en.value.trim(), name_da: da.value.trim(), price_cents: cents(price.value), minutes: time.get(), by_length: isOn(longer), active: isOn(active), ...(s ? {} : { sort: site.services.length + 1 }) };
        const done = await act(async () => { row.photo = await photo.save(); await api.save("services", row); });
        if (!done) return;
        if (s && s.photo !== row.photo) api.dropFile(s.photo).catch(console.error); // the old picture is not needed any more
        close();
      }, photo.el, field(t("name"), name), field(t("s_price"), price, t("s_price_p")), group(t("s_time"), time.el), longer, active, languages(en, da)),
      s && removeLink(t("remove"), async () => { if (await erase("services", s.id, t("remove_style_p", { name: s.name }))) { api.dropFile(s.photo).catch(console.error); close(); } })];
    });
  }
  function editLength(l = null) {
    sheet(l ? l.name : t("new_length"), close => {
      const name = input(l?.name ?? "", { required: true, maxlength: 80 }), en = input(l?.name_en ?? "", { maxlength: 80 }), da = input(l?.name_da ?? "", { maxlength: 80 }), price = input(l ? euros(l.add_cents) : "", { inputmode: "decimal", required: true }), time = duration(l?.add_minutes ?? 0);
      return [form(() => saveIn("lengths", { id: l?.id, name: name.value.trim(), name_en: en.value.trim(), name_da: da.value.trim(), add_cents: cents(price.value), add_minutes: time.get() }, close),
        field(t("name"), name), field(t("l_price"), price), group(t("l_time"), time.el), languages(en, da)),
      l && removeLink(t("remove"), async () => { if (await erase("lengths", l.id, t("remove_style_p", { name: l.name }))) close(); })];
    });
  }

  /* ---- Opening hours, days off, booking rules ---- */
  // Public holidays in Schleswig-Holstein: six fixed days and four that move with Easter (Gregorian calendar formula).
  function holidays(year) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7, f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
    const easter = `${year}-0${Math.floor(f / 31)}-${String((f % 31) + 1).padStart(2, "0")}`;
    return ["01-01", "05-01", "10-03", "10-31", "12-25", "12-26"].map(x => `${year}-${x}`).concat([-2, 1, 39, 50].map(n => api.addDays(easter, n)));
  }
  const daysIn = (a, b) => { const list = []; for (let d = a; d <= b && list.length < 400; d = api.addDays(d, 1)) list.push(d); return list; };
  function hoursPage() {
    const cfg = site.settings, today = api.now().day, off = api.ranges(site.closed.filter(d => d >= today)), short = { day: "numeric", month: "long" }, long = { ...short, year: "numeric" };
    const missing = [0, 1].flatMap(n => holidays(+today.slice(0, 4) + n)).filter(d => d >= today && d <= api.addDays(today, 365) && !site.closed.includes(d)).sort();
    const span = ([a, b]) => (a === b ? date(a, { weekday: "short", ...long }) : `${date(a, a.slice(0, 4) === b.slice(0, 4) ? short : long)} ${t("h_to")} ${date(b, long)}`);
    // Taking a vacation out again leaves the public holidays inside it closed. They get their own line and can be taken out too.
    const without = r => { const days = daysIn(...r), red = r.flatMap(d => holidays(+d.slice(0, 4))), own = days.filter(d => !red.includes(d)); return own.length ? own : days; };
    const rule = (key, options) => field(t("r_" + key), select(options.some(([v]) => v === cfg[key]) ? options : [[cfg[key], String(cfg[key])], ...options], cfg[key], { onchange: e => act(() => api.saveSettings({ [key]: +e.target.value })) }));
    return [
      back(), h("h1", {}, t("tab_hours")),
      h("section", {}, h("h2", {}, t("week_h")), rows(WEEK.map(d => {
        const list = site.hours.filter(o => o.dow === d).map(o => h("div", {}, `${hm(o.open_min)} - ${hm(o.close_min)}`));
        return line(weekday(d), "", list.length ? list : t("closed"), () => editDay(d), !list.length);
      }))),
      h("section", {}, head(h("h2", {}, t("off_h")), button(t("off_add"), editOff, { ic: "plus", kind: "small" })), h("p", { class: "muted" }, t("off_p")),
        off.length ? rows(off.map(r => h("div", { class: "row tight" }, h("b", {}, span(r)), h("span"), tool("trash", `${t("remove")}: ${span(r)}`, () => act(() => api.removeClosed(without(r)), t("removed")))))) : h("p", { class: "empty" }, t("off_none")),
        missing.length > 0 && button(t("off_holidays"), () => addOff(missing), { kind: "quiet", ic: "calendar-x" })),
      h("section", {}, h("h2", {}, t("rules_h")), h("div", { class: "card" },
        toggle(t("r_on"), "", cfg.booking_on, on => act(() => api.saveSettings({ booking_on: on }))),
        toggle(t("r_auto"), t("r_auto_p"), cfg.auto_confirm, on => act(() => api.saveSettings({ auto_confirm: on }))),
        rule("customers_at_once", [1, 2, 3, 4, 5, 6, 8, 10].map(n => [n, String(n)])),
        rule("notice_hours", [[0, t("n_0")], ...[2, 4, 12].map(n => [n, t("n_hours", { n })]), [24, t("n_day")], ...[2, 3, 7].map(n => [n * 24, t("n_days", { n })])]),
        rule("days_ahead", [[14, t("weeks", { n: 2 })], [30, t("month_1")], [60, t("months", { n: 2 })], [90, t("months", { n: 3 })], [180, t("months", { n: 6 })], [365, t("months", { n: 12 })]]))),
    ];
  }
  function editDay(d) {
    const own = site.hours.filter(o => o.dow === d), usual = own.length ? own : site.hours.length ? [site.hours[0]] : [{ open_min: 600, close_min: 1200 }];
    sheet(weekday(d), close => {
      const list = (value, label) => select([...new Set([...Array(37).keys()].map(x => 360 + x * 30).concat(value))].sort((a, b) => a - b).map(m => [m, hm(m)]), value, { "aria-label": label });
      const range = (label, a, b) => { const x = list(a, `${label} ${t("h_from")}`), y = list(b, `${label} ${t("h_to")}`); return { el: h("div", { class: "field", role: "group", "aria-label": label }, h("span", {}, label), h("div", { class: "range" }, x, h("span", {}, t("h_to")), y)), get: () => [+x.value, +y.value] }; };
      const work = range(t("d_hours"), usual[0].open_min, usual.at(-1).close_min), rest = range(t("d_break"), usual[1] ? usual[0].close_min : 780, usual[1]?.open_min ?? 840);
      const show = () => { [work.el, pause, all].forEach(e => { e.hidden = !isOn(open); }); rest.el.hidden = !isOn(open) || !isOn(pause); };
      const open = toggle(t("d_open"), "", own.length > 0, () => show()), pause = toggle(t("d_pause"), t("d_pause_p"), usual.length > 1, () => show()), all = toggle(t("d_all"), "", false);
      show();
      return form(async () => {
        const [a, z] = work.get(), [x, y] = rest.get(), days = isOn(open) && isOn(all) ? WEEK.filter(w => w === d || site.hours.some(o => o.dow === w)) : [d];
        if (isOn(open) && !(isOn(pause) ? a < x && x < y && y < z : a < z)) return toast(t("err_times"), true);
        const times = !isOn(open) ? [] : isOn(pause) ? [[a, x], [y, z]] : [[a, z]];
        if (await act(() => api.saveHours([...site.hours.filter(o => !days.includes(o.dow)), ...days.flatMap(w => times.map(([open_min, close_min]) => ({ dow: w, open_min, close_min })))]))) close();
      }, open, work.el, pause, rest.el, all);
    });
  }
  function editOff() {
    const today = api.now().day;
    sheet(t("off_new"), close => {
      const from = input("", { type: "date", min: today, required: true }), to = input("", { type: "date", min: today });
      return form(async () => {
        const last = to.value || from.value; if (last < from.value) return toast(t("err_times"), true);
        await addOff(daysIn(from.value, last), close);
      }, field(t("off_from"), from), field(t("off_to"), to, t("off_to_p")));
    });
  }
  async function addOff(days, close = () => {}) {
    if (!(await act(() => api.addClosed(days)))) return;
    close();
    const n = bookings.filter(b => days.includes(b.day) && b.status !== "cancelled" && b.places !== BREAK).length;
    if (n) sheet(t("off_hit"), done => [h("p", {}, t("off_hit_p", { n })), h("div", { class: "acts" }, button(t("off_see"), () => { done(); go("bookings"); }), button(t("done"), done, { kind: "quiet" }))]);
  }

  /* ---- Photos ---- */
  // Smaller files load faster, and drawing them again removes hidden data such as the place where they were taken.
  async function shrink(file, max = 1600) {
    const img = await createImageBitmap(file).catch(() => { throw new Error("photo"); }), f = Math.min(1, (api.connected ? max : 700) / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error("photo"))), "image/jpeg", 0.82));
  }
  async function upload(files) {
    const done = await act(async () => { for (const [i, f] of files.entries()) { toast(t("ph_busy", { i: i + 1, n: files.length }), false, true); await api.addPhoto(await shrink(f)); } }, t("ph_ok"));
    if (!done && site) await act(() => {}, ""); // show the ones that did arrive
  }
  function photosPage() {
    const pick = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => pick.files.length && upload([...pick.files]) }), cover = site.photos[0];
    return [
      back(), h("h1", {}, t("tab_photos")), pick, button(t("ph_add"), () => pick.click(), { ic: "camera-plus" }),
      h("p", { class: "muted" }, t("ph_p")),
      site.photos.length ? h("div", { class: "photo-grid" }, site.photos.map(p => h("figure", {}, h("img", { src: api.photoUrl(p.path), alt: "", loading: "lazy" }), h("div", {},
        tool(p === cover ? "star-fill" : "star", t("ph_cover"), () => act(() => api.setCover(p.id)), { class: "icon-btn" + (p === cover ? " on" : ""), "aria-pressed": String(p === cover) }),
        tool("trash", t("remove"), async () => { if (await ask(t("remove"), t("ph_remove_p"), t("remove_yes"))) act(() => api.removePhoto(p), t("removed")); })))))
        : h("p", { class: "empty" }, t("ph_none")),
    ];
  }

  /* ---- Website: what is open to everybody, and the way to prices, hours and photos ---- */
  const FORMS = {
    contact: { name: "text", phone: "tel", whatsapp: "tel", email: "email", street: "text", city: "text", maps_url: "link", facebook: "link", instagram: "link" },
    text: { notice: "long", about: "long" },
    legal: { owner_name: "text", vat_id: "text", legal_note: "long" },
  };
  function websitePage() {
    const cfg = site.settings, days = WEEK.filter(d => site.hours.some(o => o.dow === d)).length;
    return [
      h("h1", {}, t("tab_website")),
      h("div", { class: "card" }, toggle(t("live"), t("live_p"), cfg.live, async on => { if (on) { await goLive(); draw(); } else act(() => api.saveSettings({ live: false })); }), site.push && pushSwitch()),
      rows([
        line(t("tab_prices"), t("n_styles", { n: site.services.length }), "", () => go("prices")), line(t("tab_hours"), t("n_open", { n: days }), "", () => go("hours")), line(t("tab_photos"), t("n_photos", { n: site.photos.length }), "", () => go("photos")),
        ...Object.keys(FORMS).map(key => line(t(key + "_h"), key === "legal" && !hasOwner() ? t("owner_missing") : t(key + "_p"), "", () => editShop(key))),
        api.connected && line(t("change_password"), "", "", changePassword),
      ]),
      h("div", {}, h("button", { type: "button", class: "link", onclick: async () => { if (push === "on") await api.pushOff().catch(() => {}); await api.logout(); login(); } }, icon("sign-out"), t("logout"))),
    ];
  }
  // Only for the phone or computer the panel is open on.
  function pushSwitch() {
    const e = toggle(t("push"), t(["home", "blocked"].includes(push) ? "push_" + push : "push_p"), push === "on", on => act(() => (on ? api.pushOn(site.push, i18n.lang) : api.pushOff()), t(on ? "push_ok" : "saved")));
    e.querySelector("input").disabled = push === "home"; return e;
  }
  function editShop(key, note = "", then = () => {}) {
    const cfg = site.settings;
    sheet(t(key + "_h"), close => {
      const inputs = Object.entries(FORMS[key]).map(([k, type]) => [k, type, type === "long" ? h("textarea", { rows: 3, maxlength: k === "notice" ? 300 : 1000, value: cfg[k] })
        : input(cfg[k], { type: type === "link" ? "text" : type, inputmode: type === "link" ? "url" : null, required: k === "name", maxlength: 200 })]);
      return [note && h("p", {}, note), form(async () => {
        const patch = Object.fromEntries(inputs.map(([k, type, e]) => { const v = e.value.trim(); return [k, type === "link" && v && !v.startsWith("https://") ? "https://" + v.replace(/^http:\/\//, "") : v]; }));
        if (await act(() => api.saveSettings(patch))) { close(); then(); }
      }, inputs.map(([k, , e]) => field(t("f_" + k), e, i18n.has(`f_${k}_p`) && t(`f_${k}_p`))))];
    });
  }
  const passwordField = (label, props, hint) => {
    const e = input("", { type: "password", required: true, ...props });
    return { value: () => e.value, el: h("div", { class: "stack" }, field(label, e, hint), h("label", { class: "check" }, h("input", { type: "checkbox", onchange: x => { e.type = x.target.checked ? "text" : "password"; } }), h("span", {}, t("show_password")))) };
  };
  function changePassword() {
    sheet(t("change_password"), close => { const p = passwordField(t("new_password"), { autocomplete: "new-password", minlength: 10 }, t("new_password_p")); return form(async () => { if (await act(() => api.setPassword(p.value()), t("saved"), false)) close(); }, p.el); });
  }

  /* ---- Everything together ---- */
  const PAGES = { bookings: bookingsPage, customers: customersPage, money: moneyPage, website: websitePage, prices: pricesPage, hours: hoursPage, photos: photosPage };
  function menu() {
    const waiting = bookings.filter(b => b.status === "pending" && b.day >= api.now().day).length;
    document.title = `${waiting ? `(${waiting}) ` : ""}${t("panel")} | ${site.settings.name}`; tabs.hidden = false;
    tabs.replaceChildren(...Object.entries({ ...TABS, ...PARTS }).map(([key, ic]) => h("button", { type: "button", "data-tab": key, class: PARTS[key] ? "part" : null, "aria-current": key === tab ? "page" : key === "website" && PARTS[tab] ? "true" : null, onclick: () => go(key) }, icon(ic), t("tab_" + key), key === "bookings" && waiting > 0 && h("span", { class: "count" }, String(waiting)))));
  }
  const state = list => JSON.stringify([list, list.filter(b => begun(b)).map(b => b.id)]);
  let drawn = "";
  function draw() { drawn = state(bookings); menu(); view.replaceChildren(...PAGES[tab]().flat(3).filter(Boolean)); }
  function show(key) {
    tab = key; sorting = ticking = past = false; since = 31; search = ""; if (!site) return;
    draw(); scrollTo(0, 0);
    if (key === "customers" || key === "money") load().then(draw, fail);
  }
  const go = key => { if (key !== tab) history.pushState(null, "", "#" + key); show(key); };
  addEventListener("popstate", () => { document.querySelectorAll("dialog").forEach(d => d.close()); show(here()); }); // the browser's back button

  function login(note = "") {
    document.querySelectorAll("dialog").forEach(d => d.close());
    site = null; tabs.hidden = true; document.title = t("panel");
    const mail = input("", { type: "email", autocomplete: "username", required: api.connected }), pass = passwordField(t("password"), { autocomplete: "current-password", required: api.connected }), error = h("p", { class: "error", role: "alert" }, note), b = h("button", { class: "btn" }, t(api.connected ? "login" : "demo_open"));
    view.replaceChildren(h("h1", {}, t(api.connected ? "login" : "panel")), h("p", { class: "muted" }, t(api.connected ? "login_p" : "demo_p")), h("form", { class: "stack", onsubmit: async e => {
      e.preventDefault(); b.disabled = true; error.textContent = "";
      try { await api.login(mail.value.trim(), pass.value()); await load(); draw(); } catch (x) { error.textContent = t(i18n.has("err_" + x.message) ? "err_" + x.message : "err_network"); b.disabled = false; }
    } }, api.connected && [field(t("email"), mail), pass.el], error, b));
  }

  // New requests appear without reloading, but never while a sheet is open.
  const busy = () => document.hidden || !site || document.querySelector("dialog[open]");
  async function look() {
    if (busy()) return;
    try {
      const fresh = await recent();
      if (busy() || state(fresh) === drawn) return;
      const known = new Set(bookings.map(b => b.id)), isNew = fresh.some(b => b.status === "pending" && !known.has(b.id));
      bookings = fresh; if (view.contains(document.activeElement) && document.activeElement.matches("input")) menu(); else draw(); // nobody loses what they are typing
      if (isNew) toast(t("fresh"));
    } catch (e) { if (e.message === "login") login(t("err_again")); }
  }
  setInterval(look, 60000);
  document.addEventListener("visibilitychange", look);
  navigator.serviceWorker?.addEventListener("message", e => { // from sw.js: a message has arrived on this phone, or was tapped
    if (e.data === "bookings") { document.querySelectorAll("dialog").forEach(d => d.close()); go("bookings"); }
    look();
  });

  if (i18n.lang === "da") i18n.lang = "de"; // the panel speaks German and English
  themeButton($("theme")); texts(); $("lang").value = i18n.lang;
  $("lang").addEventListener("change", e => { i18n.lang = e.target.value; texts(); site ? draw() : login(); if (site && push === "on") api.pushOn(site.push, i18n.lang).catch(fail); }); // the messages speak the same language
  if (!api.loggedIn()) login();
  else load().then(draw).catch(e => (e.message === "login" ? login(t("err_again")) : view.replaceChildren(h("p", { class: "error" }, t("err_network")), button(t("retry"), () => location.reload()))));
})();
