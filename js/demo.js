// Preview without a database: the same rules, stored in this browser only. Not used once config.js is filled in.
// It starts with invented customers and costs, so everybody sees what the salon panel looks like after some months.
window.demo = ({ now, addDays, quote, hasRoom, slots }) => {
  const KEY = "av_preview_2", id = () => crypto.randomUUID(), person = b => window.ui.intl(b.phone) || b.name.trim().toLowerCase();
  const start = () => ({
    settings: { name: "African Village", phone: "+49 1521 0425855", whatsapp: "", email: "Villageafrican@yahoo.com", street: "Doktor-Todsen-Straße 7", city: "24937 Flensburg",
      maps_url: "https://maps.app.goo.gl/wJfXRauGVb8HByVp6", facebook: "https://www.facebook.com/p/African-Village-100063554831506/", instagram: "", notice: "", about: "", owner_name: "", vat_id: "", legal_note: "",
      customers_at_once: 1, notice_hours: 2, days_ahead: 60, auto_confirm: false, booking_on: true, live: false },
    services: [["Box Braids", "Box braids", "Box braids", 240, 12000, true, "box-braids"], ["Knotless Braids", "Knotless braids", "Knotless braids", 270, 15000, true, "knotless-braids"],
      ["Cornrows", "Cornrows", "Cornrows", 90, 5000, false, "cornrows"], ["Twists", "Twists", "Twists", 210, 11000, true, "twists"],
      ["Dreadlocks pflegen", "Dreadlock care", "Pleje af dreadlocks", 120, 7000, false, "dreadlocks"], ["Extensions", "Hair extensions", "Hair extensions", 180, 13000, false, "extensions"]]
      .map(([name, name_en, name_da, minutes, price_cents, by_length, file], i) => ({ id: id(), sort: i + 1, name, name_en, name_da, minutes, price_cents, by_length, photo: `images/${file}.webp`, active: true })),
    lengths: [["Schulterlang", "Shoulder length", "Skulderlængde", 0, 0], ["Rückenlang", "Mid-back", "Midt på ryggen", 60, 3000], ["Hüftlang", "Waist length", "Hoftelængde", 120, 6000]]
      .map(([name, name_en, name_da, add_minutes, add_cents]) => ({ id: id(), name, name_en, name_da, add_minutes, add_cents })),
    hours: [1, 2, 3, 4, 5, 6].map(dow => ({ dow, open_min: 600, close_min: 1200 })),
    closed: ["2027-01-01", "2027-03-26", "2027-03-29", "2027-05-01", "2027-05-06", "2027-05-17", "2027-10-03", "2027-10-31", "2027-12-25", "2027-12-26"],
    photos: [], bookings: [], entries: [], notes: {},
  });
  // The phone numbers are the ones German films use. They belong to nobody.
  function samples(d) {
    const { day: today } = now(), open = (day, step) => { while (!new Date(day).getUTCDay() || d.closed.includes(day)) day = addDays(day, step); return day; }; // nobody works on Sundays and holidays
    const people = [["Amina D.", "de"], ["Grace O.", "en"], ["Leonie P.", "de"], ["Freja H.", "da"], ["Fatou S.", "de"], ["Blessing A.", "en"], ["Nadia K.", "de"], ["Emma J.", "de"]];
    const add = (days, who, what, start, status, note = "") => {
      const s = d.services[what % 6], l = s.by_length ? d.lengths[who % 3] : null, minutes = s.minutes + (l?.add_minutes ?? 0), [name, lang] = people[who % 8];
      d.bookings.push({ id: id(), day: open(addDays(today, days), days < 0 ? -1 : 1), start_min: start, end_min: start + minutes, style: s.name + (l ? ", " + l.name : ""), price_cents: s.price_cents + (l?.add_cents ?? 0), name, phone: "0171 392001" + (who % 8), note, lang, status, by_salon: false, places: 1 });
    };
    for (let n = 0, ago = 165; ago > 4; n++, ago -= 1 + (n % 3)) add(-ago, n * 3, n * 5 + (n % 4), 600 + (n % 3) * 90, n % 17 === 9 ? "missed" : "done");
    add(-3, 4, 0, 600, "confirmed"); add(-1, 1, 2, 720, "confirmed"); add(1, 0, 3, 600, "confirmed", "Farbe: dunkelbraun mit Kupfer"); add(1, 6, 2, 960, "confirmed"); add(4, 3, 4, 630, "confirmed"); add(3, 7, 1, 600, "pending", "Geht auch etwas später?");
    for (let n = 5; n >= 0; n--) {
      const month = addDays(today.slice(0, 7) + "-15", -30.4 * n).slice(0, 7);
      for (const [on, cents, category, note] of [["02", -65000, "rent", ""], ["05", -8900, "power", ""], ["11", -(11800 + n * 2300), "goods", "Kunsthaar"], ["18", 4900 + n * 1100, "sale", "Haaröl und Extensions"], ["23", 6000 + n * 1500, "walk_in", ""]])
        if (`${month}-${on}` <= today) d.entries.push({ id: id(), day: `${month}-${on}`, cents, category, note });
    }
    d.notes[window.ui.intl("0171 3920010")] = "Mag es locker geflochten. Haarfarbe 4.";
    return d;
  }
  const write = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { throw new Error("storage"); } return d; };
  const read = () => { let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch {} return d || write(samples(start())); };
  const change = work => { const d = read(), r = work(d); write(d); return r; };
  const gone = b => b.status === "cancelled" || b.status === "missed", view = d => ({ ...d, busy: d.bookings.filter(b => !gone(b)) });
  const upload = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("photo")); r.readAsDataURL(blob); });
  const find = (list, x) => { const row = list.find(r => r.id === x); if (!row) throw new Error("changed"); return row; };

  return {
    site: async (asSalon = false) => {
      const d = view(read());
      d.services = d.services.filter(s => s.active || asSalon).sort((a, b) => a.sort - b.sort); d.lengths.sort((a, b) => a.add_cents - b.add_cents || a.add_minutes - b.add_minutes);
      d.photos.sort((a, b) => b.cover - a.cover); return d;
    },
    book: async b => change(d => {
      const q = quote(d, b.service, b.length);
      if (!d.settings.booking_on) throw new Error("off");
      if (!q?.service.active) throw new Error("changed");
      if (!slots(view(d), b.day, q.minutes).includes(b.start)) throw new Error("unavailable");
      const status = d.settings.auto_confirm ? "confirmed" : "pending";
      d.bookings.push({ id: id(), day: b.day, start_min: b.start, end_min: b.start + q.minutes, style: q.service.name + (q.length ? ", " + q.length.name : ""), price_cents: q.cents, name: b.name, phone: b.phone, note: b.note, lang: b.lang, status, by_salon: false, places: 1 });
      return status;
    }),
    loggedIn: () => localStorage.getItem("av_preview_login") === "1",
    login: async () => localStorage.setItem("av_preview_login", "1"),
    logout: async () => localStorage.removeItem("av_preview_login"),
    setPassword: async () => {},
    bookings: async from => read().bookings.filter(b => b.day >= from).sort((a, b) => a.day.localeCompare(b.day) || a.start_min - b.start_min),
    saveBooking: async (b, force = false) => change(d => {
      const places = b.isBreak ? 99 : 1, end = b.start + b.minutes;
      if (!b.name.trim() || end > 1440) throw new Error("invalid");
      if (!force && !hasRoom(view(d), b.day, b.start, end, places, b.id)) throw new Error("overlap");
      const row = { day: b.day, start_min: b.start, end_min: end, style: b.style, price_cents: b.cents, name: b.name, phone: b.phone, note: b.note, status: "confirmed", places }, old = b.id && find(d.bookings, b.id);
      if (old) Object.assign(old, row, old.status === "done" && b.day <= now().day ? { status: "done" } : {}); else d.bookings.push({ id: id(), lang: "de", by_salon: true, ...row });
    }),
    setStatus: async (x, status, cents = null) => change(d => {
      const b = find(d.bookings, x);
      if (["done", "missed"].includes(status) && (b.day > now().day || b.places !== 1)) throw new Error("invalid");
      if (gone(b) && !gone({ status }) && !hasRoom(view(d), b.day, b.start_min, b.end_min, b.places)) throw new Error("overlap");
      b.status = status; b.price_cents = cents ?? b.price_cents;
    }),
    finish: async ids => change(d => d.bookings.filter(b => ids.includes(b.id) && b.status === "confirmed" && b.places === 1 && b.day <= now().day).forEach(b => { b.status = "done"; })),
    history: async () => { const d = read(); return { bookings: d.bookings.filter(b => b.name && b.places === 1).map(b => ({ ...b, key: person(b) })).sort((a, b) => b.day.localeCompare(a.day) || b.start_min - a.start_min), notes: d.notes }; },
    saveNote: async (key, note) => change(d => { if (note.trim()) d.notes[key] = note.trim(); else delete d.notes[key]; }),
    forget: async key => change(d => { d.bookings.filter(b => b.name && b.places === 1 && person(b) === key).forEach(b => Object.assign(b, { name: "", phone: "", note: "" }, ["pending", "confirmed"].includes(b.status) && b.day >= now().day ? { status: "cancelled" } : {})); delete d.notes[key]; }),
    accounts: async (from, to) => {
      const d = read(), all = [...d.bookings.filter(b => b.status === "done" && b.price_cents > 0).map(b => ({ id: b.id, day: b.day, cents: b.price_cents, category: "booking", note: b.style })), ...d.entries], months = {};
      for (const e of all) { const m = months[e.day.slice(0, 7)] ??= { month: e.day.slice(0, 7), earned: 0, spent: 0 }; if (e.cents > 0) m.earned += e.cents; else m.spent -= e.cents; }
      return { entries: all.filter(e => e.day >= from && e.day <= to).sort((a, b) => b.day.localeCompare(a.day)), months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)), open: d.bookings.filter(b => b.status === "confirmed" && b.places === 1 && b.day < now().day).length };
    },
    addEntries: async list => change(d => d.entries.push(...list.map(e => ({ id: id(), ...e })))),
    clear: async () => change(d => { d.bookings = []; d.entries = []; d.notes = {}; }),
    save: async (table, { id: x, ...row }) => change(d => { if (x) Object.assign(find(d[table], x), row); else d[table].push({ id: id(), ...row }); }),
    remove: async (table, x) => change(d => { find(d[table], x); d[table] = d[table].filter(r => r.id !== x); }),
    sortServices: async ids => change(d => d.services.forEach(s => { s.sort = ids.indexOf(s.id); })),
    saveSettings: async patch => change(d => { if ((patch.live ?? d.settings.live) && (patch.owner_name ?? d.settings.owner_name).trim().length < 3) throw new Error("invalid"); Object.assign(d.settings, patch); }),
    saveHours: async list => change(d => { d.hours = list; }),
    addClosed: async days => change(d => { d.closed = [...new Set([...d.closed, ...days])].sort(); }),
    removeClosed: async days => change(d => { d.closed = d.closed.filter(x => !days.includes(x)); }),
    photoUrl: path => path,
    upload, dropFile: async () => {},
    addPhoto: async blob => { const path = await upload(blob); change(d => d.photos.unshift({ id: id(), path, cover: false })); },
    removePhoto: async p => change(d => { d.photos = d.photos.filter(x => x.id !== p.id); }),
    setCover: async x => change(d => d.photos.forEach(p => { p.cover = p.id === x; })),
    pushState: async () => null,
  };
};
