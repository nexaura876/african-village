// Sends a message to the salon's phones when somebody books. The database calls it after every online booking.
// Nothing to set up: on its first run it makes its own pair of keys and stores them where only it can read them.
// Calling it from outside is harmless: every booking is announced once, and the answer never contains data.
const BASE = Deno.env.get("SUPABASE_URL")!;
const projectKey = (kind: "SECRET" | "PUBLISHABLE") => JSON.parse(Deno.env.get(`SUPABASE_${kind}_KEYS`)!).default;
const KEY = projectKey("SECRET"), PUBLIC = projectKey("PUBLISHABLE");
type Sender = { api_key: string; public_key: string; private_key: JsonWebKey };
type Target = { endpoint: string; p256dh: string; auth: string; lang: string };
type Booking = { day: string; start_min: number; style: string; status: string };

const db = async (name: string, args = {}) => {
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
};

const utf8 = (s: string) => new TextEncoder().encode(s);
const join = async (...parts: BlobPart[]) => new Uint8Array(await new Blob(parts).arrayBuffer());
const toText = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const toBytes = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));

// Proof of who is sending (RFC 8292)
const SIGN = { name: "ECDSA", namedCurve: "P-256" };
async function ticket(endpoint: string, sender: Sender) {
  const part = (o: unknown) => toText(utf8(JSON.stringify(o)));
  const claim = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: BASE })}`;
  const key = await crypto.subtle.importKey("jwk", sender.private_key, SIGN, false, ["sign"]);
  return `vapid t=${claim}.${toText(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(claim)))}, k=${sender.public_key}`;
}

// Only the phone itself can read the message (RFC 8291)
const AGREE = { name: "ECDH", namedCurve: "P-256" };
const derive = async (key: BufferSource, salt: BufferSource, info: BufferSource, length: number) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), length * 8));
async function seal(message: string, to: Target) {
  const pair = await crypto.subtle.generateKey(AGREE, true, ["deriveBits"]) as CryptoKeyPair;
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)), theirs = toBytes(to.p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, AGREE, false, []) }, pair.privateKey, 256);
  const secret = await derive(shared, toBytes(to.auth), await join(utf8("WebPush: info\0"), theirs, mine), 32);
  const key = await crypto.subtle.importKey("raw", await derive(secret, salt, utf8("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv: await derive(secret, salt, utf8("Content-Encoding: nonce\0"), 12) }, key, await join(utf8(message), new Uint8Array([2])));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, sealed);
}

// Day, time and style only. Names and numbers stay in the panel.
const TITLE: Record<string, Record<string, string>> = { de: { pending: "Neue Anfrage", confirmed: "Neuer Termin" }, en: { pending: "New request", confirmed: "New booking" } };
const words = (b: Booking, lang: string) => {
  const day = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "de-DE", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(b.day + "T12:00:00Z"));
  const time = `${String(Math.floor(b.start_min / 60)).padStart(2, "0")}:${String(b.start_min % 60).padStart(2, "0")}`;
  return JSON.stringify({ title: (TITLE[lang] ?? TITLE.de)[b.status], body: `${day}, ${time}\n${b.style}`, tag: b.day + time });
};

async function send(b: Booking, to: Target, sender: Sender) {
  const res = await fetch(to.endpoint, { method: "POST", body: await seal(words(b, to.lang), to),
    headers: { Authorization: await ticket(to.endpoint, sender), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" } });
  if (res.status === 404 || res.status === 410) await db("push_drop", { p_endpoint: to.endpoint }); // switched off on that phone
  else if (!res.ok) console.error("push service answered", res.status, await res.text());
}

Deno.serve(async () => {
  const { sender, targets, fresh } = await db("push_take");
  if (sender?.api_key !== PUBLIC) { // the first run, or the project got a new public key
    const pair = await crypto.subtle.generateKey(SIGN, true, ["sign"]) as CryptoKeyPair;
    await db("push_setup", { p_url: `${BASE}/functions/v1/notify`, p_key: PUBLIC, p_public: toText(await crypto.subtle.exportKey("raw", pair.publicKey)), p_private: await crypto.subtle.exportKey("jwk", pair.privateKey) });
  }
  const jobs = (fresh ?? []).flatMap((b: Booking) => (targets ?? []).map((to: Target) => send(b, to, sender)));
  for (const r of await Promise.allSettled(jobs)) if (r.status === "rejected") console.error(r.reason);
  return new Response("ok");
});
