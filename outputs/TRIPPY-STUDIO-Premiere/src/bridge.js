const nativeRequire =
  (window.cep_node && window.cep_node.require) || window.require;
const disk = nativeRequire("fs"),
  path = nativeRequire("path");
const allowed = new Set(["project", "exportShort", "renderShort", "capture", "timeline", "pick", "finish", "relink", "apply", "toImage", "playhead", "zoom", "unzoom", "flash", "unflash", "speedUp", "rewind", "voiceInfo", "voiceApply", "voiceRemove", "voiceProbe", "speedUpFinish", "rewindFinish", "timeSelect", "timeCancel", "meme", "asset", "assetScale", "assetDuration", "memeScale", "memeDuration", "mediaPaths", "sound", "longform", "longformPlan", "longformCut", "longformPlay", "longformMarks", "musicInfo", "musicLevels", "musicAdd", "musicRemove", "musicMeasure", "longformInfo", "longformRemove", "longformClear", "longformShow", "longformItems", "longformMove"]);
const HOST_TIMEOUTS = { pick: 0, renderShort: 0, exportShort: 120000, finish: 120000, mediaPaths: 60000, speedUp: 45000, voiceApply: 45000, voiceProbe: 60000, longform: 60000, longformPlan: 60000, longformCut: 180000, musicInfo: 60000, musicLevels: 120000, musicAdd: 300000, musicRemove: 60000, musicMeasure: 900000, longformInfo: 60000, longformRemove: 60000, longformClear: 60000, longformShow: 60000, longformItems: 60000, longformMove: 60000, rewind: 60000, speedUpFinish: 45000, rewindFinish: 60000 };
const DEFAULT_HOST_TIMEOUT = 25000;
const slowCalls = [];
function recordDelay(method, elapsed) {
  if (elapsed < 1000 || method === "pick" || typeof document === "undefined") return;
  const output = document.getElementById("hostTimes");
  if (!output) return;
  slowCalls.unshift(new Date().toLocaleTimeString() + " · " + method + " · " + (elapsed/1000).toFixed(1).replace(".",",") + " s");
  slowCalls.length = Math.min(5,slowCalls.length);
  output.textContent = slowCalls.join("\n");
  output.style.whiteSpace = "pre-line";
}
async function call(method, ...args) {
  if (!allowed.has(method)) throw Error("Unbekannter Hostbefehl.");
  if (!window.__adobe_cep__ || typeof window.__adobe_cep__.evalScript !== "function")
    throw Error("Premiere-Verbindung (CEP-Host) nicht verfügbar. Panel in Premiere neu öffnen.");
  const literal = (v) =>
    JSON.stringify(v === undefined ? null : v)
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  const code =
    "TrippyStudioCEP." + method + "(" + args.map(literal).join(",") + ")";
  const started = Date.now();
  const timeoutMs = Object.prototype.hasOwnProperty.call(HOST_TIMEOUTS, method)
    ? HOST_TIMEOUTS[method]
    : DEFAULT_HOST_TIMEOUT;
  return new Promise((ok, fail) => {
    let settled = false;
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        recordDelay(method + " (Timeout)", Date.now() - started);
        if(method==="exportShort")return fail(Error("Keine Exportbestätigung. Vor erneutem Export die Warteschlange in Media Encoder prüfen."));
        fail(Error("Premiere antwortet nicht rechtzeitig (" + method + "). Vorgang abgebrochen; bitte Premiere prüfen und erneut versuchen."));
      }, timeoutMs);
      if (timer && typeof timer.unref === "function") timer.unref();
    }
    window.__adobe_cep__.evalScript(code, (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      recordDelay(method, Date.now()-started);
      try {
        // 0.1.29: Leere oder fremde Antworten (Hostskript nicht geladen) verständlich melden
        // statt mit einer JSON-Fehlermeldung.
        let r;
        try { r = JSON.parse(result); } catch (e) { r = null; }
        if (!r || typeof r !== "object")
          throw Error(result === "EvalScript error."
            ? "Premiere konnte das Hostskript nicht ausführen."
            : "Keine gültige Antwort vom Premiere-Hostskript (" + method + "). Premiere komplett neu starten und erneut versuchen.");
        if (!r.ok) throw Error(r.error);
        ok(r.value);
      } catch (e) {
        fail(
          Error(
            result === "EvalScript error."
              ? "Premiere konnte das Hostskript nicht ausführen."
              : e.message,
          ),
        );
      }
    });
  });
}
function file(p) {
  return {
    nativePath: p,
    read: async (opt) => {
      const b = disk.readFileSync(p);
      return opt
        ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
        : b.toString("utf8");
    },
    write: async (data) => disk.writeFileSync(p, data),
  };
}
const storage = {
  formats: { binary: "binary" },
  localFileSystem: {
    getFolder: async () => {
      const chooser = window.cep && window.cep.fs;
      if (!chooser || typeof chooser.showOpenDialog !== "function")
        throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verfügbar. Beim Generieren wird der zentrale Short-Medienordner verwendet.");
      const result = chooser.showOpenDialog(false,true,"Medienordner für TRIPPY STUDIO wählen","",[]);
      if (result.err) throw Error("CEP-Ordnerdialog meldet Fehler " + result.err);
      const p = result.data && result.data[0];
      return p ? { nativePath: p } : null;
    },
    createPersistentToken: async (f) => f.nativePath,
    getEntryForPersistentToken: async (p) => {
      if (!disk.statSync(p).isDirectory()) throw Error("Ordner fehlt");
      return { nativePath: p };
    },
    getFileForOpening: async (opt) => {
      const p = await call("pick", "open", opt.types[0]);
      return p ? file(p) : null;
    },
    getFileForSaving: async (name) => {
      const p = await call("pick", "save", name);
      return p ? file(p) : null;
    },
  },
};
const mediaURL=p=>nativeRequire("url").pathToFileURL(p).href;
module.exports = { nativeRequire, call, disk, path, storage, mediaURL };
