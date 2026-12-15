// 0.2.26: KI-Tags und ähnliche Memes über ein lokales Modell (Ollama).
// Alles hier ist optional: Läuft Ollama nicht, meldet status() das nur, und der Meme-Tab arbeitet wie bisher.
const heroData = require("./assets/deadlock-heroes.json");
const tagData = require("./assets/meme-tags.json");
const vocab = name => (tagData.gruppen.find(g => g.name === name) || { tags: [] }).tags;

const DEFAULTS = {
  url: "http://127.0.0.1:11434",
  model: "qwen4:35b-a3b",
  keepAlive: "2m",
  batch: 4,
  maxDistance: 10,
  thumbSize: 512,
};
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function heroes() {
  return heroData.helden.slice();
}
const heroIndex = (() => {
  const map = new Map();
  for (const name of heroData.helden) map.set(name.toLowerCase(), name);
  for (const [alias, name] of Object.entries(heroData.aliase || {})) map.set(alias.trim().toLowerCase(), name);
  return map;
})();
function canonicalHero(name) {
  return heroIndex.get(String(name || "").trim().toLowerCase()) || null;
}

// --- Wahrnehmungs-Hash (dHash) ---------------------------------------------
// gray: 9×8 Helligkeitswerte, zeilenweise. Ergebnis: 64 Bit als 16 Hex-Zeichen.
function dhash(gray) {
  if (!gray || gray.length !== 72) throw Error("dHash braucht 9×8 Helligkeitswerte.");
  let hex = "";
  for (let row = 0; row < 8; row++) {
    let byte = 0;
    for (let col = 0; col < 8; col++) {
      byte = (byte << 1) | (gray[row * 9 + col] < gray[row * 9 + col + 1] ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}
function popcount(n) {
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
function hamming(a, b) {
  return popcount((parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) >>> 0) +
    popcount((parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16)) >>> 0);
}
const validHash = h => typeof h === "string" && /^[0-9a-f]{16}$/.test(h);
// entries: [{id, hash}] → Paare mit Abstand ≤ maxDistance, ähnlichste zuerst.
function similarPairs(entries, maxDistance = DEFAULTS.maxDistance) {
  const list = entries.filter(e => e && validHash(e.hash));
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (list[i].id === list[j].id) continue;
      const distance = hamming(list[i].hash, list[j].hash);
      if (distance <= maxDistance) pairs.push({ a: list[i].id, b: list[j].id, distance });
    }
  }
  return pairs.sort((x, y) => x.distance - y.distance);
}
const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

// --- Prompts und Antworten -------------------------------------------------
function tagPrompt(list = heroes()) {
  return [
    "Du siehst ein Meme aus der Community des Spiels Deadlock (Valve).",
    "Antworte ausschließlich mit JSON in genau dieser Form:",
    '{"template": "", "inhalt": "", "stimmung": "", "helden": [], "tags": []}',
    "template: Name der bekannten Meme-Vorlage (englischer Originalname), sonst leer.",
    "inhalt: kurze Beschreibung auf Deutsch, höchstens 12 Wörter.",
    "stimmung: ein deutsches Wort (z. B. lustig, wütend, ironisch, triumphierend).",
    "tags: 3 bis 6 kurze deutsche Stichwörter zum Inhalt.",
    "Passt eine dieser Vorlagen, schreib sie genau so: " + vocab("Vorlage").join(", ") + ".",
    "Passt eine dieser Stimmungen, nimm sie: " + vocab("Stimmung").join(", ") + ".",
    "Passende Situationen dürfen als tags erscheinen: " + vocab("Situation").join(", ") + ".",
    "helden: nur Deadlock-Helden, die eindeutig im Bild zu sehen oder im Text genannt sind.",
    "Verwende für helden ausschließlich Namen aus dieser Liste, genau so geschrieben:",
    list.join(", "),
    "Bist du bei einem Helden unsicher, lass ihn weg. Nichts raten. Ohne erkennbaren Helden bleibt helden leer.",
  ].join("\n");
}
function judgePrompt() {
  return [
    "Du bekommst zwei Bilder. Vergleiche sie.",
    "Antworte ausschließlich mit JSON: {\"urteil\": \"gleich\" | \"vorlage\" | \"anders\", \"grund\": \"\"}",
    "gleich: dasselbe Meme mit demselben Text, nur andere Auflösung, Kompression, Dateiformat oder kleiner Rand.",
    "vorlage: dieselbe Meme-Vorlage, aber anderer Text, andere Beschriftung oder andere Details.",
    "anders: verschiedene Bilder.",
    "grund: höchstens 12 Wörter auf Deutsch.",
  ].join("\n");
}
function parseJSONLoose(text) {
  if (text && typeof text === "object") return text;
  const raw = String(text || "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try { return JSON.parse(raw); } catch (_) {}
  const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch (_) {}
  }
  return null;
}
const cleanWord = s => String(s || "").replace(/[,\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
// Antwort des Modells → {tags: [...], text, heroes: [...]}. Helden nur aus der Liste.
function cleanTagAnswer(answer) {
  const data = parseJSONLoose(answer);
  if (!data || typeof data !== "object") throw Error("KI-Antwort war kein gültiges JSON.");
  const list = v => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : []);
  const found = [];
  for (const name of list(data.helden)) {
    const hero = canonicalHero(name);
    if (hero && !found.includes(hero)) found.push(hero);
  }
  const tags = [];
  const seen = new Set();
  const add = value => {
    const word = cleanWord(value);
    if (!word || seen.has(word.toLowerCase())) return;
    seen.add(word.toLowerCase());
    tags.push(word);
  };
  found.forEach(add);
  add(data.template);
  add(data.stimmung);
  list(data.tags).slice(0, 6).forEach(add);
  return { tags: tags.slice(0, 12), heroes: found, text: String(data.inhalt || "").replace(/\s+/g, " ").trim().slice(0, 120) };
}
// Vorhandene (auch von Hand geschriebene) Tags bleiben vorne, neue kommen dazu.
function mergeTags(existing, fresh) {
  const old = String(existing || "").split(",").map(s => s.trim()).filter(Boolean);
  const seen = new Set(old.map(s => s.toLowerCase()));
  for (const tag of fresh || []) {
    if (!seen.has(tag.toLowerCase())) { seen.add(tag.toLowerCase()); old.push(tag); }
  }
  return old.join(", ").slice(0, 240);
}
function parseVerdict(answer) {
  const data = parseJSONLoose(answer);
  const raw = String(data?.urteil || "").toLowerCase();
  const verdict = ["gleich", "vorlage", "anders"].includes(raw) ? raw : "unklar";
  return { verdict, reason: String(data?.grund || "").replace(/\s+/g, " ").trim().slice(0, 80) };
}

// --- Ollama ----------------------------------------------------------------
function nodeTransport(http) {
  return (method, url, body, timeoutMs) => new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname.replace(/^\[|\]$/g, ""), port: u.port || 80, path: u.pathname + u.search, method,
      headers: body ? { "Content-Type": "application/json" } : {},
    }, res => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { text += chunk; });
      res.on("end", () => {
        if (res.statusCode >= 400) {
          const msg = parseJSONLoose(text)?.error || ("HTTP " + res.statusCode);
          reject(Error("Ollama: " + msg));
        } else resolve(text);
      });
      res.on("error", reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(Error("Ollama antwortet nicht (Zeitüberschreitung).")));
    req.on("error", reject);
    req.end(body || undefined);
  });
}
function createClient(options = {}) {
  const url = String(options.url || DEFAULTS.url).replace(/\/+$/, "");
  const model = String(options.model || DEFAULTS.model);
  const keepAlive = options.keepAlive || DEFAULTS.keepAlive;
  let host;
  try { host = new URL(url).hostname; } catch (_) { host = ""; }
  if (!LOCAL_HOSTS.has(host)) throw Error("Die KI läuft nur lokal: Ollama-Adresse muss localhost oder 127.0.0.1 sein.");
  const send = options.transport || nodeTransport(options.http);
  return {
    url, model, keepAlive,
    async status() {
      let list;
      try {
        list = parseJSONLoose(await send("GET", url + "/api/tags", null, options.statusTimeout || 3000));
      } catch (e) {
        return { ok: false, reason: "Ollama nicht erreichbar (" + url + "). Ollama starten, dann erneut versuchen." };
      }
      const names = Array.isArray(list?.models) ? list.models.map(m => String(m?.name || m?.model || "")) : [];
      const base = model.includes(":") ? model : model + ":latest";
      if (!names.some(n => n === model || n === base))
        return { ok: false, reason: "Modell " + model + " fehlt in Ollama (ollama pull " + model + ")." };
      return { ok: true };
    },
    async chat(prompt, images) {
      const body = JSON.stringify({
        model, stream: false, format: "json", keep_alive: keepAlive,
        options: { temperature: 0 },
        messages: [{ role: "user", content: prompt, images: images || [] }],
      });
      const data = parseJSONLoose(await send("POST", url + "/api/chat", body, options.chatTimeout || 300000));
      const content = data?.message?.content;
      if (typeof content !== "string") throw Error("Ollama lieferte keine Antwort.");
      return content;
    },
  };
}

// --- Vorschaubild ------------------------------------------------------------
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
// Liest die Datei über Node (kein file://-Canvas → keine Taint-Sperre), zeichnet sie klein
// und liefert dHash, Originalgröße und auf Wunsch ein JPEG (base64) für das Modell.
async function thumbnail(file, { disk, win = window, jpeg = true, size = DEFAULTS.thumbSize } = {}) {
  const ext = String(file).split(".").pop().toLowerCase();
  if (!MIME[ext]) throw Error("Nur Bilder und GIFs werden verglichen.");
  const blob = new win.Blob([Uint8Array.from(disk.readFileSync(file))], { type: MIME[ext] });
  const src = win.URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new win.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(Error("Bild nicht lesbar: " + file));
      image.src = src;
    });
    const width = img.naturalWidth || img.width, height = img.naturalHeight || img.height;
    if (!width || !height) throw Error("Bild hat keine Größe: " + file);
    const small = win.document.createElement("canvas");
    small.width = 9; small.height = 8;
    const ctx = small.getContext("2d");
    if (!ctx) throw Error("Canvas nicht verfügbar.");
    ctx.drawImage(img, 0, 0, 9, 8);
    const px = ctx.getImageData(0, 0, 9, 8).data;
    const gray = new Array(72);
    for (let i = 0; i < 72; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    const out = { hash: dhash(gray), width, height };
    if (jpeg) {
      const scale = Math.min(1, size / Math.max(width, height));
      const big = win.document.createElement("canvas");
      big.width = Math.max(1, Math.round(width * scale));
      big.height = Math.max(1, Math.round(height * scale));
      const g = big.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, big.width, big.height);
      g.drawImage(img, 0, 0, big.width, big.height);
      out.jpeg = String(big.toDataURL("image/jpeg", 0.85)).replace(/^data:[^,]*,/, "");
    }
    return out;
  } finally {
    win.URL.revokeObjectURL(src);
  }
}

// Verarbeitet eine Liste in kleinen Paketen; nach jedem Paket Fortschritt, Pause für die UI und Abbruchprüfung.
async function inBatches(list, size, worker, { onProgress, cancelled } = {}) {
  let done = 0;
  for (let start = 0; start < list.length; start += size) {
    if (cancelled?.()) return { done, cancelled: true };
    for (const entry of list.slice(start, start + size)) {
      if (cancelled?.()) return { done, cancelled: true };
      await worker(entry);
      done++;
    }
    onProgress?.(done, list.length);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { done, cancelled: false };
}

module.exports = {
  DEFAULTS, heroes, canonicalHero, dhash, hamming, similarPairs, pairKey,
  tagPrompt, judgePrompt, parseJSONLoose, cleanTagAnswer, mergeTags, parseVerdict,
  createClient, thumbnail, inBatches,
};
