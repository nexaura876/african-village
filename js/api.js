// Talks to the database (Supabase). Without an address in config.js the preview in demo.js takes over.
window.api = (() => {
  const { supabaseUrl: BASE, supabaseKey: KEY } = window.AV, connected = Boolean(BASE && KEY);

  /* ---- Time: always the clock in Flensburg, wherever the visitor is. Times are minutes after midnight. ---- */
  const flensburg = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const now = () => {
    const p = Object.fromEntries(flensburg.formatToParts(new Date()).map(x => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, min: p.hour * 60 + +p.minute };
  };
  const number = day => Date.parse(day + "T00:00:00Z") / 864e5;
  const addDays = (day, n) => new Date((number(day) + n) * 864e5).toISOString().slice(0, 10);
  const dow = day => new Date(day + "T00:00:00Z").getUTCDay();

  /* ---- Price and free times. The database checks the same rules again when somebody books. ---- */
  const quote = (site, serviceId, lengthId) => {
    const service = site.services.find(x => x.id === serviceId); if (!service) return null;
    const length = service.by_length ? site.lengths.find(x => x.id === lengthId) : null;
    return { service, length, minutes: service.minutes + (length?.add_minutes ?? 0), cents: service.price_cents && service.price_cents + (length?.add_cents ?? 0) }; // 0 = price on request
  };
  const hasRoom = (site, day, start, end, places = 1, skip = null) => {
    const cap = site.settings.customers_at_once, busy = site.busy.filter(b => b.day === day && b.start_min < end && b.end_min > start && (!skip || b.id !== skip));
    return [start, ...busy.map(b => b.start_min).filter(m => m > start)]
      .every(m => busy.reduce((sum, b) => sum + (b.start_min <= m && b.end_min > m ? b.places : 0), 0) + Math.min(places, cap) <= cap);
  };
  const slots = (site, day, minutes) => {
    const cfg = site.settings, n = now(), earliest = number(n.day) * 1440 + n.min + cfg.notice_hours * 60, out = [];
    if (site.closed.includes(day) || number(day) > number(n.day) + cfg.days_ahead) return out;
    for (const o of site.hours.filter(x => x.dow === dow(day)))
      for (let s = o.open_min; s + minutes <= o.close_min; s += 30)
        if (number(day) * 1440 + s >= earliest && hasRoom(site, day, s, s + minutes)) out.push(s);
    return out;
  };
  // ["2027-01-01", "2027-01-02", "2027-03-26"] becomes [["2027-01-01", "2027-01-02"], ["2027-03-26", "2027-03-26"]]
  const ranges = days => days.reduce((list, d) => { const last = list.at(-1); if (last && addDays(last[1], 1) === d) last[1] = d; else list.push([d, d]); return list; }, []);
  const tools = { connected, now, addDays, dow, ranges, quote, hasRoom, slots };
  if (!connected) return { ...tools, ...window.demo(tools) };

  /* ---- Requests ---- */
  const KNOWN = ["off", "invalid", "changed", "unavailable", "too_many", "overlap", "denied", "same_password"];
  async function send(path, { method = "POST", body, token, headers = {} } = {}) {
    const file = body instanceof Blob, head = { apikey: KEY, ...headers };
    if (token) head.Authorization = "Bearer " + token;
    if (body && !file) head["Content-Type"] = "application/json";
    let res, data = null;
    try { res = await fetch(BASE + path, { method, headers: head, body: body && !file ? JSON.stringify(body) : body }); } catch { throw new Error("network"); }
    try { data = JSON.parse(await res.text()); } catch {}
    if (res.ok) return data;
    const why = data?.error_code ?? data?.message; // the login service and the photo store say "please log in again" in their own way
    if (res.status === 401 || why === "bad_jwt" || why === "session_not_found" || data?.statusCode === "403") { if (token) keep(null); throw new Error("login"); }
    throw new Error(KNOWN.includes(why) ? why : data?.code === "42501" ? "denied" : /^2[23]/.test(data?.code) ? "invalid" : "network");
  }

  /* ---- Login of the salon ---- */
  const saved = () => { try { return JSON.parse(localStorage.getItem("av_login")); } catch { return null; } };
  const keep = s => (s ? localStorage.setItem("av_login", JSON.stringify({ access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000 })) : localStorage.removeItem("av_login"));
  async function signIn(kind, body) {
    const res = await fetch(`${BASE}/auth/v1/token?grant_type=${kind}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res || res.status >= 500 || res.status === 429) throw new Error("network");
    if (!res.ok) { keep(null); throw new Error("login"); }
    keep(await res.json());
  }
  let renewing = null;
  async function token() {
    const s = saved(); if (!s) throw new Error("login");
    if (s.until - Date.now() > 60000) return s.access;
    renewing ??= signIn("refresh_token", { refresh_token: s.refresh }).finally(() => { renewing = null; });
    await renewing; return saved().access;
  }

  const salon = async (path, options) => send(path, { ...options, token: await token() });
  const rpc = (name, body) => salon("/rest/v1/rpc/" + name, { body });
  // The database answers "0 rows" when an entry is gone. That must not look like a success.
  const rows = async (path, options) => { const d = await salon("/rest/v1/" + path, { ...options, headers: { Prefer: "return=representation" } }); if (!d?.length) throw new Error("changed"); };
  const by = id => "id=eq." + encodeURIComponent(id);
  // Pictures: "images/..." belongs to the website (examples). Everything else is a file the salon has uploaded.
  const ownFile = path => Boolean(path) && !path.startsWith("images/");
  async function upload(blob) {
    const path = crypto.randomUUID() + ".jpg";
    await salon("/storage/v1/object/photos/" + path, { body: blob, headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=31536000" } });
    return path;
  }
  const dropFile = async path => { if (ownFile(path)) await salon("/storage/v1/object/photos/" + path, { method: "DELETE" }); };

  return {
    ...tools,
    site: async (asSalon = false) => (asSalon ? rpc("site", {}) : send("/rest/v1/rpc/site", { body: {} })),
    book: b => send("/rest/v1/rpc/book", { body: { p_service: b.service, p_length: b.length, p_day: b.day, p_start: b.start, p_name: b.name, p_phone: b.phone, p_note: b.note, p_lang: b.lang } }),

    loggedIn: () => Boolean(saved()),
    async login(email, password) {
      await signIn("password", { email, password });
      if ((await rpc("is_admin", {})) !== true) { keep(null); throw new Error("denied"); }
    },
    async logout() { const s = saved(); keep(null); if (s) await send("/auth/v1/logout?scope=local", { token: s.access }).catch(() => {}); },
    setPassword: password => salon("/auth/v1/user", { method: "PUT", body: { password } }),

    bookings: async from => (await salon(`/rest/v1/bookings?day=gte.${from}&order=day.desc,start_min.desc`, { method: "GET" })).reverse(), // Supabase sends 1000 rows at most, so the newest have to come first
    saveBooking: (b, force = false) => rpc("admin_book", { p_id: b.id ?? null, p_day: b.day, p_start: b.start, p_minutes: b.minutes, p_style: b.style, p_cents: b.cents, p_name: b.name, p_phone: b.phone, p_note: b.note, p_break: b.isBreak, p_force: force }),
    setStatus: (id, status, cents = null) => rpc("set_status", { p_id: id, p_status: status, p_cents: cents }),
    finish: ids => rpc("finish", { p_ids: ids }),
    history: () => rpc("history", {}),
    saveNote: (key, note) => rpc("save_note", { p_key: key, p_note: note }),
    forget: key => rpc("forget", { p_key: key }),
    accounts: (from, to) => rpc("accounts", { p_from: from, p_to: to }),
    addEntries: list => rows("entries", { method: "POST", body: list }),
    // table: services, lengths, bookings or entries
    save: (table, { id, ...row }) => rows(table + (id ? "?" + by(id) : ""), { method: id ? "PATCH" : "POST", body: row }),
    remove: (table, id) => rows(`${table}?${by(id)}`, { method: "DELETE" }),
    sortServices: ids => rpc("sort_services", { p_ids: ids }),
    saveSettings: patch => rows("settings?id=eq.1", { method: "PATCH", body: patch }),
    saveHours: list => rpc("save_hours", { p_hours: list }),
    addClosed: days => salon("/rest/v1/closed_days", { body: days.map(day => ({ day })), headers: { Prefer: "resolution=ignore-duplicates" } }),
    removeClosed: days => rows(`closed_days?day=in.(${days.join()})`, { method: "DELETE" }),

    photoUrl: path => (ownFile(path) ? `${BASE}/storage/v1/object/public/photos/${path}` : path),
    upload, dropFile,
    addPhoto: async blob => rows("photos", { method: "POST", body: { path: await upload(blob) } }),
    async removePhoto(p) { await rows(`photos?${by(p.id)}`, { method: "DELETE" }); await dropFile(p.path); },
    setCover: id => rpc("set_cover", { p_id: id }),

    // Messages on this phone. The browser hands out an address, the database keeps it, the function "notify" sends to it.
    async pushState() {
      if (!("PushManager" in window)) return "home"; // iPhones only allow it for pages on the home screen
      const reg = await navigator.serviceWorker.getRegistration();
      return (await reg?.pushManager.getSubscription()) ? "on" : Notification.permission === "denied" ? "blocked" : "off";
    },
    async pushOn(key, lang) {
      if ((await Notification.requestPermission()) !== "granted") throw new Error("blocked");
      await navigator.serviceWorker.register("sw.js");
      const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), { endpoint, keys } = sub.toJSON();
      await rpc("push_on", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_lang: lang });
    },
    async pushOff() {
      const reg = await navigator.serviceWorker.getRegistration(), sub = await reg?.pushManager.getSubscription(); if (!sub) return;
      await rpc("push_off", { p_endpoint: sub.endpoint }); await sub.unsubscribe();
    },
  };
})();
