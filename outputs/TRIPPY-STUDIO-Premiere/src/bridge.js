const nativeRequire =
  (window.cep_node && window.cep_node.require) || window.require;
const disk = nativeRequire("fs"),
  path = nativeRequire("path");
const allowed = new Set(["project", "capture", "timeline", "pick", "finish", "relink", "apply", "toImage", "playhead", "zoom", "unzoom", "flash", "unflash", "meme", "asset", "assetScale", "memeScale", "mediaPaths", "sound"]);
async function call(method, ...args) {
  if (!allowed.has(method)) throw Error("Unbekannter Hostbefehl.");
  const literal = (v) =>
    JSON.stringify(v)
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  const code =
    "TrippyStudioCEP." + method + "(" + args.map(literal).join(",") + ")";
  return new Promise((ok, fail) =>
    window.__adobe_cep__.evalScript(code, (result) => {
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
    }),
  );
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
        throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verfügbar. Beim Generieren wird der Projektordner verwendet.");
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
