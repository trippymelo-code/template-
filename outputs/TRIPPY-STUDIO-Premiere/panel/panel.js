(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/bridge.js
  var require_bridge = __commonJS({
    "src/bridge.js"(exports, module) {
      var nativeRequire = window.cep_node && window.cep_node.require || window.require;
      var disk = nativeRequire("fs");
      var path = nativeRequire("path");
      var allowed = /* @__PURE__ */ new Set(["project", "exportShort", "renderShort", "capture", "timeline", "pick", "finish", "relink", "apply", "toImage", "playhead", "zoom", "unzoom", "flash", "unflash", "speedUp", "rewind", "voiceInfo", "voiceApply", "voiceRemove", "voiceProbe", "speedUpFinish", "rewindFinish", "timeSelect", "timeCancel", "meme", "asset", "assetScale", "assetDuration", "memeScale", "memeDuration", "mediaPaths", "sound", "longform", "longformPlan", "longformCut", "longformPlay", "longformMarks", "musicInfo", "musicLevels", "musicAdd", "musicRemove", "musicMeasure", "longformInfo", "longformRemove", "longformClear", "longformShow", "longformItems", "longformMove"]);
      var HOST_TIMEOUTS = { pick: 0, renderShort: 0, exportShort: 12e4, finish: 12e4, mediaPaths: 6e4, speedUp: 45e3, voiceApply: 45e3, voiceProbe: 6e4, longform: 6e4, longformPlan: 6e4, longformCut: 18e4, musicInfo: 6e4, musicLevels: 12e4, musicAdd: 3e5, musicRemove: 6e4, musicMeasure: 9e5, longformInfo: 6e4, longformRemove: 6e4, longformClear: 6e4, longformShow: 6e4, longformItems: 6e4, longformMove: 6e4, rewind: 6e4, speedUpFinish: 45e3, rewindFinish: 6e4 };
      var DEFAULT_HOST_TIMEOUT = 25e3;
      var slowCalls = [];
      function recordDelay(method, elapsed) {
        if (elapsed < 1e3 || method === "pick" || typeof document === "undefined") return;
        const output = document.getElementById("hostTimes");
        if (!output) return;
        slowCalls.unshift((/* @__PURE__ */ new Date()).toLocaleTimeString() + " \xB7 " + method + " \xB7 " + (elapsed / 1e3).toFixed(1).replace(".", ",") + " s");
        slowCalls.length = Math.min(5, slowCalls.length);
        output.textContent = slowCalls.join("\n");
        output.style.whiteSpace = "pre-line";
      }
      async function call2(method, ...args) {
        if (!allowed.has(method)) throw Error("Unbekannter Hostbefehl.");
        if (!window.__adobe_cep__ || typeof window.__adobe_cep__.evalScript !== "function")
          throw Error("Premiere-Verbindung (CEP-Host) nicht verf\xFCgbar. Panel in Premiere neu \xF6ffnen.");
        const literal = (v) => JSON.stringify(v === void 0 ? null : v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
        const code = "TrippyStudioCEP." + method + "(" + args.map(literal).join(",") + ")";
        const started = Date.now();
        const timeoutMs = Object.prototype.hasOwnProperty.call(HOST_TIMEOUTS, method) ? HOST_TIMEOUTS[method] : DEFAULT_HOST_TIMEOUT;
        return new Promise((ok, fail) => {
          let settled = false;
          let timer = null;
          if (timeoutMs > 0) {
            timer = setTimeout(() => {
              if (settled) return;
              settled = true;
              recordDelay(method + " (Timeout)", Date.now() - started);
              if (method === "exportShort") return fail(Error("Keine Exportbest\xE4tigung. Vor erneutem Export die Warteschlange in Media Encoder pr\xFCfen."));
              fail(Error("Premiere antwortet nicht rechtzeitig (" + method + "). Vorgang abgebrochen; bitte Premiere pr\xFCfen und erneut versuchen."));
            }, timeoutMs);
            if (timer && typeof timer.unref === "function") timer.unref();
          }
          window.__adobe_cep__.evalScript(code, (result) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            recordDelay(method, Date.now() - started);
            try {
              let r;
              try {
                r = JSON.parse(result);
              } catch (e) {
                r = null;
              }
              if (!r || typeof r !== "object")
                throw Error(result === "EvalScript error." ? "Premiere konnte das Hostskript nicht ausf\xFChren." : "Keine g\xFCltige Antwort vom Premiere-Hostskript (" + method + "). Premiere komplett neu starten und erneut versuchen.");
              if (!r.ok) throw Error(r.error);
              ok(r.value);
            } catch (e) {
              fail(
                Error(
                  result === "EvalScript error." ? "Premiere konnte das Hostskript nicht ausf\xFChren." : e.message
                )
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
            return opt ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString("utf8");
          },
          write: async (data) => disk.writeFileSync(p, data)
        };
      }
      var storage2 = {
        formats: { binary: "binary" },
        localFileSystem: {
          getFolder: async () => {
            const chooser = window.cep && window.cep.fs;
            if (!chooser || typeof chooser.showOpenDialog !== "function")
              throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verf\xFCgbar. Beim Generieren wird der zentrale Short-Medienordner verwendet.");
            const result = chooser.showOpenDialog(false, true, "Medienordner f\xFCr TRIPPY STUDIO w\xE4hlen", "", []);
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
            const p = await call2("pick", "open", opt.types[0]);
            return p ? file(p) : null;
          },
          getFileForSaving: async (name) => {
            const p = await call2("pick", "save", name);
            return p ? file(p) : null;
          }
        }
      };
      var mediaURL = (p) => nativeRequire("url").pathToFileURL(p).href;
      module.exports = { nativeRequire, call: call2, disk, path, storage: storage2, mediaURL };
    }
  });

  // src/presets/layouts.json
  var require_layouts = __commonJS({
    "src/presets/layouts.json"(exports, module) {
      module.exports = {
        Classic: {},
        "Gameplay Only": {
          cam: false,
          zoom: 165,
          gameY: 50,
          titleY: 18
        },
        Reaction: {
          camSize: 94,
          camY: 22,
          gameY: 66,
          titleY: 43,
          zoom: 135
        },
        Montage: {
          cam: false,
          zoom: 190,
          gameY: 52,
          titleY: 22,
          brand: true
        }
      };
    }
  });

  // src/core/model.js
  var require_model = __commonJS({
    "src/core/model.js"(exports, module) {
      var layouts = require_layouts();
      var animations = ["Aus", "Mini-Pop", "Plop", "Einblenden", "Von unten", "Zoom"];
      var weights = { "D\xFCnn": 100, "Leicht": 300, "Normal": 400, "Mittel": 500, "Halbfett": 600, "Fett": 700, "Extrafett": 800, "Black": 900 };
      var groups = {
        Ausgabe: [
          ["width", "Kurze Kante (Richtwert in px)", 1080, [1080, 1440, 2160]],
          ["aspect", "Bildformat", "9:16", ["9:16", "19:8", "19:16", "8:19", "16:19", "16:9", "1:1"]],
          ["shortForm", "Short mit Template erstellen", true],
          ["fps", "Bilder/s", "60", ["Auto", "30", "60"]],
          ["audio", "Hauptaudio", "Quelle", ["Quelle", "Stumm"]]
        ],
        Gameplay: [
          ["zoom", "Zoom (%)", 170, 10, 500],
          ["gameX", "Mitte X (%)", 50, -100, 200],
          ["gameY", "Mitte Y (%)", 50, -100, 200],
          ["lockAspect", "Seitenverh\xE4ltnis beibehalten", true],
          ["stretch", "H\xF6he bei freiem Verh\xE4ltnis (%)", 100, 10, 300],
          ["left", "Crop links (%)", 0, 0, 99],
          ["right", "Crop rechts (%)", 0, 0, 99],
          ["top", "Crop oben (%)", 0, 0, 99],
          ["bottom", "Crop unten (%)", 0, 0, 99]
        ],
        Facecam: [
          ["cam", "Facecam aktiv", true],
          [
            "camSource",
            "Quelle",
            "OBS-Ausschnitt",
            ["OBS-Ausschnitt", "Separater Clip"]
          ],
          ["cx", "Quelle links (0\u20131)", 0, 0, 0.999],
          ["cy", "Quelle oben (0\u20131)", 0.33, 0, 0.999],
          ["cw", "Quellbreite (0\u20131)", 0.15, 1e-3, 1],
          ["ch", "Quellh\xF6he (0\u20131)", 0.145, 1e-3, 1],
          [
            "camRatio",
            "Bildformat",
            "Quelle",
            ["Quelle", "16:9", "4:3", "1:1", "9:16"]
          ],
          ["camSize", "Facecam-Skalierung (% der Short-Breite)", 83, 2, 200],
          ["camX", "Facecam-Position X (% im Short)", 49, -100, 200],
          ["camY", "Facecam-Position Y (% im Short)", 10, -100, 200],
          ["border", "Rahmen (px bei 1080)", 0, 0, 40],
          ["borderColor", "Rahmenfarbe", "#8B5CF6"]
        ],
        "Item-Box": [
          ["itemOn", "Item-Box anzeigen", false],
          ["itemLeft", "Items links (%)", 60, 0, 99.9],
          ["itemTop", "Items oben (%)", 72, 0, 99.9],
          ["itemRight", "Items rechts (%)", 5, 0, 99.9],
          ["itemBottom", "Items unten (%)", 6, 0, 99.9],
          ["itemSize", "Item-Box-Breite (%)", 45, 2, 150],
          ["itemScale", "Item-Skalierung (%)", 100, 10, 300],
          ["itemX", "Item-Box Mitte X (%)", 50, -100, 200],
          ["itemY", "Item-Box Mitte Y (%)", 80, -100, 200],
          ["itemBorder", "Rahmenst\xE4rke (px im Short)", 4, 1, 40],
          ["itemColor", "Item-Rahmenfarbe", "#FFFFFF"]
        ],
        Hintergrund: [
          [
            "bg",
            "Hintergrund",
            "Gameplay Blur",
            ["Aus", "Gameplay Blur", "Schwarz", "Violett", "Farbe"]
          ],
          ["bgTint", "Gameplay-T\xF6nung (RGB)", "#8950DC"],
          ["bgTintAmount", "Deckkraft der T\xF6nung (%)", 0, 0, 100],
          ["bgColor", "Eigene Farbe", "#19191F"],
          ["bgZoom", "F\xFCllzoom (%)", 180, 100, 300],
          ["blur", "Unsch\xE4rfe (%)", 15, 0, 100],
          ["brightness", "Helligkeit (%)", 78, 0, 100],
          ["opacity", "Deckkraft (%)", 100, 0, 100]
        ],
        Titel: [
          ["title", "Hook aktiv", true],
          ["text", "Titeltext", "#1 VIN LARPER"],
          ["titleX", "Mitte X (%)", 50, -100, 200],
          ["titleY", "Mitte Y (%)", 25, -100, 200],
          ["full", "Gesamter Clip", false],
          ["seconds", "Einstieg (s)", 3.5, 0.05, 120],
          // 0.1.25: Einblend-Effekt per Keyframes auf Bewegung/Deckkraft.
          ["anim", "Einblend-Effekt", "Plop", animations],
          ["animTime", "Effektdauer (s)", 0.35, 0.05, 2]
        ],
        // 0.1.16: Textstil als eigene Gruppe. Gespeichert bleibt alles flach in den Einstellungen.
        Textstil: [
          // 0.1.23: Premiere 26 gibt Textebenen nicht ans Panel frei (keine Live-Änderung, keine Kontur).
          // Standard ist deshalb wieder der Bild-Titel; die Textebene ist optional.
          ["textLayers", "Als Premiere-Textebene einf\xFCgen", false],
          // 0.1.25: Alle installierten Windows-Schriften und frei wählbarer Schriftschnitt statt nur „Fett“.
          ["font", "Schriftart", "TRIPPY Standard"],
          ["size", "Schriftgr\xF6\xDFe (px bei 1080)", 80, 8, 240],
          ["weight", "Schriftschnitt", "Normal", Object.keys(weights)],
          ["italic", "Kursiv", false],
          ["upper", "Gro\xDFbuchstaben", false],
          ["spacing", "Zeichenabstand (px bei 1080)", 0, -10, 60],
          ["ink", "Schriftfarbe", "#FFFFFF"],
          ["strokeOn", "Kontur aktivieren", true],
          ["strokeColor", "Konturfarbe", "#000000"],
          ["stroke", "Kontur (px bei 1080)", 4, 0, 20],
          ["plate", "Hinterlegung", true],
          ["plateColor", "Hintergrundfarbe", "#6D28D9"],
          ["plateRadius", "Ecken abrunden (px bei 1080)", 0, 0, 80],
          ["shadow", "Schatten", false],
          ["shadowColor", "Schattenfarbe", "#000000"],
          ["shadowX", "Schatten X (px bei 1080)", 4, -40, 40],
          ["shadowY", "Schatten Y (px bei 1080)", 6, -40, 40],
          ["shadowBlur", "Schatten-Weichheit (px bei 1080)", 8, 0, 40],
          ["shadowOpacity", "Schatten-Deckkraft (%)", 70, 0, 100]
        ],
        // 0.1.16: Lumetri-Farbe in Premiere. Nur die wichtigsten Regler der Grundkorrektur und „Kreativ“.
        Farbkorrektur: [
          ["lcOn", "Farbkorrektur aktiv", false],
          ["lcTarget", "Anwenden auf", "Gameplay + Hintergrund", ["Gameplay + Hintergrund", "Nur Gameplay", "Alles inkl. Facecam"]],
          ["lcExposure", "Belichtung", 0, -3, 3],
          ["lcContrast", "Kontrast", 0, -100, 100],
          ["lcHighlights", "Lichter", 0, -100, 100],
          ["lcShadows", "Tiefen", 0, -100, 100],
          ["lcTemperature", "Temperatur (kalt \u2194 warm)", 0, -100, 100],
          ["lcTint", "Farbton (gr\xFCn \u2194 magenta)", 0, -100, 100],
          ["lcSaturation", "S\xE4ttigung", 100, 0, 200],
          ["lcVibrance", "Dynamik", 0, -100, 100],
          ["lcSharpen", "Sch\xE4rfe", 0, 0, 100]
        ],
        Branding: [
          ["brand", "Branding aktiv", true],
          ["brandType", "Element", "Benutzername", ["Benutzername", "PNG-Logo"]],
          ["handle", "Benutzername", "@TRIPPYMELO"],
          ["brandSize", "Gr\xF6\xDFe (% der Breite)", 50, 2, 100],
          ["brandX", "Mitte X (%)", 50, -100, 200],
          ["brandY", "Mitte Y (%)", 82, -100, 200],
          ["brandOpacity", "Deckkraft (%)", 80, 0, 100],
          ["logo", "PNG-Dateipfad", ""],
          ["logoW", "Logo-Breite (px)", 512, 1, 32768],
          ["logoH", "Logo-H\xF6he (px)", 512, 1, 32768],
          ["brandAnim", "Einblend-Effekt", "Aus", animations]
        ],
        // 0.1.25: Kurzes Outro am Ende mit Spruch, Kanalname und Plattform-Logos.
        Outro: [
          ["outro", "Outro anh\xE4ngen", true],
          ["outroSeconds", "Outro-Dauer (s)", 1, 0.5, 5],
          ["outroLine", "Spruch", "LIVE ALMOST EVERY DAY"],
          ["outroName", "Kanalname", "TRIPPYMELO"],
          // 0.1.26: Schwarzer Hintergrund, graue Kontur statt lila Akzent, optionaler Pop-Effekt.
          ["outroBg", "Hintergrundfarbe", "#000000"],
          ["outroAnim", "Pop-Effekt", "Mini-Pop", animations],
          // 0.1.28: Eigene Schrift fürs Outro (vorher immer die Titelschrift).
          ["outroFont", "Schriftart", "TRIPPY Standard"],
          ["outroWeight", "Schriftschnitt", "Black", Object.keys(weights)],
          // 0.1.27: Spruch, Kanalname und Logos getrennt: Größe per Schieberegler, Farbe und Kontur je Element.
          ["outroLineSize", "Spruch: Gr\xF6\xDFe (px)", 54, 16, 200],
          ["outroLineInk", "Spruch: Farbe", "#FFFFFF"],
          ["outroLineStroke", "Spruch: Konturfarbe", "#8C8C8C"],
          ["outroLineStrokeWidth", "Spruch: Konturst\xE4rke (px)", 3, 0, 20],
          ["outroNameSize", "Kanalname: Gr\xF6\xDFe (px)", 128, 30, 320],
          ["outroInk", "Kanalname: Farbe", "#FFFFFF"],
          ["outroStroke", "Kanalname: Konturfarbe", "#8C8C8C"],
          ["outroNameStrokeWidth", "Kanalname: Konturst\xE4rke (px)", 6, 0, 30],
          ["outroLogoSize", "Logos: Gr\xF6\xDFe (px)", 170, 60, 320],
          ["outroLogoStroke", "Logos: Randfarbe", "#8C8C8C"],
          ["outroLogoBorder", "Logos: Randst\xE4rke (px)", 6, 0, 30],
          ["outroYouTube", "YouTube-Logo", true],
          ["outroTikTok", "TikTok-Logo", true],
          ["outroTwitch", "Twitch-Logo", true]
        ]
      };
      var brandKey = (key) => "brandText" + key[0].toUpperCase() + key.slice(1);
      var brandDefaults = { size: 64, stroke: 2, plate: false };
      var _a;
      for (const [key, label, base, ...range] of groups.Textstil) {
        groups.Branding.push([brandKey(key), label, (_a = brandDefaults[key]) != null ? _a : base, ...range]);
      }
      var fields = Object.values(groups).flat();
      function preset(layout2 = "Classic") {
        if (!Object.prototype.hasOwnProperty.call(layouts, layout2))
          throw Error("Unbekanntes Layout.");
        return Object.assign(
          Object.fromEntries(fields.map(([k, , v]) => [k, v])),
          { layout: layout2 },
          layouts[layout2]
        );
      }
      function migrate(s2) {
        if (!s2 || typeof s2 !== "object") return s2;
        const out = { ...s2 };
        for (const [bold, weight] of [["bold", "weight"], ["brandTextBold", "brandTextWeight"]]) {
          if (out[weight] === void 0 && typeof out[bold] === "boolean") out[weight] = out[bold] ? "Black" : "Normal";
          delete out[bold];
        }
        if (typeof out.text === "string") out.text = out.text.replace(/\r\n?/g, "\n");
        return out;
      }
      function validate(s2) {
        if (!s2 || typeof s2 !== "object" || typeof s2.layout !== "string")
          throw Error("Einstellungen oder Layout fehlen.");
        s2 = migrate(s2);
        const clean = preset(s2.layout);
        for (const [k, label, base, range, max] of fields) {
          const v = s2[k] === void 0 ? base : s2[k];
          if (typeof v !== typeof base || Array.isArray(range) && !range.includes(v) || typeof v === "number" && (!Number.isFinite(v) || typeof range === "number" && (v < range || v > max)) || typeof v === "string" && (v.length > (k === "logo" ? 1024 : 180) || (k === "text" ? /[\x00-\x09\x0b-\x1f]/ : /[\x00-\x1f]/).test(v)) || typeof base === "string" && base.startsWith("#") && base.length === 7 && !/^#[a-f0-9]{6}$/i.test(v))
            throw Error("Ung\xFCltiger Wert f\xFCr " + label + ".");
          clean[k] = v;
        }
        if (clean.left + clean.right >= 100 || clean.top + clean.bottom >= 100)
          throw Error("Gameplay-Crop entfernt das gesamte Bild.");
        if (clean.itemLeft + clean.itemRight > 99.90000001 || clean.itemTop + clean.itemBottom > 99.90000001) throw Error("Der Item-Ausschnitt muss je Achse mindestens 0,1 % des Quellbildes enthalten.");
        if (clean.cx + clean.cw > 1.0000001 || clean.cy + clean.ch > 1.0000001)
          throw Error("Facecam-Quellbereich liegt au\xDFerhalb des Bildes.");
        if (clean.shortForm && clean.title && !clean.text.trim()) throw Error("Titeltext fehlt.");
        if (clean.text.split("\n").length > 6) throw Error("Titeltext: h\xF6chstens 6 Zeilen.");
        if (clean.shortForm && clean.outro && !clean.outroName.trim() && !clean.outroLine.trim()) throw Error("Outro-Text fehlt.");
        if (clean.brand && clean.brandType === "Benutzername" && !clean.handle.trim())
          throw Error("Benutzername fehlt.");
        return clean;
      }
      function pack(s2) {
        return JSON.stringify({ version: 1, settings: validate(s2) }, null, 2);
      }
      function unpack(raw) {
        const p = JSON.parse(raw);
        if (!p || p.version !== 1) throw Error("Unbekannte Preset-Version.");
        return validate(p.settings);
      }
      function sourceCheck(c) {
        if (!c || ![c.w, c.h, c.fps, c.start, c.end].every(Number.isFinite) || Math.min(c.w, c.h, c.fps) <= 0 || c.start < 0 || c.end <= c.start)
          throw Error("G\xFCltigen Videoclip mit positivem In/Out-Bereich ausw\xE4hlen.");
      }
      function fit(c, rect, width, x, y, W, H) {
        const [l, t, w, h] = rect, scale = width / (c.w * w), height = c.h * h * scale;
        return {
          x,
          y,
          w: width,
          h: height,
          rect,
          scale,
          position: [
            x + (0.5 - l - w / 2) * c.w * scale / W,
            y + (0.5 - t - h / 2) * c.h * scale / H
          ]
        };
      }
      function dimensions(s2) {
        const [a, b] = s2.aspect.split(":").map(Number);
        const unit = 2 * Math.round(s2.width / (2 * Math.min(a, b)));
        return { W: a * unit, H: b * unit };
      }
      function layout(s2, source, camera) {
        sourceCheck(source);
        s2 = validate(s2);
        const { W, H } = dimensions(s2);
        const game = fit(
          source,
          [
            s2.left / 100,
            s2.top / 100,
            1 - (s2.left + s2.right) / 100,
            1 - (s2.top + s2.bottom) / 100
          ],
          W * s2.zoom / 100,
          s2.gameX / 100,
          s2.gameY / 100,
          W,
          H
        );
        if (!s2.lockAspect) {
          game.scaleY = game.scale * s2.stretch / 100;
          game.h *= s2.stretch / 100;
          game.position[1] = game.y + (game.position[1] - game.y) * s2.stretch / 100;
        }
        const c = s2.camSource === "Separater Clip" ? camera : source;
        let face = null;
        if (s2.cam && c) {
          sourceCheck(c);
          let [x, y, w, h] = [s2.cx, s2.cy, s2.cw, s2.ch];
          if (s2.camRatio !== "Quelle") {
            const [a, b] = s2.camRatio.split(":").map(Number), ratio = a / b;
            const nw = Math.min(w, h * c.h * ratio / c.w), nh = Math.min(h, w * c.w / (ratio * c.h));
            x += (w - nw) / 2;
            y += (h - nh) / 2;
            w = nw;
            h = nh;
          }
          face = fit(
            c,
            [x, y, w, h],
            W * s2.camSize / 100,
            s2.camX / 100,
            s2.camY / 100,
            W,
            H
          );
        }
        const back = fit(
          source,
          [0, 0, 1, 1],
          Math.max(W, H * source.w / source.h) * s2.bgZoom / 100,
          0.5,
          0.5,
          W,
          H
        );
        const item = s2.itemOn ? fit(source, [
          s2.itemLeft / 100,
          s2.itemTop / 100,
          (100 - s2.itemLeft - s2.itemRight) / 100,
          (100 - s2.itemTop - s2.itemBottom) / 100
        ], W * s2.itemSize / 100 * (s2.itemScale / 100), s2.itemX / 100, s2.itemY / 100, W, H) : null;
        return { W, H, game, face, back, item };
      }
      var lumetriKeys = ["exposure", "contrast", "highlights", "shadows", "temperature", "tint", "saturation", "vibrance", "sharpen"];
      function lumetri(s2) {
        if (!s2.lcOn) return null;
        return Object.fromEntries(lumetriKeys.map((k) => [k, s2["lc" + k[0].toUpperCase() + k.slice(1)]]));
      }
      var neutralLumetri = Object.fromEntries(lumetriKeys.map((k) => [k, k === "saturation" ? 100 : 0]));
      var styleKeys = {
        Textstil: groups.Textstil.map((f) => f[0]),
        Farbkorrektur: groups.Farbkorrektur.map((f) => f[0])
      };
      var keepOnReset = ["aspect", "shortForm", "title", "text", "logo", "logoW", "logoH"];
      function resetKeys(group) {
        return (groups[group] || []).map((f) => f[0]).filter((k) => !keepOnReset.includes(k));
      }
      module.exports = {
        brandKey,
        resetKeys,
        migrate,
        weights,
        animations,
        lumetri,
        neutralLumetri,
        styleKeys,
        dimensions,
        layouts,
        groups,
        fields,
        preset,
        validate,
        pack,
        unpack,
        layout,
        sourceCheck
      };
    }
  });

  // src/assets/glyphs.json
  var require_glyphs = __commonJS({
    "src/assets/glyphs.json"(exports, module) {
      module.exports = { "32": [16, ""], "33": [17, "DwcJ/w8QATMQBwn/EBABMxEHCf8REAEzEgcJ/xMHCf8UBwn/FQcJ/xYHAdoWCAj/FwcBrhcICP8YBwGuGAgI/xkHAa4ZCAj/GgcBrhoIB/8aDwGuGwcBrhsIB/8bDwGuHAcBrhwIB/8cDwGuHQcBrh0IB/8dDwGuHgcBax4IB/8eDwGuHwcBax8IB/8fDwGuIAcBayAIB/8gDwGuIQcBayEIB/8hDwGuIgcBayIIB/8iDwFrIwcBayMIB/8jDwFrJAcBayQIB/8kDwFrJQcBTiUIB/8lDwFrJgcBMyYIB/8mDwFrJwcBMycIB/8nDwFrKAcBMygIB/8oDwFrKQcBMykIB/8pDwFrKgcBMyoIB/8qDwEzKwcBMysIB/8rDwEzLAcBMywIB/8sDwEzLQgH/y0PATMuCAf/Lg8BMzQIAQw0CQGLNAoD/zQNAYs0DgEZNQcBDDUIAcM1CQb/NQ8BJjYHAYs2CAf/Ng8BrjcGAQw3Bwn/NxABGTgGATM4Bwn/OBABMzkGATM5Bwn/ORABMzoGAQw6Bwn/OhABGTsHAYs7CAf/Ow8BrjwHAQw8CAHDPAkG/zwPASY9CAEMPQkBiz0KA/89DQGLPQ4BGQ=="], "34": [21, "DQUG/w0LATMNDwGuDRAF/w0VAWsOBQb/DgsBMw4PAa4OEAX/DhUBaw8FBv8PCwEzDw8Brg8QBf8PFQFrEAUG/xALATMQDwGuEBAF/xAVAWsRBQb/EQsBMxEPAa4REAX/ERUBaxIFBv8SCwEzEg8BrhIQBf8SFQFAEwUG/xMLAQwTDwGuExAF/xMVATMUBQb/FA8BrhQQBf8UFQEmFQUG/xUPAa4VEAX/FgUF/xYKAa4WDwGuFhAF/xcFBf8XCgGuFw8BrhcQBP8XFAHaGAUF/xgKAXoYDwGuGBAE/xgUAa4ZBQX/GQoBaxkPAa4ZEAT/GRQBrhoFBf8aCgFcGg8BrhoQBP8aFAFrGwUF/xsKATMbDwGuGxAE/xsUAWscBQX/HAoBMxwPAa4cEAT/HBQBXB0FBf8dCgEMHQ8Brh0QBP8dFAEz"], "35": [34, "Dw8BJg8QBf8PFQEzDxkBaw8aBf8QDwEzEBAF/xAVARkQGQGcEBoE/xAeAa4RDwFrERAF/xEZAa4RGgT/ER4BixIPAXoSEAT/EhQBwxIZBf8SHgFrEw8BrhMQBP8TFAGuExgBDBMZBf8THgFAFA8F/xQUAWsUGAEzFBkF/xQeATMVDwX/FRQBXBUYAU4VGQX/Fg4BMxYPBf8WFAEzFhgBaxYZBf8XDgFAFw8F/xcUARkXGAGcFxkE/xcdAa4YDgFrGA8F/xgYAa4YGQT/GB0BixkOAYsZDwT/GRMBrhkYBf8ZHQFrGg4BrhoPBP8aEwGcGhcBGRoYBf8aHQFAGw4F/xsTAWsbFwEzGxgF/xsdATMcBwFOHAgGaxwOBf8cEwGuHBQDaxwXAZwcGAX/HB0FaxwiAU4dBwGuHQga/x0iAa4eBwGuHgga/x4iAa4fBwGuHwga/x8iAa4gBwGuIAga/yAiAa4hBwGuIQga/yEiAa4iDQX/IhIBayIWATMiFwX/IhwBJiMMAQwjDQX/IxIBTiMWAVwjFwX/JAwBMyQNBf8kEgEzJBYBayQXBP8kGwHaJQwBTiUNBf8lEgEMJRYBriUXBP8lGwGuJgwBayYNBf8mFgHDJhcE/yYbAXonDAGcJw0E/ycRAa4nFgX/JxsBaygMAa4oDQT/KBEBiygVASYoFgX/KBsBMykMBf8pEQFrKRUBMykWBf8pGwEmKgsBDCoMBf8qEQFAKhUBayoWBf8rBQGuKwYa/ysgAa4sBQGuLAYa/ywgAa4tBQGuLQYa/y0gAa4uBQGuLgYa/y4gAa4vBQGuLwYa/y8gAa4wBQFOMAYFazALBf8wEAGuMBEDazAUAYswFQX/MBoGazAgAU4xCgEZMQsF/zEQAUAxFAFrMRUF/zIKATMyCwX/MhABMzIUAXoyFQT/MhkBwzMKAVwzCwX/MxQBrjMVBP8zGQGuNAoBazQLBP80DwHaNBQB2jQVBP80GQFrNQoBrjULBP81DwGuNRQF/zUZAVw2CgHDNgsE/zYPAXo2EwEzNhQF/zYZATM3CgX/Nw8BazcTAUA3FAX/NxkBGTgJARk4CgX/OA8BMzgTAWs4FAX/OQkBMzkKBf85DwEmORMBizkUBP85GAHDOgkBXDoKBf86EwGuOhQE/zoYAZw7CQFrOwoE/zsOAdo7EwX/OxgBazwJAa48CgT/PA4BrjwTBf88GAFO"], "36": [32, "BxEBMwcSBP8HFgFrCBEBMwgSBP8IFgFrCREBMwkSBP8JFgFrChEBMwoSBP8KFgFrCxEBMwsSBP8LFgFrDBEBMwwSBP8MFgFrDREBMw0SBP8NFgFrDg4BDA4PAU4OEAGLDhEBww4SBP8OFgHaDhcBeg4YASYPDQFrDw4L/w8ZAa4PGgEmEAsBJhAMAcMQDQ7/EBsBaxEKASYRCxH/ERwBixIJAQwSChP/Eh0BThMJAZwTChT/Ex4BGRQIATMUCRX/FB4BixUIAZwVCQn/FRIBaxUTATMVFAFOFRUBwxUWCf8VHwEZFggJ/xYRATMWFQEMFhYB2hYXCP8WHwFcFwcBMxcICP8XEAGuFxYBMxcXCP8XHwGuGAcBaxgICP8YEAFOGBcB2hgYCP8ZBwFrGQgI/xkQATMZFwGcGRgI/xkgASYaBwFrGggI/xoQATMaFwFrGhgI/xogATMbBwFrGwgI/xsQATMbFwFcGxgI/xsgAUAcBwFrHAgI/xwQATMcFwEzHBgI/xwgAWsdBwFrHQgI/x0QAVweBwFAHggI/x4QAdofBwEZHwgJ/x8RAYsgCAHDIAkJ/yASAYsgEwEMIQgBTiEJCv8hEwHDIRQBJiIJAcMiCgv/IhUBiyIWARkjCQEmIwoN/yMXAYsjGAEZJAoBTiQLDv8kGQFcJQsBTiUMDv8lGgGuJRsBDCYMASYmDQHDJg4O/yYcASYnDgFrJw8O/ycdASYoDwEZKBABiygRDP8oHQHDKB4BDCkRARkpEgGLKRML/ykeAXoqEwEmKhQBwyoVCv8qHwEZKxUBiysWCf8rHwFrLBYBnCwXCP8sHwHDLRYBGS0XCf8uFwGcLhgI/y4gATMvBgj/Lw4Bri8XAWsvGAj/LyABMzAGCP8wDgGuMBcBazAYCP8wIAEzMQYI/zEOAa4xFwFrMRgI/zEgATMyBgHaMgcI/zIXAWsyGAj/MiABMzMGAZwzBwj/Mw8BQDMXAZwzGAj/MyABJjQGAVw0Bwj/NA8BrjQWARk0Fwn/NQYBGTUHCf81EAFONRYBnDUXCP81HwGuNgcBrjYICf82EQGuNhIBTjYTATM2FAFONhUBwzYWCf82HwFcNwcBMzcIF/83HwEMOAgBnDgJFf84HgFcOQgBDDkJAdo5ChP/OR0BrjoJASY6CgHaOgsR/zocAcM6HQEMOwoBDDsLAa47DA//OxsBnDscAQw8DAFAPA0B2jwOC/88GQHDPBoBQD0OASY9DwFrPRABrj0RBf89FgGuPRcBaz0YASY+EQGuPhID/z4VAa4/EQGuPxID/z8VAa5AEQGuQBID/0AVAa5BEQGuQRID/0EVAa5CEQGuQhID/0IVAa5DEQGuQxID/0MVAa4="], "37": [41, "DgoBGQ4LAXoODAHDDg0D/w4QAcMOEQF6DhIBGQ8JAVwPCgn/DxMBehAIAYsQCQv/EBQBnBEHAUARCA3/ERUBaxIHAdoSCA7/EhYBGRIeAQwTBgFAEwcG/xMNAWsTDgEzEw8BThMQBv8TFgFcEx4BrhMfAZwTIAEZFAYBixQHBf8UDAFcFBABThQRBf8UFgGuFB0BMxQeA/8UIQFrFCIBDBUGAa4VBwX/FQwBDBURBv8VHQGuFR4E/xUiAYsWBgX/FgsBwxYRAa4WEgX/FhwBMxYdBf8WIgEzFwYF/xcLAa4XEQGuFxIF/xccAa4XHQT/FyEBrhgGBf8YCwGuGBEBrhgSBf8YGwEzGBwF/xghATMZBgX/GQsBrhkRAa4ZEgX/GRsBrhkcBP8ZIAGuGgYF/xoLAcMaEQGuGhIF/xoaATMaGwX/GiABGRsGAa4bBwX/GwwBDBsRBv8bGgGuGxsE/xsfAYscBgGLHAcF/xwMAWscEAFAHBEF/xwWAa4cGQEzHBoF/xwfARkdBgFAHQcG/x0NAWsdDgEzHQ8BTh0QBv8dFgFcHRkBrh0aBP8dHgGLHgcB2h4IDv8eFgEMHhgBMx4ZBf8eHgEZHwcBQB8IDf8fFQFrHxgBrh8ZBP8fHQGLIAgBiyAJC/8gFAGLIBcBMyAYBf8gHQEZIQkBXCEKCf8hEwF6IRcBriEYBP8hHAGLIgoBGSILAXoiDAGuIg0D/yIQAcMiEQF6IhIBGSIWAU4iFwX/IhwBGSMWAdojFwT/IxsBiyQVAU4kFgX/JBsBGSUVAdolFgT/JRoBiyYUAU4mFQX/JhoBGScUAdonFQT/JxkBiygTAU4oFAX/KBkBGSkTAdopFAT/KRgBaykcARkpHQF6KR4BrikfA/8pIgHDKSMBeikkARkqEgFOKhMF/yoYAQwqGwFcKhwJ/yolAXorEgHaKxME/ysXAWsrGgGLKxsL/ysmAYssEQFOLBIF/ywXAQwsGQFALBoN/ywnAWstEQHaLRIE/y0WAWstGQ//LSgBDC4QAU4uEQX/LhYBDC4YAU4uGQb/Lh8Bay4gATMuIQFOLiIG/y4oAVwvEAHaLxEE/y8VAWsvGAGcLxkF/y8eAVwvIgFOLyMF/y8oAa4wDwFOMBAF/zAVAQwwGAHaMBkF/zAjBv8xDgEMMQ8F/zEUAWsxGAX/MR0BrjEjAa4xJAX/Mg4BazIPBf8yFAEMMhgF/zIdAa4yIwGuMiQF/zMNAQwzDgX/MxMBazMYBf8zHQGuMyMBrjMkBf80DQFrNA4F/zQTAQw0GAX/NB0BrjQjAa40JAX/NQwBDDUNBf81EgFrNRgF/zUdAcM1IwGuNSQF/zYMAWs2DQX/NhIBDDYYAdo2GQX/Nh4BDDYjAcM2JAX/NwwBrjcNBP83EQFrNxgBnDcZBf83HgFrNyIBJjcjBf83KAGuOA0BTjgOAv84EAHaOBgBTjgZBv84HwFrOCABMzghAUA4IgHaOCMF/zgoAVw5DgEMOQ8BejkQAU45GAEMORkP/zkoAQw6GQFAOhoN/zonAWs7GgGLOxsL/zsmAYs8GwFrPBwJ/zwlAXo9HAEZPR0Bej0eAa49HwP/PSIBwz0jAXo9JAEZ"], "38": [37, "Dg8BTg4QAZwOEQHaDhID/w4VAa4OFgF6DhcBGQ8NAUAPDgHaDw8J/w8YAYsPGQEMEAwBixANDP8QGQHaEBoBJhELAYsRDA//ERsBDBIKAUASCxD/EhsBrhMJAQwTChL/ExwBThQJAVwUChL/FBwBwxUJAcMVCgj/FRIBThUTATMVFAF6FRUI/xUdARkWCAEMFgkI/xYRASYWFQFrFhYH/xYdAU4XCAEzFwkH/xcQAZwXFQEMFxYH/xcdAWsYCAFcGAkH/xgQAWsYFgGuGBcG/xgdAWsZCAFrGQkH/xkQATMZFgGuGRcG/xkdAWsaCAFrGgkH/xoQATMaFgGuGhcG/xodAWsbCAFrGwkH/xsQAWsbFgHaGxcG/xsdAUAcCAFAHAkH/xwQAcMcFQEzHBYH/xwdARkdCAEZHQkI/x0RATMdFAEMHRUB2h0WBv8dHAGuHgkBwx4KB/8eEQGuHhMBGR4UAcMeFQf/HhwBMx8JAVwfCgj/HxIBax8TCP8fGwGuIAkBDCAKEf8gGwEZIQoBiyELD/8hGgEmIgoBDCILDv8iGQEzIwsBayMMC/8jFwHaIxgBJiQMCv8kFgHDJBcBDCULAYslDAr/JRYBQCYJAQwmCgHDJgsM/yYXARknCAEMJwkBwycKDf8nFwGuJx0H/yckAWsoCAGLKAkP/ygYAWsoHQf/KCQBaykHAWspCBH/KRkBJikdB/8pJAFrKgYBGSoHCP8qDwGcKhAB2ioRCP8qGQHDKhoBDCocASYqHQf/KiQBQCsGAYsrBwj/Kw8BGSsQATMrEQn/KxoBeiscAUArHQf/KyQBMywFAQwsBgj/LA4BnCwRAWssEgn/LBsBQCwcAXosHQf/LCQBGS0FAU4tBgj/LQ4BXC0SAcMtEwn/LRwB2i0dB/8uBQFrLgYI/y4OATMuEgEmLhMQ/y4jAa4vBQGuLwYI/y8TAVwvFA//LyMBazAFAa4wBgj/MBQBrjAVDv8wIwEmMQUBrjEGCP8xDgEZMRQBGTEVDf8xIgHaMgUBizIGCP8yDgFAMhUBQDIWDP8yIgFcMwUBazMGCP8zDgGLMxYBnDMXC/8zIgEMNAUBQDQGCf80DwEZNBYBDDQXAdo0GAn/NCEBXDUFAQw1Bgn/NQ8BwzUQAQw1FQEMNRYBazUXCv81IQGcNgYBnDYHCf82EAHaNhEBTjYSATM2EwFONhQBizYVDf82IgFANwYBMzcHHP83IwEZOAcBnDgIG/84IwGuOQcBDDkIAdo5CRv/OSQBazoIASY6CRz/OiUBJjsJARk7CgHDOwsP/zsaAWs7GwEZOxwJ/zslAcM7JgEMPAsBazwMDP88GAGLPBkBGTwcAUA8HQn/PCYBej0NAU49DgGLPQ8Brj0QBP89FAGuPRUBiz0WAU49FwEM"], "39": [10, "DQUG/w0LAWsOBQb/DgsBaw8FBv8PCwFrEAUG/xALAWsRBQb/EQsBaxIFBv8SCwFrEwUG/xMLAWsUBQb/FAsBThUFBv8VCwEzFgUG/xYLATMXBQb/FwsBJhgFBv8ZBQb/GgUG/xsFBf8bCgGuHAUF/xwKAa4dBQX/HQoBrg=="], "40": [21, "ChMBawoUAVwLEQEMCxIBwwsTAf8LFAHDDBABDAwRAcMMEgP/DBUBGQ0PAQwNEAHDDREE/w0VAVwODwHDDhAF/w4VAcMPDgF6Dw8G/w8VAU4QDQFAEA4G/xAUAWsRDAEMEQ0B2hEOBf8REwGuEgwBaxINBv8SEwEZEwsBGRMMBv8TEgF6FAsBixQMBv8UEgEMFQoBGRULBv8VEQGLFgoBaxYLBv8WEQEmFwoG/xcQAcMYCQFAGAoG/xgQAVwZCQGcGQoG/xkQASYaCQb/Gg8B2hsIAUAbCQb/Gw8BixwIAXocCQb/HA8BXB0IAcMdCQb/HQ8BMx4HAQweCAf/HwcBMx8IBv8fDgHaIAcBayAIBv8gDgGuIQcBiyEIBv8hDgF6IgcBriIIBv8iDgFrIwcB2iMIBv8jDgFOJAcH/yQOATMlBwf/JQ4BMyYGARkmBwf/Jg4BMycGATMnBwf/Jw4BMygGATMoBwf/KA4BMykGATMpBwf/KQ4BMyoGATMqBwf/Kg4BMysGATMrBwf/Kw4BMywGATMsBwf/LA4BMy0GATMtBwf/LQ4BMy4GARkuBwf/Lg4BMy8HB/8vDgEzMAcH/zAOATMxBwHaMQgG/zEOAU4yBwGuMggG/zIOAWszBwGLMwgG/zMOAXo0BwFrNAgG/zQOAa41BwEzNQgG/zUOAdo2BwEMNggH/zcIAcM3CQb/Nw8BMzgIAXo4CQb/OA8BXDkIAUA5CQb/OQ8BizoJBv86DwHaOwkBnDsKBv87EAEmPAkBTjwKBv88EAFcPQoG/z0QAcM+CgF6PgsG/z4RASY/CgEZPwsG/z8RAYtACwGLQAwG/0ASAQxBCwEZQQwG/0ESAWtCDAF6Qg0G/0ITARlDDAEMQw0G/0MTAa5EDQFARA4G/0QUAVxFDgGLRQ8G/0UVATNGDgEMRg8Bw0YQBf9GFQGuRw8BDEcQAcNHEQT/RxUBXEgQASZIEQHaSBID/0gVARlJEQEMSRIBw0kTAf9JFAHDShMBa0oUAVw="], "41": [21, "CgYBnAoHAUALBQEZCwYC/wsIAYsMBQFcDAYD/wwJAYsNBQHDDQYE/w0KAYsOBAEZDgUG/w4LAYsPBQGLDwYG/w8MAU4QBQEMEAYBwxAHBv8QDQEZEQYBJhEHBv8RDQGuEgcBaxIIBv8SDgFOEwcBDBMIB/8TDwEMFAgBaxQJBv8UDwFrFQgBDBUJB/8VEAEMFgkBixYKBv8WEAFrFwkBJhcKBv8XEAHaGAoB2hgLBv8YEQFAGQoBehkLBv8ZEQGcGgoBQBoLB/8aEgEMGwsH/xsSAUAcCwHDHAwG/xwSAYsdCwF6HQwG/x0SAdoeCwFcHgwH/x4TARkfCwEzHwwH/x8TAU4gCwEMIAwH/yATAWshDAf/IRMBriIMAcMiDQb/IhMB2iMMAa4jDQf/JAwBriQNB/8kFAEMJQwBiyUNB/8lFAEzJgwBayYNB/8mFAEzJwwBaycNB/8nFAEzKAwBaygNB/8oFAEzKQwBaykNB/8pFAEzKgwBayoNB/8qFAFcKwwBaysNB/8rFAEzLAwBaywNB/8sFAEzLQwBay0NB/8tFAEzLgwBay4NB/8uFAEzLwwBiy8NB/8vFAEzMAwBrjANB/8wFAEMMQwBrjENB/8yDAHDMg0G/zITAdozDAf/MxMBrjQLAQw0DAf/NBMBazULATM1DAf/NRMBTjYLAVw2DAf/NhMBGTcLAXo3DAb/NxIB2jgLAa44DAb/OBIBizkLB/85EgFAOgoBMzoLB/86EgEMOwoBejsLBv87EQGcPAoBwzwLBv88EQFAPQkBJj0KBv89EAHaPgkBej4KBv8+EAFrPwkH/z8QAQxACAFOQAkG/0APAWtBCAHaQQkG/0EPAQxCBwFcQggG/0IOAVxDBgEZQwcG/0MNAcNEBgGuRAcG/0QNASZFBQGLRQYG/0UMAVxGBAEZRgUG/0YLAYtHBQHDRwYE/0cKAa5IBQFcSAYD/0gJAa5ICgEMSQUBGUkGAv9JCAGLSgYBnEoHAUA="], "42": [29, "Dw4BMw8PBv8QDgEMEA8F/xAUAa4RDwX/ERQBrhIPBf8SFAGuEw8F/xMUAa4UDwX/FBQBehUPAa4VEAT/FRQBaxYFAUAWBgF6FgcBGRYPAa4WEAT/FhQBaxYcARkWHQFOFwUBnBcGAv8XCAGcFwkBQBcPAa4XEAT/FxQBaxcaATMXGwGLFxwC/xceARkYBAEMGAUF/xgKAdoYCwFrGAwBGRgPAa4YEAT/GBQBXBgXAQwYGAFcGBkB2hgaBP8YHgFcGQQBThkFCP8ZDQGcGQ4BQBkPAYsZEAT/GRQCMxkWAYsZFwf/GR4BwxoEAZwaBRr/Gh8BGRsEG/8bHwFcHAUBQBwGAXocBwHaHAgV/xwdAa4cHgFrHB8BJh0IARkdCQFcHQoBrh0LDv8dGQHaHRoBix0bAUAdHAEMHgsBDB4MAUAeDQGuHg4I/x4WAa4eFwFcHhgBJh8MAQwfDQHaHw4I/x8WAQwgDAGuIA0J/yAWAcMhCwFrIQwL/yEXAXoiCgFAIgsG/yIRASYiEgb/IhgBTiMJASYjCgb/IxABXCMSAU4jEwb/IxkBJiQIAQwkCQHDJAoF/yQPAa4kEwGuJBQF/yQZAcMkGgEMJQgBnCUJBv8lDwEmJRMBJiUUBv8lGgGcJgcBayYIBv8mDgFrJhQBayYVBv8mGwFcJwcBnCcIBf8nDQHaJw4BDCcUAQwnFQHaJxYF/ycbAdooCAFAKAkE/ygNATMoFQEzKBYE/ygaAYsoGwEMKQkBGSkKAa4pCwH/KQwBiykWAZwpFwL/KRkBTioLAVwqDAEMKhYBGSoXAa4qGAEZ"], "43": [30, "GA4I/xgWATMZDgj/GRYBMxoOCP8aFgEzGw4I/xsWATMcDgj/HBYBMx0OCP8dFgEzHg4I/x4WATMfDgj/HxYBMyAOCP8gFgEzIQ4I/yEWATMiDgj/IhYBMyMFCTMjDgj/IxYBXCMXCDMjHwEMJAUa/yQfATMlBRr/JR8BMyYFGv8mHwEzJwUa/ycfATMoBRr/KB8BMykFGv8pHwEzKgUa/yofATMrBRr/Kx8BMywOCP8sFgEzLQ4I/y0WATMuDgj/LhYBMy8OCP8vFgEzMA4I/zAWATMxDgj/MRYBMzIOCP8yFgEzMw4I/zMWATM0Dgj/NBYBMzUOCP81FgEzNg4I/zYWATM3Dgj/NxYBMzgOCP84FgEz"], "44": [16, "NQcBazUIB/82BwFrNggH/zcHAWs3CAf/OAcBazgIB/85BwFrOQgH/zoHAWs6CAf/OwcBazsIB/88BwF6PAgH/z0HAa49CAb/PQ4Brj4HAdo+CAb/Pg4Bej8GAQw/Bwf/Pw4BQEAGAU5ABwf/QQYBw0EHBv9BDQF6QgUBM0IGB/9CDQEZQwUBrkMGBv9DDAFrRAQBM0QFBv9ECwHaRAwBDEUEAYtFBQb/RQsBJkYFATNGBgGuRgcD/0YKAU5HBwFORwgB2kcJAU4="], "45": [23, "JQYBDCUHDzMmBgEzJgcP/ycGATMnBw//KAYBMygHD/8pBgEzKQcP/yoGATMqBw//KwYBMysHD/8sBgEzLAcP/w=="], "46": [19, "NAkBGTQKAVw0CwGLNAwBnDQNAWs0DgEZNQgBTjUJBv81DwF6NgcBMzYICP82EAFONwcBrjcICP83EAHaOAcK/zgRARk5Bwr/OREBJjoHAdo6CAn/OwcBazsICP87EAGLPAgBwzwJBv88DwHDPBABDD0JAVw9CgHDPQsC/z0NAdo9DgFrPQ8BDA=="], "47": [21, "DxABTg8RBv8QEAGcEBEF/xAWAZwREAb/ERYBXBIPASYSEAb/EhYBJhMPAWsTEAX/ExUB2hQPAa4UEAX/FBUBixUOAQwVDwb/FRUBThYOAUAWDwb/FhUBDBcOAYsXDwX/FxQBwxgOAdoYDwX/GBQBaxkNARkZDgb/GRQBMxoNAVwaDgb/Gw0BnBsOBf8bEwGcHA0G/xwTAVwdDAEzHQ0G/x0TARkeDAF6Hg0F/x4SAdofDAHDHw0F/x8SAYsgCwEMIAwG/yASAUAhCwFOIQwG/yESAQwiCwGLIgwF/yIRAcMjCwHaIwwF/yMRAWskCgEmJAsG/yQRASYlCgFcJQsG/yYKAZwmCwX/JhABnCcKBv8nEAFOKAkBQCgKBv8oEAEZKQkBeikKBf8pDwHaKgkBwyoKBf8qDwF6KwgBGSsJBv8rDwFALAgBTiwJBv8sDwEMLQgBiy0JBf8tDgGuLggG/y4OAWsvBwEmLwgG/y8OASYwBwFrMAgG/zEHAa4xCAX/MQ0BizIGAQwyBwb/Mg0BTjMGAUAzBwb/Mw0BGTQGAXo0BwX/NAwBwzUGAdo1BwX/NQwBejYFARk2Bgb/NgwBQDcFAVw3Bgb/OAUBnDgGBf84CwGuOQUG/zkLAVw6BAEzOgUG/zoLASY7BAFrOwUG/zwEAcM8BQX/PAoBiz0DAQw9BAb/PQoBTj4DAU4+BAb/PgoBGT8DAYs/BAX/PwkBw0ADAdpABAX/QAkBeg=="], "48": [32, "Dg4BGQ4PAVwOEAGuDhEE/w4VAa4OFgF6DhcBQA8MARkPDQGLDw4K/w8YAdoPGQFAEAsBQBAMDv8QGgGLEQoBThELEP8RGwGLEgkBJhIKEv8SHAF6EwkBwxMKE/8THQEzFAgBThQJFP8UHQGuFQgB2hUJCP8VEQGuFRIBThUTATMVFAF6FRUJ/xUeATMWBwFAFggI/xYQAZwWFQFOFhYI/xYeAZwXBwGLFwgI/xcQARkXFgGuFxcI/xcfAQwYBwj/GA8BixgWAUAYFwj/GB8BQBkGASYZBwj/GQ8BThkWAQwZFwj/GR8BehoGAVwaBwj/Gg8BJhoXAcMaGAf/Gh8BrhsGAXobBwj/GxcBrhsYCP8cBgGuHAcI/xwXAWscGAj/HQYBrh0HB/8dDgGuHRcBax0YCP8dIAEzHgYI/x4OAa4eFwFrHhgI/x4gATMfBgj/Hw4Brh8XAWsfGAj/HyABMyAGCP8gDgGuIBcBayAYCP8gIAEzIQYI/yEOAa4hFwFrIRgI/yEgATMiBgj/Ig4BriIXAWsiGAj/IiABayMGCP8jDgGuIxcBayMYCP8jIAFrJAYI/yQOAa4kFwFrJBgI/yQgAWslBgj/JQ4BriUXAWslGAj/JSABayYGCP8mDgGuJhcBayYYCP8mIAFrJwYI/ycOAa4nFwFrJxgI/ycgAWsoBgj/KA4BrigXAWsoGAj/KCABaykGCP8pDgGuKRcBaykYCP8pIAFrKgYI/yoOAa4qFwFrKhgI/yogATMrBgj/Kw4BrisXAWsrGAj/KyABMywGCP8sDgGuLBcBaywYCP8sIAEzLQYI/y0OAa4tFwFrLRgI/y0gATMuBgGuLgcH/y4OAa4uFwFrLhgI/y4gATMvBgGuLwcI/y8XAWsvGAj/MAYBejAHCP8wFwGuMBgI/zEGAVwxBwj/MQ8BMzEXAcMxGAf/MR8BrjIGASYyBwj/Mg8BXDIWAQwyFwj/Mh8BazMHCP8zDwGcMxYBQDMXCP8zHwFANAcBizQICP80EAEZNBYBrjQXCP81BwFANQgI/zUQAZw1FQFONRYI/zUeAYs2CAHaNgkI/zYRAa42EgFONhMBMzYUAXo2FQn/Nh4BMzcIAU43CRT/Nx0BrjgJAcM4ChP/OB0BJjkJASY5ChL/ORwBazoKAU46CxD/OhsBizsLAUA7DA7/OxoBizwMARk8DQGLPA4K/zwYAdo8GQFAPQ4BGT0PAVw9EAGuPREE/z0VAa49FgF6PRcBQA=="], "49": [32, "DxYBJg8XAYsPGAH/DxkBaxAUAU4QFQHDEBYD/xAZAWsREQEZERIBehETBv8RGQFrEg8BQBIQAZwSEQj/EhkBaxMMAQwTDQFcEw4B2hMPCv8TGQFrFAoBJhQLAYsUDA3/FBkBaxUIAU4VCQHDFQoP/xUZAWsWCBH/FhkBaxcIEf8XGQFrGAgR/xgZAWsZCBH/GRkBaxoIBv8aDgGLGg8BQBoQAWsaEQj/GhkBaxsIA/8bCwHaGwwBXBsNAQwbEAFrGxEI/xsZAWscCAH/HAkBixwKASYcEAFrHBEI/xwZAWsdCAEMHRABax0RCP8dGQFrHhABax4RCP8eGQFrHxABax8RCP8fGQFrIBABayARCP8gGQFrIRABayERCP8hGQFrIhABayIRCP8iGQFrIxABayMRCP8jGQFrJBABayQRCP8kGQFrJRABayURCP8lGQFrJhABayYRCP8mGQFrJxABaycRCP8nGQFrKBABaygRCP8oGQFrKRABaykRCP8pGQFrKhABayoRCP8qGQFrKxABaysRCP8rGQFrLBABaywRCP8sGQFrLRABay0RCP8tGQFrLhABay4RCP8uGQFrLxABay8RCP8vGQFrMBABazARCP8wGQFrMRABazERCP8xGQFrMhABazIRCP8yGQFrMxABazMRCP8zGQFrNBABazQRCP80GQFrNRABazURCP81GQFrNhABazYRCP82GQFrNxABazcRCP83GQFrOBABazgRCP84GQFrORABazkRCP85GQFrOhABazoRCP86GQFrOxABazsRCP87GQFrPBABazwRCP88GQFr"], "50": [32, "Dg0BDA4OAU4ODwGLDhABrg4RBP8OFQHDDhYBnA4XAVwOGAEZDwsBDA8MAWsPDQz/DxkBiw8aARkQCgEmEAsBwxAMD/8QGwFOEQkBJhEKEv8RHAFOEggBJhIJFP8SHQEzEwcBDBMIAdoTCRT/Ex0B2hMeAQwUBwF6FAgW/xQeAVwVBgEZFQcK/xURAVwVEgEzFRMBQBUUAZwVFQn/FR4B2hYGAWsWBwj/Fg8BwxYQAQwWFQGLFhYJ/xYfARkXBgHaFwcI/xcPASYXFgHaFxcI/xcfAU4YBQEmGAYI/xgOAa4YFgF6GBcI/xgfAWsZBQFcGQYI/xkOAVwZFgEzGRcI/xkfAZwaBQF6GgYI/xoOATMaFgEZGhcI/xofAa4bBQGuGwYI/xsOAQwbFwj/Gx8BrhwFAa4cBgj/HBcI/xwfAa4dFgEzHRcI/x0fAWseFgFOHhcI/x4fAVwfFgGcHxcI/x8fASYgFQEZIBYI/yAeAdohFQFrIRYI/yEeAXoiFAEMIhUJ/yIeARkjFAGLIxUI/yMdAa4kEwEzJBQJ/yQdATMlEgEMJRMBwyUUCP8lHAGLJhIBeiYTCf8mHAEMJxEBQCcSCf8nGwFcKBABGSgRCf8oGgGcKQ8BDCkQAcMpEQj/KRkB2ikaAQwqDwGLKhAJ/yoZASYrDgFOKw8J/ysYAU4sDQEmLA4J/ywXAYstDAEMLQ0B2i0OCP8tFgHDLgwBnC4NCf8uFgEmLwsBXC8MCf8vFQFrMAoBJjALCf8wFAHDMQkBDDEKCv8xFAEZMgkBrjIKCf8yEwFcMwgBazMJCf8zEgGuNAcBQDQICv80EgEZNQYBGTUHCv81EQGLNRIOMzUgASY2BgHDNgcZ/zYgAa43Bhr/NyABrjgGGv84IAGuOQYa/zkgAa46Bhr/OiABrjsGGv87IAGuPAYa/zwgAa4="], "51": [32, "Dg0BJg4OAWsODwGuDhAE/w4UAdoOFQGuDhYBaw4XASYPCwFADwwBww8NC/8PGAHaDxkBThAJAQwQCgGcEAsP/xAaAa4QGwEMEQgBDBEJAcMRChL/ERwBJhIHAQwSCAHDEgkT/xIcAdoSHQEMEwcBnBMIFf8THQGcFAYBMxQHF/8UHgEzFQYBnBUHCf8VEAGuFREBXBUSATMVEwFOFRQBrhUVCf8VHgGLFgYJ/xYPAYsWFQGLFhYJ/xcFATMXBgj/Fw4B2hcWAdoXFwj/Fx8BMxgFAVwYBgj/GA4BaxgWAXoYFwj/GB8BaxkFAWsZBgj/GQ4BMxkWATMZFwj/GR8BaxoWATMaFwj/Gh8BaxsWATMbFwj/Gx8BaxwWATMcFwj/HB8Bax0WATMdFwj/HR8BXB4WAXoeFwj/Hh8BJh8WAdofFwf/Hx4B2iAVAYsgFgj/IB4BTiESAQwhEwFAIRQBnCEVCP8hHQHDIg0BMyIOD/8iHQEmIw0BMyMODv8jHAEmJA0BMyQODP8kGgHDJBsBJiUNATMlDgz/JRoBTiYNATMmDg3/JhsBriYcAQwnDQEzJw4P/ycdASYoDQEzKA4P/ygdAdooHgEMKRMBGSkUAWspFQn/KR4BeioVASYqFgn/Kh8BGSsWAVwrFwj/Kx8BXCwWAQwsFwj/LB8Bwy0XAa4tGAj/LhcBnC4YCP8uIAEZLxcBay8YCP8vIAEzMBcBazAYCP8wIAEzMQUBrjEGCP8xFwGLMRgI/zEgATMyBQGuMgYI/zIXAcMyGAj/MwUBrjMGCP8zDgFAMxYBGTMXCf80BQFrNAYI/zQOAa40FgGLNBcI/zQfAZw1BQEzNQYJ/zUPAYs1FQFONRYJ/zUfAU42BgHaNgcJ/zYQAa42EQFONhIBMzYTAU42FAGuNhUK/zYfAQw3BgFcNwcX/zceAWs4BwHDOAgV/zgdAcM5BwEmOQgV/zkdASY6CAEmOgkT/zocASY7CQEmOwoBwzsLD/87GgGuOxsBDDwLAU48DAHaPA0L/zwYAa48GQFAPQ0BMz0OAXo9DwGuPRAE/z0UAdo9FQGcPRYBXD0XASY="], "52": [32, "DxQB2g8VCP8PHQEzEBMBThAUCf8QHQEzERMB2hEUCf8RHQEzEhIBThITCv8SHQEzExIB2hMTCv8THQEzFBEBThQSC/8UHQEzFREB2hUSC/8VHQEzFhABThYRDP8WHQEzFxAB2hcRDP8XHQEzGA8BThgQDf8YHQEzGQ8B2hkQDf8ZHQEzGg4BXBoPDv8aHQEzGw0BDBsOD/8bHQEzHA0BaxwOBv8cFAGuHBUI/xwdATMdDAEMHQ0G/x0TAcMdFAFrHRUI/x0dATMeDAFrHg0G/x4TAU4eFAFrHhUI/x4dATMfCwEMHwwG/x8SAdofFAFrHxUI/x8dATMgCwFrIAwG/yASAWsgFAFrIBUI/yAdATMhCgEMIQsH/yESAQwhFAFrIRUI/yEdATMiCgFrIgsG/yIRAYsiFAFrIhUI/yIdATMjCQEMIwoH/yMRARkjFAFrIxUI/yMdATMkCQFrJAoG/yQQAa4kFAFrJBUI/yQdATMlCAEMJQkH/yUQATMlFAFrJRUI/yUdATMmCAGLJgkG/yYPAdomFAFrJhUI/yYdATMnBwEZJwgH/ycPAU4nFAFrJxUI/ycdATMoBwGLKAgH/ygUAWsoFQj/KB0BMykGARkpBwf/KQ4BaykUAWspFQj/KR0BMyoGAYsqBwf/Kg4BDCoUAWsqFQj/Kh0BMysFARkrBgf/Kw0BrisOBjMrFAGLKxUI/ysdAVwrHgMzKyEBDCwFAYssBhv/LCEBMy0FHP8tIQEzLgUc/y4hATMvBQHaLwYb/y8hATMwBQGuMAYb/zAhATMxBQGuMQYb/zEhATMyBQGuMgYb/zIhATMzFAFrMxUI/zMdATM0FAFrNBUI/zQdATM1FAFrNRUI/zUdATM2FAFrNhUI/zYdATM3FAFrNxUI/zcdATM4FAFrOBUI/zgdATM5FAFrORUI/zkdATM6FAFrOhUI/zodATM7FAFrOxUI/zsdATM8FAFrPBUI/zwdATM="], "53": [32, "DwkBww8KFf8PHwEzEAkW/xAfATMRCRb/ER8BMxIIASYSCRb/Eh8BMxMIATMTCRb/Ex8BMxQIAUAUCRb/FB8BMxUIAWsVCRb/FR8BMxYIAWsWCQf/FhABixYRDmsWHwEZFwgBixcJB/8XEAEzGAgBrhgJB/8YEAEzGQgBrhkJB/8ZEAEZGggI/xsICP8cBwEZHAgH/xwPAdodBwEzHQgH/x0PAa4eBwEzHggH/x4PAa4fBwFrHwgH/x8PAYsfEQFOHxIBnB8TBP8fFwGuHxgBXB8ZARkgBwFrIAgH/yAPAa4gEAHaIBEJ/yAaAYsgGwEMIQcBeiEIE/8hGwHaIRwBJiIHAa4iCBX/Ih0BGSMHAa4jCBX/Ix0BwyQHF/8kHgFcJQcK/yURAcMlEgGuJRMB2iUUC/8mBwGcJggH/yYPAYsmEAEMJhQBMyYVAcMmFgn/Jh8BTicJASYnCgFcJwsBnCcMAv8nDgGLJxUBDCcWAcMnFwj/Jx8BnCgNASYoFgEzKBcJ/ykXAcMpGAj/KSABJioXAWsqGAj/KiABQCsXAUArGAj/KyABaywXATMsGAj/LCABay0XATMtGAj/LSABay4XATMuGAj/LiABay8XATMvGAj/LyABazAXATMwGAj/MCABazEGCP8xDgGuMRcBazEYCP8xIAFcMgYJ/zIXAYsyGAj/MiABMzMGAa4zBwj/Mw8BJjMXAdozGAj/NAYBejQHCP80DwGcNBYBTjQXCP80HwGuNQYBMzUHCf81EAFONRUBDDUWCf81HwFONgcB2jYICf82EQGcNhIBQDYTATM2FAFrNhUK/zYfAQw3BwFANwgW/zceAWs4CAGcOAkU/zgdAdo4HgEMOQgBDDkJAcM5ChP/OR0BJjoJAQw6CgHDOgsR/zocASY7CgEMOwsBnDsMDv87GgHaOxsBJjwMATM8DQGuPA4L/zwZAWs8GgEMPQ4BJj0PAWs9EAGuPREE/z0VAcM9FgGcPRcBTj0YAQw="], "54": [32, "DxMBDA8UAUAPFQF6DxYBrg8XAdoPGAP/EBEBJhASAYsQEwj/EQ8BDBEQAYsREQr/Eg4BQBIPDP8TDQFOEw4N/xQMAU4UDQ7/FQsBThUMD/8WCgEZFgsM/xYXAa4WGAF6FhkCaxcKAa4XCwr/FxUBaxcWAQwYCQFOGAoJ/xgTAZwYFAEMGQkB2hkKCP8ZEgGLGggBQBoJCP8aEQGuGwgBnBsJCP8bEQEZHAcBGRwICP8cEAF6HQcBTh0ICP8dEAEZHgcBnB4IB/8eDwHDHwcI/x8PAWsfEgEzHxMBix8UAdofFQP/HxgBrh8ZAVwfGgEMIAYBGSAHCP8gDwFAIBABJiARAa4gEgn/IBsBXCEGAUAhBwj/IQ8BTiEQDP8hHAGLIgYBayIHFv8iHQGLIwYBeiMHF/8jHgFAJAYBriQHF/8kHgHaJQYBriUHGP8lHwFOJgYBriYHCv8mEQGuJhIBTiYTATMmFAFOJhUB2iYWCf8mHwHDJwYBricHCf8nEAFcJxUBDCcWAcMnFwn/JyABGSgGAa4oBwj/KA8BnCgWAQwoFwn/KCABTikGAa4pBwj/KQ8BGSkXAXopGAj/KSABiyoGAa4qBwj/KhcBJioYCP8qIAGuKwYBrisHCP8rGAn/LAYBriwHCP8sGAGuLBkI/y0GAa4tBwj/LRgBri0ZCP8uBgGuLgcI/y4YAa4uGQj/LwYBiy8HCP8vGAGuLxkI/zAGAWswBwj/MA8BGTAYAa4wGQj/MQYBMzEHCP8xDwEzMRgI/zEgAcMyBgEMMgcI/zIPAXoyFwEmMhgI/zIgAZwzBwHDMwgH/zMPAdozFwF6MxgI/zMgAVw0BwFcNAgI/zQQAU40FgEZNBcJ/zQgARk1BwEZNQgJ/zURASY1FQEMNRYBwzUXCP81HwHDNggBizYJCf82EgF6NhMBMzYUAVw2FQHaNhYJ/zYfAU43CAEZNwkV/zceAcM4CQFrOAoU/zgeATM5CgGcOQsS/zkdAVw6CgEMOgsBwzoMEP86HAGLOwsBDDsMAYs7DQ7/OxsBXDwNAUA8DgHaPA8K/zwZAa48GgEZPQ8BQD0QAYs9EQGuPRIE/z0WAa49FwFrPRgBGQ=="], "55": [32, "DwUb/w8gAa4QBRv/ECABrhEFG/8RIAGuEgUb/xIgAa4TBRv/EyABrhQFG/8UIAFcFQUb/xUgARkWBRIzFhcBrhYYB/8WHwGuFxYBDBcXCP8XHwFOGBYBThgXCP8YHwEMGRYBrhkXB/8ZHgGcGhUBGRoWCP8aHgFOGxUBaxsWCP8bHgEMHBUB2hwWB/8cHQGLHRQBMx0VCP8dHQFAHhQBix4VCP8fEwEMHxQI/x8cAYsgEwFOIBQI/yAcASYhEwGuIRQH/yEbAdoiEgEZIhMI/yIbAXojEgFrIxMI/yMbASYkEgHaJBMH/yQaAdolEQEzJRII/yUaAVwmEQGLJhII/yYaARknEQj/JxkBwygQAU4oEQj/KBkBXCkQAZwpEQj/KRkBGSoPARkqEAj/KhgBnCsPAVwrEAj/KxgBTiwPAdosEAj/LBgBDC0OASYtDwj/LRcBnC4OAYsuDwj/LhcBTi8OCf8wDQFOMA4I/zAWAYsxDQGcMQ4I/zEWAUAyDAEZMg0J/zMMAVwzDQj/MxUBejQMAdo0DQj/NBUBJjULASY1DAj/NRQB2jYLAXo2DAj/NhQBejcLCf83FAEmOAoBQDgLCP84EwHDOQoBnDkLCP85EwFcOgkBDDoKCf86EwEZOwkBXDsKCP87EgHDPAkBwzwKCP88EgFc"], "56": [32, "Dg4BJg4PAXoOEAGuDhEE/w4VAcMOFgGLDhcBTg4YAQwPDAFADw0B2g8OC/8PGQFrDxoBDBAKAQwQCwGLEAwO/xAaAdoQGwEmEQkBDBEKAcMRCxH/ERwBJhIJAYsSChP/Eh0BDBMIAUATCRT/Ex0BnBQIAdoUCRX/FB4BJhUHATMVCAn/FREBwxUSAU4VEwEzFRQBixUVCf8VHgGLFgcBehYICP8WEAHDFhUBXBYWCf8XBwHDFwgI/xcQAUAXFgHaFxcI/xcfASYYBwn/GBYBixgXCP8YHwEzGQcI/xkPAa4ZFgFcGRcI/xkfAWsaBwj/Gg8BrhoWATMaFwj/Gh8BaxsHCP8bDwGuGxYBMxsXCP8bHwFrHAcI/xwPAa4cFgEzHBcI/xwfAVwdBwj/HQ8Brh0WAVwdFwj/HR8BMx4HAZweCAj/HhYBix4XCP8eHwEMHwcBTh8ICP8fEAFAHxYI/x8eAZwgBwEMIAgI/yAQAcMgEQEMIBUBayAWCP8gHgFOIQgBXCEJCP8hEQHDIRIBTiETATMhFAGLIRUI/yEdAa4iCQGuIgoT/yIdASYjCQEMIwoBwyMLEf8jHAEmJAoBDCQLAZwkDA//JBsBJiULAUAlDA7/JRoBiyUbAQwmCgGLJgsQ/yYbAcMmHAEZJwkBiycKE/8nHQEMKAgBXCgJFP8oHQHDKQcBGSkICf8pEQFcKRIBDCkUATMpFQHDKRYI/ykeAWsqBwGLKggI/yoQATMqFQEMKhYB2ioXCP8qHwEMKwYBDCsHCP8rDwGLKxYBTisXCP8rHwFOLAYBTiwHCP8sDwFALBcI/ywfAZwtBgGLLQcI/y0PAQwtFwGuLRgI/y4GAa4uBwj/LhcBiy4YCP8uIAEMLwYB2i8HCP8vFwFrLxgI/y8gATMwBgn/MBcBazAYCP8wIAEzMQYJ/zEXAZwxGAj/MSABMzIGAa4yBwj/Mg8BGTIXAa4yGAj/MiABGTMGAa4zBwj/Mw8BTjMWAQwzFwn/NAYBazQHCP80DwGuNBYBazQXCP80HwHDNQYBJjUHCf81EAF6NRUBJjUWCf81HwF6NgcB2jYICf82EQGuNhIBQDYTATM2FAF6NhUK/zYfASY3BwFONwgW/zceAa44CAHDOAkV/zgeATM5CAEmOQkU/zkdAWs6CQEmOgoS/zocAYs7CgEmOwsB2jsMD/87GwFrPAsBDDwMAWs8DQz/PBkBizwaARk9DgFAPQ8Bej0QAa49EQT/PRUBwz0WAZw9FwFcPRgBGQ=="], "57": [32, "Dg4BGQ4PAWsOEAGuDhEE/w4VAa4OFgFcDhcBGQ8MARkPDQGuDw4K/w8YAXoPGQEMEAsBThAMDf8QGQHaEBoBJhEKAU4RCxD/ERsBJhIJAU4SChL/EhwBDBMIARkTCRP/ExwBrhQIAa4UCRT/FB0BQBUHATMVCAn/FREBrhUSAUAVEwFOFRQBwxUVCP8VHQHaFgcBnBYICP8WEAGLFhQBDBYVAcMWFgj/Fh4BMxcGAQwXBwn/FxABDBcVARkXFgj/Fx4BixgGAU4YBwj/GA8BaxgWAYsYFwj/GQYBixkHCP8ZDwEmGRYBQBkXCP8ZHwEzGgYB2hoHCP8aFgEMGhcI/xofAVwbBgj/Gw4BrhsXCP8bHwGLHAUBDBwGCP8cDgGcHBcBrhwYB/8cHwGuHQUBMx0GCP8dDgFrHRcBrh0YB/8dHwHaHgUBMx4GCP8eDgFrHhcBrh4YCP8fBQEzHwYI/x8OAWsfFwGuHxgI/yAFAQwgBgj/IA4BriAXAa4gGAj/IQYI/yEOAcMhFwGuIRgI/yIGAdoiBwj/IhcBriIYCP8jBgGuIwcI/yMPAUAjFwGuIxgI/yQGAWskBwj/JA8BriQWASYkFwn/JQYBJiUHCf8lEAEzJRUBDCUWAcMlFwn/JgcB2iYICf8mEQFOJhQBMyYVAcMmFgr/JwcBXCcIGP8oBwEMKAgX/ygfAa4pCAFAKQkW/ykfAa4qCQGLKgoV/yofAWsrCgGLKwsL/ysWAa4rFwj/Kx8BXCwLAUAsDAn/LBUBeiwWAQwsFwj/LB8BJi0MAQwtDQFOLQ4BnC0PA/8tEgHaLRMBei0UARktFgEzLRcI/y4WAXouFwf/Lh4BnC8WAdovFwf/Lx4BTjAVAU4wFgj/MB4BDDEUAQwxFQj/MR0BnDITAQwyFAHDMhUI/zIdATMzEgEZMxMBwzMUCP8zHAGuNBABJjQRAYs0Egr/NBwBJjULATM1DAFrNQ0BizUOAa41Dwz/NRsBazYLAWs2DA7/NhoBwzcLAWs3DA3/NxkBwzcaAQw4CwFrOAwM/zgYAcM4GQEMOQsBazkMC/85FwGcORgBDDoLAWs6DAn/OhUB2joWAUA7CwFrOwwH/zsTAcM7FAFOPAsBazwMA/88DwGuPBABizwRAVw8EgEZ"], "58": [17, "GgkBGRoKAVwaCwGLGgwBnBoNAWsaDgEZGwgBThsJBv8bDwF6HAcBMxwICP8cEAFOHQcBrh0ICP8dEAHaHgcK/x4RARkfBwr/HxEBJiAHAdogCAn/IQcBayEICP8hEAGLIggBwyIJBv8iDwHDIhABDCMJAVwjCgHDIwsC/yMNAdojDgFrIw8BDDQJARk0CgFcNAsBizQMAZw0DQFrNA4BJjUIAU41CQb/NQ8BejYHATM2CAj/NhABazcHAZw3CAn/OAcK/zgRASY5Bwr/OREBMzoHAcM6CAn/OhEBDDsHAU47CAj/OxABizwIAYs8CQb/PA8BwzwQAQw9CQFOPQoBwz0LAv89DQHaPQ4Baz0PAQw="], "59": [16, "GgkBQBoKAWsaCwGuGgwBehoNAU4bBwEMGwgBwxsJBf8bDgHaGw8BJhwHAa4cCAf/HA8B2h0GATMdBwn/HRABTh4GAWseBwn/HhABix8GAWsfBwn/HxABnCAGAU4gBwn/IBABayEGAQwhBwn/IRABGSIHAUAiCAf/Ig8BTiMIASYjCQGLIwoD/yMNAZwjDgEzNQgBrjUJBv81DwGuNggBrjYJBv82DwGuNwgBrjcJBv83DwGuOAgBrjgJBv84DwGuOQgBrjkJBv85DwGuOggBrjoJBv86DwGuOwgBrjsJBv87DwGuPAgBwzwJBv88DwGuPQgH/z0PAWs+BwEZPggH/z4PAUA/BwFAPwgH/z8PAQxABwGLQAgG/0AOAZxBBgEMQQcH/0EOAUBCBgFrQgcG/0INAdpDBQEMQwYH/0MNATNEBQFrRAYG/0QMAZxFBQHaRQYF/0ULAdpFDAEMRgYBTkYHAdpGCAP/RgsBJkcHAQxHCAFrRwkB2kcKASY="], "60": [29, "GxoBThsbAYscGAFOHBkB2hwaAf8cGwGuHRYBTh0XAdodGAP/HRsBrh4TAQweFAFOHhUB2h4WBf8eGwGuHxEBDB8SAWsfEwj/HxsBriAPAQwgEAFrIBEK/yAbAa4hDQEMIQ4BayEPDP8hGwGuIgsBDCIMAWsiDQ7/IhsBriMJAQwjCgFrIwsQ/yMbAYskBwEMJAgBayQJEP8kGQGLJBoBJiUFAQwlBgFrJQcQ/yUXAWslGAEZJgUP/yYUAdomFQFOJhYBDCcFDf8nEgGuJxMBQCgFC/8oEAGLKBEBMykFCf8pDgF6KQ8BGSoFCP8qDQHaKg4BayoPAQwrBQv/KxABiysRARksBQ3/LBIBriwTATMtBQ//LRQB2i0VAU4tFgEMLgUBDC4GAWsuBxD/LhcBay4YARkvBwEMLwgBay8JEP8vGQGLLxoBMzAJAQwwCgFrMAsQ/zAbAYsxCwEMMQwBazENDv8xGwGuMg0BDDIOAWsyDwz/MhsBrjMPAQwzEAFrMxEK/zMbAa40EQEMNBIBazQTCP80GwGuNRMBDDUUAU41FQHaNRYF/zUbAa42FgFONhcB2jYYA/82GwGuNxgBTjcZAdo3GgH/NxsBrjgaAU44GwGL"], "61": [32, "HgcBJh4IFzMfBwGuHwgX/yAHAa4gCBf/IQcBriEIF/8iBwGuIggX/yMHAa4jCBf/JAcBriQIF/8lBwGuJQgX/ywHAa4sCBf/LQcBri0IF/8uBwGuLggX/y8HAa4vCBf/MAcBrjAIF/8xBwGuMQgX/zIHAa4yCBf/MwcBTjMIF2s="], "62": [29, "GwYBMxsHAYsbCAEZHAYBMxwHAv8cCQGcHAoBMx0GATMdBwT/HQsBrh0MATMeBgEzHgcG/x4NAa4eDgEzHwYBMx8HCP8fDwGuHxABMyAGATMgBwr/IBEBriASATMhBgEzIQcM/yETAa4hFAEzIgYBMyIHDv8iFQGuIhYBMyMGASYjBwHaIwgP/yMXAa4jGAEzJAgBTiQJAcMkCg//JBkBriQaATMlCgEzJQsBiyUMD/8lGwGuJRwBMyYMARkmDQF6Jg4P/yYdAcMnDgEMJw8BTicQAdonEQ3/KBEBMygSAa4oEwv/KRMBGSkUAYspFQn/KhMBMyoUAZwqFQn/KxEBTisSAcMrEwv/LA4BDCwPAWssEAHaLBEN/y0MARktDQGLLQ4P/y0dAdouCgEzLgsBnC4MD/8uGwHaLhwBTi8IAU4vCQHDLwoP/y8ZAdovGgFOMAYBJjAHEP8wFwHaMBgBTjEGATMxBw7/MRUBrjEWAUAyBgEzMgcM/zITAa4yFAEzMwYBMzMHCv8zEQGuMxIBMzQGATM0Bwj/NA8BrjQQATM1BgEzNQcG/zUNAa41DgEzNgYBMzYHBP82CwGuNgwBMzcGATM3BwL/NwkBrjcKATM4BgEzOAcBizgIASY="], "63": [29, "DgwBTg4NAYsODgGuDg8E/w4TAa4OFAGLDhUBTg4WAQwPCQEMDwoBaw8LDP8PFwFrDxgBDBAIASYQCQHaEAoO/xAYAcMQGQEmEQcBJhEIEv8RGgEmEgYBDBIHE/8SGgHDEhsBDBMGAYsTBxT/ExsBaxQFARkUBhb/FBwBDBUFAXoVBgn/FQ8B2hUQAmsVEgGuFRMJ/xUcAU4WBQHaFgYI/xYOAcMWDwEMFhMBnBYUCP8WHAGcFwQBDBcFCf8XDgEZFxMBGRcUCf8YBAEzGAUI/xgNAZwYFAHDGBUI/xkEATMZBQj/GQ0BaxkUAa4ZFQj/GR0BMxoEAWsaBQj/Gg0BaxoUAWsaFQj/Gh0BMxsUAXobFQj/Gx0BMxwUAa4cFQj/HB0BJh0UCf8eEwFOHhQI/x4cAcMfEwHaHxQI/x8cAVwgEgFrIBMJ/yAcARkhEQEmIRIJ/yEbAXoiEAEMIhEB2iISCf8iGwEMIxABwyMRCf8jGgFAJA8BeiQQCf8kGQF6JQ4BMyUPCf8lGAHDJg4BriYPCf8mGAEMJw0BMycOCf8nFwEmKA0BiygOCP8oFgFOKQ0B2ikOB/8pFQGcKgwBDCoNCP8qFQEZKwwBMysNB/8rFAHDLAwBMywNB/8sFAF6LQwBay0NB/8tFAFrLgwBay4NB/8uFAEzLwwBay8NB/8vFAEzNA4BJjQPA2s0EgEmNQ0BizUOBf81EwGLNgwBazYNB/82FAFrNwwJ/zgLATM4DAn/OBUBMzkLATM5DAn/ORUBMzoLARk6DAn/OhUBGTsMAa47DQf/OxQBrjwMASY8DQf/PBQBJj0NARk9DgGLPQ8D/z0SAYs9EwEZ"], "64": [49, "ERYBDBEXAU4RGAF6ERkBrhEaBf8RHwHDESABrhEhAWsRIgEzEhQBMxIVAZwSFg7/EiQBehIlARkTEgEzExMBrhMUEv8TJgGLEycBDBQQAQwUEQF6FBIW/xQoAUAVDwEmFRABwxURGP8VKQFrFg4BJhYPCf8WGAGcFhkBXBYaBTMWHwFAFiABaxYhAcMWIgj/FioBixcNASYXDgj/FxYBaxcXAQwXIgEZFyMBixckB/8XKwFcGAwBGRgNB/8YFAGcGBUBDBgkASYYJQHDGCYG/xgsATMZDAHDGQ0G/xkTAU4ZJgGLGScG/xktAQwaCwFrGgwG/xoSAU4aJwGLGigF/xotAXobCgEmGwsG/xsRAVwbJwEMGygBwxspBf8bLgEZHAoBrhwLBf8cEAGcHCgBJhwpBf8cLgGLHQkBMx0KBv8dEAEMHSkBix0qBf8dLwEMHgkBrh4KBf8eDwFcHhkBGR4aAWseGwHDHhwD/x4fAcMeIAGLHiEBTh4pARkeKgX/Hi8BXB8IATMfCQX/Hw4B2h8YAWsfGQn/HyIBwx8jASYfKgGcHysE/x8vAcMgCAGLIAkF/yAOAU4gFgEMIBcBnCAYDP8gJAFrICoBTiArBf8gMAEZIQcBDCEIBv8hDgEMIRYBwyEXDv8hJQFrISoBDCErBf8hMAFOIgcBTiIIBf8iDQGLIhUBeiIWD/8iJQFrIisBriIsBP8iMAF6IwcBnCMIBf8jDQFAIxQBMyMVB/8jHAGcIx0CayMfAcMjIAX/IyUBayMrAWsjLAT/IzABriQHBv8kFAHaJBUG/yQbASYkHwFrJCAF/yQlAWskKwFOJCwF/yUGASYlBwX/JQwBriUTAU4lFAb/JRoBJiUfAZwlIAX/JSUBQCUrATMlLAX/JTEBDCYGAVwmBwX/JgwBayYTAdomFAX/JhkBiyYfAa4mIAX/JiUBMyYrAQwmLAX/JjEBMycGAYsnBwX/JwwBMycSASYnEwb/JxkBGScfAa4nIAX/JyUBMycsBf8nMQEzKAYBrigHBf8oDAEMKBIBeigTBf8oGAHDKB8B2iggBf8oJQEmKCwF/ygxAUApBgb/KRIB2ikTBf8pGAF6KR8G/yksBf8pMQFrKgUBDCoGBf8qCwGuKhEBGSoSBv8qGAFAKh8G/yosBf8qMQFrKwUBMysGBf8rCwGuKxEBTisSBv8rGAEZKx4BDCsfBv8rLAX/KzEBaywFATMsBgX/LAsBiywRAXosEgb/LB4BMywfBf8sJAGuLCwF/ywxAU4tBQEzLQYF/y0LAWstEQGuLRIF/y0XAcMtHgEzLR8F/y0kAa4tLAX/LTEBMy4FAWsuBgX/LgsBay4RAdouEgX/LhcBri4eATMuHwX/LiQBri4sBf8uMQEzLwUBay8GBf8vCwFrLxEG/y8XAZwvHgFcLx8F/y8kAYsvLAX/LzEBJjAFAWswBgX/MAsBazARBv8wFwFrMB4BazAfBf8wJAFrMCsBMzAsBf8xBQFrMQYF/zELAWsxEQb/MRcBazEeAWsxHwX/MSQBazErAU4xLAT/MTAB2jIFAWsyBgX/MgsBazIRBv8yFwFrMh4BizIfBf8yJAFrMisBejIsBP8yMAGcMwUBQDMGBf8zCwFrMxEG/zMXAZwzHgGuMx8F/zMkATMzKwHDMywE/zMwAVw0BQEzNAYF/zQLAYs0EQb/NBcBrjQeBv80JAEzNCoBGTQrBf80MAEmNQUBMzUGBf81CwGuNREB2jUSBv81HQFONR4G/zUkATM1KgFrNSsE/zUvAdo2BQEMNgYF/zYLAdo2EQGcNhIG/zYYAU42HQHaNh4G/zYkATM2KQEMNioF/zYvAVw3Bgb/NxEBXDcSBv83GAHaNxkBDDccAYs3HQf/NyQBejcpAZw3KgX/Ny8BDDgGAa44BwX/OAwBMzgRARk4Egj/OBoBrjgbAdo4HAn/OCUBMzgnARk4KAGLOCkF/zguAWs5BgF6OQcF/zkMAVw5EgGcORMa/zktAdo5LgEMOgYBQDoHBf86DAGuOhIBGToTC/86HgGuOh8BazogDf86LQEmOwYBDDsHBv87DQEMOxMBTjsUCf87HQHDOx4BDDsgAcM7IQv/OywBJjwHAcM8CAX/PA0BXDwUAU48FQf/PBwBwzwdAQw8IAEMPCEBwzwiCP88KgHDPCsBJj0HAVw9CAX/PQ0B2j0VASY9FgGLPRcD/z0aAa49GwFOPSIBTj0jAcM9JAT/PSgBnD0pAU4+BwEZPggG/z4OAU4/CAGLPwkG/z8PAQxACAEZQAkG/0APAa5BCQGLQQoG/0EQAYtCCQEMQgoH/0IRAYtCEgEMQwoBQEMLB/9DEgHDQxMBM0MiAQxDIwEzRAsBekQMCP9EFAGuRBUBTkQWAQxEIAEzRCEBekQiAv9FDAGLRQ0K/0UXAa5FGAGLRRkEa0UdAYtFHgGuRR8F/0UkATNGDQF6Rg4W/0YkAVxHDgFARw8V/0ckAZxIDwEMSBABi0gRE/9IJAFOSREBGUkSAWtJEwHaSRQO/0kiAWtJIwEMShQBJkoVAVxKFgGLShcBrkoYBf9KHQGuSh4BnEofAWtKIAEz"], "65": [38, "DxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "66": [36, "DwYBMw8HEP8PFwHDDxgBrg8ZAXoPGgFADxsBDBAGATMQBxX/EBwBixAdARkRBgEzEQcX/xEeAXoSBgEzEgcY/xIfAcMSIAEMEwYBMxMHGf8TIAGuFAYBMxQHGv8UIQFcFQYBMxUHG/8VIgEMFgYBMxYHCP8WDwHaFhAFaxYVAYsWFgGuFhcL/xYiAU4XBgEzFwcI/xcPAa4XFwEMFxgBnBcZCf8XIgGcGAYBMxgHCP8YDwGuGBkBwxgaCf8ZBgEzGQcI/xkPAa4ZGQFOGRoJ/xkjAQwaBgEzGgcI/xoPAa4aGQEMGhoJ/xojATMbBgEzGwcI/xsPAa4bGgn/GyMBMxwGATMcBwj/HA8BrhwaCf8cIwEzHQYBMx0HCP8dDwGuHRoJ/x0jAQweBgEzHgcI/x4PAa4eGQEZHhoJ/x8GATMfBwj/Hw8Brh8ZAU4fGgj/HyIBiyAGATMgBwj/IA8BriAYAQwgGQHaIBoI/yAiATMhBgEzIQcI/yEPAa4hFwEmIRgBwyEZCP8hIQGuIgYBMyIHCf8iEAauIhYBwyIXCv8iIQEmIwYBMyMHGf8jIAEmJAYBMyQHF/8kHgHaJB8BJiUGATMlBxb/JR0B2iUeAUAmBgEzJgcY/yYfAcMmIAEZJwYBMycHGv8nIQEmKAYBMygHGv8oIQHaKCIBDCkGATMpBwj/KQ8BrikXASYpGAFrKRkJ/ykiAXoqBgEzKgcI/yoPAa4qGQFcKhoJ/yojAQwrBgEzKwcI/ysPAa4rGgHaKxsI/ysjAU4sBgEzLAcI/ywPAa4sGgF6LBsI/ywjAXotBgEzLQcI/y0PAa4tGgFALRsI/y0jAa4uBgEzLgcI/y4PAa4uGgEzLhsI/y4jAdovBgEzLwcI/y8PAa4vGgEzLxsJ/zAGATMwBwj/MA8BrjAaATMwGwn/MQYBMzEHCP8xDwGuMRoBXDEbCP8xIwGuMgYBMzIHCP8yDwGuMhoBrjIbCP8yIwGuMwYBMzMHCP8zDwGuMxkBMzMaCf8zIwFrNAYBMzQHCP80DwGuNBgBMzQZCv80IwEzNQYBMzUHCP81DwHaNRAGazUWAXo1FwHDNRgL/zYGATM2Bxv/NiIBazcGATM3Bxr/NyEB2jciAQw4BgEzOAca/zghATM5BgEzOQcZ/zkgAU46BgEzOgcX/zoeAdo6HwEmOwYBMzsHFf87HAHaOx0BazseAQw8BgEzPAcR/zwYAcM8GQGuPBoBazwbASY="], "67": [36, "DhABJg4RAWsOEgGuDhMBww4UBP8OGAHDDhkBrg4aAWsOGwEzDw4BTg8PAdoPEAz/DxwB2g8dAWsPHgEMEAwBJhANAcMQDhH/EB8BQBELAUARDBT/ESABaxIKAUASCxb/EiEBaxMJASYTChj/EyIBMxQJAcMUChj/FCIB2hQjAQwVCAFOFQkK/xUTAdoVFAGcFRUCaxUXAZwVGAHaFRkK/xUjAWsWCAHaFgkJ/xYSAU4WGQEzFhoBwxYbCP8WIwHaFwcBThcICf8XEQEmFxoBDBcbCf8XJAFAGAcBnBgICP8YEAFrGBsBaxgcCP8YJAGLGQYBDBkHCf8ZEAEMGRsBGRkcCP8ZJAHaGgYBQBoHCP8aDwGuGhwB2hodCP8aJQEZGwYBaxsHCP8bDwFrGxwBrhsdCP8bJQEzHAYBrhwHCP8cDwEzHBwBnBwdCP8cJQFcHQYBwx0HCP8dDwEzHRwBax0dCP8dJQFrHgYJ/x8GCf8gBgn/IQYJ/yIFATMiBgn/IwUBMyMGCf8kBQEzJAYJ/yUFATMlBgn/JgUBMyYGCf8nBQEzJwYJ/ygFATMoBgn/KQUBMykGCf8qBgn/KwYJ/ywGCf8tBgn/LgYB2i4HCP8uDwEzLhwBri4dCP8uJQFrLwYBri8HCP8vDwEzLxwBri8dCP8vJQFOMAYBejAHCP8wDwFcMBwBrjAdCP8wJQEzMQYBTjEHCP8xDwGLMRwJ/zElARkyBgEZMgcJ/zIbASYyHAn/MwcBwzMICP8zEAFOMxsBejMcCP8zJAGcNAcBXDQICf80EQEMNBoBJjQbCf80JAFONQcBDDUICf81EQHDNRIBMzUZATM1Ggr/NSQBDDYIAWs2CQr/NhMBwzYUAYs2FQJrNhcBrjYYAdo2GQr/NiMBazcIAQw3CRr/NyMBDDgJATM4Chj/OCIBQDkKAU45Cxb/OSEBazoLAU46DBT/OiABazsMATM7DQHaOw4Q/zseAdo7HwFAPA0BDDwOAWs8DwHaPBAM/zwcAdo8HQFcPB4BDD0QATM9EQFrPRIBrj0TAdo9FAT/PRgBwz0ZAZw9GgFrPRsBJg=="], "68": [36, "DwYBMw8HDv8PFQGuDxYBnA8XAVwPGAEmEAYBMxAHEv8QGQHaEBoBThEGATMRBxT/ERsB2hEcAUASBgEzEgcW/xIdAYsSHgEMEwYBMxMHF/8THgHDEx8BDBQGATMUBxj/FB8BrhUGATMVBxn/FSABehYGATMWBwj/Fg8B2hYQA2sWEwF6FhQBrhYVAdoWFgv/FiEBMxcGATMXBwj/Fw8BrhcWASYXFwGcFxgJ/xchAa4YBgEzGAcI/xgPAa4YGAFOGBkJ/xgiATMZBgEzGQcI/xkPAa4ZGQF6GRoI/xkiAZwaBgEzGgcI/xoPAa4aGQEMGhoJ/xojAQwbBgEzGwcI/xsPAa4bGgGLGxsI/xsjAUAcBgEzHAcI/xwPAa4cGgFOHBsI/xwjAXodBgEzHQcI/x0PAa4dGgEzHRsI/x0jAa4eBgEzHgcI/x4PAa4eGgEMHhsJ/x8GATMfBwj/Hw8Brh8bCf8gBgEzIAcI/yAPAa4gGwn/ICQBGSEGATMhBwj/IQ8BriEbCf8hJAEzIgYBMyIHCP8iDwGuIhsJ/yIkATMjBgEzIwcI/yMPAa4jGwn/IyQBMyQGATMkBwj/JA8BriQbCf8kJAEzJQYBMyUHCP8lDwGuJRsJ/yUkATMmBgEzJgcI/yYPAa4mGwn/JiQBMycGATMnBwj/Jw8BricbCf8nJAEzKAYBMygHCP8oDwGuKBsJ/ygkATMpBgEzKQcI/ykPAa4pGwn/KSQBMyoGATMqBwj/Kg8BriobCf8qJAEzKwYBMysHCP8rDwGuKxsJ/yskARksBgEzLAcI/ywPAa4sGwn/LQYBMy0HCP8tDwGuLRoBDC0bCf8uBgEzLgcI/y4PAa4uGgEzLhsI/y4jAa4vBgEzLwcI/y8PAa4vGgFcLxsI/y8jAXowBgEzMAcI/zAPAa4wGgGcMBsI/zAjAU4xBgEzMQcI/zEPAa4xGQEMMRoJ/zEjAQwyBgEzMgcI/zIPAa4yGQF6MhoI/zIiAZwzBgEzMwcI/zMPAa4zGAFOMxkJ/zMiATM0BgEzNAcI/zQPAa40FgEZNBcBnDQYCf80IQGuNQYBMzUHCP81DwHaNRAEazUUAa41FQHaNRYL/zUhATM2BgEzNgcZ/zYgAXo3BgEzNwcY/zcfAcM4BgEzOAcX/zgeAcM4HwEMOQYBMzkHFv85HQGLOR4BDDoGATM6BxT/OhsB2jocAUA7BgEzOwcS/zsZAdo7GgFOOxsBDDwGATM8Bw7/PBUBrjwWAZw8FwFcPBgBJg=="], "69": [31, "DwYBMw8HGf8PIAGuEAYBMxAHGf8QIAGuEQYBMxEHGf8RIAGuEgYBMxIHGf8SIAGuEwYBMxMHGf8TIAGuFAYBMxQHGf8UIAGuFQYBMxUHGf8VIAGuFgYBMxYHCP8WDwHaFhAQaxYgAU4XBgEzFwcI/xcPAa4YBgEzGAcI/xgPAa4ZBgEzGQcI/xkPAa4aBgEzGgcI/xoPAa4bBgEzGwcI/xsPAa4cBgEzHAcI/xwPAa4dBgEzHQcI/x0PAa4eBgEzHgcI/x4PAa4fBgEzHwcI/x8PAa4gBgEzIAcI/yAPAa4hBgEzIQcI/yEPAcMhEA4zIR4BDCIGATMiBxf/Ih4BMyMGATMjBxf/Ix4BMyQGATMkBxf/JB4BMyUGATMlBxf/JR4BMyYGATMmBxf/Jh4BMycGATMnBxf/Jx4BMygGATMoBxf/KB4BMykGATMpBwj/KQ8BrioGATMqBwj/Kg8BrisGATMrBwj/Kw8BriwGATMsBwj/LA8Bri0GATMtBwj/LQ8Bri4GATMuBwj/Lg8Bri8GATMvBwj/Lw8BrjAGATMwBwj/MA8BrjEGATMxBwj/MQ8BrjIGATMyBwj/Mg8BrjMGATMzBwj/Mw8BrjQGATM0Bwj/NA8BrjUGATM1Bwj/NQ8B2jUQEGs1IAFONgYBMzYHGf82IAGuNwYBMzcHGf83IAGuOAYBMzgHGf84IAGuOQYBMzkHGf85IAGuOgYBMzoHGf86IAGuOwYBMzsHGf87IAGuPAYBMzwHGf88IAGu"], "70": [30, "DwYBMw8HGP8PHwGuEAYBMxAHGP8QHwGuEQYBMxEHGP8RHwGuEgYBMxIHGP8SHwGuEwYBMxMHGP8THwGuFAYBMxQHGP8UHwGuFQYBMxUHGP8VHwGuFgYBMxYHCP8WDwHaFhAPaxYfAU4XBgEzFwcI/xcPAa4YBgEzGAcI/xgPAa4ZBgEzGQcI/xkPAa4aBgEzGgcI/xoPAa4bBgEzGwcI/xsPAa4cBgEzHAcI/xwPAa4dBgEzHQcI/x0PAa4eBgEzHgcI/x4PAa4fBgEzHwcI/x8PAa4gBgEzIAcI/yAPAa4hBgEzIQcI/yEPAa4iBgEzIgcI/yIPAdoiEA5rIwYBMyMHF/8kBgEzJAcX/yUGATMlBxf/JgYBMyYHF/8nBgEzJwcX/ygGATMoBxf/KQYBMykHF/8qBgEzKgcI/yoPAa4rBgEzKwcI/ysPAa4sBgEzLAcI/ywPAa4tBgEzLQcI/y0PAa4uBgEzLgcI/y4PAa4vBgEzLwcI/y8PAa4wBgEzMAcI/zAPAa4xBgEzMQcI/zEPAa4yBgEzMgcI/zIPAa4zBgEzMwcI/zMPAa40BgEzNAcI/zQPAa41BgEzNQcI/zUPAa42BgEzNgcI/zYPAa43BgEzNwcI/zcPAa44BgEzOAcI/zgPAa45BgEzOQcI/zkPAa46BgEzOgcI/zoPAa47BgEzOwcI/zsPAa48BgEzPAcI/zwPAa4="], "71": [37, "DhABJg4RAVwOEgGcDhMBww4UBf8OGQGuDhoBiw4bAU4OHAEZDw4BTg8PAcMPEA3/Dx0Brg8eATMQDAEmEA0BwxAOEf8QHwGuECABDBELAUARDBX/ESEBJhIKAUASCxf/EiIBGRMJASYTChj/EyIBrhQJAcMUChn/FCMBThUIAU4VCQv/FRQBrhUVAXoVFgFrFRcBixUYAcMVGQr/FSMB2hYIAdoWCQn/FhIBnBYTAQwWGQEZFhoBwxYbCf8WJAEzFwcBQBcICf8XEQGLFxoBDBcbAcMXHAj/FyQBixgHAZwYCAj/GBAB2hgbATMYHAj/GCQB2hkHCf8ZEAFOGRwB2hkdCP8ZJQEZGgYBMxoHCf8aHAGLGh0I/xolATMbBgFcGwcI/xsPAa4bHAFrGx0I/xslAVwcBgGLHAcI/xwPAWscHAEzHB0I/xwlAWsdBgGuHQcI/x0PAU4eBgHDHgcI/x4PATMfBgn/Hw8BMyAGCf8gDwEzIQYJ/yEPATMiBgn/Ig8BMyMGCf8jDwEzJAYJ/yQPATMlBgn/JQ8BMyUWD/8lJQFrJgYJ/yYPATMmFg//JiUBaycGCf8nDwEzJxYP/yclAWsoBgn/KA8BMygWD/8oJQFrKQYJ/ykPATMpFg//KSUBayoGCf8qDwEzKhYP/yolAWsrBgn/Kw8BMysWD/8rJQFrLAYJ/ywPATMsHAFrLB0I/ywlAWstBgHDLQcI/y0PATMtHAFrLR0I/y0lAWsuBgGuLgcI/y4PAVwuHAFrLh0I/y4lAWsvBgGLLwcI/y8PAXovHAFrLx0I/y8lAWswBgFcMAcI/zAPAcMwHAFrMB0I/zAlAWsxBgEmMQcJ/zEQARkxHAFrMR0I/zElAWsyBwn/MhABazIcAWsyHQj/MiUBazMHAYszCAn/MxEBDDMcAWszHQj/MyUBazQHATM0CAn/NBEBwzQSAQw0HAF6NB0I/zQlAWs1CAHaNQkJ/zUSAcM1EwEzNRoBJjUbAa41HAn/NSUBazYIATM2CQv/NhQB2jYVAa42FgJrNhgBizYZAcM2Ggv/NiUBazcJAZw3Chv/NyUBazgJAQw4CgHaOAsa/zglASY5CgEmOQsZ/zkkASY6CwEmOgwB2joNFf86IgGuOiMBDDsMAQw7DQGLOw4S/zsgAdo7IQFOPA4BMzwPAYs8EA7/PB4BrjwfAU49EAEMPREBTj0SAXo9EwGuPRQF/z0ZAdo9GgGuPRsBej0cAU49HQEZ"], "72": [39, "DwYBMw8HCP8PDwGuDx0Baw8eCP8PJgFrEAYBMxAHCP8QDwGuEB0BaxAeCP8QJgFrEQYBMxEHCP8RDwGuER0BaxEeCP8RJgFrEgYBMxIHCP8SDwGuEh0BaxIeCP8SJgFrEwYBMxMHCP8TDwGuEx0BaxMeCP8TJgFrFAYBMxQHCP8UDwGuFB0BaxQeCP8UJgFrFQYBMxUHCP8VDwGuFR0BaxUeCP8VJgFrFgYBMxYHCP8WDwGuFh0BaxYeCP8WJgFrFwYBMxcHCP8XDwGuFx0BaxceCP8XJgFrGAYBMxgHCP8YDwGuGB0BaxgeCP8YJgFrGQYBMxkHCP8ZDwGuGR0BaxkeCP8ZJgFrGgYBMxoHCP8aDwGuGh0BaxoeCP8aJgFrGwYBMxsHCP8bDwGuGx0BaxseCP8bJgFrHAYBMxwHCP8cDwGuHB0BaxweCP8cJgFrHQYBMx0HCP8dDwGuHR0Bax0eCP8dJgFrHgYBMx4HCP8eDwGuHh0Bax4eCP8eJgFrHwYBMx8HCP8fDwGuHx0Bax8eCP8fJgFrIAYBMyAHCP8gDwGuIB0BayAeCP8gJgFrIQYBMyEHCP8hDwHaIRANayEdAa4hHgj/ISYBayIGATMiBx//IiYBayMGATMjBx//IyYBayQGATMkBx//JCYBayUGATMlBx//JSYBayYGATMmBx//JiYBaycGATMnBx//JyYBaygGATMoBx//KCYBaykGATMpBwj/KQ8BrikdAWspHgj/KSYBayoGATMqBwj/Kg8BriodAWsqHgj/KiYBaysGATMrBwj/Kw8BrisdAWsrHgj/KyYBaywGATMsBwj/LA8BriwdAWssHgj/LCYBay0GATMtBwj/LQ8Bri0dAWstHgj/LSYBay4GATMuBwj/Lg8Bri4dAWsuHgj/LiYBay8GATMvBwj/Lw8Bri8dAWsvHgj/LyYBazAGATMwBwj/MA8BrjAdAWswHgj/MCYBazEGATMxBwj/MQ8BrjEdAWsxHgj/MSYBazIGATMyBwj/Mg8BrjIdAWsyHgj/MiYBazMGATMzBwj/Mw8BrjMdAWszHgj/MyYBazQGATM0Bwj/NA8BrjQdAWs0Hgj/NCYBazUGATM1Bwj/NQ8BrjUdAWs1Hgj/NSYBazYGATM2Bwj/Ng8BrjYdAWs2Hgj/NiYBazcGATM3Bwj/Nw8BrjcdAWs3Hgj/NyYBazgGATM4Bwj/OA8BrjgdAWs4Hgj/OCYBazkGATM5Bwj/OQ8BrjkdAWs5Hgj/OSYBazoGATM6Bwj/Og8BrjodAWs6Hgj/OiYBazsGATM7Bwj/Ow8BrjsdAWs7Hgj/OyYBazwGATM8Bwj/PA8BrjwdAWs8Hgj/PCYBaw=="], "73": [17, "DwcJ/w8QATMQBwn/EBABMxEHCf8REAEzEgcJ/xIQATMTBwn/ExABMxQHCf8UEAEzFQcJ/xUQATMWBwn/FhABMxcHCf8XEAEzGAcJ/xgQATMZBwn/GRABMxoHCf8aEAEzGwcJ/xsQATMcBwn/HBABMx0HCf8dEAEzHgcJ/x4QATMfBwn/HxABMyAHCf8gEAEzIQcJ/yEQATMiBwn/IhABMyMHCf8jEAEzJAcJ/yQQATMlBwn/JRABMyYHCf8mEAEzJwcJ/ycQATMoBwn/KBABMykHCf8pEAEzKgcJ/yoQATMrBwn/KxABMywHCf8sEAEzLQcJ/y0QATMuBwn/LhABMy8HCf8vEAEzMAcJ/zAQATMxBwn/MRABMzIHCf8yEAEzMwcJ/zMQATM0Bwn/NBABMzUHCf81EAEzNgcJ/zYQATM3Bwn/NxABMzgHCf84EAEzOQcJ/zkQATM6Bwn/OhABMzsHCf87EAEzPAcJ/zwQATM="], "74": [31, "DxUBMw8WCP8PHgGuEBUBMxAWCP8QHgGuERUBMxEWCP8RHgGuEhUBMxIWCP8SHgGuExUBMxMWCP8THgGuFBUBMxQWCP8UHgGuFRUBMxUWCP8VHgGuFhUBMxYWCP8WHgGuFxUBMxcWCP8XHgGuGBUBMxgWCP8YHgGuGRUBMxkWCP8ZHgGuGhUBMxoWCP8aHgGuGxUBMxsWCP8bHgGuHBUBMxwWCP8cHgGuHRUBMx0WCP8dHgGuHhUBMx4WCP8eHgGuHxUBMx8WCP8fHgGuIBUBMyAWCP8gHgGuIRUBMyEWCP8hHgGuIhUBMyIWCP8iHgGuIxUBMyMWCP8jHgGuJBUBMyQWCP8kHgGuJRUBMyUWCP8lHgGuJhUBMyYWCP8mHgGuJxUBMycWCP8nHgGuKBUBMygWCP8oHgGuKRUBMykWCP8pHgGuKhUBMyoWCP8qHgGuKxUBMysWCP8rHgGuLBUBMywWCP8sHgGuLRUBMy0WCP8tHgGuLhUBMy4WCP8uHgGuLxUBMy8WCP8vHgGuMAQBazAFCP8wDQGuMBUBXDAWCP8wHgGuMQQBazEFCP8xDQGuMRUBazEWCP8xHgGcMgQBazIFCP8yDQGuMhUBnDIWCP8yHgFrMwQBMzMFCf8zDgEMMxUJ/zMeAUA0BAEZNAUJ/zQOAVw0FAFONBUJ/zQeAQw1BQHDNQYJ/zUPATM1EwEmNRQJ/zUdAZw2BQFrNgYK/zYQAa42EQFrNhIBnDYTCv82HQFONwUBDDcGFv83HAHDOAYBazgHFf84HAEzOQcBrjkIE/85GwFcOgcBDDoIAcM6CRH/OhoBizsIAQw7CQGcOwoP/zsZAVw8CgEzPAsBrjwMC/88FwGLPBgBGT0MASY9DQFrPQ4Brj0PAdo9EAP/PRMB2j0UAa49FQFcPRYBGQ=="], "75": [35, "DwYBMw8HCP8PDwGuDxoBDA8bC/8PJgEZEAYBMxAHCP8QDwGuEBoBaxAbCv8QJQFrEQYBMxEHCP8RDwGuERkBGREaCv8RJAHDEgYBMxIHCP8SDwGuEhkBnBIaCv8SJAEmEwYBMxMHCP8TDwGuExgBMxMZCv8TIwFrFAYBMxQHCP8UDwGuFBgBwxQZCf8UIgHaFCMBDBUGATMVBwj/FQ8BrhUXAU4VGAr/FSIBMxYGATMWBwj/Fg8BrhYWAQwWFwHaFhgJ/xYhAXoXBgEzFwcI/xcPAa4XFgFrFxcJ/xcgAdoXIQEMGAYBMxgHCP8YDwGuGBUBGRgWCv8YIAFAGQYBMxkHCP8ZDwGuGRUBixkWCf8ZHwGcGgYBMxoHCP8aDwGuGhQBMxoVCv8aHwEMGwYBMxsHCP8bDwGuGxQBrhsVCf8bHgFAHAYBMxwHCP8cDwGuHBMBThwUCf8cHQGuHQYBMx0HCP8dDwGuHRMB2h0UCf8dHQEZHgYBMx4HCP8eDwGuHhIBax4TCf8eHAFcHwYBMx8HCP8fDwGuHxEBGR8SCf8fGwGuIAYBMyAHCP8gDwGuIBEBnCASCf8gGwEmIQYBMyEHCP8hDwGuIRABMyERCf8hGgFrIgYBMyIHCP8iDwGuIhAB2iIRCP8iGQHDIwYBMyMHEv8jGQF6JAYBMyQHE/8kGgEMJQYBMyUHE/8lGgFrJgYBMyYHFP8mGwEMJwYBMycHFP8nGwF6KAYBMygHFf8oHAEZKQYBMykHFf8pHAGLKgYBMyoHFv8qHQEZKwYBMysHDP8rEwF6KxQJ/ysdAYssBgEzLAcL/ywSAU4sFAHaLBUJ/yweARktBgEzLQcK/y0RAYstFAFOLRUJ/y0eAYsuBgEzLgcJ/y4QAcMuFQr/Lh8BGS8GATMvBwn/LxABDC8VAWsvFgn/Lx8BrjAGATMwBwj/MA8BrjAVAQwwFgr/MCABMzEGATMxBwj/MQ8BrjEWAWsxFwn/MSABrjIGATMyBwj/Mg8BrjIWAQwyFwr/MiEBMzMGATMzBwj/Mw8BrjMXAYszGAn/MyEBrjQGATM0Bwj/NA8BrjQXARk0GAr/NCIBMzUGATM1Bwj/NQ8BrjUYAYs1GQn/NSIBrjYGATM2Bwj/Ng8BrjYYARk2GQr/NiMBMzcGATM3Bwj/Nw8BrjcZAa43Ggn/NyMB2jgGATM4Bwj/OA8BrjgZATM4Ggr/OCQBTjkGATM5Bwj/OQ8BrjkaAa45Gwn/OSQB2joGATM6Bwj/Og8BrjoaATM6Gwr/OiUBTjsGATM7Bwj/Ow8BrjsbAdo7HAn/OyUB2jwGATM8Bwj/PA8BrjwbAU48HAr/PCYBTg=="], "76": [31, "DwYBMw8HCP8PDwGuEAYBMxAHCP8QDwGuEQYBMxEHCP8RDwGuEgYBMxIHCP8SDwGuEwYBMxMHCP8TDwGuFAYBMxQHCP8UDwGuFQYBMxUHCP8VDwGuFgYBMxYHCP8WDwGuFwYBMxcHCP8XDwGuGAYBMxgHCP8YDwGuGQYBMxkHCP8ZDwGuGgYBMxoHCP8aDwGuGwYBMxsHCP8bDwGuHAYBMxwHCP8cDwGuHQYBMx0HCP8dDwGuHgYBMx4HCP8eDwGuHwYBMx8HCP8fDwGuIAYBMyAHCP8gDwGuIQYBMyEHCP8hDwGuIgYBMyIHCP8iDwGuIwYBMyMHCP8jDwGuJAYBMyQHCP8kDwGuJQYBMyUHCP8lDwGuJgYBMyYHCP8mDwGuJwYBMycHCP8nDwGuKAYBMygHCP8oDwGuKQYBMykHCP8pDwGuKgYBMyoHCP8qDwGuKwYBMysHCP8rDwGuLAYBMywHCP8sDwGuLQYBMy0HCP8tDwGuLgYBMy4HCP8uDwGuLwYBMy8HCP8vDwGuMAYBMzAHCP8wDwGuMQYBMzEHCP8xDwGuMgYBMzIHCP8yDwGuMwYBMzMHCP8zDwGuNAYBMzQHCP80DwGuNQYBMzUHCP81DwHaNRAQazYGATM2Bxn/NwYBMzcHGf84BgEzOAcZ/zkGATM5Bxn/OgYBMzoHGf87BgEzOwcZ/zwGATM8Bxn/"], "77": [49, "DwYBMw8HC/8PEgEZDyQBiw8lCv8PLwGuEAYBMxAHC/8QEgFOECQL/xAvAa4RBgEzEQcL/xESAZwRIwEmESQL/xEvAa4SBgEzEgcM/xIjAXoSJAv/Ei8BrhMGATMTBwz/ExMBQBMjAcMTJAv/Ey8BrhQGATMUBwz/FBMBixQiARkUIwz/FC8BrhUGATMVBwz/FRMB2hUiAU4VIwz/FS8BrhYGATMWBw3/FhQBJhYiAZwWIwz/Fi8BrhcGATMXBw3/FxQBXBciDf8XLwGuGAYBMxgHDf8YFAHDGCEBQBgiDf8YLwGuGQYBMxkHDv8ZFQEMGSEBehkiDf8ZLwGuGgYBMxoHDv8aFQFOGiEB2hoiDf8aLwGuGwYBMxsHDv8bFQGLGyABJhshDv8bLwGuHAYBMxwHD/8cIAFcHCEO/xwvAa4dBgEzHQcP/x0WATMdIAGuHSEO/x0vAa4eBgEzHgcP/x4WAXoeHwEMHiAH/x4nAa4eKAf/Hi8Brh8GATMfBw//HxYBwx8fAU4fIAf/HycBax8oB/8fLwGuIAYBMyAHCP8gDwHDIBAH/yAXARkgHwGLICAG/yAmAZwgJwFrICgH/yAvAa4hBgEzIQcI/yEPAVwhEAf/IRcBXCEfB/8hJgFOIScBayEoB/8hLwGuIgYBMyIHCP8iDwEmIhAH/yIXAZwiHgEmIh8H/yImARkiJwGLIigH/yIvAa4jBgEzIwcI/yMPATMjEAHaIxEH/yMYAQwjHgF6Ix8G/yMlAcMjJwGuIygH/yMvAa4kBgEzJAcI/yQPATMkEAF6JBEH/yQYAUAkHgHDJB8G/yQlAXokJwGuJCgH/yQvAa4lBgEzJQcI/yUPATMlEAFAJREH/yUYAYslHQEZJR4H/yUlATMlJwGuJSgH/yUvAa4mBgEzJgcI/yYPATMmEQf/JhgB2iYdAU4mHgf/JicBriYoB/8mLwGuJwYBMycHCP8nDwEzJxEBnCcSB/8nGQEmJx0BnCceBv8nJAGcJycBricoB/8nLwGuKAYBMygHCP8oDwEzKBEBTigSB/8oGQFrKB0H/ygkAVwoJwGuKCgH/ygvAa4pBgEzKQcI/ykPAVwpEQEMKRIH/ykZAcMpHAFAKR0H/ykkARkpJwj/KS8BrioGATMqBwj/Kg8BayoSAcMqEwf/KhoBDCocAXoqHQb/KiMB2ionCP8qLwGuKwYBMysHCP8rDwFrKxIBXCsTB/8rGgFOKxwB2isdBv8rIwF6KycI/ysvAa4sBgEzLAcI/ywPAWssEgEmLBMH/ywaAZwsGwEmLBwH/ywjAUAsJwj/LC8Bri0GATMtBwj/LQ8Bay0TAdotFAf/LRsBXC0cB/8tJwj/LS8Bri4GATMuBwj/Lg8Bay4TAXouFA7/LiIBri4nCP8uLwGuLwYBMy8HCP8vDwFrLxMBMy8UDv8vIgFcLycI/y8vAa4wBgEzMAcI/zAPAWswFA7/MCIBJjAnCP8wLwGuMQYBMzEHCP8xDwFrMRQBizEVDP8xIQHaMScI/zEvAa4yBgEzMgcI/zIPAWsyFAFOMhUM/zIhAYsyJwj/Mi8BrjMGATMzBwj/Mw8BazMUAQwzFQz/MyEBQDMnCP8zLwGuNAYBMzQHCP80DwFrNBUBrjQWC/80IQEMNCcI/zQvAa41BgEzNQcI/zUPAWs1FQFcNRYK/zUgAa41Jwj/NS8BrjYGATM2Bwj/Ng8BazYVARk2Fgr/NiABazYnCP82LwGuNwYBMzcHCP83DwFrNxYB2jcXCf83IAEmNycI/zcvAa44BgEzOAcI/zgPAWs4FgF6OBcJ/zgnCP84LwGuOQYBMzkHCP85DwFrORYBMzkXCP85HwGLOScI/zkvAa46BgEzOgcI/zoPAWs6Fwj/Oh8BTjonCP86LwGuOwYBMzsHCP87DwFrOxcBizsYB/87HwEMOycI/zsvAa48BgEzPAcI/zwPAWs8FwFOPBgG/zweAcM8Jwj/PC8Brg=="], "78": [39, "DwYBMw8HCP8PDwGLDx0BMw8eCP8PJgFrEAYBMxAHCf8QEAEZEB0BMxAeCP8QJgFrEQYBMxEHCf8REAGLER0BMxEeCP8RJgFrEgYBMxIHCv8SEQEZEh0BMxIeCP8SJgFrEwYBMxMHCv8TEQGLEx0BMxMeCP8TJgFrFAYBMxQHC/8UEgEZFB0BMxQeCP8UJgFrFQYBMxUHC/8VEgGLFR0BMxUeCP8VJgFrFgYBMxYHDP8WEwEZFh0BMxYeCP8WJgFrFwYBMxcHDP8XEwGLFx0BMxceCP8XJgFrGAYBMxgHDf8YFAEZGB0BMxgeCP8YJgFrGQYBMxkHDf8ZFAGLGR0BMxkeCP8ZJgFrGgYBMxoHDv8aFQEZGh0BMxoeCP8aJgFrGwYBMxsHDv8bFQGLGx0BMxseCP8bJgFrHAYBMxwHD/8cFgEZHB0BMxweCP8cJgFrHQYBMx0HD/8dFgGLHR0BMx0eCP8dJgFrHgYBMx4HEP8eFwEZHh0BMx4eCP8eJgFrHwYBMx8HEP8fFwGLHx0BMx8eCP8fJgFrIAYBMyAHEf8gGAEZIB0BMyAeCP8gJgFrIQYBMyEHCP8hDwF6IRAI/yEYAYshHQEzIR4I/yEmAWsiBgEzIgcI/yIPAmsiEQj/IhkBDCIdATMiHgj/IiYBayMGATMjBwj/Iw8BayMQAQwjEQj/IxkBayMdATMjHgj/IyYBayQGATMkBwj/JA8BayQRAWskEgj/JBoBDCQdATMkHgj/JCYBayUGATMlBwj/JQ8BayURAQwlEgj/JRoBayUdATMlHgj/JSYBayYGATMmBwj/Jg8BayYSAWsmEwj/JhsBDCYdATMmHgj/JiYBaycGATMnBwj/Jw8BaycSAQwnEwj/JxsBaycdATMnHgj/JyYBaygGATMoBwj/KA8BaygTAWsoFAj/KBwBDCgdATMoHgj/KCYBaykGATMpBwj/KQ8BaykTAQwpFAj/KRwBaykdATMpHgj/KSYBayoGATMqBwj/Kg8BayoUAWsqFQj/Kh0BQCoeCP8qJgFrKwYBMysHCP8rDwFrKxQBDCsVCP8rHQGuKx4I/ysmAWssBgEzLAcI/ywPAWssFQFrLBYQ/ywmAWstBgEzLQcI/y0PAWstFQEMLRYQ/y0mAWsuBgEzLgcI/y4PAWsuFgFrLhcP/y4mAWsvBgEzLwcI/y8PAWsvFgEMLxcP/y8mAWswBgEzMAcI/zAPAWswFwFrMBgO/zAmAWsxBgEzMQcI/zEPAWsxFwEMMRgO/zEmAWsyBgEzMgcI/zIPAWsyGAFrMhkN/zImAWszBgEzMwcI/zMPAWszGAEMMxkN/zMmAWs0BgEzNAcI/zQPAWs0GQF6NBoM/zQmAWs1BgEzNQcI/zUPAWs1GQEZNRoM/zUmAWs2BgEzNgcI/zYPAWs2GgGLNhsL/zYmAWs3BgEzNwcI/zcPAWs3GgEZNxsL/zcmAWs4BgEzOAcI/zgPAWs4GwGLOBwK/zgmAWs5BgEzOQcI/zkPAWs5GwEZORwK/zkmAWs6BgEzOgcI/zoPAWs6HAGLOh0J/zomAWs7BgEzOwcI/zsPAWs7HAEZOx0J/zsmAWs8BgEzPAcI/zwPAWs8HQGLPB4I/zwmAWs="], "79": [39, "DhABDA4RAU4OEgGLDhMBrg4UBP8OGAHaDhkBrg4aAWsOGwEmDw4BGQ8PAYsPEAz/DxwB2g8dAVwQDAEMEA0BehAOEP8QHgHaEB8BMxELAQwRDAHDEQ0T/xEgAVwSCgEMEgsBwxIMFf8SIQGLEwkBDBMKAcMTCxf/EyIBThQJAXoUChn/FCMBJhUIATMVCQv/FRQBwxUVA64VGAv/FSMBrhYIAa4WCQn/FhIBrhYTARkWGQFOFhoK/xYkATMXBwEmFwgJ/xcRAYsXGgEmFxsJ/xckAa4YBwF6GAgI/xgQAdoYEQEMGBsBThgcCf8YJQEZGQcB2hkICP8ZEAFOGRwB2hkdCP8ZJQFcGgYBJhoHCf8aEAEMGhwBXBodCP8aJQGuGwYBXBsHCP8bDwGcGxwBGRsdCf8cBgGLHAcI/xwPAWscHQn/HCYBJh0GAa4dBwj/HQ8BQB0dAa4dHgj/HSYBQB4GAdoeBwj/Hg8BMx4dAYseHgj/HiYBax8GCf8fDwEZHx0Bax8eCP8fJgFrIAYJ/yAdAWsgHgj/ICYBeiEGCf8hHQFrIR4I/yEmAa4iBgn/Ih0BayIeCP8iJgGuIwYJ/yMdAWsjHgj/IyYBriQGCf8kHQFrJB4I/yQmAa4lBgn/JR0BayUeCP8lJgGuJgYJ/yYdAWsmHgj/JiYBricGCf8nHQFrJx4I/ycmAa4oBgn/KB0BaygeCP8oJgGuKQYJ/ykdAWspHgj/KSYBrioGCf8qHQFrKh4I/yomAa4rBgn/Kx0BayseCP8rJgGcLAYJ/ywdAWssHgj/LCYBay0GCf8tDwEzLR0Bay0eCP8tJgFrLgYBri4HCP8uDwEzLh0Bri4eCP8uJgFcLwYBnC8HCP8vDwFrLx0B2i8eCP8vJgEzMAYBazAHCP8wDwGcMBwBDDAdCf8wJgEMMQYBMzEHCf8xHAFOMR0I/zElAdoyBwn/MhABTjIcAa4yHQj/MiUBejMHAYszCAj/MxAB2jMRAQwzGwEzMxwJ/zMlATM0BwEzNAgJ/zQRAYs0GgEMNBsJ/zQkAdo1CAHDNQkJ/zUSAa41EwEZNRkBTjUaCv81JAFcNggBMzYJC/82FAHDNhUBizYWAWs2FwGuNhgB2jYZCv82IwHaNwkBnDcKGf83IwFAOAkBDDgKAdo4Cxf/OCIBizkKASY5Cxb/OSEBizoLASY6DAHDOg0T/zogAYs7DAEMOw0BejsOEf87HwFcPA4BMzwPAYs8EA3/PB0BazweAQw9EAEMPREBTj0SAYs9EwGuPRQE/z0YAdo9GQGuPRoBej0bAUA="], "80": [36, "DwYBMw8HEf8PGAHaDxkBrg8aAWsPGwEmEAYBMxAHFf8QHAHaEB0BThEGATMRBxf/ER4BrhEfARkSBgEzEgcZ/xIgASYTBgEzEwca/xMhASYUBgEzFAcb/xQiAQwVBgEzFQcb/xUiAZwWBgEzFgcI/xYPAdoWEAZrFhYBehYXAa4WGAv/FiMBMxcGATMXBwj/Fw8BrhcYARkXGQHDFxoJ/xcjAYsYBgEzGAcI/xgPAa4YGQEMGBoBwxgbCf8YJAEMGQYBMxkHCP8ZDwGuGRoBMxkbCf8ZJAFOGgYBMxoHCP8aDwGuGhsB2hocCP8aJAF6GwYBMxsHCP8bDwGuGxsBehscCP8bJAGuHAYBMxwHCP8cDwGuHBsBXBwcCP8cJAHDHQYBMx0HCP8dDwGuHRsBMx0cCf8eBgEzHgcI/x4PAa4eGwEzHhwJ/x8GATMfBwj/Hw8Brh8bATMfHAn/IAYBMyAHCP8gDwGuIBsBayAcCP8gJAGuIQYBMyEHCP8hDwGuIRsBnCEcCP8hJAGcIgYBMyIHCP8iDwGuIhoBDCIbCf8iJAFrIwYBMyMHCP8jDwGuIxoBnCMbCf8jJAEmJAYBMyQHCP8kDwGuJBgBDCQZAYskGgn/JCMB2iUGATMlBwj/JQ8B2iUQB2slFwGuJRgL/yUjAVwmBgEzJgcb/yYiAdomIwEMJwYBMycHG/8nIgEzKAYBMygHGv8oIQFOKQYBMykHGf8pIAFOKgYBMyoHF/8qHgHaKh8BQCsGATMrBxX/KxwB2isdAWsrHgEMLAYBMywHEf8sGAHaLBkBriwaAWssGwFALQYBMy0HCP8tDwGuLgYBMy4HCP8uDwGuLwYBMy8HCP8vDwGuMAYBMzAHCP8wDwGuMQYBMzEHCP8xDwGuMgYBMzIHCP8yDwGuMwYBMzMHCP8zDwGuNAYBMzQHCP80DwGuNQYBMzUHCP81DwGuNgYBMzYHCP82DwGuNwYBMzcHCP83DwGuOAYBMzgHCP84DwGuOQYBMzkHCP85DwGuOgYBMzoHCP86DwGuOwYBMzsHCP87DwGuPAYBMzwHCP88DwGu"], "81": [39, "DhABDA4RAU4OEgGLDhMBrg4UBP8OGAHaDhkBrg4aAWsOGwEmDw4BJg8PAYsPEAz/DxwB2g8dAU4QDAEMEA0BehAOEP8QHgHaEB8BMxELARkRDAHDEQ0T/xEgAVwSCgEZEgsW/xIhAXoTCQEMEwoBwxMLF/8TIgFOFAkBixQKGf8UIwEmFQgBMxUJC/8VFAHDFRUDrhUYC/8VIwGuFggBrhYJCf8WEgGcFhMBGRYZAVwWGgr/FiQBMxcHATMXCAn/FxEBixcaASYXGwn/FyQBrhgHAYsYCAj/GBAB2hgbAVwYHAn/GCUBGRkHCf8ZEAFOGRwB2hkdCP8ZJQFcGgYBMxoHCf8aHAFcGh0I/xolAa4bBgFrGwcI/xsPAZwbHAEmGx0J/xwGAZwcBwj/HA8BaxwdCf8cJgEmHQYBwx0HCP8dDwEzHR0Brh0eCP8dJgEzHgYJ/x4PASYeHQGuHh4I/x4mAWsfBgn/Hx0Bax8eCP8fJgFrIAUBDCAGCf8gHQFrIB4I/yAmAWshBQEzIQYJ/yEdAWshHgj/ISYBayIFATMiBgn/Ih0BayIeCP8iJgGcIwUBMyMGCf8jHQFrIx4I/yMmAa4kBQEzJAYJ/yQdAWskHgj/JCYBriUFATMlBgn/JR0BayUeCP8lJgGuJgUBMyYGCf8mHQFrJh4I/yYmAa4nBQEzJwYJ/ycdAWsnHgj/JyYBrigFATMoBgn/KB0BaygeCP8oJgGuKQUBMykGCf8pHQFrKR4I/ykmAZwqBQEzKgYJ/yodAWsqHgj/KiYBaysFAQwrBgn/Kx0BayseCP8rJgFrLAYJ/ywdAWssHgj/LCYBay0GCf8tDwEmLR0Bri0eCP8tJgFrLgYBwy4HCP8uDwEzLh0Bri4eCP8uJgEzLwYBnC8HCP8vDwFrLx0J/y8mASYwBgFrMAcI/zAPAZwwHAEmMB0J/zEGATMxBwn/MRwBXDEdCP8xJQGuMgcJ/zIQAU4yHAHaMh0I/zIlAVwzBwGLMwgI/zMQAdozEQEMMxsBXDMcCf8zJQEZNAcBJjQICf80EQGLNBoBJjQbCf80JAGuNQgBrjUJCf81EgGuNRMBGTUZAU41Ggr/NSQBMzYIATM2CQv/NhQBwzYVAYs2FgFrNhcBrjYYC/82IwGuNwkBejcKGf83IwEmOAkBDDgKAcM4Cxf/OCIBXDkKARk5Cxb/OSEBizoLARk6DAHDOg0T/zogAdo7DAEMOw0BejsOE/87IQGcOyIBDDwOASY8DwGLPBAS/zwiAcM8IwEMPRABDD0RAU49EgGLPRMBrj0UBP89GAHaPRkK/z0jAdo9JAEmPhkBTj4aC/8+JQEzPxoBQD8bC/8/JgFOQBsBJkAcCv9AJgEmQRwBDEEdAcNBHgb/QSQBw0ElASZCHQEMQh4BrkIfBP9CIwHDQiQBDEMfAYtDIAL/QyIBnEMjAQxEIAFrRCEBiw=="], "82": [35, "DwYBMw8HEf8PGAGuDxkBiw8aAU4PGwEZEAYBMxAHFf8QHAGcEB0BMxEGATMRBxf/ER4BehEfAQwSBgEzEgcY/xIfAcMSIAEMEwYBMxMHGf8TIAHDEyEBDBQGATMUBxr/FCEBehUGATMVBxv/FSIBGRYGATMWBwn/FhAGaxYWAa4WFwv/FiIBixcGATMXBwn/FxcBDBcYAXoXGQr/GAYBMxgHCf8YGQGLGBoJ/xgjATMZBgEzGQcJ/xkZAQwZGgn/GSMBaxoGATMaBwn/GhoBrhobCP8aIwGLGwYBMxsHCf8bGgFrGxsI/xsjAa4cBgEzHAcJ/xwaAWscGwj/HCMBrh0GATMdBwn/HRoBax0bCP8dIwGuHgYBMx4HCf8eGgFrHhsI/x4jAa4fBgEzHwcJ/x8aAWsfGwj/HyMBeiAGATMgBwn/IBoBriAbCP8gIwFrIQYBMyEHCf8hGQEZIRoJ/yEjATMiBgEzIgcJ/yIZAZwiGgn/IwYBMyMHCf8jFwEMIxgBnCMZCf8jIgGLJAYBMyQHCf8kEAVrJBUBeiQWAa4kFwv/JCIBGSUGATMlBxr/JSEBeiYGATMmBxn/JiABwyYhAQwnBgEzJwcY/ycfAcMnIAEMKAYBMygHF/8oHgGuKB8BDCkGATMpBxb/KR0BayoGATMqBxb/Kh0BaysGATMrBxf/LAYBMywHCf8sFAFALBUJ/yweAU4tBgEzLQcJ/y0VAdotFgj/LR4Bwy4GATMuBwn/LhUBay4WCf8uHwEmLwYBMy8HCf8vFQEZLxYJ/y8fAYswBgEzMAcJ/zAWAZwwFwn/MCABDDEGATMxBwn/MRYBQDEXCf8xIAFrMgYBMzIHCf8yFwHaMhgI/zIgAdozBgEzMwcJ/zMXAWszGAn/MyEBTjQGATM0Bwn/NBcBDDQYCf80IQGuNQYBMzUHCf81GAGLNRkJ/zUiARk2BgEzNgcJ/zYYATM2GQn/NiIBizcGATM3Bwn/NxkB2jcaCf83IwEMOAYBMzgHCf84GQFcOBoJ/zgjAVw5BgEzOQcJ/zkZAQw5Ggn/OSMB2joGATM6Bwn/OhoBizobCf86JAFAOwYBMzsHCf87GgEzOxsJ/zskAZw8BgEzPAcJ/zwbAdo8HAn/PCUBGQ=="], "83": [35, "Dg4BDA4PAU4OEAGLDhEBrg4SBf8OFwGuDhgBeg4ZAUAPDAEZDw0Biw8ODP8PGgHaDxsBaxALAXoQDBD/EBwB2hAdASYRCQEMEQoBwxELE/8RHgFOEggBDBIJAcMSChX/Eh8BThMIAZwTCRf/EyABJhQHAUAUCBj/FCABrhUHAdoVCAr/FRIBnBUTAmsVFQF6FRYB2hUXCv8VIQFOFgYBQBYHCf8WEAHDFhEBGRYXAVwWGAn/FiEBrhcGAXoXBwn/FxABDBcYAWsXGQn/FyIBGRgGAa4YBwj/GA8BehgYAQwYGQn/GCIBThkGCf8ZDwEzGRkBnBkaCP8ZIgFrGgYJ/xoPATMaGQFrGhoI/xoiAZwbBgn/Gw8BMxsZAWsbGgj/GyIBrhwGCf8cDwFOHQYBrh0HCf8dEAEMHgYBeh4HCf8eEAHDHhEBJh8GATMfBwv/HxIBayAHAcMgCAv/IBMB2iAUAVwgFQEMIQcBMyEIDv8hFgF6IRcBGSIIAXoiCQ//IhgBnCIZATMjCQGLIwoQ/yMaAYsjGwEZJAoBeiQLEf8kHAFcJQsBQCUMEf8lHQGcJR4BDCYMAQwmDQGLJg4Q/yYeAcMmHwEMJw4BJicPAa4nEA//Jx8BwycgAQwoEAEZKBEBiygSDv8oIAF6KRIBGSkTAXopFA3/KSEBMyoUAQwqFQFrKhYL/yohAa4rFgEZKxcBwysYCv8rIgEmLBgBiywZCf8sIgFrLRgBDC0ZAdotGgj/LSIBri4ZAU4uGgn/LwUBri8GCP8vDgFrLxkBMy8aCf8wBQGcMAYI/zAOAWswGgn/MQUBazEGCP8xDgGcMRoJ/zIFAVwyBgj/Mg4B2jIZASYyGgn/MwUBJjMGCf8zDwEzMxkBTjMaCP8zIgHaNAYJ/zQPAcM0EAEMNBkBrjQaCP80IgGcNQYBejUHCf81EAHDNREBGTUYAYs1GQn/NSIBTjYGARk2Bwv/NhIBwzYTA2s2FgF6NhcB2jYYCv82IgEMNwcBejcIGf83IQFrOAcBDDgIAcM4CRf/OCAB2jghAQw5CAEZOQkX/zkgASY6CQEZOgoBwzoLFP86HwEmOwoBDDsLAXo7DBH/Ox0BrjseARk8DAEZPA0BizwODf88GwGuPBwBMz0PAUA9EAF6PREBrj0SAdo9EwT/PRcBrj0YAZw9GQFcPRoBGQ=="], "84": [35, "DwQBaw8FH/8PJAEzEAQBaxAFH/8QJAEzEQQBaxEFH/8RJAEzEgQBaxIFH/8SJAEzEwQBaxMFH/8TJAEzFAQBaxQFH/8UJAEzFQQBaxUFH/8VJAEzFgQBMxYFCmsWDwGLFhAI/xYYAdoWGQtrFiQBGRcPATMXEAj/FxgBrhgPATMYEAj/GBgBrhkPATMZEAj/GRgBrhoPATMaEAj/GhgBrhsPATMbEAj/GxgBrhwPATMcEAj/HBgBrh0PATMdEAj/HRgBrh4PATMeEAj/HhgBrh8PATMfEAj/HxgBriAPATMgEAj/IBgBriEPATMhEAj/IRgBriIPATMiEAj/IhgBriMPATMjEAj/IxgBriQPATMkEAj/JBgBriUPATMlEAj/JRgBriYPATMmEAj/JhgBricPATMnEAj/JxgBrigPATMoEAj/KBgBrikPATMpEAj/KRgBrioPATMqEAj/KhgBrisPATMrEAj/KxgBriwPATMsEAj/LBgBri0PATMtEAj/LRgBri4PATMuEAj/LhgBri8PATMvEAj/LxgBrjAPATMwEAj/MBgBrjEPATMxEAj/MRgBrjIPATMyEAj/MhgBrjMPATMzEAj/MxgBrjQPATM0EAj/NBgBrjUPATM1EAj/NRgBrjYPATM2EAj/NhgBrjcPATM3EAj/NxgBrjgPATM4EAj/OBgBrjkPATM5EAj/ORgBrjoPATM6EAj/OhgBrjsPATM7EAj/OxgBrjwPATM8EAj/PBgBrg=="], "85": [37, "DwYBrg8HCP8PDwFrDxsJ/w8kATMQBgGuEAcI/xAPAWsQGwn/ECQBMxEGAa4RBwj/EQ8BaxEbCf8RJAEzEgYBrhIHCP8SDwFrEhsJ/xIkATMTBgGuEwcI/xMPAWsTGwn/EyQBMxQGAa4UBwj/FA8BaxQbCf8UJAEzFQYBrhUHCP8VDwFrFRsJ/xUkATMWBgGuFgcI/xYPAWsWGwn/FiQBMxcGAa4XBwj/Fw8BaxcbCf8XJAEzGAYBrhgHCP8YDwFrGBsJ/xgkATMZBgGuGQcI/xkPAWsZGwn/GSQBMxoGAa4aBwj/Gg8BaxobCf8aJAEzGwYBrhsHCP8bDwFrGxsJ/xskATMcBgGuHAcI/xwPAWscGwn/HCQBMx0GAa4dBwj/HQ8Bax0bCf8dJAEzHgYBrh4HCP8eDwFrHhsJ/x4kATMfBgGuHwcI/x8PAWsfGwn/HyQBMyAGAa4gBwj/IA8BayAbCf8gJAEzIQYBriEHCP8hDwFrIRsJ/yEkATMiBgGuIgcI/yIPAWsiGwn/IiQBMyMGAa4jBwj/Iw8BayMbCf8jJAEzJAYBriQHCP8kDwFrJBsJ/yQkATMlBgGuJQcI/yUPAWslGwn/JSQBMyYGAa4mBwj/Jg8BayYbCf8mJAEzJwYBricHCP8nDwFrJxsJ/yckATMoBgGuKAcI/ygPAWsoGwn/KCQBMykGAa4pBwj/KQ8BaykbCf8pJAEzKgYBrioHCP8qDwFrKhsJ/yokATMrBgGuKwcI/ysPAWsrGwn/KyQBMywGAa4sBwj/LA8BaywbCf8sJAEzLQYBri0HCP8tDwFrLRsJ/y0kATMuBgGuLgcI/y4PAWsuGwn/LiQBMy8GAa4vBwj/Lw8Bay8bCf8vJAEzMAYBejAHCP8wDwFrMBsJ/zAkATMxBgFrMQcI/zEPAYsxGwn/MSQBGTIGAVwyBwj/Mg8BwzIaASYyGwn/MwYBMzMHCf8zEAEZMxoBazMbCP8zIwHDNAcJ/zQQAYs0GQEMNBoJ/zQjAXo1BwGcNQgJ/zURAWs1EgEMNRgBGTUZAcM1Ggn/NSMBMzYHATM2CAv/NhMBrjYUAXo2FQFrNhYBizYXAcM2GAr/NiIB2jcIAa43CRn/NyIBTjgIASY4CRj/OCEBrjkJAU45Chb/OSABwzkhAQw6CgFOOgsU/zofAcM6IAEmOwsBMzsMAdo7DRH/Ox4BnDsfAQw8DAEMPA0BXDwOAdo8Dw3/PBwBnDwdATM9DwEmPRABXD0RAZw9EgGuPRMF/z0YAa49GQF6PRoBTj0bAQw="], "86": [37, "DwMBJg8ECf8PDQF6Dx0Biw8eCf8PJwEmEAQB2hAFCP8QDQHDEB0B2hAeCf8RBAGLEQUJ/xEOAQwRHAEZER0J/xEmAYsSBAFAEgUJ/xIOAUASHAFOEh0J/xImAU4TBAEMEwUJ/xMOAXoTHAGLEx0J/xMmAQwUBQGuFAYI/xQOAa4UHAHDFB0I/xQlAa4VBQFcFQYJ/xUbAQwVHAn/FSUBXBYFASYWBgn/Fg8BMxYbAUAWHAn/FiUBJhcGAdoXBwj/Fw8BaxcbAXoXHAj/FyQB2hgGAYsYBwj/GA8BrhgbAcMYHAj/GCQBixkGAUAZBwn/GRsJ/xkkAUAaBgEMGgcJ/xoQASYaGgEzGhsJ/xokAQwbBwGuGwgI/xsQAVwbGgFrGxsI/xsjAa4cBwFcHAgI/xwQAZwcGgGuHBsI/xwjAVwdBwEmHQgJ/x0aCf8dIwEmHggB2h4JCP8eEQEZHhkBMx4aCP8eIgHaHwgBix8JCP8fEQFOHxkBax8aCP8fIgGLIAgBQCAJCP8gEQGLIBkBnCAaCP8gIgFAIQgBDCEJCP8hEQHaIRkJ/yEiAQwiCQGuIgoI/yISARkiGAEmIhkI/yIhAa4jCQFcIwoI/yMSAUAjGAFcIxkI/yMhAVwkCQEmJAoI/yQSAXokGAGcJBkI/yQhASYlCgHaJQsH/yUSAcMlGAHaJRkH/yUgAdomCgGLJgsI/yYTAQwmFwEZJhgI/yYgAYsnCgFAJwsI/ycTAUAnFwFOJxgI/ycgAUAoCgEMKAsI/ygTAWsoFwGLKBgI/yggAQwpCwHDKQwH/ykTAa4pFwHaKRgH/ykfAa4qCwFrKgwI/yoWAQwqFwj/Kh8BXCsLASYrDAj/KxQBMysWAUArFwj/Kx8BJiwMCP8sFAFrLBYBeiwXB/8sHgHaLQwBiy0NB/8tFAGuLRYBwy0XB/8tHgGLLgwBTi4NCP8uFQEMLhYI/y4eAUAvDAEMLw0I/y8VAVwvFgj/Lx4BDDANAcMwDg//MB0BrjENAWsxDg//MR0BXDINASYyDg//Mh0BJjMODv8zHAHaNA4BizQPDf80HAGLNQ4BTjUPDf81HAFANg4BDDYPDf82HAEMNw8BwzcQC/83GwGuOA8BazgQC/84GwFcOQ8BJjkQC/85GwEZOhAK/zoaAdo7EAGLOxEJ/zsaAXo8EAFOPBEJ/zwaAUA="], "87": [48, "DwQBaw8FCP8PDQFrDxcBww8YB/8PKAFrDykI/w8xAWsQBAEzEAUI/xANAa4QFwj/EB8BGRAoAXoQKQj/EDEBThEEARkRBQj/EQ0BwxEWATMRFwj/ER8BQBEoAa4RKQj/ETEBJhIFCf8SFgFcEhcI/xIfAWsSKAn/EwUBrhMGCP8TDgEZExYBehMXCP8THwGcEygI/xMwAcMUBQF6FAYI/xQOATMUFgGuFBcI/xQfAdoUJwEzFCgI/xQwAZwVBQFcFQYI/xUOAWsVFgr/FSABDBUnAUAVKAj/FTABaxYFATMWBgj/Fg4BehYVARkWFgr/FiABMxYnAWsWKAj/FjABMxcGCP8XDgGuFxUBQBcWCv8XIAFcFycBnBcoCP8XMAEZGAYB2hgHB/8YDgHaGBUBaxgWCv8YIAGLGCcBrhgoCP8ZBgGuGQcI/xkVAa4ZFgr/GSABrhknCP8ZLwGuGgYBaxoHCP8aDwEzGhUB2hoWC/8aJgEMGicI/xovAXobBgFAGwcI/xsPAUAbFAEMGxUM/xshASYbJgEzGycI/xsvAVwcBgEmHAcI/xwPAWscFAEzHBUM/xwhAU4cJgFcHCcI/xwvATMdBwj/HQ8Bix0UAWsdFQz/HSEBax0mAWsdJwj/HS8BDB4HAcMeCAf/Hg8Brh4UAYseFQz/HiEBrh4mAa4eJwj/HwcBix8ICP8fFAHDHxUN/x8mAcMfJwf/Hy4BriAHAWsgCAj/IBABDCAUDv8gIgEZICYI/yAuAWshBwEzIQgI/yEQATMhEwEmIRQO/yEiATMhJQEmISYI/yEuAU4iBwEZIggI/yIQAU4iEwFOIhQG/yIaAdoiGwGuIhwG/yIiAWsiJQEzIiYI/yIuATMjCAj/IxABayMTAXojFAb/IxoBnCMbAXojHAb/IyIBnCMlAWsjJgj/JAgBriQJB/8kEAGuJBMBriQUBv8kGgFrJBsBTiQcBv8kIgHaJCUBeiQmB/8kLQHDJQgBeiUJB/8lEAHDJRMH/yUaATMlGwEmJRwH/yUlAa4lJgf/JS0BnCYIAU4mCQj/JhIBGSYTB/8mGgEMJhwH/yYjATMmJQHaJiYH/yYtAWsnCAEzJwkI/ycRARknEgFAJxMG/ycZAdonHAHDJx0G/ycjAVwnJQj/Jy0BQCgJCP8oEQEzKBIBaygTBv8oGQGcKBwBiygdBv8oIwGLKCQBMyglCP8oLQEZKQkB2ikKB/8pEQFrKRIBnCkTBv8pGQFrKRwBXCkdBv8pIwGuKSQBQCklCP8qCQGcKgoH/yoRAXoqEgHaKhMG/yoZAUAqHAEzKh0H/yokAWsqJQf/KiwBrisJAWsrCgf/KxEBwysSB/8rGQEZKx0H/yskAcMrJQf/KywBiywJAUAsCg//LB0BwyweDv8sLAFcLQkBJi0KDv8tGAGuLR0Biy0eDv8tLAEzLgoO/y4YAWsuHQFcLh4O/y4sAQwvCgGuLwsN/y8YAUAvHQEzLx4O/zAKAYswCw3/MBgBGTAdAQwwHg3/MCsBrjEKAWsxCw3/MR4B2jEfDP8xKwFrMgoBMzILDP8yFwGuMh4BnDIfDP8yKwFOMwoBDDMLDP8zFwFrMx4BazMfDP8zKwEzNAsM/zQXAUA0HgEzNB8M/zULAa41DAv/NRcBJjUeAQw1Hwv/NSoBwzYLAXo2DAv/Nh8B2jYgCv82KgGcNwsBTjcMCv83FgGuNx8BnDcgCv83KgFrOAsBMzgMCv84FgF6OB8BazggCv84KgFAOQwK/zkWAU45HwFAOSAK/zkqASY6DAHDOg0J/zoWASY6HwEZOiAK/zsMAZw7DQn/OyAJ/zspAa48DAFrPA0I/zwVAa48IAGuPCEI/zwpAYs="], "88": [36, "DwQBaw8FCv8PGwGuDxwJ/w8lATMQBAEMEAUK/xAPAU4QGgEZEBsJ/xAkAcMRBQFrEQYJ/xEPAcMRGgF6ERsJ/xEkAU4SBQEMEgYK/xIQATMSGgn/EiMB2hMGAWsTBwn/ExABixMZAU4TGgn/EyMBThQGAQwUBwr/FBEBGRQZAcMUGgj/FCIB2hUHAWsVCAn/FREBaxUYASYVGQn/FSIBThYHAQwWCAn/FhEB2hYYAYsWGQj/FiEB2hcIAWsXCQn/FxIBThcXAQwXGAn/FyEBXBgIAQwYCQn/GBIBrhgXAU4YGAn/GCEBDBkJAWsZCgn/GRMBJhkXAcMZGAj/GSABaxoJAQwaCgn/GhMBixoWASYaFwn/GiABDBsKAYsbCwn/GxQBDBsWAYsbFwj/Gx8BaxwKARkcCwn/HBQBXBwVAQwcFgn/HB8BDB0LAYsdDAj/HRQB2h0VAU4dFgj/HR4Bax4LARkeDBL/Hh4BGR8MAYsfDRD/Hx0BiyAMARkgDRD/IB0BGSENAYshDg7/IRwBiyINARkiDg7/IhwBGSMOAYsjDwz/IxsBiyQOARkkDwz/JBsBGSUPAZwlEAr/JRoBriYOAQwmDwv/JhoB2icOAWsnDwz/JxsBTigNAQwoDg3/KBsB2ikNAWspDg7/KRwBTioMAQwqDQ//KhwB2isMAWsrDRD/Kx0BTiwLAQwsDBH/LB0Bri0LAVwtDAj/LRQBwy0VCf8tHgEzLgsB2i4MCP8uFAFALhUBri4WCP8uHgGuLwoBTi8LCP8vEwHaLxUBQC8WCf8vHwEzMAoB2jALCP8wEwFcMBYB2jAXCP8wHwGuMQkBTjEKCf8xEwEMMRYBazEXCf8xIAEzMgkB2jIKCP8yEgGLMhYBGTIXCf8yIAGcMwgBTjMJCf8zEgEzMxcBizMYCf8zIQEZNAgB2jQJCP80EQHDNBcBMzQYCf80IQGLNQcBTjUICf81EQFONRgB2jUZCf81IgEZNgcBwzYICf82EQEMNhgBXDYZCf82IgGLNwYBMzcHCf83EAGLNxgBDDcZCv83IwEZOAYBrjgHCf84EAEZOBkBizgaCf84IwGLOQUBMzkGCf85DwGuORkBJjkaCv85JAEMOgUBrjoGCf86DwFOOhoBwzobCf86JAFrOwQBMzsFCv87GgFOOxsK/zslAQw8BAGuPAUJ/zwOAWs8Gwr/PCUBaw=="], "89": [35, "DwMBQA8ECf8PDQGLDxsB2g8cCf8PJQEMEAQB2hAFCf8QGgEmEBsJ/xAkAYsRBAFcEQUJ/xEOAUARGgF6ERsJ/xEkARkSBAEMEgUJ/xIOAYsSGgHaEhsI/xIjAa4TBQGLEwYJ/xMZASYTGgn/EyMBThQFASYUBgn/FA8BQBQZAXoUGgj/FCIB2hUGAa4VBwj/FQ8BixUZAdoVGgj/FSIBaxYGAU4WBwn/FhgBJhYZCf8WIgEZFwcJ/xcQAUAXGAF6FxkI/xchAYsYBwFrGAgI/xgQAYsYGAHaGBkI/xghATMZBwEZGQgJ/xkXASYZGAj/GSAB2hoIAZwaCQj/GhEBQBoXAXoaGAj/GiABThsIATMbCQj/GxEBixsXAdobGAj/GyABDBwJAdocCgj/HBYBJhwXCP8cHwF6HQkBXB0KCP8dEgFAHRYBeh0XCP8dHwEZHgkBDB4KCP8eEgGLHhYB2h4XB/8eHgGuHwoBix8LCP8fFQEmHxYI/x8eAUAgCgEmIAsI/yATAUAgFQF6IBYH/yAdAdohCwGuIQwH/yETAYshFQHaIRYH/yEdAWsiCwFOIgwI/yIUASYiFQj/Ih0BDCMMAdojDQf/IxQBwyMVB/8jHAGLJAwBayQND/8kHAEzJQwBGSUNDv8lGwHDJg0BiyYODf8mGwFOJw0BMycODf8nGwEMKA4B2igPC/8oGgF6KQ4BTikPC/8pGgEZKg4BDCoPCv8qGQGcKw8BiysQCf8rGQFALA8BMywQCf8tDwEzLRAJ/y4PATMuEAn/Lw8BMy8QCf8wDwEzMBAJ/zEPATMxEAn/Mg8BMzIQCf8zDwEzMxAJ/zQPATM0EAn/NQ8BMzUQCf82DwEzNhAJ/zcPATM3EAn/OA8BMzgQCf85DwEzORAJ/zoPATM6EAn/Ow8BMzsQCf88DwEzPBAJ/w=="], "90": [34, "DwUBrg8GHP8PIgFrEAUBrhAGHP8QIgFrEQUBrhEGHP8RIgFrEgUBrhIGHP8SIgFrEwUBrhMGHP8TIgFrFAUBrhQGHP8UIgFcFQUBrhUGG/8VIQHaFSIBDBYFAU4WBhJrFhgJ/xYhAU4XFwFOFxgI/xcgAa4YFgEMGBcJ/xggATMZFgFrGRcI/xkfAZwaFQEZGhYJ/xofARkbFQGcGxYI/xseAXocFAEzHBUJ/xweAQwdFAGuHRUI/x0dAVweEwFOHhQI/x4cAdofEgEMHxMB2h8UCP8fHAFAIBIBayATCP8gGwGuIREBGSESCf8hGwEzIhEBiyISCP8iGgGLIxABMyMRCf8jGgEZJBABriQRCP8kGQFrJQ8BTiUQCf8lGQEMJg4BDCYPAdomEAj/JhgBTicOAWsnDwj/JxcB2igNARkoDgn/KBcBMykNAYspDgj/KRYBrioMASYqDQn/KhYBGSsMAa4rDQj/KxUBiywLAUAsDAn/LBUBDC0LAdotDAj/LRQBay4KAWsuCwj/LhMB2i4UAQwvCQEMLwoJ/y8TAU4wCQGLMAoI/zASAcMxCAEmMQkJ/zESATMyCAGuMgkI/zIRAZwzBwFAMwgJ/zMRARk0BwHaNAgI/zQQAXo1BgFcNQcJ/zUQAXo1ERJrNgUBDDYGHf83BQFcNwYd/zgFAWs4Bh3/OQUBazkGHf86BQFrOgYd/zsFAWs7Bh3/PAUBazwGHf8="], "91": [17, "CAYBawgHC/8IEgFrCQYBawkHC/8JEgFrCgYBawoHC/8KEgFrCwYBawsHC/8LEgFrDAYBawwHC/8MEgFrDQYBaw0HC/8NEgFrDgYBaw4HC/8OEgFrDwYBaw8HCP8PDwEzEAYBaxAHCP8QDwEzEQYBaxEHCP8RDwEzEgYBaxIHCP8SDwEzEwYBaxMHCP8TDwEzFAYBaxQHCP8UDwEzFQYBaxUHCP8VDwEzFgYBaxYHCP8WDwEzFwYBaxcHCP8XDwEzGAYBaxgHCP8YDwEzGQYBaxkHCP8ZDwEzGgYBaxoHCP8aDwEzGwYBaxsHCP8bDwEzHAYBaxwHCP8cDwEzHQYBax0HCP8dDwEzHgYBax4HCP8eDwEzHwYBax8HCP8fDwEzIAYBayAHCP8gDwEzIQYBayEHCP8hDwEzIgYBayIHCP8iDwEzIwYBayMHCP8jDwEzJAYBayQHCP8kDwEzJQYBayUHCP8lDwEzJgYBayYHCP8mDwEzJwYBaycHCP8nDwEzKAYBaygHCP8oDwEzKQYBaykHCP8pDwEzKgYBayoHCP8qDwEzKwYBaysHCP8rDwEzLAYBaywHCP8sDwEzLQYBay0HCP8tDwEzLgYBay4HCP8uDwEzLwYBay8HCP8vDwEzMAYBazAHCP8wDwEzMQYBazEHCP8xDwEzMgYBazIHCP8yDwEzMwYBazMHCP8zDwEzNAYBazQHCP80DwEzNQYBazUHCP81DwEzNgYBazYHCP82DwEzNwYBazcHCP83DwEzOAYBazgHCP84DwEzOQYBazkHCP85DwEzOgYBazoHCP86DwEzOwYBazsHCP87DwEzPAYBazwHCP88DwEzPQYBaz0HCP89DwEzPgYBaz4HCP8+DwEzPwYBaz8HCP8/DwEzQAYBa0AHCP9ADwEzQQYBa0EHC/9BEgFrQgYBa0IHC/9CEgFrQwYBa0MHC/9DEgFrRAYBa0QHC/9EEgFrRQYBa0UHC/9FEgFrRgYBa0YHC/9GEgFrRwYBa0cHC/9HEgFr"], "92": [24, "DwMBaw8ECP8PDAFcEAMBJhAECP8QDAHDEQQB2hEFCP8RDQEMEgQBehIFCP8SDQFOEwQBJhMFCP8TDQGcFAUB2hQGCP8UDgEMFQUBehUGCP8VDgFOFgUBQBYGCP8WDgGcFwYJ/xgGAYsYBwj/GA8BQBkGAUAZBwj/GQ8BixoHCf8bBwGcGwgI/xsQAUAcBwFOHAgI/xwQAXodBwEMHQgI/x0QAdoeCAGcHgkI/x4RASYfCAFOHwkI/x8RAXogCAEMIAkI/yARAdohCQHDIQoI/yESASYiCQFcIgoI/yISAWsjCQEZIwoI/yMSAcMkCgHDJAsI/yQTARklCgFcJQsI/yUTAVwmCgEmJgsI/yYTAcMnCwHaJwwI/ycUARkoCwF6KAwI/ygUAU4pCwEmKQwI/ykUAZwqDAHaKg0I/yoVAQwrDAF6Kw0I/ysVAU4sDAEzLA0I/ywVAZwtDQn/Lg0Biy4OCP8uFgFALw0BQC8OCP8vFgGLMA4J/zEOAYsxDwj/MRcBQDIOAU4yDwj/MhcBizMOAQwzDwn/NA8BnDQQCP80GAEmNQ8BTjUQCP81GAF6Ng8BDDYQCP82GAHaNxABrjcRCP83GQEmOBABXDgRCP84GQF6ORABGTkRCP85GQHDOhEBwzoSCP86GgEZOxEBXDsSCP87GgFcPBEBGTwSCP88GgHDPRIBwz0TCP89GwEZPhIBej4TCP8+GwFcPxIBJj8TCP8/GwGcQBMB2kAUCP9AHAEM"], "93": [17, "CAQM/wgQATMJBAz/CRABMwoEDP8KEAEzCwQM/wsQATMMBAz/DBABMw0EDP8NEAEzDgQM/w4QATMPBwFrDwgI/w8QATMQBwFrEAgI/xAQATMRBwFrEQgI/xEQATMSBwFrEggI/xIQATMTBwFrEwgI/xMQATMUBwFrFAgI/xQQATMVBwFrFQgI/xUQATMWBwFrFggI/xYQATMXBwFrFwgI/xcQATMYBwFrGAgI/xgQATMZBwFrGQgI/xkQATMaBwFrGggI/xoQATMbBwFrGwgI/xsQATMcBwFrHAgI/xwQATMdBwFrHQgI/x0QATMeBwFrHggI/x4QATMfBwFrHwgI/x8QATMgBwFrIAgI/yAQATMhBwFrIQgI/yEQATMiBwFrIggI/yIQATMjBwFrIwgI/yMQATMkBwFrJAgI/yQQATMlBwFrJQgI/yUQATMmBwFrJggI/yYQATMnBwFrJwgI/ycQATMoBwFrKAgI/ygQATMpBwFrKQgI/ykQATMqBwFrKggI/yoQATMrBwFrKwgI/ysQATMsBwFrLAgI/ywQATMtBwFrLQgI/y0QATMuBwFrLggI/y4QATMvBwFrLwgI/y8QATMwBwFrMAgI/zAQATMxBwFrMQgI/zEQATMyBwFrMggI/zIQATMzBwFrMwgI/zMQATM0BwFrNAgI/zQQATM1BwFrNQgI/zUQATM2BwFrNggI/zYQATM3BwFrNwgI/zcQATM4BwFrOAgI/zgQATM5BwFrOQgI/zkQATM6BwFrOggI/zoQATM7BwFrOwgI/zsQATM8BwFrPAgI/zwQATM9BwFrPQgI/z0QATM+BwFrPggI/z4QATM/BwFrPwgI/z8QATNABwFrQAgI/0AQATNBBAz/QRABM0IEDP9CEAEzQwQM/0MQATNEBAz/RBABM0UEDP9FEAEzRgQM/0YQATNHBAz/RxABMw=="], "94": [25, "DwwBww8NBv8QCwEZEAwH/xATAUARCwFcEQwH/xETAYsSCwHDEgwI/xMKARkTCwn/ExQBQBQKAVwUCwn/FBQBixUKAcMVCwr/FgkBGRYKC/8WFQFAFwkBXBcKC/8XFQGLGAkB2hgKBf8YDwFcGBAG/xkIASYZCQb/GQ8BDBkQAdoZEQX/GRYBQBoIAXoaCQX/Gg4BrhoQAXoaEQX/GhYBixsIAdobCQX/Gw4BXBsQAUAbEQb/HAcBJhwIBv8cDgEmHBEG/xwXAUAdBwF6HQgF/x0NAdodEQGcHRIF/x0XAYseBwHaHggF/x4NAYseEQFcHhIG/x8GASYfBwb/Hw0BQB8RARkfEgb/HxgBQCAGAXogBwb/IA0BDCASAdogEwX/IBgBnCEGAdohBwX/IQwBriESAXohEwb/IRkBDCIFASYiBgb/IgwBXCISAUAiEwb/IhkBTiMFAYsjBgb/IwwBJiMTBv8jGQGcJAUG/yQLAdokEwGcJBQG/yQaAQwlBAFAJQUG/yULAYslEwFcJRQG/yUaAU4="], "95": [26, "PQMBMz0EGP8+AwEzPgQY/z8DATM/BBj/QAMBM0AEGP9BAwEzQQQY/0IDATNCBBj/QwMBM0MEGP8="], "96": [21, "DQQBDA0FAcMNBgj/DQ4Bww4FASYOBgn/Dg8BXA8GASYPBwn/DxABDBAHAU4QCAj/EBABnBEIAVwRCQj/EREBMxIJAYsSCgf/EhEB2hISAQwTCgGuEwsH/xMSAWsUCgEMFAsBwxQMB/8UEwEZFQsBGRUMB/8VEwGuFgwBJhYNB/8WFAFO"], "97": [30, "Gg0BQBoOAXoaDwGuGhAE/xoUAdoaFQGuGhYBXBoXARkbCwFOGwwB2hsNC/8bGAGuGxkBJhwJARkcCgHDHAsP/xwaAVwdCAEmHQkS/x0bAVweBwEMHggU/x4cATMfBwGcHwgU/x8cAa4gBgEmIAcK/yARAtogEwr/IB0BJiEGAYshBwj/IQ8BwyEQARkhEwEZIRQBwyEVCP8hHQFrIgYB2iIHCP8iDwEZIhQBMyIVCP8iHQGuIwYI/yMOAcMjFQj/Ix0B2iQGCK4kDgF6JBUBwyQWCP8lFQGuJRYI/yYVAa4mFgj/JxUBricWCP8oDAEZKA0BTigOAYsoDwGuKBAO/ykKATMpCwGcKQwS/yoJAXoqChT/KwgBwysJFf8sBwGLLAgW/y0GATMtBwn/LRAB2i0RAVwtEgMzLRUBwy0WCP8uBgGuLgcI/y4PAYsuEAEMLhUBri4WCP8vBQEZLwYI/y8OAdovDwEMLxUBri8WCP8wBQFOMAYI/zAOAVwwFQGuMBYI/zEFAWsxBgj/MQ4BMzEVAa4xFgj/MgUBnDIGCP8yDgEMMhUBrjIWCP8zBQGuMwYI/zMOAQwzFQGuMxYI/zQFAa40Bgj/NA4BMzQVAa40Fgj/NQUBazUGCP81DgF6NRQBTjUVCf82BQFONgYJ/zYPAVw2EgEZNhMBazYUCv83BQEZNwYY/zgGAZw4Bxf/OB4BJjkGARk5Bxf/OR4BMzoHAVw6CBb/Oh4BazsIAWs7CQv/OxQBwzsVASY7Fgj/Ox4BwzwJAUA8CgHaPAsI/zwTAa48FAEMPBYB2jwXCP88HwEZPQsBTj0MAZw9DQHaPQ4D/z0RAZw9EgFO"], "98": [32, "DQYBrg0HCP8OBgGuDgcI/w8GAa4PBwj/EAYBrhAHCP8RBgGuEQcI/xIGAa4SBwj/EwYBrhMHCP8UBgGuFAcI/xUGAa4VBwj/FgYBrhYHCP8XBgGuFwcI/xgGAa4YBwj/GQYBrhkHCP8aBgGuGgcI/xoSAU4aEwGuGhQD/xoXAdoaGAGcGhkBThoaAQwbBgGuGwcI/xsQASYbEQHaGxIJ/xsbAUAcBgGuHAcI/xwPASYcEAz/HBwBeh0GAa4dBxb/HR0BTh4GAa4eBxf/Hh4BGR8GAa4fBxf/Hx4BiyAGAa4gBxj/IB8BDCEGAa4hBwr/IREBeiESAUAhEwEzIRQBayEVAdohFgn/IR8BTiIGAa4iBwn/IhABJiIVAQwiFgGuIhcI/yIfAZwjBgGuIwcI/yMPATMjFgEZIxcJ/yQGAa4kBwj/JBcBriQYCP8kIAEMJQYBriUHCP8lFwFrJRgI/yUgATMmBgGuJgcI/yYXAUAmGAj/JiABQCcGAa4nBwj/JxcBMycYCP8nIAFrKAYBrigHCP8oFwEzKBgI/yggAWspBgGuKQcI/ykXATMpGAj/KSABayoGAa4qBwj/KhcBMyoYCP8qIAFrKwYBrisHCP8rFwEzKxgI/ysgAWssBgGuLAcI/ywXATMsGAj/LCABay0GAa4tBwj/LRcBMy0YCP8tIAFrLgYBri4HCP8uFwEzLhgI/y4gAWsvBgGuLwcI/y8XATMvGAj/LyABazAGAa4wBwj/MBcBMzAYCP8wIAFrMQYBrjEHCP8xFwEzMRgI/zEgAU4yBgGuMgcI/zIXAWsyGAj/MiABMzMGAa4zBwj/MxcBnDMYCP8zIAEZNAYBrjQHCP80DwEmNBYBDDQXCf81BgGuNQcI/zUPAcM1EAEMNRYBizUXCP81HwGcNgYBrjYHCv82EQF6NhIBQDYTATM2FAFcNhUBwzYWCf82HwFONwYBrjcHGP83HwEMOAYBrjgHF/84HgGLOQYBrjkHF/85HgEZOgYBrjoHB/86DgF6Og8B2joQDf86HQFcOwYBrjsHB/87DgFrOw8BJjsQDP87HAGLPAYBrjwHB/88DgFrPBABJjwRAcM8Egn/PBsBQD0SAU49EwGuPRQD/z0XAdo9GAGcPRkBTj0aAQw="], "99": [29, "Gg0BJhoOAWsaDwGuGhAB2hoRBP8aFQGuGhYBaxoXASYbCwEzGwwBrhsNC/8bGAGuGxkBJhwKAXocCw//HBoBTh0JAYsdChH/HRsBXB4IAXoeCRP/HhwBQB8HATMfCBT/HxwB2h8dAQwgBwGuIAgV/yAdAVwhBgEzIQcJ/yEQAZwhEQFOIRIBMyETAU4hFAHDIRUI/yEdAdoiBgGLIgcI/yIPAVwiFQGuIhYI/yIeARkjBgj/Iw4B2iMVARkjFgj/Ix4BTiQFASYkBgj/JA4BayQWAcMkFwf/JB4BayUFAU4lBgj/JQ4BMyUWAZwlFwf/JR4BeiYFAWsmBgj/Jg4BJiYWAWsmFwf/Jh4BricFAYsnBgj/KAUBrigGCP8pBQGuKQYI/yoFAa4qBgj/KwUBrisGCP8sBQGuLAYI/y0FAa4tBgj/LgUBri4GCP8vBQGuLwYI/zAFAYswBgj/MQUBazEGCP8xDgEZMgUBTjIGCP8yDgEzMhYBazIXB/8yHgGuMwUBJjMGCP8zDgFcMxYBrjMXB/8zHgFrNAYI/zQOAa40FQEMNBYI/zQeAWs1BgGLNQcI/zUPAU41FQGLNRYI/zUeATM2BgEzNgcJ/zYQAYs2EQFANhIBMzYTAU42FAGuNhUJ/zcHAa43CBX/Nx0BazgHATM4CBX/OB0BDDkIAXo5CRP/ORwBQDoJAYs6ChH/OhsBTjsKAXo7Cw//OxoBTjwLATM8DAGuPA0L/zwYAYs8GQEZPQ0BJj0OAWs9DwGuPRAB2j0RA/89FAHaPRUBrj0WAVw9FwEZ"], "100": [32, "DRYBaw0XCP8NHwFrDhYBaw4XCP8OHwFrDxYBaw8XCP8PHwFrEBYBaxAXCP8QHwFrERYBaxEXCP8RHwFrEhYBaxIXCP8SHwFrExYBaxMXCP8THwFrFBYBaxQXCP8UHwFrFRYBaxUXCP8VHwFrFhYBaxYXCP8WHwFrFxYBaxcXCP8XHwFrGBYBaxgXCP8YHwFrGRYBaxkXCP8ZHwFrGgsBDBoMAVwaDQGuGg4D/xoRAdoaEgGLGhMBMxoWAWsaFwj/Gh8BaxsKAVwbCwn/GxQBixsVAQwbFgFrGxcI/xsfAWscCQGLHAoL/xwVAcMcFgF6HBcI/xwfAWsdCAF6HQkW/x0fAWseBwEzHggX/x4fAWsfBwHaHwgX/x8fAWsgBgFAIAcY/yAfAWshBgGLIQcJ/yEQAa4hEQFcIRIBMyETAU4hFAGuIRUK/yEfAWsiBgn/Ig8BiyIVAVwiFgn/Ih8BayMFASYjBgn/Iw8BDCMWAZwjFwj/Ix8BayQFAVwkBgj/JA4BeiQWAWskFwj/JB8BayUFAWslBgj/JQ4BQCUWAWslFwj/JR8BayYFAa4mBgj/Jg4BGSYWAWsmFwj/Jh8BaycFAa4nBgj/JxYBaycXCP8nHwFrKAUBrigGCP8oFgFrKBcI/ygfAWspBQj/KQ0BwykWAWspFwj/KR8BayoFCP8qDQGuKhYBayoXCP8qHwFrKwUI/ysNAa4rFgFrKxcI/ysfAWssBQj/LA0BriwWAWssFwj/LB8Bay0FCP8tDQGuLRYBay0XCP8tHwFrLgUI/y4NAa4uFgFrLhcI/y4fAWsvBQGuLwYI/y8WAWsvFwj/Lx8BazAFAa4wBgj/MBYBazAXCP8wHwFrMQUBrjEGCP8xDgEMMRYBazEXCP8xHwFrMgUBazIGCP8yDgEzMhYBazIXCP8yHwFrMwUBTjMGCP8zDgF6MxYBazMXCP8zHwFrNAUBJjQGCP80DgHaNBYBizQXCP80HwFrNQYJ/zUPAYs1FQFONRYJ/zUfAWs2BgGLNgcJ/zYQAdo2EQNrNhQBrjYVCv82HwFrNwYBMzcHGP83HwFrOAcBrjgIF/84HwFrOQcBMzkIF/85HwFrOggBazoJDf86FgF6OhcBrjoYB/86HwFrOwkBizsKC/87FQGLOxcBrjsYB/87HwFrPAoBXDwLCf88FAF6PBcBejwYB/88HwFrPQsBDD0MAVw9DQGcPQ4D/z0RAdo9EgGLPRMBMw=="], "101": [31, "Gg0BDBoOAU4aDwGLGhABrhoRBP8aFQGuGhYBixoXAU4bCwEMGwwBaxsNDP8bGQFrHAoBJhwLD/8cGgHDHBsBDB0JASYdChH/HRsBwx0cAQweCAEZHgkT/x4cAa4fCAGuHwkU/x8dAU4gBwFOIAgV/yAdAdohBwHaIQgJ/yERAWshEgIzIRQBeiEVCf8hHgFOIgYBJiIHCP8iDwHaIhABDCIVASYiFgj/Ih4BnCMGAXojBwj/Iw8BMyMWAWsjFwj/JAYBwyQHB/8kDgHaJBYBGSQXCP8kHwEzJQUBDCUGCP8lDgGcJRcI/yUfAVwmBQEzJgYI/yYOAWsmFwGuJhgH/yYfAWsnBQFOJwYI/ycOAU4nFwGuJxgH/ycfAa4oBQFrKAYI/ygOAVwoDwgzKBcBwygYB/8oHwGuKQUBaykGGf8pHwGuKgUBayoGGf8qHwGuKwUBaysGGf8rHwGuLAUBaywGGf8sHwGuLQUBay0GGf8tHwGuLgUBay4GGf8uHwGuLwUBay8GCP8vDgEzMAUBazAGCP8wDgFAMQUBQDEGCP8xDgFrMgUBJjIGCP8yDgGcMwYJ/zMPARkzGwEZNAYBnDQHCP80DwGcNBoBJjQbAf80HAFcNQYBQDUHCf81EAFcNRgBDDUZAWs1GgP/NR0BGTYHAdo2CAn/NhEB2jYSAWs2EwFANhQCMzYWAWs2FwGcNhgF/zYdAZw3BwFONwgW/zceAUA4CAGuOAkW/zgfAQw5CAEMOQkV/zkeAcM5HwEMOgkBJjoKE/86HQHDOh4BDDsKAQw7CwGuOwwQ/zscAWs8DAFAPA0BwzwODP88GgGLPBsBGT0OASY9DwFrPRABrj0RAdo9EgT/PRYBwz0XAZw9GAFOPRkBDA=="], "102": [21, "DA4BGQwPAVwMEAGuDBEE/wwVAa4MFgF6DBcBGQ0MAQwNDQGLDQ4J/w0XATMOCwEmDgwL/w4XATMPCgEmDwsM/w8XATMQCgHDEAsM/xAXATMRCQFOEQoN/xEXATMSCQHDEgoN/xIXATMTCAEZEwkK/xMTAYsTFAFOExUBMxMWAWsTFwEZFAgBThQJCf8UEgEmFQgBaxUJCP8VEQF6FggBnBYJCP8WEQEzFwgBrhcJCP8XEQEMGAgBrhgJCP8ZCAGuGQkI/xoIAa4aCQj/GwQBrhsFEf8bFgFrHAQBrhwFEf8cFgFrHQQBrh0FEf8dFgFrHgQBrh4FEf8eFgFrHwQBrh8FEf8fFgFrIAQBriAFEf8gFgFrIQQBTiEFA2shCAHaIQkI/yERBWshFgEzIggBriIJCP8jCAGuIwkI/yQIAa4kCQj/JQgBriUJCP8mCAGuJgkI/ycIAa4nCQj/KAgBrigJCP8pCAGuKQkI/yoIAa4qCQj/KwgBrisJCP8sCAGuLAkI/y0IAa4tCQj/LggBri4JCP8vCAGuLwkI/zAIAa4wCQj/MQgBrjEJCP8yCAGuMgkI/zMIAa4zCQj/NAgBrjQJCP81CAGuNQkI/zYIAa42CQj/NwgBrjcJCP84CAGuOAkI/zkIAa45CQj/OggBrjoJCP87CAGuOwkI/zwIAa48CQj/"], "103": [32, "GgwBMxoNAYsaDgHDGg8D/xoSAcMaEwGLGhQBJhsKASYbCwHDGwwJ/xsVAXobGAj/HAkBThwKDP8cFgGuHBcBGRwYCP8dCAFAHQkO/x0XAcMdGAj/HgcBDB4IGP8fBwGLHwgY/yAGAQwgBxn/IQYBXCEHCv8hEQF6IRIBQCETATMhFAFrIRUB2iEWCv8iBgHDIgcJ/yIQASYiFQEMIhYBiyIXCf8jBQEMIwYJ/yMPATMjFgEMIxcB2iMYCP8kBQEzJAYI/yQOAcMkFwGuJBgI/yUFAWslBgj/JQ4BayUXAa4lGAj/JgUBeiYGCP8mDgEzJhcBriYYCP8nBQGuJwYI/ycOARknFwGuJxgI/ygFAa4oBgj/KBcBrigYCP8pBQGuKQYI/ykXAa4pGAj/KgUBrioGCP8qFwGuKhgI/ysFAa4rBgj/KxcBrisYCP8sBQGuLAYI/ywXAa4sGAj/LQUBri0GCP8tFwGuLRgI/y4FAa4uBgj/LhcBri4YCP8vBQGuLwYI/y8XAa4vGAj/MAUBrjAGCP8wDgEMMBcBrjAYCP8xBQF6MQYI/zEOATMxFwGuMRgI/zIFAWsyBgj/Mg4BXDIXAa4yGAj/MwUBMzMGCP8zDgGuMxcBrjMYCP80BQEMNAYJ/zQPATM0FwHaNBgI/zUGAa41Bwj/NQ8B2jUQARk1FgGLNRcJ/zYGAVw2Bwr/NhEBizYSAms2FAF6NhUB2jYWCv83BgEMNwcZ/zgHAWs4CBj/OQcBDDkIAdo5CRf/OggBJjoJF/87CQEmOwoM/zsWAU47FwGuOxgI/zwKARk8CwGuPAwJ/zwVAUA8FwGuPBgI/z0MATM9DQF6PQ4Bwz0PA/89EgGuPRMBaz0UAQw9FwHDPRgI/z4XCf8/FgEZPxcI/z8fAa5ACgF6QAsBJkAWAWtAFwj/QB8Bi0EJATNBCgL/QQwBa0ENAQxBFQEmQRYJ/0EfAU5CCQGuQgoE/0IOAXpCDwFAQhABDEITATNCFAF6QhUK/0IfAQxDCAEzQwkV/0MeAYtECAGcRAkV/0QeARlFBwEZRQgV/0UdAU5GBwEmRggB2kYJE/9GHAFORwgBDEcJAZxHChH/RxsBQEgKATNICwGLSAwN/0gZAWtIGgEMSQwBDEkNAU5JDgF6SQ8BrkkQBP9JFAHaSRUBrkkWAWtJFwEz"], "104": [32, "DQYI/w0OAa4OBgj/Dg4Brg8GCP8PDgGuEAYI/xAOAa4RBgj/EQ4BrhIGCP8SDgGuEwYI/xMOAa4UBgj/FA4BrhUGCP8VDgGuFgYI/xYOAa4XBgj/Fw4BrhgGCP8YDgGuGQYI/xkOAa4aBgj/Gg4BrhoSAUAaEwGcGhQB2hoVAv8aFwHaGhgBnBoZAU4bBgj/Gw4BrhsQASYbEQHDGxII/xsaAdobGwEmHAYI/xwOAa4cDwEmHBAM/xwcASYdBgj/HQ4B2h0PDv8dHQEZHgYX/x4dAYsfBhj/Hx4BGSAGGP8gHgFcIQYK/yEQAdohEQFcIRIBMyETAU4hFAGLIRUJ/yEeAa4iBgn/Ig8BiyIVAVwiFgn/IwYI/yMOAdojFgn/Ix8BGSQGCP8kDgGuJBYBnCQXCP8kHwEzJQYI/yUOAa4lFgFrJRcI/yUfATMmBgj/Jg4BriYWAWsmFwj/Jh8BMycGCP8nDgGuJxYBaycXCP8nHwEzKAYI/ygOAa4oFgFrKBcI/ygfATMpBgj/KQ4BrikWAWspFwj/KR8BMyoGCP8qDgGuKhYBayoXCP8qHwEzKwYI/ysOAa4rFgFrKxcI/ysfATMsBgj/LA4BriwWAWssFwj/LB8BMy0GCP8tDgGuLRYBay0XCP8tHwEzLgYI/y4OAa4uFgFrLhcI/y4fATMvBgj/Lw4Bri8WAWsvFwj/Lx8BMzAGCP8wDgGuMBYBazAXCP8wHwEzMQYI/zEOAa4xFgFrMRcI/zEfATMyBgj/Mg4BrjIWAWsyFwj/Mh8BMzMGCP8zDgGuMxYBazMXCP8zHwEzNAYI/zQOAa40FgFrNBcI/zQfATM1Bgj/NQ4BrjUWAWs1Fwj/NR8BMzYGCP82DgGuNhYBazYXCP82HwEzNwYI/zcOAa43FgFrNxcI/zcfATM4Bgj/OA4BrjgWAWs4Fwj/OB8BMzkGCP85DgGuORYBazkXCP85HwEzOgYI/zoOAa46FgFrOhcI/zofATM7Bgj/Ow4BrjsWAWs7Fwj/Ox8BMzwGCP88DgGuPBYBazwXCP88HwEz"], "105": [16, "DQkBGQ0KAjMNDAEmDgcBDA4IAa4OCQT/Dg0Brg4OASYPBgEMDwcBww8IB/8PDwEMEAYBXBAHCP8QDwFrEQYBrhEHCP8RDwGuEgYBrhIHCP8SDwGuEwYBixMHCP8TDwGcFAYBMxQHCP8UDwFOFQcBixUIBv8VDgGLFggBThYJAcMWCgL/FgwBwxYNAWsbBgEzGwcI/xsPAWscBgEzHAcI/xwPAWsdBgEzHQcI/x0PAWseBgEzHgcI/x4PAWsfBgEzHwcI/x8PAWsgBgEzIAcI/yAPAWshBgEzIQcI/yEPAWsiBgEzIgcI/yIPAWsjBgEzIwcI/yMPAWskBgEzJAcI/yQPAWslBgEzJQcI/yUPAWsmBgEzJgcI/yYPAWsnBgEzJwcI/ycPAWsoBgEzKAcI/ygPAWspBgEzKQcI/ykPAWsqBgEzKgcI/yoPAWsrBgEzKwcI/ysPAWssBgEzLAcI/ywPAWstBgEzLQcI/y0PAWsuBgEzLgcI/y4PAWsvBgEzLwcI/y8PAWswBgEzMAcI/zAPAWsxBgEzMQcI/zEPAWsyBgEzMgcI/zIPAWszBgEzMwcI/zMPAWs0BgEzNAcI/zQPAWs1BgEzNQcI/zUPAWs2BgEzNgcI/zYPAWs3BgEzNwcI/zcPAWs4BgEzOAcI/zgPAWs5BgEzOQcI/zkPAWs6BgEzOgcI/zoPAWs7BgEzOwcI/zsPAWs8BgEzPAcI/zwPAWs="], "106": [16, "DQkBJg0KAjMNDAEZDgcBJg4IAdoOCQT/Dg0BnA4OAQwPBgEZDwcH/w8OAcMQBgGLEAcI/xAPAU4RBgHaEQcI/xEPAXoSBgn/Eg8BrhMGAcMTBwj/Ew8BaxQGAWsUBwj/FA8BGRUHAcMVCAb/FQ4BehYIAWsWCQHaFgoC/xYMAa4WDQFAGwYBMxsHCP8bDwFrHAYBMxwHCP8cDwFrHQYBMx0HCP8dDwFrHgYBMx4HCP8eDwFrHwYBMx8HCP8fDwFrIAYBMyAHCP8gDwFrIQYBMyEHCP8hDwFrIgYBMyIHCP8iDwFrIwYBMyMHCP8jDwFrJAYBMyQHCP8kDwFrJQYBMyUHCP8lDwFrJgYBMyYHCP8mDwFrJwYBMycHCP8nDwFrKAYBMygHCP8oDwFrKQYBMykHCP8pDwFrKgYBMyoHCP8qDwFrKwYBMysHCP8rDwFrLAYBMywHCP8sDwFrLQYBMy0HCP8tDwFrLgYBMy4HCP8uDwFrLwYBMy8HCP8vDwFrMAYBMzAHCP8wDwFrMQYBMzEHCP8xDwFrMgYBMzIHCP8yDwFrMwYBMzMHCP8zDwFrNAYBMzQHCP80DwFrNQYBMzUHCP81DwFrNgYBMzYHCP82DwFrNwYBMzcHCP83DwFrOAYBMzgHCP84DwFrOQYBMzkHCP85DwFrOgYBMzoHCP86DwFrOwYBMzsHCP87DwFrPAYBMzwHCP88DwFrPQYBMz0HCP89DwFrPgYBMz4HCP8+DwFrPwYBXD8HCP8/DwFrQAYBi0AHCP9ADwFAQQUBDEEGCf9BDwEzQgEBXEICA2tCBQHaQgYJ/0MBAa5DAgz/Qw4BnEQBAa5EAgz/RA4BTkUBAa5FAgv/RQ0B2kYBAa5GAgv/Rg0BJkcBAa5HAgr/RwwBTkgBAa5IAgj/SAoB2kgLASZJAQFOSQIBrkkDBP9JBwHDSQgBi0kJAUA="], "107": [31, "DQYBrg0HCP8OBgGuDgcI/w8GAa4PBwj/EAYBrhAHCP8RBgGuEQcI/xIGAa4SBwj/EwYBrhMHCP8UBgGuFAcI/xUGAa4VBwj/FgYBrhYHCP8XBgGuFwcI/xgGAa4YBwj/GQYBrhkHCP8aBgGuGgcI/xsGAa4bBwj/GxUBDBsWCv8bIAFcHAYBrhwHCP8cFQF6HBYJ/xwfAa4dBgGuHQcI/x0UASYdFQr/HR8BDB4GAa4eBwj/HhQBrh4VCf8eHgFAHwYBrh8HCP8fEwFOHxQJ/x8dAYsgBgGuIAcI/yASAQwgEwn/IBwB2iAdAQwhBgGuIQcI/yESAYshEwn/IRwBJiIGAa4iBwj/IhEBMyISCf8iGwFrIwYBriMHCP8jEQHDIxII/yMaAcMkBgGuJAcI/yQQAVwkEQn/JBoBGSUGAa4lBwj/JQ8BGSUQCf8lGQFOJgYBriYHCP8mDwGuJhAI/yYYAZwnBgGuJwcR/ycYAQwoBgGuKAcQ/ygXATMpBgGuKQcQ/ykXATMqBgGuKgcQ/yoXAa4rBgGuKwcR/ysYATMsBgGuLAcR/ywYAdotBgGuLQcS/y0ZAU4uBgGuLgcS/y4ZAdovBgGuLwcT/y8aAWswBgGuMAcJ/zAQAcMwEQFAMBIJ/zAbAQwxBgGuMQcI/zEPAcMxEAEMMRIBrjETCP8xGwFrMgYBrjIHCP8yDwEZMhIBMzITCf8yHAEMMwYBrjMHCP8zEwHaMxQI/zMcAYs0BgGuNAcI/zQTAU40FAn/NB0BGTUGAa41Bwj/NRQB2jUVCP81HQGLNgYBrjYHCP82FAFONhUJ/zYeATM3BgGuNwcI/zcVCf83HgGuOAYBrjgHCP84FQFrOBYJ/zgfATM5BgGuOQcI/zkVAQw5Fgn/OR8BwzoGAa46Bwj/OhYBazoXCf86IAFOOwYBrjsHCP87FgEMOxcJ/zsgAdo8BgGuPAcI/zwXAYs8GAn/PCEBTg=="], "108": [16, "DQYBMw0HCP8NDwFrDgYBMw4HCP8ODwFrDwYBMw8HCP8PDwFrEAYBMxAHCP8QDwFrEQYBMxEHCP8RDwFrEgYBMxIHCP8SDwFrEwYBMxMHCP8TDwFrFAYBMxQHCP8UDwFrFQYBMxUHCP8VDwFrFgYBMxYHCP8WDwFrFwYBMxcHCP8XDwFrGAYBMxgHCP8YDwFrGQYBMxkHCP8ZDwFrGgYBMxoHCP8aDwFrGwYBMxsHCP8bDwFrHAYBMxwHCP8cDwFrHQYBMx0HCP8dDwFrHgYBMx4HCP8eDwFrHwYBMx8HCP8fDwFrIAYBMyAHCP8gDwFrIQYBMyEHCP8hDwFrIgYBMyIHCP8iDwFrIwYBMyMHCP8jDwFrJAYBMyQHCP8kDwFrJQYBMyUHCP8lDwFrJgYBMyYHCP8mDwFrJwYBMycHCP8nDwFrKAYBMygHCP8oDwFrKQYBMykHCP8pDwFrKgYBMyoHCP8qDwFrKwYBMysHCP8rDwFrLAYBMywHCP8sDwFrLQYBMy0HCP8tDwFrLgYBMy4HCP8uDwFrLwYBMy8HCP8vDwFrMAYBMzAHCP8wDwFrMQYBMzEHCP8xDwFrMgYBMzIHCP8yDwFrMwYBMzMHCP8zDwFrNAYBMzQHCP80DwFrNQYBMzUHCP81DwFrNgYBMzYHCP82DwFrNwYBMzcHCP83DwFrOAYBMzgHCP84DwFrOQYBMzkHCP85DwFrOgYBMzoHCP86DwFrOwYBMzsHCP87DwFrPAYBMzwHCP88DwFr"], "109": [47, "GhIBJhoTAXoaFAHDGhUD/xoYAa4aGQFrGhoBGRohAQwaIgFOGiMBnBokBP8aKAGcGikBThoqAQwbBgGuGwcH/xsOAWsbEAEMGxEBnBsSCf8bGwFOGyABQBshCv8bKwFAHAYBrhwHB/8cDgGLHA8BJhwQDP8cHAFOHB8BehwgDP8cLAFAHQYBrh0HB/8dDgHaHQ8O/x0dASYdHgFcHR8O/x0tARkeBgGuHgcW/x4dAcMeHg//Hi0Bix8GAa4fByf/Hy4BDCAGAa4gByf/IC4BTiEGAa4hBwr/IREBeiESATMhEwFOIRQBriEVDP8hIQF6ISIBMyEjAU4hJAGLISUJ/yEuAYsiBgGuIgcI/yIPAcMiEAEMIhUBiyIWCv8iIAEmIiUBayImCP8iLgHDIwYBriMHCP8jDwEzIxUBDCMWCf8jHwFrIyUBDCMmCf8kBgGuJAcI/yQWAcMkFwj/JB8BDCQmAa4kJwj/JQYBriUHCP8lFgGuJRcI/yUmAa4lJwj/JS8BGSYGAa4mBwj/JhYBriYXCP8mJgGuJicI/yYvATMnBgGuJwcI/ycWAa4nFwj/JyYBricnCP8nLwEzKAYBrigHCP8oFgGuKBcI/ygmAa4oJwj/KC8BMykGAa4pBwj/KRYBrikXCP8pJgGuKScI/ykvATMqBgGuKgcI/yoWAa4qFwj/KiYBrionCP8qLwEzKwYBrisHCP8rFgGuKxcI/ysmAa4rJwj/Ky8BMywGAa4sBwj/LBYBriwXCP8sJgGuLCcI/ywvATMtBgGuLQcI/y0WAa4tFwj/LSYBri0nCP8tLwEzLgYBri4HCP8uFgGuLhcI/y4mAa4uJwj/Li8BMy8GAa4vBwj/LxYBri8XCP8vJgGuLycI/y8vATMwBgGuMAcI/zAWAa4wFwj/MCYBrjAnCP8wLwEzMQYBrjEHCP8xFgGuMRcI/zEmAa4xJwj/MS8BMzIGAa4yBwj/MhYBrjIXCP8yJgGuMicI/zIvATMzBgGuMwcI/zMWAa4zFwj/MyYBrjMnCP8zLwEzNAYBrjQHCP80FgGuNBcI/zQmAa40Jwj/NC8BMzUGAa41Bwj/NRYBrjUXCP81JgGuNScI/zUvATM2BgGuNgcI/zYWAa42Fwj/NiYBrjYnCP82LwEzNwYBrjcHCP83FgGuNxcI/zcmAa43Jwj/Ny8BMzgGAa44Bwj/OBYBrjgXCP84JgGuOCcI/zgvATM5BgGuOQcI/zkWAa45Fwj/OSYBrjknCP85LwEzOgYBrjoHCP86FgGuOhcI/zomAa46Jwj/Oi8BMzsGAa47Bwj/OxYBrjsXCP87JgGuOycI/zsvATM8BgGuPAcI/zwWAa48Fwj/PCYBrjwnCP88LwEz"], "110": [32, "GhIBMxoTAYsaFAHDGhUD/xoYAa4aGQFcGhoBGRsGCP8bDgEzGxABGRsRAa4bEgn/GxsBThwGCP8cDgFOHA8BJhwQDP8cHAFrHQYI/x0OAZwdDw7/HR0BMx4GF/8eHQGuHwYY/x8eASYgBhj/IB4BeiEGCv8hEAHaIREBayESATMhEwFOIRQBiyEVCf8hHgHDIgYJ/yIPAcMiEAEMIhUBXCIWCf8jBgn/Iw8BDCMWAdojFwj/Ix8BJiQGCP8kDgGuJBYBiyQXCP8kHwEzJQYI/yUOAa4lFgFrJRcI/yUfATMmBgj/Jg4BriYWAWsmFwj/Jh8BMycGCP8nDgGuJxYBaycXCP8nHwEzKAYI/ygOAa4oFgFrKBcI/ygfATMpBgj/KQ4BrikWAWspFwj/KR8BMyoGCP8qDgGuKhYBayoXCP8qHwEzKwYI/ysOAa4rFgFrKxcI/ysfATMsBgj/LA4BriwWAWssFwj/LB8BMy0GCP8tDgGuLRYBay0XCP8tHwEzLgYI/y4OAa4uFgFrLhcI/y4fATMvBgj/Lw4Bri8WAWsvFwj/Lx8BMzAGCP8wDgGuMBYBazAXCP8wHwEzMQYI/zEOAa4xFgFrMRcI/zEfATMyBgj/Mg4BrjIWAWsyFwj/Mh8BMzMGCP8zDgGuMxYBazMXCP8zHwEzNAYI/zQOAa40FgFrNBcI/zQfATM1Bgj/NQ4BrjUWAWs1Fwj/NR8BMzYGCP82DgGuNhYBazYXCP82HwEzNwYI/zcOAa43FgFrNxcI/zcfATM4Bgj/OA4BrjgWAWs4Fwj/OB8BMzkGCP85DgGuORYBazkXCP85HwEzOgYI/zoOAa46FgFrOhcI/zofATM7Bgj/Ow4BrjsWAWs7Fwj/Ox8BMzwGCP88DgGuPBYBazwXCP88HwEz"], "111": [32, "Gg0BDBoOAU4aDwGLGhABwxoRBP8aFQGuGhYBehoXAUAbCwEMGwwBaxsNC/8bGAHaGxkBThwKASYcCwHaHAwO/xwaAcMcGwEZHQkBTh0KEv8dHAEmHggBJh4JFP8eHQEMHwcBDB8IAdofCRT/Hx0BriAHAWsgCBb/IB4BQCEGAQwhBwr/IREBeiESATMhEwFAIRQBiyEVCf8hHgHaIgYBTiIHCf8iEAEmIhUBTiIWCf8iHwEzIwYBriMHCP8jDwFOIxYBiyMXCP8jHwGLJAUBDCQGCP8kDgHaJBYBGSQXCP8kHwHaJQUBMyUGCP8lDgF6JRcBwyUYCP8lIAEZJgUBayYGCP8mDgFOJhcBeiYYCP8mIAEzJwUBaycGCP8nDgEzJxcBTicYCP8nIAFcKAUBrigGCP8oFwEzKBgI/yggAWspBQGuKQYI/ykXATMpGAj/KSABayoFAa4qBgj/KhcBMyoYCP8qIAFrKwUBrisGCP8rFwEzKxgI/ysgAWssBQGuLAYI/ywXATMsGAj/LCABay0FAa4tBgj/LRcBMy0YCP8tIAFrLgUBri4GCP8uFwEzLhgI/y4gAWsvBQGuLwYI/y8XATMvGAj/LyABazAFAWswBgj/MA4BMzAXAUAwGAj/MCABXDEFAWsxBgj/MQ4BQDEXAWsxGAj/MSABMzIFATMyBgj/Mg4BejIXAZwyGAj/MiABGTMFAQwzBgj/Mw4B2jMWAQwzFwj/Mx8B2jQGAa40Bwj/NA8BTjQWAVw0Fwj/NB8BizUGAU41Bwn/NRABJjUVASY1Fgn/NR8BMzYGAQw2Bwr/NhEBejYSATM2EwFANhQBejYVCf82HgHaNwcBazcIFv83HgFAOAcBDDgIAdo4CRT/OB0BrjkIASY5CRT/OR0BDDoJAUA6ChL/OhwBJjsKASY7CwHaOwwO/zsaAcM7GwEZPAsBDDwMAWs8DQz/PBkBaz0NAQw9DgFOPQ8Biz0QAa49EQT/PRUBrj0WAYs9FwFA"], "112": [32, "GhEBDBoSAVwaEwGuGhQD/xoXAdoaGAGcGhkBThsGAa4bBwf/Gw4BXBsQASYbEQHaGxII/xsaAdobGwFAHAYBrhwHB/8cDgFrHA8BQBwQDP8cHAFcHQYBrh0HB/8dDgGcHQ8O/x0dAU4eBgGuHgcX/x4eARkfBgGuHwcX/x8eAYsgBgGuIAcY/yAfAQwhBgGuIQcK/yERAXohEgFAIRMBMyEUAXohFQr/IR8BTiIGAa4iBwj/Ig8BwyIQAQwiFQEMIhYB2iIXCP8iHwGcIwYBriMHCP8jDwEmIxYBMyMXCf8kBgGuJAcI/yQXAdokGAj/JCABDCUGAa4lBwj/JRcBiyUYCP8lIAEzJgYBriYHCP8mFwFrJhgI/yYgAUAnBgGuJwcI/ycXATMnGAj/JyABaygGAa4oBwj/KBcBMygYCP8oIAFrKQYBrikHCP8pFwEzKRgI/ykgAWsqBgGuKgcI/yoXATMqGAj/KiABaysGAa4rBwj/KxcBMysYCP8rIAFrLAYBriwHCP8sFwEzLBgI/ywgAWstBgGuLQcI/y0XATMtGAj/LSABay4GAa4uBwj/LhcBMy4YCP8uIAFrLwYBri8HCP8vFwEzLxgI/y8gAWswBgGuMAcI/zAXATMwGAj/MCABazEGAa4xBwj/MRcBazEYCP8xIAEzMgYBrjIHCP8yFwGLMhgI/zIgATMzBgGuMwcI/zMXAdozGAj/NAYBrjQHCP80DwEZNBYBMzQXCP80HwHDNQYBrjUHCP81DwHDNRABDDUVAQw1FgHaNRcI/zUfAXo2BgGuNgcK/zYRAXo2EgIzNhQBazYVCv82HwFANwYBrjcHF/83HgHaOAYBrjgHF/84HgFrOQYBrjkHFv85HQHaOgYBrjoHFv86HQEmOwYBrjsHCP87DwEmOxAM/zscAU48BgGuPAcI/zwQASY8EQHDPBII/zwaAdo8GwEmPQYBrj0HCP89EgFOPRMBrj0UA/89FwHaPRgBiz0ZAU4+BgGuPgcI/z8GAa4/Bwj/QAYBrkAHCP9BBgGuQQcI/0IGAa5CBwj/QwYBrkMHCP9EBgGuRAcI/0UGAa5FBwj/RgYBrkYHCP9HBgGuRwcI/0gGAa5IBwj/SQYBrkkHCP8="], "113": [32, "GgsBDBoMAVwaDQGuGg4E/xoSAZwaEwFAGwoBaxsLCf8bFAGuGxUBDBsXAU4bGAf/Gx8BaxwIAQwcCQGuHAoL/xwVAcMcFgEMHBcBaxwYB/8cHwFrHQgBix0JDf8dFgHDHRcBnB0YB/8dHwFrHgcBQB4IF/8eHwFrHwcB2h8IF/8fHwFrIAYBTiAHGP8gHwFrIQYBnCEHCf8hEAGuIREBTiESATMhEwFAIRQBiyEVCv8hHwFrIgYJ/yIPAYsiFQEzIhYJ/yIfAWsjBQEzIwYI/yMOAdojDwEMIxYBeiMXCP8jHwFrJAUBXCQGCP8kDgF6JBYBayQXCP8kHwFrJQUBayUGCP8lDgEzJRYBayUXCP8lHwFrJgUBriYGCP8mDgEMJhYBayYXCP8mHwFrJwUBricGCP8nFgFrJxcI/ycfAWsoBQGuKAYI/ygWAWsoFwj/KB8BaykFCP8pDQGuKRYBaykXCP8pHwFrKgUI/yoNAa4qFgFrKhcI/yofAWsrBQj/Kw0BrisWAWsrFwj/Kx8BaywFCP8sDQGuLBYBaywXCP8sHwFrLQUI/y0NAa4tFgFrLRcI/y0fAWsuBQj/Lg0Bwy4WAWsuFwj/Lh8Bay8FAa4vBgj/LxYBay8XCP8vHwFrMAUBrjAGCP8wFgFrMBcI/zAfAWsxBQGuMQYI/zEOAQwxFgFrMRcI/zEfAWsyBQFrMgYI/zIOATMyFgFrMhcI/zIfAWszBQFOMwYI/zMOAXozFgFrMxcI/zMfAWs0BQEmNAYI/zQOAdo0DwEMNBYBejQXCP80HwFrNQYJ/zUPAYs1FQEmNRYJ/zUfAWs2BgGLNgcJ/zYQAa42EQFONhIBMzYTAUA2FAGLNhUK/zYfAWs3BgEzNwcY/zcfAWs4BwGuOAgX/zgfAWs5BwEzOQgX/zkfAWs6CAFrOgkW/zofAWs7CQGLOwoL/zsVAcM7FgF6OxcI/zsfAWs8CgFcPAsJ/zwUAZw8FQEMPBYBazwXCP88HwFrPQsBDD0MAVw9DQGcPQ4D/z0RAdo9EgGcPRMBMz0WAWs9Fwj/PR8Baz4WAWs+Fwj/Ph8Baz8WAWs/Fwj/Px8Ba0AWAWtAFwj/QB8Ba0EWAWtBFwj/QR8Ba0IWAWtCFwj/Qh8Ba0MWAWtDFwj/Qx8Ba0QWAWtEFwj/RB8Ba0UWAWtFFwj/RR8Ba0YWAWtGFwj/Rh8Ba0cWAWtHFwj/Rx8Ba0gWAWtIFwj/SB8Ba0kWAWtJFwj/SR8Baw=="], "114": [21, "GhEBGRoSAYsaEwP/GhYBrhsGAa4bBwf/Gw4BaxsQASYbEQb/HAYBrhwHB/8cDgFrHA8BJhwQB/8dBgGuHQcH/x0OAa4dDwHDHRAH/x4GAa4eBxD/HwYBrh8HEP8gBgGuIAcQ/yEGAa4hBw//IRYBriIGAa4iBwz/IhMBwyIUAa4iFQH/IhYBriMGAa4jBwn/IxABwyMRAUAkBgGuJAcI/yQPAcMkEAEMJQYBriUHCP8lDwEzJgYBriYHCP8nBgGuJwcI/ygGAa4oBwj/KQYBrikHCP8qBgGuKgcI/ysGAa4rBwj/LAYBriwHCP8tBgGuLQcI/y4GAa4uBwj/LwYBri8HCP8wBgGuMAcI/zEGAa4xBwj/MgYBrjIHCP8zBgGuMwcI/zQGAa40Bwj/NQYBrjUHCP82BgGuNgcI/zcGAa43Bwj/OAYBrjgHCP85BgGuOQcI/zoGAa46Bwj/OwYBrjsHCP88BgGuPAcI/w=="], "115": [29, "GgwBGRoNAWsaDgGuGg8B2hoQBP8aFAGuGhUBehoWAUAbCgEmGwsBrhsMC/8bFwHaGxgBThwJAWscCg//HBkBrhwaAQwdCAGLHQkS/x0bAQweBwFOHggT/x4bAcMfBgEMHwcV/x8cAWsgBgFcIAcJ/yAQAcMgEQKuIBMK/yEGAcMhBwj/IQ8BMyETASYhFAn/IR0BMyIGCP8iDgFrIhQBayIVCP8iHQFrIwUBMyMGCP8jDgEzIxQBMyMVCP8jHQF6JAUBMyQGCP8kDgEzJBUIayQdAU4lBQEzJQYI/yUOAZwmBgn/Jg8BiyYQAQwnBgHDJwcK/ycRAWsnEgEMKAYBXCgHDP8oEwF6KBQBGSkHAdopCA3/KRUBrikWATMqBwEmKggP/yoXAa4qGAEzKwgBJisJEP8rGQF6KxoBDCwJARksCgGuLAsP/ywaAcMsGwEMLQsBTi0MAdotDQ7/LRsBwy4NAU4uDgHaLg8N/y4cAWsvDwFALxABri8RDP8vHQEMMBEBMzASAa4wEwr/MB0BTjETAVwxFAn/MR0BejIUATMyFQj/Mh0BrjMFCP8zDQEzMxUBwzMWB/8zHQGuNAUI/zQNAU40FQGuNBYH/zQdAa41BQHDNQYH/zUNAcM1FAEMNRUI/zUdAXo2BQFcNgYI/zYOAZw2DwEZNhMBDDYUAa42FQj/Nh0BTjcFAQw3Bgr/NxABwzcRAq43Ewr/Nx0BDDgGAWs4BxX/OBwBejkHAcM5CBP/ORsB2jkcAQw6BwEMOggBwzoJEv86GwEmOwgBDDsJAZw7Cg//OxkBwzsaASY8CgFAPAsB2jwMC/88FwHaPBgBTj0MASY9DQF6PQ4Brj0PBf89FAGuPRUBej0WAUA="], "116": [20, "EwcBMxMICP8TEAFrFAcBMxQICP8UEAFrFQcBMxUICP8VEAFrFgcBMxYICP8WEAFrFwcBMxcICP8XEAFrGAcBMxgICP8YEAFrGQcBMxkICP8ZEAFrGgcBMxoICP8aEAFrGwMBMxsEEf8cAwEzHAQR/x0DATMdBBH/HgMBMx4EEf8fAwEzHwQR/yADATMgBBH/IQMBGSEEA2shBwGLIQgI/yEQAa4hEQRrIgcBMyIICP8iEAFrIwcBMyMICP8jEAFrJAcBMyQICP8kEAFrJQcBMyUICP8lEAFrJgcBMyYICP8mEAFrJwcBMycICP8nEAFrKAcBMygICP8oEAFrKQcBMykICP8pEAFrKgcBMyoICP8qEAFrKwcBMysICP8rEAFrLAcBMywICP8sEAFrLQcBMy0ICP8tEAFrLgcBMy4ICP8uEAFrLwcBMy8ICP8vEAFrMAcBMzAICP8wEAFrMQcBMzEICP8xEAFrMgcBMzIICP8yEAFrMwcBMzMICP8zEAFrNAcBMzQICP80EAFrNQcBMzUICP81EAHaNgcBGTYICf82EQGuNhIDazYVASY3CA3/NxUBMzgIAZw4CQz/OBUBMzkIAU45CQz/ORUBMzoJAcM6Cgv/OhUBMzsJASY7Cgv/OxUBMzwKASY8CwHaPAwJ/zwVATM9DAFOPQ0BnD0OAdo9DwP/PRIB2j0TAZw9FAFOPRUBDA=="], "117": [31, "GwYI/xsOAa4bFgFrGxcI/xsfAWscBgj/HA4BrhwWAWscFwj/HB8Bax0GCP8dDgGuHRYBax0XCP8dHwFrHgYI/x4OAa4eFgFrHhcI/x4fAWsfBgj/Hw4Brh8WAWsfFwj/Hx8BayAGCP8gDgGuIBYBayAXCP8gHwFrIQYI/yEOAa4hFgFrIRcI/yEfAWsiBgj/Ig4BriIWAWsiFwj/Ih8BayMGCP8jDgGuIxYBayMXCP8jHwFrJAYI/yQOAa4kFgFrJBcI/yQfAWslBgj/JQ4BriUWAWslFwj/JR8BayYGCP8mDgGuJhYBayYXCP8mHwFrJwYI/ycOAa4nFgFrJxcI/ycfAWsoBgj/KA4BrigWAWsoFwj/KB8BaykGCP8pDgGuKRYBaykXCP8pHwFrKgYI/yoOAa4qFgFrKhcI/yofAWsrBgj/Kw4BrisWAWsrFwj/Kx8BaywGCP8sDgGuLBYBaywXCP8sHwFrLQYI/y0OAa4tFgFrLRcI/y0fAWsuBgj/Lg4Bri4WAWsuFwj/Lh8Bay8GCP8vDgGuLxYBay8XCP8vHwFrMAYI/zAOAa4wFgFrMBcI/zAfAWsxBgj/MQ4BrjEWAWsxFwj/MR8BazIGCP8yDgHDMhYBazIXCP8yHwFrMwYB2jMHCP8zFgFrMxcI/zMfAWs0BgGuNAcI/zQPAUA0FgGuNBcI/zQfAWs1BgGLNQcI/zUPAa41FQGLNRYJ/zUfAWs2BgFcNgcJ/zYQAcM2EQNrNhQB2jYVCv82HwFrNwYBGTcHGP83HwFrOAcBrjgIF/84HwFrOQcBMzkIF/85HwFrOggBnDoJDf86FgGuOhcI/zofAWs7CAEMOwkBwzsKC/87FQHDOxYBDDsXCP87HwFrPAkBDDwKAZw8Cwn/PBQBejwVAQw8Fwj/PB8Baz0LASY9DAF6PQ0Bwz0OA/89EQHDPRIBej0TARk="], "118": [29, "GwQJ/xsNARkbFQFcGxYI/xseAYscBAGuHAUI/xwNAUAcFQGLHBYI/xweAU4dBAFcHQUI/x0NAWsdFQHDHRYI/x0eARkeBAEmHgUI/x4NAa4eFQj/Hh0Bwx8FCf8fFAEzHxUI/x8dAXogBQGLIAYI/yAOARkgFAFcIBUI/yAdAUAhBQFOIQYI/yEOAUAhFAGLIRUI/yIFARkiBgj/Ig4BayIUAcMiFQf/IhwBriMGAcMjBwf/Iw4BriMUCP8jHAFcJAYBeiQHCP8kEwEzJBQI/yQcASYlBgFAJQcI/yUPARklEwFcJRQI/yYHCP8mDwFAJhMBiyYUB/8mGwGLJwcBricIB/8nDwFrJxMBwycUB/8nGwFOKAcBXCgIB/8oDwGuKBMI/ygbARkpBwEmKQgI/ykSATMpEwf/KRoBwyoICP8qEAEZKhIBXCoTB/8qGgF6KwgBiysJB/8rEAFAKxIBiysTB/8rGgFALAgBTiwJB/8sEAF6LBIBwywTB/8tCAEZLQkH/y0QAa4tEgf/LRkBri4JAcMuCgf/LhEBMy4SB/8uGQFcLwkBei8KB/8vEQGLLxIH/y8ZASYwCQFAMAoH/zARAdowEgf/MQoO/zEYAYsyCgGuMgsN/zIYAU4zCgFcMwsN/zMYARk0CgEmNAsM/zQXAcM1Cwz/NRcBejYLAYs2DAv/NhcBQDcLAU43DAv/OAsBGTgMCv84FgGuOQwBwzkNCf85FgFcOgwBejoNCf86FgEmOwwBQDsNCf88DQj/PBUBiw=="], "119": [41, "GwQBwxsFB/8bDAF6GxQG/xsaAVwbIQEZGyII/xsqAUAcBAF6HAUH/xwMAa4cEwEzHBQG/xwaAZwcIQEzHCII/xwqAQwdBAFOHQUI/x0TAWsdFAf/HSEBax0iB/8dKQHaHgQBJh4FCP8eDQEMHhMBrh4UB/8eGwEmHiEBix4iB/8eKQGcHwUI/x8NATMfEwj/HxsBXB8hAa4fIgf/HykBayAFAa4gBgf/IA0BTiASASYgEwj/IBsBiyAhCP8gKQEzIQUBeiEGB/8hDQFrIRIBXCETCP8hGwHaISABDCEhCP8hKQEMIgUBTiIGB/8iDQGuIhIBnCITCf8iHAEZIiABMyIhB/8iKAHDIwUBGSMGB/8jDQHaIxIK/yMcAU4jIAFcIyEH/yMoAYskBgj/JBEBGSQSCv8kHAGLJCABeiQhB/8kKAFcJQYBriUHB/8lDgEzJREBTiUSCv8lHAHDJSABriUhB/8lKAEzJgYBayYHB/8mDgFOJhEBiyYSC/8mHQEMJiAB2iYhB/8nBgFAJwcH/ycOAWsnEQHaJxIL/ycdAUAnIAf/JycBwygGARkoBwf/KA4BnCgQAQwoEQz/KB0BeigfATMoIAf/KCcBiykHB/8pDgHDKRABQCkRBv8pFwHaKRgF/ykdAcMpHwFOKSAH/yknAU4qBwGcKggH/yoQAXoqEQb/KhcBXCoYBv8qHwFrKiAH/yonASYrBwFrKwgH/ysPASYrEAHDKxEF/ysWAZwrFwEzKxgG/yseATMrHwGuKyAH/ywHATMsCAf/LA8BQCwQBv8sFgFcLBgG/yweAWssHwHDLCAG/ywmAa4tBwEMLQgH/y0PAa4tEAb/LRYBMy0YAa4tGQX/LR4Bri0fB/8tJgF6LggB2i4JDf8uGAFrLhkN/y4mAU4vCAGcLwkM/y8VAa4vGAEzLxkN/y8mARkwCAFrMAkM/zAVAWswGQ3/MQgBMzEJDP8xFQEzMRkBrjEaC/8xJQGuMgkM/zIZAWsyGgv/MiUBazMJAcMzCgr/MxQBrjMZATMzGgv/MyUBQDQJAYs0Cgr/NBQBazQaC/80JQEZNQkBXDUKCv81FAEzNRoBrjUbCv82CQEzNgoK/zYaAWs2Gwn/NiQBnDcKCf83EwGuNxoBQDcbCf83JAFrOAoBwzgLCP84EwF6OBoBDDgbCf84JAEzOQoBejkLCP85EwFAORsBwzkcCP85JAEMOgoBTjoLCP86EwEMOhsBejocB/86IwHaOwoBJjsLB/87EgHDOxsBQDscB/87IwGcPAsH/zwSAXo8GwEMPBwH/zwjAVw="], "120": [29, "GwQBThsFCf8bDgEMGxUBnBsWCP8bHgFrHAUB2hwGCP8cDgFrHBQBGRwVCf8cHgEMHQUBTh0GCP8dDgHaHRQBeh0VCP8dHQFrHgYB2h4HCP8eDwFOHhQJ/x4dAQwfBgFOHwcI/x8PAdofEwFOHxQI/x8cAVwgBwHaIAgI/yAQAU4gEwHDIBQH/yAbAdohBwFOIQgI/yEQAdohEgEmIRMI/yEbAU4iBwEMIggJ/yIRAU4iEgGLIhMH/yIaAdojCAFrIwkI/yMRAdojEgj/IxoBTiQIAQwkCRD/JBkB2iUJAWslCg//JRkBQCYJAQwmCg7/JhgBricKAWsnCw3/JxgBMygKAQwoCwz/KBcBrikLAWspDAv/KRcBMyoLAQwqDAr/KhYBrisMAXorDQn/KxYBQCwMAa4sDQn/LBYBiy0LATMtDAv/LRcBGS4LAa4uDAv/LhcBiy8KATMvCw3/LxgBGTAKAa4wCw3/MBgBizEJATMxCg//MRkBGTIJAa4yCg//MhkBnDMIATMzCRH/MxoBMzQIAa40CQj/NBEBazQSCP80GgGuNQcBMzUICP81EAHaNRIBwzUTCP81GwEzNgcBrjYICP82EAFONhIBTjYTCP82GwGuNwYBMzcHCP83DwHaNxMB2jcUCP83HAEzOAYBrjgHCP84DwFrOBMBTjgUCP84HAGuOQUBMzkGCf85DwEMORQB2jkVCP85HQFAOgUBrjoGCP86DgF6OhQBTjoVCP86HQHaOwQBMzsFCf87DgEZOxUJ/zseAU48BAGuPAUI/zwNAYs8FQFrPBYI/zweAdo="], "121": [28, "GwMBQBsECf8bDQEMGxUBQBsWCP8bHgHDHAQJ/xwNATMcFQF6HBYI/xweAWsdBAGcHQUI/x0NAWsdFQGuHRYI/x0eASYeBAFcHgUI/x4NAZweFQn/HwQBGR8FCf8fFAEzHxUI/x8dAYsgBQHaIAYI/yAOARkgFAFrIBUI/yAdAU4hBQF6IQYI/yEOAU4hFAGuIRUI/yEdAQwiBQFAIgYI/yIOAXoiFAj/IhwBwyMGCP8jDgHDIxMBMyMUCP8jHAFcJAYBnCQHCP8kEwFcJBQI/yQcASYlBgFOJQcI/yUPATMlEwGcJRQH/yUbAdomBgEZJgcI/yYPAVwmEwj/JhsBiycHAcMnCAf/Jw8BnCcSASYnEwj/JxsBQCgHAXooCAf/KA8B2igSAVwoEwj/KBsBDCkHATMpCAj/KRABGSkSAYspEwf/KRoBrioICP8qEAFAKhIB2ioTB/8qGgFcKwgBnCsJB/8rEAF6KxEBGSsSCP8rGgEmLAgBTiwJB/8sEAGuLBEBTiwSB/8sGQHaLQgBGS0JCP8tEQGLLRIH/y0ZAYsuCQHDLgoP/y4ZAUAvCQF6LwoP/zAJATMwCg7/MBgBnDEKDv8xGAFcMgoBizILDf8yGAEZMwoBTjMLDP8zFwHaNAoBDDQLDP80FwF6NQsBwzUMC/81FwFANgsBazYMC/83CwEmNwwK/zcWAZw4DAr/OBYBTjkMAYs5DQn/ORYBGToMAU46DQj/OhUBwzsMAQw7DQj/OxUBejwNAcM8Dgf/PBUBMz0NAdo9Dgf/PgwBQD4NB/8+FAGcPwwBiz8NB/8/FAFOQAsBDEAMCP9AFAEZQQoBDEELAZxBDAf/QRMBw0IGARlCBwJrQgkBekIKAdpCCwj/QhMBXEMGATNDBwz/QxMBGUQGATNEBwv/RBIBi0UGATNFBwv/RRIBGUYGATNGBwr/RhEBXEcGATNHBwn/RxABi0gGATNIBwj/SA8BXEkGARlJBwGLSQgBw0kJA/9JDAGuSQ0BekkOARk="], "122": [29, "GwUBMxsGF/8bHQEzHAUBMxwGF/8cHQEzHQUBMx0GF/8dHQEzHgUBMx4GF/8eHQEzHwUBMx8GF/8fHQEzIAUBMyAGF/8gHQEMIQUBMyEGFv8hHAFcIgUBDCIGDDMiEgGLIhMI/yIbAcMjEQEMIxIJ/yMbASYkEQGcJBII/yQaAXolEAEzJREI/yUZAdolGgEMJg8BDCYQAdomEQj/JhkBQCcPAWsnEAj/JxgBnCgOASYoDwn/KBgBGSkOAa4pDwj/KRcBXCoNAVwqDgj/KhYBwysMAQwrDQn/KxYBMywMAZwsDQj/LBUBei0LATMtDAn/LRUBDC4KAQwuCwHaLgwI/y4UAUAvCgFrLwsI/y8TAa4wCQEZMAoJ/zATARkxCQGuMQoI/zESAWsyCAFOMgkI/zIRAdozBwEMMwgJ/zMRATM0BwGLNAgI/zQQAYs1BgEzNQcJ/zUQAUA1EQwzNR0BGTYGAdo2Bxb/Nh0BazcFAVw3Bhf/Nx0BazgFAWs4Bhf/OB0BazkFAWs5Bhf/OR0BazoFAWs6Bhf/Oh0BazsFAWs7Bhf/Ox0BazwFAWs8Bhf/PB0Baw=="], "123": [19, "CxABGQsRAXoLEgHDDA4BDAwPAXoMEAP/DBMBQA0NASYNDgHaDQ8E/w0TAXoODAEmDg0G/w4TAdoPCwEMDwwI/w8UASYQCwGcEAwH/xATAYsQFAEMEQoBMxELB/8REgGLEgoBnBILB/8SEgEMEwkBDBMKB/8TEQGLFAkBQBQKB/8UEQFOFQkBaxUKB/8VEQEzFgkBrhYKB/8XCQGuFwoH/xgJAdoYCgf/GQkI/xoJCP8bCQj/HAkI/x0JCP8eCQj/HwkI/yAJCP8hCQf/IRABriIIARkiCQf/IhABnCMIAU4jCQf/IxABayQIAa4kCQf/JBABJiUHAWslCAf/JQ8BriYEARkmBQFrJgYBwyYHCP8mDwEzJwQBMycFCf8nDgF6KAQBMygFCP8oDQGLKQQBMykFB/8pDAFrKgQBMyoFB/8qDAHaKg0BJisEATMrBQn/Kw4BJiwEATMsBQr/LA8BDC0GAU4tBwj/LQ8Biy4HASYuCAj/LhABDC8IAXovCQf/LxABTjAIATMwCQf/MBABizEJB/8xEAGuMgkI/zMJCP80CQj/NQkI/zYJCP83CQj/OAkI/zkJCP86CQj/OwkBrjsKB/88CQGuPAoH/z0JAXo9Cgf/PREBJj4JAU4+Cgf/PhEBQD8JAQw/Cgf/PxEBi0AKAa5ACwf/QBIBDEEKATNBCwf/QRIBi0ILAa5CDAf/QhMBi0IUAQxDCwEZQwwI/0MUASZEDAEmRA0G/0QTAdpFDQEmRQ4B2kUPBP9FEwF6Rg4BDEYPAXpGEAP/RhMBM0cQARlHEQF6RxIBww=="], "124": [16, "DwgBaw8JBf8QCAFrEAkF/xEIAWsRCQX/EggBaxIJBf8TCAFrEwkF/xQIAWsUCQX/FQgBaxUJBf8WCAFrFgkF/xcIAWsXCQX/GAgBaxgJBf8ZCAFrGQkF/xoIAWsaCQX/GwgBaxsJBf8cCAFrHAkF/x0IAWsdCQX/HggBax4JBf8fCAFrHwkF/yAIAWsgCQX/IQgBayEJBf8iCAFrIgkF/yMIAWsjCQX/JAgBayQJBf8lCAFrJQkF/yYIAWsmCQX/JwgBaycJBf8oCAFrKAkF/ykIAWspCQX/KggBayoJBf8rCAFrKwkF/ywIAWssCQX/LQgBay0JBf8uCAFrLgkF/y8IAWsvCQX/MAgBazAJBf8xCAFrMQkF/zIIAWsyCQX/MwgBazMJBf80CAFrNAkF/zUIAWs1CQX/NggBazYJBf83CAFrNwkF/zgIAWs4CQX/OQgBazkJBf86CAFrOgkF/zsIAWs7CQX/PAgBazwJBf89CAFrPQkF/z4IAWs+CQX/PwgBaz8JBf9ACAFrQAkF/0EIAWtBCQX/QggBa0IJBf9DCAFrQwkF/0QIAWtECQX/"], "125": [19, "CwYBrgsHAYsLCAEZDAUBGQwGA/8MCQGLDAoBDA0FAVwNBgX/DQsBJg4FAcMOBgb/DgwBMw8EARkPBQj/Dw0BJhAEAQwQBQFrEAYH/xANAa4RBgF6EQcH/xEOAU4SBgEMEgcH/xIOAcMTBwGLEwgH/xMPARkUBwFAFAgH/xQPAVwVBwEZFQgH/xUPAYsWCAf/Fg8BrhcICP8YCAHDGAkH/xkIAa4ZCQf/GggBrhoJB/8bCAGuGwkH/xwIAa4cCQf/HQgBrh0JB/8eCAGuHgkH/x8IAa4fCQf/IAgBriAJB/8hCAGuIQkH/yIIAYsiCQf/IhABMyMIAVwjCQf/IxABXCQIARkkCQf/JBAB2iUJAZwlCgf/JREBiyYJASYmCgj/JhIB2iYTAWsmFAEZJwoBXCcLCf8nFAEzKAsBeigMCP8oFAEzKQwBQCkNB/8pFAEzKgsBGSoMAcMqDQf/KhQBMysKASYrCwn/KxQBMywJAQwsCgHDLAsJ/ywUATMtCQFrLQoI/y0SAU4tEwEMLgkI/y4RASYvCAFALwkH/y8QAYswCAF6MAkH/zAQAUAxCAGuMQkH/zEQARkyCAGuMgkH/zMIAa4zCQf/NAgBrjQJB/81CAGuNQkH/zYIAa42CQf/NwgBrjcJB/84CAGuOAkH/zkIAa45CQf/OggBrjoJB/87CAj/PAgH/zwPAa49BwEMPQgH/z0PAZw+BwEzPggH/z4PAVw/BwF6PwgH/z8PASZABwHaQAgG/0AOAdpBBgFrQQcH/0EOAU5CBAEMQgUBekIGB/9CDQHDQwQBGUMFCP9DDQEmRAUBw0QGBv9EDAFORQUBXEUGBf9FCwEzRgUBGUYGA/9GCQGLRgoBDEcGAa5HBwGLRwgBGQ=="], "126": [36, "IwsBGSMMAXojDQHDIw4C/yMQAdojEQGLIxIBMyQKAU4kCwj/JBMBnCQUAQwkHQGuJB4F/yQjAWslCQFrJQoK/yUUAcMlFQEMJR0G/yUjAWsmCAFAJgkM/yYVAcMmFgEMJhwBGSYdBv8mIwFrJwcBDCcIDv8nFgHDJxcBDCccAWsnHQb/JyMBMygHAVwoCA//KBcBnCgYAQwoGwEmKBwH/ygjARkpBwHaKQgQ/ykYAdopGQJrKRsH/ykiAcMqBgEmKgcH/yoOAa4qDwFrKhABeioREf8qIgFrKwYBXCsHBv8rDQGuKxEBGSsSAcMrEw//KyIBGSwGAXosBwb/LA0BJiwSARksEw7/LCEBei0GAa4tBwX/LQwB2i0TASYtFAz/LSAB2i0hAQwuBgGuLgcF/y4MAa4uFAEmLhUL/y4gASYvBgGuLwcF/y8MAa4vFQEmLxYBwy8XB/8vHgHDLx8BJjAXAU4wGAGuMBkD/zAcAa4wHQFO"], "160": [16, ""], "161": [17, "GwgBDBsJAWsbCgHaGwsC/xsNAZwbDgEmHAgBwxwJBv8cDwEzHQcBax0IB/8dDwHaHgcB2h4ICP8eEAFAHwcJ/x8QAWsgBwn/IBABayEHAdohCAj/IRABQCIHAWsiCAf/Ig8B2iMIAcMjCQb/Iw8BMyQIAQwkCQFrJAoB2iQLAv8kDQGcJA4BJioIB/8qDwEzKwgH/ysPATMsCAf/LA8Bay0IB/8tDwFrLggH/y4PAWsvBwEZLwgH/y8PAWswBwEzMAgH/zAPAWsxBwEzMQgH/zEPAWsyBwEzMggH/zIPAWszBwEzMwgH/zMPAYs0BwEzNAgH/zQPAa41BwEzNQgH/zUPAa42BwFANggH/zYPAa43BwFrNwgH/zcPAa44BwFrOAgH/zgPAa45BwFrOQgH/zkPAa46BwFrOggH/zoPAa47BwFrOwgI/zwHAWs8CAj/PQcBaz0ICP8+BwGuPggI/z8HAa4/CAj/QAcBrkAICP9BBwGuQQgI/0IHAa5CCAj/QhABGUMHAa5DCAj/QxABM0QHAa5ECAj/RBABM0UHCf9FEAEzRgcJ/0YQATNHBwn/RxABM0gHCf9IEAEz"], "162": [33, "ExABaxMRBf8TFgFrFBABaxQRBf8UFgFrFRABaxURBf8VFgFrFhABaxYRBf8WFgFrFxABaxcRBf8XFgFrGBABaxgRBf8YFgFrGRABaxkRBf8ZFgFrGg4BGRoPAVwaEAHDGhEF/xoWAcMaFwFcGhgBDBsMAQwbDQGLGw4L/xsZAXobGgEMHAsBMxwMDv8cGgHaHBsBJh0KAU4dCxH/HRwBJh4JASYeChP/Hh0BDB8JAdofChP/Hx0BnCAIAWsgCRX/IB4BMyEHAQwhCAn/IREBriESAUAhEwEzIRQBXCEVCf8hHgGLIgcBTiIICP8iEAGLIhUBDCIWCf8jBwHDIwgI/yMQAQwjFgFOIxcI/yMfASYkBgEMJAcI/yQPAXokFgEMJBcI/yQfAUAlBgFAJQcI/yUPAUAlFwHDJRgH/yUfAWsmBgFrJgcI/yYPARkmFwGuJhgH/yYfAWsnBgGcJwcI/ygGAa4oBwj/KQYB2ikHB/8pDgGuKgYI/yoOAa4rBgj/Kw4BriwGCP8sDgGuLQYI/y0OAa4uBgHaLgcH/y4OAa4vBgGuLwcI/zAGAZwwBwj/MQYBazEHCP8xDwEMMgYBQDIHCP8yDwEzMhcBrjIYB/8yHwFrMwYBDDMHCP8zDwF6MxcB2jMYB/8zHwFrNAcBwzQIB/80DwHaNBYBMzQXCP80HwEzNQcBTjUICP81EAGLNRUBDDUWAcM1Fwj/NR8BDDYHAQw2CAn/NhEBrjYSAUA2EwEzNhQBXDYVAdo2Fgj/Nh4BnDcIAWs3CRX/Nx4BMzgIAQw4CQHaOAoT/zgdAa45CQEmOQoT/zkdAQw6CgFOOgsR/zocASY7CwEzOwwO/zsaAcM7GwEmPAwBDDwNAYs8Dgv/PBkBaz0OARk9DwFcPRABwz0RBf89FgHDPRcBTj0YAQw+EAFrPhEF/z4WAWs/EAFrPxEF/z8WAWtAEAFrQBEF/0AWAWtBEAFrQREF/0EWAWtCEAFrQhEF/0IWAWtDEAFrQxEF/0MWAWtEEAFrRBEF/0QWAWs="], "163": [34, "DhEBJg4SAWsOEwGuDhQE/w4YAcMOGQGcDhoBXA4bAQwPDwEmDxABrg8RC/8PHAGLDx0BDBAOAVwQDw//EB4BJhENAYsRDhH/ER8BMxIMAU4SDRP/EiABGRMLARkTDBT/EyABrhQLAYsUDBX/FCEBMxUKAQwVCwr/FRUBnBUWAXoVFwHaFRgJ/xUhAYsWCgFOFgsJ/xYUAU4WGAFrFhkJ/xcKAZwXCwj/FxMBrhcZAa4XGgj/FyIBJhgKAdoYCwj/GBMBQBgZAVwYGgj/GCIBQBkKCf8ZEwEZGRkBMxkaCP8ZIgFrGgoJ/xoZATMaGgj/GiIBaxsKCf8cCgn/HQoJ/x4KCf8fCgn/IAoJ/yATARkhCgn/IRMBMyIKCf8iEwEzIwYBJiMHAzMjCgn/IxMBXCMUBzMkBgGuJAcU/yUGAa4lBxT/JgYBriYHFP8nBgGuJwcU/ygGAa4oBxT/KQYBrikHFP8qBgGuKgcU/ysKAa4rCwj/KxMBaywKAa4sCwj/LBMBay0KAa4tCwj/LRMBay4KAa4uCwj/LhMBay8KAa4vCwj/LxMBazAKAa4wCwj/MBMBazEKAa4xCwj/MRMBXDIKAa4yCwj/MhMBJjMKCP8zEgHaNAkBTjQKCP80EgFONQYBTjUHAWs1CAF6NQkJ/zUSEGs1IgEzNgYBrjYHG/82IgFrNwYBrjcHG/83IgFrOAYBrjgHG/84IgFrOQYBrjkHG/85IgFrOgYBrjoHG/86IgFrOwYBrjsHG/87IgFrPAYBrjwHG/88IgFr"], "164": [44, "FQkBJhUKAQwVKAEzFggBJhYJAf8WCgHDFgsBDBYTAQwWFAFOFhUBixYWAa4WFwT/FhsB2hYcAa4WHQFrFh4BJhYnAU4WKAH/FikBixcHASYXCAP/FwsBwxcMAQwXEQEzFxIBnBcTDP8XHwHaFyABaxchAQwXJgFOFycD/xcqAYsYBgEMGAcF/xgMAcMYDQEMGA8BGRgQAa4YERH/GCIBXBglAU4YJgX/GCsBixkFAQwZBgHDGQcG/xkNAcMZDgFcGQ8U/xkjAa4ZJAEzGSUH/xksAYsaBQEMGgYBwxoHJf8aLAGLGwYBDBsHAcMbCCP/GysBixwHAQwcCAHDHAkL/xwUAdocFQFcHBYBJhwbAQwcHAFAHB0BixweDP8cKgGLHQgBDB0JAcMdCgn/HRMBTh0eARkdHwGcHSAJ/x0pAYseCQEmHgoH/x4RAZweEgEMHiABQB4hB/8eKAHDHwkBix8KBv8fEAGLHyEBJh8iB/8fKQEmIAgBGSAJBv8gDwGcICIBMyAjBv8gKQGuIQgBiyEJBv8hDwEMISMBayEkBv8hKgEZIgcBDCIIBv8iDgFOIiQB2iIlBf8iKgF6IwcBTiMIBf8jDQHaIyQBTiMlBf8jKgHaJAcBnCQIBf8kDQFOJCUB2iQmBf8kKwEmJQcG/yUNAQwlJQF6JSYF/yUrAVwmBgEMJgcF/yYMAcMmJQFAJiYF/yYrAXonBgEzJwcF/ycMAYsnJQEZJyYF/ycrAa4oBgEzKAcF/ygMAWsoJgX/KCsBrikGATMpBwX/KQwBaykmBf8pKwGuKgYBMyoHBf8qDAFrKiYF/yorAa4rBgEzKwcF/ysMAWsrJgX/KysBriwGATMsBwX/LAwBiywlARksJgX/LCsBri0GAQwtBwX/LQwBwy0lAUAtJgX/LSsBei4HAdouCAX/Lg0BDC4lAYsuJgX/LisBTi8HAZwvCAX/Lw0BXC8lBv8vKwEmMAcBTjAIBf8wDQHaMCQBTjAlBf8wKgHaMQcBDDEIBv8xDgFOMSQB2jElBf8xKgF6MggBizIJBv8yDwEMMiMBazIkBv8yKgEZMwgBGTMJBv8zDwGuMyIBQDMjBv8zKQGLNAkBizQKBv80EAGLNCEBJjQiB/80KQEZNQkBizUKB/81EQGuNRIBDDUgAU41IQj/NSkBTjYIAYs2CQr/NhMBTjYeARk2HwGcNiAK/zYqAU43BwGLNwgM/zcUAdo3FQF6NxYBMzcbARk3HAFONx0BnDceDf83KwFOOAYBizgHJf84LAFOOQUBMzkGJv85LAHDOgYBTjoHBv86DQEmOg4BTjoPFP86IwGuOiQBDDolAYs6JgX/OisBwzosAQw7BwFOOwgE/zsMASY7DwEZOxABnDsREf87IgFOOyYBizsnBP87KwEMPAgBTjwJAv88CwEmPBEBMzwSAYs8Ewz/PB8B2jwgAVw8IQEMPCcBizwoAv88KgEmPQkBTj0KASY9EwEMPRQBTj0VAYs9FgGuPRcE/z0bAdo9HAGuPR0Baz0eASY9KAF6PSkBJg=="], "165": [30, "DwMBDA8ECf8PDQFcDxcJ/w8gAU4QBAGLEAUI/xANAa4QFgFAEBcJ/xAgAQwRBAFAEQUJ/xEOAQwRFgGLERcI/xEfAZwSBQn/Eg4BThIWCf8SHwFAEwUBehMGCP8TDgGcExUBMxMWCf8UBQEmFAYJ/xQPAQwUFQF6FBYI/xQeAYsVBgHDFQcI/xUPAUAVFQHaFRYI/xUeASYWBgFcFgcI/xYPAYsWFAEmFhUI/xYdAdoXBgEZFwcJ/xcUAVwXFQj/Fx0BXBgHAZwYCAj/GBABQBgUAcMYFQj/GB0BGRkHAU4ZCAj/GRABixkTARkZFAj/GRwBrhoICP8aEAHaGhMBXBoUCP8aHAFOGwgBixsJCP8bEQEmGxMBnBsUCP8bHAEMHAgBJhwJCP8cEQF6HBIBDBwTCP8cGwGLHQkB2h0KB/8dEQHaHRIBTh0TCP8dGwFAHgkBax4KCP8eEgGuHhMH/x4aAdofCQEZHwoQ/x8aAXogCgGuIAsP/yAaASYhCgFOIQsO/yEZAcMiCgEMIgsO/yIZAVwjCwGLIwwN/yMZARkkCwFAJAwM/yQYAZwlBgZrJQwM/yUYAa4lGQRrJR0BTiYGF/8mHQGuJwYX/ycdAa4oBhf/KB0BrikGF/8pHQGuKgYX/yodAa4rDQFrKw4I/ysWAa4sDQFrLA4I/ywWAa4tDQFrLQ4I/y0WAa4uDQFrLg4I/y4WAa4vBhf/Lx0BrjAGF/8wHQGuMQYX/zEdAa4yBhf/Mh0BrjMGF/8zHQGuNAYHazQNAa40Dgj/NBYB2jQXBms0HQFONQ0BazUOCP81FgGuNg0BazYOCP82FgGuNw0BazcOCP83FgGuOA0BazgOCP84FgGuOQ0BazkOCP85FgGuOg0BazoOCP86FgGuOw0BazsOCP87FgGuPA0BazwOCP88FgGu"], "166": [16, "DwcI/w8PATMQBwj/EA8BMxEHCP8RDwEzEgcI/xIPATMTBwj/Ew8BMxQHCP8UDwEzFQcI/xUPATMWBwj/Fg8BMxcHCP8XDwEzGAcI/xgPATMZBwj/GQ8BMxoHCP8aDwEzGwcI/xsPATMcBwj/HA8BMx0HCP8dDwEzHgcI/x4PATMfBwj/Hw8BMyAHCP8gDwEzIQcI/yEPATMiBwj/Ig8BMyMHCP8jDwEzJAcI/yQPATMlBwj/JQ8BMyYHCP8mDwEzLAcI/ywPATMtBwj/LQ8BMy4HCP8uDwEzLwcI/y8PATMwBwj/MA8BMzEHCP8xDwEzMgcI/zIPATMzBwj/Mw8BMzQHCP80DwEzNQcI/zUPATM2Bwj/Ng8BMzcHCP83DwEzOAcI/zgPATM5Bwj/OQ8BMzoHCP86DwEzOwcI/zsPATM8Bwj/PA8BMz0HCP89DwEzPgcI/z4PATM/Bwj/Pw8BM0AHCP9ADwEzQQcI/0EPATNCBwj/Qg8BM0MHCP9DDwEzRAcI/0QPATM="], "167": [35, "Dg4BDA4PAU4OEAGLDhEBrg4SBf8OFwGuDhgBiw4ZAU4OGgEZDwwBGQ8NAYsPDg3/DxsBnA8cATMQCwF6EAwR/xAdAXoRCQEMEQoBwxELE/8RHgHDER8BDBIIAQwSCQHDEgoV/xIfAa4TCAF6EwkX/xMgAWsUBwEZFAgZ/xQhARkVBwGLFQgK/xUSAXoVEwFAFRQBMxUVAUAVFgGLFRcK/xUhAWsWBwn/FhABrhYRAQwWFwEmFhgJ/xYhAdoXBgEmFwcJ/xcQAQwXGAEzFxkJ/xciARkYBgEzGAcI/xgPAXoYGQGuGBoI/xgiAUAZBgFrGQcI/xkPAUAZGQFcGRoI/xkiAWsaBgFrGgcI/xoPAUAaGQEzGhoI/xoiAWsbBgFAGwcI/xsPAXobGQEMGxoIMxsiARkcBgEzHAcI/xwPAdocEAEMHQYBDB0HCf8dEAHDHREBDB4HAcMeCAr/HhIBax4TAQwfBwFcHwgM/x8UAYsfFQEmIAcBDCAIDv8gFgHaIBcBeiAYASYhCAFAIQkQ/yEZAdohGgFOIRsBDCIJAU4iChL/IhwBayMJASYjChP/Ix0B2iMeASYkCAFAJAkW/yQfAU4lBwEmJQgY/yUgAU4mBwGuJggI/yYQAa4mERD/JiEBJicGATMnBwj/Jw8BaycRARknEgFcJxMBwycUDf8nIQGuKAYBiygHCP8oDwEMKBQBMygVAYsoFgz/KCIBJikGAcMpBwf/KQ4BwykWARkpFwGuKRgK/ykiAXoqBgj/Kg4BrioYAU4qGQn/KiIBrisGCP8rDgGuKxkBXCsaCf8sBgn/LBoB2iwbCP8tBgn/LQ8BMy0aAZwtGwj/LgYBri4HCP8uDwHaLhABGS4aAWsuGwj/LwYBei8HCv8vEQFOLxoBri8bCP8wBgFAMAcL/zASAdowEwFOMBoI/zAiAZwxBwHaMQgN/zEVAXoxFgEmMRkBTjEaCP8xIgFOMgcBMzIID/8yFwHaMhgBazIZCP8yIQHaMwgBejMJGP8zIQEzNAkBizQKFv80IAFONQoBTjULFP81HwFONgsBGTYMAYs2DRL/Nh8BTjcNARk3DgGLNw8R/zcgASY4DwEMOBABTjgRAZw4Eg7/OCAB2jkSAQw5EwFcORQB2jkVDP85IQFOOhUBTjoWAcM6Fwr/OiEBwzsXAVw7GAr/OyIBDDwYASY8GQn/PCIBMz0ZAYs9Ggj/PSIBTj4GCP8+DgGuPhkBTj4aCP8+IgFrPwYI/z8OAcM/GQEzPxoI/z8iAWtABgn/QA8BGUAZAWtAGgj/QCIBTkEGAa5BBwj/QQ8BekEZAdpBGgj/QSIBM0IGAWtCBwn/QhABXEIXAQxCGAGLQhkJ/0IiAQxDBgEZQwcK/0MRAdpDEgF6QxMBTkMUATNDFQFOQxYBekMXAdpDGAn/QyEBnEQHAa5ECBn/RCEBM0UHARlFCBj/RSABrkYIAU5GCRf/RiABGUcJAU5HChX/Rx8BJkgKATNICwHaSAwR/0gdAa5IHgEZSQwBTkkNAcNJDg3/SRsBw0kcAU5KDgEZSg8BXEoQAYtKEQGuShIF/0oXAa5KGAGLShkBXEoaARk="], "168": [30, "DgcBGQ4IAYsOCQHaDgoB/w4LAa4ODAFODhYBDA4XAWsOGAHDDhkB/w4aAcMOGwFrDhwBDA8GASYPBwb/Dw0Biw8VAQwPFgHDDxcF/w8cAcMPHQEMEAYBnBAHB/8QDgEzEBUBXBAWB/8QHQFrEQYI/xEOAWsRFQGuERYH/xEdAa4SBgj/Eg4BaxIVAa4SFgf/Eh0BrhMGAa4TBwf/Ew4BThMVAWsTFgf/Ex0BixQGASYUBwb/FA0BnBQVAQwUFgHDFBcF/xQcAcMUHQEMFQcBJhUIAZwVCQL/FQsB2hUMAWsVFgEMFRcBixUYA/8VGwGLFRwBDA=="], "169": [50, "DhUBDA4WAUAOFwF6DhgBrg4ZAdoOGgT/Dh4Bww4fAa4OIAFrDiEBMw8TATMPFAGcDxUO/w8jAYsPJAEmEBEBMxASAa4QExL/ECUBrhAmASYRDwEMERABnBERFv8RJwF6ESgBDBIOATMSDwf/EhYBrhIXAVwSGAEzEh4BDBIfATMSIAFrEiEBwxIiBv8SKAHDEikBJhMNAU4TDgb/ExQBaxMVARkTIgEmEyMBixMkBv8TKgEmFAwBThQNBf8UEgGcFBMBGRQkASYUJQGuFCYF/xQrASYVCwFOFQwF/xURAUAVJgFrFScF/xUsASYWCgEmFgsF/xYQASYWJwFOFigE/xYsAdoWLQEMFwkBDBcKAdoXCwT/Fw8BJhcYATMXGQVrFx4BQBcfAQwXKAFOFykE/xctAZwYCQF6GAoE/xgOASYYFgFrGBcB2hgYCP8YIAGcGCEBMxgpAU4YKgT/GC4BQBkIARkZCQT/GQ0BXBkUASYZFQHDGRYM/xkiAYsZIwEMGSoBixkrA/8ZLgHaGS8BDBoIAYsaCQP/GgwBrhoTASYaFA//GiMBwxoqAQwaKwHaGiwD/xovAWsbBwEZGwgE/xsMARkbEgEMGxMB2hsUBv8bGgOuGx0BwxseBv8bJAF6GysBThssA/8bLwHaHAcBehwIA/8cCwGLHBIBixwTBf8cGAFcHB4BGRwfAcMcIAX/HCUBGRwsAdocLQP/HDABTh0HBP8dCwEZHREBGR0SBf8dFwFAHSABwx0hBP8dJQFcHSwBTh0tA/8dMAGcHgYBMx4HA/8eCgHDHhEBeh4SBP8eFgGLHiABQB4hBP8eJQGuHiwBDB4tBP8eMQEMHwYBax8HA/8fCgFcHxEB2h8SBP8fFgEZHyABDB8hBP8fJQHaHy0Bix8uA/8fMQFAIAYBriAHA/8gCgEmIBABGSARBP8gFQHDICEF/yAtAU4gLgP/IDEBayEGBP8hEAEzIREE/yEVAXohIQUzIS0BJiEuA/8hMQGuIgYD/yIJAa4iEAFOIhEE/yIVAWsiLgP/IjEBwyMFATMjBgP/IwkBnCMQAWsjEQT/IxUBayMuAdojLwP/JAUBMyQGA/8kCQFrJBABayQRBP8kFQFrJC4BriQvA/8lBQEzJQYD/yUJAWslEAFrJREE/yUVAWslLgGuJS8D/yYFATMmBgP/JgkBayYQAWsmEQT/JhUBayYuAa4mLwP/JwUBMycGA/8nCQFrJxABaycRBP8nFQFrJy4BricvA/8oBQEzKAYD/ygJAa4oEAFrKBEE/ygVAWsoLgHaKC8D/ykGA/8pCQGuKRABTikRBP8pFQFrKS4D/ykxAcMqBgT/KhABMyoRBP8qFQF6KiEFMyotASYqLgP/KjEBrisGAa4rBwP/KwoBJisQAQwrEQT/KxUBwyshBf8rLQFOKy4D/ysxAWssBgFrLAcD/ywKAVwsEQHaLBIE/ywWARksIAEMLCEE/ywlAcMsLQGcLC4D/ywxATMtBgEmLQcD/y0KAcMtEQF6LRIE/y0WAYstIAFOLSEE/y0lAZwtLAEMLS0E/y4HAdouCAP/LgsBJi4RARkuEgX/LhcBTi4fAQwuIAHDLiEE/y4lAVwuLAFOLi0D/y4wAZwvBwF6LwgD/y8LAYsvEgF6LxMF/y8YAVwvHgEzLx8Bwy8gBf8vJQEMLywB2i8tA/8vMAFAMAcBGTAIBP8wDAEmMBIBDDATAdowFAb/MBoDrjAdAdowHgb/MCQBazArAU4wLAP/MC8B2jEIAYsxCQP/MQwBrjETASYxFA//MSMBrjEqAQwxKwT/MS8BTjIIARkyCQT/Mg0BXDIUASYyFQHDMhYM/zIiAXoyKgGLMisD/zIuAdozCQFrMwoE/zMOASYzFgFrMxcB2jMYCP8zIAGcMyEBMzMpAU4zKgT/My4BQDQKAcM0CwT/NA8BJjQYASY0GQFcNBoEazQeATM0HwEMNCgBTjQpBP80LQGcNQoBJjULBf81EAEmNScBTjUoBP81LAHDNS0BDDYLAUA2DAX/NhEBTjYmAXo2JwX/NiwBJjcMAU43DQX/NxIBnDcTARk3JAEzNyUBwzcmBf83KwEmOA0BTjgOBv84FAF6OBUBGTgiASY4IwGLOCQG/zgqASY5DgEmOQ8H/zkWAcM5FwFcORgBMzkeAQw5HwEzOSABazkhAcM5Igb/OSgBwzkpARk6DwEMOhABnDoRFv86JwFrOxEBMzsSAa47ExL/OyUBrjsmARk8EwEzPBQBnDwVDv88IwGLPCQBGT0VAQw9FgFAPRcBej0YAa49GQHaPRoE/z0eAcM9HwGuPSABaz0hATM="], "170": [25, "DgsBDA4MAVwODQGuDg4D/w4RAdoOEgGLDhMBMw8KAWsPCwn/DxQBiw8VAQwQCQGLEAoL/xAVAa4RCAFOEQkN/xEWAVwSCAHaEgkF/xIOAcMSDwF6EhABnBIRBv8TBwEmEwgF/xMNAWsTEQEzExIF/xMXATMUBwFOFAgE/xQMAdoUEgHDFBME/xQXAWsVBwEZFQgBQBUJAmsVCwGLFQwBehUSAXoVEwT/FRcBixYSAWsWEwT/FhcBrhcSAWsXEwT/FxcBrhgMATMYDQJrGA8DrhgSAdoYEwT/GBcBrhkJAQwZCgFrGQsM/xkXAa4aCAEMGgkBwxoKDf8aFwGuGwgBwxsJDv8bFwGuHAcBThwIBf8cDQHDHA4BQBwSAWscEwT/HBcBrh0HAYsdCAT/HQwB2h0NAQwdEgFrHRME/x0XAa4eBwGuHggE/x4MAVweEgFrHhME/x4XAa4fBwX/HwwBMx8SAWsfEwT/HxcBriAHAdogCAT/IAwBTiASAXogEwT/IBcBriEHAa4hCAT/IQwBwyENAQwhEAEMIREBeiESBf8hFwGuIgcBeiIIBv8iDgKuIhAH/yIXAa4jBwEZIwgP/yMXAa4kCAF6JAkJ/yQSAdokEwT/JBcB2iUJAYslCgf/JREBriUSAUAlEwX/JgoBTiYLAZwmDAP/Jg8BriYQAU4mEwX/JhgBMw=="], "171": [29, "IAwBriANBP8gEQGuIBYBGSAXBf8gHAFOIQsBQCEMBf8hEQFAIRYBriEXBP8hGwHaIgoBDCILAdoiDAT/IhAB2iIVAUAiFgX/IhsBayMKAWsjCwX/IxABTiMVAdojFgX/IxsBDCQJARkkCgX/JA8B2iQUAWskFQX/JBoBayUJAa4lCgX/JQ8BTiUTARklFAb/JRoBDCYIAUAmCQX/Jg4B2iYTAZwmFAX/JhkBaycHAQwnCAHaJwkF/ycOAU4nEgEzJxMG/ycZAQwoBwFrKAgF/ygNAdooEgHaKBMF/ygYAXopBgEZKQcG/ykNAWspEQFrKRIG/ykYARkqBgGuKgcG/yoNAQwqEAEZKhEG/yoXAYsrBQEzKwYG/ysMAWsrEAGcKxEG/ysXARksBQGuLAYG/ywMARksEAb/LBYBri0FATMtBgb/LQwBay0QAZwtEQb/LRcBGS4GAa4uBwb/Lg0BDC4QARkuEQb/LhcBiy8GARkvBwb/Lw0Bay8RAWsvEgb/LxgBGTAHAWswCAX/MA0B2jASAdowEwX/MBgBejEHAQwxCAHaMQkF/zEOAU4xEgEzMRMG/zEZAQwyCAFAMgkF/zIOAdoyEwGcMhQF/zIZAWszCQGuMwoF/zMPAU4zEwEZMxQG/zMaAQw0CQEZNAoF/zQPAdo0FAFrNBUF/zQaAWs1CgFrNQsF/zUQAU41FQHaNRYF/zUbAQw2CgEMNgsB2jYMBP82EAHaNhUBQDYWBf82GwFrNwsBQDcMBf83EQFANxYBrjcXBP83GwHaOAwBrjgNBP84EQGuOBYBGTgXBf84HAFO"], "172": [31, "JAcW/yUHFv8mBxb/JwcW/ygHFv8pBxAzKRcG/yoXBv8rFwb/LBcG/y0XBv8uFwb/LxcG/zAXBv8="], "173": [1, ""], "174": [50, "DhUBDA4WAUAOFwF6DhgBrg4ZAdoOGgT/Dh4Bww4fAa4OIAFrDiEBMw8TATMPFAGcDxUO/w8jAYsPJAEmEBEBMxASAa4QExL/ECUBrhAmASYRDwEMERABnBERFv8RJwF6ESgBDBIOATMSDwf/EhYBrhIXAVwSGAEzEh4BDBIfATMSIAFrEiEBwxIiBv8SKAHDEikBJhMNAU4TDgb/ExQBaxMVARkTIgEmEyMBixMkBv8TKgEmFAwBThQNBf8UEgGcFBMBGRQkASYUJQGuFCYF/xQrASYVCwFOFQwF/xURAUAVJgFrFScF/xUsASYWCgEmFgsF/xYQASYWJwFOFigE/xYsAdoWLQEMFwkBDBcKAdoXCwT/Fw8BJhcoAU4XKQT/Fy0BnBgJAXoYCgT/GA4BJhgSATMYEwr/GB0B2hgeAa4YHwFrGCABGRgpAU4YKgT/GC4BQBkIARkZCQT/GQ0BXBkSATMZEw7/GSEBrhkiARkZKgGLGSsD/xkuAdoZLwEMGggBixoJA/8aDAGuGhIBMxoTEP8aIwEmGioBDBorAdoaLAP/Gi8BaxsHARkbCAT/GwwBGRsSATMbExH/GyQBGRsrAU4bLAP/Gy8B2hwHAXocCAP/HAsBixwSATMcEwT/HBcBixwYBjMcHgF6HB8F/xwkAa4cLAHaHC0D/xwwAU4dBwT/HQsBGR0SATMdEwT/HRcBax0fAQwdIAHaHSEE/x0lARkdLAFOHS0D/x0wAZweBgEzHgcD/x4KAcMeEgEzHhME/x4XAWseIAFOHiEE/x4lAVweLAEMHi0E/x4xAQwfBgFrHwcD/x8KAVwfEgEzHxME/x8XAWsfIAEZHyEE/x8lAWsfLQGLHy4D/x8xAUAgBgGuIAcD/yAKASYgEgEzIBME/yAXAWsgIQT/ICUBayAtAU4gLgP/IDEBayEGBP8hEgEzIRME/yEXAWshIAEZISEE/yElAWshLQEZIS4D/yExAa4iBgP/IgkBriISATMiEwT/IhcBayIgAWsiIQT/IiUBTiIuA/8iMQHDIwUBMyMGA/8jCQGcIxIBMyMTBP8jFwFrIx8BTiMgBf8jJQEMIy4BwyMvA/8kBQEzJAYD/yQJAWskEgEzJBME/yQXAYskGAUzJB0BXCQeAcMkHwX/JCQBXCQuAa4kLwP/JQUBMyUGA/8lCQFrJRIBMyUTEP8lIwF6JS4BriUvA/8mBQEzJgYD/yYJAWsmEgEzJhMP/yYiAXomLgGuJi8D/ycFATMnBgP/JwkBaycSATMnExD/JyMBeicuAa4nLwP/KAUBMygGA/8oCQGuKBIBMygTEf8oJAFAKC4BwygvA/8pBgP/KQkBrikSATMpEwT/KRcBaykeAUApHwGuKSAE/ykkAdopLgP/KTEBwyoGBP8qEgEzKhME/yoXAWsqIAGuKiEE/yolASYqLQEmKi4D/yoxAa4rBgGuKwcD/ysKASYrEgEzKxME/ysXAWsrIAFOKyEE/yslAVwrLQFOKy4D/ysxAWssBgFrLAcD/ywKAVwsEgEzLBME/ywXAWssIAEzLCEE/ywlAWssLQGcLC4D/ywxATMtBgEmLQcD/y0KAcMtEgEzLRME/y0XAWstIAEzLSEE/y0lAWstLAEMLS0E/y4HAdouCAP/LgsBJi4SATMuEwT/LhcBay4gATMuIQT/LiUBay4sAU4uLQP/LjABnC8HAXovCAP/LwsBiy8SATMvEwT/LxcBay8gATMvIQT/LyUBay8sAdovLQP/LzABQDAHARkwCAT/MAwBJjASATMwEwT/MBcBazAgAQwwIQT/MCUBejArAU4wLAP/MC8B2jEIAYsxCQP/MQwBrjESATMxEwT/MRcBazEhBP8xJQGuMSoBDDErBP8xLwFOMggBGTIJBP8yDQFcMhIBMzITBP8yFwFrMiEF/zIqAZwyKwP/Mi4B2jMJAWszCgT/Mw4BJjMpAVwzKgT/My4BQDQKAcM0CwT/NA8BJjQoAU40KQT/NC0BnDUKASY1CwX/NRABJjUnAU41KAT/NSwBwzUtAQw2CwFANgwF/zYRAU42JgF6NicF/zYsASY3DAFONw0F/zcSAZw3EwEZNyQBMzclAcM3JgX/NysBJjgNAU44Dgb/OBQBejgVARk4IgEmOCMBizgkBv84KgEmOQ4BJjkPB/85FgHDORcBXDkYATM5HgEMOR8BMzkgAWs5IQHDOSIG/zkoAcM5KQEZOg8BDDoQAZw6ERb/OicBazsRATM7EgGuOxMS/zslAa47JgEZPBMBMzwUAZw8FQ7/PCMBizwkARk9FQEMPRYBQD0XAXo9GAGuPRkB2j0aBP89HgHDPR8Brj0gAWs9IQEz"], "175": [29, "DwgBJg8JEjMQCAGuEAkS/xEIAa4RCRL/EggBrhIJEv8TCAGuEwkS/xQIAa4UCRL/"], "176": [25, "DgsBDA4MAVwODQGuDg4D/w4RAa4OEgFODhMBDA8KAUAPCwj/DxMB2g8UATMQCQFOEAoL/xAVAU4RCAFAEQkN/xEWATMSBwEMEggG/xIOA64SEQX/EhYB2hMHAVwTCAT/EwwBwxMNASYTEQEmExIF/xMXAUAUBwGuFAgE/xQMASYUEgEzFBME/xQXAYsVBwT/FQsBnBUTAcMVFAP/FRcBrhYHBP8WCwFrFhMBrhYUA/8WFwGuFwcE/xcLAZwXEwHDFxQD/xcXAa4YBwHDGAgE/xgMARkYEgEzGBME/xgXAYsZBwFrGQgE/xkMAcMZDQEZGREBJhkSBf8ZFwFOGgcBGRoIBv8aDgGuGg8BaxoQAa4aEQX/GhYB2hsIAVwbCQ3/GxYBMxwJAYscCgv/HBUBTh0KAU4dCwn/HRQBQB4LAQweDAFcHg0Brh4OA/8eEQGuHhIBXB4TAQw="], "177": [30, "FQ4BrhUPB/8WDgGuFg8H/xcOAa4XDwf/GA4BrhgPB/8ZDgGuGQ8H/xoOAa4aDwf/Gw4BrhsPB/8cDgGuHA8H/x0OAa4dDwf/Hg4Brh4PB/8fDgGuHw8H/yAGGP8hBhj/IgYY/yMGGP8kBhj/JQYY/yYGGP8nBghrJw4B2icPB/8nFghrKA4BrigPB/8pDgGuKQ8H/yoOAa4qDwf/Kw4BrisPB/8sDgGuLA8H/y0OAa4tDwf/Lg4Bri4PB/8vDgGuLw8H/zAOAa4wDwf/MQ4BrjEPB/8yDgF6Mg8HrjUGATM1BxZrNR0BMzYGAWs2Bxb/Nh0BazcGAWs3Bxb/Nx0BazgGAWs4Bxb/OB0BazkGAWs5Bxb/OR0BazoGAWs6Bxb/Oh0BazsGAWs7Bxb/Ox0BazwGAWs8Bxb/PB0Baw=="], "178": [21, "DgkBMw4KAYsOCwHaDgwD/w4PAa4OEAF6DhEBGQ8HAQwPCAGLDwkJ/w8SAXoPEwEMEAcBwxAIC/8QEwHDEQYBehEHDf8RFAFrEgUBGRIGD/8SFQEMEwUBehMGBv8TDAFOEw0BMxMOAWsTDwb/ExUBQBQFAcMUBgX/FAsBaxQPAcMUEAX/FBUBaxUFBv8VCwEzFQ8BaxUQBf8VFQFrFgUGaxYPAZwWEAX/FhUBaxcOAQwXDwb/FxUBXBgOAWsYDwb/GBUBGRkNASYZDgb/GRQBrhoMAQwaDQHaGg4G/xoUASYbCwEMGwwBwxsNBv8bEwFOHAoBDBwLAcMcDAb/HBIBix0KAa4dCwb/HREBeh4JAYseCgb/HhABTh8IAYsfCQb/Hw8BTiAHAYsgCAb/IA4BeiEGAXohBwb/IQ0B2iEOCDMiBQFOIgYQ/yMFAa4jBhD/JAUBriQGEP8lBQGuJQYQ/yYFAa4mBhD/"], "179": [21, "DgkBTg4KAZwOCwHaDgwD/w4PAa4OEAGLDhEBQA8HASYPCAHaDwkJ/w8SAcMPEwEmEAYBQBAHDf8QFAEmEQUBDBEGD/8RFQEMEgUBaxIGD/8SFQFcEwUBrhMGBf8TCwHDEwwBQBMNATMTDgFOEw8G/xMVAZwUBQb/FAsBQBQPAXoUEAX/FBUBrhUPAWsVEAX/FRUBrhYPAYsWEAX/FhUBXBcKAQwXCwMzFw4BehcPBv8XFQEMGAoBMxgLCf8YFAEmGQoBMxkLB/8ZEgGcGRMBGRoKATMaCwj/GhMBehoUAQwbCgEzGwsJ/xsUAcMcDgEmHA8BwxwQBf8cFQFrHQ8BQB0QBf8dFQHaHhAG/x8EATMfBQb/Hw8BDB8QBv8gBAEmIAUG/yALATMgDwFOIBAG/yEFB/8hDAFOIQ0BMyEOAUAhDwb/IRUB2iIFAYsiBg//IhUBayMFARkjBg//IxUBDCQGAU4kBw3/JBQBJiUHASYlCAHaJQkJ/yUSAa4lEwEZJgkBQCYKAYsmCwHaJgwD/yYPAa4mEAF6JhEBJg=="], "180": [21, "DQsBDA0MCf8NFQGcDgsBiw4MCP8OFAHDDhUBDA8KATMPCwn/DxQBDBAKAcMQCwj/EBMBJhEJAVwRCgj/ERIBMxIIARkSCQj/EhEBThMIAZwTCQf/ExABehQHATMUCAf/FA8BixUHAdoVCAb/FQ4BwxYGAWsWBwb/Fg0BwxYOAQw="], "181": [35, "GwcJ/xsYAWsbGQj/GyEBMxwHCf8cGAFrHBkI/xwhATMdBwn/HRgBax0ZCP8dIQEzHgcJ/x4YAWseGQj/HiEBMx8HCf8fGAFrHxkI/x8hATMgBwn/IBgBayAZCP8gIQEzIQcJ/yEYAWshGQj/ISEBMyIHCf8iGAFrIhkI/yIhATMjBwn/IxgBayMZCP8jIQEzJAcJ/yQYAWskGQj/JCEBMyUHCf8lGAFrJRkI/yUhATMmBwn/JhgBayYZCP8mIQEzJwcJ/ycYAWsnGQj/JyEBMygHCf8oGAFrKBkI/yghATMpBwn/KRgBaykZCP8pIQEzKgcJ/yoYAWsqGQj/KiEBMysHCf8rGAFrKxkI/yshATMsBwn/LBgBaywZCP8sIQEzLQcJ/y0YAWstGQj/LSEBMy4HCf8uGAFrLhkI/y4hATMvBwn/LxgBay8ZCP8vIQEzMAcJ/zAYAWswGQj/MCEBMzEHCf8xGAFrMRkI/zEhATMyBwn/MhABGTIYAWsyGQj/MiEBMzMHCf8zEAFAMxgBazMZCP8zIQEzNAcJ/zQQAYs0FwEMNBgB2jQZCP80IQEzNQcK/zURASY1FgEMNRcBizUYCf81IQEzNgcL/zYSAYs2EwJrNhUBejYWC/82IQEzNwca/zchATM4Bxr/OCEBMzkHGv85IQEzOgca/zohATM7Bxr/OyEBMzwHEf88GAEmPBkB2jwaB/88IQEzPQcJ/z0QATM9EQGcPRID/z0VAcM9FgFrPRcBDD4HCf8/Bwn/QAcJ/0EHCf9CBwn/QwcJ/0QHCf9FBwn/RgcJ/0cHCf9IBwn/SQcJ/w=="], "182": [28, "Dw0BJg8OAWsPDwGuDxAL/xALASYQDAGuEA0O/xEKAWsRCxD/EgkBixIKEf8TCAFrEwkS/xQHASYUCBP/FQcBrhUIE/8WBgEmFgcU/xcGAXoXBxT/GAYB2hgHFP8ZBQEZGQYV/xoFATMaBhX/GwUBXBsGFf8cBQFrHAYV/x0FAWsdBhX/HgUBax4GFf8fBQFcHwYV/yAFATMgBhX/IQUBGSEGFf8iBgHaIgcU/yMGAYsjBxT/JAYBJiQHFP8lBwGuJQgT/yYHASYmCBP/JwgBaycJEv8oCQGLKAoR/ykKAWspCxD/KgsBMyoMAa4qDQ7/Kw0BJisOAWsrDwGuKxAL/ywUAa4sFQb/LRQBri0VBv8uFAGuLhUG/y8UAa4vFQb/MBQBrjAVBv8xFAGuMRUG/zIUAa4yFQb/MxQBrjMVBv80FAGuNBUG/zUUAa41FQb/NhQBrjYVBv83FAGuNxUG/zgUAa44FQb/ORQBrjkVBv86FAGuOhUG/zsUAa47FQb/PBQBrjwVBv8="], "183": [18, "IgkBGSIKAWsiCwGuIgwBnCINAVwiDgEZIwgBTiMJBv8jDwFAJAcBJiQICP8kEAEZJQcBiyUICP8lEAF6JgcBriYICP8mEAGuJwcBricICP8nEAGuKAcBnCgICP8oEAGLKQcBTikICP8pEAEzKggBiyoJBv8qDwF6KwkBTisKAcMrCwL/Kw0BwysOAU4="], "184": [16, "PQYBMz0HBv89DQEzPgYBXD4HBv8+DQEzPwYBej8HB/8/DgF6Pw8BDEAGAa5ABwj/QA8Bw0EGAWtBBwGcQQgI/0EQAVxCCAEMQgkB2kIKBv9CEAGuQwkBa0MKBv9DEAHaRAkBa0QKB/9FCQGLRQoG/0UQAcNGBwEmRggBa0YJB/9GEAGLRwcBrkcICP9HEAFASAcBrkgIB/9IDwGuSQcBrkkIBv9JDgHDSQ8BDEoHAa5KCAX/Sg0Bi0oOAQxLBwF6SwgB/0sJAdpLCgGuSwsBXEsMARk="], "185": [21, "Dw8BQA8QAYsPEQH/EAwBGRANAXoQDgHaEA8D/xEJAQwRCgFOEQsBwxEMBv8SBwEzEggBixIJCf8TBwGuEwgK/xQHAa4UCAr/FQcBrhUICv8WBwGuFggD/xYLAcMWDAb/FwcBehcIAWsXCQEmFwsBMxcMBv8YCwEzGAwG/xkLATMZDAb/GgsBMxoMBv8bCwEzGwwG/xwLATMcDAb/HQsBMx0MBv8eCwEzHgwG/x8LATMfDAb/IAsBMyAMBv8hCwEzIQwG/yILATMiDAb/IwsBMyMMBv8kCwEzJAwG/yULATMlDAb/JgsBMyYMBv8nCwEzJwwG/w=="], "186": [26, "DgwBTg4NAZwODgP/DhEB2g4SAYsOEwFADwoBJg8LAdoPDAj/DxQBrg8VARkQCQFOEAoM/xAWASYRCAEmEQkN/xEWAdoRFwEMEggBrhIJBf8SDgHaEg8CixIRBv8SFwF6EwcBMxMIBf8TDQGLExEBDBMSAcMTEwX/ExgBGRQHAZwUCAT/FAwBwxQSAQwUEwX/FBgBXBUHBf8VDAFOFRMBixUUBP8VGAGuFgYBJhYHBf8WDAEMFhMBQBYUBf8XBgEzFwcF/xcTARkXFAX/FxkBDBgGAVwYBwT/GAsBrhgUBf8YGQEzGQYBaxkHBP8ZCwGuGRQF/xkZATMaBgFrGgcE/xoLAa4aFAX/GhkBMxsGAWsbBwT/GwsBrhsUBf8bGQEzHAYBXBwHBP8cCwGuHBQF/xwZATMdBgEzHQcE/x0LAdodEwEMHRQF/x0ZAQweBgEmHgcF/x4MAQweEwEzHhQF/x8HBf8fDAFOHxMBeh8UBP8fGAGuIAcBnCAIBP8gDAGuIBIBDCATBf8gGAFcIQcBMyEIBf8hDQGLIREBDCESAZwhEwX/IRgBGSIIAa4iCQX/Ig4B2iIPAnoiEQHaIhIF/yIXAYsjCAEmIwkN/yMWAdojFwEMJAkBTiQKDP8kFgEmJQoBJiULAdolDAj/JRQBwyUVARkmDAFOJg0BnCYOA/8mEQHaJhIBnCYTAUA="], "187": [29, "IAUBGSAGBf8gCwFrIBABMyARBf8gFgEzIQYBiyEHBf8hDAEZIREBriESBP8hFgHaIgYBGSIHBf8iDAGLIhEBTiISBf8iFwFcIwcBiyMIBf8jDQEzIxIB2iMTBf8jGAEMJAcBMyQIBf8kDQGuJBIBTiQTBf8kGAGLJQgBriUJBf8lDgFOJRMB2iUUBf8lGQEmJggBMyYJBv8mDwEMJhMBayYUBf8mGQGuJwkBwycKBf8nDwFrJxMBDCcUBv8nGgFAKAkBTigKBv8oEAEZKBQBaygVBf8oGgHaKBsBDCkKAdopCwX/KRABnCkUAQwpFQb/KRsBayoKAU4qCwb/KhEBMyoVAYsqFgb/KhwBGSsLBv8rEQHaKxUBGSsWBv8rHAGLLAsBaywMBv8sEgFOLBYBiywXBv8sHQEmLQsBiy0MBv8tEgEzLRYBri0XBv8tHQEZLgoBGS4LBv8uEQGcLhUBMy4WBv8uHAFrLwoBiy8LBv8vEQEMLxUBri8WBf8vGwHDMAkBGTAKBv8wEAFcMBQBMzAVBv8wGwEzMQkBizEKBf8xDwHDMRQBrjEVBf8xGgGLMggBGTIJBv8yDwEmMhMBMzIUBv8yGgEMMwgBizMJBf8zDgF6MxMBrjMUBf8zGQFONAcBGTQIBv80DgEMNBIBMzQTBf80GAGuNQcBizUIBf81DQFANRIBrjUTBf81GAEmNgYBGTYHBf82DAGuNhEBMzYSBf82FwFrNwYBizcHBf83DAEZNxEBrjcSBP83FgHaNxcBDDgFARk4BgX/OAsBazgQATM4EQX/OBYBQA=="], "188": [40, "Dw4BTg8PAZwPEAGuEAsBJhAMAYsQDQP/EBABrhEIARkRCQFcEQoB2hELBf8REAGuEgYBThIHAa4SCAj/EhABrhMGCv8TEAGuFAYK/xQQAa4UHgGcFB8BaxUGCv8VEAGuFR0BMxUeAv8VIAHaFSEBQBYGA/8WCQHDFgoBixYLBf8WEAGuFh0BwxYeBP8WIgFrFwYBixcHAUAXCAEMFwoBMxcLBf8XEAGuFxwBThcdBf8XIgEZGAoBMxgLBf8YEAGuGBwB2hgdBP8YIQFrGQoBMxkLBf8ZEAGuGRsBXBkcBf8ZIQEMGgoBMxoLBf8aEAGuGhoBDBobBf8aIAFrGwoBMxsLBf8bEAGuGxoBaxsbBP8bHwHaGyABDBwKATMcCwX/HBABrhwZAQwcGgX/HB8BTh0KATMdCwX/HRABrh0ZAYsdGgT/HR4B2h4KATMeCwX/HhABrh4YARkeGQX/Hh4BQB8KATMfCwX/HxABrh8YAZwfGQT/Hx0BriAKATMgCwX/IBABriAXATMgGAX/IB0BMyEKATMhCwX/IRABriEXAa4hGAT/IRwBriIKATMiCwX/IhABriIWATMiFwX/IhwBGSMKATMjCwX/IxABriMWAdojFwT/IxsBiyQKATMkCwX/JBABriQVAU4kFgX/JBsBGSQfATMkIAb/JCYBMyUKATMlCwX/JRABriUVAdolFgT/JRoBayUfAa4lIAb/JSYBMyYKATMmCwX/JhABriYUAWsmFQX/JhoBDCYeAU4mHwf/JiYBMycKATMnCwX/JxABricTAQwnFAX/JxkBaycdAQwnHgj/JyYBMygTAWsoFAT/KBgB2igdAWsoHgj/KCYBMykSARkpEwX/KRgBTikcARkpHQn/KSYBMyoSAYsqEwT/KhcB2iocAZwqHQn/KiYBMysRARkrEgX/KxcBMysbATMrHAr/KyYBMywRAZwsEgT/LBYBriwbAcMsHAP/LB8BriwgBv8sJgEzLRABMy0RBf8tFgEzLRoBTi0bBP8tHwFALSAG/y0mATMuEAGuLhEE/y4VAZwuGQEMLhoE/y4eAdouIAb/LiYBMy8PAUAvEAX/LxUBGS8ZAWsvGgT/Lx4BTi8gBv8vJgEzMA8B2jAQBP8wFAGLMBgBGTAZBP8wHQHaMCAG/zAmATMxDgFOMQ8F/zEUARkxGAGuMRkE/zEdAU4xIAb/MSYBMzINAQwyDgHaMg8E/zITAWsyFwEzMhgF/zIdAzMyIAb/MiYBXDInATMyKAEMMw0BazMOBf8zEwEMMxcB2jMYEP8zKAEzNAwBDDQNBf80EgFrNBcR/zQoATM1DAFrNQ0E/zURAdo1FxH/NSgBMzYLAQw2DAX/NhEBTjYXAa42GBD/NigBMzcMAQw3DQF6Nw4C/zcQAdo3FwGuNxgQ/zcoATM4DgEZOA8BrjgQATM4IAb/OCYBMzkgBv85JgEzOiAG/zomATM7IAb/OyYBMzwgBv88JgEz"], "189": [42, "Dw0BGQ8OAWsPDwHaDxABaxAKAQwQCwFOEAwBrhANA/8QEAFrEQgBQBEJAYsRCgb/ERABaxIFAQwSBgF6EgcB2hIICP8SEAFrEwUBMxMGCv8TEAFrFAUBMxQGCv8UEAFrFB0BwxQeAU4VBQEzFQYK/xUQAWsVHAFOFR0C/xUfAcMVIAEzFgUBMxYGA/8WCQGcFgoB2hYLBf8WEAFrFhsBDBYcBf8WIQFOFwUBJhcGAWsXBwEmFwoBrhcLBf8XEAFrFxsBaxccBf8XIQEMGAoBrhgLBf8YEAFrGBoBDBgbBf8YIAFOGQoBrhkLBf8ZEAFrGRoBehkbBP8ZHwHaGgoBrhoLBf8aEAFrGhkBGRoaBf8aHwFOGwoBrhsLBf8bEAFrGxkBixsaBP8bHgGuHAoBrhwLBf8cEAFrHBgBJhwZBf8cHgEzHQoBrh0LBf8dEAFrHRgBrh0ZBP8dHQGuHgoBrh4LBf8eEAFrHhcBMx4YBf8eHQEmHwoBrh8LBf8fEAFrHxcBrh8YBP8fHAGLIAoBriALBf8gEAFrIBYBTiAXBf8gHAEZIQoBriELBf8hEAFrIRYB2iEXBP8hGwF6IgoBriILBf8iEAFrIhUBTiIWBf8iGwEMIwoBriMLBf8jEAFrIxQBDCMVBf8jGgFrJAoBriQLBf8kEAFrJBQBayQVBf8kGgEMJB4BTiQfAZwkIAT/JCQBriQlAVwkJgEMJQoBriULBf8lEAFrJRMBDCUUBf8lGQFOJRwBGSUdAcMlHgn/JScBXCYKAa4mCwX/JhABayYTAYsmFAT/JhgB2iYbARkmHAz/JigBeicKAa4nCwX/JxABaycSARknEwX/JxgBTicbAcMnHA3/JykBMygSAYsoEwT/KBcBrigaAU4oGw7/KCkBrikRATMpEgX/KRcBMykaAcMpGwX/KSABwykhAUApIgEzKSMBnCkkBv8pKgEMKhEBrioSBP8qFgGuKhkBDCoaBv8qIAEzKiMBDCokBv8qKgEzKxABMysRBf8rFgEmKxkBMysaBv8rJAGuKyUF/ysqATMsEAHDLBEE/ywVAYssGQEZLBoFaywfAU4sJAb/LCoBMy0PAU4tEAX/LRUBGS0jAUAtJAb/LSoBJi4PAdouEAT/LhQBei4jAcMuJAX/LikB2i8OAVwvDwX/LxQBDC8iAVwvIwb/LykBazANAQwwDgX/MBMBazAhASYwIgb/MCgB2jApAQwxDQFrMQ4F/zETAQwxIAEmMSEH/zEoASYyDAEMMg0F/zISAU4yHwEmMiAH/zInAU4zDAGLMw0E/zMRAdozHgEMMx8H/zMmAU40CwEZNAwF/zQRAU40HQEMNB4BwzQfBv80JQEmNQsBnDUMBP81EAGuNRwBDDUdAcM1Hgb/NSQBJjYKARk2CwX/NhABMzYbAQw2HAHDNh0G/zYjAUA3CwEZNwwBizcNAv83DwGuNxsBwzccBv83IgGcNyMHMzcqASY4DQEzOA4BrjgPASY4GgGLOBsP/zgqAa45GhD/OSoBrjoaEP86KgGuOxoQ/zsqAa48GhD/PCoBrg=="], "190": [45, "DwoBMw8LAYsPDAHDDw0D/w8QAcMPEQGcDxIBTg8TAQwQCAEMEAkBrhAKCv8QFAFAEQcBDBEIAdoRCQz/ERUBThIHAa4SCA7/EhYBMxMGATMTBw//ExYBnBQGAWsUBwb/FA0BXBQOATMUDwFAFBABwxQRBv8UIgFrFCMBehQkAQwVBgGuFQcF/xUMAXoVEAFAFREG/xUhARkVIgP/FSUBXBYQATMWEQb/FiEBixYiBP8WJgGcFxABThcRBf8XFgGcFyABGRchBf8XJgEzGAwDMxgPAVwYEAb/GBYBMxggAa4YIQT/GCUBrhkMCf8ZFQFOGR8BMxkgBf8ZJQEmGgwH/xoTAcMaFAEzGh8BrhogBP8aJAGLGwwI/xsUAa4bFQEZGx4BThsfBf8bJAEZHAwK/xwWARkcHgHaHB8E/xwjAXodDwEZHRABix0RBf8dFgGuHR0BTh0eBf8dIwEMHhABDB4RBv8eFwEZHhwBDB4dBf8eIgFrHxEBrh8SBf8fFwEzHxwBax8dBf8fIgEMIAYGriAMASYgEQHDIBIF/yAXATMgGwEMIBwF/yAhAU4hBgb/IQwBayEQARkhEQb/IRcBMyEbAXohHAT/ISAB2iIGAa4iBwb/Ig0BXCIOAjMiEAHDIhEG/yIXARkiGgEZIhsF/yIgAU4jBgFcIwcP/yMWAa4jGgGLIxsE/yMfAa4kBgEMJAcB2iQIDv8kFgEzJBkBJiQaBf8kHwEzJCMBDCQkAdokJQX/JCoBayUHASYlCA3/JRUBTiUZAa4lGgT/JR4BriUjAWslJAb/JSoBayYIARkmCQGuJgoJ/yYTAdomFAEzJhgBMyYZBf8mHgEmJiIBGSYjB/8mKgFrJwoBMycLAXonDAHDJw0D/ycQAcMnEQGLJxIBQCcYAa4nGQT/Jx0BiyciAYsnIwf/JyoBaygXAU4oGAX/KB0BGSghATMoIgj/KCoBaykXAdopGAT/KRwBeikhAa4pIgj/KSoBayoWAVwqFwX/KhwBDCogAU4qIQn/KioBaysVAQwrFgX/KxsBaysfAQwrIAHaKyEJ/ysqAWssFQFrLBYF/ywbAQwsHwFrLCAE/ywkAdosJQX/LCoBay0UAQwtFQX/LRoBTi0eARktHwT/LSMBiy0kAa4tJQX/LSoBay4UAYsuFQT/LhkB2i4eAZwuHwT/LiMBGS4kAa4uJQX/LioBay8TARkvFAX/LxkBTi8dATMvHgT/LyIBiy8kAa4vJQX/LyoBazATAYswFAT/MBgBrjAdAcMwHgT/MCIBGTAkAa4wJQX/MCoBazESATMxEwX/MRgBMzEcAU4xHQT/MSEBizEkAa4xJQX/MSoBazISAa4yEwT/MhcBrjIbAQwyHAX/MiEBazIiAjMyJAHDMiUF/zIqAYsyKwEzMiwBGTMRATMzEgX/MxcBJjMbAWszHBD/MywBazQRAcM0EgT/NBYBizQbAa40HBD/NCwBazUQAU41EQX/NRYBGTUbAWs1HBD/NSwBazYQAa42EQT/NhUBejYbAWs2HBD/NiwBazcRAWs3EgP/NxUBDDcbAWs3HBD/NywBazgSAQw4EwGLOBQBazgkAa44JQX/OCoBazkkAa45JQX/OSoBazokAa46JQX/OioBazskAa47JQX/OyoBazwkAa48JQX/PCoBaw=="], "191": [29, "Gw8BQBsQAa4bEQL/GxMBwxsUAU4cDgFOHA8G/xwVAYsdDQEZHQ4I/x0WAUAeDQFrHg4I/x4WAZwfDQGuHw4J/yANAa4gDgj/IBYB2iENAWshDgj/IRYBnCINARkiDgj/IhYBQCMOAU4jDwb/IxUBiyQPAUAkEAGuJBEC/yQTAcMkFAFOKg4BwyoPB/8rDgf/KxUBriwOB/8sFQGuLQ0BMy0OB/8tFQGuLg0Bei4OB/8uFQFrLwwBGS8NCP8vFQFAMAwBrjANCP8wFQEMMQsBizEMCP8xFAGLMgoBejILCf8yFAEMMwkBTjMKCf8zEwFONAgBMzQJCf80EgGLNQcBGTUICf81EQGLNgcBrjYICP82EAHDNwYBMzcHCf83EAEMOAYBrjgHCP84DwFAOQUBJjkGCP85DgGuOgUBXDoGCP86DgFOOwUBizsGCP87DgEZPAUBrjwGCP88FQGuPBYI/z0FAa49Bgj/PRUI/z0dAdo+BQGuPgYI/z4OASY+FAEZPhUI/z4dAa4/BQFrPwYI/z8OAU4/FAFrPxUI/z8dAYtABQFcQAYI/0AOAdpADwEMQBMBJkAUCf9AHQFOQQUBGUEGCf9BDwHaQRABa0ERAUBBEgF6QRMK/0EdAQxCBgHDQgcV/0IcAYtDBgFAQwcV/0McARlEBwGuRAgT/0QbAWtFBwEMRQgBw0UJEf9FGgGLRggBDEYJAa5GCg//RhkBekcKAU5HCwHaRwwL/0cXAa5HGAEzSAwBQEgNAXpIDgGuSA8E/0gTAdpIFAGuSBUBa0gWASY="], "192": [38, "AgoBDAILAcMCDAj/AhQBwwMLASYDDAn/AxUBXAQMASYEDQn/BBYBDAUNAU4FDgj/BRYBnAYOAVwGDwj/BhcBMwcPAYsHEAf/BxcB2gcYAQwIEAGuCBEH/wgYAWsJEAEMCREBwwkSB/8JGQEZChEBGQoSB/8KGQGuCxIBJgsTB/8LGgFODxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "193": [38, "AhcBQAIYCf8CIQFOAxYBDAMXAdoDGAj/AyABegQWAWsEFwj/BB8BiwUVARkFFgj/BR4BwwUfAQwGFQGuBhYH/wYdAcMGHgEMBxQBTgcVCP8HHQEmCBMBDAgUCP8IHAEmCRMBegkUB/8JGwFOChIBMwoTB/8KGgFrCxIBwwsTBv8LGQGLDxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "194": [38, "AxMBrgMUBf8DGQEmBBIBiwQTB/8EGgEmBREBiwUSCf8FGwEmBhABiwYRC/8GHAEmBw8BiwcQBv8HFgHaBxcG/wcdARkIDgFrCA8G/wgVAU4IFgEMCBcB2ggYBf8IHQHDCB4BDAkNAU4JDgb/CRQBegkXASYJGAb/CR4BwwkfAQwKDAFOCg0G/woTAYsKGAEmChkG/wofAcMKIAEMCwsBQAsMBv8LEgGuCxkBTgsaBv8LIAHDDxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "195": [38, "BA8BMwQQAZwEEQL/BBMBwwQUAWsEFQEMBBsBiwQcBP8EIAEzBQ4BTgUPB/8FFgFrBRcBDAUaAQwFGwX/BSABMwYNAUAGDgr/BhgCrgYaBv8GIAEMBw0B2gcOEf8HHwHDCAwBTggNEv8IHwFOCQwBnAkNBf8JEgHDCRMBrgkUCv8JHgGuCgwB2goNBP8KEQFcChUBTgoWAdoKFwb/Ch0BwwoeAQwLDAX/CxYBDAsXAVwLGAHDCxkC/wsbAcMLHAFrDxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "196": [38, "AwwBawMNAcMDDgH/Aw8B2gMQAXoDEQEMAxsBQAMcAa4DHQL/Ax8BiwMgASYECwHDBAwF/wQRAcMEEgEMBBoBegQbBv8EIQEmBQoBTgULB/8FEgGLBRkBGQUaB/8FIQHaBgoBnAYLCP8GGQFcBhoI/wYiASYHCgGuBwsI/wcZAWsHGgj/ByIBJggKAVwICwf/CBIBiwgZASYIGgf/CCEB2gkLAcMJDAb/CRIBGQkaAXoJGwb/CSEBQAoLAQwKDAFrCg0B2goOAv8KEAGLChEBGQobAU4KHAHDCh0C/wofAZwKIAEmDxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "197": [38, "ABIBDAATAWsAFAHDABUD/wAYAZwAGQEzAREBMwESCP8BGgGcARsBDAIQASYCEQr/AhsBrgMQAdoDEQP/AxQBawMVAQwDFwEmAxgBwwMZA/8DHAFcBA8BTgQQA/8EEwFrBBgBDAQZAdoEGgL/BBwB2gUPAXoFEAP/BRMBDAUZAWsFGgP/BR0BGQYPAa4GEAP/BhkBMwYaA/8GHQEzBw8BiwcQA/8HEwEMBxkBawcaA/8HHQEmCA8BTggQA/8IEwFcCBgBDAgZAdoIGgP/CQ8BDAkQBP8JFAFcCRUBDAkXARkJGAGuCRkD/wkcAWsKEAFAChEK/wobAcMLEQFOCxII/wsaAa4LGwEMDBIBDAwTAWsMFAHDDBUD/wwYAZwMGQEzDxEBJg8SCP8PGgFOEBEBehASCP8QGgGcEREBwxESCf8RGwEMEhABGRIRCv8SGwFOExABXBMRCv8TGwGLFBABwxQRC/8VDwEMFRAM/xUcAUAWDwFOFhAM/xYcAYsXDwGcFxAM/xccAdoYDw7/GB0BJhkOAUAZDw7/GR0BehoOAYsaDw7/Gh0BwxsOCP8bFgHaGxcH/xseARkcDQEmHA4H/xwVAcMcFgGLHBcH/xweAVwdDQF6HQ4H/x0VAXodFgFOHRcH/x0eAcMeDQHaHg4H/x4VAUAeFgEZHhcI/x4fAQwfDAEZHw0I/x8VAQwfFwHDHxgH/x8fAU4gDAFcIA0H/yAUAa4gFwF6IBgH/yAfAZwhDAHDIQ0H/yEUAWshFwFAIRgI/yEgAQwiCwEZIgwI/yIUATMiFwEMIhgI/yIgAUAjCwFOIwwI/yMYAcMjGQf/IyABiyQLAZwkDAf/JBMBriQYAWskGQj/JQoBDCULCP8lEwFrJRgBMyUZCP8lIQFAJgoBQCYLCP8mEwEmJhkI/yYhAXonCgGLJwsI/ycZAa4nGgf/JyEB2igKCP8oEgGcKBkBaygaCP8oIgEmKQkBMykKCP8pEgFcKRkBJikaCP8pIgF6KgkBeioKCP8qEgEmKhoI/yoiAcMrCQHaKwoI/ysaAZwrGwj/KyMBGSwIASYsCQj/LBEB2iwSCGssGgGuLBsI/ywjAVwtCAFcLQka/y0jAcMuCAHDLgkb/y4kAQwvBwEZLwgc/y8kAU4wBwFcMAgc/zAkAZwxBwGcMQgd/zIGAQwyBx7/MiUBQDMGAU4zBx7/MyUBizQGAYs0Bwj/NA8BejQcAU40HQn/NQYJ/zUPAUA1HAEMNR0J/zUmATM2BQFANgYJ/zYPAQw2HQHDNh4I/zYmAXo3BQF6NwYI/zcOAcM3HQF6Nx4I/zcmAdo4BQHaOAYI/zgOAXo4HQFAOB4J/zgnASY5BAEmOQUJ/zkOAUA5HQEMOR4J/zknAWs6BAFrOgUJ/zoeAcM6Hwj/OicBwzsEAcM7BQj/Ow0BrjseAWs7Hwn/OygBGTwDARk8BAn/PA0BazweATM8Hwn/PCgBXA=="], "198": [52, "DxcBiw8YG/8PMwFrEBYBDBAXHP8QMwFrERYBaxEXHP8RMwFrEhYB2hIXHP8SMwFrExUBThMWHf8TMwFrFBUBrhQWHf8UMwFrFRQBMxUVHv8VMwFrFhQBixYVD/8WJAGLFiUOaxYzATMXEwEZFxQQ/xckATMYEwFrGBQQ/xgkATMZEgEMGRMR/xkkATMaEgFOGhMI/xobAcMaHAj/GiQBQBsSAdobEwf/GxoB2hsbAVwbHAj/GyQBaxwRAUAcEgj/HBoBaxwbATMcHAj/HCQBax0RAa4dEgj/HRoBGR0bATMdHAj/HSQBax4QARkeEQj/HhkBnB4bATMeHAj/HiQBax8QAYsfEQj/HxkBQB8bATMfHAj/HyQBayAPAQwgEAn/IBsBMyAcCP8gJAFrIQ8BayEQCP8hGAF6IRsBMyEcCP8hJAGLISUMMyExARkiDwHaIhAI/yIYARkiGwEmIhwV/yIxAWsjDgFOIw8I/yMXAa4jHBX/IzEBayQOAcMkDwj/JBcBTiQcFf8kMQFrJQ0BMyUOCf8lHBX/JTEBayYNAYsmDgj/JhYBeiYcFf8mMQFrJwwBGScNCf8nFgEmJxwV/ycxAWsoDAF6KA0I/ygVAcMoHBX/KDEBaykLAQwpDAn/KRUBTikcCf8qCwFOKgwJ/yoVAcMqFgauKhwJ/ysLAdorDBn/LAoBQCwLGv8tCgGuLQsa/y4JARkuChv/LwkBiy8KG/8wCAEMMAkc/zAlASYxCAFrMQkc/zElATMyCAn/MhEB2jIcAWsyHQj/MiUBMzMHAU4zCAn/MxEBXDMcAWszHQj/MyUBMzQHAcM0CAn/NBEBDDQcAWs0HQj/NCUBMzUGATM1Bwn/NRABizUcAWs1HQj/NSUBizUmD2s2BgGcNgcJ/zYQAUA2HAFrNh0Y/zcFARk3Bgn/Nw8B2jccAWs3HRj/OAUBejgGCf84DwFrOBwBTjgdGP85BAEMOQUK/zkPARk5HAEzOR0Y/zoEAVw6BQn/Og4BnDocATM6HRj/OwQB2jsFCf87DgFAOxwBMzsdGP88AwFAPAQJ/zwNAdo8HAEzPB0Y/w=="], "199": [36, "DhABJg4RAWsOEgGuDhMBww4UBP8OGAHDDhkBrg4aAWsOGwEzDw4BTg8PAdoPEAz/DxwB2g8dAWsPHgEMEAwBJhANAcMQDhH/EB8BQBELAUARDBT/ESABaxIKAUASCxb/EiEBaxMJASYTChj/EyIBMxQJAcMUChj/FCIB2hQjAQwVCAFOFQkK/xUTAdoVFAGcFRUCaxUXAZwVGAHaFRkK/xUjAWsWCAHaFgkJ/xYSAU4WGQEzFhoBwxYbCP8WIwHaFwcBThcICf8XEQEmFxoBDBcbCf8XJAFAGAcBnBgICP8YEAFrGBsBaxgcCP8YJAGLGQYBDBkHCf8ZEAEMGRsBGRkcCP8ZJAHaGgYBQBoHCP8aDwGuGhwB2hodCP8aJQEZGwYBaxsHCP8bDwFrGxwBrhsdCP8bJQEzHAYBrhwHCP8cDwEzHBwBnBwdCP8cJQFcHQYBwx0HCP8dDwEzHRwBax0dCP8dJQFrHgYJ/x8GCf8gBgn/IQYJ/yIFATMiBgn/IwUBMyMGCf8kBQEzJAYJ/yUFATMlBgn/JgUBMyYGCf8nBQEzJwYJ/ygFATMoBgn/KQUBMykGCf8qBgn/KwYJ/ywGCf8tBgn/LgYB2i4HCP8uDwEzLhwBri4dCP8uJQFrLwYBri8HCP8vDwEzLxwBri8dCP8vJQFOMAYBejAHCP8wDwFcMBwBrjAdCP8wJQEzMQYBTjEHCP8xDwGLMRwJ/zElARkyBgEZMgcJ/zIbASYyHAn/MwcBwzMICP8zEAFOMxsBejMcCP8zJAGcNAcBXDQICf80EQEMNBoBJjQbCf80JAFONQcBDDUICf81EQHDNRIBMzUZATM1Ggr/NSQBDDYIAWs2CQr/NhMBwzYUAYs2FQJrNhcBrjYYAdo2GQr/NiMBazcIAQw3CRr/NyMBDDgJATM4Chj/OCIBQDkKAU45Cxb/OSEBazoLAU46DBT/OiABazsMATM7DQHaOw4Q/zseAdo7HwFAPA0BDDwOAWs8DwHaPBAM/zwcAdo8HQFcPB4BDD0QATM9EQFrPRIBrj0TAdo9FAT/PRgBwz0ZAZw9GgFrPRsBJj4SAXo+Ewb/PxIBrj8TBf8/GAHDQBIH/0AZAdpAGgFAQREBJkESCf9BGwFOQhEBGUISAXpCEwHDQhQI/0IcAQxDFAFOQxUH/0McAU5EFQHaRBYG/0QcAWtFFQGuRRYG/0UcAWtGFAEMRhUH/0YcAWtHEgEMRxMBM0cUAa5HFQf/RxwBM0gSASZIEwj/SBsB2kkTCP9JGwFAShMH/0oaAYtLEwb/SxkBTkwTAv9MFQHDTBYBi0wXAU4="], "200": [31, "AgkBrgIKCf8CEwEMAwkBDAMKAcMDCwj/AxMBiwQKARkECwn/BBQBMwULASYFDAj/BRQBwwYMAUAGDQj/BhUBawcNAU4HDgj/BxYBGQgOAYsIDwf/CBYBrgkPAYsJEAf/CRcBQAoPAQwKEAHDChEG/woXAdoKGAEMCxABDAsRAdoLEgb/CxgBeg8GATMPBxn/DyABrhAGATMQBxn/ECABrhEGATMRBxn/ESABrhIGATMSBxn/EiABrhMGATMTBxn/EyABrhQGATMUBxn/FCABrhUGATMVBxn/FSABrhYGATMWBwj/Fg8B2hYQEGsWIAFOFwYBMxcHCP8XDwGuGAYBMxgHCP8YDwGuGQYBMxkHCP8ZDwGuGgYBMxoHCP8aDwGuGwYBMxsHCP8bDwGuHAYBMxwHCP8cDwGuHQYBMx0HCP8dDwGuHgYBMx4HCP8eDwGuHwYBMx8HCP8fDwGuIAYBMyAHCP8gDwGuIQYBMyEHCP8hDwHDIRAOMyEeAQwiBgEzIgcX/yIeATMjBgEzIwcX/yMeATMkBgEzJAcX/yQeATMlBgEzJQcX/yUeATMmBgEzJgcX/yYeATMnBgEzJwcX/yceATMoBgEzKAcX/ygeATMpBgEzKQcI/ykPAa4qBgEzKgcI/yoPAa4rBgEzKwcI/ysPAa4sBgEzLAcI/ywPAa4tBgEzLQcI/y0PAa4uBgEzLgcI/y4PAa4vBgEzLwcI/y8PAa4wBgEzMAcI/zAPAa4xBgEzMQcI/zEPAa4yBgEzMgcI/zIPAa4zBgEzMwcI/zMPAa40BgEzNAcI/zQPAa41BgEzNQcI/zUPAdo1EBBrNSABTjYGATM2Bxn/NiABrjcGATM3Bxn/NyABrjgGATM4Bxn/OCABrjkGATM5Bxn/OSABrjoGATM6Bxn/OiABrjsGATM7Bxn/OyABrjwGATM8Bxn/PCABrg=="], "201": [31, "AhUBGQIWCf8CHwGLAxUBrgMWCP8DHgGcBBQBQAQVCP8EHQHDBB4BDAUTAQwFFAn/BR0BDAYTAXoGFAj/BhwBJgcSASYHEwj/BxsBQAgSAa4IEwf/CBoBTgkRAVwJEgf/CRkBegoQAQwKEQf/ChgBiwsQAYsLEQb/CxcBwwsYAQwPBgEzDwcZ/w8gAa4QBgEzEAcZ/xAgAa4RBgEzEQcZ/xEgAa4SBgEzEgcZ/xIgAa4TBgEzEwcZ/xMgAa4UBgEzFAcZ/xQgAa4VBgEzFQcZ/xUgAa4WBgEzFgcI/xYPAdoWEBBrFiABThcGATMXBwj/Fw8BrhgGATMYBwj/GA8BrhkGATMZBwj/GQ8BrhoGATMaBwj/Gg8BrhsGATMbBwj/Gw8BrhwGATMcBwj/HA8Brh0GATMdBwj/HQ8Brh4GATMeBwj/Hg8Brh8GATMfBwj/Hw8BriAGATMgBwj/IA8BriEGATMhBwj/IQ8BwyEQDjMhHgEMIgYBMyIHF/8iHgEzIwYBMyMHF/8jHgEzJAYBMyQHF/8kHgEzJQYBMyUHF/8lHgEzJgYBMyYHF/8mHgEzJwYBMycHF/8nHgEzKAYBMygHF/8oHgEzKQYBMykHCP8pDwGuKgYBMyoHCP8qDwGuKwYBMysHCP8rDwGuLAYBMywHCP8sDwGuLQYBMy0HCP8tDwGuLgYBMy4HCP8uDwGuLwYBMy8HCP8vDwGuMAYBMzAHCP8wDwGuMQYBMzEHCP8xDwGuMgYBMzIHCP8yDwGuMwYBMzMHCP8zDwGuNAYBMzQHCP80DwGuNQYBMzUHCP81DwHaNRAQazUgAU42BgEzNgcZ/zYgAa43BgEzNwcZ/zcgAa44BgEzOAcZ/zggAa45BgEzOQcZ/zkgAa46BgEzOgcZ/zogAa47BgEzOwcZ/zsgAa48BgEzPAcZ/zwgAa4="], "202": [31, "AhEBiwISBf8CFwFOAxABegMRB/8DGAFOBA8BTgQQCf8EGQFOBQ4BTgUPC/8FGgEmBg0BTgYOBv8GFAHDBhUG/wYbASYHDAFOBw0G/wcTAYsHFQHDBxYG/wccASYICwFACAwG/wgSAZwIFQEMCBYBwwgXBv8IHQEmCQoBJgkLBv8JEQHDCRIBDAkWAQwJFwf/CR4BJgoJARkKCgb/ChABwwoRAQwKFwEmChgH/wofARkPBgEzDwcZ/w8gAa4QBgEzEAcZ/xAgAa4RBgEzEQcZ/xEgAa4SBgEzEgcZ/xIgAa4TBgEzEwcZ/xMgAa4UBgEzFAcZ/xQgAa4VBgEzFQcZ/xUgAa4WBgEzFgcI/xYPAdoWEBBrFiABThcGATMXBwj/Fw8BrhgGATMYBwj/GA8BrhkGATMZBwj/GQ8BrhoGATMaBwj/Gg8BrhsGATMbBwj/Gw8BrhwGATMcBwj/HA8Brh0GATMdBwj/HQ8Brh4GATMeBwj/Hg8Brh8GATMfBwj/Hw8BriAGATMgBwj/IA8BriEGATMhBwj/IQ8BwyEQDjMhHgEMIgYBMyIHF/8iHgEzIwYBMyMHF/8jHgEzJAYBMyQHF/8kHgEzJQYBMyUHF/8lHgEzJgYBMyYHF/8mHgEzJwYBMycHF/8nHgEzKAYBMygHF/8oHgEzKQYBMykHCP8pDwGuKgYBMyoHCP8qDwGuKwYBMysHCP8rDwGuLAYBMywHCP8sDwGuLQYBMy0HCP8tDwGuLgYBMy4HCP8uDwGuLwYBMy8HCP8vDwGuMAYBMzAHCP8wDwGuMQYBMzEHCP8xDwGuMgYBMzIHCP8yDwGuMwYBMzMHCP8zDwGuNAYBMzQHCP80DwGuNQYBMzUHCP81DwHaNRAQazUgAU42BgEzNgcZ/zYgAa43BgEzNwcZ/zcgAa44BgEzOAcZ/zggAa45BgEzOQcZ/zkgAa46BgEzOgcZ/zogAa47BgEzOwcZ/zsgAa48BgEzPAcZ/zwgAa4="], "203": [31, "AwoBTgMLAa4DDAH/Aw0B2gMOAYsDDwEZAxkBMwMaAZwDGwL/Ax0BnAMeATMECQGLBAoG/wQQASYEGAFOBBkG/wQfAU4FCAEzBQkH/wUQAa4FFwEMBRgI/wUgAQwGCAFrBgkI/wYXATMGGAj/BiABMwcIAWsHCQj/BxcBMwcYCP8HIAEzCAgBQAgJB/8IEAGuCBcBDAgYCP8IIAEMCQkBiwkKBv8JEAEmCRgBTgkZBv8JHwFOCgoBawoLAdoKDAL/Cg4BnAoPASYKGQFAChoBwwobAv8KHQHDCh4BQA8GATMPBxn/DyABrhAGATMQBxn/ECABrhEGATMRBxn/ESABrhIGATMSBxn/EiABrhMGATMTBxn/EyABrhQGATMUBxn/FCABrhUGATMVBxn/FSABrhYGATMWBwj/Fg8B2hYQEGsWIAFOFwYBMxcHCP8XDwGuGAYBMxgHCP8YDwGuGQYBMxkHCP8ZDwGuGgYBMxoHCP8aDwGuGwYBMxsHCP8bDwGuHAYBMxwHCP8cDwGuHQYBMx0HCP8dDwGuHgYBMx4HCP8eDwGuHwYBMx8HCP8fDwGuIAYBMyAHCP8gDwGuIQYBMyEHCP8hDwHDIRAOMyEeAQwiBgEzIgcX/yIeATMjBgEzIwcX/yMeATMkBgEzJAcX/yQeATMlBgEzJQcX/yUeATMmBgEzJgcX/yYeATMnBgEzJwcX/yceATMoBgEzKAcX/ygeATMpBgEzKQcI/ykPAa4qBgEzKgcI/yoPAa4rBgEzKwcI/ysPAa4sBgEzLAcI/ywPAa4tBgEzLQcI/y0PAa4uBgEzLgcI/y4PAa4vBgEzLwcI/y8PAa4wBgEzMAcI/zAPAa4xBgEzMQcI/zEPAa4yBgEzMgcI/zIPAa4zBgEzMwcI/zMPAa40BgEzNAcI/zQPAa41BgEzNQcI/zUPAdo1EBBrNSABTjYGATM2Bxn/NiABrjcGATM3Bxn/NyABrjgGATM4Bxn/OCABrjkGATM5Bxn/OSABrjoGATM6Bxn/OiABrjsGATM7Bxn/OyABrjwGATM8Bxn/PCABrg=="], "204": [17, "AgABawIBCf8CCgEzAwEBiwMCCP8DCgHaBAIBwwQDCP8ECwFrBQIBDAUDAcMFBAj/BQwBGQYDARkGBAj/BgwBrgcEASYHBQj/Bw0BQAgFAU4IBgj/CA4BDAkGAU4JBwf/CQ4BegoHAYsKCAf/Cg8BJgsIAZwLCQb/Cw8Bww8HCf8PEAEzEAcJ/xAQATMRBwn/ERABMxIHCf8SEAEzEwcJ/xMQATMUBwn/FBABMxUHCf8VEAEzFgcJ/xYQATMXBwn/FxABMxgHCf8YEAEzGQcJ/xkQATMaBwn/GhABMxsHCf8bEAEzHAcJ/xwQATMdBwn/HRABMx4HCf8eEAEzHwcJ/x8QATMgBwn/IBABMyEHCf8hEAEzIgcJ/yIQATMjBwn/IxABMyQHCf8kEAEzJQcJ/yUQATMmBwn/JhABMycHCf8nEAEzKAcJ/ygQATMpBwn/KRABMyoHCf8qEAEzKwcJ/ysQATMsBwn/LBABMy0HCf8tEAEzLgcJ/y4QATMvBwn/LxABMzAHCf8wEAEzMQcJ/zEQATMyBwn/MhABMzMHCf8zEAEzNAcJ/zQQATM1Bwn/NRABMzYHCf82EAEzNwcJ/zcQATM4Bwn/OBABMzkHCf85EAEzOgcJ/zoQATM7Bwn/OxABMzwHCf88EAEz"], "205": [17, "Ag0B2gIOCP8CFgHDAhcBDAMMAWsDDQj/AxUB2gMWAQwECwEZBAwJ/wQVASYFCwGuBQwI/wUUATMGCgFABgsI/wYTAU4HCQEMBwoB2gcLB/8HEgF6CAkBawgKB/8IEQGLCQgBJgkJB/8JEAHDCggBrgoJBv8KDwHDChABDAsHAU4LCAf/Cw8BJg8HCf8PEAEzEAcJ/xAQATMRBwn/ERABMxIHCf8SEAEzEwcJ/xMQATMUBwn/FBABMxUHCf8VEAEzFgcJ/xYQATMXBwn/FxABMxgHCf8YEAEzGQcJ/xkQATMaBwn/GhABMxsHCf8bEAEzHAcJ/xwQATMdBwn/HRABMx4HCf8eEAEzHwcJ/x8QATMgBwn/IBABMyEHCf8hEAEzIgcJ/yIQATMjBwn/IxABMyQHCf8kEAEzJQcJ/yUQATMmBwn/JhABMycHCf8nEAEzKAcJ/ygQATMpBwn/KRABMyoHCf8qEAEzKwcJ/ysQATMsBwn/LBABMy0HCf8tEAEzLgcJ/y4QATMvBwn/LxABMzAHCf8wEAEzMQcJ/zEQATMyBwn/MhABMzMHCf8zEAEzNAcJ/zQQATM1Bwn/NRABMzYHCf82EAEzNwcJ/zcQATM4Bwn/OBABMzkHCf85EAEzOgcJ/zoQATM7Bwn/OxABMzwHCf88EAEz"], "206": [17, "AggBTgIJBf8CDgGLAwcBQAMIB/8DDwGLBAYBJgQHCf8EEAGLBQUBJgUGC/8FEQFcBgQBJgYFBv8GCwHDBgwG/wYSAU4HAwEmBwQG/wcKAcMHCwEMBwwBegcNBv8HEwFOCAIBGQgDBv8ICQHaCAoBDAgNAYsIDgb/CBQBTgkBAQwJAgHDCQMG/wkJASYJDgGuCQ8G/wkVAU4KAQHDCgIG/woIASYKDgEMCg8BwwoQBv8KFgFADwcJ/w8QATMQBwn/EBABMxEHCf8REAEzEgcJ/xIQATMTBwn/ExABMxQHCf8UEAEzFQcJ/xUQATMWBwn/FhABMxcHCf8XEAEzGAcJ/xgQATMZBwn/GRABMxoHCf8aEAEzGwcJ/xsQATMcBwn/HBABMx0HCf8dEAEzHgcJ/x4QATMfBwn/HxABMyAHCf8gEAEzIQcJ/yEQATMiBwn/IhABMyMHCf8jEAEzJAcJ/yQQATMlBwn/JRABMyYHCf8mEAEzJwcJ/ycQATMoBwn/KBABMykHCf8pEAEzKgcJ/yoQATMrBwn/KxABMywHCf8sEAEzLQcJ/y0QATMuBwn/LhABMy8HCf8vEAEzMAcJ/zAQATMxBwn/MRABMzIHCf8yEAEzMwcJ/zMQATM0Bwn/NBABMzUHCf81EAEzNgcJ/zYQATM3Bwn/NxABMzgHCf84EAEzOQcJ/zkQATM6Bwn/OhABMzsHCf87EAEzPAcJ/zwQATM="], "207": [17, "AwEBMwMCAZwDAwL/AwUBnAMGATMDEAEZAxEBiwMSAv8DFAGuAxUBTgQAAU4EAQb/BAcBTgQPASYEEAb/BBYBiwUACP8FCAEMBQ8BrgUQB/8FFwEzBgAI/wYIATMGDwj/BhcBawcACP8HCAEzBw8I/wcXAWsIAAj/CAgBDAgPAcMIEAf/CBcBMwkAAU4JAQb/CQcBTgkPASYJEAb/CRYBiwoBAUAKAgHDCgMC/woFAcMKBgFAChABJgoRAZwKEgL/ChQB2goVAWsPBwn/DxABMxAHCf8QEAEzEQcJ/xEQATMSBwn/EhABMxMHCf8TEAEzFAcJ/xQQATMVBwn/FRABMxYHCf8WEAEzFwcJ/xcQATMYBwn/GBABMxkHCf8ZEAEzGgcJ/xoQATMbBwn/GxABMxwHCf8cEAEzHQcJ/x0QATMeBwn/HhABMx8HCf8fEAEzIAcJ/yAQATMhBwn/IRABMyIHCf8iEAEzIwcJ/yMQATMkBwn/JBABMyUHCf8lEAEzJgcJ/yYQATMnBwn/JxABMygHCf8oEAEzKQcJ/ykQATMqBwn/KhABMysHCf8rEAEzLAcJ/ywQATMtBwn/LRABMy4HCf8uEAEzLwcJ/y8QATMwBwn/MBABMzEHCf8xEAEzMgcJ/zIQATMzBwn/MxABMzQHCf80EAEzNQcJ/zUQATM2Bwn/NhABMzcHCf83EAEzOAcJ/zgQATM5Bwn/ORABMzoHCf86EAEzOwcJ/zsQATM8Bwn/PBABMw=="], "208": [37, "DwcBaw8IDv8PFgGuDxcBnA8YAVwPGQEZEAcBaxAIEv8QGgHDEBsBThEHAWsRCBT/ERwB2hEdATMSBwFrEggW/xIeAXoTBwFrEwgX/xMfAZwTIAEMFAcBaxQIGP8UIAGLFQcBaxUIGf8VIQFrFgcBaxYICP8WEAHaFhEDaxYUAXoWFQGuFhYB2hYXC/8WIgEmFwcBaxcICP8XEAGuFxcBJhcYAZwXGQn/FyIBrhgHAWsYCAj/GBABrhgZAU4YGgn/GCMBMxkHAWsZCAj/GRABrhkaAZwZGwj/GSMBixoHAWsaCAj/GhABrhoaARkaGwn/GwcBaxsICP8bEAGuGxsBnBscCP8bJAFAHAcBaxwICP8cEAGuHBsBaxwcCP8cJAFrHQcBax0ICP8dEAGuHRsBMx0cCP8dJAGuHgcBax4ICP8eEAGuHhsBJh4cCP8eJAHaHwcBax8ICP8fEAGuHxwJ/yAHAWsgCAj/IBABriAcCf8hBwFrIQgI/yEQAa4hHAn/IgcBayIICP8iEAGuIhwJ/yIlARkjAwFOIwQDriMHAdojCAn/IxEFriMWAU4jHAn/IyUBMyQDAWskBBL/JBYBayQcCf8kJQEzJQMBayUEEv8lFgFrJRwJ/yUlATMmAwFrJgQS/yYWAWsmHAn/JiUBMycDAWsnBBL/JxYBayccCf8nJQEzKAMBaygEEv8oFgFrKBwJ/yglATMpBwFrKQgI/ykQAa4pHAn/KSUBGSoHAWsqCAj/KhABriocCf8rBwFrKwgI/ysQAa4rHAn/LAcBaywICP8sEAGuLBwJ/y0HAWstCAj/LRABri0bATMtHAj/LSQB2i4HAWsuCAj/LhABri4bATMuHAj/LiQBri8HAWsvCAj/LxABri8bAWsvHAj/LyQBazAHAWswCAj/MBABrjAbAcMwHAj/MCQBQDEHAWsxCAj/MRABrjEaARkxGwn/MgcBazIICP8yEAGuMhoBnDIbCP8yIwGLMwcBazMICP8zEAGuMxkBTjMaCf8zIwEzNAcBazQICP80EAGuNBcBJjQYAZw0GQn/NCIBrjUHAWs1CAj/NRAB2jURBGs1FQGuNRYB2jUXC/81IgEmNgcBazYIGf82IQFrNwcBazcIGP83IAGcOAcBazgIF/84HwGuOCABDDkHAWs5CBb/OR4BizoHAWs6CBT/OhwB2jodAUA7BwFrOwgS/zsaAcM7GwFOPAcBazwIDv88FgGuPBcBizwYAVw8GQEZ"], "209": [39, "BA8BDAQQAWsEEQHaBBIC/wQUAZwEFQEzBBsBGQQcBP8EIAGuBQ4BDAUPAcMFEAb/BRYBrgUXATMFGwFrBRwE/wUgAa4GDgHDBg8J/wYYAdoGGQGuBhoBwwYbBf8GIAF6Bw0BTgcOEv8HIAFACA0B2ggOEf8IHwHaCQwBJgkNBv8JEwGuCRQBwwkVCv8JHwEzCgwBTgoNBP8KEQHaChIBDAoVARkKFgGLChcH/woeAU4LDAFrCw0E/wsRAWsLFwEzCxgBiwsZA/8LHAGcCx0BJg8GATMPBwj/Dw8Biw8dATMPHgj/DyYBaxAGATMQBwn/EBABGRAdATMQHgj/ECYBaxEGATMRBwn/ERABixEdATMRHgj/ESYBaxIGATMSBwr/EhEBGRIdATMSHgj/EiYBaxMGATMTBwr/ExEBixMdATMTHgj/EyYBaxQGATMUBwv/FBIBGRQdATMUHgj/FCYBaxUGATMVBwv/FRIBixUdATMVHgj/FSYBaxYGATMWBwz/FhMBGRYdATMWHgj/FiYBaxcGATMXBwz/FxMBixcdATMXHgj/FyYBaxgGATMYBw3/GBQBGRgdATMYHgj/GCYBaxkGATMZBw3/GRQBixkdATMZHgj/GSYBaxoGATMaBw7/GhUBGRodATMaHgj/GiYBaxsGATMbBw7/GxUBixsdATMbHgj/GyYBaxwGATMcBw//HBYBGRwdATMcHgj/HCYBax0GATMdBw//HRYBix0dATMdHgj/HSYBax4GATMeBxD/HhcBGR4dATMeHgj/HiYBax8GATMfBxD/HxcBix8dATMfHgj/HyYBayAGATMgBxH/IBgBGSAdATMgHgj/ICYBayEGATMhBwj/IQ8BeiEQCP8hGAGLIR0BMyEeCP8hJgFrIgYBMyIHCP8iDwJrIhEI/yIZAQwiHQEzIh4I/yImAWsjBgEzIwcI/yMPAWsjEAEMIxEI/yMZAWsjHQEzIx4I/yMmAWskBgEzJAcI/yQPAWskEQFrJBII/yQaAQwkHQEzJB4I/yQmAWslBgEzJQcI/yUPAWslEQEMJRII/yUaAWslHQEzJR4I/yUmAWsmBgEzJgcI/yYPAWsmEgFrJhMI/yYbAQwmHQEzJh4I/yYmAWsnBgEzJwcI/ycPAWsnEgEMJxMI/ycbAWsnHQEzJx4I/ycmAWsoBgEzKAcI/ygPAWsoEwFrKBQI/ygcAQwoHQEzKB4I/ygmAWspBgEzKQcI/ykPAWspEwEMKRQI/ykcAWspHQEzKR4I/ykmAWsqBgEzKgcI/yoPAWsqFAFrKhUI/yodAUAqHgj/KiYBaysGATMrBwj/Kw8BaysUAQwrFQj/Kx0BriseCP8rJgFrLAYBMywHCP8sDwFrLBUBaywWEP8sJgFrLQYBMy0HCP8tDwFrLRUBDC0WEP8tJgFrLgYBMy4HCP8uDwFrLhYBay4XD/8uJgFrLwYBMy8HCP8vDwFrLxYBDC8XD/8vJgFrMAYBMzAHCP8wDwFrMBcBazAYDv8wJgFrMQYBMzEHCP8xDwFrMRcBDDEYDv8xJgFrMgYBMzIHCP8yDwFrMhgBazIZDf8yJgFrMwYBMzMHCP8zDwFrMxgBDDMZDf8zJgFrNAYBMzQHCP80DwFrNBkBejQaDP80JgFrNQYBMzUHCP81DwFrNRkBGTUaDP81JgFrNgYBMzYHCP82DwFrNhoBizYbC/82JgFrNwYBMzcHCP83DwFrNxoBGTcbC/83JgFrOAYBMzgHCP84DwFrOBsBizgcCv84JgFrOQYBMzkHCP85DwFrORsBGTkcCv85JgFrOgYBMzoHCP86DwFrOhwBizodCf86JgFrOwYBMzsHCP87DwFrOxwBGTsdCf87JgFrPAYBMzwHCP88DwFrPB0BizweCP88JgFr"], "210": [39, "AgoBDAILAcMCDAj/AhQB2gIVAQwDCwEMAwwB2gMNCP8DFQF6BAwBJgQNCf8EFgEmBQ0BJgUOCP8FFgGuBg4BTgYPCP8GFwFcBw8BawcQCP8HGAEMCBABiwgRB/8IGAGcCREBrgkSB/8JGQEzChEBDAoSAcMKEwb/ChkB2gsSARkLEwf/CxoBaw4QAQwOEQFODhIBiw4TAa4OFAT/DhgB2g4ZAa4OGgFrDhsBJg8OARkPDwGLDxAM/w8cAdoPHQFcEAwBDBANAXoQDhD/EB4B2hAfATMRCwEMEQwBwxENE/8RIAFcEgoBDBILAcMSDBX/EiEBixMJAQwTCgHDEwsX/xMiAU4UCQF6FAoZ/xQjASYVCAEzFQkL/xUUAcMVFQOuFRgL/xUjAa4WCAGuFgkJ/xYSAa4WEwEZFhkBThYaCv8WJAEzFwcBJhcICf8XEQGLFxoBJhcbCf8XJAGuGAcBehgICP8YEAHaGBEBDBgbAU4YHAn/GCUBGRkHAdoZCAj/GRABThkcAdoZHQj/GSUBXBoGASYaBwn/GhABDBocAVwaHQj/GiUBrhsGAVwbBwj/Gw8BnBscARkbHQn/HAYBixwHCP8cDwFrHB0J/xwmASYdBgGuHQcI/x0PAUAdHQGuHR4I/x0mAUAeBgHaHgcI/x4PATMeHQGLHh4I/x4mAWsfBgn/Hw8BGR8dAWsfHgj/HyYBayAGCf8gHQFrIB4I/yAmAXohBgn/IR0BayEeCP8hJgGuIgYJ/yIdAWsiHgj/IiYBriMGCf8jHQFrIx4I/yMmAa4kBgn/JB0BayQeCP8kJgGuJQYJ/yUdAWslHgj/JSYBriYGCf8mHQFrJh4I/yYmAa4nBgn/Jx0BayceCP8nJgGuKAYJ/ygdAWsoHgj/KCYBrikGCf8pHQFrKR4I/ykmAa4qBgn/Kh0BayoeCP8qJgGuKwYJ/ysdAWsrHgj/KyYBnCwGCf8sHQFrLB4I/ywmAWstBgn/LQ8BMy0dAWstHgj/LSYBay4GAa4uBwj/Lg8BMy4dAa4uHgj/LiYBXC8GAZwvBwj/Lw8Bay8dAdovHgj/LyYBMzAGAWswBwj/MA8BnDAcAQwwHQn/MCYBDDEGATMxBwn/MRwBTjEdCP8xJQHaMgcJ/zIQAU4yHAGuMh0I/zIlAXozBwGLMwgI/zMQAdozEQEMMxsBMzMcCf8zJQEzNAcBMzQICf80EQGLNBoBDDQbCf80JAHaNQgBwzUJCf81EgGuNRMBGTUZAU41Ggr/NSQBXDYIATM2CQv/NhQBwzYVAYs2FgFrNhcBrjYYAdo2GQr/NiMB2jcJAZw3Chn/NyMBQDgJAQw4CgHaOAsX/zgiAYs5CgEmOQsW/zkhAYs6CwEmOgwBwzoNE/86IAGLOwwBDDsNAXo7DhH/Ox8BXDwOATM8DwGLPBAN/zwdAWs8HgEMPRABDD0RAU49EgGLPRMBrj0UBP89GAHaPRkBrj0aAXo9GwFA"], "211": [39, "AhcBJgIYCf8CIQF6AxcBrgMYCP8DIAGLBBYBXAQXCP8EHwHDBCABDAUVAQwFFgj/BR4BwwUfAQwGFQGLBhYI/wYeASYHFAEzBxUI/wcdASYIFAHaCBUH/wgcAU4JEwFrCRQH/wkbAVwKEgEZChMH/woaAYsLEgGcCxMG/wsZAa4OEAEMDhEBTg4SAYsOEwGuDhQE/w4YAdoOGQGuDhoBaw4bASYPDgEZDw8Biw8QDP8PHAHaDx0BXBAMAQwQDQF6EA4Q/xAeAdoQHwEzEQsBDBEMAcMRDRP/ESABXBIKAQwSCwHDEgwV/xIhAYsTCQEMEwoBwxMLF/8TIgFOFAkBehQKGf8UIwEmFQgBMxUJC/8VFAHDFRUDrhUYC/8VIwGuFggBrhYJCf8WEgGuFhMBGRYZAU4WGgr/FiQBMxcHASYXCAn/FxEBixcaASYXGwn/FyQBrhgHAXoYCAj/GBAB2hgRAQwYGwFOGBwJ/xglARkZBwHaGQgI/xkQAU4ZHAHaGR0I/xklAVwaBgEmGgcJ/xoQAQwaHAFcGh0I/xolAa4bBgFcGwcI/xsPAZwbHAEZGx0J/xwGAYscBwj/HA8BaxwdCf8cJgEmHQYBrh0HCP8dDwFAHR0Brh0eCP8dJgFAHgYB2h4HCP8eDwEzHh0Bix4eCP8eJgFrHwYJ/x8PARkfHQFrHx4I/x8mAWsgBgn/IB0BayAeCP8gJgF6IQYJ/yEdAWshHgj/ISYBriIGCf8iHQFrIh4I/yImAa4jBgn/Ix0BayMeCP8jJgGuJAYJ/yQdAWskHgj/JCYBriUGCf8lHQFrJR4I/yUmAa4mBgn/Jh0BayYeCP8mJgGuJwYJ/ycdAWsnHgj/JyYBrigGCf8oHQFrKB4I/ygmAa4pBgn/KR0BaykeCP8pJgGuKgYJ/yodAWsqHgj/KiYBrisGCf8rHQFrKx4I/ysmAZwsBgn/LB0BayweCP8sJgFrLQYJ/y0PATMtHQFrLR4I/y0mAWsuBgGuLgcI/y4PATMuHQGuLh4I/y4mAVwvBgGcLwcI/y8PAWsvHQHaLx4I/y8mATMwBgFrMAcI/zAPAZwwHAEMMB0J/zAmAQwxBgEzMQcJ/zEcAU4xHQj/MSUB2jIHCf8yEAFOMhwBrjIdCP8yJQF6MwcBizMICP8zEAHaMxEBDDMbATMzHAn/MyUBMzQHATM0CAn/NBEBizQaAQw0Gwn/NCQB2jUIAcM1CQn/NRIBrjUTARk1GQFONRoK/zUkAVw2CAEzNgkL/zYUAcM2FQGLNhYBazYXAa42GAHaNhkK/zYjAdo3CQGcNwoZ/zcjAUA4CQEMOAoB2jgLF/84IgGLOQoBJjkLFv85IQGLOgsBJjoMAcM6DRP/OiABizsMAQw7DQF6Ow4R/zsfAVw8DgEzPA8BizwQDf88HQFrPB4BDD0QAQw9EQFOPRIBiz0TAa49FAT/PRgB2j0ZAa49GgF6PRsBQA=="], "212": [39, "AhMBiwIUBf8CGQFOAxIBiwMTB/8DGgFOBBEBiwQSCf8EGwEmBRABTgURC/8FHAEmBg8BTgYQBv8GFgHDBhcG/wYdASYHDgFOBw8G/wcVAXoHFgEMBxcBwwcYBv8HHgEmCA0BTggOBv8IFAGLCBcBDAgYAdoIGQb/CB8BJgkMAU4JDQb/CRMBrgkYASYJGQb/CR8B2gkgAQwKCwEZCgwG/woSAcMKEwEMChkBJgoaBv8KIAHDDhABDA4RAU4OEgGLDhMBrg4UBP8OGAHaDhkBrg4aAWsOGwEmDw4BGQ8PAYsPEAz/DxwB2g8dAVwQDAEMEA0BehAOEP8QHgHaEB8BMxELAQwRDAHDEQ0T/xEgAVwSCgEMEgsBwxIMFf8SIQGLEwkBDBMKAcMTCxf/EyIBThQJAXoUChn/FCMBJhUIATMVCQv/FRQBwxUVA64VGAv/FSMBrhYIAa4WCQn/FhIBrhYTARkWGQFOFhoK/xYkATMXBwEmFwgJ/xcRAYsXGgEmFxsJ/xckAa4YBwF6GAgI/xgQAdoYEQEMGBsBThgcCf8YJQEZGQcB2hkICP8ZEAFOGRwB2hkdCP8ZJQFcGgYBJhoHCf8aEAEMGhwBXBodCP8aJQGuGwYBXBsHCP8bDwGcGxwBGRsdCf8cBgGLHAcI/xwPAWscHQn/HCYBJh0GAa4dBwj/HQ8BQB0dAa4dHgj/HSYBQB4GAdoeBwj/Hg8BMx4dAYseHgj/HiYBax8GCf8fDwEZHx0Bax8eCP8fJgFrIAYJ/yAdAWsgHgj/ICYBeiEGCf8hHQFrIR4I/yEmAa4iBgn/Ih0BayIeCP8iJgGuIwYJ/yMdAWsjHgj/IyYBriQGCf8kHQFrJB4I/yQmAa4lBgn/JR0BayUeCP8lJgGuJgYJ/yYdAWsmHgj/JiYBricGCf8nHQFrJx4I/ycmAa4oBgn/KB0BaygeCP8oJgGuKQYJ/ykdAWspHgj/KSYBrioGCf8qHQFrKh4I/yomAa4rBgn/Kx0BayseCP8rJgGcLAYJ/ywdAWssHgj/LCYBay0GCf8tDwEzLR0Bay0eCP8tJgFrLgYBri4HCP8uDwEzLh0Bri4eCP8uJgFcLwYBnC8HCP8vDwFrLx0B2i8eCP8vJgEzMAYBazAHCP8wDwGcMBwBDDAdCf8wJgEMMQYBMzEHCf8xHAFOMR0I/zElAdoyBwn/MhABTjIcAa4yHQj/MiUBejMHAYszCAj/MxAB2jMRAQwzGwEzMxwJ/zMlATM0BwEzNAgJ/zQRAYs0GgEMNBsJ/zQkAdo1CAHDNQkJ/zUSAa41EwEZNRkBTjUaCv81JAFcNggBMzYJC/82FAHDNhUBizYWAWs2FwGuNhgB2jYZCv82IwHaNwkBnDcKGf83IwFAOAkBDDgKAdo4Cxf/OCIBizkKASY5Cxb/OSEBizoLASY6DAHDOg0T/zogAYs7DAEMOw0BejsOEf87HwFcPA4BMzwPAYs8EA3/PB0BazweAQw9EAEMPREBTj0SAYs9EwGuPRQE/z0YAdo9GQGuPRoBej0bAUA="], "213": [39, "Aw8BGQMQAYsDEQL/AxMB2gMUAWsDFQEMAxsBawMcBP8DIAFrBA4BTgQPB/8EFgFrBBcBGQQaAQwEGwHaBBwE/wQgAVwFDQEmBQ4K/wUYAq4FGgb/BSABJgYNAa4GDhL/BwwBJgcNEv8HHwFrCAwBeggNBf8IEgHDCBMBrggUAdoIFQn/CB4BwwgfAQwJDAGuCQ0E/wkRAYsJFQFOCRYB2gkXBv8JHQHDCR4BJgoMAa4KDQT/ChEBMwoXAU4KGAGuChkC/wobAdoKHAFrCh0BDA4QAQwOEQFODhIBiw4TAa4OFAT/DhgB2g4ZAa4OGgFrDhsBJg8OARkPDwGLDxAM/w8cAdoPHQFcEAwBDBANAXoQDhD/EB4B2hAfATMRCwEMEQwBwxENE/8RIAFcEgoBDBILAcMSDBX/EiEBixMJAQwTCgHDEwsX/xMiAU4UCQF6FAoZ/xQjASYVCAEzFQkL/xUUAcMVFQOuFRgL/xUjAa4WCAGuFgkJ/xYSAa4WEwEZFhkBThYaCv8WJAEzFwcBJhcICf8XEQGLFxoBJhcbCf8XJAGuGAcBehgICP8YEAHaGBEBDBgbAU4YHAn/GCUBGRkHAdoZCAj/GRABThkcAdoZHQj/GSUBXBoGASYaBwn/GhABDBocAVwaHQj/GiUBrhsGAVwbBwj/Gw8BnBscARkbHQn/HAYBixwHCP8cDwFrHB0J/xwmASYdBgGuHQcI/x0PAUAdHQGuHR4I/x0mAUAeBgHaHgcI/x4PATMeHQGLHh4I/x4mAWsfBgn/Hw8BGR8dAWsfHgj/HyYBayAGCf8gHQFrIB4I/yAmAXohBgn/IR0BayEeCP8hJgGuIgYJ/yIdAWsiHgj/IiYBriMGCf8jHQFrIx4I/yMmAa4kBgn/JB0BayQeCP8kJgGuJQYJ/yUdAWslHgj/JSYBriYGCf8mHQFrJh4I/yYmAa4nBgn/Jx0BayceCP8nJgGuKAYJ/ygdAWsoHgj/KCYBrikGCf8pHQFrKR4I/ykmAa4qBgn/Kh0BayoeCP8qJgGuKwYJ/ysdAWsrHgj/KyYBnCwGCf8sHQFrLB4I/ywmAWstBgn/LQ8BMy0dAWstHgj/LSYBay4GAa4uBwj/Lg8BMy4dAa4uHgj/LiYBXC8GAZwvBwj/Lw8Bay8dAdovHgj/LyYBMzAGAWswBwj/MA8BnDAcAQwwHQn/MCYBDDEGATMxBwn/MRwBTjEdCP8xJQHaMgcJ/zIQAU4yHAGuMh0I/zIlAXozBwGLMwgI/zMQAdozEQEMMxsBMzMcCf8zJQEzNAcBMzQICf80EQGLNBoBDDQbCf80JAHaNQgBwzUJCf81EgGuNRMBGTUZAU41Ggr/NSQBXDYIATM2CQv/NhQBwzYVAYs2FgFrNhcBrjYYAdo2GQr/NiMB2jcJAZw3Chn/NyMBQDgJAQw4CgHaOAsX/zgiAYs5CgEmOQsW/zkhAYs6CwEmOgwBwzoNE/86IAGLOwwBDDsNAXo7DhH/Ox8BXDwOATM8DwGLPBAN/zwdAWs8HgEMPRABDD0RAU49EgGLPRMBrj0UBP89GAHaPRkBrj0aAXo9GwFA"], "214": [39, "AwwBXAMNAcMDDgH/Aw8B2gMQAYsDEQEMAxsBQAMcAa4DHQL/Ax8BnAMgASYECwGLBAwG/wQSARkEGgFOBBsG/wQhAUAFCgFOBQsH/wUSAZwFGQEZBRoI/wYKAYsGCwj/BhkBTgYaCP8GIgEzBwoBiwcLCP8HGQFOBxoI/wciATMICgFOCAsH/wgSAZwIGQEZCBoI/wkLAcMJDAb/CRIBJgkaAXoJGwb/CSEBTgoMAWsKDQHaCg4C/woQAYsKEQEZChsBTgocAcMKHQL/Ch8BnAogATMOEAEMDhEBTg4SAYsOEwGuDhQE/w4YAdoOGQGuDhoBaw4bASYPDgEZDw8Biw8QDP8PHAHaDx0BXBAMAQwQDQF6EA4Q/xAeAdoQHwEzEQsBDBEMAcMRDRP/ESABXBIKAQwSCwHDEgwV/xIhAYsTCQEMEwoBwxMLF/8TIgFOFAkBehQKGf8UIwEmFQgBMxUJC/8VFAHDFRUDrhUYC/8VIwGuFggBrhYJCf8WEgGuFhMBGRYZAU4WGgr/FiQBMxcHASYXCAn/FxEBixcaASYXGwn/FyQBrhgHAXoYCAj/GBAB2hgRAQwYGwFOGBwJ/xglARkZBwHaGQgI/xkQAU4ZHAHaGR0I/xklAVwaBgEmGgcJ/xoQAQwaHAFcGh0I/xolAa4bBgFcGwcI/xsPAZwbHAEZGx0J/xwGAYscBwj/HA8BaxwdCf8cJgEmHQYBrh0HCP8dDwFAHR0Brh0eCP8dJgFAHgYB2h4HCP8eDwEzHh0Bix4eCP8eJgFrHwYJ/x8PARkfHQFrHx4I/x8mAWsgBgn/IB0BayAeCP8gJgF6IQYJ/yEdAWshHgj/ISYBriIGCf8iHQFrIh4I/yImAa4jBgn/Ix0BayMeCP8jJgGuJAYJ/yQdAWskHgj/JCYBriUGCf8lHQFrJR4I/yUmAa4mBgn/Jh0BayYeCP8mJgGuJwYJ/ycdAWsnHgj/JyYBrigGCf8oHQFrKB4I/ygmAa4pBgn/KR0BaykeCP8pJgGuKgYJ/yodAWsqHgj/KiYBrisGCf8rHQFrKx4I/ysmAZwsBgn/LB0BayweCP8sJgFrLQYJ/y0PATMtHQFrLR4I/y0mAWsuBgGuLgcI/y4PATMuHQGuLh4I/y4mAVwvBgGcLwcI/y8PAWsvHQHaLx4I/y8mATMwBgFrMAcI/zAPAZwwHAEMMB0J/zAmAQwxBgEzMQcJ/zEcAU4xHQj/MSUB2jIHCf8yEAFOMhwBrjIdCP8yJQF6MwcBizMICP8zEAHaMxEBDDMbATMzHAn/MyUBMzQHATM0CAn/NBEBizQaAQw0Gwn/NCQB2jUIAcM1CQn/NRIBrjUTARk1GQFONRoK/zUkAVw2CAEzNgkL/zYUAcM2FQGLNhYBazYXAa42GAHaNhkK/zYjAdo3CQGcNwoZ/zcjAUA4CQEMOAoB2jgLF/84IgGLOQoBJjkLFv85IQGLOgsBJjoMAcM6DRP/OiABizsMAQw7DQF6Ow4R/zsfAVw8DgEzPA8BizwQDf88HQFrPB4BDD0QAQw9EQFOPRIBiz0TAa49FAT/PRgB2j0ZAa49GgF6PRsBQA=="], "215": [30, "GAkBThgKAYsYGQGcGBoBJhkIASYZCQL/GQsBThkYAXoZGQL/GRsBJhoHASYaCAT/GgwBJhoXAU4aGAT/GhwBDBsGASYbBwb/Gw0BDBsWASYbFwX/GxwBwxsdAQwcBQEmHAYH/xwNAcMcFQEMHBYB2hwXBv8cHQHDHB4BDB0FAa4dBgj/HQ4Bix0VAa4dFgj/HR4Bix4FASYeBgn/Hg8BTh4UAXoeFQj/Hh0B2h4eAQwfBgFAHwcJ/x8QASYfEwFOHxQJ/x8dASYgBwFrIAgJ/yARAQwgEgEmIBMJ/yAcAU4hCAGcIQkI/yERAcMhEgHaIRMI/yEbAXoiCAEMIgkBwyIKEP8iGgGuIwkBJiMKD/8jGQHaIxoBDCQKAUAkCw7/JBkBJiULAWslDAz/JRgBTiYMAZwmDQr/JhcBaycMAQwnDQn/JxYB2igMAXooDQr/KBcBTikLAU4pDAz/KRgBJioKASYqCw7/KhkBDCsJAQwrCgHaKwsO/ysZAcMsCQGuLAoQ/ywaAYstCAF6LQkI/y0RAcMtEgn/LRsBTi4HAU4uCAn/LhEBJi4SAUAuEwn/LhwBJi8GASYvBwn/LxABQC8TAWsvFAn/Lx0BDDAFAQwwBgHaMAcI/zAPAWswFAGcMBUI/zAdAcMxBQGLMQYI/zEOAZwxFAEMMRUBwzEWCP8xHgFOMgUBDDIGAcMyBwb/Mg0BwzIOAQwyFQEmMhYH/zIdAZwzBgEMMwcB2jMIBf8zDQEmMxYBQDMXBf8zHAHDMx0BDDQHASY0CAT/NAwBQDQXAWs0GAP/NBsBwzQcAQw1CAEmNQkC/zULAWs1GAGcNRkB/zUaAcM1GwEMNgkBJjYKAYs2GAEMNhkBizYaAQw="], "216": [39, "DCAFMwwlARkNHwEzDSAF/w0lATMOEQEZDhIBXA4TAa4OFAHaDhUD/w4YAdoOGQGuDhoBaw4bASYOHwGuDiAE/w4kAdoPDwEzDxABrg8RC/8PHAGuDx0BMw8eASYPHwX/DyQBThANAQwQDgGcEA8U/xAjAdoRDAEmEQ0B2hEOFf8RIwFOEgsBJhIMFv8SIgHaEwoBDBMLAdoTDBb/EyIBThQKAZwUCxf/FCIBrhUJAU4VCgv/FRUBwxUWAa4VFwHDFRgL/xUjAVwWCAEMFgkB2hYKCf8WEwGcFhQBGRYYARkWGQGcFhoK/xYkAQwXCAFcFwkJ/xcSAVwXGgFcFxsJ/xckAWsYCAHaGAkI/xgRAZwYGgFrGBsK/xkHAUAZCAn/GREBGRkZAQwZGgv/GSUBThoHAYsaCAj/GhABixoZAWsaGgv/GiUBnBsHCf8bEAFAGxgBDBsZDf8cBgEmHAcJ/xwYAVwcGQ3/HCYBMx0GAVwdBwj/HQ8Brh0YAdodGQ3/HSYBax4GAYseBwj/Hg8Bax4XAU4eGAX/Hh0Bix4eCP8eJgGLHwYBrh8HCP8fDwFcHxcB2h8YBP8fHAGLHx0BXB8eCP8fJgGuIAYJ/yAPATMgFgFOIBcF/yAcARkgHQEzIB4J/yEGCf8hDwEzIRYB2iEXBP8hGwGcIR0BMyEeCf8iBgn/Ig8BMyIVAU4iFgX/IhsBMyIdARkiHgn/IwYJ/yMVAa4jFgT/IxoBriMeCf8jJwEmJAYJ/yQUATMkFQX/JBoBMyQeCf8kJwEzJQUBMyUGCf8lFAGuJRUE/yUZAa4lHgn/JScBMyYFATMmBgn/JhMBMyYUBf8mGQEzJh4J/yYnATMnBgn/JxMBricUBP8nGAHDJx4J/ycnATMoBgn/KBIBMygTBf8oGAFOKB4J/ygnASYpBgn/KQ8BMykSAYspEwT/KRcB2ikdAQwpHgn/KgYJ/yoPATMqEQEZKhIF/yoXAU4qHQEzKh4J/ysGAdorBwj/Kw8BMysRAYsrEgT/KxYB2isdATMrHgn/LAYBriwHCP8sDwFcLBABGSwRBf8sFgFOLB0BTiweCP8sJgGuLQYBei0HCP8tDwF6LRABiy0RBP8tFQHaLR0Bay0eCP8tJgGcLgYBXC4HCP8uDwHaLhAF/y4VAWsuHQGuLh4I/y4mAWsvBgEmLwcO/y8VAQwvHQn/LyYBMzAHAdowCAz/MBQBazAcASYwHQn/MQcBizEIDP8xFAEMMRwBizEdCP8xJQGcMgcBMzIIC/8yEwFrMhsBDDIcCf8yJQFOMwgB2jMJCv8zEwEMMxsBnDMcCf8zJQEMNAgBTjQJCf80EgGLNBoBTjQbCf80JAFrNQkB2jUKCf81EwGcNRQBGTUYAQw1GQF6NRoK/zUkAQw2CQFANgoL/zYVAcM2FgKuNhgL/zYjAWs3CgGcNwsX/zciAcM4CgEMOAsX/zgiARk5CgFOOQsW/zkhASY6CgHaOgsV/zogASY7CQFOOwoU/zseAZw7HwEMPAkBwzwKBP88DgGuPA8BMzwQAa48EQv/PBwBrjwdATM9CAEzPQkF/z0OATM9EQEZPRIBXD0TAa49FAHaPRUD/z0YAdo9GQGuPRoBaz0bASY+CAGuPgkE/z4NAa4/BwEzPwgF/z8NATNABwEZQAgFMw=="], "217": [37, "AgkBDAIKCf8CEwGuAwoBJgMLCf8DFAFOBAsBQAQMCf8EFQEMBQwBTgUNCP8FFQF6Bg0BegYOCP8GFgEzBw4BiwcPB/8HFgHDCA4BDAgPAcMIEAf/CBcBawkPAQwJEAHDCREH/wkYARkKEAEmChEH/woYAZwLEQEmCxIH/wsZAUAPBgGuDwcI/w8PAWsPGwn/DyQBMxAGAa4QBwj/EA8BaxAbCf8QJAEzEQYBrhEHCP8RDwFrERsJ/xEkATMSBgGuEgcI/xIPAWsSGwn/EiQBMxMGAa4TBwj/Ew8BaxMbCf8TJAEzFAYBrhQHCP8UDwFrFBsJ/xQkATMVBgGuFQcI/xUPAWsVGwn/FSQBMxYGAa4WBwj/Fg8BaxYbCf8WJAEzFwYBrhcHCP8XDwFrFxsJ/xckATMYBgGuGAcI/xgPAWsYGwn/GCQBMxkGAa4ZBwj/GQ8BaxkbCf8ZJAEzGgYBrhoHCP8aDwFrGhsJ/xokATMbBgGuGwcI/xsPAWsbGwn/GyQBMxwGAa4cBwj/HA8BaxwbCf8cJAEzHQYBrh0HCP8dDwFrHRsJ/x0kATMeBgGuHgcI/x4PAWseGwn/HiQBMx8GAa4fBwj/Hw8Bax8bCf8fJAEzIAYBriAHCP8gDwFrIBsJ/yAkATMhBgGuIQcI/yEPAWshGwn/ISQBMyIGAa4iBwj/Ig8BayIbCf8iJAEzIwYBriMHCP8jDwFrIxsJ/yMkATMkBgGuJAcI/yQPAWskGwn/JCQBMyUGAa4lBwj/JQ8BayUbCf8lJAEzJgYBriYHCP8mDwFrJhsJ/yYkATMnBgGuJwcI/ycPAWsnGwn/JyQBMygGAa4oBwj/KA8BaygbCf8oJAEzKQYBrikHCP8pDwFrKRsJ/ykkATMqBgGuKgcI/yoPAWsqGwn/KiQBMysGAa4rBwj/Kw8BaysbCf8rJAEzLAYBriwHCP8sDwFrLBsJ/ywkATMtBgGuLQcI/y0PAWstGwn/LSQBMy4GAa4uBwj/Lg8Bay4bCf8uJAEzLwYBri8HCP8vDwFrLxsJ/y8kATMwBgF6MAcI/zAPAWswGwn/MCQBMzEGAWsxBwj/MQ8BizEbCf8xJAEZMgYBXDIHCP8yDwHDMhoBJjIbCf8zBgEzMwcJ/zMQARkzGgFrMxsI/zMjAcM0Bwn/NBABizQZAQw0Ggn/NCMBejUHAZw1CAn/NREBazUSAQw1GAEZNRkBwzUaCf81IwEzNgcBMzYIC/82EwGuNhQBejYVAWs2FgGLNhcBwzYYCv82IgHaNwgBrjcJGf83IgFOOAgBJjgJGP84IQGuOQkBTjkKFv85IAHDOSEBDDoKAU46CxT/Oh8BwzogASY7CwEzOwwB2jsNEf87HgGcOx8BDDwMAQw8DQFcPA4B2jwPDf88HAGcPB0BMz0PASY9EAFcPREBnD0SAa49EwX/PRgBrj0ZAXo9GgFOPRsBDA=="], "218": [37, "AhYBTgIXCf8CIAFOAxUBDAMWCf8DHwFcBBUBegQWCP8EHgGLBRQBMwUVCP8FHQGuBhQBwwYVB/8GHAHDBh0BDAcTAVwHFAj/BxwBGQgSAQwIEwj/CBsBJgkSAZwJEwf/CRoBQAoRATMKEgf/ChkBTgsRAdoLEgb/CxgBiw8GAa4PBwj/Dw8Baw8bCf8PJAEzEAYBrhAHCP8QDwFrEBsJ/xAkATMRBgGuEQcI/xEPAWsRGwn/ESQBMxIGAa4SBwj/Eg8BaxIbCf8SJAEzEwYBrhMHCP8TDwFrExsJ/xMkATMUBgGuFAcI/xQPAWsUGwn/FCQBMxUGAa4VBwj/FQ8BaxUbCf8VJAEzFgYBrhYHCP8WDwFrFhsJ/xYkATMXBgGuFwcI/xcPAWsXGwn/FyQBMxgGAa4YBwj/GA8BaxgbCf8YJAEzGQYBrhkHCP8ZDwFrGRsJ/xkkATMaBgGuGgcI/xoPAWsaGwn/GiQBMxsGAa4bBwj/Gw8BaxsbCf8bJAEzHAYBrhwHCP8cDwFrHBsJ/xwkATMdBgGuHQcI/x0PAWsdGwn/HSQBMx4GAa4eBwj/Hg8Bax4bCf8eJAEzHwYBrh8HCP8fDwFrHxsJ/x8kATMgBgGuIAcI/yAPAWsgGwn/ICQBMyEGAa4hBwj/IQ8BayEbCf8hJAEzIgYBriIHCP8iDwFrIhsJ/yIkATMjBgGuIwcI/yMPAWsjGwn/IyQBMyQGAa4kBwj/JA8BayQbCf8kJAEzJQYBriUHCP8lDwFrJRsJ/yUkATMmBgGuJgcI/yYPAWsmGwn/JiQBMycGAa4nBwj/Jw8BaycbCf8nJAEzKAYBrigHCP8oDwFrKBsJ/ygkATMpBgGuKQcI/ykPAWspGwn/KSQBMyoGAa4qBwj/Kg8BayobCf8qJAEzKwYBrisHCP8rDwFrKxsJ/yskATMsBgGuLAcI/ywPAWssGwn/LCQBMy0GAa4tBwj/LQ8Bay0bCf8tJAEzLgYBri4HCP8uDwFrLhsJ/y4kATMvBgGuLwcI/y8PAWsvGwn/LyQBMzAGAXowBwj/MA8BazAbCf8wJAEzMQYBazEHCP8xDwGLMRsJ/zEkARkyBgFcMgcI/zIPAcMyGgEmMhsJ/zMGATMzBwn/MxABGTMaAWszGwj/MyMBwzQHCf80EAGLNBkBDDQaCf80IwF6NQcBnDUICf81EQFrNRIBDDUYARk1GQHDNRoJ/zUjATM2BwEzNggL/zYTAa42FAF6NhUBazYWAYs2FwHDNhgK/zYiAdo3CAGuNwkZ/zciAU44CAEmOAkY/zghAa45CQFOOQoW/zkgAcM5IQEMOgoBTjoLFP86HwHDOiABJjsLATM7DAHaOw0R/zseAZw7HwEMPAwBDDwNAVw8DgHaPA8N/zwcAZw8HQEzPQ8BJj0QAVw9EQGcPRIBrj0TBf89GAGuPRkBej0aAU49GwEM"], "219": [37, "AxEBDAMSAcMDEwX/AxgBJgQQAQwEEQHDBBIH/wQZASYFDwEMBRABwwURCP8FGQHDBRoBDAYPAYsGEAr/BhoBwwYbAQwHDgGLBw8G/wcVAdoHFgX/BxsBwwccAQwIDQGLCA4G/wgUAUAIFQEmCBYG/wgcAcMIHQEMCQwBiwkNBv8JEwFOCRYBJgkXBv8JHQHDCR4BDAoLAYsKDAb/ChIBawoXAU4KGAb/Ch4BnAsKAUALCwb/CxEBiwsYAU4LGQb/Cx8Beg8GAa4PBwj/Dw8Baw8bCf8PJAEzEAYBrhAHCP8QDwFrEBsJ/xAkATMRBgGuEQcI/xEPAWsRGwn/ESQBMxIGAa4SBwj/Eg8BaxIbCf8SJAEzEwYBrhMHCP8TDwFrExsJ/xMkATMUBgGuFAcI/xQPAWsUGwn/FCQBMxUGAa4VBwj/FQ8BaxUbCf8VJAEzFgYBrhYHCP8WDwFrFhsJ/xYkATMXBgGuFwcI/xcPAWsXGwn/FyQBMxgGAa4YBwj/GA8BaxgbCf8YJAEzGQYBrhkHCP8ZDwFrGRsJ/xkkATMaBgGuGgcI/xoPAWsaGwn/GiQBMxsGAa4bBwj/Gw8BaxsbCf8bJAEzHAYBrhwHCP8cDwFrHBsJ/xwkATMdBgGuHQcI/x0PAWsdGwn/HSQBMx4GAa4eBwj/Hg8Bax4bCf8eJAEzHwYBrh8HCP8fDwFrHxsJ/x8kATMgBgGuIAcI/yAPAWsgGwn/ICQBMyEGAa4hBwj/IQ8BayEbCf8hJAEzIgYBriIHCP8iDwFrIhsJ/yIkATMjBgGuIwcI/yMPAWsjGwn/IyQBMyQGAa4kBwj/JA8BayQbCf8kJAEzJQYBriUHCP8lDwFrJRsJ/yUkATMmBgGuJgcI/yYPAWsmGwn/JiQBMycGAa4nBwj/Jw8BaycbCf8nJAEzKAYBrigHCP8oDwFrKBsJ/ygkATMpBgGuKQcI/ykPAWspGwn/KSQBMyoGAa4qBwj/Kg8BayobCf8qJAEzKwYBrisHCP8rDwFrKxsJ/yskATMsBgGuLAcI/ywPAWssGwn/LCQBMy0GAa4tBwj/LQ8Bay0bCf8tJAEzLgYBri4HCP8uDwFrLhsJ/y4kATMvBgGuLwcI/y8PAWsvGwn/LyQBMzAGAXowBwj/MA8BazAbCf8wJAEzMQYBazEHCP8xDwGLMRsJ/zEkARkyBgFcMgcI/zIPAcMyGgEmMhsJ/zMGATMzBwn/MxABGTMaAWszGwj/MyMBwzQHCf80EAGLNBkBDDQaCf80IwF6NQcBnDUICf81EQFrNRIBDDUYARk1GQHDNRoJ/zUjATM2BwEzNggL/zYTAa42FAF6NhUBazYWAYs2FwHDNhgK/zYiAdo3CAGuNwkZ/zciAU44CAEmOAkY/zghAa45CQFOOQoW/zkgAcM5IQEMOgoBTjoLFP86HwHDOiABJjsLATM7DAHaOw0R/zseAZw7HwEMPAwBDDwNAVw8DgHaPA8N/zwcAZw8HQEzPQ8BJj0QAVw9EQGcPRIBrj0TBf89GAGuPRkBej0aAU49GwEM"], "220": [37, "AwoBDAMLAXoDDAHaAw0B/wMOAcMDDwFrAxoBawMbAcMDHAH/Ax0B2gMeAYsDHwEMBAkBDAQKAcMECwX/BBABwwQZAYsEGgb/BCABGQUJAYsFCgf/BREBXAUYAU4FGQf/BSABnAYJAdoGCgf/BhEBrgYYAYsGGQj/BwkB2gcKB/8HEQGuBxgBiwcZCP8ICQGLCAoH/wgRAVwIGAFOCBkH/wggAZwJCQEZCQoG/wkQAcMJEQEMCRkBwwkaBv8JIAEmCgoBDAoLAYsKDAL/Cg4B2goPAWsKEAEMChkBDAoaAWsKGwHaChwC/woeAYsKHwEZDwYBrg8HCP8PDwFrDxsJ/w8kATMQBgGuEAcI/xAPAWsQGwn/ECQBMxEGAa4RBwj/EQ8BaxEbCf8RJAEzEgYBrhIHCP8SDwFrEhsJ/xIkATMTBgGuEwcI/xMPAWsTGwn/EyQBMxQGAa4UBwj/FA8BaxQbCf8UJAEzFQYBrhUHCP8VDwFrFRsJ/xUkATMWBgGuFgcI/xYPAWsWGwn/FiQBMxcGAa4XBwj/Fw8BaxcbCf8XJAEzGAYBrhgHCP8YDwFrGBsJ/xgkATMZBgGuGQcI/xkPAWsZGwn/GSQBMxoGAa4aBwj/Gg8BaxobCf8aJAEzGwYBrhsHCP8bDwFrGxsJ/xskATMcBgGuHAcI/xwPAWscGwn/HCQBMx0GAa4dBwj/HQ8Bax0bCf8dJAEzHgYBrh4HCP8eDwFrHhsJ/x4kATMfBgGuHwcI/x8PAWsfGwn/HyQBMyAGAa4gBwj/IA8BayAbCf8gJAEzIQYBriEHCP8hDwFrIRsJ/yEkATMiBgGuIgcI/yIPAWsiGwn/IiQBMyMGAa4jBwj/Iw8BayMbCf8jJAEzJAYBriQHCP8kDwFrJBsJ/yQkATMlBgGuJQcI/yUPAWslGwn/JSQBMyYGAa4mBwj/Jg8BayYbCf8mJAEzJwYBricHCP8nDwFrJxsJ/yckATMoBgGuKAcI/ygPAWsoGwn/KCQBMykGAa4pBwj/KQ8BaykbCf8pJAEzKgYBrioHCP8qDwFrKhsJ/yokATMrBgGuKwcI/ysPAWsrGwn/KyQBMywGAa4sBwj/LA8BaywbCf8sJAEzLQYBri0HCP8tDwFrLRsJ/y0kATMuBgGuLgcI/y4PAWsuGwn/LiQBMy8GAa4vBwj/Lw8Bay8bCf8vJAEzMAYBejAHCP8wDwFrMBsJ/zAkATMxBgFrMQcI/zEPAYsxGwn/MSQBGTIGAVwyBwj/Mg8BwzIaASYyGwn/MwYBMzMHCf8zEAEZMxoBazMbCP8zIwHDNAcJ/zQQAYs0GQEMNBoJ/zQjAXo1BwGcNQgJ/zURAWs1EgEMNRgBGTUZAcM1Ggn/NSMBMzYHATM2CAv/NhMBrjYUAXo2FQFrNhYBizYXAcM2GAr/NiIB2jcIAa43CRn/NyIBTjgIASY4CRj/OCEBrjkJAU45Chb/OSABwzkhAQw6CgFOOgsU/zofAcM6IAEmOwsBMzsMAdo7DRH/Ox4BnDsfAQw8DAEMPA0BXDwOAdo8Dw3/PBwBnDwdATM9DwEmPRABXD0RAZw9EgGuPRMF/z0YAa49GQF6PRoBTj0bAQw="], "221": [35, "AhUBGQIWCf8CHwGLAxUBnAMWCP8DHgHDBBQBMwQVCP8EHQHDBB4BDAUUAdoFFQj/BR0BJgYTAWsGFAj/BhwBJgcSARkHEwj/BxsBTggSAa4IEwf/CBoBXAkRAUAJEgf/CRkBiwoQAQwKEQf/ChgBrgsQAXoLEQb/CxcBwwsYAQwPAwFADwQJ/w8NAYsPGwHaDxwJ/w8lAQwQBAHaEAUJ/xAaASYQGwn/ECQBixEEAVwRBQn/EQ4BQBEaAXoRGwn/ESQBGRIEAQwSBQn/Eg4BixIaAdoSGwj/EiMBrhMFAYsTBgn/ExkBJhMaCf8TIwFOFAUBJhQGCf8UDwFAFBkBehQaCP8UIgHaFQYBrhUHCP8VDwGLFRkB2hUaCP8VIgFrFgYBThYHCf8WGAEmFhkJ/xYiARkXBwn/FxABQBcYAXoXGQj/FyEBixgHAWsYCAj/GBABixgYAdoYGQj/GCEBMxkHARkZCAn/GRcBJhkYCP8ZIAHaGggBnBoJCP8aEQFAGhcBehoYCP8aIAFOGwgBMxsJCP8bEQGLGxcB2hsYCP8bIAEMHAkB2hwKCP8cFgEmHBcI/xwfAXodCQFcHQoI/x0SAUAdFgF6HRcI/x0fARkeCQEMHgoI/x4SAYseFgHaHhcH/x4eAa4fCgGLHwsI/x8VASYfFgj/Hx4BQCAKASYgCwj/IBMBQCAVAXogFgf/IB0B2iELAa4hDAf/IRMBiyEVAdohFgf/IR0BayILAU4iDAj/IhQBJiIVCP8iHQEMIwwB2iMNB/8jFAHDIxUH/yMcAYskDAFrJA0P/yQcATMlDAEZJQ0O/yUbAcMmDQGLJg4N/yYbAU4nDQEzJw4N/ycbAQwoDgHaKA8L/ygaAXopDgFOKQ8L/ykaARkqDgEMKg8K/yoZAZwrDwGLKxAJ/ysZAUAsDwEzLBAJ/y0PATMtEAn/Lg8BMy4QCf8vDwEzLxAJ/zAPATMwEAn/MQ8BMzEQCf8yDwEzMhAJ/zMPATMzEAn/NA8BMzQQCf81DwEzNRAJ/zYPATM2EAn/Nw8BMzcQCf84DwEzOBAJ/zkPATM5EAn/Og8BMzoQCf87DwEzOxAJ/zwPATM8EAn/"], "222": [34, "DwYBMw8HCP8PDwFrEAYBMxAHCP8QDwFrEQYBMxEHCP8RDwFrEgYBMxIHCP8SDwFrEwYBMxMHCP8TDwFrFAYBMxQHCP8UDwFrFQYBMxUHCP8VDwFrFgYBMxYHCP8WDwFrFwYBMxcHEP8XFwGuFxgBixcZAU4XGgEZGAYBMxgHFP8YGwGcGBwBJhkGATMZBxb/GR0BehoGATMaBxf/Gh4BwxofAQwbBgEzGwcY/xsfAcMcBgEzHAcZ/xwgAXodBgEzHQca/x0hATMeBgEzHgcI/x4PAYseEAUzHhUBQB4WAXoeFwr/HiEBrh8GATMfBwj/Hw8Bax8XAQwfGAHDHxkJ/x8iASYgBgEzIAcI/yAPAWsgGAEMIBkB2iAaCP8gIgF6IQYBMyEHCP8hDwFrIRkBTiEaCP8hIgGuIgYBMyIHCP8iDwFrIhoJ/yMGATMjBwj/Iw8BayMaAa4jGwj/IyMBGSQGATMkBwj/JA8BayQaAZwkGwj/JCMBMyUGATMlBwj/JQ8BayUaAWslGwj/JSMBMyYGATMmBwj/Jg8BayYaAYsmGwj/JiMBMycGATMnBwj/Jw8BaycaAa4nGwj/JyMBGSgGATMoBwj/KA8BaygaCf8pBgEzKQcI/ykPAWspGQFOKRoI/ykiAcMqBgEzKgcI/yoPAWsqGAEMKhkB2ioaCP8qIgF6KwYBMysHCP8rDwFrKxcBDCsYAYsrGQn/KyIBJiwGATMsBwj/LA8BiywQBjMsFgFrLBcB2iwYCf8sIQGuLQYBMy0HGv8tIQEzLgYBMy4HGf8uIAF6LwYBMy8HGP8vHwHDLyABDDAGATMwBxf/MB4BwzAfAQwxBgEzMQcW/zEdAXoxHgEMMgYBMzIHFP8yGwGcMhwBMzMGATMzBxD/MxcBrjMYAYszGQFcMxoBGTQGATM0Bwj/NA8BazUGATM1Bwj/NQ8BazYGATM2Bwj/Ng8BazcGATM3Bwj/Nw8BazgGATM4Bwj/OA8BazkGATM5Bwj/OQ8BazoGATM6Bwj/Og8BazsGATM7Bwj/Ow8BazwGATM8Bwj/PA8Baw=="], "223": [36, "DA4BDAwPAU4MEAGLDBEBrgwSBP8MFgHDDBcBiwwYAU4NDAEMDQ0Baw0ODP8NGgFrDgsBJg4MD/8OGwHDDhwBGQ8KAU4PCxL/Dx0BDBAJASYQChP/EB0BwxEJAcMRChT/ER4BXBIIAU4SCRX/Eh4B2hMIAdoTCQj/ExEB2hMSAU4TEwEzExQBThMVAdoTFgn/Ex8BQBQHASYUCAn/FBEBDBQVAQwUFgHDFBcI/xQfAWsVBwFcFQgI/xUQAWsVFgEzFRcI/xUfAa4WBwGcFggI/xYQASYWFwj/Fh8BrhcHAa4XCAj/FxcBrhcYB/8XHwGuGAcI/xgPAcMYFwGuGBgH/xgfAa4ZBwj/GQ8BrhkXAcMZGAf/GR8BrhoHCP8aDwGuGhcI/xofAYsbBwj/Gw8BrhsWAUAbFwj/Gx8BThwHCP8cDwGuHBYBrhwXCP8cHwEMHQcI/x0PAa4dFQEzHRYI/x0eAYseBwj/Hg8Brh4VAYseFgj/Hh4BGR8HCP8fDwGuHxQBDB8VCP8fHQGuIAcI/yAPAa4gFAFOIBUI/yAdAU4hBwj/IQ8BriEUAWshFQj/IR0BMyIHCP8iDwGuIhQBriIVCP8jBwj/Iw8BriMUAa4jFQj/Ix0BGSQHCP8kDwGuJBQBnCQVCP8kHQFOJQcI/yUPAa4lFAFrJRUI/yUdAcMmBwj/Jg8BriYUAUAmFQn/Jh4BaycHCP8nDwGuJxQBDCcVCv8nHwFOKAcI/ygPAa4oFQFrKBYK/yggASYpBwj/KQ8BrikVAQwpFgv/KSEBGSoHCP8qDwGuKhYBMyoXCv8qIQHDKiIBDCsHCP8rDwGuKxcBTisYCv8rIgF6LAcI/ywPAa4sGAFcLBkK/ywjARktBwj/LQ8Bri0ZAYstGgn/LSMBiy4HCP8uDwGuLhoBnC4bCf8uJAEMLwcI/y8PAa4vGgEMLxsJ/y8kATMwBwj/MA8BrjAbAVwwHAj/MCQBazEHCP8xDwGuMRsBMzEcCP8xJAFrMgcI/zIPAa4yGwEzMhwI/zIkAWszBwj/Mw8BrjMbATMzHAj/MyQBazQHCP80DwGuNBsBXDQcCP80JAFcNQcI/zUPAa41EgEmNRMBejUUARk1GgEMNRsJ/zUkATM2Bwj/Ng8BrjYSAVw2EwL/NhUBnDYWAWs2FwIzNhkBXDYaAdo2Gwn/NwcI/zcPAa43EgGLNxMQ/zcjAZw4Bwj/OA8BrjgSAdo4ExD/OCMBMzkHCP85DwGuOREBDDkSEP85IgGuOgcI/zoPAa46EQFAOhIP/zohAcM6IgEMOwcI/zsPAa47EQFrOxIO/zsgAcM7IQEMPAcI/zwPAa48EQFAPBIB2jwTDP88HwFrPRMBJj0UAWs9FQGuPRYB2j0XBP89GwGuPRwBej0dAUA="], "224": [30, "DAYBJgwHCf8MEAGLDQcBMw0ICf8NEQEzDggBTg4JCP8OEQHaDwkBeg8KCP8PEgFrEAoBixALCP8QEwEZEQoBDBELAcMRDAf/ERMBrhILAQwSDAHDEg0H/xIUAUATDAEmEw0I/xMVAQwUDQEmFA4H/xQVAXoVDgFOFQ8H/xUWASYaDQFAGg4BehoPAa4aEAT/GhQB2hoVAa4aFgFcGhcBGRsLAU4bDAHaGw0L/xsYAa4bGQEmHAkBGRwKAcMcCw//HBoBXB0IASYdCRL/HRsBXB4HAQweCBT/HhwBMx8HAZwfCBT/HxwBriAGASYgBwr/IBEC2iATCv8gHQEmIQYBiyEHCP8hDwHDIRABGSETARkhFAHDIRUI/yEdAWsiBgHaIgcI/yIPARkiFAEzIhUI/yIdAa4jBgj/Iw4BwyMVCP8jHQHaJAYIriQOAXokFQHDJBYI/yUVAa4lFgj/JhUBriYWCP8nFQGuJxYI/ygMARkoDQFOKA4BiygPAa4oEA7/KQoBMykLAZwpDBL/KgkBeioKFP8rCAHDKwkV/ywHAYssCBb/LQYBMy0HCf8tEAHaLREBXC0SAzMtFQHDLRYI/y4GAa4uBwj/Lg8Biy4QAQwuFQGuLhYI/y8FARkvBgj/Lw4B2i8PAQwvFQGuLxYI/zAFAU4wBgj/MA4BXDAVAa4wFgj/MQUBazEGCP8xDgEzMRUBrjEWCP8yBQGcMgYI/zIOAQwyFQGuMhYI/zMFAa4zBgj/Mw4BDDMVAa4zFgj/NAUBrjQGCP80DgEzNBUBrjQWCP81BQFrNQYI/zUOAXo1FAFONRUJ/zYFAU42Bgn/Ng8BXDYSARk2EwFrNhQK/zcFARk3Bhj/OAYBnDgHF/84HgEmOQYBGTkHF/85HgEzOgcBXDoIFv86HgFrOwgBazsJC/87FAHDOxUBJjsWCP87HgHDPAkBQDwKAdo8Cwj/PBMBrjwUAQw8FgHaPBcI/zwfARk9CwFOPQwBnD0NAdo9DgP/PREBnD0SAU4="], "225": [30, "DBMBawwUCf8MHQEmDRIBGQ0TCf8NHAFODhIBrg4TCP8OGwFrDxEBQA8SCP8PGgGLEBABDBARAdoQEgf/EBkBrhEQAXoREQf/ERgBwxEZAQwSDwEmEhAI/xIYARkTDwGuExAH/xMXASYUDgFOFA8H/xQWAUAVDQEMFQ4H/xUVAU4aDQFAGg4BehoPAa4aEAT/GhQB2hoVAa4aFgFcGhcBGRsLAU4bDAHaGw0L/xsYAa4bGQEmHAkBGRwKAcMcCw//HBoBXB0IASYdCRL/HRsBXB4HAQweCBT/HhwBMx8HAZwfCBT/HxwBriAGASYgBwr/IBEC2iATCv8gHQEmIQYBiyEHCP8hDwHDIRABGSETARkhFAHDIRUI/yEdAWsiBgHaIgcI/yIPARkiFAEzIhUI/yIdAa4jBgj/Iw4BwyMVCP8jHQHaJAYIriQOAXokFQHDJBYI/yUVAa4lFgj/JhUBriYWCP8nFQGuJxYI/ygMARkoDQFOKA4BiygPAa4oEA7/KQoBMykLAZwpDBL/KgkBeioKFP8rCAHDKwkV/ywHAYssCBb/LQYBMy0HCf8tEAHaLREBXC0SAzMtFQHDLRYI/y4GAa4uBwj/Lg8Biy4QAQwuFQGuLhYI/y8FARkvBgj/Lw4B2i8PAQwvFQGuLxYI/zAFAU4wBgj/MA4BXDAVAa4wFgj/MQUBazEGCP8xDgEzMRUBrjEWCP8yBQGcMgYI/zIOAQwyFQGuMhYI/zMFAa4zBgj/Mw4BDDMVAa4zFgj/NAUBrjQGCP80DgEzNBUBrjQWCP81BQFrNQYI/zUOAXo1FAFONRUJ/zYFAU42Bgn/Ng8BXDYSARk2EwFrNhQK/zcFARk3Bhj/OAYBnDgHF/84HgEmOQYBGTkHF/85HgEzOgcBXDoIFv86HgFrOwgBazsJC/87FAHDOxUBJjsWCP87HgHDPAkBQDwKAdo8Cwj/PBMBrjwUAQw8FgHaPBcI/zwfARk9CwFOPQwBnD0NAdo9DgP/PREBnD0SAU4="], "226": [30, "DA4BDAwPBf8MFAHDDBUBDA0NAQwNDgHDDQ8G/w0VAcMNFgEMDgwBDA4NAcMODgj/DhYBww4XAQwPCwEMDwwBww8NCv8PFwHDDxgBDBAKAQwQCwHDEAwM/xAYAcMRCgGuEQsG/xERAiYREwb/ERkBixIJAYsSCgb/EhABQBITAU4SFAb/EhoBixMIAYsTCQb/Ew8BThMUAU4TFQb/ExsBixQHAXoUCAb/FA4BaxQVAYsUFgb/FBwBehoNAUAaDgF6Gg8BrhoQBP8aFAHaGhUBrhoWAVwaFwEZGwsBThsMAdobDQv/GxgBrhsZASYcCQEZHAoBwxwLD/8cGgFcHQgBJh0JEv8dGwFcHgcBDB4IFP8eHAEzHwcBnB8IFP8fHAGuIAYBJiAHCv8gEQLaIBMK/yAdASYhBgGLIQcI/yEPAcMhEAEZIRMBGSEUAcMhFQj/IR0BayIGAdoiBwj/Ig8BGSIUATMiFQj/Ih0BriMGCP8jDgHDIxUI/yMdAdokBgiuJA4BeiQVAcMkFgj/JRUBriUWCP8mFQGuJhYI/ycVAa4nFgj/KAwBGSgNAU4oDgGLKA8BrigQDv8pCgEzKQsBnCkMEv8qCQF6KgoU/ysIAcMrCRX/LAcBiywIFv8tBgEzLQcJ/y0QAdotEQFcLRIDMy0VAcMtFgj/LgYBri4HCP8uDwGLLhABDC4VAa4uFgj/LwUBGS8GCP8vDgHaLw8BDC8VAa4vFgj/MAUBTjAGCP8wDgFcMBUBrjAWCP8xBQFrMQYI/zEOATMxFQGuMRYI/zIFAZwyBgj/Mg4BDDIVAa4yFgj/MwUBrjMGCP8zDgEMMxUBrjMWCP80BQGuNAYI/zQOATM0FQGuNBYI/zUFAWs1Bgj/NQ4BejUUAU41FQn/NgUBTjYGCf82DwFcNhIBGTYTAWs2FAr/NwUBGTcGGP84BgGcOAcX/zgeASY5BgEZOQcX/zkeATM6BwFcOggW/zoeAWs7CAFrOwkL/zsUAcM7FQEmOxYI/zseAcM8CQFAPAoB2jwLCP88EwGuPBQBDDwWAdo8Fwj/PB8BGT0LAU49DAGcPQ0B2j0OA/89EQGcPRIBTg=="], "227": [30, "DQsBTg0MAcMNDQL/DQ8Brg0QAU4NFwHaDRgE/w4KAYsOCwb/DhEB2g4SAU4OFgEzDhcF/w8JAXoPCgr/DxQCrg8WBf8PGwHDEAgBGRAJEv8QGwF6EQgBixEJEv8RGwEZEggG/xIOAq4SEAr/EhoBaxMHARkTCAX/Ew0BJhMQAQwTEQFrExIH/xMZAYsUBwEzFAgE/xQMAa4UEgEZFBMBehQUAdoUFQL/FBcBrhQYAUAaDQFAGg4BehoPAa4aEAT/GhQB2hoVAa4aFgFcGhcBGRsLAU4bDAHaGw0L/xsYAa4bGQEmHAkBGRwKAcMcCw//HBoBXB0IASYdCRL/HRsBXB4HAQweCBT/HhwBMx8HAZwfCBT/HxwBriAGASYgBwr/IBEC2iATCv8gHQEmIQYBiyEHCP8hDwHDIRABGSETARkhFAHDIRUI/yEdAWsiBgHaIgcI/yIPARkiFAEzIhUI/yIdAa4jBgj/Iw4BwyMVCP8jHQHaJAYIriQOAXokFQHDJBYI/yUVAa4lFgj/JhUBriYWCP8nFQGuJxYI/ygMARkoDQFOKA4BiygPAa4oEA7/KQoBMykLAZwpDBL/KgkBeioKFP8rCAHDKwkV/ywHAYssCBb/LQYBMy0HCf8tEAHaLREBXC0SAzMtFQHDLRYI/y4GAa4uBwj/Lg8Biy4QAQwuFQGuLhYI/y8FARkvBgj/Lw4B2i8PAQwvFQGuLxYI/zAFAU4wBgj/MA4BXDAVAa4wFgj/MQUBazEGCP8xDgEzMRUBrjEWCP8yBQGcMgYI/zIOAQwyFQGuMhYI/zMFAa4zBgj/Mw4BDDMVAa4zFgj/NAUBrjQGCP80DgEzNBUBrjQWCP81BQFrNQYI/zUOAXo1FAFONRUJ/zYFAU42Bgn/Ng8BXDYSARk2EwFrNhQK/zcFARk3Bhj/OAYBnDgHF/84HgEmOQYBGTkHF/85HgEzOgcBXDoIFv86HgFrOwgBazsJC/87FAHDOxUBJjsWCP87HgHDPAkBQDwKAdo8Cwj/PBMBrjwUAQw8FgHaPBcI/zwfARk9CwFOPQwBnD0NAdo9DgP/PREBnD0SAU4="], "228": [30, "DQcBDA0IAYsNCQHaDQoB/w0LAcMNDAFcDRcBaw0YAcMNGQH/DRoB2g0bAXoNHAEMDgYBGQ4HBv8ODQGLDhYBww4XBf8OHAHDDh0BDA8GAYsPBwf/Dw4BTg8VAU4PFgf/Dx0BixAGCP8QDgGcEBUBnBAWCP8RBgj/EQ4BnBEVAa4RFgj/EgYBnBIHB/8SDgFOEhUBXBIWB/8SHQGLEwYBGRMHBv8TDQHDExYBwxMXBv8THQEZFAcBGRQIAYsUCQL/FAsB2hQMAWsUDQEMFBYBDBQXAWsUGAHaFBkC/xQbAYsUHAEMGg0BQBoOAXoaDwGuGhAE/xoUAdoaFQGuGhYBXBoXARkbCwFOGwwB2hsNC/8bGAGuGxkBJhwJARkcCgHDHAsP/xwaAVwdCAEmHQkS/x0bAVweBwEMHggU/x4cATMfBwGcHwgU/x8cAa4gBgEmIAcK/yARAtogEwr/IB0BJiEGAYshBwj/IQ8BwyEQARkhEwEZIRQBwyEVCP8hHQFrIgYB2iIHCP8iDwEZIhQBMyIVCP8iHQGuIwYI/yMOAcMjFQj/Ix0B2iQGCK4kDgF6JBUBwyQWCP8lFQGuJRYI/yYVAa4mFgj/JxUBricWCP8oDAEZKA0BTigOAYsoDwGuKBAO/ykKATMpCwGcKQwS/yoJAXoqChT/KwgBwysJFf8sBwGLLAgW/y0GATMtBwn/LRAB2i0RAVwtEgMzLRUBwy0WCP8uBgGuLgcI/y4PAYsuEAEMLhUBri4WCP8vBQEZLwYI/y8OAdovDwEMLxUBri8WCP8wBQFOMAYI/zAOAVwwFQGuMBYI/zEFAWsxBgj/MQ4BMzEVAa4xFgj/MgUBnDIGCP8yDgEMMhUBrjIWCP8zBQGuMwYI/zMOAQwzFQGuMxYI/zQFAa40Bgj/NA4BMzQVAa40Fgj/NQUBazUGCP81DgF6NRQBTjUVCf82BQFONgYJ/zYPAVw2EgEZNhMBazYUCv83BQEZNwYY/zgGAZw4Bxf/OB4BJjkGARk5Bxf/OR4BMzoHAVw6CBb/Oh4BazsIAWs7CQv/OxQBwzsVASY7Fgj/Ox4BwzwJAUA8CgHaPAsI/zwTAa48FAEMPBYB2jwXCP88HwEZPQsBTj0MAZw9DQHaPQ4D/z0RAZw9EgFO"], "229": [30, "CQ4BGQkPAYsJEAHaCREC/wkTAdoJFAGLCRUBGQoNAVwKDgj/ChYBawsMAVwLDQr/CxcBawwLARkMDAT/DBABTgwTAUAMFAT/DBgBJg0LAYsNDAP/DQ8BMw0UASYNFQP/DRgBiw4LAcMODAL/Dg4Bww4VAa4OFgL/DhgB2g8LA/8PDgGuDxUBaw8WA/8QCwHaEAwC/xAOAcMQFQGuEBYD/xELAYsRDAP/EQ8BJhEUASYRFQP/ERgBnBILATMSDAT/EhABQBITATMSFAHaEhUD/xIYATMTDAF6Ew0K/xMXAXoUDQF6FA4I/xQWAXoVDgEZFQ8BixUQAdoVEQL/FRMB2hUUAYsVFQEZGg0BQBoOAXoaDwGuGhAE/xoUAdoaFQGuGhYBXBoXARkbCwFOGwwB2hsNC/8bGAGuGxkBJhwJARkcCgHDHAsP/xwaAVwdCAEmHQkS/x0bAVweBwEMHggU/x4cATMfBwGcHwgU/x8cAa4gBgEmIAcK/yARAtogEwr/IB0BJiEGAYshBwj/IQ8BwyEQARkhEwEZIRQBwyEVCP8hHQFrIgYB2iIHCP8iDwEZIhQBMyIVCP8iHQGuIwYI/yMOAcMjFQj/Ix0B2iQGCK4kDgF6JBUBwyQWCP8lFQGuJRYI/yYVAa4mFgj/JxUBricWCP8oDAEZKA0BTigOAYsoDwGuKBAO/ykKATMpCwGcKQwS/yoJAXoqChT/KwgBwysJFf8sBwGLLAgW/y0GATMtBwn/LRAB2i0RAVwtEgMzLRUBwy0WCP8uBgGuLgcI/y4PAYsuEAEMLhUBri4WCP8vBQEZLwYI/y8OAdovDwEMLxUBri8WCP8wBQFOMAYI/zAOAVwwFQGuMBYI/zEFAWsxBgj/MQ4BMzEVAa4xFgj/MgUBnDIGCP8yDgEMMhUBrjIWCP8zBQGuMwYI/zMOAQwzFQGuMxYI/zQFAa40Bgj/NA4BMzQVAa40Fgj/NQUBazUGCP81DgF6NRQBTjUVCf82BQFONgYJ/zYPAVw2EgEZNhMBazYUCv83BQEZNwYY/zgGAZw4Bxf/OB4BJjkGARk5Bxf/OR4BMzoHAVw6CBb/Oh4BazsIAWs7CQv/OxQBwzsVASY7Fgj/Ox4BwzwJAUA8CgHaPAsI/zwTAa48FAEMPBYB2jwXCP88HwEZPQsBTj0MAZw9DQHaPQ4D/z0RAZw9EgFO"], "230": [47, "Gg0BGRoOAVwaDwGcGhABwxoRBP8aFQGuGhYBehoXAUAaHgEMGh8BXBogAZwaIQHaGiID/xolAdoaJgGcGicBThooAQwbCwEzGwwBrhsNC/8bGAHaGxkBQBscAQwbHQF6Gx4L/xspAWscCQEMHAoBnBwLD/8cGgGLHBsBJhwcAdocHQ3/HCoBwxwrAQwdCAEMHQkBwx0KIf8dKwHDHSwBDB4IAcMeCSP/HiwBnB8HAWsfCCX/Hy0BTiAGAQwgByb/IC0B2iEGAU4hBwn/IRAB2iERAVwhEgEzIRMBTiEUAcMhFQz/ISEB2iEiAVwhIwEzISQBXCElAdohJgj/IS4BTiIGAXoiBwj/Ig8BwyIQAQwiFAEMIhUBwyIWCv8iIAHDIiEBDCIlARkiJgj/Ii4BnCMGAa4jBwj/Iw8BQCMVAUAjFgr/IyABGSMmAWsjJwj/JAYBTiQHAZwkCAKuJAoBwyQLBP8kFgn/JB8BiyQmASYkJwj/JC8BMyUOARklFgGuJRcI/yUfAU4lJwj/JS8BXCYWAa4mFwj/Jh8BGSYnCP8mLwFrJxYBricXCP8nJwGuJygH/ycvAa4oFgGuKBcH/ygeAdooJwGuKCgH/ygvAa4pDAEZKQ0BTikOAWspDwOuKRIB2ikTHP8pLwGuKgoBTioLAa4qDCP/Ki8BrisIARkrCQGuKwol/ysvAa4sBwEmLAgn/ywvAa4tBgEMLQcB2i0IJ/8tLwGuLgYBiy4HKP8uLwGuLwUBDC8GCv8vEAFOLxEBGS8WAa4vFwf/Lx4BwzAFAU4wBgn/MA8BJjAWAa4wFwj/MQUBejEGCP8xDgFOMRYBrjEXCP8xHwEmMgUBrjIGCP8yDgEMMhYBrjIXCP8yHwF6MwUBrjMGCP8zFgGuMxcJ/zMgAQw0BQGuNAYI/zQOAQw0FgGuNBcJ/zQgAXo0KwEMNCwBTjUFAYs1Bgj/NQ4BTjUVASY1Fgv/NSEBazUpAQw1KgFrNSsC/zUtASY2BQFcNgYJ/zYPASY2EwEMNhQBazYVDf82IgHaNiMBazYkAzM2JwFrNigBizYpBP82LQF6NwUBGTcGCv83EAOuNxMb/zgGAa44Byf/OC4BQDkGATM5BxP/ORoB2jkbE/85LgGcOgcBejoIEf86GQFOOhoBJjobAdo6HBL/Oi4BizsIAYs7CQ//OxgBQDsbAQw7HAGuOx0Q/zstAUA8CQFAPAoB2jwLC/88FgF6PBcBDDwdAU48HgHaPB8L/zwqAdo8KwFcPCwBDD0LAUA9DAGLPQ0Brj0OBP89EgHDPRMBiz0UAU49FQEMPR8BQD0gAXo9IQGuPSIE/z0mAdo9JwGuPSgBaz0pASY="], "231": [29, "Gg0BJhoOAWsaDwGuGhAB2hoRBP8aFQGuGhYBaxoXASYbCwEzGwwBrhsNC/8bGAGuGxkBJhwKAXocCw//HBoBTh0JAYsdChH/HRsBXB4IAXoeCRP/HhwBQB8HATMfCBT/HxwB2h8dAQwgBwGuIAgV/yAdAVwhBgEzIQcJ/yEQAZwhEQFOIRIBMyETAU4hFAHDIRUI/yEdAdoiBgGLIgcI/yIPAVwiFQGuIhYI/yIeARkjBgj/Iw4B2iMVARkjFgj/Ix4BTiQFASYkBgj/JA4BayQWAcMkFwf/JB4BayUFAU4lBgj/JQ4BMyUWAZwlFwf/JR4BeiYFAWsmBgj/Jg4BJiYWAWsmFwf/Jh4BricFAYsnBgj/KAUBrigGCP8pBQGuKQYI/yoFAa4qBgj/KwUBrisGCP8sBQGuLAYI/y0FAa4tBgj/LgUBri4GCP8vBQGuLwYI/zAFAYswBgj/MQUBazEGCP8xDgEZMgUBTjIGCP8yDgEzMhYBazIXB/8yHgGuMwUBJjMGCP8zDgFcMxYBrjMXB/8zHgFrNAYI/zQOAa40FQEMNBYI/zQeAWs1BgGLNQcI/zUPAU41FQGLNRYI/zUeATM2BgEzNgcJ/zYQAYs2EQFANhIBMzYTAU42FAGuNhUJ/zcHAa43CBX/Nx0BazgHATM4CBX/OB0BDDkIAXo5CRP/ORwBQDoJAYs6ChH/OhsBTjsKAXo7Cw//OxoBTjwLATM8DAGuPA0L/zwYAYs8GQEZPQ0BJj0OAWs9DwGuPRAB2j0RA/89FAHaPRUBrj0WAVw9FwEZPg8G/z4VAWs/DgEzPw8G/z8VAVxADgFcQA8H/0AWAa5AFwEMQQ4BekEPCf9BGAEMQg4BTkIPAZxCEAj/QhgBi0MQAQxDEQGcQxIH/0QRAUBEEgf/RREBM0USB/9GEQFrRhIH/0cPARlHEAFORxEH/0cYAcNIDwFrSBAI/0gYAWtJDwFrSRAH/0kXAdpJGAEMSg8Ba0oQB/9KFwEmSw8Ba0sQBf9LFQGuSxYBGUwPAWtMEAL/TBIBrkwTAXpMFAEm"], "232": [31, "DAYBTgwHCf8MEAFcDQcBXA0ICf8NEQEZDggBiw4JCP8OEQGcDwkBnA8KCP8PEgEzEAkBDBAKAcMQCwf/EBIB2hATAQwRCgEMEQsI/xETAWsSCwEmEgwI/xIUASYTDAEzEw0H/xMUAa4UDQFOFA4H/xQVAU4VDgF6FQ8H/xUWAQwaDQEMGg4BThoPAYsaEAGuGhEE/xoVAa4aFgGLGhcBThsLAQwbDAFrGw0M/xsZAWscCgEmHAsP/xwaAcMcGwEMHQkBJh0KEf8dGwHDHRwBDB4IARkeCRP/HhwBrh8IAa4fCRT/Hx0BTiAHAU4gCBX/IB0B2iEHAdohCAn/IREBayESAjMhFAF6IRUJ/yEeAU4iBgEmIgcI/yIPAdoiEAEMIhUBJiIWCP8iHgGcIwYBeiMHCP8jDwEzIxYBayMXCP8kBgHDJAcH/yQOAdokFgEZJBcI/yQfATMlBQEMJQYI/yUOAZwlFwj/JR8BXCYFATMmBgj/Jg4BayYXAa4mGAf/Jh8BaycFAU4nBgj/Jw4BTicXAa4nGAf/Jx8BrigFAWsoBgj/KA4BXCgPCDMoFwHDKBgH/ygfAa4pBQFrKQYZ/ykfAa4qBQFrKgYZ/yofAa4rBQFrKwYZ/ysfAa4sBQFrLAYZ/ywfAa4tBQFrLQYZ/y0fAa4uBQFrLgYZ/y4fAa4vBQFrLwYI/y8OATMwBQFrMAYI/zAOAUAxBQFAMQYI/zEOAWsyBQEmMgYI/zIOAZwzBgn/Mw8BGTMbARk0BgGcNAcI/zQPAZw0GgEmNBsB/zQcAVw1BgFANQcJ/zUQAVw1GAEMNRkBazUaA/81HQEZNgcB2jYICf82EQHaNhIBazYTAUA2FAIzNhYBazYXAZw2GAX/Nh0BnDcHAU43CBb/Nx4BQDgIAa44CRb/OB8BDDkIAQw5CRX/OR4BwzkfAQw6CQEmOgoT/zodAcM6HgEMOwoBDDsLAa47DBD/OxwBazwMAUA8DQHDPA4M/zwaAYs8GwEZPQ4BJj0PAWs9EAGuPREB2j0SBP89FgHDPRcBnD0YAU49GQEM"], "233": [31, "DBMBiwwUCf8MHQEmDRIBMw0TCf8NHAEmDhIBww4TCP8OGwFODxEBaw8SCP8PGgFrEBABGRARCP8QGQGLERABnBERB/8RGAHDEg8BMxIQB/8SFwHDEhgBDBMOAQwTDwHaExAH/xMXARkUDgFrFA8H/xQWASYVDQEZFQ4H/xUVAU4aDQEMGg4BThoPAYsaEAGuGhEE/xoVAa4aFgGLGhcBThsLAQwbDAFrGw0M/xsZAWscCgEmHAsP/xwaAcMcGwEMHQkBJh0KEf8dGwHDHRwBDB4IARkeCRP/HhwBrh8IAa4fCRT/Hx0BTiAHAU4gCBX/IB0B2iEHAdohCAn/IREBayESAjMhFAF6IRUJ/yEeAU4iBgEmIgcI/yIPAdoiEAEMIhUBJiIWCP8iHgGcIwYBeiMHCP8jDwEzIxYBayMXCP8kBgHDJAcH/yQOAdokFgEZJBcI/yQfATMlBQEMJQYI/yUOAZwlFwj/JR8BXCYFATMmBgj/Jg4BayYXAa4mGAf/Jh8BaycFAU4nBgj/Jw4BTicXAa4nGAf/Jx8BrigFAWsoBgj/KA4BXCgPCDMoFwHDKBgH/ygfAa4pBQFrKQYZ/ykfAa4qBQFrKgYZ/yofAa4rBQFrKwYZ/ysfAa4sBQFrLAYZ/ywfAa4tBQFrLQYZ/y0fAa4uBQFrLgYZ/y4fAa4vBQFrLwYI/y8OATMwBQFrMAYI/zAOAUAxBQFAMQYI/zEOAWsyBQEmMgYI/zIOAZwzBgn/Mw8BGTMbARk0BgGcNAcI/zQPAZw0GgEmNBsB/zQcAVw1BgFANQcJ/zUQAVw1GAEMNRkBazUaA/81HQEZNgcB2jYICf82EQHaNhIBazYTAUA2FAIzNhYBazYXAZw2GAX/Nh0BnDcHAU43CBb/Nx4BQDgIAa44CRb/OB8BDDkIAQw5CRX/OR4BwzkfAQw6CQEmOgoT/zodAcM6HgEMOwoBDDsLAa47DBD/OxwBazwMAUA8DQHDPA4M/zwaAYs8GwEZPQ4BJj0PAWs9EAGuPREB2j0SBP89FgHDPRcBnD0YAU49GQEM"], "234": [31, "DA4BJgwPBf8MFAHDDBUBDA0NASYNDgf/DRUBww0WAQwODAEmDg0J/w4WAYsPCwEMDwwBww8NCv8PFwGLEAoBDBALAcMQDAX/EBEBwxASBv8QGAGLEQkBDBEKAcMRCwb/EREBGRESAU4REwb/ERkBixIIAQwSCQHDEgoG/xIQASYSEwFcEhQG/xIaAYsTBwEMEwgBwxMJBv8TDwEzExQBixMVBv8TGwFcFAcBehQIBv8UDgFOFBUBixQWBv8UHAFAGg0BDBoOAU4aDwGLGhABrhoRBP8aFQGuGhYBixoXAU4bCwEMGwwBaxsNDP8bGQFrHAoBJhwLD/8cGgHDHBsBDB0JASYdChH/HRsBwx0cAQweCAEZHgkT/x4cAa4fCAGuHwkU/x8dAU4gBwFOIAgV/yAdAdohBwHaIQgJ/yERAWshEgIzIRQBeiEVCf8hHgFOIgYBJiIHCP8iDwHaIhABDCIVASYiFgj/Ih4BnCMGAXojBwj/Iw8BMyMWAWsjFwj/JAYBwyQHB/8kDgHaJBYBGSQXCP8kHwEzJQUBDCUGCP8lDgGcJRcI/yUfAVwmBQEzJgYI/yYOAWsmFwGuJhgH/yYfAWsnBQFOJwYI/ycOAU4nFwGuJxgH/ycfAa4oBQFrKAYI/ygOAVwoDwgzKBcBwygYB/8oHwGuKQUBaykGGf8pHwGuKgUBayoGGf8qHwGuKwUBaysGGf8rHwGuLAUBaywGGf8sHwGuLQUBay0GGf8tHwGuLgUBay4GGf8uHwGuLwUBay8GCP8vDgEzMAUBazAGCP8wDgFAMQUBQDEGCP8xDgFrMgUBJjIGCP8yDgGcMwYJ/zMPARkzGwEZNAYBnDQHCP80DwGcNBoBJjQbAf80HAFcNQYBQDUHCf81EAFcNRgBDDUZAWs1GgP/NR0BGTYHAdo2CAn/NhEB2jYSAWs2EwFANhQCMzYWAWs2FwGcNhgF/zYdAZw3BwFONwgW/zceAUA4CAGuOAkW/zgfAQw5CAEMOQkV/zkeAcM5HwEMOgkBJjoKE/86HQHDOh4BDDsKAQw7CwGuOwwQ/zscAWs8DAFAPA0BwzwODP88GgGLPBsBGT0OASY9DwFrPRABrj0RAdo9EgT/PRYBwz0XAZw9GAFOPRkBDA=="], "235": [31, "DQcBJg0IAYsNCQL/DQsBrg0MAUANFgEMDRcBiw0YAdoNGQH/DRoBww0bAWsOBgEmDgcG/w4NAXoOFQEMDhYBww4XBf8OHAHDDwYB2g8HB/8PDgEmDxUBiw8WB/8PHQFcEAUBGRAGCP8QDgFrEBUB2hAWB/8QHQGuEQUBGREGCP8RDgFrERUB2hEWB/8RHQGuEgYB2hIHB/8SDgEmEhUBixIWB/8SHQFcEwYBQBMHBv8TDQGLExUBGRMWBv8THAHDEx0BDBQHASYUCAGcFAkC/xQLAcMUDAFOFBYBGRQXAYsUGAL/FBoB2hQbAWsUHAEMGg0BDBoOAU4aDwGLGhABrhoRBP8aFQGuGhYBixoXAU4bCwEMGwwBaxsNDP8bGQFrHAoBJhwLD/8cGgHDHBsBDB0JASYdChH/HRsBwx0cAQweCAEZHgkT/x4cAa4fCAGuHwkU/x8dAU4gBwFOIAgV/yAdAdohBwHaIQgJ/yERAWshEgIzIRQBeiEVCf8hHgFOIgYBJiIHCP8iDwHaIhABDCIVASYiFgj/Ih4BnCMGAXojBwj/Iw8BMyMWAWsjFwj/JAYBwyQHB/8kDgHaJBYBGSQXCP8kHwEzJQUBDCUGCP8lDgGcJRcI/yUfAVwmBQEzJgYI/yYOAWsmFwGuJhgH/yYfAWsnBQFOJwYI/ycOAU4nFwGuJxgH/ycfAa4oBQFrKAYI/ygOAVwoDwgzKBcBwygYB/8oHwGuKQUBaykGGf8pHwGuKgUBayoGGf8qHwGuKwUBaysGGf8rHwGuLAUBaywGGf8sHwGuLQUBay0GGf8tHwGuLgUBay4GGf8uHwGuLwUBay8GCP8vDgEzMAUBazAGCP8wDgFAMQUBQDEGCP8xDgFrMgUBJjIGCP8yDgGcMwYJ/zMPARkzGwEZNAYBnDQHCP80DwGcNBoBJjQbAf80HAFcNQYBQDUHCf81EAFcNRgBDDUZAWs1GgP/NR0BGTYHAdo2CAn/NhEB2jYSAWs2EwFANhQCMzYWAWs2FwGcNhgF/zYdAZw3BwFONwgW/zceAUA4CAGuOAkW/zgfAQw5CAEMOQkV/zkeAcM5HwEMOgkBJjoKE/86HQHDOh4BDDsKAQw7CwGuOwwQ/zscAWs8DAFAPA0BwzwODP88GgGLPBsBGT0OASY9DwFrPRABrj0RAdo9EgT/PRYBwz0XAZw9GAFOPRkBDA=="], "236": [17, "DAABrgwBCf8MCgEMDQABDA0BAcMNAgj/DQoBiw4BARkOAgn/DgsBMw8CASYPAwj/DwsBwxADAUAQBAj/EAwBaxEEAU4RBQj/EQ0BGRIFAYsSBgf/Eg0BrhMGAYsTBwf/Ew4BQBQGAQwUBwHDFAgG/xQOAdoUDwEMFQcBDBUIAdoVCQb/FQ8BehsHCP8bDwGuHAcI/xwPAa4dBwj/HQ8Brh4HCP8eDwGuHwcI/x8PAa4gBwj/IA8BriEHCP8hDwGuIgcI/yIPAa4jBwj/Iw8BriQHCP8kDwGuJQcI/yUPAa4mBwj/Jg8BricHCP8nDwGuKAcI/ygPAa4pBwj/KQ8BrioHCP8qDwGuKwcI/ysPAa4sBwj/LA8Bri0HCP8tDwGuLgcI/y4PAa4vBwj/Lw8BrjAHCP8wDwGuMQcI/zEPAa4yBwj/Mg8BrjMHCP8zDwGuNAcI/zQPAa41Bwj/NQ8BrjYHCP82DwGuNwcI/zcPAa44Bwj/OA8BrjkHCP85DwGuOgcI/zoPAa47Bwj/Ow8BrjwHCP88DwGu"], "237": [17, "DAwBGQwNCf8MFgGLDQwBrg0NCP8NFQGcDgsBQA4MCP8OFAHDDhUBDA8KAQwPCwn/DxQBDBAKAXoQCwj/EBMBJhEJASYRCgj/ERIBQBIJAa4SCgf/EhEBThMIAVwTCQf/ExABehQHAQwUCAf/FA8BixUHAYsVCAb/FQ4BwxUPAQwbBwj/Gw8BrhwHCP8cDwGuHQcI/x0PAa4eBwj/Hg8Brh8HCP8fDwGuIAcI/yAPAa4hBwj/IQ8BriIHCP8iDwGuIwcI/yMPAa4kBwj/JA8BriUHCP8lDwGuJgcI/yYPAa4nBwj/Jw8BrigHCP8oDwGuKQcI/ykPAa4qBwj/Kg8BrisHCP8rDwGuLAcI/ywPAa4tBwj/LQ8Bri4HCP8uDwGuLwcI/y8PAa4wBwj/MA8BrjEHCP8xDwGuMgcI/zIPAa4zBwj/Mw8BrjQHCP80DwGuNQcI/zUPAa42Bwj/Ng8BrjcHCP83DwGuOAcI/zgPAa45Bwj/OQ8BrjoHCP86DwGuOwcI/zsPAa48Bwj/PA8Brg=="], "238": [17, "DQgBiw0JBf8NDgFODgcBeg4IB/8ODwFODwYBTg8HCf8PEAFOEAUBThAGC/8QEQEmEQQBThEFBv8RCwHDEQwG/xESASYSAwFOEgQG/xIKAYsSDAHDEg0G/xITASYTAgFAEwMG/xMJAZwTDAEMEw0BwxMOBv8TFAEmFAEBJhQCBv8UCAHDFAkBDBQNAQwUDgf/FBUBJhUAARkVAQb/FQcBwxUIAQwVDgEmFQ8H/xUWARkbBwj/Gw8BrhwHCP8cDwGuHQcI/x0PAa4eBwj/Hg8Brh8HCP8fDwGuIAcI/yAPAa4hBwj/IQ8BriIHCP8iDwGuIwcI/yMPAa4kBwj/JA8BriUHCP8lDwGuJgcI/yYPAa4nBwj/Jw8BrigHCP8oDwGuKQcI/ykPAa4qBwj/Kg8BrisHCP8rDwGuLAcI/ywPAa4tBwj/LQ8Bri4HCP8uDwGuLwcI/y8PAa4wBwj/MA8BrjEHCP8xDwGuMgcI/zIPAa4zBwj/Mw8BrjQHCP80DwGuNQcI/zUPAa42Bwj/Ng8BrjcHCP83DwGuOAcI/zgPAa45Bwj/OQ8BrjoHCP86DwGuOwcI/zsPAa48Bwj/PA8Brg=="], "239": [17, "DQEBTg0CAa4NAwH/DQQB2g0FAYsNBgEZDRABMw0RAZwNEgL/DRQBnA0VATMOAAGLDgEG/w4HASYODwFODhAG/w4WAU4PAAf/DwcBrg8OAQwPDwj/DxcBDBAACP8QDgEzEA8I/xAXATMRAAj/EQ4BMxEPCP8RFwEzEgAH/xIHAa4SDgEMEg8I/xIXAQwTAAGLEwEG/xMHASYTDwFOExAG/xMWAU4UAQFrFAIB2hQDAv8UBQGcFAYBJhQQAUAUEQHDFBIC/xQUAcMUFQFAGwcI/xsPAa4cBwj/HA8Brh0HCP8dDwGuHgcI/x4PAa4fBwj/Hw8BriAHCP8gDwGuIQcI/yEPAa4iBwj/Ig8BriMHCP8jDwGuJAcI/yQPAa4lBwj/JQ8BriYHCP8mDwGuJwcI/ycPAa4oBwj/KA8BrikHCP8pDwGuKgcI/yoPAa4rBwj/Kw8BriwHCP8sDwGuLQcI/y0PAa4uBwj/Lg8Bri8HCP8vDwGuMAcI/zAPAa4xBwj/MQ8BrjIHCP8yDwGuMwcI/zMPAa40Bwj/NA8BrjUHCP81DwGuNgcI/zYPAa43Bwj/Nw8BrjgHCP84DwGuOQcI/zkPAa46Bwj/Og8BrjsHCP87DwGuPAcI/zwPAa4="], "240": [32, "DAsBJgwMAdoMDQGLDA4BQA0LAYsNDAP/DQ8B2g0QAWsNEQEMDgoBDA4LB/8OEgFrDhMBDA4aASYOGwFODwoBTg8LCP8PEwHaDxQBMw8ZAVwPGgL/DxwBGRAKAcMQCwr/EBUBehAXAQwQGAGcEBkD/xAcAa4RCQEmEQoM/xEWAcMRFwb/ER0BQBIJAYsSChL/EhwBaxMJARkTCgFcEwsB2hMMDv8TGgHaExsBMxQMAU4UDQHaFA4M/xQaARkVDgFrFQ8L/xUaAa4WDwFOFhAL/xYbAWsXDgFcFw8N/xccASYYDAEMGA0BrhgODv8YHAGuGQwBwxkNBf8ZEgGuGRMBwxkUCf8ZHQFAGgwBMxoNBP8aEQFrGhMBGRoUCf8aHQHaGw0BixsOAf8bDwHaGxABMxsUAUAbFQn/Gx4BQBwNAQwcDgGLHA8BDBwVAa4cFgj/HB4BnB0VATMdFgn/HR8BGR4WAa4eFwj/Hh8BXB8MAQwfDQFOHw4BnB8PAdofEAP/HxMBrh8UAXofFQEZHxYBTh8XCP8fHwGuIAsBXCAMCv8gFgGLIBcJ/yEJAQwhCgGcIQsV/yEgATMiCQGuIgoW/yIgAVwjCAF6IwkX/yMgAXokBwEzJAgY/yQgAa4lBwGuJQgL/yUTAa4lFAz/JSABwyYGARkmBwn/JhAB2iYRATMmFQEZJhYBiyYXCv8nBgF6JwcJ/ycQAQwnFwFOJxgJ/ygGAcMoBwj/KA8BTigYAcMoGQj/KQUBDCkGCP8pDgHaKRgBrikZCP8qBQEzKgYI/yoOAYsqGAGuKhkI/ysFAVwrBgj/Kw4BXCsYAa4rGQj/LAUBaywGCP8sDgEzLBgBriwZCP8tBQFrLQYI/y0OATMtGAGuLRkI/y4FAWsuBgj/Lg4BMy4YAdouGQf/LiABri8FAWsvBgj/Lw4BMy8YCP8vIAGuMAUBazAGCP8wDgEzMBcBGTAYCP8wIAFrMQUBXDEGCP8xDgFcMRcBTjEYCP8xIAFAMgUBMzIGCP8yDgGLMhcBizIYCP8yIAEMMwYJ/zMPAQwzFgEMMxcI/zMfAZw0BgGcNAcI/zQPAWs0FgFrNBcI/zQfAU41BgFANQcJ/zUQAU41FQFONRYI/zUeAdo2BwHaNggJ/zYRAYs2EgJANhQBizYVCf82HgFcNwcBQDcIFf83HQHDOAgBnDgJFP84HQEmOQgBDDkJAcM5ChL/ORwBTjoJARk6CgHDOgsQ/zobAU47CgEMOwsBrjsMDv87GgFOPAwBTjwNAdo8Dgr/PBgBizwZARk9DgFAPQ8Biz0QAa49EQT/PRUBrj0WAVw9FwEZ"], "241": [32, "DgsBDA4MAWsODQHaDg4C/w4QAZwOEQEzDhcBGQ4YBP8OHAGuDwoBDA8LAcMPDAb/DxIBrg8TATMPFwFrDxgE/w8cAa4QCgHDEAsJ/xAUAdoQFQGuEBYBwxAXBf8QHAF6EQkBThEKEv8RHAFAEgkB2hIKEf8SGwHaEwgBJhMJBv8TDwGuExABwxMRCv8TGwEzFAgBThQJBP8UDQHaFA4BDBQRARkUEgGLFBMH/xQaAU4VCAFrFQkE/xUNAWsVEwEzFRQBixUVA/8VGAGcFRkBJhoSATMaEwGLGhQBwxoVA/8aGAGuGhkBXBoaARkbBgj/Gw4BMxsQARkbEQGuGxIJ/xsbAU4cBgj/HA4BThwPASYcEAz/HBwBax0GCP8dDgGcHQ8O/x0dATMeBhf/Hh0Brh8GGP8fHgEmIAYY/yAeAXohBgr/IRAB2iERAWshEgEzIRMBTiEUAYshFQn/IR4BwyIGCf8iDwHDIhABDCIVAVwiFgn/IwYJ/yMPAQwjFgHaIxcI/yMfASYkBgj/JA4BriQWAYskFwj/JB8BMyUGCP8lDgGuJRYBayUXCP8lHwEzJgYI/yYOAa4mFgFrJhcI/yYfATMnBgj/Jw4BricWAWsnFwj/Jx8BMygGCP8oDgGuKBYBaygXCP8oHwEzKQYI/ykOAa4pFgFrKRcI/ykfATMqBgj/Kg4BrioWAWsqFwj/Kh8BMysGCP8rDgGuKxYBaysXCP8rHwEzLAYI/ywOAa4sFgFrLBcI/ywfATMtBgj/LQ4Bri0WAWstFwj/LR8BMy4GCP8uDgGuLhYBay4XCP8uHwEzLwYI/y8OAa4vFgFrLxcI/y8fATMwBgj/MA4BrjAWAWswFwj/MB8BMzEGCP8xDgGuMRYBazEXCP8xHwEzMgYI/zIOAa4yFgFrMhcI/zIfATMzBgj/Mw4BrjMWAWszFwj/Mx8BMzQGCP80DgGuNBYBazQXCP80HwEzNQYI/zUOAa41FgFrNRcI/zUfATM2Bgj/Ng4BrjYWAWs2Fwj/Nh8BMzcGCP83DgGuNxYBazcXCP83HwEzOAYI/zgOAa44FgFrOBcI/zgfATM5Bgj/OQ4BrjkWAWs5Fwj/OR8BMzoGCP86DgGuOhYBazoXCP86HwEzOwYI/zsOAa47FgFrOxcI/zsfATM8Bgj/PA4BrjwWAWs8Fwj/PB8BMw=="], "242": [32, "DAcBTgwICf8MEQFcDQgBXA0JCf8NEgEZDgkBiw4KCP8OEgGcDwoBnA8LCP8PEwEzEAoBDBALAcMQDAf/EBMB2hAUAQwRCwEMEQwI/xEUAWsSDAEmEg0I/xIVASYTDQEzEw4H/xMVAa4UDgFOFA8H/xQWAU4VDwF6FRAH/xUXAQwaDQEMGg4BThoPAYsaEAHDGhEE/xoVAa4aFgF6GhcBQBsLAQwbDAFrGw0L/xsYAdobGQFOHAoBJhwLAdocDA7/HBoBwxwbARkdCQFOHQoS/x0cASYeCAEmHgkU/x4dAQwfBwEMHwgB2h8JFP8fHQGuIAcBayAIFv8gHgFAIQYBDCEHCv8hEQF6IRIBMyETAUAhFAGLIRUJ/yEeAdoiBgFOIgcJ/yIQASYiFQFOIhYJ/yIfATMjBgGuIwcI/yMPAU4jFgGLIxcI/yMfAYskBQEMJAYI/yQOAdokFgEZJBcI/yQfAdolBQEzJQYI/yUOAXolFwHDJRgI/yUgARkmBQFrJgYI/yYOAU4mFwF6JhgI/yYgATMnBQFrJwYI/ycOATMnFwFOJxgI/ycgAVwoBQGuKAYI/ygXATMoGAj/KCABaykFAa4pBgj/KRcBMykYCP8pIAFrKgUBrioGCP8qFwEzKhgI/yogAWsrBQGuKwYI/ysXATMrGAj/KyABaywFAa4sBgj/LBcBMywYCP8sIAFrLQUBri0GCP8tFwEzLRgI/y0gAWsuBQGuLgYI/y4XATMuGAj/LiABay8FAa4vBgj/LxcBMy8YCP8vIAFrMAUBazAGCP8wDgEzMBcBQDAYCP8wIAFcMQUBazEGCP8xDgFAMRcBazEYCP8xIAEzMgUBMzIGCP8yDgF6MhcBnDIYCP8yIAEZMwUBDDMGCP8zDgHaMxYBDDMXCP8zHwHaNAYBrjQHCP80DwFONBYBXDQXCP80HwGLNQYBTjUHCf81EAEmNRUBJjUWCf81HwEzNgYBDDYHCv82EQF6NhIBMzYTAUA2FAF6NhUJ/zYeAdo3BwFrNwgW/zceAUA4BwEMOAgB2jgJFP84HQGuOQgBJjkJFP85HQEMOgkBQDoKEv86HAEmOwoBJjsLAdo7DA7/OxoBwzsbARk8CwEMPAwBazwNDP88GQFrPQ0BDD0OAU49DwGLPRABrj0RBP89FQGuPRYBiz0XAUA="], "243": [32, "DBQBnAwVCf8MHgEZDRMBMw0UCf8NHQEmDhIBDA4TAdoOFAj/DhwBTg8SAWsPEwj/DxsBThARARkQEgj/EBoBixERAa4REgf/ERkBnBIQAU4SEQf/EhgBwxIZAQwTDwEMExAH/xMXAdoTGAEMFA8BehQQB/8UFwEmFQ4BJhUPB/8VFgEzGg0BDBoOAU4aDwGLGhABwxoRBP8aFQGuGhYBehoXAUAbCwEMGwwBaxsNC/8bGAHaGxkBThwKASYcCwHaHAwO/xwaAcMcGwEZHQkBTh0KEv8dHAEmHggBJh4JFP8eHQEMHwcBDB8IAdofCRT/Hx0BriAHAWsgCBb/IB4BQCEGAQwhBwr/IREBeiESATMhEwFAIRQBiyEVCf8hHgHaIgYBTiIHCf8iEAEmIhUBTiIWCf8iHwEzIwYBriMHCP8jDwFOIxYBiyMXCP8jHwGLJAUBDCQGCP8kDgHaJBYBGSQXCP8kHwHaJQUBMyUGCP8lDgF6JRcBwyUYCP8lIAEZJgUBayYGCP8mDgFOJhcBeiYYCP8mIAEzJwUBaycGCP8nDgEzJxcBTicYCP8nIAFcKAUBrigGCP8oFwEzKBgI/yggAWspBQGuKQYI/ykXATMpGAj/KSABayoFAa4qBgj/KhcBMyoYCP8qIAFrKwUBrisGCP8rFwEzKxgI/ysgAWssBQGuLAYI/ywXATMsGAj/LCABay0FAa4tBgj/LRcBMy0YCP8tIAFrLgUBri4GCP8uFwEzLhgI/y4gAWsvBQGuLwYI/y8XATMvGAj/LyABazAFAWswBgj/MA4BMzAXAUAwGAj/MCABXDEFAWsxBgj/MQ4BQDEXAWsxGAj/MSABMzIFATMyBgj/Mg4BejIXAZwyGAj/MiABGTMFAQwzBgj/Mw4B2jMWAQwzFwj/Mx8B2jQGAa40Bwj/NA8BTjQWAVw0Fwj/NB8BizUGAU41Bwn/NRABJjUVASY1Fgn/NR8BMzYGAQw2Bwr/NhEBejYSATM2EwFANhQBejYVCf82HgHaNwcBazcIFv83HgFAOAcBDDgIAdo4CRT/OB0BrjkIASY5CRT/OR0BDDoJAUA6ChL/OhwBJjsKASY7CwHaOwwO/zsaAcM7GwEZPAsBDDwMAWs8DQz/PBkBaz0NAQw9DgFOPQ8Biz0QAa49EQT/PRUBrj0WAYs9FwFA"], "244": [32, "DA8BJgwQBf8MFQHDDBYBDA0OASYNDwf/DRYBww0XAQwODQEmDg4J/w4XAYsPDAEMDw0Bww8OCv8PGAGLEAsBDBAMAcMQDQX/EBIBwxATBv8QGQGLEQoBDBELAcMRDAb/ERIBGRETAU4RFAb/ERoBixIJAQwSCgHDEgsG/xIRASYSFAFcEhUG/xIbAYsTCAEMEwkBwxMKBv8TEAEzExUBixMWBv8THAFcFAgBehQJBv8UDwFOFBYBixQXBv8UHQFAGg0BDBoOAU4aDwGLGhABwxoRBP8aFQGuGhYBehoXAUAbCwEMGwwBaxsNC/8bGAHaGxkBThwKASYcCwHaHAwO/xwaAcMcGwEZHQkBTh0KEv8dHAEmHggBJh4JFP8eHQEMHwcBDB8IAdofCRT/Hx0BriAHAWsgCBb/IB4BQCEGAQwhBwr/IREBeiESATMhEwFAIRQBiyEVCf8hHgHaIgYBTiIHCf8iEAEmIhUBTiIWCf8iHwEzIwYBriMHCP8jDwFOIxYBiyMXCP8jHwGLJAUBDCQGCP8kDgHaJBYBGSQXCP8kHwHaJQUBMyUGCP8lDgF6JRcBwyUYCP8lIAEZJgUBayYGCP8mDgFOJhcBeiYYCP8mIAEzJwUBaycGCP8nDgEzJxcBTicYCP8nIAFcKAUBrigGCP8oFwEzKBgI/yggAWspBQGuKQYI/ykXATMpGAj/KSABayoFAa4qBgj/KhcBMyoYCP8qIAFrKwUBrisGCP8rFwEzKxgI/ysgAWssBQGuLAYI/ywXATMsGAj/LCABay0FAa4tBgj/LRcBMy0YCP8tIAFrLgUBri4GCP8uFwEzLhgI/y4gAWsvBQGuLwYI/y8XATMvGAj/LyABazAFAWswBgj/MA4BMzAXAUAwGAj/MCABXDEFAWsxBgj/MQ4BQDEXAWsxGAj/MSABMzIFATMyBgj/Mg4BejIXAZwyGAj/MiABGTMFAQwzBgj/Mw4B2jMWAQwzFwj/Mx8B2jQGAa40Bwj/NA8BTjQWAVw0Fwj/NB8BizUGAU41Bwn/NRABJjUVASY1Fgn/NR8BMzYGAQw2Bwr/NhEBejYSATM2EwFANhQBejYVCf82HgHaNwcBazcIFv83HgFAOAcBDDgIAdo4CRT/OB0BrjkIASY5CRT/OR0BDDoJAUA6ChL/OhwBJjsKASY7CwHaOwwO/zsaAcM7GwEZPAsBDDwMAWs8DQz/PBkBaz0NAQw9DgFOPQ8Biz0QAa49EQT/PRUBrj0WAYs9FwFA"], "245": [32, "DQwBaw0NAcMNDgL/DRABnA0RATMNFwEMDRgF/w4KAQwOCwHDDgwG/w4SAa4OEwEzDhcBXA4YBP8OHAHDDwoBrg8LCf8PFAHaDxUBrg8WAcMPFwX/DxwBnBAJAU4QChL/EBwBThEJAcMRChH/ERsB2hIIARkSCQb/Eg8BrhIQAcMSEQr/EhsBQBMIATMTCQX/Ew4BDBMRARkTEgGLExMH/xMaAU4UCAFcFAkE/xQNAXoUEwEZFBQBixQVA/8UGAGcFBkBMxoNAQwaDgFOGg8BixoQAcMaEQT/GhUBrhoWAXoaFwFAGwsBDBsMAWsbDQv/GxgB2hsZAU4cCgEmHAsB2hwMDv8cGgHDHBsBGR0JAU4dChL/HRwBJh4IASYeCRT/Hh0BDB8HAQwfCAHaHwkU/x8dAa4gBwFrIAgW/yAeAUAhBgEMIQcK/yERAXohEgEzIRMBQCEUAYshFQn/IR4B2iIGAU4iBwn/IhABJiIVAU4iFgn/Ih8BMyMGAa4jBwj/Iw8BTiMWAYsjFwj/Ix8BiyQFAQwkBgj/JA4B2iQWARkkFwj/JB8B2iUFATMlBgj/JQ4BeiUXAcMlGAj/JSABGSYFAWsmBgj/Jg4BTiYXAXomGAj/JiABMycFAWsnBgj/Jw4BMycXAU4nGAj/JyABXCgFAa4oBgj/KBcBMygYCP8oIAFrKQUBrikGCP8pFwEzKRgI/ykgAWsqBQGuKgYI/yoXATMqGAj/KiABaysFAa4rBgj/KxcBMysYCP8rIAFrLAUBriwGCP8sFwEzLBgI/ywgAWstBQGuLQYI/y0XATMtGAj/LSABay4FAa4uBgj/LhcBMy4YCP8uIAFrLwUBri8GCP8vFwEzLxgI/y8gAWswBQFrMAYI/zAOATMwFwFAMBgI/zAgAVwxBQFrMQYI/zEOAUAxFwFrMRgI/zEgATMyBQEzMgYI/zIOAXoyFwGcMhgI/zIgARkzBQEMMwYI/zMOAdozFgEMMxcI/zMfAdo0BgGuNAcI/zQPAU40FgFcNBcI/zQfAYs1BgFONQcJ/zUQASY1FQEmNRYJ/zUfATM2BgEMNgcK/zYRAXo2EgEzNhMBQDYUAXo2FQn/Nh4B2jcHAWs3CBb/Nx4BQDgHAQw4CAHaOAkU/zgdAa45CAEmOQkU/zkdAQw6CQFAOgoS/zocASY7CgEmOwsB2jsMDv87GgHDOxsBGTwLAQw8DAFrPA0M/zwZAWs9DQEMPQ4BTj0PAYs9EAGuPREE/z0VAa49FgGLPRcBQA=="], "246": [32, "DQgBJg0JAYsNCgL/DQwBrg0NAUANFwEMDRgBiw0ZAdoNGgH/DRsBww0cAWsOBwEmDggG/w4OAXoOFgEMDhcBww4YBf8OHQHDDwcB2g8IB/8PDwEmDxYBiw8XB/8PHgFcEAYBGRAHCP8QDwFrEBYB2hAXB/8QHgGuEQYBGREHCP8RDwFrERYB2hEXB/8RHgGuEgcB2hIIB/8SDwEmEhYBixIXB/8SHgFcEwcBQBMIBv8TDgGLExYBGRMXBv8THQHDEx4BDBQIASYUCQGcFAoC/xQMAcMUDQFOFBcBGRQYAYsUGQL/FBsB2hQcAWsUHQEMGg0BDBoOAU4aDwGLGhABwxoRBP8aFQGuGhYBehoXAUAbCwEMGwwBaxsNC/8bGAHaGxkBThwKASYcCwHaHAwO/xwaAcMcGwEZHQkBTh0KEv8dHAEmHggBJh4JFP8eHQEMHwcBDB8IAdofCRT/Hx0BriAHAWsgCBb/IB4BQCEGAQwhBwr/IREBeiESATMhEwFAIRQBiyEVCf8hHgHaIgYBTiIHCf8iEAEmIhUBTiIWCf8iHwEzIwYBriMHCP8jDwFOIxYBiyMXCP8jHwGLJAUBDCQGCP8kDgHaJBYBGSQXCP8kHwHaJQUBMyUGCP8lDgF6JRcBwyUYCP8lIAEZJgUBayYGCP8mDgFOJhcBeiYYCP8mIAEzJwUBaycGCP8nDgEzJxcBTicYCP8nIAFcKAUBrigGCP8oFwEzKBgI/yggAWspBQGuKQYI/ykXATMpGAj/KSABayoFAa4qBgj/KhcBMyoYCP8qIAFrKwUBrisGCP8rFwEzKxgI/ysgAWssBQGuLAYI/ywXATMsGAj/LCABay0FAa4tBgj/LRcBMy0YCP8tIAFrLgUBri4GCP8uFwEzLhgI/y4gAWsvBQGuLwYI/y8XATMvGAj/LyABazAFAWswBgj/MA4BMzAXAUAwGAj/MCABXDEFAWsxBgj/MQ4BQDEXAWsxGAj/MSABMzIFATMyBgj/Mg4BejIXAZwyGAj/MiABGTMFAQwzBgj/Mw4B2jMWAQwzFwj/Mx8B2jQGAa40Bwj/NA8BTjQWAVw0Fwj/NB8BizUGAU41Bwn/NRABJjUVASY1Fgn/NR8BMzYGAQw2Bwr/NhEBejYSATM2EwFANhQBejYVCf82HgHaNwcBazcIFv83HgFAOAcBDDgIAdo4CRT/OB0BrjkIASY5CRT/OR0BDDoJAUA6ChL/OhwBJjsKASY7CwHaOwwO/zsaAcM7GwEZPAsBDDwMAWs8DQz/PBkBaz0NAQw9DgFOPQ8Biz0QAa49EQT/PRUBrj0WAYs9FwFA"], "247": [32, "FhABDBYRAUAWEgFrFhMBXBYUASYXDwFOFxAF/xcVAa4XFgEMGA4BMxgPB/8YFgHDGQ4BnBkPCP8ZFwFOGg4J/xoXAWsbDgn/GxcBaxwOAdocDwj/HBcBax0OAWsdDwj/HRcBGR4OAQweDwHDHhAG/x4WAU4fDwEMHxABax8RAdofEgL/HxQBrh8VAUAkBQGuJAYa/yQgAWslBQGuJQYa/yUgAWsmBQGuJgYa/yYgAWsnBQGuJwYa/ycgAWsoBQGuKAYa/yggAWspBQGuKQYa/ykgAWsqBQGuKgYa/yogAWsvDwEMLxABay8RAdovEgL/LxQBri8VAUAwDgEMMA8BwzAQBv8wFgFOMQ4BazEPCP8xFwEZMg4B2jIPCP8yFwFrMw4J/zMXAWs0Dgn/NBcBazUOAZw1Dwj/NRcBQDYOATM2Dwf/NhYBwzcPAUA3EAX/NxUBrjcWAQw4EAEMOBEBQDgSAWs4EwFcOBQBJg=="], "248": [32, "FhkB2hYaA/8WHQHDFxgBMxcZBP8XHQFOGBgBixgZBP8YHQEMGRcBDBkYBP8ZHAGLGg4BQBoPAYsaEAGuGhEE/xoVAa4aFgJ6GhgE/xocASYbDAFOGw0B2hsODf8bGwHDHAoBDBwLAZwcDA//HBsBXB0JAQwdCgHDHQsQ/x0bAYseCQHDHgoS/x4cAYsfCAFrHwkU/x8dAUAgBwEZIAgW/yAeAQwhBwGLIQgJ/yERAXohEgEzIRMBQCEUAZwhFQn/IR4BayIGARkiBwn/IhABJiIUAYsiFQn/Ih4B2iMGAVwjBwj/Iw8BayMTAQwjFAv/Ix8BQCQGAcMkBwj/JA8BDCQTAU4kFAv/JB8BiyUFAQwlBgj/JQ4BnCUTAcMlFAv/JR8B2iYFATMmBgj/Jg4BayYSASYmEw3/JiABDCcFAVwnBgj/Jw4BMycSAYsnEwT/JxcBiycYCP8nIAEzKAUBaygGCP8oDgEzKBIE/ygWAZwoFwFOKBgI/yggAU4pBQGcKQYI/ykRAU4pEgT/KRYBQCkXATMpGAj/KSABayoFAa4qBgj/KhEBrioSA/8qFQHaKhcBMyoYCP8qIAFrKwUBrisGCP8rEAEZKxEE/ysVAWsrFwEzKxgI/ysgAWssBQGuLAYI/ywQAXosEQT/LBUBGSwXATMsGAj/LCABay0FAa4tBgj/LRAE/y0UAZwtFwEzLRgI/y0gAWsuBQGcLgYI/y4PAU4uEAT/LhQBQC4XATMuGAj/LiABay8FAWsvBgj/Lw4BMy8PAa4vEAP/LxMB2i8XAU4vGAj/LyABTjAFAVwwBgj/MA4BTjAPBP8wEwFrMBcBazAYCP8wIAEzMQUBMzEGDf8xEwEZMRcBizEYCP8xIAEMMgUBDDIGDP8yEgGcMhcB2jIYB/8yHwHaMwYBwzMHC/8zEgFOMxYBJjMXCP8zHwGLNAYBXDQHC/80FgGLNBcI/zQfAUA1BgEZNQcK/zURAXo1FQFONRYI/zUeAdo2BwGLNggJ/zYRAYs2EgEzNhMBQDYUAYs2FQn/Nh4BazcHARk3CBb/Nx4BDDgIAWs4CRT/OB0BQDkJAcM5ChL/ORwBizoJAQw6CgHDOgsQ/zobAa47CgFrOwsP/zsaAYs8CgHaPAsN/zwYAdo8GQEzPQkBQD0KBP89DgF6PQ8Biz0QAa49EQT/PRUBrj0WAXo9FwEzPgkBnD4KBP8+DgEMPwgBDD8JBP8/DQGLQAgBXEAJBP9ADQEmQQgB2kEJA/9BDAHD"], "249": [32, "DAcBawwICf8MEQEzDQgBiw0JCP8NEQHaDgkBww4KCP8OEgFrDwkBDA8KAcMPCwj/DxMBGRAKARkQCwj/EBMBrhELASYRDAj/ERQBQBIMAU4SDQj/EhUBDBMNAU4TDgf/ExUBehQOAYsUDwf/FBYBJhUPAZwVEAb/FRYBwxsGCP8bDgGuGxYBaxsXCP8bHwFrHAYI/xwOAa4cFgFrHBcI/xwfAWsdBgj/HQ4Brh0WAWsdFwj/HR8Bax4GCP8eDgGuHhYBax4XCP8eHwFrHwYI/x8OAa4fFgFrHxcI/x8fAWsgBgj/IA4BriAWAWsgFwj/IB8BayEGCP8hDgGuIRYBayEXCP8hHwFrIgYI/yIOAa4iFgFrIhcI/yIfAWsjBgj/Iw4BriMWAWsjFwj/Ix8BayQGCP8kDgGuJBYBayQXCP8kHwFrJQYI/yUOAa4lFgFrJRcI/yUfAWsmBgj/Jg4BriYWAWsmFwj/Jh8BaycGCP8nDgGuJxYBaycXCP8nHwFrKAYI/ygOAa4oFgFrKBcI/ygfAWspBgj/KQ4BrikWAWspFwj/KR8BayoGCP8qDgGuKhYBayoXCP8qHwFrKwYI/ysOAa4rFgFrKxcI/ysfAWssBgj/LA4BriwWAWssFwj/LB8Bay0GCP8tDgGuLRYBay0XCP8tHwFrLgYI/y4OAa4uFgFrLhcI/y4fAWsvBgj/Lw4Bri8WAWsvFwj/Lx8BazAGCP8wDgGuMBYBazAXCP8wHwFrMQYI/zEOAa4xFgFrMRcI/zEfAWsyBgj/Mg4BwzIWAWsyFwj/Mh8BazMGAdozBwj/MxYBazMXCP8zHwFrNAYBrjQHCP80DwFANBYBrjQXCP80HwFrNQYBizUHCP81DwGuNRUBizUWCf81HwFrNgYBXDYHCf82EAHDNhEDazYUAdo2FQr/Nh8BazcGARk3Bxj/Nx8BazgHAa44CBf/OB8BazkHATM5CBf/OR8BazoIAZw6CQ3/OhYBrjoXCP86HwFrOwgBDDsJAcM7Cgv/OxUBwzsWAQw7Fwj/Ox8BazwJAQw8CgGcPAsJ/zwUAXo8FQEMPBcI/zwfAWs9CwEmPQwBej0NAcM9DgP/PREBwz0SAXo9EwEZ"], "250": [32, "DBQB2gwVCP8MHQHDDB4BDA0TAWsNFAj/DRwB2g0dAQwOEgEZDhMJ/w4cASYPEgGuDxMI/w8bATMQEQFAEBII/xAaAU4REAEMEREB2hESB/8RGQF6EhABaxIRB/8SGAGLEw8BJhMQB/8TFwHDFA8BrhQQBv8UFgHDFBcBDBUOAU4VDwf/FRYBJhsGCP8bDgGuGxYBaxsXCP8bHwFrHAYI/xwOAa4cFgFrHBcI/xwfAWsdBgj/HQ4Brh0WAWsdFwj/HR8Bax4GCP8eDgGuHhYBax4XCP8eHwFrHwYI/x8OAa4fFgFrHxcI/x8fAWsgBgj/IA4BriAWAWsgFwj/IB8BayEGCP8hDgGuIRYBayEXCP8hHwFrIgYI/yIOAa4iFgFrIhcI/yIfAWsjBgj/Iw4BriMWAWsjFwj/Ix8BayQGCP8kDgGuJBYBayQXCP8kHwFrJQYI/yUOAa4lFgFrJRcI/yUfAWsmBgj/Jg4BriYWAWsmFwj/Jh8BaycGCP8nDgGuJxYBaycXCP8nHwFrKAYI/ygOAa4oFgFrKBcI/ygfAWspBgj/KQ4BrikWAWspFwj/KR8BayoGCP8qDgGuKhYBayoXCP8qHwFrKwYI/ysOAa4rFgFrKxcI/ysfAWssBgj/LA4BriwWAWssFwj/LB8Bay0GCP8tDgGuLRYBay0XCP8tHwFrLgYI/y4OAa4uFgFrLhcI/y4fAWsvBgj/Lw4Bri8WAWsvFwj/Lx8BazAGCP8wDgGuMBYBazAXCP8wHwFrMQYI/zEOAa4xFgFrMRcI/zEfAWsyBgj/Mg4BwzIWAWsyFwj/Mh8BazMGAdozBwj/MxYBazMXCP8zHwFrNAYBrjQHCP80DwFANBYBrjQXCP80HwFrNQYBizUHCP81DwGuNRUBizUWCf81HwFrNgYBXDYHCf82EAHDNhEDazYUAdo2FQr/Nh8BazcGARk3Bxj/Nx8BazgHAa44CBf/OB8BazkHATM5CBf/OR8BazoIAZw6CQ3/OhYBrjoXCP86HwFrOwgBDDsJAcM7Cgv/OxUBwzsWAQw7Fwj/Ox8BazwJAQw8CgGcPAsJ/zwUAXo8FQEMPBcI/zwfAWs9CwEmPQwBej0NAcM9DgP/PREBwz0SAXo9EwEZ"], "251": [32, "DQ8BTg0QBf8NFQGLDg4BQA4PB/8OFgGLDw0BJg8OCf8PFwGLEAwBJhANC/8QGAFcEQsBJhEMBv8REgHDERMG/xEZAU4SCgEmEgsG/xIRAcMSEgEMEhMBehIUBv8SGgFOEwkBGRMKBv8TEAHaExEBDBMUAYsTFQb/ExsBThQIAQwUCQHDFAoG/xQQASYUFQGuFBYG/xQcAU4VCAHDFQkG/xUPASYVFQEMFRYBwxUXBv8VHQFAGwYI/xsOAa4bFgFrGxcI/xsfAWscBgj/HA4BrhwWAWscFwj/HB8Bax0GCP8dDgGuHRYBax0XCP8dHwFrHgYI/x4OAa4eFgFrHhcI/x4fAWsfBgj/Hw4Brh8WAWsfFwj/Hx8BayAGCP8gDgGuIBYBayAXCP8gHwFrIQYI/yEOAa4hFgFrIRcI/yEfAWsiBgj/Ig4BriIWAWsiFwj/Ih8BayMGCP8jDgGuIxYBayMXCP8jHwFrJAYI/yQOAa4kFgFrJBcI/yQfAWslBgj/JQ4BriUWAWslFwj/JR8BayYGCP8mDgGuJhYBayYXCP8mHwFrJwYI/ycOAa4nFgFrJxcI/ycfAWsoBgj/KA4BrigWAWsoFwj/KB8BaykGCP8pDgGuKRYBaykXCP8pHwFrKgYI/yoOAa4qFgFrKhcI/yofAWsrBgj/Kw4BrisWAWsrFwj/Kx8BaywGCP8sDgGuLBYBaywXCP8sHwFrLQYI/y0OAa4tFgFrLRcI/y0fAWsuBgj/Lg4Bri4WAWsuFwj/Lh8Bay8GCP8vDgGuLxYBay8XCP8vHwFrMAYI/zAOAa4wFgFrMBcI/zAfAWsxBgj/MQ4BrjEWAWsxFwj/MR8BazIGCP8yDgHDMhYBazIXCP8yHwFrMwYB2jMHCP8zFgFrMxcI/zMfAWs0BgGuNAcI/zQPAUA0FgGuNBcI/zQfAWs1BgGLNQcI/zUPAa41FQGLNRYJ/zUfAWs2BgFcNgcJ/zYQAcM2EQNrNhQB2jYVCv82HwFrNwYBGTcHGP83HwFrOAcBrjgIF/84HwFrOQcBMzkIF/85HwFrOggBnDoJDf86FgGuOhcI/zofAWs7CAEMOwkBwzsKC/87FQHDOxYBDDsXCP87HwFrPAkBDDwKAZw8Cwn/PBQBejwVAQw8Fwj/PB8Baz0LASY9DAF6PQ0Bwz0OA/89EQHDPRIBej0TARk="], "252": [32, "DQgBMw0JAZwNCgL/DQwBnA0NATMNFwEZDRgBiw0ZAv8NGwGuDRwBTg4HAU4OCAb/Dg4BTg4WASYOFwb/Dh0Biw8GAQwPBwj/Dw8BDA8WAa4PFwf/Dx4BMxAGATMQBwj/EA8BMxAWCP8QHgFrEQYBMxEHCP8RDwEzERYI/xEeAWsSBgEMEgcI/xIPAQwSFgHDEhcH/xIeATMTBwFOEwgG/xMOAU4TFgEmExcG/xMdAYsUCAFAFAkBwxQKAv8UDAHDFA0BQBQXASYUGAGcFBkC/xQbAdoUHAFrGwYI/xsOAa4bFgFrGxcI/xsfAWscBgj/HA4BrhwWAWscFwj/HB8Bax0GCP8dDgGuHRYBax0XCP8dHwFrHgYI/x4OAa4eFgFrHhcI/x4fAWsfBgj/Hw4Brh8WAWsfFwj/Hx8BayAGCP8gDgGuIBYBayAXCP8gHwFrIQYI/yEOAa4hFgFrIRcI/yEfAWsiBgj/Ig4BriIWAWsiFwj/Ih8BayMGCP8jDgGuIxYBayMXCP8jHwFrJAYI/yQOAa4kFgFrJBcI/yQfAWslBgj/JQ4BriUWAWslFwj/JR8BayYGCP8mDgGuJhYBayYXCP8mHwFrJwYI/ycOAa4nFgFrJxcI/ycfAWsoBgj/KA4BrigWAWsoFwj/KB8BaykGCP8pDgGuKRYBaykXCP8pHwFrKgYI/yoOAa4qFgFrKhcI/yofAWsrBgj/Kw4BrisWAWsrFwj/Kx8BaywGCP8sDgGuLBYBaywXCP8sHwFrLQYI/y0OAa4tFgFrLRcI/y0fAWsuBgj/Lg4Bri4WAWsuFwj/Lh8Bay8GCP8vDgGuLxYBay8XCP8vHwFrMAYI/zAOAa4wFgFrMBcI/zAfAWsxBgj/MQ4BrjEWAWsxFwj/MR8BazIGCP8yDgHDMhYBazIXCP8yHwFrMwYB2jMHCP8zFgFrMxcI/zMfAWs0BgGuNAcI/zQPAUA0FgGuNBcI/zQfAWs1BgGLNQcI/zUPAa41FQGLNRYJ/zUfAWs2BgFcNgcJ/zYQAcM2EQNrNhQB2jYVCv82HwFrNwYBGTcHGP83HwFrOAcBrjgIF/84HwFrOQcBMzkIF/85HwFrOggBnDoJDf86FgGuOhcI/zofAWs7CAEMOwkBwzsKC/87FQHDOxYBDDsXCP87HwFrPAkBDDwKAZw8Cwn/PBQBejwVAQw8Fwj/PB8Baz0LASY9DAF6PQ0Bwz0OA/89EQHDPRIBej0TARk="], "253": [28, "DBIBJgwTCf8MHAF6DRIBrg0TCP8NGwGLDhEBXA4SCP8OGgHDDhsBDA8QAQwPEQj/DxkBww8aAQwQEAGLEBEI/xAZASYRDwEzERAI/xEYASYSDwHaEhAH/xIXAU4TDgFrEw8H/xMWAVwUDQEZFA4H/xQVAYsVDQGcFQ4G/xUUAa4bAwFAGwQJ/xsNAQwbFQFAGxYI/xseAcMcBAn/HA0BMxwVAXocFgj/HB4Bax0EAZwdBQj/HQ0Bax0VAa4dFgj/HR4BJh4EAVweBQj/Hg0BnB4VCf8fBAEZHwUJ/x8UATMfFQj/Hx0BiyAFAdogBgj/IA4BGSAUAWsgFQj/IB0BTiEFAXohBgj/IQ4BTiEUAa4hFQj/IR0BDCIFAUAiBgj/Ig4BeiIUCP8iHAHDIwYI/yMOAcMjEwEzIxQI/yMcAVwkBgGcJAcI/yQTAVwkFAj/JBwBJiUGAU4lBwj/JQ8BMyUTAZwlFAf/JRsB2iYGARkmBwj/Jg8BXCYTCP8mGwGLJwcBwycIB/8nDwGcJxIBJicTCP8nGwFAKAcBeigIB/8oDwHaKBIBXCgTCP8oGwEMKQcBMykICP8pEAEZKRIBiykTB/8pGgGuKggI/yoQAUAqEgHaKhMH/yoaAVwrCAGcKwkH/ysQAXorEQEZKxII/ysaASYsCAFOLAkH/ywQAa4sEQFOLBIH/ywZAdotCAEZLQkI/y0RAYstEgf/LRkBiy4JAcMuCg//LhkBQC8JAXovCg//MAkBMzAKDv8wGAGcMQoO/zEYAVwyCgGLMgsN/zIYARkzCgFOMwsM/zMXAdo0CgEMNAsM/zQXAXo1CwHDNQwL/zUXAUA2CwFrNgwL/zcLASY3DAr/NxYBnDgMCv84FgFOOQwBizkNCf85FgEZOgwBTjoNCP86FQHDOwwBDDsNCP87FQF6PA0BwzwOB/88FQEzPQ0B2j0OB/8+DAFAPg0H/z4UAZw/DAGLPw0H/z8UAU5ACwEMQAwI/0AUARlBCgEMQQsBnEEMB/9BEwHDQgYBGUIHAmtCCQF6QgoB2kILCP9CEwFcQwYBM0MHDP9DEwEZRAYBM0QHC/9EEgGLRQYBM0UHC/9FEgEZRgYBM0YHCv9GEQFcRwYBM0cHCf9HEAGLSAYBM0gHCP9IDwFcSQYBGUkHAYtJCAHDSQkD/0kMAa5JDQF6SQ4BGQ=="], "254": [32, "DQYBrg0HCP8OBgGuDgcI/w8GAa4PBwj/EAYBrhAHCP8RBgGuEQcI/xIGAa4SBwj/EwYBrhMHCP8UBgGuFAcI/xUGAa4VBwj/FgYBrhYHCP8XBgGuFwcI/xgGAa4YBwj/GQYBrhkHCP8aBgGuGgcI/xoRARkaEgF6GhMBwxoUA/8aFwHDGhgBehoZARkbBgGuGwcI/xsQAVwbEQn/GxoBehsbAQwcBgGuHAcI/xwPAYscEAv/HBsBwxwcAQwdBgGuHQcV/x0cAcMdHQEMHgYBrh4HFv8eHQF6HwYBrh8HF/8fHgEZIAYBriAHF/8gHgGLIQYBriEHCv8hEQF6IRICQCEUAXohFQr/IR8BDCIGAa4iBwn/IhABJiIVASYiFgn/Ih8BTiMGAa4jBwj/Iw8BXCMWAWsjFwj/Ix8BiyQGAa4kBwj/JBYBGSQXCP8kHwHaJQYBriUHCP8lFwHDJRgI/yUgAQwmBgGuJgcI/yYXAWsmGAj/JiABMycGAa4nBwj/JxcBTicYCP8nIAFOKAYBrigHCP8oFwEzKBgI/yggAWspBgGuKQcI/ykXATMpGAj/KSABayoGAa4qBwj/KhcBMyoYCP8qIAFrKwYBrisHCP8rFwEzKxgI/ysgAWssBgGuLAcI/ywXATMsGAj/LCABay0GAa4tBwj/LRcBMy0YCP8tIAFrLgYBri4HCP8uFwEzLhgI/y4gAWsvBgGuLwcI/y8XATMvGAj/LyABazAGAa4wBwj/MBcBXDAYCP8wIAFAMQYBrjEHCP8xFwF6MRgI/zEgATMyBgGuMgcI/zIXAcMyGAj/MwYBrjMHCP8zFgEZMxcI/zMfAdo0BgGuNAcI/zQPAU40FgGLNBcI/zQfAYs1BgGuNQcJ/zUQASY1FQEzNRYJ/zUfAUA2BgGuNgcK/zYRAXo2EgFANhMBMzYUAXo2FQr/NwYBrjcHF/83HgFrOAYBrjgHF/84HgEMOQYBrjkHFv85HQFcOgYBrjoHFf86HAGLOwYBrjsHCP87DwFOOxAL/zsbAa47HAEMPAYBrjwHCP88EAFOPBEJ/zwaAWs9BgGuPQcI/z0RAQw9EgFcPRMBrj0UA/89FwGuPRgBej0ZARk+BgGuPgcI/z8GAa4/Bwj/QAYBrkAHCP9BBgGuQQcI/0IGAa5CBwj/QwYBrkMHCP9EBgGuRAcI/0UGAa5FBwj/RgYBrkYHCP9HBgGuRwcI/0gGAa5IBwj/SQYBrkkHCP8="], "255": [28, "DQcBXA0IAcMNCQH/DQoB2g0LAYsNDAEMDRYBQA0XAa4NGAL/DRoBnA0bASYOBgGLDgcG/w4NARkOFQFODhYG/w4cAUAPBQFODwYH/w8NAZwPFAEZDxUI/xAFAYsQBgj/EBQBThAVCP8QHQEzEQUBixEGCP8RFAFOERUI/xEdATMSBQFOEgYH/xINAZwSFAEZEhUI/xMGAcMTBwb/Ew0BJhMVAXoTFgb/ExwBThQHAWsUCAHaFAkC/xQLAYsUDAEZFBYBThQXAcMUGAL/FBoBnBQbATMbAwFAGwQJ/xsNAQwbFQFAGxYI/xseAcMcBAn/HA0BMxwVAXocFgj/HB4Bax0EAZwdBQj/HQ0Bax0VAa4dFgj/HR4BJh4EAVweBQj/Hg0BnB4VCf8fBAEZHwUJ/x8UATMfFQj/Hx0BiyAFAdogBgj/IA4BGSAUAWsgFQj/IB0BTiEFAXohBgj/IQ4BTiEUAa4hFQj/IR0BDCIFAUAiBgj/Ig4BeiIUCP8iHAHDIwYI/yMOAcMjEwEzIxQI/yMcAVwkBgGcJAcI/yQTAVwkFAj/JBwBJiUGAU4lBwj/JQ8BMyUTAZwlFAf/JRsB2iYGARkmBwj/Jg8BXCYTCP8mGwGLJwcBwycIB/8nDwGcJxIBJicTCP8nGwFAKAcBeigIB/8oDwHaKBIBXCgTCP8oGwEMKQcBMykICP8pEAEZKRIBiykTB/8pGgGuKggI/yoQAUAqEgHaKhMH/yoaAVwrCAGcKwkH/ysQAXorEQEZKxII/ysaASYsCAFOLAkH/ywQAa4sEQFOLBIH/ywZAdotCAEZLQkI/y0RAYstEgf/LRkBiy4JAcMuCg//LhkBQC8JAXovCg//MAkBMzAKDv8wGAGcMQoO/zEYAVwyCgGLMgsN/zIYARkzCgFOMwsM/zMXAdo0CgEMNAsM/zQXAXo1CwHDNQwL/zUXAUA2CwFrNgwL/zcLASY3DAr/NxYBnDgMCv84FgFOOQwBizkNCf85FgEZOgwBTjoNCP86FQHDOwwBDDsNCP87FQF6PA0BwzwOB/88FQEzPQ0B2j0OB/8+DAFAPg0H/z4UAZw/DAGLPw0H/z8UAU5ACwEMQAwI/0AUARlBCgEMQQsBnEEMB/9BEwHDQgYBGUIHAmtCCQF6QgoB2kILCP9CEwFcQwYBM0MHDP9DEwEZRAYBM0QHC/9EEgGLRQYBM0UHC/9FEgEZRgYBM0YHCv9GEQFcRwYBM0cHCf9HEAGLSAYBM0gHCP9IDwFcSQYBGUkHAYtJCAHDSQkD/0kMAa5JDQF6SQ4BGQ=="], "8211": [35, "IgcBDCIIGzMjBwEzIwgb/yQHATMkCBv/JQcBMyUIG/8mBwEzJggb/ycHATMnCBv/KAcBMygIG/8pBwEzKQgb/w=="], "8212": [42, "IgYBDCIHJDMiKwEMIwYBMyMHJP8jKwEzJAYBMyQHJP8kKwEzJQYBMyUHJP8lKwEzJgYBMyYHJP8mKwEzJwYBMycHJP8nKwEzKAYBMygHJP8oKwEzKQYBMykHJP8pKwEz"], "8216": [15, "DAoBDAwLAa4MDAFcDQkBDA0KAcMNCwL/DQ0Bww0OATMOCQF6DgoF/w4PAUAPCAEzDwkG/w8PARkQCAGuEAkF/xAOAYsRBwEzEQgG/xEOAUASBwGLEggG/xMGAQwTBwb/Ew0BnBQGAUAUBwb/FA0BaxUGAWsVBwb/FQ0BQBYGAYsWBwb/Fg0BMxcGAa4XBwb/Fw0BMxgGAa4YBwb/GA0BMxkGAa4ZBwb/GQ0BMxoGAa4aBwb/Gg0BMxsGAa4bBwb/Gw0BMw=="], "8217": [14, "DQcBaw0IBv8NDgEzDgcBaw4IBv8ODgEzDwcBaw8IBv8PDgEzEAcBaxAIBv8QDgEzEQcBaxEIBv8RDgEzEgcBaxIIBv8SDgEzEwcBrhMIBv8TDgEmFAcBrhQIBv8VBwb/FQ0BnBYGATMWBwb/Fg0BThcGAYsXBwb/GAYG/xgMAWsZBQFOGQYF/xkLAdoaBQGcGgYF/xoLATMbBgFcGwcD/xsKAWscBwEMHAgCiw=="], "8220": [25, "DAsCiwwNAQwMFAEMDBUBrgwWAWsNCgF6DQsD/w0OAVwNFAGcDRUC/w0XAdoNGAFADgkBMw4KBf8ODwGcDhMBXA4UBf8OGQFrDwkB2g8KBf8PDwFODxIBGQ8TBv8PGQEzEAgBThAJBv8QDwEMEBIBixATBf8QGAHDEQgB2hEJBf8RDgGLEREBGRESBv8RGAFOEgcBThIIBv8SDgFAEhEBehISBv8SGAEMEwcBnBMIBv8TEQHaExIF/xMXAcMUBwb/FA0BrhQQASYUEQb/FBcBixUGASYVBwb/FQ0BrhUQAU4VEQb/FRcBaxYGATMWBwb/Fg0BehYQAWsWEQb/FhcBaxcGATMXBwb/Fw0BaxcQAWsXEQb/FxcBaxgGATMYBwb/GA0BaxgQAWsYEQb/GBcBaxkGATMZBwb/GQ0BaxkQAWsZEQb/GRcBaxoGATMaBwb/Gg0BaxoQAWsaEQb/GhcBaxsGATMbBwb/Gw0BaxsQAWsbEQb/GxcBaw=="], "8221": [25, "DQcBMw0IBv8NDgGuDREBMw0SBv8NGAGuDgcBMw4IBv8ODgGuDhEBMw4SBv8OGAGuDwcBMw8IBv8PDgGuDxEBMw8SBv8PGAGuEAcBMxAIBv8QDgGuEBEBMxASBv8QGAGuEQcBMxEIBv8RDgGuEREBMxESBv8RGAGuEgcBMxIIBv8SDgGuEhEBMxISBv8SGAGcEwcBMxMIBv8TDgF6ExEBMxMSBv8TGAFrFAcBQBQIBv8UDgFcFBEBXBQSBv8UGAFOFQcBehUIBv8VDgEZFREBixUSBv8VGAEMFgcBwxYIBf8WDQHDFhEB2hYSBf8WFwGcFwYBGRcHBv8XDQFOFxABJhcRBv8XFwFAGAYBehgHBf8YDAHaGBABixgRBf8YFgHaGQUBDBkGBv8ZDAFAGQ8BDBkQBv8ZFgEzGgUBMxoGBf8aCwGcGg8BQBoQBf8aFQF6GwYBJhsHAa4bCAL/GwoBwxsLAQwbEAEzGxEBwxsSAv8bFAHDGxUBDBwIAU4cCQHaHAoBJhwSAVwcEwHaHBQBDA=="], "8230": [42, "NAkBGTQKAVw0CwGLNAwBnDQNAWs0DgEmNBYBGTQXAWs0GAKcNBoBazQbARk0IwFANCQBazQlAa40JgF6NCcBTjQoAQw1CAFONQkG/zUPAXo1FQFONRYG/zUcAU41IQEMNSIBrjUjBf81KAHaNSkBJjYHATM2CAj/NhABazYUAUA2FQj/Nh0BQDYhAa42Igj/NioBDDcHAZw3CAn/NxQBwzcVCP83HQHDNyABJjchCf83KgFcOAcK/zgRASY4FAr/OCABXDghCf84KgGcOQcK/zkRATM5FAr/OSABazkhCf85KgGuOgcBwzoICf86EQEMOhQK/zogAUA6IQn/OioBejsHAU47CAj/OxABizsUAWs7FQj/Ox0BazshAdo7Igj/OyoBGTwIAYs8CQb/PA8BwzwQAQw8FAEMPBUBwzwWBv88HAHDPB0BDDwhASY8Igf/PCkBTj0JAU49CgHDPQsC/z0NAdo9DgFrPQ8BDD0WAWs9FwHDPRgC/z0aAcM9GwFrPSIBGT0jAYs9JAP/PScBnD0oATM="], "8364": [32, "DhQBDA4VAU4OFgGLDhcBrg4YBP8OHAHaDh0Brg4eAWsOHwFADiABDA8SARkPEwGLDxQM/w8gAWsQEAEMEBEBehASDv8QIAFOEQ8BDBEQAcMREQ//ESABMxIOAQwSDwHDEhAQ/xIgAQwTDgHDEw8R/xQNAWsUDhH/FB8BrhUMARkVDQv/FRgB2hUZAZwVGgJrFRwBrhUdAdoVHgH/FR8BixYMAYsWDQn/FhYB2hYXAU4WHgEmFh8BMxcLAQwXDAn/FxUBwxcWAQwYCwFcGAwJ/xgVASYZCwGuGQwI/xkUAYsaCwn/GhQBQBsKATMbCwn/HAoBThwLCP8cEwGuHQoBax0LCP8dEwGcHgoBeh4LCP8eEwFrHwYErh8KCf8fEwHaHxQHrh8bAXogBhX/IBsBriEGFf8hGwGuIgYV/yIbAa4jBhX/IxsBriQKAa4kCwj/JBMBayUKAa4lCwj/JRMBayYKAa4mCwj/JhMBaycKAa4nCwj/JxMBaygGFf8oGwGuKQYV/ykbAa4qBhX/KhsBrisGFf8rGwGuLAYEriwKCf8sEwHaLBQHriwbAXotCgGuLQsI/y0TAWsuCgFrLgsI/y4TAWsvCgFrLwsI/y8TAa4wCgFOMAsI/zATAdoxCgEmMQsJ/zEUARkyCwn/MhQBXDMLAZwzDAj/MxQB2jMVAQw0CwFANAwJ/zQVAYs1DAHaNQ0J/zUWAa41FwEZNR4BGTUfASY2DAFONg0L/zYYAcM2GQF6NhoCazYcAZw2HQHDNh4B/zYfAYs3DQHDNw4R/zcfAa44DQEmOA4S/zkOAU45DxH/Og8BTjoQEP86IAEzOxABJjsRAcM7Eg7/OyABTjwSAU48EwHaPBQM/zwgAWs9FAEmPRUBaz0WAa49FwHaPRgE/z0cAcM9HQGuPR4Baz0fAUA9IAEM"] };
    }
  });

  // src/core/artwork.js
  var require_artwork = __commonJS({
    "src/core/artwork.js"(exports, module) {
      var glyphs = require_glyphs();
      var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      function decode(s2) {
        let bits = 0, n = 0, out = [];
        for (const c of s2) {
          if (c === "=") break;
          bits = bits << 6 | alphabet.indexOf(c);
          n += 6;
          if (n >= 8) {
            n -= 8;
            out.push(bits >> n & 255);
          }
        }
        return out;
      }
      function measure(text) {
        const letters = Array.from(text).map((c) => {
          const glyph = glyphs[c.codePointAt(0)];
          if (!glyph) throw Error("Zeichen im Titelfont fehlt: " + c);
          return glyph;
        });
        return { letters, advance: letters.reduce((v, g) => v + g[0], 0) + 6 };
      }
      var rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      function tga(w, h, pixel) {
        w = Math.max(1, Math.round(w));
        h = Math.max(1, Math.round(h));
        if (w * h > 12e6) throw Error("Grafik zu gro\xDF.");
        const bytes = new Uint8Array(18 + 4 * w * h);
        bytes.set([0, 0, 2], 0);
        bytes.set([w & 255, w >> 8, h & 255, h >> 8, 32, 40], 12);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const [r, g, b, a] = pixel(x, y), i = 18 + (y * w + x) * 4;
            bytes[i] = b;
            bytes[i + 1] = g;
            bytes[i + 2] = r;
            bytes[i + 3] = a;
          }
        return { w, h, bytes };
      }
      var STANDARD2 = "TRIPPY Standard";
      var fonts = [
        STANDARD2,
        "Montserrat",
        "Bebas Neue",
        "Anton",
        "Impact",
        "Poppins",
        "Oswald",
        "Roboto",
        "Bangers",
        "Luckiest Guy",
        "Komika Axis",
        "The Bold Font",
        "Arial Black",
        "Futura",
        "Gotham",
        "Burbank Big Condensed"
      ];
      function canvas2d2() {
        const doc = typeof document !== "undefined" ? document : null;
        if (!doc || typeof HTMLCanvasElement === "undefined" || !/\{\s*\[native code\]\s*\}/.test(String(HTMLCanvasElement.prototype.getContext))) return null;
        const c = doc.createElement("canvas");
        let ctx = null;
        try {
          ctx = c.getContext("2d");
        } catch (e) {
          ctx = null;
        }
        return ctx && typeof ctx.measureText === "function" && typeof ctx.getImageData === "function" ? ctx : null;
      }
      function weightOf(o) {
        return typeof o.weight === "number" ? o.weight : o.bold ? 900 : 400;
      }
      function cssFont(o, px) {
        const name = String(o.font).replace(/["\\]/g, "");
        return (o.italic ? "italic " : "") + weightOf(o) + " " + px.toFixed(2) + 'px "' + (name === "The Bold Font" ? 'THE BOLD FONT (FREE VERSION)", "The Bold Font' : name) + '", Arial, sans-serif';
      }
      function normalize(o) {
        const n = { font: STANDARD2, bold: false, italic: false, upper: false, spacing: 0, radius: 0, shadow: null, ...o };
        n.text = (n.upper ? String(n.text).toUpperCase() : String(n.text)).replace(/\r\n?/g, "\n");
        n.lines = n.text.split("\n");
        if (!n.lines.some((l) => Array.from(l).length)) throw Error("Titeltext fehlt.");
        n.stroke = Math.max(0, n.stroke || 0);
        n.pad = Math.ceil(n.stroke + (n.plate ? n.size * 0.18 : 2));
        n.sp = n.shadow ? Math.ceil(Math.max(Math.abs(n.shadow.x), Math.abs(n.shadow.y)) + 2 * n.shadow.blur) : 0;
        n.avail = n.maxWidth - 2 * (n.pad + n.sp);
        return n;
      }
      function wrapLines(o, ctx) {
        const gaps = (t) => Math.max(0, Array.from(t).length - 1);
        const b = !ctx && weightOf(o) >= 600 ? Math.max(1, Math.round(o.size * (weightOf(o) >= 800 ? 0.035 : 0.022))) : 0;
        const width = ctx ? (t) => {
          ctx.font = cssFont(o, o.size);
          let w = 0;
          for (const c of Array.from(t)) w += ctx.measureText(c).width;
          return w + o.spacing * gaps(t) + (o.italic ? o.size * 0.25 : 0);
        } : (t) => measure(t).advance * o.size / 64 + o.spacing * gaps(t) + 2 * b + (o.italic ? 0.3 * o.size : 0);
        const out = [];
        for (const line of o.lines) {
          let cur = "";
          for (const word of line.split(/ +/)) {
            const next = cur ? cur + " " + word : word;
            if (cur && width(next) > o.avail) {
              out.push(cur);
              cur = word;
            } else cur = next;
          }
          out.push(cur);
        }
        return out;
      }
      function core(o, ctx = o.font === STANDARD2 ? null : canvas2d2()) {
        const text = o.wrap === false ? o.lines : wrapLines(o, ctx);
        const rows = text.map((l) => Array.from(l)), gapsOf = (r) => Math.max(0, r.length - 1);
        if (!ctx) {
          const measured = text.map((l) => l ? measure(l) : { letters: [], advance: 0 }), b = weightOf(o) >= 600 ? Math.max(1, Math.round(o.size * (weightOf(o) >= 800 ? 0.035 : 0.022))) : 0, slant = o.italic ? 0.2 * 1.5 * o.size : 0;
          let scale = o.size / 64;
          measured.forEach((m, i) => {
            if (m.advance) scale = Math.min(scale, (o.avail - 2 * b - o.spacing * gapsOf(rows[i]) - slant) / m.advance);
          });
          if (!(scale > 0)) throw Error("Textfl\xE4che ist zu klein.");
          const skew = o.italic ? Math.ceil(0.2 * 96 * scale) : 0, lineH2 = Math.round(96 * scale * 0.9);
          const lines = measured.map((m, i) => ({ letters: m.letters, w: m.advance ? Math.ceil(m.advance * scale + o.spacing * gapsOf(rows[i])) : 0 }));
          const inner = Math.max(...lines.map((l) => l.w));
          return {
            kind: "glyph",
            text,
            lines,
            scale,
            b,
            skew,
            px: scale * 64,
            lineH: lineH2,
            inner,
            w: inner + 2 * b + skew,
            h: Math.ceil(96 * scale) + lineH2 * (lines.length - 1) + 2 * b
          };
        }
        let px = o.size, widths, totals, total;
        const measureAll = () => {
          ctx.font = cssFont(o, px);
          widths = rows.map((r) => r.map((c) => ctx.measureText(c).width));
          totals = widths.map((w2, i) => w2.reduce((a, v) => a + v, 0) + o.spacing * gapsOf(rows[i]) + (o.italic && w2.length ? px * 0.25 : 0));
          total = Math.max(...totals);
        };
        measureAll();
        for (let i = 0; i < 4 && total > o.avail; i++) {
          px *= o.avail / total;
          measureAll();
        }
        if (!(px > 0) || total > o.avail + 1) throw Error("Textfl\xE4che ist zu klein.");
        let asc = px * 0.8, desc = px * 0.22;
        for (const l of text) if (l) {
          const m = ctx.measureText(l);
          asc = Math.max(asc, m.actualBoundingBoxAscent || 0);
          desc = Math.max(desc, m.actualBoundingBoxDescent || 0);
        }
        const lineH = Math.ceil(asc + desc + px * 0.08), body = asc + desc + lineH * (rows.length - 1);
        const margin = Math.ceil(px * 0.5), cw = Math.ceil(total) + 4 + 2 * margin, ch = Math.ceil(body) + 4 + 2 * margin;
        const cv = ctx.canvas;
        cv.width = cw;
        cv.height = ch;
        ctx.clearRect(0, 0, cw, ch);
        ctx.font = cssFont(o, px);
        ctx.fillStyle = "#ffffff";
        ctx.textBaseline = "alphabetic";
        rows.forEach((r, li) => {
          let x = 2 + margin + (total - totals[li]) / 2;
          r.forEach((c, i) => {
            ctx.fillText(c, x, 2 + margin + asc + li * lineH);
            x += widths[li][i] + o.spacing;
          });
        });
        const data = ctx.getImageData(0, 0, cw, ch).data;
        let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
        for (let y = 0; y < ch; y++) for (let x2 = 0; x2 < cw; x2++) if (data[(y * cw + x2) * 4 + 3]) {
          if (x2 < x0) x0 = x2;
          if (x2 > x1) x1 = x2;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        if (x1 < 0) {
          x0 = margin;
          y0 = margin;
          x1 = cw - margin - 1;
          y1 = ch - margin - 1;
        }
        y0 = Math.min(y0, 2 + margin);
        y1 = Math.max(y1, Math.min(ch - 1, Math.ceil(2 + margin + body)));
        const mid = 2 + margin + total / 2, half = Math.max(mid - x0, x1 - mid);
        x0 = Math.max(0, Math.floor(mid - half));
        x1 = Math.min(cw - 1, Math.ceil(mid + half));
        const w = x1 - x0 + 3, h = y1 - y0 + 3, alpha = new Uint8Array(w * h);
        for (let y = y0; y <= y1; y++) for (let x2 = x0; x2 <= x1; x2++)
          alpha[(y - y0 + 1) * w + (x2 - x0 + 1)] = data[(y * cw + x2) * 4 + 3];
        return { kind: "canvas", text, px, alpha, w, h };
      }
      function textBox(opts) {
        const o = normalize(opts);
        let c;
        try {
          c = core(o);
        } catch (e) {
          if (!String(e.message).startsWith("Zeichen im Titelfont fehlt")) throw e;
          const ctx = canvas2d2();
          const longest = Math.max(...o.lines.map((l) => Array.from(l).length));
          c = ctx ? core(o, ctx) : { w: Math.min(o.avail, longest * o.size), h: o.size * o.lines.length, px: o.size };
        }
        return { w: c.w + 2 * (o.pad + o.sp), h: c.h + 2 * (o.pad + o.sp), px: c.px, canvas: c.kind === "canvas", lines: c.text || o.lines };
      }
      function metrics(text, size, stroke, plate, maxWidth) {
        const b = textBox({ text, size, stroke, plate, maxWidth });
        return { w: b.w, h: b.h, scale: b.px / 64 };
      }
      function dilate(src, w, h, r) {
        if (!r) return src;
        const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let m = 0;
          for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (src[y * w + k] > m) m = src[y * w + k];
          tmp[y * w + x] = m;
        }
        for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
          let m = 0;
          for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (tmp[k * w + x] > m) m = tmp[k * w + x];
          out[y * w + x] = m;
        }
        return out;
      }
      function boxBlur(src, w, h, r) {
        let a = Float32Array.from(src), b = new Float32Array(w * h);
        if (r < 1) return a;
        for (let pass = 0; pass < 3; pass++) {
          for (let y = 0; y < h; y++) {
            let acc = 0;
            for (let x = -r; x <= r; x++) acc += a[y * w + Math.min(w - 1, Math.max(0, x))];
            for (let x = 0; x < w; x++) {
              b[y * w + x] = acc / (2 * r + 1);
              acc += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
            }
          }
          for (let x = 0; x < w; x++) {
            let acc = 0;
            for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
            for (let y = 0; y < h; y++) {
              a[y * w + x] = acc / (2 * r + 1);
              acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
            }
          }
        }
        return a;
      }
      function edt1(f, n, d, v, z) {
        let k = 0;
        v[0] = 0;
        z[0] = -Infinity;
        z[1] = Infinity;
        for (let q = 1; q < n; q++) {
          let s2 = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
          while (s2 <= z[k]) {
            k--;
            s2 = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
          }
          k++;
          v[k] = q;
          z[k] = s2;
          z[k + 1] = Infinity;
        }
        k = 0;
        for (let q = 0; q < n; q++) {
          while (z[k + 1] < q) k++;
          d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
        }
      }
      function strokeMask(mask, w, h, stroke) {
        const out = new Float32Array(w * h);
        if (!(stroke > 0)) return out;
        const INF = 1e20, n = Math.max(w, h), grid = new Float64Array(w * h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
        for (let i = 0; i < w * h; i++) grid[i] = mask[i] > 127 ? 0 : INF;
        for (let x = 0; x < w; x++) {
          for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
          edt1(f, h, d, v, z);
          for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
        }
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
          edt1(f, w, d, v, z);
          for (let x = 0; x < w; x++) out[y * w + x] = Math.min(1, Math.max(0, stroke + 1 - Math.sqrt(d[x])));
        }
        return out;
      }
      function textArt(text, size, ink, outline, stroke, plate, maxWidth) {
        const o = normalize(typeof text === "object" ? text : { text, size, ink, outline, stroke, plate, maxWidth });
        let c;
        try {
          c = core(o);
        } catch (e) {
          if (!String(e.message).startsWith("Zeichen im Titelfont fehlt")) throw e;
          const ctx = canvas2d2();
          if (!ctx) throw e;
          c = core(o, ctx);
        }
        const off = o.pad + o.sp, w = c.w + 2 * off, h = c.h + 2 * off;
        let mask = new Uint8Array(w * h);
        if (c.kind === "glyph") {
          c.lines.forEach((line2, li) => {
            let pen = 0;
            const dx = Math.round((c.inner - line2.w) / 2), dy = li * c.lineH;
            line2.letters.forEach(([advance, encoded], index) => {
              const runs = decode(encoded);
              for (let i = 0; i < runs.length; i += 4) {
                const [y, x, len, a] = runs.slice(i, i + 4);
                const shift = c.skew ? Math.round((96 - y - 0.5) * c.scale * 0.2) : 0, base2 = off + c.b + shift + index * o.spacing + dx;
                const x0 = base2 + Math.round((pen + x) * c.scale), x1 = base2 + Math.round((pen + x + len) * c.scale);
                const y0 = off + c.b + dy + Math.round(y * c.scale), y1 = off + c.b + dy + Math.round((y + 1) * c.scale);
                for (let j = Math.max(0, y0); j < Math.min(h, y1); j++)
                  mask.fill(a, j * w + Math.max(0, x0), j * w + Math.min(w, x1));
              }
              pen += advance;
            });
          });
          mask = dilate(mask, w, h, c.b);
        } else {
          for (let y = 0; y < c.h; y++) for (let x2 = 0; x2 < c.w; x2++)
            mask[(y + off) * w + x2 + off] = c.alpha[y * c.w + x2];
        }
        const edge = strokeMask(mask, w, h, o.stroke);
        let platemask = null;
        if (o.plate) {
          platemask = new Float32Array(w * h);
          const x0 = o.sp, y0 = o.sp, x1 = w - o.sp, y1 = h - o.sp, r = Math.max(0, Math.min(o.radius, (x1 - x0) / 2, (y1 - y0) / 2));
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
            const px = x + 0.5, py = y + 0.5, dx = Math.max(x0 + r - px, 0, px - (x1 - r)), dy = Math.max(y0 + r - py, 0, py - (y1 - r));
            platemask[y * w + x] = r && dx && dy ? Math.min(1, Math.max(0, r - Math.hypot(dx, dy) + 0.5)) : 1;
          }
        }
        let shadow = null;
        if (o.shadow && o.shadow.opacity > 0) {
          const sx = Math.round(o.shadow.x), sy = Math.round(o.shadow.y), raw = new Float32Array(w * h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const fx = x - sx, fy = y - sy;
            if (fx < 0 || fy < 0 || fx >= w || fy >= h) continue;
            const i = fy * w + fx;
            raw[y * w + x] = Math.max(mask[i] / 255, edge[i]);
          }
          shadow = boxBlur(raw, w, h, Math.round(o.shadow.blur / 2));
        }
        const fill = rgb(o.ink), line = rgb(o.outline || "#000000"), base = o.plate ? rgb(o.plate) : [0, 0, 0], dark = o.shadow ? rgb(o.shadow.color) : [0, 0, 0];
        return tga(w, h, (x, y) => {
          const i = y * w + x;
          let ca = 0, cc = [0, 0, 0];
          const over = (color2, alpha) => {
            if (alpha <= 0) return;
            const out = alpha + ca * (1 - alpha);
            cc = cc.map((v, k) => (color2[k] * alpha + v * ca * (1 - alpha)) / out);
            ca = out;
          };
          if (platemask) over(base, platemask[i]);
          if (shadow) over(dark, Math.min(1, shadow[i]) * o.shadow.opacity);
          if (edge[i]) over(line, edge[i]);
          over(fill, mask[i] / 255);
          if (!ca) return [...fill, 0];
          return [...cc.map(Math.round), Math.round(ca * 255)];
        });
      }
      function frameArt(w, h, thickness, color2) {
        const c = [...rgb(color2), 255], clear = [0, 0, 0, 0];
        return tga(
          w,
          h,
          (x, y) => Math.min(x, y, w - 1 - x, h - 1 - y) < thickness ? c : clear
        );
      }
      module.exports = { weightOf, cssFont, metrics, textBox, textArt, frameArt, tga, rgb, fonts, STANDARD: STANDARD2, canvas2d: canvas2d2, strokeMask };
    }
  });

  // src/core/outro.js
  var require_outro = __commonJS({
    "src/core/outro.js"(exports, module) {
      var { textArt, tga, rgb } = require_artwork();
      function roundRect(x0, y0, x1, y1, r) {
        return (u, v) => {
          if (u < x0 || u > x1 || v < y0 || v > y1) return false;
          const dx = Math.max(x0 + r - u, 0, u - (x1 - r)), dy = Math.max(y0 + r - v, 0, v - (y1 - r));
          return dx * dx + dy * dy <= r * r;
        };
      }
      function polygon(points) {
        return (u, v) => {
          let inside = false;
          for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const [xi, yi] = points[i], [xj, yj] = points[j];
            if (yi > v !== yj > v && u < (xj - xi) * (v - yi) / (yj - yi) + xi) inside = !inside;
          }
          return inside;
        };
      }
      var shift = (f, dx, dy) => (u, v) => f(u - dx, v - dy);
      var TIKTOK_PATH = "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";
      function pathPolygons(d) {
        const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g), polys = [];
        let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, poly = null;
        const num = () => Number(tokens[i++]);
        const cubic = (x1, y1, x2, y2, x3, y3) => {
          for (let k = 1; k <= 16; k++) {
            const t = k / 16, m = 1 - t;
            poly.push([m * m * m * x + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3, m * m * m * y + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3]);
          }
          cx = x2;
          cy = y2;
          x = x3;
          y = y3;
        };
        while (i < tokens.length) {
          if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
          const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
          switch (cmd.toUpperCase()) {
            case "M":
              x = ox + num();
              y = oy + num();
              sx = x;
              sy = y;
              poly = [[x, y]];
              polys.push(poly);
              cmd = rel ? "l" : "L";
              break;
            case "L":
              x = ox + num();
              y = oy + num();
              poly.push([x, y]);
              break;
            case "H":
              x = ox + num();
              poly.push([x, y]);
              break;
            case "V":
              y = oy + num();
              poly.push([x, y]);
              break;
            case "C": {
              const a = [num(), num(), num(), num(), num(), num()];
              cubic(ox + a[0], oy + a[1], ox + a[2], oy + a[3], ox + a[4], oy + a[5]);
              break;
            }
            case "S": {
              const a = [num(), num(), num(), num()];
              cubic(2 * x - cx, 2 * y - cy, ox + a[0], oy + a[1], ox + a[2], oy + a[3]);
              break;
            }
            case "Z":
              x = sx;
              y = sy;
              break;
            default:
              throw Error("SVG-Befehl nicht unterst\xFCtzt: " + cmd);
          }
          if (!/[CScs]/.test(cmd)) {
            cx = x;
            cy = y;
          }
        }
        return polys;
      }
      function rasterShape(polys, box, N = 1024) {
        const [bx, by2, bw] = box, grid = new Uint8Array(N * N);
        for (let r = 0; r < N; r++) {
          const v = by2 + (r + 0.5) / N * bw, xs = [];
          for (const poly of polys) for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
            const [x1, y1] = poly[j], [x2, y2] = poly[k];
            if (y1 > v !== y2 > v) xs.push(x1 + (v - y1) * (x2 - x1) / (y2 - y1));
          }
          xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) {
            const c0 = Math.max(0, Math.ceil((xs[k] - bx) / bw * N - 0.5)), c1 = Math.min(N - 1, Math.floor((xs[k + 1] - bx) / bw * N - 0.5));
            if (c1 >= c0) grid.fill(1, r * N + c0, r * N + c1 + 1);
          }
        }
        return (u, v) => {
          if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
          return grid[Math.floor(v * N) * N + Math.floor(u * N)] === 1;
        };
      }
      var tiktokNote = null;
      var note = (u, v) => (tiktokNote || (tiktokNote = rasterShape(pathPolygons(TIKTOK_PATH), [12 - 19.35, 12 - 19.35, 38.7])))(u, v);
      var tile = roundRect(0, 0, 1, 1, 0.22);
      var logos = {
        YouTube: [
          ["#FF0033", tile],
          ["#FFFFFF", roundRect(0.17, 0.27, 0.83, 0.73, 0.13)],
          ["#FF0033", polygon([[0.42, 0.36], [0.42, 0.64], [0.65, 0.5]])]
        ],
        TikTok: [
          ["#000000", tile],
          ["#25F4EE", shift(note, -0.025, -0.02)],
          ["#FE2C55", shift(note, 0.025, 0.02)],
          ["#FFFFFF", note]
        ],
        Twitch: [
          ["#9146FF", tile],
          ["#FFFFFF", polygon([[0.24, 0.16], [0.8, 0.16], [0.8, 0.57], [0.63, 0.74], [0.5, 0.74], [0.38, 0.86], [0.38, 0.74], [0.24, 0.74]])],
          ["#9146FF", polygon([[0.31, 0.23], [0.73, 0.23], [0.73, 0.54], [0.6, 0.67], [0.31, 0.67]])],
          ["#FFFFFF", roundRect(0.44, 0.33, 0.5, 0.51, 0)],
          ["#FFFFFF", roundRect(0.59, 0.33, 0.65, 0.51, 0)]
        ]
      };
      function over(px, i, color2, a) {
        if (a <= 0) return;
        for (let k = 0; k < 3; k++) px[i + k] = px[i + k] * (1 - a) + color2[k] * a;
      }
      function paintLogo(px, W, H, name, x, y, size, border = 0, borderColor = "#8C8C8C") {
        const S = 4, b = border, layers = logos[name].map(([c, f]) => [rgb(c), f]);
        if (b > 0) layers.unshift([rgb(borderColor), roundRect(-b, -b, 1 + b, 1 + b, 0.22 + b)]);
        const pad = b * size;
        for (let py = Math.max(0, Math.floor(y - pad)); py < Math.min(H, Math.ceil(y + size + pad)); py++)
          for (let qx = Math.max(0, Math.floor(x - pad)); qx < Math.min(W, Math.ceil(x + size + pad)); qx++) {
            const i = (py * W + qx) * 3;
            for (const [color2, inside] of layers) {
              let hits = 0;
              for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++)
                if (inside((qx + (sx + 0.5) / S - x) / size, (py + (sy + 0.5) / S - y) / size)) hits++;
              over(px, i, color2, hits / (S * S));
            }
          }
      }
      function blit(px, W, H, art, cx, top) {
        const x0 = Math.round(cx - art.w / 2), y0 = Math.round(top);
        for (let y = 0; y < art.h; y++) for (let x = 0; x < art.w; x++) {
          const X = x0 + x, Y = y0 + y;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const j = 18 + (y * art.w + x) * 4;
          over(px, (Y * W + X) * 3, [art.bytes[j + 2], art.bytes[j + 1], art.bytes[j]], art.bytes[j + 3] / 255);
        }
      }
      function outroArt(W, H, o) {
        const k = W / 1080 * (o.scale || 1), px = new Float32Array(W * H * 3), bg = rgb(o.bg), stroke = o.stroke || "#8C8C8C";
        const num = (v, d) => Number.isFinite(v) ? v : d;
        const lineSize = num(o.lineSize, 54), nameSize = num(o.nameSize, 128), logoSize = num(o.logoSize, 170);
        const lineStroke = o.lineStroke || stroke, logoStroke = o.logoStroke || stroke;
        for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = bg[c];
        const font = { font: o.font, weight: o.weight, italic: false, upper: false, spacing: 0, radius: 0, shadow: null, maxWidth: W * 0.9 };
        const parts = [];
        if (o.line.trim()) parts.push(textArt({
          ...font,
          text: o.line,
          size: lineSize * k,
          ink: o.lineInk || o.ink,
          outline: lineStroke,
          stroke: num(o.lineStrokeWidth, 3) * k,
          plate: null,
          spacing: lineSize / 18 * k
        }));
        if (o.name.trim()) parts.push(textArt({ ...font, text: o.name, size: nameSize * k, ink: o.ink, outline: stroke, stroke: num(o.nameStrokeWidth, 6) * k, plate: null }));
        const names = o.logos.filter((n) => logos[n]), size = Math.round(logoSize * k), gap = Math.round(logoSize * 0.33 * k);
        const gapText = 44 * k, gapLogos = 90 * k, border = num(o.logoBorder, 6) / logoSize;
        let total = parts.reduce((a, p) => a + p.h, 0) + gapText * Math.max(0, parts.length - 1) + (names.length ? gapLogos + size : 0);
        let y = (H - total) / 2;
        parts.forEach((p, i) => {
          blit(px, W, H, p, W / 2, y);
          y += p.h + (i < parts.length - 1 ? gapText : 0);
        });
        if (names.length) {
          y += gapLogos;
          const row2 = names.length * size + (names.length - 1) * gap;
          names.forEach((n, i) => paintLogo(px, W, H, n, (W - row2) / 2 + i * (size + gap), y, size, border, logoStroke));
        }
        return tga(W, H, (x, yy) => {
          const i = (yy * W + x) * 3;
          return [Math.round(px[i]), Math.round(px[i + 1]), Math.round(px[i + 2]), 255];
        });
      }
      module.exports = { outroArt, logos };
    }
  });

  // src/core/timeline.js
  var require_timeline = __commonJS({
    "src/core/timeline.js"(exports, module) {
      var { layout, lumetri, brandKey, groups, weights } = require_model();
      var { textArt, tga, rgb, frameArt } = require_artwork();
      var { outroArt } = require_outro();
      function artworkCache() {
        const layers = /* @__PURE__ */ new Map();
        return (layer, render2, ...args) => {
          const key = JSON.stringify(args);
          const cached = layers.get(layer);
          if (cached && cached.key === key) return cached.bitmap;
          const bitmap = render2(...args);
          layers.set(layer, { key, bitmap });
          return bitmap;
        };
      }
      function solidArt(color2) {
        const pixel = [...rgb(color2), 255];
        return tga(256, 256, () => pixel);
      }
      var draw = (layer, render2, ...args) => render2(...args);
      function hookStyle(s2, W) {
        const k = W / 1080;
        return {
          text: s2.text,
          size: s2.size * k,
          ink: s2.ink,
          outline: s2.strokeColor,
          stroke: s2.strokeOn === false ? 0 : s2.stroke * k,
          plate: s2.plate ? s2.plateColor : null,
          maxWidth: W * 0.96,
          font: s2.font,
          weight: weights[s2.weight] || 400,
          italic: s2.italic,
          upper: s2.upper,
          spacing: s2.spacing * k,
          radius: s2.plateRadius * k,
          shadow: s2.shadow ? { color: s2.shadowColor, x: s2.shadowX * k, y: s2.shadowY * k, blur: s2.shadowBlur * k, opacity: s2.shadowOpacity / 100 } : null
        };
      }
      var BRAND_SIZE = 64;
      var BRAND_RES = 3;
      function brandStyle(s2) {
        const values = Object.fromEntries(groups.Textstil.map(([key]) => [key, s2[brandKey(key)]]));
        return { ...hookStyle({ ...values, size: BRAND_SIZE, text: s2.handle }, 1080 * BRAND_RES), maxWidth: 1600 * BRAND_RES };
      }
      function titleTracks(legacy) {
        return legacy ? { hook: 3, brand: 4 } : { hook: 4, brand: 3 };
      }
      function videoTracks(opts = {}) {
        if (opts.legacyItems || opts.legacyCam || opts.legacyTitles) {
          return {
            ...titleTracks(opts.legacyTitles),
            game: opts.legacyCam ? 1 : 2,
            face: opts.legacyCam ? 2 : 1,
            faceBorder: 6,
            items: 7,
            itemBorder: 8,
            outro: 9
          };
        }
        return {
          face: 1,
          faceBorder: 2,
          items: 3,
          itemBorder: 4,
          game: 5,
          brand: 6,
          hook: 7,
          outro: 9
        };
      }
      var animation = (type, seconds) => type && type !== "Aus" ? { type, seconds } : null;
      function plan(s2, source, cam2, extra, bitmap = draw, opts = {}) {
        var _a;
        const T = videoTracks(opts);
        const g = layout(s2, source, cam2), fps = s2.fps === "Auto" ? source.fps : Number(s2.fps);
        if (s2.cam && !g.face) throw Error("Separaten Facecam-Clip \xFCbernehmen.");
        const frames = Math.round((source.end - source.start) * fps);
        if (frames < 1) throw Error("Der Bereich ist k\xFCrzer als ein Ausgabeframe.");
        const tracks = Array(Math.max(6, T.game + 1, T.brand + 1, T.hook + 1)).fill(null), assets = [], audio2 = [];
        function media(key, c, motion, framesLong = frames, opacity = 100, at = 0) {
          return { key, c, motion, frames: framesLong, opacity, at };
        }
        function art(key, bitmap2, x, y, width, framesLong, opacity, at) {
          const c = {
            w: bitmap2.w,
            h: bitmap2.h,
            path: "",
            name: key + ".tga",
            fps,
            start: 0,
            end: Math.max(frames, framesLong || 0) / fps,
            still: true,
            channels: 0
          };
          if (bitmap2.textStyle) c.name = key + ".mogrt";
          assets.push({ c, bytes: bitmap2.bytes, textStyle: bitmap2.textStyle, fallbackBytes: bitmap2.fallbackBytes });
          return media(
            key,
            c,
            { position: [x, y], scale: width / bitmap2.w, rect: [0, 0, 1, 1] },
            framesLong,
            opacity,
            at
          );
        }
        if (s2.bg === "Gameplay Blur")
          tracks[0] = media(
            "Hintergrund",
            source,
            g.back,
            frames,
            s2.opacity * s2.brightness / 100
          );
        else if (s2.bg !== "Aus") {
          const color2 = { Schwarz: "#000000", Violett: "#8B5CF6", Farbe: s2.bgColor }[s2.bg];
          tracks[0] = art(
            "Hintergrund",
            bitmap("background", solidArt, color2),
            0.5,
            0.5,
            g.H,
            frames,
            s2.opacity * s2.brightness / 100
          );
        }
        tracks[T.game] = media("Gameplay", source, g.game);
        if (g.face) {
          const c = s2.camSource === "Separater Clip" ? cam2 : source;
          if (c.end - c.start + 0.5 / c.fps < frames / fps - 0.5 / fps)
            throw Error("Der Facecam-Bereich ist k\xFCrzer als das Gameplay.");
          tracks[T.face] = media("Facecam", c, g.face);
          if (s2.border > 0) {
            const b = Math.max(1, Math.round(s2.border * g.W / 1080));
            const w = Math.round(g.face.w) + 2 * b, h = Math.round(g.face.h) + 2 * b;
            while (tracks.length <= T.faceBorder) tracks.push(null);
            tracks[T.faceBorder] = art(
              "Facecam-Rahmen",
              bitmap("face", frameArt, w, h, b, s2.borderColor),
              g.face.x,
              g.face.y,
              w
            );
          }
        }
        if (g.item) {
          while (tracks.length <= T.itemBorder) tracks.push(null);
          const item = g.item, edge = Math.round(s2.itemBorder);
          const factor = ((_a = s2.itemScale) != null ? _a : 100) / 100;
          const w = Math.max(1, Math.round(item.w / factor)) + 2 * edge, h = Math.max(1, Math.round(item.h / factor)) + 2 * edge;
          tracks[T.items] = media("Items", source, item);
          tracks[T.itemBorder] = art("Item-Rahmen", bitmap("items", frameArt, w, h, edge, s2.itemColor), item.x, item.y, w * factor);
        }
        if (s2.title) {
          const a = bitmap("hook", textArt, hookStyle(s2, g.W));
          tracks[T.hook] = art(
            "Hook",
            a,
            s2.titleX / 100,
            s2.titleY / 100,
            a.w,
            s2.full ? frames : Math.min(frames, Math.max(1, Math.round(s2.seconds * fps)))
          );
          tracks[T.hook].anim = animation(s2.anim, s2.animTime);
        }
        if (s2.brand) {
          const width = g.W * s2.brandSize / 100;
          if (s2.brandType === "PNG-Logo") {
            if (!/^(?:[a-z]:[\\/]|\\\\).+\.png$/i.test(s2.logo))
              throw Error("Lokales PNG-Logo ausw\xE4hlen.");
            const c = {
              w: s2.logoW,
              h: s2.logoH,
              name: "Logo",
              path: s2.logo,
              fps,
              start: 0,
              end: frames / fps,
              still: true,
              channels: 0
            };
            tracks[T.brand] = media(
              "Branding",
              c,
              {
                rect: [0, 0, 1, 1],
                position: [s2.brandX / 100, s2.brandY / 100],
                scale: width / c.w
              },
              frames,
              s2.brandOpacity
            );
          } else {
            const a = bitmap("brand", textArt, brandStyle(s2));
            tracks[T.brand] = art(
              "Branding",
              a,
              s2.brandX / 100,
              s2.brandY / 100,
              width,
              frames,
              s2.brandOpacity
            );
          }
          tracks[T.brand].anim = animation(s2.brandAnim, s2.animTime);
        }
        let outroFrames = 0;
        if (s2.outro) {
          outroFrames = Math.max(1, Math.round(s2.outroSeconds * fps));
          while (tracks.length < T.outro) tracks.push(null);
          const logos = [["YouTube", s2.outroYouTube], ["TikTok", s2.outroTikTok], ["Twitch", s2.outroTwitch]].filter((l) => l[1]).map((l) => l[0]);
          const a = bitmap("outro", outroArt, g.W, g.H, {
            line: s2.outroLine,
            name: s2.outroName,
            bg: s2.outroBg,
            ink: s2.outroInk,
            stroke: s2.outroStroke,
            font: s2.outroFont,
            weight: weights[s2.outroWeight] || 900,
            logos,
            lineSize: s2.outroLineSize,
            lineInk: s2.outroLineInk,
            lineStroke: s2.outroLineStroke,
            lineStrokeWidth: s2.outroLineStrokeWidth,
            nameSize: s2.outroNameSize,
            nameStrokeWidth: s2.outroNameStrokeWidth,
            logoSize: s2.outroLogoSize,
            logoStroke: s2.outroLogoStroke,
            logoBorder: s2.outroLogoBorder
          });
          tracks[T.outro] = art("Outro", a, 0.5, 0.5, g.W, outroFrames, 100, frames);
          tracks[T.outro].anim = animation(s2.outroAnim, 0.3);
        }
        const look = lumetri(s2);
        if (look) {
          for (const l of tracks)
            if (l && !l.c.still && (l.key === "Gameplay" || l.key === "Items" || l.key === "Hintergrund" && s2.lcTarget !== "Nur Gameplay" || l.key === "Facecam" && s2.lcTarget === "Alles inkl. Facecam"))
              l.lumetri = look;
        }
        if (s2.audio === "Quelle" && source.channels !== 0) {
          if (![1, 2].includes(source.channels))
            throw Error(
              "Audiokan\xE4le unklar oder Mehrkanalquelle. Hauptaudio auf Stumm setzen und eine Mono-/Stereoquelle als Zusatzton w\xE4hlen."
            );
          audio2[0] = media("Hauptaudio", source, null);
        }
        if (extra) {
          if (extra.path === source.path && audio2[0])
            throw Error("Dieselbe Audiodatei wurde zweimal gew\xE4hlt.");
          if (![1, 2].includes(extra.channels) || extra.end - extra.start + 0.5 / fps < frames / fps)
            throw Error(
              "Zusatzton ben\xF6tigt einen ausreichend langen Mono-/Stereobereich."
            );
          audio2[1] = media("Zusatzton", extra, null);
        }
        return {
          g,
          fps,
          frames,
          total: frames + outroFrames,
          tracks,
          assets,
          audio: audio2,
          blur: s2.bg === "Gameplay Blur" ? s2.blur : 0
        };
      }
      var esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      function url(path) {
        if (/^sequence:/i.test(path)) return path;
        const p = path.replace(/\\/g, "/");
        if (!/^[a-z]:\//i.test(p) && !p.startsWith("//"))
          throw Error("Kein absoluter Medienpfad: " + path);
        return (p.startsWith("//") ? "file://" : "file://localhost/") + p.replace(/^\/\//, "").split("/").map((seg, i) => i === 0 ? seg : encodeURIComponent(seg)).join("/");
      }
      function rate(fps) {
        const nominal = Math.round(fps);
        const ntsc = Math.abs(fps - nominal * 1e3 / 1001) < 7e-3;
        if (!ntsc && Math.abs(fps - nominal) > 7e-3)
          throw Error("Ungew\xF6hnliche Bildrate: " + fps);
        return "<rate><timebase>" + nominal + "</timebase><ntsc>" + (ntsc ? "TRUE" : "FALSE") + "</ntsc></rate>";
      }
      function xml(name, p) {
        const files = /* @__PURE__ */ new Map(), sequenceRate = rate(p.fps);
        function format(w, h, fps) {
          return "<samplecharacteristics>" + rate(fps) + "<width>" + w + "</width><height>" + h + "</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics>";
        }
        function file(c) {
          if (files.has(c.path)) return '<file id="' + files.get(c.path) + '"/>';
          const id = "file-" + (files.size + 1);
          files.set(c.path, id);
          const a = c.channels > 0 ? "<audio><channelcount>" + c.channels + "</channelcount></audio>" : "";
          const v = c.w ? "<video>" + format(c.w, c.h, c.fps) + "</video>" : "";
          return '<file id="' + id + '"><name>' + esc(c.name) + "</name><pathurl>" + esc(url(c.path)) + "</pathurl>" + rate(c.fps) + "<duration>" + Math.ceil((c.duration || c.end) * c.fps) + "</duration><media>" + v + a + "</media></file>";
        }
        function clip(l, index, audio3) {
          if (!l) return "";
          const c = l.c, start = Math.round(c.start * c.fps), end = Math.round((c.start + l.frames / p.fps) * c.fps);
          return '<clipitem id="' + (audio3 ? "a" : "v") + (index + 1) + '"><name>' + esc(l.key) + "</name><enabled>TRUE</enabled><duration>" + Math.ceil((c.duration || c.end) * c.fps) + "</duration>" + rate(c.fps) + "<start>" + (l.at || 0) + "</start><end>" + ((l.at || 0) + l.frames) + "</end><in>" + start + "</in><out>" + end + "</out>" + (c.still ? "<stillframe>TRUE</stillframe>" : "") + file(c) + (audio3 ? "<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>" : "") + "</clipitem>";
        }
        const video = p.tracks.map(
          (l, i) => "<track>" + clip(l, i, false) + "<enabled>TRUE</enabled><locked>FALSE</locked></track>"
        ).join("");
        const audio2 = Array.from(
          { length: 3 },
          (_, i) => {
            var _a;
            return '<track premiereTrackType="' + (((_a = p.audio[i]) == null ? void 0 : _a.c.channels) === 1 ? "Mono" : "Stereo") + '">' + clip(p.audio[i], i, true) + "<enabled>TRUE</enabled><locked>FALSE</locked></track>";
          }
        ).join("");
        return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="short"><name>' + esc(name) + "</name><duration>" + (p.total || p.frames) + "</duration>" + sequenceRate + "<media><video><format>" + format(p.g.W, p.g.H, p.fps) + "</format>" + video + "</video><audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>" + audio2 + "</audio></media></sequence></xmeml>";
      }
      function hookSrt(text, frames, fps) {
        const ms = Math.round(frames * 1e3 / fps);
        const two = (v) => String(v).padStart(2, "0");
        const stamp = two(Math.floor(ms / 36e5)) + ":" + two(Math.floor(ms / 6e4) % 60) + ":" + two(Math.floor(ms / 1e3) % 60) + "," + String(ms % 1e3).padStart(3, "0");
        return "1\r\n00:00:00,000 --> " + stamp + "\r\n" + String(text).replace(/\r?\n/g, "\r\n") + "\r\n";
      }
      module.exports = { videoTracks, titleTracks, brandStyle, artworkCache, plan, xml, url, rate, hookSrt, hookStyle };
    }
  });

  // src/vendor/fflate.js
  var require_fflate = __commonJS({
    "src/vendor/fflate.js"(exports, module) {
      !(function(f) {
        typeof module != "undefined" && typeof exports == "object" ? module.exports = f() : typeof define != "undefined" && define.amd ? define(f) : (typeof self != "undefined" ? self : this).fflate = f();
      })(function() {
        var _e = {};
        "use strict";
        var t = (typeof module != "undefined" && typeof exports == "object" ? function(_f) {
          "use strict";
          var e2, t2 = ";var __w=require('worker_threads');__w.parentPort.on('message',function(m){onmessage({data:m})}),postMessage=function(m,t){__w.parentPort.postMessage(m,t)},close=process.exit;self=global";
          try {
            e2 = __require("worker_threads").Worker;
          } catch (e3) {
          }
          exports.default = e2 ? function(r2, n2, o2, a2, s3) {
            var u2 = false, i2 = new e2(r2 + t2, { eval: true }).on("error", (function(e3) {
              return s3(e3, null);
            })).on("message", (function(e3) {
              return s3(null, e3);
            })).on("exit", (function(e3) {
              e3 && !u2 && s3(Error("exited with code " + e3), null);
            }));
            return i2.postMessage(o2, a2), i2.terminate = function() {
              return u2 = true, e2.prototype.terminate.call(i2);
            }, i2;
          } : function(e3, t3, r2, n2, o2) {
            setImmediate((function() {
              return o2(Error("async operations unsupported - update to Node 12+ (or Node 10-11 with the --experimental-worker CLI flag)"), null);
            }));
            var a2 = function() {
            };
            return { terminate: a2, postMessage: a2 };
          };
          return _f;
        } : function(_f) {
          "use strict";
          var e2 = {};
          _f.default = function(r2, t2, s3, a2, n2) {
            var o2 = new Worker(e2[t2] || (e2[t2] = URL.createObjectURL(new Blob([r2 + ';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'], { type: "text/javascript" }))));
            return o2.onmessage = function(e3) {
              var r3 = e3.data, t3 = r3.$e$;
              if (t3) {
                var s4 = Error(t3[0]);
                s4.code = t3[1], s4.stack = t3[2], n2(s4, null);
              } else n2(null, r3);
            }, o2.postMessage(s3, a2), o2;
          };
          return _f;
        })({}), n = Uint8Array, r = Uint16Array, e = Int32Array, i = new n([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, 0, 0, 0]), o = new n([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 0, 0]), s2 = new n([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]), a = function(t2, n2) {
          for (var i2 = new r(31), o2 = 0; o2 < 31; ++o2) i2[o2] = n2 += 1 << t2[o2 - 1];
          var s3 = new e(i2[30]);
          for (o2 = 1; o2 < 30; ++o2) for (var a2 = i2[o2]; a2 < i2[o2 + 1]; ++a2) s3[a2] = a2 - i2[o2] << 5 | o2;
          return { b: i2, r: s3 };
        }, u = a(i, 2), h = u.b, f = u.r;
        h[28] = 258, f[258] = 28;
        for (var l = a(o, 0), c = l.b, p = l.r, v = new r(32768), d = 0; d < 32768; ++d) {
          var g = (43690 & d) >> 1 | (21845 & d) << 1;
          v[d] = ((65280 & (g = (61680 & (g = (52428 & g) >> 2 | (13107 & g) << 2)) >> 4 | (3855 & g) << 4)) >> 8 | (255 & g) << 8) >> 1;
        }
        var y = function(t2, n2, e2) {
          for (var i2 = t2.length, o2 = 0, s3 = new r(n2); o2 < i2; ++o2) t2[o2] && ++s3[t2[o2] - 1];
          var a2, u2 = new r(n2);
          for (o2 = 1; o2 < n2; ++o2) u2[o2] = u2[o2 - 1] + s3[o2 - 1] << 1;
          if (e2) {
            a2 = new r(1 << n2);
            var h2 = 15 - n2;
            for (o2 = 0; o2 < i2; ++o2) if (t2[o2]) for (var f2 = o2 << 4 | t2[o2], l2 = n2 - t2[o2], c2 = u2[t2[o2] - 1]++ << l2, p2 = c2 | (1 << l2) - 1; c2 <= p2; ++c2) a2[v[c2] >> h2] = f2;
          } else for (a2 = new r(i2), o2 = 0; o2 < i2; ++o2) t2[o2] && (a2[o2] = v[u2[t2[o2] - 1]++] >> 15 - t2[o2]);
          return a2;
        }, m = new n(288);
        for (d = 0; d < 144; ++d) m[d] = 8;
        for (d = 144; d < 256; ++d) m[d] = 9;
        for (d = 256; d < 280; ++d) m[d] = 7;
        for (d = 280; d < 288; ++d) m[d] = 8;
        var b = new n(32);
        for (d = 0; d < 32; ++d) b[d] = 5;
        var w = y(m, 9, 0), x = y(m, 9, 1), z = y(b, 5, 0), k = y(b, 5, 1), M = function(t2) {
          for (var n2 = t2[0], r2 = 1; r2 < t2.length; ++r2) t2[r2] > n2 && (n2 = t2[r2]);
          return n2;
        }, S = function(t2, n2, r2) {
          var e2 = n2 / 8 | 0;
          return (t2[e2] | t2[e2 + 1] << 8) >> (7 & n2) & r2;
        }, A = function(t2, n2) {
          var r2 = n2 / 8 | 0;
          return (t2[r2] | t2[r2 + 1] << 8 | t2[r2 + 2] << 16) >> (7 & n2);
        }, T = function(t2) {
          return (t2 + 7) / 8 | 0;
        }, D = function(t2, r2, e2) {
          return (null == r2 || r2 < 0) && (r2 = 0), (null == e2 || e2 > t2.length) && (e2 = t2.length), new n(t2.subarray(r2, e2));
        };
        _e.FlateErrorCode = { UnexpectedEOF: 0, InvalidBlockType: 1, InvalidLengthLiteral: 2, InvalidDistance: 3, StreamFinished: 4, NoStreamHandler: 5, InvalidHeader: 6, NoCallback: 7, InvalidUTF8: 8, ExtraFieldTooLong: 9, InvalidDate: 10, FilenameTooLong: 11, StreamFinishing: 12, InvalidZipData: 13, UnknownCompressionMethod: 14 };
        var C = ["unexpected EOF", "invalid block type", "invalid length/literal", "invalid distance", "stream finished", "no stream handler", , "no callback", "invalid UTF-8 data", "extra field too long", "date not in range 1980-2099", "filename too long", "stream finishing", "invalid zip data"], I = function(t2, n2, r2) {
          var e2 = Error(n2 || C[t2]);
          if (e2.code = t2, Error.captureStackTrace && Error.captureStackTrace(e2, I), !r2) throw e2;
          return e2;
        }, U = function(t2, r2, e2, a2) {
          var u2 = t2.length, f2 = a2 ? a2.length : 0;
          if (!u2 || r2.f && !r2.l) return e2 || new n(0);
          var l2 = !e2, p2 = l2 || 2 != r2.i, v2 = r2.i;
          l2 && (e2 = new n(3 * u2));
          var d2 = function(t3) {
            var r3 = e2.length;
            if (t3 > r3) {
              var i2 = new n(Math.max(2 * r3, t3));
              i2.set(e2), e2 = i2;
            }
          }, g2 = r2.f || 0, m2 = r2.p || 0, b2 = r2.b || 0, w2 = r2.l, z2 = r2.d, C2 = r2.m, U2 = r2.n, F2 = 8 * u2;
          do {
            if (!w2) {
              g2 = S(t2, m2, 1);
              var E2 = S(t2, m2 + 1, 3);
              if (m2 += 3, !E2) {
                var Z2 = t2[(J2 = T(m2) + 4) - 4] | t2[J2 - 3] << 8, q2 = J2 + Z2;
                if (q2 > u2) {
                  v2 && I(0);
                  break;
                }
                p2 && d2(b2 + Z2), e2.set(t2.subarray(J2, q2), b2), r2.b = b2 += Z2, r2.p = m2 = 8 * q2, r2.f = g2;
                continue;
              }
              if (1 == E2) w2 = x, z2 = k, C2 = 9, U2 = 5;
              else if (2 == E2) {
                var O2 = S(t2, m2, 31) + 257, G2 = S(t2, m2 + 10, 15) + 4, L2 = O2 + S(t2, m2 + 5, 31) + 1;
                m2 += 14;
                for (var H2 = new n(L2), j2 = new n(19), N2 = 0; N2 < G2; ++N2) j2[s2[N2]] = S(t2, m2 + 3 * N2, 7);
                m2 += 3 * G2;
                var P2 = M(j2), B2 = (1 << P2) - 1, Y2 = y(j2, P2, 1);
                for (N2 = 0; N2 < L2; ) {
                  var J2, K2 = Y2[S(t2, m2, B2)];
                  if (m2 += 15 & K2, (J2 = K2 >> 4) < 16) H2[N2++] = J2;
                  else {
                    var Q2 = 0, R2 = 0;
                    for (16 == J2 ? (R2 = 3 + S(t2, m2, 3), m2 += 2, Q2 = H2[N2 - 1]) : 17 == J2 ? (R2 = 3 + S(t2, m2, 7), m2 += 3) : 18 == J2 && (R2 = 11 + S(t2, m2, 127), m2 += 7); R2--; ) H2[N2++] = Q2;
                  }
                }
                var V2 = H2.subarray(0, O2), W2 = H2.subarray(O2);
                C2 = M(V2), U2 = M(W2), w2 = y(V2, C2, 1), z2 = y(W2, U2, 1);
              } else I(1);
              if (m2 > F2) {
                v2 && I(0);
                break;
              }
            }
            p2 && d2(b2 + 131072);
            for (var X2 = (1 << C2) - 1, $2 = (1 << U2) - 1, _2 = m2; ; _2 = m2) {
              var tt2 = (Q2 = w2[A(t2, m2) & X2]) >> 4;
              if ((m2 += 15 & Q2) > F2) {
                v2 && I(0);
                break;
              }
              if (Q2 || I(2), tt2 < 256) e2[b2++] = tt2;
              else {
                if (256 == tt2) {
                  _2 = m2, w2 = null;
                  break;
                }
                var nt2 = tt2 - 254;
                tt2 > 264 && (nt2 = S(t2, m2, (1 << (it2 = i[N2 = tt2 - 257])) - 1) + h[N2], m2 += it2);
                var rt2 = z2[A(t2, m2) & $2], et2 = rt2 >> 4;
                if (rt2 || I(3), m2 += 15 & rt2, W2 = c[et2], et2 > 3) {
                  var it2 = o[et2];
                  W2 += A(t2, m2) & (1 << it2) - 1, m2 += it2;
                }
                if (m2 > F2) {
                  v2 && I(0);
                  break;
                }
                p2 && d2(b2 + 131072);
                var ot2 = b2 + nt2;
                if (b2 < W2) {
                  var st2 = f2 - W2, at2 = Math.min(W2, ot2);
                  for (st2 + b2 < 0 && I(3); b2 < at2; ++b2) e2[b2] = a2[st2 + b2];
                }
                for (; b2 < ot2; ++b2) e2[b2] = e2[b2 - W2];
              }
            }
            r2.l = w2, r2.p = _2, r2.b = b2, r2.f = g2, w2 && (g2 = 1, r2.m = C2, r2.d = z2, r2.n = U2);
          } while (!g2);
          return b2 != e2.length && l2 ? D(e2, 0, b2) : e2.subarray(0, b2);
        }, F = function(t2, n2, r2) {
          var e2 = n2 / 8 | 0;
          t2[e2] |= r2 <<= 7 & n2, t2[e2 + 1] |= r2 >> 8;
        }, E = function(t2, n2, r2) {
          var e2 = n2 / 8 | 0;
          t2[e2] |= r2 <<= 7 & n2, t2[e2 + 1] |= r2 >> 8, t2[e2 + 2] |= r2 >> 16;
        }, Z = function(t2, e2) {
          for (var i2 = [], o2 = 0; o2 < t2.length; ++o2) t2[o2] && i2.push({ s: o2, f: t2[o2] });
          var s3 = i2.length, a2 = i2.slice();
          if (!s3) return { t: N, l: 0 };
          if (1 == s3) {
            var u2 = new n(i2[0].s + 1);
            return u2[i2[0].s] = 1, { t: u2, l: 1 };
          }
          i2.sort((function(t3, n2) {
            return t3.f - n2.f;
          })), i2.push({ s: -1, f: 25001 });
          var h2 = i2[0], f2 = i2[1], l2 = 0, c2 = 1, p2 = 2;
          for (i2[0] = { s: -1, f: h2.f + f2.f, l: h2, r: f2 }; c2 != s3 - 1; ) h2 = i2[i2[l2].f < i2[p2].f ? l2++ : p2++], f2 = i2[l2 != c2 && i2[l2].f < i2[p2].f ? l2++ : p2++], i2[c2++] = { s: -1, f: h2.f + f2.f, l: h2, r: f2 };
          var v2 = a2[0].s;
          for (o2 = 1; o2 < s3; ++o2) a2[o2].s > v2 && (v2 = a2[o2].s);
          var d2 = new r(v2 + 1), g2 = q(i2[c2 - 1], d2, 0);
          if (g2 > e2) {
            o2 = 0;
            var y2 = 0, m2 = g2 - e2, b2 = 1 << m2;
            for (a2.sort((function(t3, n2) {
              return d2[n2.s] - d2[t3.s] || t3.f - n2.f;
            })); o2 < s3; ++o2) {
              var w2 = a2[o2].s;
              if (!(d2[w2] > e2)) break;
              y2 += b2 - (1 << g2 - d2[w2]), d2[w2] = e2;
            }
            for (y2 >>= m2; y2 > 0; ) {
              var x2 = a2[o2].s;
              d2[x2] < e2 ? y2 -= 1 << e2 - d2[x2]++ - 1 : ++o2;
            }
            for (; o2 >= 0 && y2; --o2) {
              var z2 = a2[o2].s;
              d2[z2] == e2 && (--d2[z2], ++y2);
            }
            g2 = e2;
          }
          return { t: new n(d2), l: g2 };
        }, q = function(t2, n2, r2) {
          return -1 == t2.s ? Math.max(q(t2.l, n2, r2 + 1), q(t2.r, n2, r2 + 1)) : n2[t2.s] = r2;
        }, O = function(t2) {
          for (var n2 = t2.length; n2 && !t2[--n2]; ) ;
          for (var e2 = new r(++n2), i2 = 0, o2 = t2[0], s3 = 1, a2 = function(t3) {
            e2[i2++] = t3;
          }, u2 = 1; u2 <= n2; ++u2) if (t2[u2] == o2 && u2 != n2) ++s3;
          else {
            if (!o2 && s3 > 2) {
              for (; s3 > 138; s3 -= 138) a2(32754);
              s3 > 2 && (a2(s3 > 10 ? s3 - 11 << 5 | 28690 : s3 - 3 << 5 | 12305), s3 = 0);
            } else if (s3 > 3) {
              for (a2(o2), --s3; s3 > 6; s3 -= 6) a2(8304);
              s3 > 2 && (a2(s3 - 3 << 5 | 8208), s3 = 0);
            }
            for (; s3--; ) a2(o2);
            s3 = 1, o2 = t2[u2];
          }
          return { c: e2.subarray(0, i2), n: n2 };
        }, G = function(t2, n2) {
          for (var r2 = 0, e2 = 0; e2 < n2.length; ++e2) r2 += t2[e2] * n2[e2];
          return r2;
        }, L = function(t2, n2, r2) {
          var e2 = r2.length, i2 = T(n2 + 2);
          t2[i2] = 255 & e2, t2[i2 + 1] = e2 >> 8, t2[i2 + 2] = 255 ^ t2[i2], t2[i2 + 3] = 255 ^ t2[i2 + 1];
          for (var o2 = 0; o2 < e2; ++o2) t2[i2 + o2 + 4] = r2[o2];
          return 8 * (i2 + 4 + e2);
        }, H = function(t2, n2, e2, a2, u2, h2, f2, l2, c2, p2, v2) {
          F(n2, v2++, e2), ++u2[256];
          for (var d2 = Z(u2, 15), g2 = d2.t, x2 = d2.l, k2 = Z(h2, 15), M2 = k2.t, S2 = k2.l, A2 = O(g2), T2 = A2.c, D2 = A2.n, C2 = O(M2), I2 = C2.c, U2 = C2.n, q2 = new r(19), H2 = 0; H2 < T2.length; ++H2) ++q2[31 & T2[H2]];
          for (H2 = 0; H2 < I2.length; ++H2) ++q2[31 & I2[H2]];
          for (var j2 = Z(q2, 7), N2 = j2.t, P2 = j2.l, B2 = 19; B2 > 4 && !N2[s2[B2 - 1]]; --B2) ;
          var Y2, J2, K2, Q2, R2 = p2 + 5 << 3, V2 = G(u2, m) + G(h2, b) + f2, W2 = G(u2, g2) + G(h2, M2) + f2 + 14 + 3 * B2 + G(q2, N2) + 2 * q2[16] + 3 * q2[17] + 7 * q2[18];
          if (c2 >= 0 && R2 <= V2 && R2 <= W2) return L(n2, v2, t2.subarray(c2, c2 + p2));
          if (F(n2, v2, 1 + (W2 < V2)), v2 += 2, W2 < V2) {
            Y2 = y(g2, x2, 0), J2 = g2, K2 = y(M2, S2, 0), Q2 = M2;
            var X2 = y(N2, P2, 0);
            for (F(n2, v2, D2 - 257), F(n2, v2 + 5, U2 - 1), F(n2, v2 + 10, B2 - 4), v2 += 14, H2 = 0; H2 < B2; ++H2) F(n2, v2 + 3 * H2, N2[s2[H2]]);
            v2 += 3 * B2;
            for (var $2 = [T2, I2], _2 = 0; _2 < 2; ++_2) {
              var tt2 = $2[_2];
              for (H2 = 0; H2 < tt2.length; ++H2) F(n2, v2, X2[rt2 = 31 & tt2[H2]]), v2 += N2[rt2], rt2 > 15 && (F(n2, v2, tt2[H2] >> 5 & 127), v2 += tt2[H2] >> 12);
            }
          } else Y2 = w, J2 = m, K2 = z, Q2 = b;
          for (H2 = 0; H2 < l2; ++H2) {
            var nt2 = a2[H2];
            if (nt2 > 255) {
              var rt2;
              E(n2, v2, Y2[257 + (rt2 = nt2 >> 18 & 31)]), v2 += J2[rt2 + 257], rt2 > 7 && (F(n2, v2, nt2 >> 23 & 31), v2 += i[rt2]);
              var et2 = 31 & nt2;
              E(n2, v2, K2[et2]), v2 += Q2[et2], et2 > 3 && (E(n2, v2, nt2 >> 5 & 8191), v2 += o[et2]);
            } else E(n2, v2, Y2[nt2]), v2 += J2[nt2];
          }
          return E(n2, v2, Y2[256]), v2 + J2[256];
        }, j = new e([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]), N = new n(0), P = function(t2, s3, a2, u2, h2, l2) {
          var c2 = l2.z || t2.length, v2 = new n(u2 + c2 + 5 * (1 + Math.ceil(c2 / 7e3)) + h2), d2 = v2.subarray(u2, v2.length - h2), g2 = l2.l, y2 = 7 & (l2.r || 0);
          if (s3) {
            y2 && (d2[0] = l2.r >> 3);
            for (var m2 = j[s3 - 1], b2 = m2 >> 13, w2 = 8191 & m2, x2 = (1 << a2) - 1, z2 = l2.p || new r(32768), k2 = l2.h || new r(x2 + 1), M2 = Math.ceil(a2 / 3), S2 = 2 * M2, A2 = function(n2) {
              return (t2[n2] ^ t2[n2 + 1] << M2 ^ t2[n2 + 2] << S2) & x2;
            }, C2 = new e(25e3), I2 = new r(288), U2 = new r(32), F2 = 0, E2 = 0, Z2 = l2.i || 0, q2 = 0, O2 = l2.w || 0, G2 = 0; Z2 + 2 < c2; ++Z2) {
              var N2 = A2(Z2), P2 = 32767 & Z2, B2 = k2[N2];
              if (z2[P2] = B2, k2[N2] = P2, O2 <= Z2) {
                var Y2 = c2 - Z2;
                if ((F2 > 7e3 || q2 > 24576) && (Y2 > 423 || !g2)) {
                  y2 = H(t2, d2, 0, C2, I2, U2, E2, q2, G2, Z2 - G2, y2), q2 = F2 = E2 = 0, G2 = Z2;
                  for (var J2 = 0; J2 < 286; ++J2) I2[J2] = 0;
                  for (J2 = 0; J2 < 30; ++J2) U2[J2] = 0;
                }
                var K2 = 2, Q2 = 0, R2 = w2, V2 = P2 - B2 & 32767;
                if (Y2 > 2 && N2 == A2(Z2 - V2)) for (var W2 = Math.min(b2, Y2) - 1, X2 = Math.min(32767, Z2), $2 = Math.min(258, Y2); V2 <= X2 && --R2 && P2 != B2; ) {
                  if (t2[Z2 + K2] == t2[Z2 + K2 - V2]) {
                    for (var _2 = 0; _2 < $2 && t2[Z2 + _2] == t2[Z2 + _2 - V2]; ++_2) ;
                    if (_2 > K2) {
                      if (K2 = _2, Q2 = V2, _2 > W2) break;
                      var tt2 = Math.min(V2, _2 - 2), nt2 = 0;
                      for (J2 = 0; J2 < tt2; ++J2) {
                        var rt2 = Z2 - V2 + J2 & 32767, et2 = rt2 - z2[rt2] & 32767;
                        et2 > nt2 && (nt2 = et2, B2 = rt2);
                      }
                    }
                  }
                  V2 += (P2 = B2) - (B2 = z2[P2]) & 32767;
                }
                if (Q2) {
                  C2[q2++] = 268435456 | f[K2] << 18 | p[Q2];
                  var it2 = 31 & f[K2], ot2 = 31 & p[Q2];
                  E2 += i[it2] + o[ot2], ++I2[257 + it2], ++U2[ot2], O2 = Z2 + K2, ++F2;
                } else C2[q2++] = t2[Z2], ++I2[t2[Z2]];
              }
            }
            for (Z2 = Math.max(Z2, O2); Z2 < c2; ++Z2) C2[q2++] = t2[Z2], ++I2[t2[Z2]];
            y2 = H(t2, d2, g2, C2, I2, U2, E2, q2, G2, Z2 - G2, y2), g2 || (l2.r = 7 & y2 | d2[y2 / 8 | 0] << 3, y2 -= 7, l2.h = k2, l2.p = z2, l2.i = Z2, l2.w = O2);
          } else {
            for (Z2 = l2.w || 0; Z2 < c2 + g2; Z2 += 65535) {
              var st2 = Z2 + 65535;
              st2 >= c2 && (d2[y2 / 8 | 0] = g2, st2 = c2), y2 = L(d2, y2 + 1, t2.subarray(Z2, st2));
            }
            l2.i = c2;
          }
          return D(v2, 0, u2 + T(y2) + h2);
        }, B = (function() {
          for (var t2 = new Int32Array(256), n2 = 0; n2 < 256; ++n2) {
            for (var r2 = n2, e2 = 9; --e2; ) r2 = (1 & r2 && -306674912) ^ r2 >>> 1;
            t2[n2] = r2;
          }
          return t2;
        })(), Y = function() {
          var t2 = -1;
          return { p: function(n2) {
            for (var r2 = t2, e2 = 0; e2 < n2.length; ++e2) r2 = B[255 & r2 ^ n2[e2]] ^ r2 >>> 8;
            t2 = r2;
          }, d: function() {
            return ~t2;
          } };
        }, J = function() {
          var t2 = 1, n2 = 0;
          return { p: function(r2) {
            for (var e2 = t2, i2 = n2, o2 = 0 | r2.length, s3 = 0; s3 != o2; ) {
              for (var a2 = Math.min(s3 + 2655, o2); s3 < a2; ++s3) i2 += e2 += r2[s3];
              e2 = (65535 & e2) + 15 * (e2 >> 16), i2 = (65535 & i2) + 15 * (i2 >> 16);
            }
            t2 = e2, n2 = i2;
          }, d: function() {
            return (255 & (t2 %= 65521)) << 24 | (65280 & t2) << 8 | (255 & (n2 %= 65521)) << 8 | n2 >> 8;
          } };
        }, K = function(t2, r2, e2, i2, o2) {
          if (!o2 && (o2 = { l: 1 }, r2.dictionary)) {
            var s3 = r2.dictionary.subarray(-32768), a2 = new n(s3.length + t2.length);
            a2.set(s3), a2.set(t2, s3.length), t2 = a2, o2.w = s3.length;
          }
          return P(t2, null == r2.level ? 6 : r2.level, null == r2.mem ? o2.l ? Math.ceil(1.5 * Math.max(8, Math.min(13, Math.log(t2.length)))) : 20 : 12 + r2.mem, e2, i2, o2);
        }, Q = function(t2, n2) {
          var r2 = {};
          for (var e2 in t2) r2[e2] = t2[e2];
          for (var e2 in n2) r2[e2] = n2[e2];
          return r2;
        }, R = function(t2, n2, r2) {
          for (var e2 = t2(), i2 = "" + t2, o2 = i2.slice(i2.indexOf("[") + 1, i2.lastIndexOf("]")).replace(/\s+/g, "").split(","), s3 = 0; s3 < e2.length; ++s3) {
            var a2 = e2[s3], u2 = o2[s3];
            if ("function" == typeof a2) {
              n2 += ";" + u2 + "=";
              var h2 = "" + a2;
              if (a2.prototype) if (-1 != h2.indexOf("[native code]")) {
                var f2 = h2.indexOf(" ", 8) + 1;
                n2 += h2.slice(f2, h2.indexOf("(", f2));
              } else for (var l2 in n2 += h2, a2.prototype) n2 += ";" + u2 + ".prototype." + l2 + "=" + a2.prototype[l2];
              else n2 += h2;
            } else r2[u2] = a2;
          }
          return n2;
        }, V = [], W = function(t2) {
          var n2 = [];
          for (var r2 in t2) t2[r2].buffer && n2.push((t2[r2] = new t2[r2].constructor(t2[r2])).buffer);
          return n2;
        }, X = function(n2, r2, e2, i2) {
          if (!V[e2]) {
            for (var o2 = "", s3 = {}, a2 = n2.length - 1, u2 = 0; u2 < a2; ++u2) o2 = R(n2[u2], o2, s3);
            V[e2] = { c: R(n2[a2], o2, s3), e: s3 };
          }
          var h2 = Q({}, V[e2].e);
          return (0, t.default)(V[e2].c + ";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage=" + r2 + "}", e2, h2, W(h2), i2);
        }, $ = function() {
          return [n, r, e, i, o, s2, h, c, x, k, v, C, y, M, S, A, T, D, I, U, Tt, it, ot];
        }, _ = function() {
          return [n, r, e, i, o, s2, f, p, w, m, z, b, v, j, N, y, F, E, Z, q, O, G, L, H, T, D, P, K, kt, it];
        }, tt = function() {
          return [pt, gt, ct, Y, B];
        }, nt = function() {
          return [vt, dt];
        }, rt = function() {
          return [yt, ct, J];
        }, et = function() {
          return [mt];
        }, it = function(t2) {
          return postMessage(t2, [t2.buffer]);
        }, ot = function(t2) {
          return t2 && { out: t2.size && new n(t2.size), dictionary: t2.dictionary };
        }, st = function(t2, n2, r2, e2, i2, o2) {
          var s3 = X(r2, e2, i2, (function(t3, n3) {
            s3.terminate(), o2(t3, n3);
          }));
          return s3.postMessage([t2, n2], n2.consume ? [t2.buffer] : []), function() {
            s3.terminate();
          };
        }, at = function(t2) {
          return t2.ondata = function(t3, n2) {
            return postMessage([t3, n2], [t3.buffer]);
          }, function(n2) {
            n2.data.length ? (t2.push(n2.data[0], n2.data[1]), postMessage([n2.data[0].length])) : t2.flush();
          };
        }, ut = function(t2, n2, r2, e2, i2, o2, s3) {
          var a2, u2 = X(t2, e2, i2, (function(t3, r3) {
            t3 ? (u2.terminate(), n2.ondata.call(n2, t3)) : Array.isArray(r3) ? 1 == r3.length ? (n2.queuedSize -= r3[0], n2.ondrain && n2.ondrain(r3[0])) : (r3[1] && u2.terminate(), n2.ondata.call(n2, t3, r3[0], r3[1])) : s3(r3);
          }));
          u2.postMessage(r2), n2.queuedSize = 0, n2.push = function(t3, r3) {
            n2.ondata || I(5), a2 && n2.ondata(I(4, 0, 1), null, !!r3), n2.queuedSize += t3.length, u2.postMessage([t3, a2 = r3], [t3.buffer]);
          }, n2.terminate = function() {
            u2.terminate();
          }, o2 && (n2.flush = function() {
            u2.postMessage([]);
          });
        }, ht = function(t2, n2) {
          return t2[n2] | t2[n2 + 1] << 8;
        }, ft = function(t2, n2) {
          return (t2[n2] | t2[n2 + 1] << 8 | t2[n2 + 2] << 16 | t2[n2 + 3] << 24) >>> 0;
        }, lt = function(t2, n2) {
          return ft(t2, n2) + 4294967296 * ft(t2, n2 + 4);
        }, ct = function(t2, n2, r2) {
          for (; r2; ++n2) t2[n2] = r2, r2 >>>= 8;
        }, pt = function(t2, n2) {
          var r2 = n2.filename;
          if (t2[0] = 31, t2[1] = 139, t2[2] = 8, t2[8] = n2.level < 2 ? 4 : 9 == n2.level ? 2 : 0, t2[9] = 3, 0 != n2.mtime && ct(t2, 4, Math.floor(new Date(n2.mtime || Date.now()) / 1e3)), r2) {
            t2[3] = 8;
            for (var e2 = 0; e2 <= r2.length; ++e2) t2[e2 + 10] = r2.charCodeAt(e2);
          }
        }, vt = function(t2) {
          31 == t2[0] && 139 == t2[1] && 8 == t2[2] || I(6, "invalid gzip data");
          var n2 = t2[3], r2 = 10;
          4 & n2 && (r2 += 2 + (t2[10] | t2[11] << 8));
          for (var e2 = (n2 >> 3 & 1) + (n2 >> 4 & 1); e2 > 0; e2 -= !t2[r2++]) ;
          return r2 + (2 & n2);
        }, dt = function(t2) {
          var n2 = t2.length;
          return (t2[n2 - 4] | t2[n2 - 3] << 8 | t2[n2 - 2] << 16 | t2[n2 - 1] << 24) >>> 0;
        }, gt = function(t2) {
          return 10 + (t2.filename ? t2.filename.length + 1 : 0);
        }, yt = function(t2, n2) {
          var r2 = n2.level, e2 = 0 == r2 ? 0 : r2 < 6 ? 1 : 9 == r2 ? 3 : 2;
          if (t2[0] = 120, t2[1] = e2 << 6 | (n2.dictionary && 32), t2[1] |= 31 - (t2[0] << 8 | t2[1]) % 31, n2.dictionary) {
            var i2 = J();
            i2.p(n2.dictionary), ct(t2, 2, i2.d());
          }
        }, mt = function(t2, n2) {
          return (8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31) && I(6, "invalid zlib data"), (t2[1] >> 5 & 1) == +!n2 && I(6, "invalid zlib data: " + (32 & t2[1] ? "need" : "unexpected") + " dictionary"), 2 + (t2[1] >> 3 & 4);
        };
        function bt(t2, n2) {
          return "function" == typeof t2 && (n2 = t2, t2 = {}), this.ondata = n2, t2;
        }
        var wt = (function() {
          function t2(t3, r2) {
            if ("function" == typeof t3 && (r2 = t3, t3 = {}), this.ondata = r2, this.o = t3 || {}, this.s = { l: 0, i: 32768, w: 32768, z: 32768 }, this.b = new n(98304), this.o.dictionary) {
              var e2 = this.o.dictionary.subarray(-32768);
              this.b.set(e2, 32768 - e2.length), this.s.i = 32768 - e2.length;
            }
          }
          return t2.prototype.p = function(t3, n2) {
            this.ondata(K(t3, this.o, 0, 0, this.s), n2);
          }, t2.prototype.push = function(t3, r2) {
            this.ondata || I(5), this.s.l && I(4);
            var e2 = t3.length + this.s.z;
            if (e2 > this.b.length) {
              if (e2 > 2 * this.b.length - 32768) {
                var i2 = new n(-32768 & e2);
                i2.set(this.b.subarray(0, this.s.z)), this.b = i2;
              }
              var o2 = this.b.length - this.s.z;
              this.b.set(t3.subarray(0, o2), this.s.z), this.s.z = this.b.length, this.p(this.b, false), this.b.set(this.b.subarray(-32768)), this.b.set(t3.subarray(o2), 32768), this.s.z = t3.length - o2 + 32768, this.s.i = 32766, this.s.w = 32768;
            } else this.b.set(t3, this.s.z), this.s.z += t3.length;
            this.s.l = 1 & r2, (this.s.z > this.s.w + 8191 || r2) && (this.p(this.b, r2 || false), this.s.w = this.s.i, this.s.i -= 2);
          }, t2.prototype.flush = function() {
            this.ondata || I(5), this.s.l && I(4), this.p(this.b, false), this.s.w = this.s.i, this.s.i -= 2;
          }, t2;
        })();
        _e.Deflate = wt;
        var xt = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            ut([_, function() {
              return [at, wt];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new wt(t3.data);
              onmessage = at(n3);
            }), 6, 1);
          };
        })();
        function zt(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_], (function(t3) {
            return it(kt(t3.data[0], t3.data[1]));
          }), 0, r2);
        }
        function kt(t2, n2) {
          return K(t2, n2 || {}, 0, 0);
        }
        _e.AsyncDeflate = xt, _e.deflate = zt, _e.deflateSync = kt;
        var Mt = (function() {
          function t2(t3, r2) {
            "function" == typeof t3 && (r2 = t3, t3 = {}), this.ondata = r2;
            var e2 = t3 && t3.dictionary && t3.dictionary.subarray(-32768);
            this.s = { i: 0, b: e2 ? e2.length : 0 }, this.o = new n(32768), this.p = new n(0), e2 && this.o.set(e2);
          }
          return t2.prototype.e = function(t3) {
            if (this.ondata || I(5), this.d && I(4), this.p.length) {
              if (t3.length) {
                var r2 = new n(this.p.length + t3.length);
                r2.set(this.p), r2.set(t3, this.p.length), this.p = r2;
              }
            } else this.p = t3;
          }, t2.prototype.c = function(t3) {
            this.s.i = +(this.d = t3 || false);
            var n2 = this.s.b, r2 = U(this.p, this.s, this.o);
            this.ondata(D(r2, n2, this.s.b), this.d), this.o = D(r2, this.s.b - 32768), this.s.b = this.o.length, this.p = D(this.p, this.s.p / 8 | 0), this.s.p &= 7;
          }, t2.prototype.push = function(t3, n2) {
            this.e(t3), this.c(n2);
          }, t2;
        })();
        _e.Inflate = Mt;
        var St = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            ut([$, function() {
              return [at, Mt];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new Mt(t3.data);
              onmessage = at(n3);
            }), 7, 0);
          };
        })();
        function At(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$], (function(t3) {
            return it(Tt(t3.data[0], ot(t3.data[1])));
          }), 1, r2);
        }
        function Tt(t2, n2) {
          return U(t2, { i: 2 }, n2 && n2.out, n2 && n2.dictionary);
        }
        _e.AsyncInflate = St, _e.inflate = At, _e.inflateSync = Tt;
        var Dt = (function() {
          function t2(t3, n2) {
            this.c = Y(), this.l = 0, this.v = 1, wt.call(this, t3, n2);
          }
          return t2.prototype.push = function(t3, n2) {
            this.c.p(t3), this.l += t3.length, wt.prototype.push.call(this, t3, n2);
          }, t2.prototype.p = function(t3, n2) {
            var r2 = K(t3, this.o, this.v && gt(this.o), n2 && 8, this.s);
            this.v && (pt(r2, this.o), this.v = 0), n2 && (ct(r2, r2.length - 8, this.c.d()), ct(r2, r2.length - 4, this.l)), this.ondata(r2, n2);
          }, t2.prototype.flush = function() {
            wt.prototype.flush.call(this);
          }, t2;
        })();
        _e.Gzip = Dt, _e.Compress = Dt;
        var Ct = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            ut([_, tt, function() {
              return [at, wt, Dt];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new Dt(t3.data);
              onmessage = at(n3);
            }), 8, 1);
          };
        })();
        function It(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_, tt, function() {
            return [Ut];
          }], (function(t3) {
            return it(Ut(t3.data[0], t3.data[1]));
          }), 2, r2);
        }
        function Ut(t2, n2) {
          n2 || (n2 = {});
          var r2 = Y(), e2 = t2.length;
          r2.p(t2);
          var i2 = K(t2, n2, gt(n2), 8), o2 = i2.length;
          return pt(i2, n2), ct(i2, o2 - 8, r2.d()), ct(i2, o2 - 4, e2), i2;
        }
        _e.AsyncGzip = Ct, _e.AsyncCompress = Ct, _e.gzip = It, _e.compress = It, _e.gzipSync = Ut, _e.compressSync = Ut;
        var Ft = (function() {
          function t2(t3, n2) {
            this.v = 1, this.r = 0, Mt.call(this, t3, n2);
          }
          return t2.prototype.push = function(t3, r2) {
            if (Mt.prototype.e.call(this, t3), this.r += t3.length, this.v) {
              var e2 = this.p.subarray(this.v - 1), i2 = e2.length > 3 ? vt(e2) : 4;
              if (i2 > e2.length) {
                if (!r2) return;
              } else this.v > 1 && this.onmember && this.onmember(this.r - e2.length);
              this.p = e2.subarray(i2), this.v = 0;
            }
            Mt.prototype.c.call(this, r2), !this.s.f || this.s.l || r2 || (this.v = T(this.s.p) + 9, this.s = { i: 0 }, this.o = new n(0), this.push(new n(0), r2));
          }, t2;
        })();
        _e.Gunzip = Ft;
        var Et = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            var r2 = this;
            ut([$, nt, function() {
              return [at, Mt, Ft];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new Ft(t3.data);
              n3.onmember = function(t4) {
                return postMessage(t4);
              }, onmessage = at(n3);
            }), 9, 0, (function(t3) {
              return r2.onmember && r2.onmember(t3);
            }));
          };
        })();
        function Zt(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$, nt, function() {
            return [qt];
          }], (function(t3) {
            return it(qt(t3.data[0], t3.data[1]));
          }), 3, r2);
        }
        function qt(t2, r2) {
          var e2 = vt(t2);
          return e2 + 8 > t2.length && I(6, "invalid gzip data"), U(t2.subarray(e2, -8), { i: 2 }, r2 && r2.out || new n(dt(t2)), r2 && r2.dictionary);
        }
        _e.AsyncGunzip = Et, _e.gunzip = Zt, _e.gunzipSync = qt;
        var Ot = (function() {
          function t2(t3, n2) {
            this.c = J(), this.v = 1, wt.call(this, t3, n2);
          }
          return t2.prototype.push = function(t3, n2) {
            this.c.p(t3), wt.prototype.push.call(this, t3, n2);
          }, t2.prototype.p = function(t3, n2) {
            var r2 = K(t3, this.o, this.v && (this.o.dictionary ? 6 : 2), n2 && 4, this.s);
            this.v && (yt(r2, this.o), this.v = 0), n2 && ct(r2, r2.length - 4, this.c.d()), this.ondata(r2, n2);
          }, t2.prototype.flush = function() {
            wt.prototype.flush.call(this);
          }, t2;
        })();
        _e.Zlib = Ot;
        var Gt = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            ut([_, rt, function() {
              return [at, wt, Ot];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new Ot(t3.data);
              onmessage = at(n3);
            }), 10, 1);
          };
        })();
        function Lt(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_, rt, function() {
            return [Ht];
          }], (function(t3) {
            return it(Ht(t3.data[0], t3.data[1]));
          }), 4, r2);
        }
        function Ht(t2, n2) {
          n2 || (n2 = {});
          var r2 = J();
          r2.p(t2);
          var e2 = K(t2, n2, n2.dictionary ? 6 : 2, 4);
          return yt(e2, n2), ct(e2, e2.length - 4, r2.d()), e2;
        }
        _e.AsyncZlib = Gt, _e.zlib = Lt, _e.zlibSync = Ht;
        var jt = (function() {
          function t2(t3, n2) {
            Mt.call(this, t3, n2), this.v = t3 && t3.dictionary ? 2 : 1;
          }
          return t2.prototype.push = function(t3, n2) {
            if (Mt.prototype.e.call(this, t3), this.v) {
              if (this.p.length < 6 && !n2) return;
              this.p = this.p.subarray(mt(this.p, this.v - 1)), this.v = 0;
            }
            n2 && (this.p.length < 4 && I(6, "invalid zlib data"), this.p = this.p.subarray(0, -4)), Mt.prototype.c.call(this, n2);
          }, t2;
        })();
        _e.Unzlib = jt;
        var Nt = /* @__PURE__ */ (function() {
          return function(t2, n2) {
            ut([$, et, function() {
              return [at, Mt, jt];
            }], this, bt.call(this, t2, n2), (function(t3) {
              var n3 = new jt(t3.data);
              onmessage = at(n3);
            }), 11, 0);
          };
        })();
        function Pt(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$, et, function() {
            return [Bt];
          }], (function(t3) {
            return it(Bt(t3.data[0], ot(t3.data[1])));
          }), 5, r2);
        }
        function Bt(t2, n2) {
          return U(t2.subarray(mt(t2, n2 && n2.dictionary), -4), { i: 2 }, n2 && n2.out, n2 && n2.dictionary);
        }
        _e.AsyncUnzlib = Nt, _e.unzlib = Pt, _e.unzlibSync = Bt;
        var Yt = (function() {
          function t2(t3, n2) {
            this.o = bt.call(this, t3, n2) || {}, this.G = Ft, this.I = Mt, this.Z = jt;
          }
          return t2.prototype.i = function() {
            var t3 = this;
            this.s.ondata = function(n2, r2) {
              t3.ondata(n2, r2);
            };
          }, t2.prototype.push = function(t3, r2) {
            if (this.ondata || I(5), this.s) this.s.push(t3, r2);
            else {
              if (this.p && this.p.length) {
                var e2 = new n(this.p.length + t3.length);
                e2.set(this.p), e2.set(t3, this.p.length);
              } else this.p = t3;
              this.p.length > 2 && (this.s = 31 == this.p[0] && 139 == this.p[1] && 8 == this.p[2] ? new this.G(this.o) : 8 != (15 & this.p[0]) || this.p[0] >> 4 > 7 || (this.p[0] << 8 | this.p[1]) % 31 ? new this.I(this.o) : new this.Z(this.o), this.i(), this.s.push(this.p, r2), this.p = null);
            }
          }, t2;
        })();
        _e.Decompress = Yt;
        var Jt = (function() {
          function t2(t3, n2) {
            Yt.call(this, t3, n2), this.queuedSize = 0, this.G = Et, this.I = St, this.Z = Nt;
          }
          return t2.prototype.i = function() {
            var t3 = this;
            this.s.ondata = function(n2, r2, e2) {
              t3.ondata(n2, r2, e2);
            }, this.s.ondrain = function(n2) {
              t3.queuedSize -= n2, t3.ondrain && t3.ondrain(n2);
            };
          }, t2.prototype.push = function(t3, n2) {
            this.queuedSize += t3.length, Yt.prototype.push.call(this, t3, n2);
          }, t2;
        })();
        function Kt(t2, n2, r2) {
          return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), 31 == t2[0] && 139 == t2[1] && 8 == t2[2] ? Zt(t2, n2, r2) : 8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31 ? At(t2, n2, r2) : Pt(t2, n2, r2);
        }
        function Qt(t2, n2) {
          return 31 == t2[0] && 139 == t2[1] && 8 == t2[2] ? qt(t2, n2) : 8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31 ? Tt(t2, n2) : Bt(t2, n2);
        }
        _e.AsyncDecompress = Jt, _e.decompress = Kt, _e.decompressSync = Qt;
        var Rt = function(t2, r2, e2, i2) {
          for (var o2 in t2) {
            var s3 = t2[o2], a2 = r2 + o2, u2 = i2;
            Array.isArray(s3) && (u2 = Q(i2, s3[1]), s3 = s3[0]), s3 instanceof n ? e2[a2] = [s3, u2] : (e2[a2 += "/"] = [new n(0), u2], Rt(s3, a2, e2, i2));
          }
        }, Vt = "undefined" != typeof TextEncoder && new TextEncoder(), Wt = "undefined" != typeof TextDecoder && new TextDecoder(), Xt = 0;
        try {
          Wt.decode(N, { stream: true }), Xt = 1;
        } catch (t2) {
        }
        var $t = function(t2) {
          for (var n2 = "", r2 = 0; ; ) {
            var e2 = t2[r2++], i2 = (e2 > 127) + (e2 > 223) + (e2 > 239);
            if (r2 + i2 > t2.length) return { s: n2, r: D(t2, r2 - 1) };
            i2 ? 3 == i2 ? (e2 = ((15 & e2) << 18 | (63 & t2[r2++]) << 12 | (63 & t2[r2++]) << 6 | 63 & t2[r2++]) - 65536, n2 += String.fromCharCode(55296 | e2 >> 10, 56320 | 1023 & e2)) : n2 += String.fromCharCode(1 & i2 ? (31 & e2) << 6 | 63 & t2[r2++] : (15 & e2) << 12 | (63 & t2[r2++]) << 6 | 63 & t2[r2++]) : n2 += String.fromCharCode(e2);
          }
        }, _t = (function() {
          function t2(t3) {
            this.ondata = t3, Xt ? this.t = new TextDecoder() : this.p = N;
          }
          return t2.prototype.push = function(t3, r2) {
            if (this.ondata || I(5), r2 = !!r2, this.t) return this.ondata(this.t.decode(t3, { stream: true }), r2), void (r2 && (this.t.decode().length && I(8), this.t = null));
            this.p || I(4);
            var e2 = new n(this.p.length + t3.length);
            e2.set(this.p), e2.set(t3, this.p.length);
            var i2 = $t(e2), o2 = i2.s, s3 = i2.r;
            r2 ? (s3.length && I(8), this.p = null) : this.p = s3, this.ondata(o2, r2);
          }, t2;
        })();
        _e.DecodeUTF8 = _t;
        var tn = (function() {
          function t2(t3) {
            this.ondata = t3;
          }
          return t2.prototype.push = function(t3, n2) {
            this.ondata || I(5), this.d && I(4), this.ondata(nn(t3), this.d = n2 || false);
          }, t2;
        })();
        function nn(t2, r2) {
          if (r2) {
            for (var e2 = new n(t2.length), i2 = 0; i2 < t2.length; ++i2) e2[i2] = t2.charCodeAt(i2);
            return e2;
          }
          if (Vt) return Vt.encode(t2);
          var o2 = t2.length, s3 = new n(t2.length + (t2.length >> 1)), a2 = 0, u2 = function(t3) {
            s3[a2++] = t3;
          };
          for (i2 = 0; i2 < o2; ++i2) {
            if (a2 + 5 > s3.length) {
              var h2 = new n(a2 + 8 + (o2 - i2 << 1));
              h2.set(s3), s3 = h2;
            }
            var f2 = t2.charCodeAt(i2);
            f2 < 128 || r2 ? u2(f2) : f2 < 2048 ? (u2(192 | f2 >> 6), u2(128 | 63 & f2)) : f2 > 55295 && f2 < 57344 ? (u2(240 | (f2 = 65536 + (1047552 & f2) | 1023 & t2.charCodeAt(++i2)) >> 18), u2(128 | f2 >> 12 & 63), u2(128 | f2 >> 6 & 63), u2(128 | 63 & f2)) : (u2(224 | f2 >> 12), u2(128 | f2 >> 6 & 63), u2(128 | 63 & f2));
          }
          return D(s3, 0, a2);
        }
        function rn(t2, n2) {
          if (n2) {
            for (var r2 = "", e2 = 0; e2 < t2.length; e2 += 16384) r2 += String.fromCharCode.apply(null, t2.subarray(e2, e2 + 16384));
            return r2;
          }
          if (Wt) return Wt.decode(t2);
          var i2 = $t(t2), o2 = i2.s;
          return (r2 = i2.r).length && I(8), o2;
        }
        _e.EncodeUTF8 = tn, _e.strToU8 = nn, _e.strFromU8 = rn;
        var en = function(t2) {
          return 1 == t2 ? 3 : t2 < 6 ? 2 : 9 == t2 ? 1 : 0;
        }, on = function(t2, n2) {
          return n2 + 30 + ht(t2, n2 + 26) + ht(t2, n2 + 28);
        }, sn = function(t2, n2, r2) {
          var e2 = ht(t2, n2 + 28), i2 = rn(t2.subarray(n2 + 46, n2 + 46 + e2), !(2048 & ht(t2, n2 + 8))), o2 = n2 + 46 + e2, s3 = ft(t2, n2 + 20), a2 = r2 && 4294967295 == s3 ? an(t2, o2) : [s3, ft(t2, n2 + 24), ft(t2, n2 + 42)], u2 = a2[0], h2 = a2[1], f2 = a2[2];
          return [ht(t2, n2 + 10), u2, h2, i2, o2 + ht(t2, n2 + 30) + ht(t2, n2 + 32), f2];
        }, an = function(t2, n2) {
          for (; 1 != ht(t2, n2); n2 += 4 + ht(t2, n2 + 2)) ;
          return [lt(t2, n2 + 12), lt(t2, n2 + 4), lt(t2, n2 + 20)];
        }, un = function(t2) {
          var n2 = 0;
          if (t2) for (var r2 in t2) {
            var e2 = t2[r2].length;
            e2 > 65535 && I(9), n2 += e2 + 4;
          }
          return n2;
        }, hn = function(t2, n2, r2, e2, i2, o2, s3, a2) {
          var u2 = e2.length, h2 = r2.extra, f2 = a2 && a2.length, l2 = un(h2);
          ct(t2, n2, null != s3 ? 33639248 : 67324752), n2 += 4, null != s3 && (t2[n2++] = 20, t2[n2++] = r2.os), t2[n2] = 20, n2 += 2, t2[n2++] = r2.flag << 1 | (o2 < 0 && 8), t2[n2++] = i2 && 8, t2[n2++] = 255 & r2.compression, t2[n2++] = r2.compression >> 8;
          var c2 = new Date(null == r2.mtime ? Date.now() : r2.mtime), p2 = c2.getFullYear() - 1980;
          if ((p2 < 0 || p2 > 119) && I(10), ct(t2, n2, p2 << 25 | c2.getMonth() + 1 << 21 | c2.getDate() << 16 | c2.getHours() << 11 | c2.getMinutes() << 5 | c2.getSeconds() >> 1), n2 += 4, -1 != o2 && (ct(t2, n2, r2.crc), ct(t2, n2 + 4, o2 < 0 ? -o2 - 2 : o2), ct(t2, n2 + 8, r2.size)), ct(t2, n2 + 12, u2), ct(t2, n2 + 14, l2), n2 += 16, null != s3 && (ct(t2, n2, f2), ct(t2, n2 + 6, r2.attrs), ct(t2, n2 + 10, s3), n2 += 14), t2.set(e2, n2), n2 += u2, l2) for (var v2 in h2) {
            var d2 = h2[v2], g2 = d2.length;
            ct(t2, n2, +v2), ct(t2, n2 + 2, g2), t2.set(d2, n2 + 4), n2 += 4 + g2;
          }
          return f2 && (t2.set(a2, n2), n2 += f2), n2;
        }, fn = function(t2, n2, r2, e2, i2) {
          ct(t2, n2, 101010256), ct(t2, n2 + 8, r2), ct(t2, n2 + 10, r2), ct(t2, n2 + 12, e2), ct(t2, n2 + 16, i2);
        }, ln = (function() {
          function t2(t3) {
            this.filename = t3, this.c = Y(), this.size = 0, this.compression = 0;
          }
          return t2.prototype.process = function(t3, n2) {
            this.ondata(null, t3, n2);
          }, t2.prototype.push = function(t3, n2) {
            this.ondata || I(5), this.c.p(t3), this.size += t3.length, n2 && (this.crc = this.c.d()), this.process(t3, n2 || false);
          }, t2;
        })();
        _e.ZipPassThrough = ln;
        var cn = (function() {
          function t2(t3, n2) {
            var r2 = this;
            n2 || (n2 = {}), ln.call(this, t3), this.d = new wt(n2, (function(t4, n3) {
              r2.ondata(null, t4, n3);
            })), this.compression = 8, this.flag = en(n2.level);
          }
          return t2.prototype.process = function(t3, n2) {
            try {
              this.d.push(t3, n2);
            } catch (t4) {
              this.ondata(t4, null, n2);
            }
          }, t2.prototype.push = function(t3, n2) {
            ln.prototype.push.call(this, t3, n2);
          }, t2;
        })();
        _e.ZipDeflate = cn;
        var pn = (function() {
          function t2(t3, n2) {
            var r2 = this;
            n2 || (n2 = {}), ln.call(this, t3), this.d = new xt(n2, (function(t4, n3, e2) {
              r2.ondata(t4, n3, e2);
            })), this.compression = 8, this.flag = en(n2.level), this.terminate = this.d.terminate;
          }
          return t2.prototype.process = function(t3, n2) {
            this.d.push(t3, n2);
          }, t2.prototype.push = function(t3, n2) {
            ln.prototype.push.call(this, t3, n2);
          }, t2;
        })();
        _e.AsyncZipDeflate = pn;
        var vn = (function() {
          function t2(t3) {
            this.ondata = t3, this.u = [], this.d = 1;
          }
          return t2.prototype.add = function(t3) {
            var r2 = this;
            if (this.ondata || I(5), 2 & this.d) this.ondata(I(4 + 8 * (1 & this.d), 0, 1), null, false);
            else {
              var e2 = nn(t3.filename), i2 = e2.length, o2 = t3.comment, s3 = o2 && nn(o2), a2 = i2 != t3.filename.length || s3 && o2.length != s3.length, u2 = i2 + un(t3.extra) + 30;
              i2 > 65535 && this.ondata(I(11, 0, 1), null, false);
              var h2 = new n(u2);
              hn(h2, 0, t3, e2, a2, -1);
              var f2 = [h2], l2 = function() {
                for (var t4 = 0, n2 = f2; t4 < n2.length; t4++) r2.ondata(null, n2[t4], false);
                f2 = [];
              }, c2 = this.d;
              this.d = 0;
              var p2 = this.u.length, v2 = Q(t3, { f: e2, u: a2, o: s3, t: function() {
                t3.terminate && t3.terminate();
              }, r: function() {
                if (l2(), c2) {
                  var t4 = r2.u[p2 + 1];
                  t4 ? t4.r() : r2.d = 1;
                }
                c2 = 1;
              } }), d2 = 0;
              t3.ondata = function(e3, i3, o3) {
                if (e3) r2.ondata(e3, i3, o3), r2.terminate();
                else if (d2 += i3.length, f2.push(i3), o3) {
                  var s4 = new n(16);
                  ct(s4, 0, 134695760), ct(s4, 4, t3.crc), ct(s4, 8, d2), ct(s4, 12, t3.size), f2.push(s4), v2.c = d2, v2.b = u2 + d2 + 16, v2.crc = t3.crc, v2.size = t3.size, c2 && v2.r(), c2 = 1;
                } else c2 && l2();
              }, this.u.push(v2);
            }
          }, t2.prototype.end = function() {
            var t3 = this;
            2 & this.d ? this.ondata(I(4 + 8 * (1 & this.d), 0, 1), null, true) : (this.d ? this.e() : this.u.push({ r: function() {
              1 & t3.d && (t3.u.splice(-1, 1), t3.e());
            }, t: function() {
            } }), this.d = 3);
          }, t2.prototype.e = function() {
            for (var t3 = 0, r2 = 0, e2 = 0, i2 = 0, o2 = this.u; i2 < o2.length; i2++) e2 += 46 + (h2 = o2[i2]).f.length + un(h2.extra) + (h2.o ? h2.o.length : 0);
            for (var s3 = new n(e2 + 22), a2 = 0, u2 = this.u; a2 < u2.length; a2++) {
              var h2;
              hn(s3, t3, h2 = u2[a2], h2.f, h2.u, -h2.c - 2, r2, h2.o), t3 += 46 + h2.f.length + un(h2.extra) + (h2.o ? h2.o.length : 0), r2 += h2.b;
            }
            fn(s3, t3, this.u.length, e2, r2), this.ondata(null, s3, true), this.d = 2;
          }, t2.prototype.terminate = function() {
            for (var t3 = 0, n2 = this.u; t3 < n2.length; t3++) n2[t3].t();
            this.d = 2;
          }, t2;
        })();
        function dn(t2, r2, e2) {
          e2 || (e2 = r2, r2 = {}), "function" != typeof e2 && I(7);
          var i2 = {};
          Rt(t2, "", i2, r2);
          var o2 = Object.keys(i2), s3 = o2.length, a2 = 0, u2 = 0, h2 = s3, f2 = Array(s3), l2 = [], c2 = function() {
            for (var t3 = 0; t3 < l2.length; ++t3) l2[t3]();
          }, p2 = function(t3, n2) {
            xn((function() {
              e2(t3, n2);
            }));
          };
          xn((function() {
            p2 = e2;
          }));
          var v2 = function() {
            var t3 = new n(u2 + 22), r3 = a2, e3 = u2 - a2;
            u2 = 0;
            for (var i3 = 0; i3 < h2; ++i3) {
              var o3 = f2[i3];
              try {
                var s4 = o3.c.length;
                hn(t3, u2, o3, o3.f, o3.u, s4);
                var l3 = 30 + o3.f.length + un(o3.extra), c3 = u2 + l3;
                t3.set(o3.c, c3), hn(t3, a2, o3, o3.f, o3.u, s4, u2, o3.m), a2 += 16 + l3 + (o3.m ? o3.m.length : 0), u2 = c3 + s4;
              } catch (t4) {
                return p2(t4, null);
              }
            }
            fn(t3, a2, f2.length, e3, r3), p2(null, t3);
          };
          s3 || v2();
          for (var d2 = function(t3) {
            var n2 = o2[t3], r3 = i2[n2], e3 = r3[0], h3 = r3[1], d3 = Y(), g3 = e3.length;
            d3.p(e3);
            var y2 = nn(n2), m2 = y2.length, b2 = h3.comment, w2 = b2 && nn(b2), x2 = w2 && w2.length, z2 = un(h3.extra), k2 = 0 == h3.level ? 0 : 8, M2 = function(r4, e4) {
              if (r4) c2(), p2(r4, null);
              else {
                var i3 = e4.length;
                f2[t3] = Q(h3, { size: g3, crc: d3.d(), c: e4, f: y2, m: w2, u: m2 != n2.length || w2 && b2.length != x2, compression: k2 }), a2 += 30 + m2 + z2 + i3, u2 += 76 + 2 * (m2 + z2) + (x2 || 0) + i3, --s3 || v2();
              }
            };
            if (m2 > 65535 && M2(I(11, 0, 1), null), k2) if (g3 < 16e4) try {
              M2(null, kt(e3, h3));
            } catch (t4) {
              M2(t4, null);
            }
            else l2.push(zt(e3, h3, M2));
            else M2(null, e3);
          }, g2 = 0; g2 < h2; ++g2) d2(g2);
          return c2;
        }
        function gn(t2, r2) {
          r2 || (r2 = {});
          var e2 = {}, i2 = [];
          Rt(t2, "", e2, r2);
          var o2 = 0, s3 = 0;
          for (var a2 in e2) {
            var u2 = e2[a2], h2 = u2[0], f2 = u2[1], l2 = 0 == f2.level ? 0 : 8, c2 = (M2 = nn(a2)).length, p2 = f2.comment, v2 = p2 && nn(p2), d2 = v2 && v2.length, g2 = un(f2.extra);
            c2 > 65535 && I(11);
            var y2 = l2 ? kt(h2, f2) : h2, m2 = y2.length, b2 = Y();
            b2.p(h2), i2.push(Q(f2, { size: h2.length, crc: b2.d(), c: y2, f: M2, m: v2, u: c2 != a2.length || v2 && p2.length != d2, o: o2, compression: l2 })), o2 += 30 + c2 + g2 + m2, s3 += 76 + 2 * (c2 + g2) + (d2 || 0) + m2;
          }
          for (var w2 = new n(s3 + 22), x2 = o2, z2 = s3 - o2, k2 = 0; k2 < i2.length; ++k2) {
            var M2;
            hn(w2, (M2 = i2[k2]).o, M2, M2.f, M2.u, M2.c.length);
            var S2 = 30 + M2.f.length + un(M2.extra);
            w2.set(M2.c, M2.o + S2), hn(w2, o2, M2, M2.f, M2.u, M2.c.length, M2.o, M2.m), o2 += 16 + S2 + (M2.m ? M2.m.length : 0);
          }
          return fn(w2, o2, i2.length, z2, x2), w2;
        }
        _e.Zip = vn, _e.zip = dn, _e.zipSync = gn;
        var yn = (function() {
          function t2() {
          }
          return t2.prototype.push = function(t3, n2) {
            this.ondata(null, t3, n2);
          }, t2.compression = 0, t2;
        })();
        _e.UnzipPassThrough = yn;
        var mn = (function() {
          function t2() {
            var t3 = this;
            this.i = new Mt((function(n2, r2) {
              t3.ondata(null, n2, r2);
            }));
          }
          return t2.prototype.push = function(t3, n2) {
            try {
              this.i.push(t3, n2);
            } catch (t4) {
              this.ondata(t4, null, n2);
            }
          }, t2.compression = 8, t2;
        })();
        _e.UnzipInflate = mn;
        var bn = (function() {
          function t2(t3, n2) {
            var r2 = this;
            n2 < 32e4 ? this.i = new Mt((function(t4, n3) {
              r2.ondata(null, t4, n3);
            })) : (this.i = new St((function(t4, n3, e2) {
              r2.ondata(t4, n3, e2);
            })), this.terminate = this.i.terminate);
          }
          return t2.prototype.push = function(t3, n2) {
            this.i.terminate && (t3 = D(t3, 0)), this.i.push(t3, n2);
          }, t2.compression = 8, t2;
        })();
        _e.AsyncUnzipInflate = bn;
        var wn = (function() {
          function t2(t3) {
            this.onfile = t3, this.k = [], this.o = { 0: yn }, this.p = N;
          }
          return t2.prototype.push = function(t3, r2) {
            var e2 = this;
            if (this.onfile || I(5), this.p || I(4), this.c > 0) {
              var i2 = Math.min(this.c, t3.length), o2 = t3.subarray(0, i2);
              if (this.c -= i2, this.d ? this.d.push(o2, !this.c) : this.k[0].push(o2), (t3 = t3.subarray(i2)).length) return this.push(t3, r2);
            } else {
              var s3 = 0, a2 = 0, u2 = void 0, h2 = void 0;
              this.p.length ? t3.length ? ((h2 = new n(this.p.length + t3.length)).set(this.p), h2.set(t3, this.p.length)) : h2 = this.p : h2 = t3;
              for (var f2 = h2.length, l2 = this.c, c2 = l2 && this.d, p2 = function() {
                var t4, n2 = ft(h2, a2);
                if (67324752 == n2) {
                  s3 = 1, u2 = a2, v2.d = null, v2.c = 0;
                  var r3 = ht(h2, a2 + 6), i3 = ht(h2, a2 + 8), o3 = 2048 & r3, c3 = 8 & r3, p3 = ht(h2, a2 + 26), d3 = ht(h2, a2 + 28);
                  if (f2 > a2 + 30 + p3 + d3) {
                    var g2 = [];
                    v2.k.unshift(g2), s3 = 2;
                    var y2, m2 = ft(h2, a2 + 18), b2 = ft(h2, a2 + 22), w2 = rn(h2.subarray(a2 + 30, a2 += 30 + p3), !o3);
                    4294967295 == m2 ? (t4 = c3 ? [-2] : an(h2, a2), m2 = t4[0], b2 = t4[1]) : c3 && (m2 = -1), a2 += d3, v2.c = m2;
                    var x2 = { name: w2, compression: i3, start: function() {
                      if (x2.ondata || I(5), m2) {
                        var t5 = e2.o[i3];
                        t5 || x2.ondata(I(14, "unknown compression type " + i3, 1), null, false), (y2 = m2 < 0 ? new t5(w2) : new t5(w2, m2, b2)).ondata = function(t6, n4, r5) {
                          x2.ondata(t6, n4, r5);
                        };
                        for (var n3 = 0, r4 = g2; n3 < r4.length; n3++) y2.push(r4[n3], false);
                        e2.k[0] == g2 && e2.c ? e2.d = y2 : y2.push(N, true);
                      } else x2.ondata(null, N, true);
                    }, terminate: function() {
                      y2 && y2.terminate && y2.terminate();
                    } };
                    m2 >= 0 && (x2.size = m2, x2.originalSize = b2), v2.onfile(x2);
                  }
                  return "break";
                }
                if (l2) {
                  if (134695760 == n2) return u2 = a2 += 12 + (-2 == l2 && 8), s3 = 3, v2.c = 0, "break";
                  if (33639248 == n2) return u2 = a2 -= 4, s3 = 3, v2.c = 0, "break";
                }
              }, v2 = this; a2 < f2 - 4 && "break" !== p2(); ++a2) ;
              if (this.p = N, l2 < 0) {
                var d2 = h2.subarray(0, s3 ? u2 - 12 - (-2 == l2 && 8) - (134695760 == ft(h2, u2 - 16) && 4) : a2);
                c2 ? c2.push(d2, !!s3) : this.k[+(2 == s3)].push(d2);
              }
              if (2 & s3) return this.push(h2.subarray(a2), r2);
              this.p = h2.subarray(a2);
            }
            r2 && (this.c && I(13), this.p = null);
          }, t2.prototype.register = function(t3) {
            this.o[t3.compression] = t3;
          }, t2;
        })();
        _e.Unzip = wn;
        var xn = "function" == typeof queueMicrotask ? queueMicrotask : "function" == typeof setTimeout ? setTimeout : function(t2) {
          t2();
        };
        function zn(t2, r2, e2) {
          e2 || (e2 = r2, r2 = {}), "function" != typeof e2 && I(7);
          var i2 = [], o2 = function() {
            for (var t3 = 0; t3 < i2.length; ++t3) i2[t3]();
          }, s3 = {}, a2 = function(t3, n2) {
            xn((function() {
              e2(t3, n2);
            }));
          };
          xn((function() {
            a2 = e2;
          }));
          for (var u2 = t2.length - 22; 101010256 != ft(t2, u2); --u2) if (!u2 || t2.length - u2 > 65558) return a2(I(13, 0, 1), null), o2;
          var h2 = ht(t2, u2 + 8);
          if (h2) {
            var f2 = h2, l2 = ft(t2, u2 + 16), c2 = 4294967295 == l2 || 65535 == f2;
            if (c2) {
              var p2 = ft(t2, u2 - 12);
              (c2 = 101075792 == ft(t2, p2)) && (f2 = h2 = ft(t2, p2 + 32), l2 = ft(t2, p2 + 48));
            }
            for (var v2 = r2 && r2.filter, d2 = function(r3) {
              var e3 = sn(t2, l2, c2), u3 = e3[0], f3 = e3[1], p3 = e3[2], d3 = e3[3], g3 = e3[4], y2 = on(t2, e3[5]);
              l2 = g3;
              var m2 = function(t3, n2) {
                t3 ? (o2(), a2(t3, null)) : (n2 && (s3[d3] = n2), --h2 || a2(null, s3));
              };
              if (!v2 || v2({ name: d3, size: f3, originalSize: p3, compression: u3 })) if (u3) if (8 == u3) {
                var b2 = t2.subarray(y2, y2 + f3);
                if (p3 < 524288 || f3 > 0.8 * p3) try {
                  m2(null, Tt(b2, { out: new n(p3) }));
                } catch (t3) {
                  m2(t3, null);
                }
                else i2.push(At(b2, { size: p3 }, m2));
              } else m2(I(14, "unknown compression type " + u3, 1), null);
              else m2(null, D(t2, y2, y2 + f3));
              else m2(null, null);
            }, g2 = 0; g2 < f2; ++g2) d2();
          } else a2(null, {});
          return o2;
        }
        function kn(t2, r2) {
          for (var e2 = {}, i2 = t2.length - 22; 101010256 != ft(t2, i2); --i2) (!i2 || t2.length - i2 > 65558) && I(13);
          var o2 = ht(t2, i2 + 8);
          if (!o2) return {};
          var s3 = ft(t2, i2 + 16), a2 = 4294967295 == s3 || 65535 == o2;
          if (a2) {
            var u2 = ft(t2, i2 - 12);
            (a2 = 101075792 == ft(t2, u2)) && (o2 = ft(t2, u2 + 32), s3 = ft(t2, u2 + 48));
          }
          for (var h2 = r2 && r2.filter, f2 = 0; f2 < o2; ++f2) {
            var l2 = sn(t2, s3, a2), c2 = l2[0], p2 = l2[1], v2 = l2[2], d2 = l2[3], g2 = l2[4], y2 = on(t2, l2[5]);
            s3 = g2, h2 && !h2({ name: d2, size: p2, originalSize: v2, compression: c2 }) || (c2 ? 8 == c2 ? e2[d2] = Tt(t2.subarray(y2, y2 + p2), { out: new n(v2) }) : I(14, "unknown compression type " + c2) : e2[d2] = D(t2, y2, y2 + p2));
          }
          return e2;
        }
        _e.unzip = zn, _e.unzipSync = kn;
        return _e;
      });
    }
  });

  // src/fonts.js
  var require_fonts = __commonJS({
    "src/fonts.js"(exports, module) {
      var { disk, path, nativeRequire } = require_bridge();
      function reader(fd) {
        return (offset, length) => {
          const b = new Uint8Array(length);
          const n = disk.readSync(fd, b, 0, length, offset);
          if (n < length) throw Error("Schriftdatei zu kurz.");
          return new DataView(b.buffer);
        };
      }
      function utf16(view, off, len) {
        let s2 = "";
        for (let i = 0; i + 1 < len; i += 2) s2 += String.fromCharCode(view.getUint16(off + i));
        return s2;
      }
      function latin(view, off, len) {
        let s2 = "";
        for (let i = 0; i < len; i++) s2 += String.fromCharCode(view.getUint8(off + i));
        return s2;
      }
      function face(read, base) {
        const head = read(base, 12), count = head.getUint16(4), dir = read(base + 12, 16 * count), tables = {};
        for (let i = 0; i < count; i++) {
          const tag = latin(dir, 16 * i, 4);
          tables[tag] = { offset: dir.getUint32(16 * i + 8), length: dir.getUint32(16 * i + 12) };
        }
        if (!tables.name) return null;
        const t = tables.name, view = read(t.offset, Math.min(t.length, 65535));
        const n = view.getUint16(2), store2 = view.getUint16(4), names = {}, rank = {};
        for (let i = 0; i < n; i++) {
          const r = 6 + 12 * i;
          if (r + 12 > view.byteLength) break;
          const platform = view.getUint16(r), lang = view.getUint16(r + 4), id = view.getUint16(r + 6), len = view.getUint16(r + 8), off = store2 + view.getUint16(r + 10);
          if (![1, 2, 4, 6, 16, 17].includes(id) || off + len > view.byteLength) continue;
          const score = platform === 3 ? lang === 1033 ? 3 : 2 : platform === 1 && lang === 0 ? 1 : 0;
          if (!score || (rank[id] || 0) >= score) continue;
          rank[id] = score;
          names[id] = platform === 3 ? utf16(view, off, len) : latin(view, off, len);
        }
        let weight = 400, italic = /italic|oblique|kursiv/i.test(names[17] || names[2] || "");
        if (tables["OS/2"] && tables["OS/2"].length >= 64) {
          const os2 = read(tables["OS/2"].offset, 64);
          weight = os2.getUint16(4) || 400;
          italic = italic || (os2.getUint16(62) & 1) === 1;
        }
        const family = (names[16] || names[1] || "").trim();
        return family && !family.startsWith(".") ? { family, weight: Math.min(900, Math.max(100, weight)), italic, ps: names[6] || "" } : null;
      }
      function scan(file) {
        const fd = disk.openSync(file, "r");
        try {
          const read = reader(fd), head = read(0, 12), out = [];
          if (latin(head, 0, 4) === "ttcf") {
            const fonts = Math.min(head.getUint32(8), 64), offsets = read(12, 4 * fonts);
            for (let i = 0; i < fonts; i++) {
              const f = face(read, offsets.getUint32(4 * i));
              if (f) out.push(f);
            }
          } else {
            const f = face(read, 0);
            if (f) out.push(f);
          }
          return out;
        } finally {
          disk.closeSync(fd);
        }
      }
      var cache = null;
      function installedFonts() {
        if (cache) return cache;
        cache = /* @__PURE__ */ new Map();
        let env = {};
        try {
          env = nativeRequire("process").env || {};
        } catch (e) {
          env = typeof process !== "undefined" && process.env || {};
        }
        const dirs = [path.join(env.WINDIR || "C:\\Windows", "Fonts")];
        if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, "Microsoft", "Windows", "Fonts"));
        for (const dir of dirs) {
          let files = [];
          try {
            files = disk.readdirSync(dir);
          } catch (e) {
            continue;
          }
          for (const name of files) {
            if (!/\.(ttf|otf|ttc)$/i.test(name)) continue;
            let faces = [];
            try {
              faces = scan(path.join(dir, name));
            } catch (e) {
              continue;
            }
            for (const f of faces) {
              if (!cache.has(f.family)) cache.set(f.family, []);
              cache.get(f.family).push(f);
            }
          }
        }
        return cache;
      }
      function families() {
        return [...installedFonts().keys()].sort((a, b) => a.localeCompare(b, "de"));
      }
      function closestFace(family, weight, italic) {
        const list = installedFonts().get(family);
        if (!list || !list.length) return null;
        return list.slice().sort((a, b) => (a.italic !== !!italic) - (b.italic !== !!italic) || Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0];
      }
      module.exports = { installedFonts, families, closestFace, scan };
    }
  });

  // src/native-text.js
  var require_native_text = __commonJS({
    "src/native-text.js"(exports, module) {
      var { unzipSync, zipSync, gunzipSync, gzipSync } = require_fflate();
      var { nativeRequire, disk, path } = require_bridge();
      var { textBox, weightOf } = require_artwork();
      var Buffer2 = nativeRequire("buffer").Buffer;
      var crypto = nativeRequire("crypto");
      function nativeTextBitmap(layer, render2, ...args) {
        if (layer !== "hook" && layer !== "brand") return render2(...args);
        const style = args[0];
        const box = textBox(style);
        let fallback = null;
        try {
          fallback = render2(...args);
        } catch (e) {
          fallback = null;
        }
        return { ...box, textStyle: { ...style, size: box.px }, fallbackBytes: fallback && fallback.w === box.w && fallback.h === box.h ? fallback.bytes : null };
      }
      function color2(hex) {
        return parseInt(hex.slice(1), 16);
      }
      function nativeValues(style) {
        const fonts = { "TRIPPY Standard": "Roboto-Bold", "Arial Black": "Arial-Black", "The Bold Font": "THEBOLDFONT-FREEVERSION" };
        const shadow = style.shadow, weight = weightOf(style);
        let face = null;
        try {
          face = require_fonts().closestFace(style.font, weight, style.italic);
        } catch (e) {
          face = null;
        }
        const real = face && Math.abs(face.weight - weight) <= 100 && face.ps;
        return {
          sheet: {
            // Premiere trennt Zeilen in Textebenen mit \r.
            mText: (style.upper ? style.text.toUpperCase() : style.text).replace(/\r?\n/g, "\r"),
            mFontName: real ? face.ps : fonts[style.font] || style.font,
            mFontSize: style.size,
            mFauxBold: !real && weight >= 700,
            mFauxItalic: !!style.italic && !(real && face.italic),
            mFillColor: color2(style.ink),
            mStrokeVisible: style.stroke > 0,
            mStrokeColor: color2(style.outline),
            mStrokeWidth: style.stroke,
            mTracking: Math.round(1e3 * style.spacing / style.size)
          },
          paragraph: {
            mShadowVisible: !!shadow,
            mShadowColor: shadow ? color2(shadow.color) : 0,
            mShadowOpacity: shadow ? 100 * shadow.opacity : 0,
            mShadowBlur: (shadow == null ? void 0 : shadow.blur) || 0,
            mShadowOffset: shadow ? Math.hypot(shadow.x, shadow.y) : 0,
            mShadowAngle: shadow ? (180 * Math.atan2(shadow.y, shadow.x) / Math.PI + 90) % 360 : 135,
            mBackFillVisible: !!style.plate,
            mBackFillColor: style.plate ? color2(style.plate) : 0,
            mBackFillOpacity: 100,
            mBackFillSize: style.size * 0.18,
            mBackFillRoundness: style.radius
          }
        };
      }
      function uuid() {
        return crypto.randomUUID ? crypto.randomUUID() : [4, 2, 2, 2, 6].map((n) => crypto.randomBytes(n).toString("hex")).join("-");
      }
      function writeTitle(template, filename, style, W, H) {
        const files = unzipSync(new Uint8Array(disk.readFileSync(template)));
        const definition = JSON.parse(Buffer2.from(files["definition.json"]).toString());
        if (definition.authorApp !== "ppro") throw Error("Basic Title ist keine Premiere-Textvorlage.");
        const text = nativeValues(style), name = path.basename(filename, ".mogrt");
        definition.capsuleID = uuid();
        definition.capsuleName = name;
        for (const entry of definition.capsuleNameLocalized.strDB) entry.str = name;
        for (const control of definition.clientControls.filter((c) => c.type === 6))
          for (const entry of control.value.strDB) entry.str = text.sheet.mText;
        for (const locale of Object.keys(definition.usedFontsLocalized)) definition.usedFontsLocalized[locale] = [text.sheet.mFontName];
        files["definition.json"] = Buffer2.from(JSON.stringify(definition));
        const archive = unzipSync(files["project.prgraphic"]);
        const project = Object.keys(archive).find((n) => n.endsWith(".prproj"));
        let xml = Buffer2.from(gunzipSync(archive[project])).toString();
        const pattern = /(<StartKeyframeValue Encoding="base64" BinaryHash=")([^"]+)(">)([^<]+)(<\/StartKeyframeValue>)/;
        if (!pattern.test(xml)) throw Error("Format der Premiere-Textvorlage wird nicht unterst\xFCtzt.");
        xml = xml.replace(pattern, (_, start, hash, end, b64, close) => {
          const original = Buffer2.from(b64, "base64"), doc = JSON.parse(original.subarray(8).toString("utf16le"));
          const paragraph = doc.mTextParam, sheet = paragraph.mStyleSheet;
          for (const [key, value] of Object.entries(text.sheet)) {
            if (key === "mText") sheet.mText = value;
            else sheet[key] = { mParamValues: [[0, value]] };
          }
          Object.assign(paragraph, text.paragraph);
          const data = Buffer2.from(JSON.stringify(doc), "utf16le"), header = Buffer2.alloc(8);
          header.writeUInt32LE(data.length);
          const bytes = Buffer2.concat([header, data]);
          return start + uuid().slice(0, -8) + (bytes.length + 12).toString(16).padStart(8, "0") + end + bytes.toString("base64") + close;
        }).replace(/<FrameRect>0,0,1920,1080<\/FrameRect>/g, "<FrameRect>0,0," + W + "," + H + "</FrameRect>").replace("0.5,0.52731481194496155", "0.5," + (0.5 + 0.3 * style.size / H));
        archive[project] = gzipSync(Buffer2.from(xml));
        const personalized = zipSync(archive);
        for (const file of Object.keys(files)) if (file.endsWith(".prgraphic")) files[file] = personalized;
        disk.writeFileSync(filename, zipSync(files, { level: 0 }));
      }
      module.exports = { writeTitle, nativeTextBitmap, nativeValues };
    }
  });

  // src/studio-paths.js
  var require_studio_paths = __commonJS({
    "src/studio-paths.js"(exports, module) {
      var { nativeRequire, path } = require_bridge();
      function desktop() {
        const cep = window.__adobe_cep__;
        if (cep && cep.getSystemPath) {
          try {
            const raw = cep.getSystemPath("desktop");
            const dir = /^file:/i.test(raw) ? decodeURIComponent(raw.replace(/^file:\/\/\/?/i, "")) : raw;
            if (dir && path.isAbsolute(dir)) return dir;
          } catch (_) {
          }
        }
        return path.join(nativeRequire("os").homedir(), "Desktop");
      }
      function studio(...parts) {
        return path.join(desktop(), "TRIPPY STUDIO - Lokale Daten", "01 Studio", ...parts);
      }
      function library2(name, key) {
        const saved = localStorage.getItem(key);
        const target = studio(name);
        if (!saved) return target;
        const normalize = (s2) => s2.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
        if (normalize(saved) !== normalize(path.join(path.dirname(studio()), name))) return saved;
        localStorage.setItem(key, target);
        return target;
      }
      function media(project) {
        const id = String(project.id);
        let hash = 2166136261;
        for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
        return studio("Short-Medien", "Projekt-" + (hash >>> 0).toString(16));
      }
      module.exports = { studio, library: library2, media };
    }
  });

  // src/cleanup.js
  var require_cleanup = __commonJS({
    "src/cleanup.js"(exports, module) {
      var KEEP = 3;
      var STAMP = /^([0-9a-z]{6,10})_(.+\.tga)$/;
      var HOOK = /^Hook_([0-9a-z]{6,10})\.tga$/;
      var plausible = (t) => t >= 15778368e5 && t < 41024448e5;
      function versionOf(name) {
        let m = HOOK.exec(name);
        if (m) {
          const t = parseInt(m[1], 36);
          return plausible(t) ? { group: "Hook.tga", stamp: t } : null;
        }
        m = STAMP.exec(name);
        if (m) {
          const t = parseInt(m[1], 36);
          return plausible(t) ? { group: m[2], stamp: t } : null;
        }
        return null;
      }
      var norm = (p) => String(p).replace(/\//g, "\\").toLowerCase();
      function canonical(disk, path, p) {
        const resolved = path && typeof path.resolve === "function" ? path.resolve(String(p)) : String(p);
        if (disk && typeof disk.realpathSync === "function") {
          try {
            const real = disk.realpathSync.native ? disk.realpathSync.native(resolved) : disk.realpathSync(resolved);
            return norm(real);
          } catch (e) {
          }
        }
        return norm(resolved);
      }
      function prune(disk, path, dir, { keep = KEEP, protect = [] } = {}) {
        const result = { files: 0, bytes: 0, failed: 0 };
        const used = /* @__PURE__ */ new Set();
        for (const p of protect) {
          if (!p || typeof p !== "string") continue;
          used.add(norm(p));
          used.add(canonical(disk, path, p));
        }
        let names;
        try {
          names = disk.readdirSync(dir);
        } catch (e) {
          return result;
        }
        const groups = /* @__PURE__ */ new Map();
        for (const n of names) {
          const v = versionOf(n);
          if (!v) continue;
          if (!groups.has(v.group)) groups.set(v.group, []);
          groups.get(v.group).push({ name: n, stamp: v.stamp });
        }
        for (const list of groups.values()) {
          list.sort((a, b) => b.stamp - a.stamp);
          for (const v of list.slice(keep)) {
            const file = path.join(dir, v.name);
            if (used.has(norm(file)) || used.has(canonical(disk, path, file))) continue;
            try {
              const st = disk.statSync(file);
              if (!st.isFile()) continue;
              disk.unlinkSync(file);
              result.files++;
              result.bytes += st.size;
            } catch (e) {
              result.failed++;
            }
          }
        }
        return result;
      }
      function pruneSafe(disk, path, dir, protect) {
        try {
          return prune(disk, path, dir, { protect });
        } catch (e) {
          return { files: 0, bytes: 0, failed: 0 };
        }
      }
      function cleanTree(disk, path, root, { keep = KEEP, protect = [] } = {}) {
        const total = { files: 0, bytes: 0, failed: 0 };
        let names;
        try {
          names = disk.readdirSync(root);
        } catch (e) {
          return total;
        }
        for (const n of names) {
          const dir = path.join(root, n);
          try {
            if (!disk.statSync(dir).isDirectory()) continue;
          } catch (e) {
            continue;
          }
          const r = prune(disk, path, dir, { keep, protect });
          total.files += r.files;
          total.bytes += r.bytes;
          total.failed += r.failed;
        }
        return total;
      }
      function size(bytes) {
        const gb = bytes / 1024 / 1024 / 1024;
        return (gb >= 1 ? gb.toFixed(1) + " GB" : (bytes / 1024 / 1024).toFixed(1) + " MB").replace(".", ",");
      }
      function summary(r) {
        const failed = r.failed ? " " + r.failed + (r.failed === 1 ? " Datei" : " Dateien") + " lie\xDF sich nicht l\xF6schen (in Benutzung?)." : "";
        if (!r.files) return "Nichts aufzur\xE4umen: Je Ebene liegen h\xF6chstens " + KEEP + " Bildfassungen im Medienordner." + failed;
        return (r.files === 1 ? "1 alte Bildfassung gel\xF6scht" : r.files + " alte Bildfassungen gel\xF6scht") + " (" + size(r.bytes) + " frei). Je Ebene bleiben die letzten " + KEEP + " Fassungen und alles, was das ge\xF6ffnete Projekt benutzt." + failed;
      }
      module.exports = { KEEP, versionOf, prune, pruneSafe, cleanTree, summary };
    }
  });

  // src/update.js
  var require_update = __commonJS({
    "src/update.js"(exports, module) {
      var { call: call2, disk, path } = require_bridge();
      var { pack, unpack, fields, neutralLumetri } = require_model();
      var { artworkCache, plan, hookSrt, videoTracks } = require_timeline();
      var sequenceKey = (p) => "trippy.short." + p.id + "." + p.seqId;
      function parseJson(raw, fallback) {
        if (!raw) return fallback;
        try {
          const parsed = JSON.parse(raw);
          return parsed && typeof parsed === "object" ? parsed : fallback;
        } catch (_) {
          return fallback;
        }
      }
      function remember(projectId, seqId, dir) {
        localStorage.setItem(sequenceKey({ id: projectId, seqId }), dir);
      }
      async function context(expected) {
        var _a;
        const p = await call2("project");
        if (expected && (p.id !== expected.id || p.seqId !== expected.seqId))
          throw Error("Der aktive Short hat gewechselt. Zum Bearbeiten den gew\xFCnschten Short \xF6ffnen und seine Werte laden.");
        if (!p.seqId) throw Error("Zuerst die erzeugte Short-Timeline \xF6ffnen.");
        const hook = parseJson(localStorage.getItem("trippy.cep.hook." + p.id + "." + p.seqId), null);
        let dir = localStorage.getItem(sequenceKey(p)) || hook && path.dirname(hook.path);
        if (!dir) {
          if (!p.seqName.startsWith("SHORT_")) throw Error("Bitte die erzeugte SHORT_-Timeline \xF6ffnen.");
          const legacy2 = path.join(p.projectPath ? path.dirname(p.projectPath) : p.documents, "TRIPPY STUDIO Medien");
          const chosen2 = localStorage.getItem("trippy.assets.token");
          const roots = chosen2 ? [chosen2] : [require_studio_paths().media(p), legacy2];
          for (const root of roots) {
            const dirs = disk.existsSync(root) ? disk.readdirSync(root).filter((n) => n.startsWith(p.seqName + "_") && disk.existsSync(path.join(root, n, "Einstellungen.json"))).map((n) => ({ n, t: disk.statSync(path.join(root, n, "Einstellungen.json")).mtimeMs })).sort((a, b) => b.t - a.t).map((d) => d.n) : [];
            if (dirs.length) {
              dir = path.join(root, dirs[0]);
              break;
            }
          }
          if (!dir) throw Error("Medienordner dieses Shorts nicht gefunden. Unter Ausgabe den urspr\xFCnglichen Medienordner w\xE4hlen.");
        }
        const settingsPath = path.join(dir, "Einstellungen.json");
        if (!disk.existsSync(settingsPath)) throw Error("Einstellungen.json dieses Shorts fehlt im Medienordner.");
        let saved;
        try {
          saved = disk.readFileSync(settingsPath, "utf8");
        } catch (_) {
          throw Error("Einstellungen.json dieses Shorts ist nicht lesbar.");
        }
        const old = unpack(saved);
        const known = parseJson(saved, {}).settings || {};
        if (!("outro" in known)) old.outro = false;
        if (!("anim" in known)) old.anim = "Aus";
        if (!("outroAnim" in known)) old.outroAnim = "Aus";
        const xmlName = disk.readdirSync(dir).find((n) => /^SHORT_.*\.xml$/i.test(n)) || "Timeline.xml";
        const xmlPath = path.join(dir, xmlName);
        if (!disk.existsSync(xmlPath)) throw Error("Vorlage (" + xmlName + ") dieses Shorts fehlt im Medienordner.");
        const xml = new DOMParser().parseFromString(disk.readFileSync(xmlPath, "utf8"), "application/xml");
        if (xml.querySelector("parsererror")) throw Error("Vorlage (" + xmlName + ") dieses Shorts ist besch\xE4digt (XML-Fehler).");
        if (!localStorage.getItem(sequenceKey(p))) {
          if (((_a = xml.querySelector("sequence > name")) == null ? void 0 : _a.textContent) !== p.seqName) throw Error("Sequenzname und gespeicherter Short stimmen nicht \xFCberein.");
          remember(p.id, p.seqId, dir);
        }
        const files = new Map(Array.from(xml.querySelectorAll("file")).filter((f) => f.querySelector("pathurl")).map((f) => [f.id || f.getAttribute("id"), f]));
        function clip(id) {
          const l = xml.querySelector('clipitem[id="' + id + '"]');
          if (!l) return null;
          const f = files.get(l.querySelector("file").getAttribute("id"));
          const val = (k) => {
            var _a2;
            return (_a2 = f.querySelector(k)) == null ? void 0 : _a2.textContent;
          };
          const fps = Number(val("rate > timebase")) * (val("rate > ntsc") === "TRUE" ? 1e3 / 1001 : 1);
          const raw = decodeURIComponent(val("pathurl"));
          const media = raw.startsWith("sequence:") ? raw : (raw.startsWith("file://localhost/") ? raw.slice(17) : raw.replace(/^file:/, "")).replace(/\//g, "\\");
          return {
            path: media,
            name: val("name"),
            w: Number(val("width")),
            h: Number(val("height")),
            fps,
            start: Number(l.querySelector("in").textContent) / fps,
            end: Number(l.querySelector("out").textContent) / fps,
            channels: Number(val("channelcount")) || 0
          };
        }
        const itemName = (id) => {
          var _a2;
          return ((_a2 = xml.querySelector('clipitem[id="' + id + '"] > name')) == null ? void 0 : _a2.textContent) || "";
        };
        const legacyCam = itemName("v2") === "Gameplay";
        const legacyItems = legacyCam || itemName("v3") === "Gameplay";
        const idsFile = path.join(dir, "Textebenen.json");
        const textItems = disk.existsSync(idsFile) ? parseJson(disk.readFileSync(idsFile, "utf8"), {}) : {};
        const named = (id, re) => {
          const v = clip(id);
          return !!v && re.test(String(v.name || "") + " " + path.basename(String(v.path || "")));
        };
        const legacy = legacyItems && (clip("v5") ? !named("v5", /hook/i) : named("v4", /hook/i));
        const opts = { legacyTitles: legacy, legacyCam, legacyItems };
        const T = videoTracks(opts);
        if (!clip("v" + (T.game + 1))) throw Error("Die gespeicherte Vorlage enth\xE4lt keine Gameplay-Spur.");
        const images = parseJson(localStorage.getItem(sequenceKey(p) + ".images"), {});
        return { p, dir, old, clip, hook, textItems, images, legacy, legacyCam, legacyItems, opts, T };
      }
      var bitmap = artworkCache();
      function extraAudio(source, a2) {
        return a2 && a2.path.toLowerCase() !== source.path.toLowerCase() ? a2 : null;
      }
      function activePlan(settings, c) {
        const source = c.clip("v" + (c.T.game + 1)), cam2 = settings.camSource === "Separater Clip" ? c.clip("v" + (c.T.face + 1)) : null;
        const { nativeTextBitmap } = require_native_text();
        return plan(settings, source, cam2, extraAudio(source, c.clip("a2")), (layer, render2, ...args) => {
          var _a;
          const index = layer === "hook" ? c.T.hook : layer === "brand" ? c.T.brand : null;
          if (index !== null && !c.images[index] && /\.mogrt$/i.test(((_a = c.clip("v" + (index + 1))) == null ? void 0 : _a.path) || "")) return nativeTextBitmap(layer, render2, ...args);
          return bitmap(layer, render2, ...args);
        }, c.opts);
      }
      var equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      function animEdit(edit, a, b) {
        if (!a.anim && !b.anim) return;
        delete edit.position;
        delete edit.scale;
        delete edit.scaleY;
        delete edit.heightScale;
        delete edit.widthScale;
        delete edit.opacity;
        const base = (l) => ({ anim: l.anim || null, pos: l.motion.position, scale: l.motion.scale, opacity: l.opacity });
        if (!equal(base(a), base(b))) {
          edit.animBase = base(b);
          edit.animOld = base(a);
        }
      }
      async function apply(settings, target) {
        var _a, _b;
        const c = await context(target), old = c.old;
        let outroNote = "";
        if (old.outro !== settings.outro) {
          settings = { ...settings, outro: old.outro };
          outroNote = " Outro an/aus gilt erst beim n\xE4chsten Erstellen.";
        }
        const structural = ["itemOn", "width", "aspect", "fps", "audio", "shortForm", "cam", "camSource", "title", "brand", "brandType", "logo"];
        const blocked = structural.filter((k) => old[k] !== settings[k]);
        if (old.bg !== settings.bg) blocked.push("bg");
        if (Boolean(old.border) !== Boolean(settings.border)) blocked.push("border");
        if (blocked.length) throw Error("F\xFCr \xC4nderungen am Spuraufbau oder Format bitte neu erstellen. Betroffen: " + fields.filter((f) => blocked.includes(f[0])).map((f) => f[1]).join(", ") + ". Einzelne Regler nach \u201EWerte aus Short laden\u201C \xE4ndern.");
        const before = activePlan(old, c), after = activePlan(settings, c), edits = [], graphics = [];
        const oldPaths = parseJson(localStorage.getItem(sequenceKey(c.p) + ".graphics"), {});
        let hostResult;
        const swapNotes = [];
        for (let i = 0; i < after.tracks.length; i++) {
          const a = before.tracks[i], b = after.tracks[i];
          if (!b) continue;
          const source = c.clip("v" + (i + 1));
          if (!source) throw Error("Vorlage f\xFCr Spur V" + (i + 1) + " fehlt.");
          if (/\.mogrt$/i.test(source.path) && !c.images[i]) {
            const { nativeValues } = require_native_text();
            const oldText = nativeValues(before.assets.find((x) => x.c === a.c).textStyle);
            const newText = nativeValues(after.assets.find((x) => x.c === b.c).textStyle);
            const change = {};
            for (const group of ["sheet", "paragraph"]) {
              const diff = Object.fromEntries(Object.entries(newText[group]).filter(([k, v]) => v !== oldText[group][k]));
              if (Object.keys(diff).length) change[group] = diff;
            }
            const edit2 = { index: i, nativeId: c.textItems[i], optional: {} };
            if (!equal(a.motion.position, b.motion.position)) edit2.position = b.motion.position;
            if (a.motion.scale !== b.motion.scale) edit2.scale = edit2.heightScale = b.motion.scale;
            if (a.frames !== b.frames) edit2.duration = b.frames / after.fps;
            if (a.opacity !== b.opacity) edit2.opacity = b.opacity;
            animEdit(edit2, a, b);
            if (Object.keys(change).length) {
              const images = { ...c.images, [i]: true }, plain = activePlan(settings, { ...c, images }), l = plain.tracks[i];
              const asset = plain.assets.find((x) => x.c === l.c);
              const file = path.join(c.dir, Date.now().toString(36) + "_" + asset.c.name);
              disk.writeFileSync(file, asset.bytes);
              const r = await call2(
                "toImage",
                c.p.id,
                c.p.seqId,
                i,
                c.textItems[i] || null,
                file,
                l.frames,
                after.fps,
                { pos: l.motion.position, scale: l.motion.scale, opacity: l.opacity, anim: l.anim || null }
              );
              c.images[i] = file;
              oldPaths[i] = file;
              localStorage.setItem(sequenceKey(c.p) + ".images", JSON.stringify(c.images));
              localStorage.setItem(sequenceKey(c.p) + ".graphics", JSON.stringify(oldPaths));
              if (i === c.T.hook) localStorage.setItem("trippy.cep.hook." + c.p.id + "." + c.p.seqId, JSON.stringify({ path: file, width: after.g.W }));
              swapNotes.push("V" + (i + 1) + ": Premiere-Textebene durch Bild ersetzt, Schrift und Stil sind jetzt im Panel \xE4nderbar." + ((r == null ? void 0 : r.note) ? " " + r.note : ""));
              continue;
            }
            if (Object.keys(edit2).length > 3) {
              if (!edit2.nativeId) throw Error("Kennung der Premiere-Textebene fehlt. Text direkt in Premiere bearbeiten.");
              edits.push(edit2);
            }
            continue;
          }
          const expected = (i === c.T.hook && c.hook ? c.hook.path : oldPaths[i]) || source.path;
          const edit = { index: i, path: expected, optional: {} };
          for (const k of ["position", "scale", "scaleY", "rect"]) {
            edit[k] = (_a = b.motion[k]) != null ? _a : null;
            edit.optional[k] = equal(a.motion[k], b.motion[k]);
          }
          if ("scale" in edit || "scaleY" in edit) {
            edit.widthScale = b.motion.scale;
            edit.heightScale = b.motion.scaleY || b.motion.scale;
            edit.free = !!b.motion.scaleY;
          }
          edit.opacity = b.opacity;
          edit.optional.opacity = a.opacity === b.opacity;
          if (b.lumetri || (a == null ? void 0 : a.lumetri)) {
            edit.lumetri = b.lumetri || neutralLumetri;
            edit.optional.lumetri = equal((a == null ? void 0 : a.lumetri) || null, b.lumetri || null);
          }
          if (i === 0 && settings.bg === "Gameplay Blur") {
            edit.blur = after.blur;
            edit.optional.blur = before.blur === after.blur;
          }
          if (i === 0 && settings.bg === "Gameplay Blur" && (settings.bgTintAmount || old.bgTintAmount))
            edit.tint = { color: settings.bgTint, amount: settings.bgTintAmount };
          if (a.frames !== b.frames) edit.duration = b.frames / after.fps;
          if (b.at) {
            edit.at = b.at;
            edit.frames = b.frames;
            edit.fps = after.fps;
            delete edit.duration;
          }
          animEdit(edit, a, b);
          const left = before.assets.find((x) => x.c === a.c), right = after.assets.find((x) => x.c === b.c);
          if (right && left && left.bytes !== right.bytes && (left.bytes.length !== right.bytes.length || !left.bytes.every((v, n) => v === right.bytes[n]))) {
            const filename = path.join(c.dir, Date.now().toString(36) + "_" + right.c.name);
            graphics.push({ filename, bytes: right.bytes });
            edit.replace = filename;
          }
          edits.push(edit);
        }
        if (edits.length) {
          const written = [];
          try {
            for (const g of graphics) {
              disk.writeFileSync(g.filename, g.bytes);
              written.push(g.filename);
            }
            hostResult = await call2("apply", c.p.id, c.p.seqId, after.g.W, after.g.H, edits);
          } catch (err) {
            for (const f of written) {
              try {
                disk.unlinkSync(f);
              } catch (_) {
              }
            }
            throw err;
          }
          for (const e of edits) if (e.replace) {
            oldPaths[e.index] = e.replace;
            if (e.index === c.T.hook) localStorage.setItem("trippy.cep.hook." + c.p.id + "." + c.p.seqId, JSON.stringify({ path: e.replace, width: after.g.W }));
          }
          localStorage.setItem(sequenceKey(c.p) + ".graphics", JSON.stringify(oldPaths));
          const H = c.T.hook;
          if (after.tracks[H] && (old.text !== settings.text || ((_b = before.tracks[H]) == null ? void 0 : _b.frames) !== after.tracks[H].frames)) disk.writeFileSync(path.join(c.dir, "Hook.srt"), hookSrt(settings.text, after.tracks[H].frames, after.fps));
        }
        if (!equal(old, settings)) {
          const file = path.join(c.dir, "Einstellungen.json"), tmp = file + "." + Date.now() + ".tmp";
          disk.writeFileSync(tmp, pack(settings));
          disk.renameSync(tmp, file);
        }
        const hookNow = parseJson(localStorage.getItem("trippy.cep.hook." + c.p.id + "." + c.p.seqId), null);
        require_cleanup().pruneSafe(disk, path, c.dir, [...Object.values(oldPaths), ...Object.values(c.images), c.hook && c.hook.path, hookNow && hookNow.path]);
        return "Einstellungen in " + c.p.seqName + " \xFCbernommen." + (swapNotes.length ? " " + swapNotes.join(" ") : "") + ((hostResult == null ? void 0 : hostResult.note) ? " " + hostResult.note : "") + outroNote;
      }
      module.exports = { apply, context, remember };
    }
  });

  // src/folder-picker.js
  var require_folder_picker = __commonJS({
    "src/folder-picker.js"(exports, module) {
      var { path } = require_bridge();
      function pickFolder(title, initial, normalize = false) {
        const chooser = typeof window !== "undefined" && window.cep && window.cep.fs;
        if (!chooser || typeof chooser.showOpenDialog !== "function") {
          throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verf\xFCgbar.");
        }
        const choice = chooser.showOpenDialog(false, true, title, initial, []);
        if (choice.err) throw Error("CEP-Ordnerdialog meldet Fehler " + choice.err);
        const picked = choice.data && choice.data[0];
        if (!picked) return null;
        return normalize ? path.normalize(picked) : picked;
      }
      module.exports = { pickFolder };
    }
  });

  // src/core/store.js
  var require_store = __commonJS({
    "src/core/store.js"(exports, module) {
      var { validate, pack, unpack, preset, styleKeys, migrate } = require_model();
      var key = "trippy.library.v1";
      var empty = () => ({ version: 1, last: preset(), entries: [], profiles: [] });
      function repair(s2, changed) {
        try {
          return validate(s2);
        } catch (e) {
        }
        if (!s2 || typeof s2 !== "object") return null;
        changed.n++;
        try {
          s2 = migrate(s2);
        } catch (e) {
        }
        let clean;
        try {
          clean = preset(s2.layout);
        } catch (e) {
          clean = preset();
        }
        for (const k of Object.keys(s2)) {
          if (!(k in clean) || k === "layout") continue;
          try {
            clean = validate({ ...clean, [k]: s2[k] });
          } catch (e) {
          }
        }
        try {
          return validate(clean);
        } catch (e) {
          return validate(preset());
        }
      }
      var pendingMirrors = /* @__PURE__ */ new Map();
      var mirrorTimers = /* @__PURE__ */ new Map();
      var pagehideBound = false;
      function presetFile(name = "Bibliothek.json") {
        var _a;
        if (typeof window === "undefined" || ((_a = window.location) == null ? void 0 : _a.protocol) !== "file:" || !window.__adobe_cep__ || !window.cep_node) return;
        const { disk, path } = require_bridge();
        const dir = require_studio_paths().studio("Presets");
        if (!path.isAbsolute(dir)) return;
        return { disk, dir, file: path.join(dir, name) };
      }
      function flushOne(name) {
        const entry = pendingMirrors.get(name);
        if (!entry) return;
        const { disk, dir, file, raw } = entry;
        try {
          disk.mkdirSync(dir, { recursive: true });
          disk.writeFileSync(file + ".tmp", raw, "utf8");
          disk.renameSync(file + ".tmp", file);
          pendingMirrors.delete(name);
        } catch (e) {
          console.warn("Preset-Sicherung fehlgeschlagen (" + name + ")", e);
        }
      }
      function flushAll() {
        for (const name of Array.from(pendingMirrors.keys())) flushOne(name);
      }
      function ensurePagehide() {
        if (!pagehideBound && typeof window !== "undefined") {
          pagehideBound = true;
          window.addEventListener("pagehide", flushAll);
        }
      }
      function scheduleMirror(name, target, raw) {
        ensurePagehide();
        pendingMirrors.set(name, { ...target, raw });
        clearTimeout(mirrorTimers.get(name));
        mirrorTimers.set(name, setTimeout(() => flushOne(name), 450));
      }
      function readMirror(storageKey, fileName, storage2 = globalThis.localStorage) {
        let raw = storage2 ? storage2.getItem(storageKey) : null;
        const target = presetFile(fileName);
        if (target) {
          ensurePagehide();
          if (!raw && target.disk.existsSync(target.file)) {
            try {
              raw = target.disk.readFileSync(target.file, "utf8");
              if (raw && storage2) storage2.setItem(storageKey, raw);
            } catch (e) {
            }
          } else if (raw && !target.disk.existsSync(target.file)) {
            pendingMirrors.set(fileName, { ...target, raw });
            flushOne(fileName);
          }
        }
        return raw;
      }
      function writeMirror(storageKey, fileName, raw, storage2 = globalThis.localStorage) {
        if (storage2) storage2.setItem(storageKey, raw);
        const target = presetFile(fileName);
        if (target) scheduleMirror(fileName, target, raw);
      }
      function read() {
        const target = presetFile("Bibliothek.json");
        let raw = localStorage.getItem(key);
        if (target) {
          ensurePagehide();
          if (!raw && target.disk.existsSync(target.file)) {
            try {
              raw = target.disk.readFileSync(target.file, "utf8");
            } catch (e) {
            }
          }
        }
        if (!raw) return styles(empty());
        let data;
        try {
          data = JSON.parse(raw);
        } catch (e) {
          data = null;
        }
        if (!data || typeof data !== "object" || data.version !== 1 || !Array.isArray(data.entries) || !Array.isArray(data.profiles)) {
          try {
            localStorage.setItem(key + ".defekt", raw);
          } catch (e) {
          }
          const fresh = styles(empty());
          fresh.notice = "Preset-Bibliothek war besch\xE4digt und wurde neu angelegt. Die alte Fassung ist unter \u201E" + key + ".defekt\u201C gesichert.";
          return fresh;
        }
        const changed = { n: 0 };
        data.last = repair(data.last, changed) || preset();
        data.entries = data.entries.filter((entry) => {
          const settings = entry && typeof entry.name === "string" && repair(entry.settings, changed);
          if (!settings) {
            changed.n++;
            return false;
          }
          entry.settings = settings;
          return true;
        });
        data.profiles = data.profiles.filter((profile) => {
          const ok = profile && typeof profile === "object" && typeof profile.name === "string" && profile.name.trim() && Array.isArray(profile.rect) && profile.rect.length === 4 && profile.rect.every((n) => typeof n === "number" && Number.isFinite(n));
          if (!ok) {
            changed.n++;
            return false;
          }
          return true;
        });
        styles(data, changed);
        if (target && !changed.n) {
          if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
          if (!target.disk.existsSync(target.file)) {
            pendingMirrors.set("Bibliothek.json", { ...target, raw });
            flushOne("Bibliothek.json");
          }
        }
        if (changed.n) data.notice = "Gespeicherte Presets enthielten ung\xFCltige Werte und wurden angepasst (" + changed.n + ").";
        return data;
      }
      function pickStyle(kind, settings, changed) {
        const clean = changed ? repair({ ...preset(), ...migrate(settings) }, changed) : validate({ ...preset(), ...migrate(settings) });
        return Object.fromEntries(styleKeys[kind].map((k) => [k, clean[k]]));
      }
      function styles(data, changed) {
        if (!data.styles || typeof data.styles !== "object") data.styles = {};
        if (!data.defaults || typeof data.defaults !== "object") data.defaults = {};
        for (const kind of Object.keys(styleKeys)) {
          if (!Array.isArray(data.styles[kind])) data.styles[kind] = [];
          if (changed) {
            const before = data.styles[kind].length;
            data.styles[kind] = data.styles[kind].filter((e) => e && typeof e.name === "string" && e.values && typeof e.values === "object");
            changed.n += before - data.styles[kind].length;
          }
          for (const entry of data.styles[kind]) entry.values = pickStyle(kind, entry.values, changed);
          if (data.defaults[kind] && !find(data.styles[kind], data.defaults[kind])) delete data.defaults[kind];
        }
        return data;
      }
      function withDefaults(data, settings) {
        for (const kind of Object.keys(styleKeys)) {
          const entry = data.defaults[kind] && find(data.styles[kind], data.defaults[kind]);
          if (entry) Object.assign(settings, entry.values);
        }
        return settings;
      }
      function persist(data) {
        const raw = JSON.stringify(data);
        localStorage.setItem(key, raw);
        const target = presetFile("Bibliothek.json");
        if (target) scheduleMirror("Bibliothek.json", target, raw);
      }
      function nameOf(name) {
        name = String(name).trim();
        if (!name || name.length > 60)
          throw Error("Namen mit 1\u201360 Zeichen eingeben.");
        return name;
      }
      function find(entries, name) {
        return entries.find((e) => e.name.toLowerCase() === name.toLowerCase());
      }
      function add(entries, name, settings) {
        name = nameOf(name);
        if (find(entries, name)) throw Error("Name bereits vergeben.");
        entries.push({ name, settings: validate(settings) });
        return name;
      }
      function rename(entries, old, name) {
        name = nameOf(name);
        const entry = find(entries, old);
        if (!entry) throw Error("Gespeichertes Preset ausw\xE4hlen.");
        const taken = find(entries, name);
        if (taken && taken !== entry) throw Error("Name bereits vergeben.");
        entry.name = name;
        return name;
      }
      module.exports = { read, persist, nameOf, find, add, rename, pack, unpack, pickStyle, withDefaults, readMirror, writeMirror, flushAll };
    }
  });

  // src/export-presets.js
  var require_export_presets = __commonJS({
    "src/export-presets.js"(exports, module) {
      var { disk, path, nativeRequire } = require_bridge();
      var { readMirror, writeMirror } = require_store();
      var storageKey = "trippy.export.presets.v1";
      var mirror = "Exportvorgaben.json";
      function documentsFolder() {
        var _a, _b;
        try {
          const raw = (_b = (_a = window.__adobe_cep__) == null ? void 0 : _a.getSystemPath) == null ? void 0 : _b.call(_a, "myDocuments");
          const dir = /^file:/i.test(raw) ? decodeURIComponent(raw.replace(/^file:\/\/\/?/i, "")) : raw;
          if (dir && path.isAbsolute(dir)) return dir;
        } catch (_) {
        }
        return path.join(nativeRequire("os").homedir(), "Documents");
      }
      function preferredId(adobe) {
        var _a;
        try {
          const root = path.join(adobe, "Premiere Pro", "26.0");
          const profiles = disk.readdirSync(root).filter((n) => /^Profile-/i.test(n));
          const profile = profiles.length === 1 ? profiles[0] : "Profile-" + path.basename(nativeRequire("os").homedir());
          const prefs = path.join(root, profile, "Adobe Premiere Pro Prefs");
          if (disk.statSync(prefs).size > 8 * 1024 * 1024) return "";
          const text = disk.readFileSync(prefs, "utf8");
          const saved = text.match(/<ExportSettings\.ExportedPreset\.SaveAsFile>([\s\S]*?)<\/ExportSettings\.ExportedPreset\.SaveAsFile>/);
          return ((_a = saved == null ? void 0 : saved[1].match(/&lt;PresetID&gt;([\da-f-]+)&lt;\/PresetID&gt;/i)) == null ? void 0 : _a[1].toLowerCase()) || "";
        } catch (_) {
          return "";
        }
      }
      function inspect(file) {
        var _a;
        if (!path.isAbsolute(file) || !/\.epr$/i.test(file) || !disk.existsSync(file))
          throw Error("Exportvorgabe fehlt. Bitte die .epr-Datei neu w\xE4hlen.");
        const stat = disk.statSync(file);
        if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error("Ung\xFCltige oder zu gro\xDFe Adobe-Vorgabe.");
        const raw = disk.readFileSync(file, "utf8");
        if (/<!DOCTYPE/i.test(raw)) throw Error("Ung\xFCltige Adobe-Vorgabe.");
        const doc = new DOMParser().parseFromString(raw, "application/xml");
        const value = (key, root = doc) => {
          var _a2;
          return (_a2 = root.getElementsByTagName(key)[0]) == null ? void 0 : _a2.textContent.trim();
        };
        if (doc.documentElement.nodeName !== "PremiereData" || doc.getElementsByTagName("parsererror").length)
          throw Error("Die .epr-Datei ist keine lesbare Adobe-Vorgabe.");
        if (value("ExporterClassID") !== "1313424203" || value("ExporterFileType") !== "1211250228" || value("DoVideo") !== "true")
          throw Error("Bitte eine H.264-Videovorgabe f\xFCr MP4 w\xE4hlen.");
        const params = /* @__PURE__ */ new Map();
        for (const param of doc.getElementsByTagName("ExporterParam")) {
          if (value("ParamIsDisabled", param) !== "true") params.set(value("ParamIdentifier", param), value("ParamValue", param));
        }
        const mux = params.get("ADBEMPEGMultiplexer");
        if (mux && mux !== "1297101856") throw Error("Diese Vorgabe erzeugt keine einzelne MP4-Datei.");
        const w = Number(params.get("ADBEVideoWidth")), h = Number(params.get("ADBEVideoHeight"));
        if (w && h && w * 16 !== h * 9) throw Error("Diese Vorgabe hat kein 9:16-Format (" + w + " \xD7 " + h + ").");
        const size = w && h ? w + " \xD7 " + h : "Quellformat";
        return {
          file,
          id: (_a = value("PresetID")) == null ? void 0 : _a.toLowerCase(),
          name: value("PresetName") || path.basename(file),
          detail: size + " \xB7 H.264" + (value("DoAudio") === "false" ? " \xB7 ohne Ton" : "")
        };
      }
      function init2(by2, status2) {
        const select = by2("exportPreset"), route = by2("exportRoute"), detail = by2("exportDetails");
        let saved = {};
        try {
          saved = JSON.parse(readMirror(storageKey, mirror) || "{}") || {};
        } catch (_) {
        }
        let extras = Array.isArray(saved.extra) ? saved.extra.filter((f) => typeof f === "string" && path.isAbsolute(f)) : [];
        let selected = typeof saved.file === "string" ? saved.file : null;
        const entries = /* @__PURE__ */ new Map();
        const adobe = path.join(documentsFolder(), "Adobe");
        const folder2 = path.join(adobe, "Adobe Media Encoder", "26.0", "Presets");
        route.value = saved.direct ? "direct" : "encoder";
        function save2() {
          writeMirror(storageKey, mirror, JSON.stringify({ file: selected, extra: extras, direct: route.value === "direct" }));
        }
        function show() {
          const direct = route.value === "direct";
          by2("queueOption").hidden = direct;
          if (direct) by2("startQueue").checked = false;
          const entry = entries.get(select.value);
          detail.textContent = ((entry == null ? void 0 : entry.detail) || "Quellformat \xB7 H.264") + " \xB7 " + (direct ? "Premiere rendert im Vordergrund" : "Gesamte Sequenz");
          select.title = select.value || "Adobe \xB7 Match Source - High bitrate";
        }
        function refresh2() {
          entries.clear();
          select.replaceChildren(new Option("Adobe \xB7 Match Source \u2013 High bitrate", ""));
          let names = [];
          try {
            names = disk.readdirSync(folder2).filter((n) => /\.epr$/i.test(n)).sort();
          } catch (_) {
          }
          const preferred = selected === null ? preferredId(adobe) : "";
          let first = "";
          for (const file of /* @__PURE__ */ new Set([...names.map((n) => path.join(folder2, n)), ...extras, ...selected ? [selected] : []])) {
            let item;
            try {
              item = inspect(file);
            } catch (err) {
              if (file !== selected) continue;
              item = { file, name: path.basename(file), detail: err.message };
            }
            entries.set(file, item);
            if (preferred && item.id === preferred) first = file;
            const option = new Option(item.name, file);
            option.title = file;
            select.add(option);
          }
          select.value = selected != null ? selected : first;
          show();
        }
        select.onchange = route.onchange = () => {
          selected = select.value;
          show();
          save2();
        };
        by2("refreshPresets").onclick = refresh2;
        by2("browsePreset").onclick = () => {
          var _a, _b;
          try {
            const fs2 = (_a = window.cep) == null ? void 0 : _a.fs;
            if (!(fs2 == null ? void 0 : fs2.showOpenDialog)) throw Error("Dateiauswahl nur in Premiere verf\xFCgbar.");
            const result = fs2.showOpenDialog(false, false, "Adobe-Exportvorgabe ausw\xE4hlen", disk.existsSync(folder2) ? folder2 : "", ["epr"]);
            if (result.err) throw Error("Dateiauswahl fehlgeschlagen.");
            const file = (_b = result.data) == null ? void 0 : _b[0];
            if (!file) return;
            inspect(file);
            selected = file;
            extras = Array.from(/* @__PURE__ */ new Set([file, ...extras])).slice(0, 20);
            refresh2();
            save2();
          } catch (err) {
            status2(err.message, true);
          }
        };
        refresh2();
        return () => {
          const file = select.value;
          if (file) inspect(file);
          return { file, direct: route.value === "direct" };
        };
      }
      module.exports = { init: init2, inspect };
    }
  });

  // src/adapter.js
  var require_adapter = __commonJS({
    "src/adapter.js"(exports, module) {
      var { call: call2, disk, path } = require_bridge();
      var { plan, xml, url, hookSrt, hookStyle, videoTracks } = require_timeline();
      var HOOK = videoTracks().hook;
      var { pack } = require_model();
      var { writeTitle, nativeTextBitmap } = require_native_text();
      var { textArt } = require_artwork();
      async function active() {
        const p = await call2("project");
        return {
          name: p.name,
          getActiveSequence: async () => p.seqName ? { name: p.seqName } : null
        };
      }
      async function defaultFolder(projectId) {
        const project = await call2("project");
        if (project.id !== projectId) throw Error("Projekt hat gewechselt. Quellclip erneut \xFCbernehmen.");
        const nativePath = require_studio_paths().media(project);
        try {
          disk.mkdirSync(nativePath, { recursive: true });
        } catch (e) {
          throw Error("Medienordner konnte nicht angelegt werden: " + nativePath + ". Unter Ausgabe einen beschreibbaren Ordner w\xE4hlen.");
        }
        return { nativePath };
      }
      async function capture(audio2 = false, filename = "") {
        var _a;
        const c = await call2("capture", audio2, filename), cols = JSON.parse(c.columns || "[]");
        const info = (id) => String(
          (cols.find((v) => String(v.ColumnID).endsWith(id)) || {}).ColumnValue || ""
        );
        const size = info("VideoInfo").match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
        c.w = size ? +size[1] : 0;
        c.h = size ? +size[2] : 0;
        if (!audio2 && !size)
          throw Error(
            "Videoinformationen im Projektfenster einblenden und den Clip erneut \xFCbernehmen."
          );
        c.fps = c.fps || parseFloat(info("FrameRate").replace(",", ".")) || (audio2 ? 30 : 0);
        if (!(c.fps > 0 && c.end > c.start))
          throw Error("G\xFCltigen In-/Out-Bereich mit erkennbarer Bildrate ausw\xE4hlen.");
        const sound = info("AudioInfo");
        c.channels = /stereo/i.test(sound) ? 2 : /mono/i.test(sound) ? 1 : !sound || /^(?:-|none|keine?)$/i.test(sound) ? c.audioKnownAbsent ? 0 : null : null;
        if (c.channels === null && c.channelCount !== null)
          c.channels = c.channelCount;
        if (c.channels === null && ((_a = c.audioLayout) == null ? void 0 : _a.occupied.length) > 1) c.channels = 2;
        delete c.columns;
        return c;
      }
      async function captureTimeline() {
        const c = await call2("timeline");
        if (!(c.w > 0 && c.h > 0 && c.fps > 0 && c.end > c.start))
          throw Error("Timeline ohne g\xFCltiges Bildformat oder ohne Inhalt.");
        return c;
      }
      function aligned(main2, c) {
        if (!c || !main2.seqId || main2.seqId !== c.seqId) return c;
        const start = c.start + main2.timelineStart - c.timelineStart;
        if (start < c.start - 0.5 / c.fps)
          throw Error("Zusatzclip deckt den Anfang des Gameplays nicht ab.");
        return { ...c, start: Math.max(c.start, start) };
      }
      function nextName(main2, layout, existing) {
        const clean = (s2) => s2.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 55);
        const base = "SHORT_" + clean(main2.name.replace(/\.[^.]+$/, "")) + "_" + clean(layout) + "_";
        let i = 1;
        while (["SHORT_", "REPLAY_"].some((prefix) => existing.includes((prefix + base.slice(6) + String(i).padStart(3, "0")).toLowerCase())))
          i++;
        return base + String(i).padStart(3, "0");
      }
      async function generate(s2, main2, cam2, extra, folder2, progress, custom, split = null) {
        const project = await call2("project"), camera = s2.cam && s2.camSource === "Separater Clip" ? cam2 : null;
        if (!main2 || [main2, camera, extra].some((c) => c && c.projectId !== project.id))
          throw Error("Auswahl im aktiven Projekt neu \xFCbernehmen.");
        if (main2.sequence && !s2.shortForm)
          throw Error("Die Timeline ist bereits das Replay. \u201EZus\xE4tzlich Short mit Template erstellen\u201C aktivieren.");
        const tone2 = s2.shortForm && s2.audio === "Quelle" && main2.channels ? split : null;
        if (tone2 && extra)
          throw Error("Zusatzton und getrennte Stimme brauchen beide A2. Zusatzton entfernen oder unter \u201ETonspuren\u201C den Gesamtton w\xE4hlen.");
        const shortName = nextName(main2, custom || s2.layout, project.names);
        const replayName = "REPLAY_" + shortName.slice(6);
        const name = s2.shortForm ? shortName : replayName;
        progress("Layout und Titelgrafiken berechnen \u2026");
        const frames = Math.round((main2.end - main2.start) * main2.fps);
        if (frames < 1) throw Error("Der Replay-Ausschnitt ist k\xFCrzer als ein Quellframe.");
        if (![0, 1, 2].includes(main2.channels)) throw Error("F\xFCr die Replay-Sequenz muss Premiere die Quelle als stumm, Mono oder Stereo erkennen. Audioinformationen im Projektfenster einblenden.");
        const original = { key: main2.name, c: main2, frames, opacity: 100, motion: { rect: [0, 0, 1, 1], position: [0.5, 0.5], scale: 1 } };
        const replay = { g: { W: main2.w, H: main2.h }, fps: main2.fps, frames, tracks: [original], audio: main2.channels ? [original] : [], assets: [], blur: 0 };
        const p = s2.shortForm ? plan(s2, main2, aligned(main2, camera), aligned(main2, extra), (layer, render2, ...args) => (
          // 0.1.24: Titel und Branding schalten die Premiere-Textebene getrennt.
          layer === "hook" && s2.textLayers || layer === "brand" && s2.brandTextTextLayers ? nativeTextBitmap(layer, render2, ...args) : render2(...args)
        )) : replay;
        const dir = path.join(
          folder2.nativePath,
          name + "_" + Date.now().toString(36)
        );
        disk.mkdirSync(dir);
        for (const a of p.assets) {
          a.c.path = path.join(dir, a.c.name);
          if (a.textStyle) {
            writeTitle(path.join(project.appDir, "Essential Graphics", "Basic Title.mogrt"), a.c.path, a.textStyle, p.g.W, p.g.H);
            if (a.fallbackBytes) {
              a.c.fallback = a.c.path.replace(/\.mogrt$/i, ".tga");
              disk.writeFileSync(a.c.fallback, a.fallbackBytes);
            }
            a.c.text = (a.textStyle.upper ? a.textStyle.text.toUpperCase() : a.textStyle.text).replace(/\r?\n/g, "\r");
          } else disk.writeFileSync(a.c.path, a.bytes);
        }
        disk.writeFileSync(path.join(dir, "Einstellungen.json"), pack(s2));
        if (p.tracks[HOOK])
          disk.writeFileSync(
            path.join(dir, "Hook.srt"),
            hookSrt(s2.text, p.tracks[HOOK].frames, p.fps)
          );
        const document2 = new DOMParser().parseFromString(
          xml(name, p),
          "application/xml"
        );
        function effect(id, label, category, params) {
          const filter = document2.createElement("filter"), e = document2.createElement("effect");
          filter.appendChild(e);
          const tag = (parent, key, value) => {
            const n = document2.createElement(key);
            n.textContent = value;
            parent.appendChild(n);
          };
          for (const [k, v] of Object.entries({
            name: label,
            effectid: id,
            effectcategory: category,
            effecttype: category === "motion" ? "motion" : "filter",
            mediatype: "video"
          }))
            tag(e, k, v);
          for (const [key, value] of Object.entries(params)) {
            const param = document2.createElement("parameter");
            e.appendChild(param);
            tag(param, "parameterid", key);
            tag(param, "name", key);
            tag(param, "value", String(value));
          }
          return filter;
        }
        const videoTracks2 = document2.querySelectorAll(
          "sequence > media > video > track"
        );
        p.tracks.forEach((l, i) => {
          if (!l) return;
          const [x, y, w, h] = l.motion.rect, clip = videoTracks2[i].querySelector("clipitem");
          if (x || y || w < 0.999999 || h < 0.999999)
            clip.appendChild(
              effect("crop", "Crop", "motion", {
                left: x * 100,
                top: y * 100,
                right: Math.max(0, 1 - x - w) * 100,
                bottom: Math.max(0, 1 - y - h) * 100
              })
            );
          if (i === 0 && p.blur)
            clip.appendChild(
              effect("Gaussian Blur", "Gaussian Blur", "Blur", { radius: p.blur })
            );
        });
        const file = path.join(dir, name + ".xml");
        let partner = null;
        if (s2.shortForm && !main2.sequence) {
          const replayFile = path.join(dir, replayName + ".xml");
          disk.writeFileSync(replayFile, xml(replayName, replay));
          partner = { name: replayName, file: replayFile, path: main2.path, w: main2.w, h: main2.h, fps: main2.fps, frames, start: main2.start, audio: !!main2.channels };
        }
        disk.writeFileSync(
          file,
          '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(document2.documentElement)
        );
        progress("Sequenzen erstellen und Clips in die Timeline einsetzen \u2026");
        const summary = await call2(
          "finish",
          project.id,
          name,
          file,
          p.tracks.map(
            (l) => l ? {
              path: l.c.path,
              nativeText: /\.mogrt$/i.test(l.c.path),
              fallback: l.c.fallback || null,
              text: l.c.text || null,
              pos: l.motion.position,
              scale: l.motion.scale,
              scaleY: l.motion.scaleY || 0,
              crop: l.motion.rect,
              opacity: l.opacity,
              frames: l.frames,
              at: l.at || 0,
              anim: l.anim || null,
              start: l.c.start,
              still: !!l.c.still,
              label: l.key,
              lumetri: l.lumetri || null,
              tint: l.key === "Hintergrund" && s2.bg === "Gameplay Blur" && s2.bgTintAmount ? { color: s2.bgTint, amount: s2.bgTintAmount } : null
            } : null
          ),
          p.audio.map((l) => l ? l.c.path : null),
          p.g.W,
          p.g.H,
          p.fps,
          p.blur,
          partner,
          p.audio.map((l) => l ? { start: l.c.start, frames: l.frames } : null),
          !!main2.sequence,
          tone2
        );
        if (summary.textItems) disk.writeFileSync(path.join(dir, "Textebenen.json"), JSON.stringify(summary.textItems));
        for (const [index, fallback] of Object.entries(summary.fallbacks || {})) {
          const layer = p.tracks[index];
          if (!layer) continue;
          const before = url(layer.c.path), after = url(fallback);
          disk.writeFileSync(file, disk.readFileSync(file, "utf8").split(before).join(after));
          layer.c.path = fallback;
        }
        if (s2.shortForm) require_update().remember(project.id, summary.id, dir);
        if (p.tracks[HOOK])
          localStorage.setItem(
            "trippy.cep.hook." + project.id + "." + summary.id,
            JSON.stringify({ path: p.tracks[HOOK].c.path, width: p.g.W })
          );
        return {
          target: s2.shortForm ? { id: project.id, seqId: summary.id } : null,
          message: "Erstellt: " + name + (partner ? " und " + replayName : "") + ". " + summary.note
        };
      }
      async function updateHook(s2) {
        const p = await call2("project"), key = "trippy.cep.hook." + p.id + "." + p.seqId;
        let old = null;
        try {
          old = JSON.parse(localStorage.getItem(key) || "null");
        } catch (_) {
          old = null;
        }
        if (!old || typeof old !== "object" || typeof old.path !== "string") throw Error("Den erzeugten Short mit Hook aktivieren.");
        const W = old.width, native = /\.mogrt$/i.test(old.path);
        if (native) return require_update().apply(s2, { id: p.id, seqId: p.seqId });
        const a = textArt(hookStyle(s2, W));
        const target = path.join(
          path.dirname(old.path),
          "Hook_" + Date.now().toString(36) + ".tga"
        );
        disk.writeFileSync(target, a.bytes);
        try {
          await call2("relink", p.id, p.seqId, old.path, target);
        } catch (err) {
          try {
            if (disk.existsSync(target)) disk.unlinkSync(target);
          } catch (_) {
          }
          throw err;
        }
        old.path = target;
        localStorage.setItem(key, JSON.stringify(old));
        require_cleanup().pruneSafe(disk, path, path.dirname(target), [target]);
        return "Hook im aktiven Short aktualisiert.";
      }
      async function cleanMedia() {
        const p = await call2("project");
        const root = localStorage.getItem("trippy.assets.token") || require_studio_paths().media(p);
        if (!disk.existsSync(root)) return "Kein Medienordner gefunden: " + root;
        let used;
        try {
          used = await call2("mediaPaths", true);
        } catch (err) {
          throw Error("Aufr\xE4umen abgebrochen: Projektmedien konnten nicht gepr\xFCft werden (" + (err.message || err) + "). Keine Dateien gel\xF6scht.");
        }
        if (!Array.isArray(used) || used.some((f) => typeof f !== "string" || !f.trim() || f.includes("\0")))
          throw Error("Aufr\xE4umen abgebrochen: Projektmedien konnten nicht zuverl\xE4ssig gepr\xFCft werden. Keine Dateien gel\xF6scht.");
        const cleanup = require_cleanup();
        return cleanup.summary(cleanup.cleanTree(disk, path, root, { protect: used }));
      }
      async function exportShort(startQueue, { file: preset = "", direct = false } = {}) {
        const p = await call2("project");
        if (!p.seqId || !/^SHORT_/i.test(p.seqName)) throw Error("Zum Export die fertige SHORT_-Sequenz in Premiere \xF6ffnen.");
        const folder2 = require_folder_picker().pickFolder("MP4-Ziel f\xFCr " + p.seqName + " w\xE4hlen", "", true);
        if (!folder2) return "Export abgebrochen.";
        if (preset) require_export_presets().inspect(preset);
        const stem = p.seqName.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 100);
        const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:.]/g, "");
        const file = path.join(folder2, stem + "_" + stamp + ".mp4");
        if (direct) {
          const rendered = await call2("renderShort", p.id, p.seqId, file, preset);
          if (!(rendered == null ? void 0 : rendered.output)) throw Error("Premiere hat den Export nicht best\xE4tigt. Zielordner pr\xFCfen.");
          return "MP4 exportiert \xB7 " + rendered.output;
        }
        const job = await call2("exportShort", p.id, p.seqId, file, startQueue, preset);
        if (!(job == null ? void 0 : job.jobId)) throw Error("Keine Auftragsnummer erhalten. Warteschlange in Media Encoder pr\xFCfen.");
        const state = job.started ? "Warteschlange gestartet" : startQueue ? "Auftrag eingereiht, Start nicht best\xE4tigt. Warteschlange in Media Encoder pr\xFCfen" : "Eingereiht. In Media Encoder die Warteschlange starten";
        return state + " \xB7 " + job.output;
      }
      module.exports = { exportShort, active, capture, captureTimeline, generate, updateHook, defaultFolder, cleanMedia };
    }
  });

  // src/drag.js
  var require_drag = __commonJS({
    "src/drag.js"(exports, module) {
      function drag2(element, begin) {
        element.addEventListener("pointerdown", (down) => {
          var _a;
          if (down.button !== 0 || down.isPrimary === false) return;
          const move = begin(down);
          if (!move) return;
          const id = down.pointerId;
          let dragging = false;
          function update2(event) {
            if (event.pointerId !== id) return;
            const dx = event.clientX - down.clientX, dy = event.clientY - down.clientY;
            if (!dragging && Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
            dragging = true;
            event.preventDefault();
            move(dx, dy);
          }
          function finish(event) {
            var _a2;
            if (event.pointerId !== void 0 && event.pointerId !== id) return;
            window.removeEventListener("pointermove", update2);
            window.removeEventListener("pointerup", finish);
            window.removeEventListener("pointercancel", finish);
            window.removeEventListener("blur", finish);
            element.removeEventListener("lostpointercapture", finish);
            if ((_a2 = element.hasPointerCapture) == null ? void 0 : _a2.call(element, id)) element.releasePointerCapture(id);
          }
          (_a = element.setPointerCapture) == null ? void 0 : _a.call(element, id);
          window.addEventListener("pointermove", update2);
          window.addEventListener("pointerup", finish);
          window.addEventListener("pointercancel", finish);
          window.addEventListener("blur", finish);
          element.addEventListener("lostpointercapture", finish);
        });
      }
      function bounded2(value, min, max) {
        return Math.min(max, Math.max(min, Math.round(value * 1e4) / 1e4));
      }
      function scrub2(field, min, maximum, rate = 0.25) {
        field.classList.add("scrub");
        field.title = "Wert eingeben oder nach links und rechts ziehen";
        drag2(field, () => {
          const start = Number(field.value.replace(",", "."));
          if (!Number.isFinite(start)) return;
          return (dx) => {
            const next = String(bounded2(start + dx * rate, min, maximum()));
            if (field.value === next) return;
            field.value = next;
            field.dispatchEvent(new Event("input", { bubbles: true }));
          };
        });
      }
      module.exports = { drag: drag2, scrub: scrub2, bounded: bounded2 };
    }
  });

  // src/units.js
  var require_units = __commonJS({
    "src/units.js"(exports, module) {
      var axes = {
        itemX: "W",
        itemY: "H",
        itemSize: "W",
        itemLeft: "SW",
        itemRight: "SW",
        itemTop: "SH",
        itemBottom: "SH",
        gameX: "W",
        gameY: "H",
        camX: "W",
        camY: "H",
        titleX: "W",
        titleY: "H",
        brandX: "W",
        brandY: "H",
        camSize: "W",
        brandSize: "W",
        left: "SW",
        right: "SW",
        top: "SH",
        bottom: "SH"
      };
      var labels = {
        itemX: "Item-Box Mitte X (px)",
        itemY: "Item-Box Mitte Y (px)",
        itemSize: "Item-Box Breite (px im Short)",
        itemLeft: "Items links (px)",
        itemRight: "Items rechts (px)",
        itemTop: "Items oben (px)",
        itemBottom: "Items unten (px)",
        gameX: "Mitte X (px)",
        gameY: "Mitte Y (px)",
        left: "Crop links (px im Quellvideo)",
        right: "Crop rechts (px im Quellvideo)",
        top: "Crop oben (px im Quellvideo)",
        bottom: "Crop unten (px im Quellvideo)",
        camSize: "Facecam-Breite (px im Short)",
        camX: "Facecam-Position X (px)",
        camY: "Facecam-Position Y (px)",
        titleX: "Mitte X (px)",
        titleY: "Mitte Y (px)",
        brandSize: "Gr\xF6\xDFe (Breite in px)",
        brandX: "Mitte X (px)",
        brandY: "Mitte Y (px)"
      };
      function round(v) {
        return Math.round(v * 10) / 10;
      }
      function size(key, dims2) {
        return axes[key] ? dims2[axes[key]] : 0;
      }
      function toDisplay(key, pct, dims2) {
        const d = size(key, dims2);
        return d ? round(pct * d / 100) : pct;
      }
      function fromDisplay(key, value, dims2) {
        const d = size(key, dims2);
        return d ? value * 100 / d : value;
      }
      module.exports = { axes, labels, toDisplay, fromDisplay, size, round };
    }
  });

  // src/core/preview.js
  var require_preview = __commonJS({
    "src/core/preview.js"(exports, module) {
      var { layout, weights } = require_model();
      var { textBox } = require_artwork();
      var { hookStyle, brandStyle } = require_timeline();
      var demo = { w: 1920, h: 1080, fps: 60, start: 0, end: 1 };
      function preview2(s2, src, cam2) {
        var _a;
        const screen = document.getElementById("screen"), g = layout(s2, src || demo, cam2);
        screen.innerHTML = "";
        screen.style.height = 117 * g.H / g.W + "px";
        function box(label, x, y, w, h, color2, style = {}) {
          const el2 = document.createElement("div");
          el2.className = "layer";
          el2.textContent = label;
          Object.assign(
            el2.style,
            {
              left: (x - w / 2) * 100 + "%",
              top: (y - h / 2) * 100 + "%",
              width: w * 100 + "%",
              height: h * 100 + "%",
              backgroundColor: color2
            },
            style
          );
          screen.appendChild(el2);
          return el2;
        }
        const col = {
          Aus: "#000000",
          Schwarz: "#000000",
          Violett: "#8B5CF6",
          Farbe: s2.bgColor,
          "Gameplay Blur": "#4d4865"
        }[s2.bg];
        screen.style.backgroundColor = "#000000";
        const blurred = s2.bg === "Gameplay Blur";
        box("", 0.5, 0.5, blurred ? g.back.w / g.W : 1, blurred ? g.back.h / g.H : 1, col, {
          backgroundImage: blurred ? "repeating-linear-gradient(45deg, transparent 0 8%, #645d7b 8% 12%)" : "none",
          opacity: String(s2.opacity * s2.brightness / 1e4)
        });
        if (blurred && s2.bgTintAmount) box("", 0.5, 0.5, 1, 1, s2.bgTint, { opacity: String(s2.bgTintAmount / 100) });
        box(
          "Gameplay",
          g.game.x,
          g.game.y,
          g.game.w / g.W,
          g.game.h / g.H,
          "#264346"
        );
        if (g.face) {
          const facecam = box(
            "Facecam",
            g.face.x,
            g.face.y,
            g.face.w / g.W,
            g.face.h / g.H,
            "#493c61",
            {
              border: s2.border ? Math.max(1, s2.border * 117 / 1080) + "px solid " + s2.borderColor : "none"
            }
          );
          facecam.classList.add("facecam-drag");
          facecam.title = "Facecam mit der Maus verschieben";
        }
        const hint = document.getElementById("titleSafe");
        if (hint) hint.textContent = "";
        if (s2.title) {
          const style = hookStyle(s2, g.W), m = textBox(style), k = 117 / g.W;
          if (hint) {
            const fits = Math.abs(s2.titleX / 100 - 0.455) + m.w / (2 * g.W) <= 0.395 && Math.abs(s2.titleY / 100 - 0.46) + m.h / (2 * g.H) <= 0.39;
            hint.textContent = fits ? "Im sicheren Bereich" : "Au\xDFerhalb der Safe Zone \xB7 Gr\xF6\xDFe oder Position anpassen";
            hint.classList.toggle("outside", !fits);
          }
          box(
            // 0.1.28: Vorschau zeigt den automatischen Zeilenumbruch wie die Grafik.
            m.lines ? m.lines.join("\n") : s2.upper ? s2.text.toUpperCase() : s2.text,
            s2.titleX / 100,
            s2.titleY / 100,
            m.w / g.W,
            m.h / g.H,
            s2.plate ? s2.plateColor : "transparent",
            {
              color: s2.ink,
              fontFamily: s2.font === "TRIPPY Standard" ? "inherit" : '"' + s2.font + '", Arial, sans-serif',
              fontWeight: String(weights[s2.weight] || 400),
              whiteSpace: "pre",
              textAlign: "center",
              lineHeight: "1.05",
              fontStyle: s2.italic ? "italic" : "normal",
              letterSpacing: style.spacing * k + "px",
              borderRadius: s2.plate ? style.radius * k + "px" : "0",
              WebkitTextStroke: style.stroke ? Math.max(0.3, style.stroke * k) + "px " + s2.strokeColor : "0",
              textShadow: style.shadow ? style.shadow.x * k + "px " + style.shadow.y * k + "px " + style.shadow.blur * k + "px " + s2.shadowColor : "none",
              fontSize: Math.max(4, m.px * k) + "px"
            }
          );
        }
        if (s2.brand) {
          const logo = s2.brandType === "PNG-Logo", m = logo ? { w: s2.logoW, h: s2.logoH } : textBox(brandStyle(s2));
          box(
            logo ? "Logo" : s2.handle,
            s2.brandX / 100,
            s2.brandY / 100,
            s2.brandSize / 100,
            s2.brandSize / 100 * g.W / g.H * m.h / m.w,
            "transparent",
            { opacity: String(s2.brandOpacity / 100), fontSize: "6px", color: s2.brandTextInk, fontFamily: s2.brandTextFont, fontStyle: s2.brandTextItalic ? "italic" : "normal", fontWeight: String(weights[s2.brandTextWeight] || 400) }
          );
        }
        if (g.item) {
          const it = g.item;
          const overlay = box("Items", it.x, it.y, it.w / g.W, it.h / g.H, "#384b55", {
            outline: Math.max(1, s2.itemBorder * ((_a = s2.itemScale) != null ? _a : 100) / 100 * 117 / g.W) + "px solid " + s2.itemColor
          });
          overlay.classList.add("item-drag");
          overlay.title = "Item-Box verschieben";
        }
        box("", 0.455, 0.46, 0.79, 0.78, "transparent", {
          border: "1px dashed #aa9ebc"
        });
        document.getElementById("geometry").textContent = g.W + " \xD7 " + g.H + "\n" + (s2.fps === "Auto" ? src ? src.fps.toFixed(2) : "Auto" : s2.fps) + " fps" + (!src ? "\nQuelle angenommen: 16:9" : "");
      }
      module.exports = { preview: preview2 };
    }
  });

  // src/core/color.js
  var require_color = __commonJS({
    "src/core/color.js"(exports, module) {
      var keys = ["lcExposure", "lcContrast", "lcHighlights", "lcShadows", "lcTemperature", "lcTint", "lcSaturation", "lcVibrance", "lcSharpen"];
      var neutral = { lcExposure: 0, lcContrast: 0, lcHighlights: 0, lcShadows: 0, lcTemperature: 0, lcTint: 0, lcSaturation: 100, lcVibrance: 0, lcSharpen: 0 };
      var looks = {
        Neutral: { ...neutral },
        "Gaming kr\xE4ftig": { ...neutral, lcContrast: 15, lcHighlights: -10, lcShadows: 10, lcSaturation: 110, lcVibrance: 25, lcSharpen: 15 },
        "Kino warm": { ...neutral, lcContrast: 10, lcHighlights: -15, lcShadows: 5, lcTemperature: 12, lcSaturation: 95 },
        "K\xFChl & klar": { ...neutral, lcContrast: 8, lcTemperature: -12, lcVibrance: 10, lcSharpen: 10 }
      };
      function analyze(frames) {
        const hist = new Float64Array(256);
        let n = 0, r = 0, g = 0, b = 0, sat = 0;
        for (const d of frames)
          for (let i = 0; i + 3 < d.length; i += 4) {
            const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255;
            hist[Math.min(255, Math.round((0.2126 * R + 0.7152 * G + 0.0722 * B) * 255))]++;
            r += R;
            g += G;
            b += B;
            const max = Math.max(R, G, B), min = Math.min(R, G, B);
            sat += max ? (max - min) / max : 0;
            n++;
          }
        if (!n) throw Error("Keine Bilddaten f\xFCr die Auto-Korrektur.");
        const pct = (p) => {
          let acc = 0;
          for (let i = 0; i < 256; i++) if ((acc += hist[i]) >= p * n) return i / 255;
          return 1;
        };
        return { p02: pct(0.02), p10: pct(0.1), p50: pct(0.5), p98: pct(0.98), r: r / n, g: g / n, b: b / n, sat: sat / n };
      }
      var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
      function autoLook(st) {
        const gray = Math.max(0.05, (st.r + st.g + st.b) / 3);
        return {
          // Mittlere Helligkeit Richtung 42 %, Kontrast auf eine Spreizung von ~88 %.
          lcExposure: Math.round(clamp(Math.log2(0.42 / Math.max(0.02, st.p50)) * 0.5, -1.5, 1.5) * 100) / 100,
          lcContrast: Math.round(clamp((0.88 - (st.p98 - st.p02)) * 80, -20, 40)),
          // Ausgefressene Lichter zurückholen, zugelaufene Tiefen öffnen.
          lcHighlights: st.p98 > 0.95 ? Math.round(clamp(-(st.p98 - 0.9) * 300, -50, 0)) : 0,
          lcShadows: st.p10 < 0.06 ? Math.round(clamp((0.06 - st.p10) * 400, 0, 40)) : 0,
          // Farbstich nur teilweise ausgleichen; Spiele haben oft gewollte Farbstimmungen.
          lcTemperature: Math.round(clamp((st.b - st.r) / gray * 40, -25, 25)),
          lcTint: Math.round(clamp((st.g - (st.r + st.b) / 2) / gray * 40, -20, 20)),
          lcSaturation: Math.round(clamp(100 + (0.32 - st.sat) * 100, 90, 130)),
          lcVibrance: Math.round(clamp((0.35 - st.sat) * 80, 0, 25)),
          lcSharpen: 10
        };
      }
      function describe(v) {
        const sign = (x) => (x > 0 ? "+" : "") + x;
        return "Belichtung " + sign(v.lcExposure) + ", Kontrast " + sign(v.lcContrast) + ", Temperatur " + sign(v.lcTemperature) + ", S\xE4ttigung " + v.lcSaturation;
      }
      module.exports = { keys, neutral, looks, analyze, autoLook, describe };
    }
  });

  // src/assets/deadlock-fonts.json
  var require_deadlock_fonts = __commonJS({
    "src/assets/deadlock-fonts.json"(exports, module) {
      module.exports = [
        "07TetsubinGothic",
        "American Captain",
        "Black Han Sans",
        "Decotura ICG",
        "Forevs Demo",
        "Hahmlet",
        "Hestina",
        "LHFRidgecrest",
        "Noto Sans JP",
        "Noto Sans KR",
        "Noto Sans SC",
        "Noto Sans TC",
        "Noto Sans Thai",
        "Radiance",
        "RadianceM",
        "Reaver",
        "Retail Demo",
        "Retail Text Demo",
        "RocknRoll One",
        "VALVE Oracle",
        "VALVE Pulp"
      ];
    }
  });

  // package.json
  var require_package = __commonJS({
    "package.json"(exports, module) {
      module.exports = {
        name: "trippy-studio-premiere",
        version: "0.2.34",
        private: true,
        description: "TRIPPY STUDIO CEP-Panel f\xFCr Adobe Premiere Pro 26 (Windows)",
        scripts: {
          test: "node --test tests/*.cjs",
          build: "esbuild src/main.js --bundle --platform=browser --target=es2019 --outfile=panel/panel.js",
          pack: `node -e "const fs=require('fs'),cp=require('child_process');const out='../TRIPPY-STUDIO-Premiere.zip';if(fs.existsSync(out))fs.unlinkSync(out);if(process.platform==='win32'){cp.execFileSync('powershell',['-NoProfile','-Command','Compress-Archive -Path panel,src,tests,ANLEITUNG.txt,Install.bat,Install-Fonts.ps1,Studio-Pfade.ps1,package.json,package-lock.json,preview.cjs,preview-host.js -DestinationPath ../TRIPPY-STUDIO-Premiere.zip -Force'],{stdio:'inherit'});}else{cp.execFileSync('zip',['-r','-q',out,'panel','src','tests','ANLEITUNG.txt','Install.bat','Install-Fonts.ps1','Studio-Pfade.ps1','package.json','package-lock.json','preview.cjs','preview-host.js'],{stdio:'inherit'});}"`
        },
        devDependencies: {
          esbuild: "0.28.2",
          jsdom: "31.0.1"
        }
      };
    }
  });

  // src/navigation.js
  var require_navigation = __commonJS({
    "src/navigation.js"(exports, module) {
      var pkg = require_package();
      var STORAGE_KEY = "trippy.navigation.v1";
      var OPEN_DELAY = 160;
      var CLOSE_DELAY = 220;
      function readPinned(storage2) {
        if (!storage2) return false;
        try {
          const raw = storage2.getItem(STORAGE_KEY);
          if (!raw) return false;
          const saved = JSON.parse(raw);
          return Boolean(saved && typeof saved === "object" && saved.pinned === true);
        } catch (_) {
          return false;
        }
      }
      function writePinned(storage2, pinned) {
        if (!storage2) return;
        try {
          storage2.setItem(STORAGE_KEY, JSON.stringify({ pinned: Boolean(pinned) }));
        } catch (_) {
        }
      }
      function labelOf(tab) {
        var _a, _b;
        if (!tab) return "";
        const label = (_a = tab.querySelector) == null ? void 0 : _a.call(tab, ".navLabel");
        const text = label ? label.textContent : ((_b = tab.getAttribute) == null ? void 0 : _b.call(tab, "aria-label")) || tab.textContent || "";
        return String(text).trim();
      }
      function mount(options = {}) {
        const doc = options.doc || (typeof document !== "undefined" ? document : null);
        const win = options.win || (typeof window !== "undefined" ? window : null);
        if (!doc) return null;
        const rail = doc.getElementById("navRail");
        const tablist = doc.getElementById("tabs");
        if (!rail || !tablist) return null;
        const panel = doc.getElementById("panel");
        const pinBtn = doc.getElementById("navPin");
        const activeTabEl = doc.getElementById("navActiveTab");
        const versionEl = doc.getElementById("appVersion");
        let storage2 = options.storage;
        if (storage2 === void 0) {
          try {
            storage2 = win && win.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
          } catch (_) {
            storage2 = null;
          }
        }
        const openDelay = Number.isFinite(options.openDelay) ? Math.max(0, options.openDelay) : OPEN_DELAY;
        const closeDelay = Number.isFinite(options.closeDelay) ? Math.max(0, options.closeDelay) : CLOSE_DELAY;
        const version = options.version !== void 0 ? String(options.version) : pkg && pkg.version ? String(pkg.version) : "";
        if (versionEl && version) {
          versionEl.textContent = version.startsWith("v") ? version : "v" + version;
        }
        const setTimer = (fn, ms) => win && win.setTimeout ? win.setTimeout(fn, ms) : setTimeout(fn, ms);
        const clearTimer = (id) => {
          if (id == null) return;
          if (win && win.clearTimeout) win.clearTimeout(id);
          else clearTimeout(id);
        };
        const density = doc.getElementById("compactUI");
        const densityKey = "trippy.compact.v1";
        function applyDensity(compact2) {
          panel == null ? void 0 : panel.classList.toggle("compact", compact2);
          density == null ? void 0 : density.setAttribute("aria-pressed", String(compact2));
          if (density) density.title = compact2 ? "Standardabst\xE4nde verwenden" : "Kompaktmodus aktivieren";
        }
        function toggleDensity() {
          const compact2 = !(panel == null ? void 0 : panel.classList.contains("compact"));
          applyDensity(compact2);
          try {
            storage2 == null ? void 0 : storage2.setItem(densityKey, compact2 ? "1" : "0");
          } catch (_) {
          }
        }
        let compact = false;
        try {
          compact = (storage2 == null ? void 0 : storage2.getItem(densityKey)) === "1";
        } catch (_) {
        }
        applyDensity(compact);
        density == null ? void 0 : density.addEventListener("click", toggleDensity);
        let pinned = readPinned(storage2);
        let overlayOpen = false;
        let hovered = false;
        let focusWithin = false;
        let openTimer = null;
        let closeTimer = null;
        const getTabs = () => Array.from(tablist.querySelectorAll('[role="tab"]'));
        function clearTimers() {
          clearTimer(openTimer);
          clearTimer(closeTimer);
          openTimer = null;
          closeTimer = null;
        }
        function paint() {
          rail.classList.toggle("is-pinned", pinned);
          rail.classList.toggle("is-open", !pinned && overlayOpen);
          rail.setAttribute("data-nav-state", pinned ? "pinned" : overlayOpen ? "open" : "collapsed");
          if (panel) panel.classList.toggle("nav-pinned", pinned);
          if (pinBtn) {
            pinBtn.setAttribute("aria-pressed", String(pinned));
            const tip = pinned ? "Navigation l\xF6sen" : "Navigation anheften";
            pinBtn.setAttribute("aria-label", tip);
            pinBtn.title = tip;
            const lbl = pinBtn.querySelector(".navLabel");
            if (lbl) lbl.textContent = pinned ? "Angeheftet" : "Anheften";
          }
        }
        function scheduleOpen() {
          clearTimer(closeTimer);
          closeTimer = null;
          if (pinned || overlayOpen || openTimer != null) return;
          openTimer = setTimer(() => {
            openTimer = null;
            overlayOpen = true;
            paint();
          }, openDelay);
        }
        function scheduleClose() {
          clearTimer(openTimer);
          openTimer = null;
          if (pinned || !overlayOpen || focusWithin || closeTimer != null) return;
          closeTimer = setTimer(() => {
            closeTimer = null;
            overlayOpen = false;
            paint();
          }, closeDelay);
        }
        function setPinned(next) {
          pinned = Boolean(next);
          clearTimers();
          if (!pinned && !hovered && !focusWithin) overlayOpen = false;
          writePinned(storage2, pinned);
          paint();
        }
        function syncActiveTab(preferred) {
          const tabs = getTabs();
          if (!tabs.length) return;
          const active = (preferred && tabs.includes(preferred) ? preferred : null) || tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs.find((t) => t.classList.contains("active")) || tabs[0];
          for (const tab of tabs) {
            tab.tabIndex = tab === active ? 0 : -1;
          }
          if (activeTabEl && active) {
            activeTabEl.textContent = labelOf(active);
          }
        }
        const onMouseEnter = () => {
          hovered = true;
          scheduleOpen();
        };
        const onMouseLeave = () => {
          hovered = false;
          scheduleClose();
        };
        let pointerFocus = false;
        const onPointerDown = () => {
          pointerFocus = true;
          focusWithin = false;
          setTimer(() => {
            pointerFocus = false;
          }, 0);
        };
        const onFocusIn = () => {
          if (pointerFocus) return;
          focusWithin = true;
          clearTimers();
          if (!pinned && !overlayOpen) {
            overlayOpen = true;
            paint();
          }
        };
        const onFocusOut = (e) => {
          if (e.relatedTarget && rail.contains(e.relatedTarget)) return;
          focusWithin = false;
          if (!pinned && !hovered) scheduleClose();
        };
        const onRailKeyDown = (e) => {
          if (e.key === "Escape" && !pinned && overlayOpen) {
            e.preventDefault();
            clearTimers();
            overlayOpen = false;
            paint();
          }
        };
        const onTabsKeyDown = (e) => {
          const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
          if (!keys.includes(e.key)) return;
          const tabs = getTabs();
          if (!tabs.length) return;
          const current = e.target && e.target.closest ? e.target.closest('[role="tab"]') : null;
          const index = tabs.indexOf(current);
          if (index < 0) return;
          e.preventDefault();
          let nextIndex = index;
          if (e.key === "ArrowDown") nextIndex = (index + 1) % tabs.length;
          else if (e.key === "ArrowUp") nextIndex = (index - 1 + tabs.length) % tabs.length;
          else if (e.key === "Home") nextIndex = 0;
          else if (e.key === "End") nextIndex = tabs.length - 1;
          for (let i = 0; i < tabs.length; i++) {
            tabs[i].tabIndex = i === nextIndex ? 0 : -1;
          }
          tabs[nextIndex].focus();
        };
        const onTabsClick = (e) => {
          const tab = e.target && e.target.closest ? e.target.closest('[role="tab"]') : null;
          if (tab && tablist.contains(tab)) syncActiveTab(tab);
        };
        const onPinClick = () => {
          setPinned(!pinned);
        };
        rail.addEventListener("mousedown", onPointerDown);
        rail.addEventListener("mouseenter", onMouseEnter);
        rail.addEventListener("mouseleave", onMouseLeave);
        rail.addEventListener("focusin", onFocusIn);
        rail.addEventListener("focusout", onFocusOut);
        rail.addEventListener("keydown", onRailKeyDown);
        tablist.addEventListener("keydown", onTabsKeyDown);
        tablist.addEventListener("click", onTabsClick);
        if (pinBtn) pinBtn.addEventListener("click", onPinClick);
        const Observer = win && win.MutationObserver || (typeof MutationObserver !== "undefined" ? MutationObserver : null);
        let observer = null;
        if (Observer) {
          observer = new Observer(() => syncActiveTab());
          observer.observe(tablist, { subtree: true, attributes: true, attributeFilter: ["aria-selected", "class"] });
        }
        syncActiveTab();
        paint();
        return {
          isPinned: () => pinned,
          isOpen: () => pinned || overlayOpen,
          setPinned,
          syncActiveTab,
          destroy() {
            clearTimers();
            density == null ? void 0 : density.removeEventListener("click", toggleDensity);
            rail.removeEventListener("mousedown", onPointerDown);
            rail.removeEventListener("mouseenter", onMouseEnter);
            rail.removeEventListener("mouseleave", onMouseLeave);
            rail.removeEventListener("focusin", onFocusIn);
            rail.removeEventListener("focusout", onFocusOut);
            rail.removeEventListener("keydown", onRailKeyDown);
            tablist.removeEventListener("keydown", onTabsKeyDown);
            tablist.removeEventListener("click", onTabsClick);
            if (pinBtn) pinBtn.removeEventListener("click", onPinClick);
            if (observer) observer.disconnect();
          }
        };
      }
      module.exports = { STORAGE_KEY, OPEN_DELAY, CLOSE_DELAY, mount };
    }
  });

  // src/preferences.js
  var require_preferences = __commonJS({
    "src/preferences.js"(exports, module) {
      var ONBOARDING_KEY = "trippy.onboarding.v1";
      var PREFS_LAYOUT_KEY = "trippy.focus.preferences.v1";
      function node(doc, tag, cls, text = "") {
        const el2 = doc.createElement(tag);
        if (cls) el2.className = cls;
        if (text) el2.textContent = text;
        return el2;
      }
      function readOnboarding(storage2) {
        if (!storage2) return null;
        try {
          const raw = storage2.getItem(ONBOARDING_KEY);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && (parsed.status === "done" || parsed.status === "skipped")) {
            return parsed.status;
          }
        } catch (_) {
        }
        return null;
      }
      function writeOnboarding(storage2, status2) {
        if (!storage2) return;
        try {
          storage2.setItem(ONBOARDING_KEY, JSON.stringify({ status: status2 }));
        } catch (_) {
        }
      }
      function hasExistingTrippyData(storage2) {
        if (!storage2) return false;
        try {
          const len = Number(storage2.length) || 0;
          for (let i = 0; i < len; i++) {
            const k = storage2.key(i);
            if (typeof k === "string" && k.startsWith("trippy.") && k !== ONBOARDING_KEY) {
              return true;
            }
          }
        } catch (_) {
        }
        const knownKeys = [
          "trippy.library.v1",
          "trippy.focus.short.v1",
          PREFS_LAYOUT_KEY,
          "trippy.navigation.v1",
          "trippy.memes.v1",
          "trippy.memeFolder",
          "trippy.soundFolder",
          "trippy.assets.folder",
          "trippy.export.presets.v1",
          "trippy.effects.prefs.v1"
        ];
        for (const k of knownKeys) {
          try {
            if (storage2.getItem(k) != null) return true;
          } catch (_) {
          }
        }
        return false;
      }
      function isFirstStart(storage2) {
        if (readOnboarding(storage2)) return false;
        return !hasExistingTrippyData(storage2);
      }
      function createOnboardingContent(doc) {
        const wrap = node(doc, "div", "pref-onboarding");
        wrap.id = "prefOnboarding";
        wrap.append(node(doc, "p", "pref-onboarding-lead", "In 3 kurzen Schritten zum ersten Short:"));
        const steps = node(doc, "ol", "pref-steps");
        const items = [
          ["Quelle pr\xFCfen", "Standardm\xE4\xDFig wird die aktive Timeline \xFCbernommen \u2013 alternativ oben Clip oder Datei w\xE4hlen."],
          ["Ausgabe festlegen", "Bildformat und Aufl\xF6sung unter \u201EAusgabe\u201C bei Bedarf anpassen (Standard: 9:16)."],
          ["Short erzeugen", "Im Tab \u201EShort\u201C Vorschau & Titel pr\xFCfen und \u201EShort aus Timeline erstellen\u201C klicken."]
        ];
        for (const [title, desc] of items) {
          const li = node(doc, "li");
          const strong = node(doc, "strong", "", title + ": ");
          li.append(strong, doc.createTextNode(desc));
          steps.append(li);
        }
        wrap.append(steps);
        const statusNote = node(doc, "small", "pref-onboarding-status", "");
        statusNote.id = "onboardingStatus";
        statusNote.hidden = true;
        wrap.append(statusNote);
        const actions = node(doc, "div", "pref-onboarding-actions");
        const doneBtn = node(doc, "button", "primary", "Verstanden");
        doneBtn.id = "onboardingDone";
        doneBtn.type = "button";
        const skipBtn = node(doc, "button", "pref-skip", "\xDCberspringen");
        skipBtn.id = "onboardingSkip";
        skipBtn.type = "button";
        actions.append(doneBtn, skipBtn);
        wrap.append(actions);
        return { wrap, doneBtn, skipBtn, statusNote };
      }
      function mountPreferences(root, mountFn, options = {}) {
        const doc = options.doc || root && root.ownerDocument || (typeof document !== "undefined" ? document : null);
        if (!root || !doc || typeof mountFn !== "function") return null;
        let storage2 = options.storage;
        if (storage2 === void 0) {
          try {
            storage2 = doc.defaultView && doc.defaultView.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
          } catch (_) {
            storage2 = null;
          }
        }
        const by2 = (id) => doc.getElementById(id);
        const sourceSettings = by2("sourceSettings");
        const history = by2("history");
        const hostLatency = by2("hostLatency");
        const formatSetting = by2("formatSetting");
        const outputSettings = by2("outputSettings");
        const presets = by2("presets");
        const firstStart = isFirstStart(storage2);
        let dismissed = !firstStart;
        const ui = createOnboardingContent(doc);
        const definitions = [];
        if (sourceSettings) {
          definitions.push(["Quelle und Sequenz", 1, [sourceSettings], { closed: false, className: "pref-regular" }]);
        }
        const outputNodes = [formatSetting, outputSettings].filter(Boolean);
        if (outputNodes.length) {
          definitions.push(["Ausgabe", 1, outputNodes, { closed: false, className: "pref-regular" }]);
        }
        if (presets) {
          definitions.push(["Preset-Verwaltung", 2, [presets], { closed: true, className: "pref-rare" }]);
        }
        const diagNodes = [history, hostLatency].filter(Boolean);
        if (diagNodes.length) {
          definitions.push(["Protokoll und Diagnose", 2, diagNodes, { closed: true, className: "pref-rare" }]);
        }
        definitions.push([
          "Erste Schritte",
          firstStart ? 0 : 2,
          [ui.wrap],
          { closed: !firstStart, className: "pref-onboarding-block" }
        ]);
        const board = mountFn(root, definitions);
        function syncUi() {
          ui.wrap.dataset.state = dismissed ? "dismissed" : "active";
          ui.skipBtn.hidden = dismissed;
          ui.doneBtn.textContent = dismissed ? "Schlie\xDFen" : "Verstanden";
          const status2 = readOnboarding(storage2);
          if (dismissed) {
            ui.statusNote.hidden = false;
            ui.statusNote.textContent = status2 === "skipped" ? "\xDCbersprungen \u2013 \xFCber den Titel jederzeit wieder aufrufbar." : "Einf\xFChrung jederzeit \xFCber den Titel auf- und zuklappbar.";
          } else {
            ui.statusNote.hidden = true;
            ui.statusNote.textContent = "";
          }
        }
        function finish(reason) {
          const wasDismissed = dismissed;
          dismissed = true;
          writeOnboarding(storage2, reason);
          syncUi();
          const entry = board && board.blocks && board.blocks.get("Erste Schritte");
          if (entry) {
            entry.index = 2;
            entry.defaultClosed = true;
            if (!wasDismissed && board.lanes && board.lanes[2]) {
              board.lanes[2].append(entry.box);
            }
            entry.close(true);
            if (typeof board.save === "function") board.save();
          }
        }
        ui.doneBtn.addEventListener("click", () => {
          if (dismissed) {
            const entry = board && board.blocks && board.blocks.get("Erste Schritte");
            if (entry) {
              entry.close(true);
              if (typeof board.save === "function") board.save();
            }
            return;
          }
          finish("done");
        });
        ui.skipBtn.addEventListener("click", () => finish("skipped"));
        syncUi();
        return {
          board,
          isFirstStart: () => firstStart,
          isDismissed: () => dismissed,
          finish
        };
      }
      module.exports = {
        ONBOARDING_KEY,
        PREFS_LAYOUT_KEY,
        readOnboarding,
        writeOnboarding,
        hasExistingTrippyData,
        isFirstStart,
        mountPreferences
      };
    }
  });

  // src/workspace.js
  var require_workspace = __commonJS({
    "src/workspace.js"(exports, module) {
      var { drag: drag2, bounded: bounded2 } = require_drag();
      var { mountPreferences } = require_preferences();
      function node(tag, cls, text = "") {
        const n = document.createElement(tag);
        n.className = cls;
        n.textContent = text;
        return n;
      }
      function button(cls, label, text = "") {
        const b = node("button", cls, text);
        b.type = "button";
        b.title = label;
        b.setAttribute("aria-label", label);
        return b;
      }
      var EDIT = "layoutEditing";
      function editing() {
        var _a;
        return !!((_a = document.body) == null ? void 0 : _a.classList.contains(EDIT));
      }
      function setLayoutEdit(on) {
        var _a;
        try {
          (_a = document.body) == null ? void 0 : _a.classList.toggle(EDIT, !!on);
          const b = document.getElementById("layoutEdit");
          if (b) {
            b.setAttribute("aria-pressed", String(!!on));
            b.classList.toggle("active", !!on);
          }
        } catch {
        }
      }
      function bindLayoutEdit() {
        try {
          if (document.__trippyLayoutEdit) return;
          document.__trippyLayoutEdit = true;
          document.addEventListener("click", (e) => {
            var _a, _b;
            const b = (_b = (_a = e.target) == null ? void 0 : _a.closest) == null ? void 0 : _b.call(_a, "#layoutEdit");
            if (!b || b.disabled) return;
            e.preventDefault();
            setLayoutEdit(!editing());
          });
          document.addEventListener("keydown", (e) => {
            if (!e.defaultPrevented && e.key === "Escape" && editing() && document.getElementById("layoutEdit") && !document.querySelector(".dockGhost, #navRail.is-open, #mPreviewModal:not([hidden])")) setLayoutEdit(false);
          });
          setLayoutEdit(!document.getElementById("layoutEdit"));
        } catch {
        }
      }
      var LANE_LABEL = { top: "Oben \xB7 ganze Breite", left: "Links", right: "Rechts" };
      function moveable(handle, item, lanes, scroll, save2) {
        function insert(lane, before) {
          if (before === item) return;
          const positions = [...item.querySelectorAll("*")].filter((n) => n.scrollTop).map((n) => [n, n.scrollTop]);
          lane.insertBefore(item, before);
          for (const [n, y] of positions) n.scrollTop = y;
          save2();
        }
        handle.addEventListener("keydown", (e) => {
          if (!editing() || !e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const lane = item.parentElement;
          if (e.key === "ArrowUp" && item.previousElementSibling) insert(lane, item.previousElementSibling);
          if (e.key === "ArrowDown" && item.nextElementSibling) insert(lane, item.nextElementSibling.nextElementSibling);
          if (lanes.length > 1 && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
            const step = e.key === "ArrowLeft" ? -1 : 1;
            insert(lanes[(lanes.indexOf(lane) + step + lanes.length) % lanes.length], null);
          }
          handle.focus();
        });
        handle.addEventListener("pointerdown", (e) => {
          var _a;
          if (e.button !== 0 || e.isPrimary === false || !editing()) return;
          const id = e.pointerId;
          (_a = handle.setPointerCapture) == null ? void 0 : _a.call(handle, id);
          let pos, frame, ghost, destination;
          const board = lanes[0].parentElement;
          function clear() {
            for (const lane of lanes) {
              lane.classList.remove("dockEnd", "dockTarget");
              for (const n of lane.children) n.classList.remove("dockBefore");
            }
          }
          function mark() {
            clear();
            destination = null;
            const { clientX: x, clientY: y } = pos;
            const r = scroll.getBoundingClientRect();
            const inside = !(y < r.top - 15 || y > r.bottom + 15);
            if (inside) {
              const speed = y < r.top + 32 ? -8 : y > r.bottom - 32 ? 8 : 0;
              if (speed) {
                const last = scroll.scrollTop;
                scroll.scrollTop += speed;
                if (last !== scroll.scrollTop) frame = requestAnimationFrame(mark);
              }
              for (const lane of lanes) {
                const rect = lane.getBoundingClientRect();
                if (x < rect.left || x > rect.right || y < rect.top - 6 || y > rect.bottom + 6) continue;
                const before = [...lane.children].find((n) => {
                  const b = n.getBoundingClientRect();
                  const fromAbove = item.getBoundingClientRect().top < b.top && item.getBoundingClientRect().left === b.left;
                  return n !== item && y < b.top + (fromAbove ? 0 : b.height / 2);
                });
                (before || lane).classList.add(before ? "dockBefore" : "dockEnd");
                lane.classList.add("dockTarget");
                destination = { lane, before: before || null };
                break;
              }
            }
            const side = destination && ["top", "left", "right"].find((c) => destination.lane.classList.contains(c));
            ghost.textContent = item.dataset.dock + (side && LANE_LABEL[side] ? "  \u2192  " + LANE_LABEL[side] : "");
            ghost.classList.toggle("noTarget", !destination);
            ghost.style.left = Math.max(0, Math.min(x + 10, window.innerWidth - ghost.offsetWidth)) + "px";
            ghost.style.top = Math.min(y + 10, window.innerHeight - 42) + "px";
          }
          function move(m) {
            if (m.pointerId !== id) return;
            if (!ghost) {
              if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return;
              ghost = node("div", "dockGhost", item.dataset.dock);
              document.body.append(ghost);
              board.classList.add("docking");
              item.classList.add("inTransit");
            }
            pos = m;
            if (frame) cancelAnimationFrame(frame);
            mark();
          }
          function end(m) {
            if (m.pointerId !== void 0 && m.pointerId !== id) return;
            if (frame) cancelAnimationFrame(frame);
            handle.removeEventListener("pointermove", move);
            for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.removeEventListener(type, end);
            window.removeEventListener("blur", end);
            ghost == null ? void 0 : ghost.remove();
            clear();
            board.classList.remove("docking");
            item.classList.remove("inTransit");
            if (m.type === "pointerup" && destination) insert(destination.lane, destination.before);
          }
          handle.addEventListener("pointermove", move);
          for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, end);
          window.addEventListener("blur", end);
        });
      }
      function read(key) {
        try {
          return JSON.parse(localStorage.getItem(key)) || {};
        } catch {
          return {};
        }
      }
      function write(key, value) {
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch {
        }
      }
      function fineGroups(root) {
        bindLayoutEdit();
        const key = "trippy.focus.groups.v1", order = read(key).order;
        const save2 = () => write(key, { order: [...root.children].map((n) => n.dataset.dock) });
        for (const group of [...root.children]) {
          const grip = button("groupGrip", group.dataset.dock + " verschieben \xB7 \u2191 \u2193", "\u283F");
          group.prepend(grip);
          moveable(grip, group, [root], root.closest("#fine"), save2);
        }
        if (Array.isArray(order)) for (const name of order) {
          const group = [...root.children].find((x) => x.dataset.dock === name);
          if (group) root.append(group);
        }
      }
      function resize(handle, read2, set, save2, horizontal = false, reset = null) {
        let dirty = false;
        const finish = () => {
          if (dirty) save2();
          dirty = false;
        };
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, finish);
        window.addEventListener("blur", finish);
        drag2(handle, () => {
          const initial = read2();
          handle.classList.add("active");
          const off = () => {
            handle.classList.remove("active");
            window.removeEventListener("pointerup", off);
            window.removeEventListener("pointercancel", off);
          };
          window.addEventListener("pointerup", off);
          window.addEventListener("pointercancel", off);
          return (dx, dy) => {
            dirty = true;
            set(initial + (horizontal ? dx : dy));
          };
        });
        if (reset) handle.addEventListener("dblclick", (e) => {
          e.preventDefault();
          reset();
          save2();
        });
        handle.onkeydown = (e) => {
          if (reset && (e.key === "Home" || e.key === "Enter")) {
            e.preventDefault();
            reset();
            save2();
            return;
          }
          const keys = horizontal ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
          if (!keys.includes(e.key)) return;
          e.preventDefault();
          set(read2() + (e.key === keys[0] ? -20 : 20) * (e.shiftKey ? 3 : 1));
          save2();
        };
      }
      var RATIO = 54;
      var MIN_H = 124;
      var STEP_H = 80;
      function mount(root, definitions, footer = []) {
        var _a;
        bindLayoutEdit();
        const key = "trippy.focus." + root.id + ".v1";
        const board = node("div", "dockBoard"), lanes = ["top", "left", "right"].map((x) => node("div", "dockLane " + x));
        const split = button("dockSplit", "Spaltenbreite \xE4ndern \xB7 \u2190 \u2192 \xB7 Doppelklick: Standard");
        split.setAttribute("role", "separator");
        split.setAttribute("aria-orientation", "vertical");
        split.append(node("span", "dockSplitGrip"));
        const reset = button("dockReset", "Anordnung dieser Seite zur\xFCcksetzen", "UI zur\xFCcksetzen");
        const tools = node("div", "dockTools");
        tools.append(node("small", "", "\u283F  Bereiche ziehen: links, rechts oder oben ablegen \xB7 Esc beendet"), reset);
        board.append(lanes[0], lanes[1], split, lanes[2]);
        let ratio = RATIO;
        const blocks = /* @__PURE__ */ new Map();
        function save2() {
          const layout = lanes.map((l) => [...l.children].map((n) => ({ name: n.dataset.dock, closed: n.classList.contains("shut"), height: parseInt(n.style.height, 10) || null })));
          write(key, { layout, ratio });
        }
        function limits() {
          const total = board.clientWidth - (split.offsetWidth || 16);
          if (!(total > 0)) return { total: 0, lo: 15, hi: 85, single: false };
          const min = Math.max(200, Math.min(300, total * 0.25));
          return { total, lo: Math.max(15, 100 * min / total), hi: Math.min(85, 100 - 100 * min / total), single: total < 2 * min };
        }
        function apply() {
          const l = limits();
          board.classList.toggle("single", l.single);
          const shown2 = l.lo <= l.hi ? bounded2(ratio, l.lo, l.hi) : 50;
          board.style.setProperty("--first", shown2 + "fr");
          board.style.setProperty("--second", 100 - shown2 + "fr");
          split.setAttribute("aria-valuenow", String(Math.round(shown2)));
          split.setAttribute("aria-valuemin", String(Math.round(l.lo)));
          split.setAttribute("aria-valuemax", String(Math.round(l.hi)));
        }
        function width(v) {
          const l = limits();
          ratio = bounded2(Number.isFinite(v) ? v : RATIO, Math.min(l.lo, l.hi), Math.max(l.lo, l.hi));
          apply();
        }
        resize(split, () => lanes[1].getBoundingClientRect().width || lanes[1].offsetWidth, (v) => {
          const { total } = limits();
          if (total > 0) width(100 * v / total);
        }, save2, true, () => width(RATIO));
        try {
          if (typeof ResizeObserver === "function") new ResizeObserver(() => apply()).observe(board);
          else window.addEventListener("resize", apply);
        } catch {
          window.addEventListener("resize", apply);
        }
        for (const [name, index, contents, opts] of definitions) {
          let close2 = function(value) {
            box.classList.toggle("shut", value);
            fold2.textContent = value ? "\uFF0B" : "\u2212";
            fold2.setAttribute("aria-expanded", String(!value));
            grip.setAttribute("aria-expanded", String(!value));
            body.hidden = height.hidden = value;
            sizes.hidden = value;
            if (opts == null ? void 0 : opts.action) opts.action.hidden = value;
          }, natural2 = function() {
            return body.scrollHeight + title.offsetHeight + height.offsetHeight + 2;
          }, setHeight2 = function(v) {
            const max = Math.max(1600, Math.round((window.innerHeight || 800) * 3));
            const want = bounded2(v, MIN_H, max), full = natural2();
            if (full > MIN_H + 20 && want >= full) {
              box.style.height = "";
              box.classList.remove("sized");
              return;
            }
            box.style.height = want + "px";
            box.classList.add("sized");
          }, autoHeight2 = function() {
            box.style.height = "";
            box.classList.remove("sized");
          };
          var close = close2, natural = natural2, setHeight = setHeight2, autoHeight = autoHeight2;
          const box = node("div", "dockBlock"), title = node("div", "dockTitle"), body = node("div", "dockBody");
          box.dataset.dock = name;
          if (opts == null ? void 0 : opts.className) for (const cls of String(opts.className).split(/\s+/).filter(Boolean)) box.classList.add(cls);
          const defaultClosed = !!(opts == null ? void 0 : opts.closed);
          const grip = button("dockGrip", name + " ein- oder ausklappen \xB7 im Layoutmodus verschieben", name);
          const fold2 = button("dockFold", name + " ein- oder ausklappen"), height = button("dockHeight", "H\xF6he \xE4ndern \xB7 \u2191 \u2193 \xB7 Doppelklick: automatisch");
          const sizes = node("span", "dockSizes");
          const shrink = button("dockShrink", name + " kleiner", "\u25B4"), grow = button("dockGrow", name + " gr\xF6\xDFer", "\u25BE"), auto = button("dockAuto", name + " H\xF6he automatisch", "Auto");
          sizes.append(shrink, grow, auto);
          fold2.onclick = () => {
            close2(!body.hidden);
            save2();
          };
          grip.addEventListener("click", () => {
            if (editing()) return;
            close2(!body.hidden);
            save2();
          });
          shrink.onclick = () => {
            setHeight2(box.offsetHeight - STEP_H);
            save2();
          };
          grow.onclick = () => {
            setHeight2((parseInt(box.style.height, 10) || box.offsetHeight) + STEP_H);
            save2();
          };
          auto.onclick = () => {
            autoHeight2();
            save2();
          };
          title.append(grip, sizes, fold2);
          if (opts == null ? void 0 : opts.action) title.insertBefore(opts.action, sizes);
          body.append(...contents);
          box.append(title, body, height);
          blocks.set(name, { box, index, close: close2, defaultClosed });
          moveable(grip, box, lanes, root, save2);
          resize(height, () => box.offsetHeight, setHeight2, save2, false, autoHeight2);
        }
        function restore(data) {
          width(Number.isFinite(data.ratio) ? data.ratio : RATIO);
          const rest = new Map(blocks);
          lanes.forEach((lane, i) => {
            var _a2;
            const list = (_a2 = data.layout) == null ? void 0 : _a2[i];
            if (!Array.isArray(list)) return;
            for (const entry of list) {
              const block = rest.get(entry == null ? void 0 : entry.name);
              if (!block) continue;
              block.close(entry.closed === true);
              const h = Number.isFinite(entry.height) ? bounded2(entry.height, MIN_H, 4800) : 0;
              block.box.style.height = h ? h + "px" : "";
              block.box.classList.toggle("sized", !!h);
              lane.append(block.box);
              rest.delete(entry.name);
            }
          });
          for (const { box, index, close: close2, defaultClosed } of rest.values()) {
            box.style.height = "";
            box.classList.remove("sized");
            close2(!!defaultClosed);
            lanes[index].append(box);
          }
          apply();
        }
        root.replaceChildren(tools, board, ...footer.filter(Boolean));
        const saved = read(key);
        if (saved == null ? void 0 : saved.layout) {
          for (const lane of saved.layout) {
            if (!Array.isArray(lane)) continue;
            for (const e of lane) if (e && e.name === "Wellenform \xB7 A3") e.name = "Wellenform \xB7 ab A3";
          }
        }
        if (root.id === "sounds" && Array.isArray((_a = saved.layout) == null ? void 0 : _a[0]) && !saved.layout.some((lane) => Array.isArray(lane) && lane.some((e) => (e == null ? void 0 : e.name) === "Wellenform \xB7 ab A3"))) {
          saved.layout[0].unshift({ name: "Wellenform \xB7 ab A3" });
        }
        restore(saved);
        reset.onclick = () => {
          restore({});
          root.scrollTop = 0;
          save2();
        };
        return { lanes, blocks, save: save2, restore };
      }
      function libraries() {
        const q = (s2) => document.querySelector(s2), by2 = (id) => document.getElementById(id);
        const row2 = (id) => by2(id).parentElement;
        mountPreferences(by2("preferences"), mount);
        const detail = (id, text) => {
          const hint = node("small", "dockHint", text);
          const update2 = () => hint.hidden = !by2(id).hidden;
          new MutationObserver(update2).observe(by2(id), { attributes: true, attributeFilter: ["hidden"] });
          update2();
          return [hint, by2(id)];
        };
        mount(by2("effects"), [
          ["Abspielkopf", 0, [q(".effects-bar"), q(".effects-target-bar")], { className: "playheadBlock" }],
          ["Zoom", 1, [q('[data-section="zoom"]')]],
          ["Effekt-Presets", 1, [q('[data-section="effect-presets"]')]],
          ["Effekte", 2, [q('[data-section="effect"]')]],
          ["Zeit-Effekte", 2, [q('[data-section="time"]')]],
          ["Stimme", 2, [q('[data-section="voice"]')]],
          ["Verlauf", 2, [q('[data-section="zoom-history"]')]]
        ]);
        function tools(label, ...controls) {
          const group = node("details", "libraryTools");
          group.append(node("summary", "", label), ...controls);
          return group;
        }
        const filters = node("div", "mFilters");
        filters.id = "mFilters";
        filters.hidden = true;
        filters.append(row2("mSearch"), row2("mType"), by2("mQuick"));
        const toggle = node("button", "", "Suche & Filter");
        toggle.id = "mFilterToggle";
        toggle.setAttribute("aria-controls", filters.id);
        toggle.setAttribute("aria-expanded", "false");
        toggle.onclick = () => {
          filters.hidden = !filters.hidden;
          toggle.setAttribute("aria-expanded", String(!filters.hidden));
          if (!filters.hidden) by2("mSearch").focus();
        };
        mount(by2("memes"), [
          ["Meme-Bibliothek", 1, [filters, by2("mGrid"), by2("mEmpty"), by2("mPages")], { action: toggle }],
          ["Platzierung \xB7 V11", 2, [...detail("mOptions", "W\xE4hle ein Meme aus der Bibliothek."), by2("mLive")]],
          ["Discord", 2, [by2("mDiscordBar")]],
          ["Verwaltung", 2, [
            tools("Import", by2("mFirst"), by2("mSync")),
            tools("KI \xB7 Tags und \xE4hnliche Memes", by2("mAi")),
            row2("mClean"),
            row2("mClean").nextElementSibling,
            by2("mPath")
          ], { closed: true }]
        ], [by2("mInsert")]);
        mount(by2("sounds"), [
          ["Wellenform \xB7 ab A3", 0, detail("sOptions", "W\xE4hle einen Sound aus der Bibliothek.")],
          ["Sound-Bibliothek", 1, [row2("sSearch"), by2("sQuick"), by2("sList"), by2("sEmpty"), by2("sPages")]],
          ["Verwaltung", 2, [tools("Import", by2("sFirst"), by2("sSync")), row2("sOpen"), row2("sOpen").nextElementSibling, by2("sPath")], { closed: true }]
        ], [by2("sInsert")]);
        mount(by2("assets"), [
          ["Deadlock Essentials", 1, [by2("aLibrary")]],
          ["Platzierung \xB7 V12", 2, [...detail("aDetail", "W\xE4hle ein Asset aus der Bibliothek."), by2("aLive")]],
          ["Verwaltung", 2, [row2("aManage"), by2("aPackages"), row2("aReload"), by2("aPath")]]
        ], [by2("aInsert")]);
      }
      module.exports = { libraries, fineGroups, mount, setLayoutEdit, layoutEditing: editing, resetGroups: () => write("trippy.focus.groups.v1", {}) };
    }
  });

  // src/focus.js
  var require_focus = __commonJS({
    "src/focus.js"(exports, module) {
      var { drag: drag2, bounded: bounded2 } = require_drag();
      var navigation = require_navigation();
      var key = "trippy.focus.short.v1";
      var defaults = () => {
        var _a, _b;
        return {
          split: 46,
          flipped: false,
          sections: ["Item-Box"],
          crops: [],
          fine: (_b = (_a = window.matchMedia) == null ? void 0 : _a.call(window, "(min-width: 700px)").matches) != null ? _b : false
        };
      };
      function preferences() {
        const state2 = defaults();
        try {
          const saved = JSON.parse(localStorage.getItem(key));
          if (saved && typeof saved === "object") {
            for (const k of ["flipped", "fine"]) if (typeof saved[k] === "boolean") state2[k] = saved[k];
            for (const k of ["sections", "crops"]) if (Array.isArray(saved[k])) state2[k] = saved[k].filter((x) => typeof x === "string");
            if (Number.isFinite(saved.split)) state2.split = bounded2(saved.split, 25, 75);
            for (const id of ["editing", "finePane"]) if (Number.isFinite(saved[id])) state2[id] = bounded2(saved[id], 180, 1600);
          }
        } catch (_) {
        }
        return state2;
      }
      var state = preferences();
      var sections = new Set(state.sections);
      function save2() {
        state.sections = [...sections];
        try {
          localStorage.setItem(key, JSON.stringify(state));
        } catch (_) {
        }
      }
      function crop(parent, name) {
        const box = document.createElement("details");
        box.className = "crop";
        box.dataset.crop = name;
        box.open = state.crops.includes(name);
        box.innerHTML = "<summary>Zuschnitt <small>Crop \xB7 Pixel</small></summary>";
        box.addEventListener("toggle", () => {
          if (!box.isConnected || box.open === state.crops.includes(name)) return;
          state.crops = state.crops.filter((x) => x !== name);
          if (box.open) state.crops.push(name);
          save2();
        });
        parent.appendChild(box);
        return box;
      }
      function mount(setFine2, render2) {
        const by2 = (id) => document.getElementById(id);
        const columns = by2("columns"), divider = by2("divider"), panes = [by2("editing"), by2("finePane")];
        function paint() {
          columns.classList.toggle("flipped", state.flipped);
          columns.style.setProperty("--left", state.split + "fr");
          columns.style.setProperty("--right", 100 - state.split + "fr");
          divider.setAttribute("aria-valuenow", Math.round(state.split));
          by2("finePane").hidden = !state.fine;
          divider.hidden = !state.fine;
          by2("swapPanes").disabled = !state.fine;
          setFine2(state.fine);
          for (const pane of panes) pane.style.height = state[pane.id] ? state[pane.id] + "px" : "";
        }
        function toggle() {
          var _a, _b, _c;
          state.fine = !state.fine;
          paint();
          if (state.fine && ((_a = window.matchMedia) == null ? void 0 : _a.call(window, "(max-width: 699px)").matches))
            (_c = (_b = by2("finePane")).scrollIntoView) == null ? void 0 : _c.call(_b, { block: "start" });
          if (!state.fine) by2("fineButton").focus();
          save2();
        }
        by2("fineButton").onclick = toggle;
        by2("closeFine").onclick = toggle;
        function flip() {
          state.flipped = !state.flipped;
          state.split = 100 - state.split;
          paint();
          save2();
        }
        by2("swapPanes").onclick = flip;
        by2("resetLayout").onclick = () => {
          require_workspace().resetGroups();
          state = defaults();
          sections.clear();
          state.sections.forEach((x) => sections.add(x));
          paint();
          render2();
          save2();
        };
        function adjustable(handle, axis, read, set) {
          let dirty = false;
          function finish() {
            if (dirty) save2();
            dirty = false;
          }
          for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, finish);
          window.addEventListener("blur", finish);
          drag2(handle, () => {
            const start = read();
            return (dx, dy) => {
              dirty = true;
              set(start + (axis === "x" ? 100 * dx / Math.max(1, columns.clientWidth - divider.offsetWidth) : dy));
            };
          });
          handle.onkeydown = (e) => {
            const keys = axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
            if (!keys.includes(e.key)) return;
            e.preventDefault();
            set(read() + (keys.indexOf(e.key) ? 1 : -1) * (axis === "x" ? 3 : 20));
            save2();
          };
        }
        divider.addEventListener("dblclick", () => {
          state.split = defaults().split;
          paint();
          save2();
        });
        adjustable(divider, "x", () => state.split, (n) => {
          const limit = Math.min(50, Math.max(25, 27e3 / Math.max(1, columns.clientWidth - divider.offsetWidth)));
          state.split = bounded2(n, limit, 100 - limit);
          paint();
        });
        for (const pane of panes) {
          const handle = pane.querySelector(".heightGrip"), title = pane.querySelector(".paneTitle");
          handle.addEventListener("dblclick", () => {
            delete state[pane.id];
            paint();
            save2();
          });
          adjustable(handle, "y", () => pane.offsetHeight, (n) => {
            state[pane.id] = bounded2(n, 180, 1600);
            pane.style.height = state[pane.id] + "px";
          });
          const target = panes.find((x) => x !== pane);
          title.addEventListener("pointerdown", (e) => {
            var _a;
            if (!require_workspace().layoutEditing() || !state.fine || e.button !== 0 || e.target.closest("button")) return;
            const id = e.pointerId;
            (_a = title.setPointerCapture) == null ? void 0 : _a.call(title, id);
            function over(m) {
              const r = target.getBoundingClientRect();
              return m.clientX >= r.left && m.clientX <= r.right && m.clientY >= r.top && m.clientY <= r.bottom;
            }
            function move(m) {
              if (m.pointerId === id) target.classList.toggle("dropTarget", over(m));
            }
            function end(m) {
              if (m.pointerId !== id) return;
              target.classList.remove("dropTarget");
              title.removeEventListener("pointermove", move);
              for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) title.removeEventListener(type, end);
              if (m.type === "pointerup" && over(m)) flip();
            }
            title.addEventListener("pointermove", move);
            for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) title.addEventListener(type, end);
          });
        }
        navigation.mount();
        paint();
      }
      module.exports = { mount, crop, sections, save: save2 };
    }
  });

  // src/core/audio-tracks.js
  var require_audio_tracks = __commonJS({
    "src/core/audio-tracks.js"(exports, module) {
      var OBS = { voice: 2, mix: 1 };
      var label = (index) => "A" + (index + 1);
      function detect(layout) {
        const occupied = Array.isArray(layout == null ? void 0 : layout.occupied) ? layout.occupied : [];
        if (occupied.length < 2) return { mode: "whole" };
        if (layout.parallel && occupied.join() === "0,1,2") return { mode: "split", ...OBS };
        return { mode: "ask" };
      }
      function sourceKey(source) {
        var _a;
        const l = source == null ? void 0 : source.audioLayout;
        return [source == null ? void 0 : source.projectId, source == null ? void 0 : source.path, (_a = l == null ? void 0 : l.occupied) == null ? void 0 : _a.join(), !!(l == null ? void 0 : l.parallel)].join("|");
      }
      function validate(choice, layout) {
        if (!choice || choice.mode === "ask")
          throw Error("Tonspuren sind nicht eindeutig. Unter \u201ETonspuren\u201C die Stimme w\xE4hlen oder \u201EGesamtton\u201C einstellen.");
        if (choice.mode === "whole") return null;
        const has = (n) => layout.occupied.includes(n);
        const mix = Number.isInteger(choice.mix) ? choice.mix : null;
        if (!has(choice.voice)) throw Error("Die gew\xE4hlte Stimmspur ist in der Quelle leer.");
        if (mix !== null && !has(mix)) throw Error("Die gew\xE4hlte Stream-Mix-Spur ist in der Quelle leer.");
        if (mix === choice.voice) throw Error("Stimme und Stream Mix m\xFCssen verschiedene Spuren sein.");
        return { voice: choice.voice, mix, occupied: layout.occupied.slice() };
      }
      function describe(choice, layout) {
        if (choice.mode === "ask") return "Nicht eindeutig. Bitte die Stimmspur w\xE4hlen.";
        if (choice.mode === "whole") return "Der Short bekommt den Gesamtton auf A1.";
        const game = layout.occupied.filter((n) => n !== choice.voice && n !== choice.mix).map(label);
        return (game.length ? game.join(" + ") + " \u2192 A1 Gameplay \xB7 " : "") + label(choice.voice) + " \u2192 A2 Stimme" + (Number.isInteger(choice.mix) ? " \xB7 " + label(choice.mix) + " \u2192 A6 Stream Mix" : "");
      }
      module.exports = { detect, sourceKey, validate, describe, label };
    }
  });

  // src/live-sync.js
  var require_live_sync = __commonJS({
    "src/live-sync.js"(exports, module) {
      var INTERVAL_MS = 60;
      function liveSync(apply, report, idle = () => {
      }, options = {}) {
        const throttle = options.interval > 0 ? options.interval : 0;
        let target = null, pending = null, timer = null, active = null, hinted = false, epoch = 0, lastEnd = 0;
        function schedule() {
          if (!pending || active || timer !== null) return;
          const wait = throttle ? Math.max(0, lastEnd + throttle - Date.now()) : INTERVAL_MS;
          timer = setTimeout(start, wait);
        }
        function start() {
          clearTimeout(timer);
          timer = null;
          if (!pending || active) return;
          const settings = pending;
          const runEpoch = epoch;
          const runTarget = target;
          pending = null;
          active = apply(settings, runTarget).then((message) => {
            if (runEpoch === epoch && !pending) report(message);
          }).catch((error) => {
            if (runEpoch === epoch) report(error.message, true);
          }).finally(() => {
            active = null;
            lastEnd = Date.now();
            schedule();
          });
        }
        return {
          bind(sequence) {
            epoch++;
            clearTimeout(timer);
            timer = null;
            pending = null;
            target = sequence;
            hinted = false;
          },
          get bound() {
            return !!target;
          },
          edit(settings) {
            if (!target) {
              if (!hinted) {
                hinted = true;
                idle();
              }
              return;
            }
            pending = settings;
            if (throttle) {
              schedule();
              return;
            }
            clearTimeout(timer);
            timer = null;
            schedule();
          },
          async flush() {
            while (active || pending) {
              start();
              await active;
            }
          }
        };
      }
      module.exports = { liveSync };
    }
  });

  // src/core/zoom.js
  var require_zoom = __commonJS({
    "src/core/zoom.js"(exports, module) {
      var ZOOMS_KEY = "trippy.zooms.v1";
      var PREFS_KEY = "trippy.effects.prefs.v1";
      var EFFECT_PRESETS_KEY = "trippy.effects.presets.v1";
      var TARGET_PREFS_KEY = "trippy.effects.target.v1";
      var LIMITS = {
        minStrength: 5,
        maxStrength: 100,
        minDuration: 0.1,
        maxDuration: 5,
        minClipRemaining: 0.05
      };
      var EFFECTS = [
        {
          id: "punch-in",
          name: "Punch-In",
          role: "game",
          defaultTrack: 2,
          trackLabel: "V6 (Gameplay)",
          strength: 20,
          duration: 0.5,
          group: "zoom",
          param: "scale",
          mode: "punch",
          description: "Harter Sprung auf +St\xE4rke, halten, hart zur\xFCck."
        },
        {
          id: "smooth-zoom",
          name: "Smooth Zoom",
          role: "game",
          defaultTrack: 2,
          trackLabel: "V6 (Gameplay)",
          strength: 15,
          duration: 1,
          group: "zoom",
          param: "scale",
          mode: "smooth",
          rampInRatio: 0.3,
          rampOutRatio: 0.3,
          description: "Weich rein, halten, weich zur\xFCck."
        },
        {
          id: "reaction-zoom",
          name: "Reaction Zoom",
          role: "face",
          defaultTrack: 1,
          trackLabel: "V2 (Facecam)",
          strength: 25,
          duration: 1,
          group: "zoom",
          param: "scale",
          mode: "smooth",
          rampInRatio: 0.15,
          rampOutRatio: 0.15,
          description: "Schnell rein, halten, schnell zur\xFCck auf Facecam."
        },
        {
          id: "shake",
          name: "Shake",
          role: "game",
          defaultTrack: 2,
          trackLabel: "V6 (Gameplay)",
          group: "effect",
          param: "position",
          mode: "shake",
          strength: 3,
          duration: 0.4,
          strengthLabel: "Ausschlag (%)",
          limits: { minStrength: 0.5, maxStrength: 20, minDuration: 0.1, maxDuration: 2 },
          description: "Bild wackelt um die Ausgangsposition und kommt zur Ruhe."
        },
        {
          id: "pop",
          name: "Pop",
          role: "game",
          defaultTrack: 2,
          trackLabel: "V6 (Gameplay)",
          group: "effect",
          param: "scale",
          mode: "pop",
          strength: 12,
          duration: 0.35,
          limits: { minStrength: 2, maxStrength: 50, minDuration: 0.15, maxDuration: 1.5 },
          description: "Kurz aufploppen, leicht zur\xFCckfedern, wieder 100 %."
        },
        {
          id: "flash",
          name: "Flash",
          role: "flash",
          defaultTrack: 11,
          trackLabel: "V12 (Flash)",
          group: "effect",
          param: "opacity",
          mode: "flash",
          strength: 80,
          duration: 0.3,
          strengthLabel: "Helligkeit (%)",
          limits: { minStrength: 10, maxStrength: 100, minDuration: 0.1, maxDuration: 2 },
          description: "Wei\xDFer Blitz \xFCber dem ganzen Bild, blendet aus."
        },
        {
          id: "flash-pulse",
          name: "Dreifach-Flash",
          role: "flash",
          defaultTrack: 11,
          trackLabel: "V12 (Flash)",
          group: "effect",
          param: "opacity",
          mode: "flash",
          strength: 55,
          duration: 1.5,
          steps: 3,
          duty: 55,
          strengthLabel: "Helligkeit (%)",
          limits: { minStrength: 10, maxStrength: 100, minDuration: 0.3, maxDuration: 5 },
          description: "Mehrstufige Lichtimpulse mit einstellbarer Anzahl, Intensit\xE4t und Timing. Enth\xE4lt blinkendes Licht."
        }
      ];
      var limitsOf = (effect) => Object.assign({}, LIMITS, effect && effect.limits || {});
      var paramOf = (record) => record && record.param || "scale";
      var round6 = (v) => Math.round(v * 1e6) / 1e6;
      function getEffect(id) {
        return EFFECTS.find((e) => e.id === id) || null;
      }
      function validateParams(effectId, strength, duration) {
        const effect = getEffect(effectId);
        if (!effect) throw Error("Unbekannter Effekt: " + effectId);
        const L = limitsOf(effect);
        const num = (v) => String(v).replace(".", ",");
        const numDur = (v) => {
          const str = String(v);
          const dec = str.includes(".") ? str.split(".")[1].length : 0;
          return dec > 1 ? str.replace(".", ",") : Number(v).toFixed(1).replace(".", ",");
        };
        const s2 = Number(strength);
        const d = Number(duration);
        if (!Number.isFinite(s2) || s2 < L.minStrength || s2 > L.maxStrength) {
          throw Error(
            `${effect.name}: St\xE4rke muss zwischen ${num(L.minStrength)} % und ${num(L.maxStrength)} % liegen.`
          );
        }
        if (!Number.isFinite(d) || d < L.minDuration || d > L.maxDuration) {
          throw Error(
            `${effect.name}: Dauer muss zwischen ${numDur(L.minDuration)} s und ${numDur(L.maxDuration)} s liegen.`
          );
        }
        return { effect, strength: round6(s2), duration: round6(d) };
      }
      function checkOverlap(existing, start, end, trackIndex, param) {
        const eps = 1e-3;
        for (const z of existing || []) {
          if (trackIndex !== void 0 && z.trackIndex !== trackIndex) continue;
          if (param !== void 0 && paramOf(z) !== param) continue;
          const overlap = Math.min(end, z.timelineEnd) - Math.max(start, z.timelineStart);
          if (overlap > eps) {
            return z;
          }
        }
        return null;
      }
      function keepKeysFor(items, rec) {
        const out = [];
        if (!rec) return out;
        const param = paramOf(rec);
        for (const z of items || []) {
          if (!z) continue;
          if (rec.id !== void 0 && z.id === rec.id) continue;
          if (rec.trackIndex !== void 0 && z.trackIndex !== rec.trackIndex) continue;
          if (paramOf(z) === "time") continue;
          if (paramOf(z) !== param) continue;
          for (const k of z.keys || []) {
            const t = typeof k === "number" ? k : k && typeof k === "object" && typeof k.time === "number" ? k.time : NaN;
            if (Number.isFinite(t)) out.push(t);
          }
        }
        return out;
      }
      function cropAnchor(rect) {
        if (!Array.isArray(rect) || rect.length < 4) return null;
        const [l, t, w, h] = rect.map(Number);
        if (![l, t, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
        return [round6(l + w / 2), round6(t + h / 2)];
      }
      function formatTimecode(sec, fps = 60) {
        const rate = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 60;
        const totalFrames = Math.max(0, Math.round((Number(sec) || 0) * rate));
        const ff = totalFrames % rate;
        const totalSec = Math.floor(totalFrames / rate);
        const ss = totalSec % 60;
        const mm = Math.floor(totalSec / 60) % 60;
        const hh = Math.floor(totalSec / 3600);
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
      }
      var SHAKE_PATTERN = [[1, 0.35], [-0.8, -0.6], [0.55, 0.9], [-1, 0.15], [0.3, -0.95], [-0.45, 0.7], [0.9, -0.3], [-0.6, -0.8]];
      function shakeKeys(start, duration, strength, freq = 24) {
        const hz = Number.isFinite(Number(freq)) ? Math.max(8, Math.min(40, Math.round(Number(freq)))) : 24;
        const steps = Math.max(3, Math.round(duration * hz));
        const amp = strength / 100;
        const keys = [{ time: start, value: [0, 0], interp: "linear" }];
        for (let i = 1; i < steps; i++) {
          const decay = 1 - i / steps;
          const [px, py] = SHAKE_PATTERN[(i - 1) % SHAKE_PATTERN.length];
          keys.push({ time: round6(start + duration * i / steps), value: [round6(px * amp * decay), round6(py * amp * decay * 0.6)], interp: "linear" });
        }
        keys.push({ time: round6(start + duration), value: [0, 0], interp: "linear" });
        return keys;
      }
      function planZoom(opts) {
        const { effect, strength, duration } = validateParams(
          opts.effectId,
          opts.strength,
          opts.duration
        );
        const trackIndex = opts.trackIndex !== void 0 ? opts.trackIndex : effect.defaultTrack;
        const trackName = "V" + (trackIndex + 1);
        const clip = opts.clip;
        if (!clip || ![clip.start, clip.end, clip.inPoint].every(Number.isFinite) || clip.end <= clip.start) {
          throw Error(`Kein g\xFCltiger Clip auf ${trackName} gefunden.`);
        }
        const playhead = Number(opts.playhead);
        if (!Number.isFinite(playhead)) {
          throw Error("Playhead-Position konnte nicht gelesen werden.");
        }
        if (playhead < clip.start - 1e-3 || playhead >= clip.end - 1e-3) {
          throw Error(`Playhead liegt au\xDFerhalb des Clips auf ${trackName}.`);
        }
        const fps = Number.isFinite(opts.fps) && opts.fps > 0 ? opts.fps : 60;
        const frameStep = 1 / fps;
        const remaining = clip.end - playhead;
        const minRequired = Math.max(LIMITS.minClipRemaining, frameStep * 2);
        if (remaining < minRequired) {
          throw Error(
            `Clip auf ${trackName} ist ab dem Playhead zu kurz f\xFCr einen Zoom (Restdauer ${remaining.toFixed(2).replace(".", ",")} s).`
          );
        }
        let actualDuration = duration;
        let shortened = false;
        if (actualDuration > remaining) {
          actualDuration = round6(remaining);
          shortened = true;
        }
        const timelineStart = round6(playhead);
        const timelineEnd = round6(playhead + actualDuration);
        const conflict = checkOverlap(
          opts.existing,
          timelineStart,
          timelineEnd,
          trackIndex,
          effect.param
        );
        if (conflict) {
          throw Error(
            `\xDCberschneidung auf ${trackName} mit vorhandenem ${conflict.label || "Effekt"} (${formatTimecode(conflict.timelineStart, fps)}). Playhead versetzen oder den vorherigen Effekt r\xFCckg\xE4ngig machen.`
          );
        }
        const clipStart = effect.mode === "flash" ? 0 : round6(playhead - clip.start + clip.inPoint);
        const clipEnd = round6(clipStart + actualDuration);
        const peak = round6(100 + strength);
        let keys;
        const flashSteps = effect.id === "flash-pulse" ? Math.max(2, Math.min(6, Math.round(Number(opts.steps) || effect.steps || 3))) : void 0;
        const flashDuty = effect.id === "flash-pulse" ? Math.max(20, Math.min(85, Math.round(Number(opts.duty) || effect.duty || 55))) : void 0;
        const shakeFreq = effect.mode === "shake" ? Math.max(8, Math.min(40, Math.round(Number(opts.freq) || 24))) : void 0;
        const easeMode = effect.mode === "smooth" ? ["linear", "smooth", "bounce"].includes(opts.ease) ? opts.ease : "smooth" : void 0;
        if (effect.mode === "shake") {
          keys = shakeKeys(clipStart, actualDuration, strength, shakeFreq);
        } else if (effect.mode === "pop") {
          const under = round6(100 - strength * 0.25);
          keys = [
            { time: clipStart, value: 100, interp: "bezier" },
            { time: round6(clipStart + actualDuration * 0.35), value: peak, interp: "bezier" },
            { time: round6(clipStart + actualDuration * 0.7), value: under, interp: "bezier" },
            { time: clipEnd, value: 100, interp: "bezier" }
          ];
        } else if (effect.id === "flash-pulse") {
          if (shortened) throw Error(`F\xFCr ${flashSteps} Impulse die Dauer verk\xFCrzen oder den Abspielkopf fr\xFCher setzen.`);
          const dutyFrac = flashDuty / 100;
          const riseFrac = round6(Math.max(0.05, dutyFrac * 0.27));
          const fallFrac = round6(Math.min(0.95, dutyFrac));
          keys = [{ time: 0, value: 0, interp: "linear" }];
          for (let i = 0; i < flashSteps; i++) {
            for (const [phase, value] of [[riseFrac, strength], [fallFrac, 0], [1, 0]]) {
              keys.push({ time: round6((i + phase) * actualDuration / flashSteps), value, interp: "linear" });
            }
          }
        } else if (effect.mode === "flash") {
          keys = [
            { time: clipStart, value: 0, interp: "linear" },
            { time: round6(clipStart + Math.min(actualDuration * 0.15, 0.05)), value: strength, interp: "linear" },
            { time: clipEnd, value: 0, interp: "linear" }
          ];
        } else if (effect.mode === "punch") {
          const eps = round6(Math.min(1e-3, actualDuration / 10));
          keys = [
            { time: clipStart, value: 100, interp: "hold" },
            { time: round6(clipStart + eps), value: peak, interp: "hold" },
            { time: round6(clipEnd - eps), value: peak, interp: "hold" },
            { time: clipEnd, value: 100, interp: "linear" }
          ];
        } else {
          const rampIn = round6(actualDuration * effect.rampInRatio);
          const rampOut = round6(actualDuration * effect.rampOutRatio);
          const interp = easeMode === "linear" ? "linear" : "bezier";
          if (easeMode === "bounce") {
            const overshoot = round6(100 + strength * 1.18);
            const midIn = round6(clipStart + rampIn * 0.7);
            const midOut = round6(clipEnd - rampOut * 0.3);
            keys = [
              { time: clipStart, value: 100, interp: "bezier" },
              { time: midIn, value: overshoot, interp: "bezier" },
              { time: round6(clipStart + rampIn), value: peak, interp: "bezier" },
              { time: round6(clipEnd - rampOut), value: peak, interp: "bezier" },
              { time: midOut, value: round6(100 - strength * 0.1), interp: "bezier" },
              { time: clipEnd, value: 100, interp: "bezier" }
            ];
          } else {
            keys = [
              { time: clipStart, value: 100, interp },
              { time: round6(clipStart + rampIn), value: peak, interp },
              { time: round6(clipEnd - rampOut), value: peak, interp },
              { time: clipEnd, value: 100, interp }
            ];
          }
        }
        return {
          effectId: effect.id,
          label: effect.name,
          role: effect.role,
          group: effect.group,
          param: effect.param,
          trackIndex,
          trackName,
          strength,
          duration: actualDuration,
          requestedDuration: duration,
          shortened,
          timelineStart,
          timelineEnd,
          clipStart,
          clipEnd,
          keys,
          anchor: opts.anchor || null,
          clipNodeId: clip.nodeId || "",
          ...flashSteps !== void 0 ? { steps: flashSteps, duty: flashDuty } : {},
          ...shakeFreq !== void 0 ? { freq: shakeFreq } : {},
          ...easeMode !== void 0 ? { ease: easeMode } : {}
        };
      }
      function readZooms(storage2 = globalThis.localStorage) {
        if (!storage2) return [];
        try {
          const raw = storage2.getItem(ZOOMS_KEY);
          if (!raw) return [];
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
          if (parsed && parsed.version === 1 && Array.isArray(parsed.items)) {
            return parsed.items;
          }
          return [];
        } catch (e) {
          return [];
        }
      }
      function saveZooms(items, storage2 = globalThis.localStorage) {
        if (!storage2) return;
        storage2.setItem(ZOOMS_KEY, JSON.stringify({ version: 1, items }));
      }
      function zoomsForSequence(items, projectId, seqId) {
        return (items || []).filter(
          (z) => z.projectId === projectId && z.seqId === seqId
        );
      }
      function addZoomRecord(record, storage2 = globalThis.localStorage) {
        const items = readZooms(storage2);
        items.push(record);
        saveZooms(items, storage2);
        return items;
      }
      function removeZoomRecord(id, storage2 = globalThis.localStorage) {
        const items = readZooms(storage2).filter((z) => z.id !== id);
        saveZooms(items, storage2);
        return items;
      }
      function updateZoomRecord(id, patch, storage2 = globalThis.localStorage) {
        const items = readZooms(storage2).map((z) => z.id === id ? { ...z, ...patch } : z);
        saveZooms(items, storage2);
        return items;
      }
      function readPrefs(storage2 = globalThis.localStorage) {
        const defaults = {};
        for (const e of EFFECTS) {
          defaults[e.id] = {
            strength: e.strength,
            duration: e.duration,
            ...e.id === "flash-pulse" ? { steps: e.steps || 3, duty: e.duty || 55 } : {},
            ...e.mode === "shake" ? { freq: 24 } : {},
            ...e.mode === "smooth" ? { ease: "smooth" } : {}
          };
        }
        if (!storage2) return defaults;
        try {
          const raw = storage2.getItem(PREFS_KEY);
          if (!raw) return defaults;
          const parsed = JSON.parse(raw);
          const data = parsed && parsed.version === 1 ? parsed.values : parsed;
          if (!data || typeof data !== "object") return defaults;
          for (const e of EFFECTS) {
            const entry = data[e.id];
            if (!entry || typeof entry !== "object") continue;
            try {
              const clean = validateParams(e.id, entry.strength, entry.duration);
              defaults[e.id] = {
                ...defaults[e.id],
                strength: clean.strength,
                duration: clean.duration
              };
              if (e.id === "flash-pulse") {
                const st = Math.round(Number(entry.steps));
                if (st >= 2 && st <= 6) defaults[e.id].steps = st;
                const du = Math.round(Number(entry.duty));
                if (du >= 20 && du <= 85) defaults[e.id].duty = du;
              }
              if (e.mode === "shake") {
                const fq = Math.round(Number(entry.freq));
                if (fq >= 8 && fq <= 40) defaults[e.id].freq = fq;
              }
              if (e.mode === "smooth" && ["linear", "smooth", "bounce"].includes(entry.ease)) {
                defaults[e.id].ease = entry.ease;
              }
            } catch (ignore) {
            }
          }
        } catch (ignore) {
        }
        return defaults;
      }
      function savePrefs(prefs, storage2 = globalThis.localStorage) {
        if (!storage2) return;
        storage2.setItem(PREFS_KEY, JSON.stringify({ version: 1, values: prefs }));
      }
      function readTargetPrefs(storage2 = globalThis.localStorage) {
        const def = { target: "auto", keepGameplay: false, anchor: "auto" };
        if (!storage2) return def;
        try {
          const raw = storage2.getItem(TARGET_PREFS_KEY);
          if (!raw) return def;
          const p = JSON.parse(raw);
          return {
            target: ["auto", "game", "face", "overlay", "all"].includes(p.target) ? p.target : "auto",
            keepGameplay: !!p.keepGameplay,
            anchor: ["auto", "center", "facecam"].includes(p.anchor) ? p.anchor : "auto"
          };
        } catch (_) {
          return def;
        }
      }
      function saveTargetPrefs(t, storage2 = globalThis.localStorage) {
        if (!storage2) return;
        storage2.setItem(TARGET_PREFS_KEY, JSON.stringify(t));
      }
      function sanitizePresetValues(values) {
        const out = {};
        for (const e of EFFECTS) {
          const entry = values && values[e.id];
          if (!entry || typeof entry !== "object") continue;
          try {
            const clean = validateParams(e.id, entry.strength, entry.duration);
            out[e.id] = { strength: clean.strength, duration: clean.duration };
            if (e.id === "flash-pulse") {
              const st = Math.round(Number(entry.steps));
              if (st >= 2 && st <= 6) out[e.id].steps = st;
              const du = Math.round(Number(entry.duty));
              if (du >= 20 && du <= 85) out[e.id].duty = du;
            }
            if (e.mode === "shake") {
              const fq = Math.round(Number(entry.freq));
              if (fq >= 8 && fq <= 40) out[e.id].freq = fq;
            }
            if (e.mode === "smooth" && ["linear", "smooth", "bounce"].includes(entry.ease)) {
              out[e.id].ease = entry.ease;
            }
          } catch (_) {
          }
        }
        return out;
      }
      function readEffectPresets(storage2 = globalThis.localStorage) {
        if (!storage2) return [];
        try {
          const raw = storage2 === globalThis.localStorage ? require_store().readMirror(EFFECT_PRESETS_KEY, "Effekt-Presets.json", storage2) : storage2.getItem(EFFECT_PRESETS_KEY);
          if (!raw) return [];
          const parsed = JSON.parse(raw);
          const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.items) ? parsed.items : [];
          return list.filter((x) => x && typeof x.name === "string" && x.name.trim() && x.values && typeof x.values === "object").map((x) => ({
            name: x.name.trim().slice(0, 60),
            values: sanitizePresetValues(x.values),
            target: x.target && typeof x.target === "object" ? {
              target: ["auto", "game", "face", "overlay", "all"].includes(x.target.target) ? x.target.target : "auto",
              keepGameplay: !!x.target.keepGameplay,
              anchor: ["auto", "center", "facecam"].includes(x.target.anchor) ? x.target.anchor : "auto"
            } : void 0
          }));
        } catch (_) {
          return [];
        }
      }
      function saveEffectPresets(items, storage2 = globalThis.localStorage) {
        if (!storage2) return;
        const raw = JSON.stringify({ version: 1, items });
        if (storage2 === globalThis.localStorage) {
          require_store().writeMirror(EFFECT_PRESETS_KEY, "Effekt-Presets.json", raw, storage2);
        } else {
          storage2.setItem(EFFECT_PRESETS_KEY, raw);
        }
      }
      function exportEffectPreset(name, values, target) {
        const cleanName = String(name || "").trim().slice(0, 60);
        if (!cleanName) throw Error("Preset-Namen eingeben.");
        return JSON.stringify({
          format: "trippy-effect-preset",
          version: 1,
          name: cleanName,
          values: sanitizePresetValues(values),
          target: target || { target: "auto", keepGameplay: false, anchor: "auto" }
        }, null, 2);
      }
      function parseEffectPreset(raw) {
        let doc;
        try {
          doc = typeof raw === "string" ? JSON.parse(raw) : raw;
        } catch (_) {
          throw Error("Effekt-Preset JSON ist besch\xE4digt.");
        }
        if (!doc || doc.format !== "trippy-effect-preset" || !doc.name || !doc.values || typeof doc.values !== "object") {
          throw Error("Ung\xFCltiges Effekt-Preset-Format (erwartet trippy-effect-preset).");
        }
        const values = sanitizePresetValues(doc.values);
        if (!Object.keys(values).length) throw Error("Effekt-Preset enth\xE4lt keine g\xFCltigen Effektwerte.");
        return {
          name: String(doc.name).trim().slice(0, 60),
          values,
          target: doc.target && typeof doc.target === "object" ? {
            target: ["auto", "game", "face", "overlay", "all"].includes(doc.target.target) ? doc.target.target : "auto",
            keepGameplay: !!doc.target.keepGameplay,
            anchor: ["auto", "center", "facecam"].includes(doc.target.anchor) ? doc.target.anchor : "auto"
          } : void 0
        };
      }
      module.exports = {
        limitsOf,
        paramOf,
        shakeKeys,
        ZOOMS_KEY,
        PREFS_KEY,
        EFFECT_PRESETS_KEY,
        TARGET_PREFS_KEY,
        EFFECTS,
        getEffect,
        validateParams,
        checkOverlap,
        keepKeysFor,
        cropAnchor,
        formatTimecode,
        planZoom,
        readZooms,
        saveZooms,
        zoomsForSequence,
        addZoomRecord,
        removeZoomRecord,
        updateZoomRecord,
        readPrefs,
        savePrefs,
        readTargetPrefs,
        saveTargetPrefs,
        readEffectPresets,
        saveEffectPresets,
        exportEffectPreset,
        parseEffectPreset
      };
    }
  });

  // src/core/speed.js
  var require_speed = __commonJS({
    "src/core/speed.js"(exports, module) {
      var { formatTimecode, shakeKeys } = require_zoom();
      var TIME_PREFS_KEY = "trippy.time.prefs.v1";
      var SPEED_LIMITS = {
        minSpeed: 1.5,
        maxSpeed: 8,
        minDuration: 0.5,
        maxDuration: 30,
        minClipRemaining: 0.2
      };
      var REWIND_LIMITS = {
        minSpeed: 1.5,
        maxSpeed: 8,
        minDuration: 0.3,
        maxDuration: 10,
        minRepeats: 1,
        maxRepeats: 3,
        minClipRemaining: 0.15
      };
      var FACECAM_MODES = ["sync", "freeze"];
      var SPEED_AUDIO_MODES = ["mute", "pitch", "keep"];
      var REWIND_AUDIO_MODES = ["mute", "reverse"];
      var REWIND_REPLAY_SPEEDS = [1, 0.75, 0.5];
      var REWIND_LOOKS = ["none", "vhs", "glitch"];
      var TIME_EFFECTS = [
        {
          id: "speed-up",
          name: "Speed-Up",
          group: "time",
          param: "time",
          role: "time",
          trackLabel: "Alle Spuren (synchron)",
          speed: 4,
          duration: 3,
          facecamMode: "sync",
          audioMode: "mute",
          limits: SPEED_LIMITS,
          description: "L\xE4ngere Szene beschleunigen (2\xD7\u20138\xD7) und nachfolgende Clips synchron nachziehen."
        },
        {
          id: "rewind",
          name: "Rewind",
          group: "time",
          param: "time",
          role: "time",
          trackLabel: "Alle Spuren (synchron)",
          speed: 3,
          duration: 1.5,
          repeats: 1,
          replaySpeed: 1,
          audioMode: "mute",
          look: "none",
          soundFile: "",
          soundGain: 0,
          limits: REWIND_LIMITS,
          description: "Szene normal abspielen, schnell zur\xFCckspulen und nochmals abspielen (Timeline verl\xE4ngert sich synchron)."
        }
      ];
      var round6 = (v) => Math.round(v * 1e6) / 1e6;
      var fmtNum = (v) => String(v).replace(".", ",");
      function getTimeEffect(id) {
        return TIME_EFFECTS.find((e) => e.id === id) || null;
      }
      function validateSpeedUp(opts = {}) {
        const speed = Number(opts.speed);
        const duration = Number(opts.duration);
        if (!Number.isFinite(speed) || speed < SPEED_LIMITS.minSpeed || speed > SPEED_LIMITS.maxSpeed) {
          throw Error(
            `Speed-Up: Tempo muss zwischen ${fmtNum(SPEED_LIMITS.minSpeed)}\xD7 und ${fmtNum(SPEED_LIMITS.maxSpeed)}\xD7 liegen.`
          );
        }
        if (!Number.isFinite(duration) || duration < SPEED_LIMITS.minDuration || duration > SPEED_LIMITS.maxDuration) {
          throw Error(
            `Speed-Up: Bereich muss zwischen ${fmtNum(SPEED_LIMITS.minDuration)} s und ${fmtNum(SPEED_LIMITS.maxDuration)} s liegen.`
          );
        }
        const facecamMode = FACECAM_MODES.includes(opts.facecamMode) ? opts.facecamMode : "sync";
        const audioMode = SPEED_AUDIO_MODES.includes(opts.audioMode) ? opts.audioMode : "mute";
        return {
          speed: round6(speed),
          duration: round6(duration),
          facecamMode,
          audioMode
        };
      }
      function validateRewind(opts = {}) {
        const speed = Number(opts.speed);
        const duration = Number(opts.duration);
        const repeats = Math.round(Number(opts.repeats === void 0 ? 1 : opts.repeats));
        const replaySpeed = Number(opts.replaySpeed === void 0 ? 1 : opts.replaySpeed);
        if (!Number.isFinite(speed) || speed < REWIND_LIMITS.minSpeed || speed > REWIND_LIMITS.maxSpeed) {
          throw Error(
            `Rewind: R\xFCckspul-Tempo muss zwischen ${fmtNum(REWIND_LIMITS.minSpeed)}\xD7 und ${fmtNum(REWIND_LIMITS.maxSpeed)}\xD7 liegen.`
          );
        }
        if (!Number.isFinite(duration) || duration < REWIND_LIMITS.minDuration || duration > REWIND_LIMITS.maxDuration) {
          throw Error(
            `Rewind: Bereich muss zwischen ${fmtNum(REWIND_LIMITS.minDuration)} s und ${fmtNum(REWIND_LIMITS.maxDuration)} s liegen.`
          );
        }
        if (!Number.isFinite(repeats) || repeats < REWIND_LIMITS.minRepeats || repeats > REWIND_LIMITS.maxRepeats) {
          throw Error(
            `Rewind: Wiederholungen m\xFCssen zwischen ${REWIND_LIMITS.minRepeats} und ${REWIND_LIMITS.maxRepeats} liegen.`
          );
        }
        const cleanReplay = REWIND_REPLAY_SPEEDS.includes(replaySpeed) ? replaySpeed : 1;
        const audioMode = REWIND_AUDIO_MODES.includes(opts.audioMode) ? opts.audioMode : "mute";
        const look = REWIND_LOOKS.includes(opts.look) ? opts.look : "none";
        const soundFile = typeof opts.soundFile === "string" ? opts.soundFile.trim() : "";
        const rawGain = Number(opts.soundGain === void 0 ? 0 : opts.soundGain);
        const soundGain = Number.isFinite(rawGain) ? Math.max(-48, Math.min(6, Math.round(rawGain * 10) / 10)) : 0;
        return {
          speed: round6(speed),
          duration: round6(duration),
          repeats,
          replaySpeed: cleanReplay,
          audioMode,
          look,
          soundFile,
          soundGain
        };
      }
      function validateClipWindow(clip, playhead, fps, minRequired, label) {
        if (!clip || ![clip.start, clip.end, clip.inPoint].every(Number.isFinite) || clip.end <= clip.start) {
          throw Error("Kein g\xFCltiger Gameplay-Clip gefunden.");
        }
        const ph = Number(playhead);
        if (!Number.isFinite(ph)) {
          throw Error("Playhead-Position konnte nicht gelesen werden.");
        }
        if (ph < clip.start - 1e-3 || ph >= clip.end - 1e-3) {
          throw Error(`Playhead liegt au\xDFerhalb des Gameplay-Clips f\xFCr ${label}.`);
        }
        const rate = Number.isFinite(fps) && fps > 0 ? fps : 60;
        const remaining = clip.end - ph;
        const minNeed = Math.max(minRequired, 2 / rate);
        if (remaining < minNeed) {
          throw Error(
            `Clip ist ab dem Playhead zu kurz f\xFCr ${label} (Restdauer ${remaining.toFixed(2).replace(".", ",")} s).`
          );
        }
        return { playhead: ph, fps: rate, remaining };
      }
      function planSpeedUp(opts = {}) {
        const clean = validateSpeedUp(opts);
        const { playhead, fps, remaining } = validateClipWindow(
          opts.clip,
          opts.playhead,
          opts.fps,
          SPEED_LIMITS.minClipRemaining,
          "Speed-Up"
        );
        let actualDuration = clean.duration;
        let shortened = false;
        if (actualDuration > remaining) {
          actualDuration = round6(remaining);
          shortened = true;
        }
        actualDuration = round6(Math.round(actualDuration * fps) / fps);
        const newDuration = round6(Math.ceil(Math.round(actualDuration * fps) / clean.speed) / fps);
        if (actualDuration * fps + 1e-4 < clean.speed) {
          throw Error("Speed-Up: Ergebnis w\xE4re k\xFCrzer als ein Frame. Tempo reduzieren oder Bereich vergr\xF6\xDFern.");
        }
        const timelineStart = round6(playhead);
        const timelineEnd = round6(playhead + actualDuration);
        const delta = round6(newDuration - actualDuration);
        const sourceStart = round6(playhead - opts.clip.start + opts.clip.inPoint);
        const sourceEnd = round6(sourceStart + actualDuration);
        return {
          effectId: "speed-up",
          label: "Speed-Up",
          param: "time",
          speed: clean.speed,
          duration: actualDuration,
          requestedDuration: clean.duration,
          shortened,
          newDuration,
          delta,
          timelineStart,
          timelineEnd,
          resultEnd: round6(timelineStart + newDuration),
          sourceStart,
          sourceEnd,
          facecamMode: clean.facecamMode,
          audioMode: clean.audioMode,
          gameIndex: Number.isInteger(opts.gameIndex) ? opts.gameIndex : 5,
          faceIndex: Number.isInteger(opts.faceIndex) ? opts.faceIndex : 1,
          itemsIndex: Number.isInteger(opts.itemsIndex) ? opts.itemsIndex : 3,
          fps
        };
      }
      function planRewind(opts = {}) {
        const clean = validateRewind(opts);
        const { playhead, fps, remaining } = validateClipWindow(
          opts.clip,
          opts.playhead,
          opts.fps,
          REWIND_LIMITS.minClipRemaining,
          "Rewind"
        );
        let actualDuration = clean.duration;
        let shortened = false;
        if (actualDuration > remaining) {
          actualDuration = round6(remaining);
          shortened = true;
        }
        const frames = Math.round(actualDuration * fps);
        actualDuration = round6(frames / fps);
        const rewindDuration = round6(Math.ceil(frames / clean.speed) / fps);
        const replayDuration = round6(Math.ceil(frames / clean.replaySpeed) / fps);
        if (actualDuration * fps + 1e-4 < clean.speed) {
          throw Error("Rewind: R\xFCckspul-Abschnitt w\xE4re k\xFCrzer als ein Frame. Tempo reduzieren oder Bereich vergr\xF6\xDFern.");
        }
        const timelineStart = round6(playhead);
        const timelineEnd = round6(playhead + actualDuration);
        const delta = round6(clean.repeats * (rewindDuration + replayDuration));
        const sourceStart = round6(playhead - opts.clip.start + opts.clip.inPoint);
        const sourceEnd = round6(sourceStart + actualDuration);
        const segments = [];
        let cursor = timelineEnd;
        for (let r = 0; r < clean.repeats; r++) {
          const rwStart = round6(cursor);
          const rwEnd = round6(rwStart + rewindDuration);
          segments.push({
            kind: "rewind",
            repeat: r + 1,
            start: rwStart,
            end: rwEnd,
            duration: rewindDuration,
            speed: clean.speed,
            reverse: true
          });
          cursor = rwEnd;
          const rpStart = round6(cursor);
          const rpEnd = round6(rpStart + replayDuration);
          segments.push({
            kind: "replay",
            repeat: r + 1,
            start: rpStart,
            end: rpEnd,
            duration: replayDuration,
            speed: clean.replaySpeed,
            reverse: false
          });
          cursor = rpEnd;
        }
        const glitchKeys = clean.look === "glitch" ? shakeKeys(0, rewindDuration, 4.5, 34) : null;
        return {
          effectId: "rewind",
          label: "Rewind",
          param: "time",
          speed: clean.speed,
          duration: actualDuration,
          requestedDuration: clean.duration,
          shortened,
          repeats: clean.repeats,
          replaySpeed: clean.replaySpeed,
          rewindDuration,
          replayDuration,
          delta,
          timelineStart,
          timelineEnd,
          resultEnd: round6(timelineEnd + delta),
          sourceStart,
          sourceEnd,
          audioMode: clean.audioMode,
          look: clean.look,
          glitchKeys,
          soundFile: clean.soundFile,
          soundGain: clean.soundGain,
          segments,
          gameIndex: Number.isInteger(opts.gameIndex) ? opts.gameIndex : 5,
          faceIndex: Number.isInteger(opts.faceIndex) ? opts.faceIndex : 1,
          itemsIndex: Number.isInteger(opts.itemsIndex) ? opts.itemsIndex : 3,
          fps
        };
      }
      function readTimePrefs(storage2 = globalThis.localStorage) {
        const defaults = {
          "speed-up": {
            speed: 4,
            duration: 3,
            facecamMode: "sync",
            audioMode: "mute"
          },
          rewind: {
            speed: 3,
            duration: 1.5,
            repeats: 1,
            replaySpeed: 1,
            audioMode: "mute",
            look: "none",
            soundFile: "",
            soundGain: 0
          }
        };
        if (!storage2) return defaults;
        try {
          const raw = storage2.getItem(TIME_PREFS_KEY);
          if (!raw) return defaults;
          const parsed = JSON.parse(raw);
          const data = parsed && parsed.version === 1 ? parsed.values : parsed;
          if (!data || typeof data !== "object") return defaults;
          if (data["speed-up"]) {
            try {
              defaults["speed-up"] = validateSpeedUp(data["speed-up"]);
            } catch (_) {
            }
          }
          if (data.rewind) {
            try {
              defaults.rewind = validateRewind(data.rewind);
            } catch (_) {
            }
          }
        } catch (_) {
        }
        return defaults;
      }
      function saveTimePrefs(prefs, storage2 = globalThis.localStorage) {
        if (!storage2) return;
        storage2.setItem(TIME_PREFS_KEY, JSON.stringify({ version: 1, values: prefs }));
      }
      function formatTimeSummary(record, fps = 60) {
        const tc = formatTimecode(record.timelineStart, fps);
        const spd = String(record.speed).replace(".", ",") + "\xD7";
        if (record.type === "speed-up") {
          const src2 = Number(record.duration).toFixed(2).replace(".", ",");
          const res = Number(record.newDuration || record.duration / record.speed).toFixed(2).replace(".", ",");
          const fc = record.facecamMode === "freeze" ? "Facecam 1\xD7" : "Facecam sync";
          return `${record.trackName} \xB7 ${tc} \xB7 ${spd} (${src2} s \u2192 ${res} s \xB7 ${fc})`;
        }
        const src = Number(record.duration).toFixed(2).replace(".", ",");
        const dlt = Number(record.delta || 0).toFixed(2).replace(".", ",");
        const rep = `${record.repeats || 1}\xD7 Wdh.`;
        return `${record.trackName} \xB7 ${tc} \xB7 ${spd} (${src} s \xB7 ${rep} \xB7 +${dlt} s)`;
      }
      module.exports = {
        TIME_PREFS_KEY,
        SPEED_LIMITS,
        REWIND_LIMITS,
        FACECAM_MODES,
        SPEED_AUDIO_MODES,
        REWIND_AUDIO_MODES,
        REWIND_REPLAY_SPEEDS,
        REWIND_LOOKS,
        TIME_EFFECTS,
        getTimeEffect,
        validateSpeedUp,
        validateRewind,
        planSpeedUp,
        planRewind,
        readTimePrefs,
        saveTimePrefs,
        formatTimeSummary
      };
    }
  });

  // src/effects-tab.js
  var require_effects_tab = __commonJS({
    "src/effects-tab.js"(exports, module) {
      var { call: call2, disk, path } = require_bridge();
      var { tga } = require_artwork();
      var update2 = require_update();
      var model2 = require_model();
      var zoom = require_zoom();
      var speed = require_speed();
      var studioPaths = require_studio_paths();
      function createEl(tag, parent, text, cls) {
        const node = document.createElement(tag);
        if (text !== void 0 && text !== null) node.textContent = text;
        if (cls) node.className = cls;
        if (parent) parent.appendChild(node);
        return node;
      }
      var SVG_NS = "http://www.w3.org/2000/svg";
      var EFFECT_VISUALS = {
        "punch-in": {
          color: "#a855f7",
          paths: [
            { d: "M2 18 H9 V5 H25 V18 H32", stroke: true, width: 2 }
          ],
          dots: [[9, 5], [25, 5]]
        },
        "smooth-zoom": {
          color: "#60a5fa",
          paths: [
            { d: "M2 18 C7 18 8 5 13 5 H21 C26 5 27 18 32 18", stroke: true, width: 2 }
          ],
          dots: [[13, 5], [21, 5]]
        },
        "reaction-zoom": {
          color: "#34d399",
          paths: [
            { d: "M2 18 C5 18 6 5 9 5 H25 C28 5 29 18 32 18", stroke: true, width: 2 },
            { d: "M17 9.5 A2.5 2.5 0 1 0 17 14.5 A2.5 2.5 0 1 0 17 9.5", stroke: true, width: 1.4 }
          ],
          dots: [[17, 12]]
        },
        shake: {
          color: "#c7a6ff",
          paths: [
            { d: "M2 12 L6 4 L10 19 L14 6 L18 17 L22 9 L26 14 L30 11 L32 12", stroke: true, width: 1.8 }
          ],
          dots: []
        },
        pop: {
          color: "#f472b6",
          paths: [
            { d: "M2 15 C6 15 8 4 13 4 C18 4 19 19 24 19 C27 19 29 15 32 15", stroke: true, width: 2 }
          ],
          dots: [[13, 4], [24, 19]]
        },
        "flash-pulse": {
          color: "#f48aca",
          paths: [{ d: "M2 18 L5 4 L9 18 H13 L16 4 L20 18 H24 L27 4 L32 18", stroke: true, width: 2 }],
          dots: [[5, 4], [16, 4], [27, 4]]
        },
        flash: {
          color: "#fde047",
          paths: [
            { d: "M2 18 L8 4 L32 18 Z", fill: true, opacity: 0.25 },
            { d: "M2 18 L8 4 L32 18", stroke: true, width: 2 }
          ],
          dots: [[8, 4]]
        },
        "speed-up": {
          color: "#38bdf8",
          paths: [
            { d: "M6 5 L15 11 L6 17", stroke: true, width: 2 },
            { d: "M17 5 L26 11 L17 17", stroke: true, width: 2 }
          ],
          dots: [[29, 11]]
        },
        rewind: {
          color: "#fb923c",
          paths: [
            { d: "M16 5 L7 11 L16 17", stroke: true, width: 2 },
            { d: "M27 5 L18 11 L27 17", stroke: true, width: 2 }
          ],
          dots: [[4, 11]]
        }
      };
      function createEffectGlyph(parent, eff) {
        const spec = EFFECT_VISUALS[eff.id] || EFFECT_VISUALS["punch-in"];
        const wrap = createEl("span", parent, null, "effect-glyph");
        wrap.dataset.glyph = eff.id;
        wrap.title = eff.description || eff.name;
        wrap.setAttribute("aria-hidden", "true");
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 34 22");
        svg.setAttribute("width", "34");
        svg.setAttribute("height", "22");
        svg.setAttribute("focusable", "false");
        const baseLine = document.createElementNS(SVG_NS, "line");
        baseLine.setAttribute("x1", "2");
        baseLine.setAttribute("y1", "18");
        baseLine.setAttribute("x2", "32");
        baseLine.setAttribute("y2", "18");
        baseLine.setAttribute("stroke", "currentColor");
        baseLine.setAttribute("stroke-opacity", "0.22");
        baseLine.setAttribute("stroke-width", "1");
        svg.appendChild(baseLine);
        for (const p of spec.paths) {
          const pathEl = document.createElementNS(SVG_NS, "path");
          pathEl.setAttribute("d", p.d);
          if (p.fill) {
            pathEl.setAttribute("fill", "currentColor");
            pathEl.setAttribute("fill-opacity", String(p.opacity || 0.25));
            pathEl.setAttribute("stroke", "none");
          } else {
            pathEl.setAttribute("fill", "none");
            pathEl.setAttribute("stroke", "currentColor");
            pathEl.setAttribute("stroke-width", String(p.width || 2));
            pathEl.setAttribute("stroke-linecap", "round");
            pathEl.setAttribute("stroke-linejoin", "round");
          }
          svg.appendChild(pathEl);
        }
        for (const [cx, cy] of spec.dots) {
          const dot = document.createElementNS(SVG_NS, "circle");
          dot.setAttribute("cx", String(cx));
          dot.setAttribute("cy", String(cy));
          dot.setAttribute("r", "1.8");
          dot.setAttribute("fill", "currentColor");
          svg.appendChild(dot);
        }
        wrap.appendChild(svg);
        return wrap;
      }
      var FLASH_TRACK = 11;
      function flashImage(dir, w, h) {
        const file = path.join(dir, `Flash_${w}x${h}.tga`);
        if (!disk.existsSync(file)) disk.writeFileSync(file, tga(w, h, () => [255, 255, 255, 255]).bytes);
        return file;
      }
      function initEffectsTab({ root, status: status2, run: run2 }) {
        if (!root) return { onShow() {
        }, refresh() {
        } };
        let current = null;
        let prefs = zoom.readPrefs();
        let targetPrefs = zoom.readTargetPrefs();
        let timePrefs = speed.readTimePrefs();
        const bar = createEl("div", root, null, "effects-bar");
        const contextText = createEl("span", bar, "Noch nicht abgefragt", "effects-context");
        contextText.id = "effectsContext";
        const refreshBtn = createEl("button", bar, "Aktualisieren", "small");
        refreshBtn.id = "effectsRefresh";
        refreshBtn.type = "button";
        const targetBar = createEl("div", root, null, "effects-target-bar");
        const targetWrap = createEl("label", targetBar, null, "effects-inline-field");
        createEl("span", targetWrap, "Ziel-Ebene");
        const targetSel = createEl("select", targetWrap);
        targetSel.id = "effectTarget";
        targetSel.setAttribute("aria-label", "Ziel-Ebene f\xFCr Effekte");
        for (const [val, txt] of [
          ["auto", "Standard (je Effekt)"],
          ["game", "Gameplay"],
          ["face", "Kamera"],
          ["overlay", "Overlay"],
          ["all", "Ganzer Clip"]
        ]) {
          targetSel.add(new Option(txt, val));
        }
        targetSel.value = targetPrefs.target;
        const anchorWrap = createEl("label", targetBar, null, "effects-inline-field");
        createEl("span", anchorWrap, "Ankerpunkt");
        const anchorSel = createEl("select", anchorWrap);
        anchorSel.id = "effectAnchor";
        anchorSel.setAttribute("aria-label", "Ankerpunkt f\xFCr Zoom");
        for (const [val, txt] of [
          ["auto", "Auto"],
          ["center", "Bildmitte"],
          ["facecam", "Facecam"]
        ]) {
          anchorSel.add(new Option(txt, val));
        }
        anchorSel.value = targetPrefs.anchor;
        const keepWrap = createEl("label", targetBar, null, "check effects-keep-game");
        const keepGameCheck = createEl("input", keepWrap);
        keepGameCheck.type = "checkbox";
        keepGameCheck.id = "effectKeepGameplay";
        keepGameCheck.checked = !!targetPrefs.keepGameplay;
        keepWrap.appendChild(document.createTextNode(" Gameplay bleibt gleich gro\xDF"));
        const badges = /* @__PURE__ */ new Map();
        function badgeLabelFor(eff) {
          if (eff.role === "flash") return "V12 (Flash)";
          const t = current && current.tracks;
          const gameNum = t ? t[5] && t[5].clip ? 6 : t[2] && t[2].clip ? 3 : 6 : 6;
          const faceNum = t ? t[1] && t[1].clip ? 2 : t[2] && t[2].clip && gameNum !== 3 ? 3 : 2 : 2;
          const ovNum = 4;
          if (eff.role === "face") return "V" + faceNum + " (Facecam)";
          const mode = targetPrefs.target;
          if (mode === "all") {
            const parts = [];
            if (!targetPrefs.keepGameplay) parts.push("V" + gameNum);
            parts.push("V" + faceNum, "V" + ovNum);
            return parts.join(" + ");
          }
          if (mode === "game") return targetPrefs.keepGameplay ? "V" + gameNum + " (gesperrt)" : "V" + gameNum + " (Gameplay)";
          if (mode === "face") return "V" + faceNum + " (Kamera)";
          if (mode === "overlay") return "V" + ovNum + " (Overlay)";
          return "V" + gameNum + " (Gameplay)";
        }
        function updateTrackBadges() {
          for (const eff of zoom.EFFECTS) {
            const el2 = badges.get(eff.id);
            if (el2) el2.textContent = badgeLabelFor(eff);
          }
        }
        const persistTarget = () => {
          targetPrefs = {
            target: targetSel.value,
            keepGameplay: !!keepGameCheck.checked,
            anchor: anchorSel.value
          };
          zoom.saveTargetPrefs(targetPrefs);
          updateTrackBadges();
        };
        targetSel.addEventListener("change", persistTarget);
        anchorSel.addEventListener("change", persistTarget);
        keepGameCheck.addEventListener("change", persistTarget);
        const sectionsHost = createEl("div", root, null, "effects-sections");
        const inputs = /* @__PURE__ */ new Map();
        const confirmTimers = /* @__PURE__ */ new Map();
        const groups = [
          { id: "zoom", title: "Zoom" },
          { id: "effect", title: "Effekte" },
          { id: "time", title: "Zeit-Effekte" }
        ];
        const cardHosts = {};
        for (const grp of groups) {
          const section = createEl("section", sectionsHost, null, "effects-section");
          section.dataset.section = grp.id;
          createEl("h2", section, grp.title);
          cardHosts[grp.id] = createEl("div", section, null, "zoom-cards");
        }
        const timeHint = createEl("p", cardHosts.time.parentElement, "Legt eine Kopie deiner Sequenz an, das Original bleibt erhalten. Das Panel schneidet und markiert die Clips; das Tempo stellst du in Premiere mit Strg+R ein. Die Werte zeigt das Panel an.", "time-hint");
        const pendingBox = createEl("div", cardHosts.time.parentElement, null, "time-pending");
        pendingBox.dataset.timePending = "1";
        pendingBox.setAttribute("aria-live", "polite");
        pendingBox.hidden = true;
        cardHosts.time.parentElement.insertBefore(timeHint, cardHosts.time);
        cardHosts.time.parentElement.insertBefore(pendingBox, cardHosts.time);
        let pendingTime = null;
        for (const eff of zoom.EFFECTS) {
          const L = zoom.limitsOf(eff);
          const vis = EFFECT_VISUALS[eff.id] || EFFECT_VISUALS["punch-in"];
          const card = createEl("div", cardHosts[eff.group] || cardHosts.zoom, null, "zoom-card");
          card.dataset.effect = eff.id;
          card.dataset.role = eff.role;
          card.style.setProperty("--eff-accent", vis.color);
          const head = createEl("div", card, null, "zoom-card-head");
          const titleWrap = createEl("div", head, null, "zoom-card-title");
          createEffectGlyph(titleWrap, eff);
          createEl("strong", titleWrap, eff.name);
          const badgeEl = createEl("span", head, badgeLabelFor(eff), "track-badge");
          badges.set(eff.id, badgeEl);
          const body = createEl("div", card, null, "zoom-card-body");
          const controls = createEl("div", body, null, "zoom-controls");
          const paramRow = ({ label, unit, min, max, step, value, param, ariaNum, ariaRange }) => {
            const row2 = createEl("div", controls, null, "zoom-param-row");
            createEl("span", row2, label, "zoom-param-label");
            const valWrap = createEl("span", row2, null, "zoom-num-wrap");
            const num = createEl("input", valWrap, null, "zoom-num");
            num.type = "number";
            num.min = String(min);
            num.max = String(max);
            num.step = String(step);
            num.value = String(value);
            num.dataset.param = param;
            num.setAttribute("aria-label", ariaNum);
            createEl("span", valWrap, unit, "zoom-unit");
            const range = createEl("input", row2, null, "zoom-slider");
            range.type = "range";
            range.min = String(min);
            range.max = String(max);
            range.step = String(step);
            range.value = String(value);
            range.dataset.param = param;
            range.setAttribute("aria-label", ariaRange);
            return { row: row2, input: num, range };
          };
          const sStep = L.minStrength < 1 ? "0.5" : "1";
          const sLabelText = (eff.strengthLabel || "St\xE4rke (%)").replace(/\s*\(%\)\s*$/, "");
          const { input: sInput, range: sRange } = paramRow({
            label: sLabelText,
            unit: "%",
            min: L.minStrength,
            max: L.maxStrength,
            step: sStep,
            value: prefs[eff.id].strength,
            param: "strength",
            ariaNum: eff.name + " " + (eff.strengthLabel || "St\xE4rke (%)"),
            ariaRange: eff.name + " " + sLabelText + " Regler"
          });
          const { row: dRow, input: dInput, range: dRange } = paramRow({
            label: "Zeit",
            unit: "s",
            min: L.minDuration,
            max: L.maxDuration,
            step: "0.05",
            value: prefs[eff.id].duration,
            param: "duration",
            ariaNum: eff.name + " Zeit (s)",
            ariaRange: eff.name + " Zeit (s) Regler"
          });
          const extraInputs = {};
          if (eff.id === "flash-pulse") {
            const st = paramRow({
              label: "Stufen",
              unit: "\xD7",
              min: 2,
              max: 6,
              step: 1,
              value: prefs[eff.id].steps || 3,
              param: "steps",
              ariaNum: eff.name + " Anzahl Stufen",
              ariaRange: eff.name + " Stufen Regler"
            });
            const du = paramRow({
              label: "Timing",
              unit: "%",
              min: 20,
              max: 85,
              step: 5,
              value: prefs[eff.id].duty || 55,
              param: "duty",
              ariaNum: eff.name + " Impulsanteil (%)",
              ariaRange: eff.name + " Timing Regler"
            });
            extraInputs.stInput = st.input;
            extraInputs.stRange = st.range;
            extraInputs.duInput = du.input;
            extraInputs.duRange = du.range;
          } else if (eff.mode === "shake") {
            const fq = paramRow({
              label: "Frequenz",
              unit: "Hz",
              min: 8,
              max: 40,
              step: 1,
              value: prefs[eff.id].freq || 24,
              param: "freq",
              ariaNum: eff.name + " Frequenz (Hz)",
              ariaRange: eff.name + " Frequenz Regler"
            });
            extraInputs.fqInput = fq.input;
            extraInputs.fqRange = fq.range;
          } else if (eff.mode === "smooth") {
            const eaRow = createEl("div", controls, null, "zoom-param-row");
            createEl("span", eaRow, "Kurve", "zoom-param-label");
            const eaSel = createEl("select", eaRow, null, "zoom-ease-select");
            eaSel.dataset.param = "ease";
            eaSel.setAttribute("aria-label", eff.name + " Ease-Kurve");
            for (const [val, txt] of [["smooth", "Smooth"], ["linear", "Linear"], ["bounce", "Bounce"]]) {
              eaSel.add(new Option(txt, val));
            }
            eaSel.value = prefs[eff.id].ease || "smooth";
            extraInputs.eaSel = eaSel;
          }
          const actions = createEl("div", body, null, "zoom-actions");
          const applyBtn = createEl("button", actions, "Anwenden", "zoom-apply");
          applyBtn.type = "button";
          applyBtn.dataset.applyEffect = eff.id;
          const confirmEl = createEl("span", actions, "", "zoom-confirm");
          confirmEl.setAttribute("aria-live", "polite");
          const persistInput = () => {
            const sv = Number(String(sInput.value).replace(",", "."));
            const dv = Number(String(dInput.value).replace(",", "."));
            try {
              const clean = zoom.validateParams(eff.id, sv, dv);
              const next = { strength: clean.strength, duration: clean.duration };
              if (extraInputs.stInput) next.steps = Math.max(2, Math.min(6, Math.round(Number(extraInputs.stInput.value) || 3)));
              if (extraInputs.duInput) next.duty = Math.max(20, Math.min(85, Math.round(Number(extraInputs.duInput.value) || 55)));
              if (extraInputs.fqInput) next.freq = Math.max(8, Math.min(40, Math.round(Number(extraInputs.fqInput.value) || 24)));
              if (extraInputs.eaSel) next.ease = extraInputs.eaSel.value;
              prefs[eff.id] = next;
              zoom.savePrefs(prefs);
            } catch (ignore) {
            }
          };
          if (extraInputs.stRange) {
            extraInputs.stRange.addEventListener("input", () => {
              extraInputs.stInput.value = extraInputs.stRange.value;
              persistInput();
            });
            extraInputs.stInput.addEventListener("input", () => {
              extraInputs.stRange.value = extraInputs.stInput.value;
              persistInput();
            });
          }
          if (extraInputs.duRange) {
            extraInputs.duRange.addEventListener("input", () => {
              extraInputs.duInput.value = extraInputs.duRange.value;
              persistInput();
            });
            extraInputs.duInput.addEventListener("input", () => {
              extraInputs.duRange.value = extraInputs.duInput.value;
              persistInput();
            });
          }
          if (extraInputs.fqRange) {
            extraInputs.fqRange.addEventListener("input", () => {
              extraInputs.fqInput.value = extraInputs.fqRange.value;
              persistInput();
            });
            extraInputs.fqInput.addEventListener("input", () => {
              extraInputs.fqRange.value = extraInputs.fqInput.value;
              persistInput();
            });
          }
          if (extraInputs.eaSel) {
            extraInputs.eaSel.addEventListener("change", persistInput);
          }
          sRange.addEventListener("input", () => {
            sInput.value = sRange.value;
            persistInput();
          });
          sInput.addEventListener("input", () => {
            const sv = Number(String(sInput.value).replace(",", "."));
            if (Number.isFinite(sv) && sv >= L.minStrength && sv <= L.maxStrength) {
              sRange.value = String(sv);
            }
            persistInput();
          });
          dRange.addEventListener("input", () => {
            dInput.value = dRange.value;
            persistInput();
          });
          dInput.addEventListener("input", () => {
            const dv = Number(String(dInput.value).replace(",", "."));
            if (Number.isFinite(dv) && dv >= L.minDuration && dv <= L.maxDuration) {
              dRange.value = String(dv);
            }
            persistInput();
          });
          if (eff.group === "zoom") {
            const step = createEl("div", body, null, "durationStep");
            step.hidden = true;
            const label = createEl("strong", step, "Zoomdauer");
            const quick = createEl("div", step, null, "durationChoices");
            for (const seconds of [0.5, 1, 2]) {
              const b = createEl("button", quick, String(seconds).replace(".", ",") + " s");
              b.type = "button";
              b.onclick = () => {
                dRange.value = dInput.value = String(seconds);
                persistInput();
              };
            }
            const cancel = createEl("button", step, "Abbrechen");
            const confirm = createEl("button", step, "Zoom einf\xFCgen", "primary");
            cancel.type = confirm.type = "button";
            const close = () => {
              controls.append(dRow);
              step.hidden = true;
              actions.hidden = false;
            };
            applyBtn.onclick = () => {
              label.after(dRow);
              actions.hidden = true;
              step.hidden = false;
              dInput.focus();
            };
            cancel.onclick = close;
            confirm.onclick = () => run2(async () => {
              await applyEffect(eff.id);
              close();
            });
          } else applyBtn.addEventListener("click", () => run2(() => applyEffect(eff.id)));
          inputs.set(eff.id, { sInput, sRange, dInput, dRange, applyBtn, confirmEl, ...extraInputs });
        }
        const timeInputs = {};
        let soundCatalogCache = { file: "", stamp: -1, items: [] };
        function readSoundLibraryOptions() {
          try {
            const folder2 = studioPaths.library("09 Sound Library", "trippy.sounds.folder");
            const catalogFile = path.join(folder2, "Katalog.json");
            if (!disk.existsSync(catalogFile)) {
              soundCatalogCache = { file: catalogFile, stamp: 0, items: [] };
              return [];
            }
            const stamp = disk.statSync(catalogFile).mtimeMs;
            if (soundCatalogCache.file === catalogFile && soundCatalogCache.stamp === stamp) {
              return soundCatalogCache.items;
            }
            const records = JSON.parse(disk.readFileSync(catalogFile, "utf8"));
            if (!Array.isArray(records)) return [];
            const out = [];
            for (const row2 of records) {
              if (!row2 || typeof row2.file !== "string" || !/\.(mp3|wav)$/i.test(row2.file)) continue;
              const full = path.join(folder2, row2.file);
              if (!disk.existsSync(full)) continue;
              out.push({ name: String(row2.name || path.basename(full)).slice(0, 80), file: full });
            }
            out.sort((a, b) => {
              const ra = /rewind|tape|whoosh|back/i.test(a.name) ? 0 : 1;
              const rb = /rewind|tape|whoosh|back/i.test(b.name) ? 0 : 1;
              return ra - rb || a.name.localeCompare(b.name, "de");
            });
            soundCatalogCache = { file: catalogFile, stamp, items: out };
            return out;
          } catch (_) {
            return [];
          }
        }
        function makeTimeParamRow(controls, { label, unit, min, max, step, value, param, ariaNum, ariaRange }) {
          const row2 = createEl("div", controls, null, "zoom-param-row");
          createEl("span", row2, label, "zoom-param-label");
          const valWrap = createEl("span", row2, null, "zoom-num-wrap");
          const num = createEl("input", valWrap, null, "zoom-num");
          num.type = "number";
          num.min = String(min);
          num.max = String(max);
          num.step = String(step);
          num.value = String(value);
          num.dataset.param = param;
          num.setAttribute("aria-label", ariaNum);
          createEl("span", valWrap, unit, "zoom-unit");
          const range = createEl("input", row2, null, "zoom-slider");
          range.type = "range";
          range.min = String(min);
          range.max = String(max);
          range.step = String(step);
          range.value = String(value);
          range.dataset.param = param;
          range.setAttribute("aria-label", ariaRange);
          return { row: row2, input: num, range };
        }
        function makeTimeSelectRow(controls, { label, param, aria, options, value }) {
          const row2 = createEl("div", controls, null, "zoom-param-row");
          createEl("span", row2, label, "zoom-param-label");
          const sel = createEl("select", row2, null, "zoom-ease-select");
          sel.dataset.param = param;
          sel.setAttribute("aria-label", aria);
          for (const [val, txt] of options) sel.add(new Option(txt, val));
          sel.value = String(value);
          return sel;
        }
        for (const teff of speed.TIME_EFFECTS) {
          const vis = EFFECT_VISUALS[teff.id];
          const card = createEl("div", cardHosts.time, null, "zoom-card");
          card.dataset.effect = teff.id;
          card.dataset.role = "time";
          card.style.setProperty("--eff-accent", vis.color);
          const head = createEl("div", card, null, "zoom-card-head");
          const titleWrap = createEl("div", head, null, "zoom-card-title");
          createEffectGlyph(titleWrap, teff);
          createEl("strong", titleWrap, teff.name);
          createEl("span", head, teff.trackLabel, "track-badge");
          const body = createEl("div", card, null, "zoom-card-body");
          const controls = createEl("div", body, null, "zoom-controls");
          const tp = timePrefs[teff.id];
          if (teff.id === "speed-up") {
            const sp = makeTimeParamRow(controls, {
              label: "Tempo",
              unit: "\xD7",
              min: speed.SPEED_LIMITS.minSpeed,
              max: speed.SPEED_LIMITS.maxSpeed,
              step: "0.5",
              value: tp.speed,
              param: "speed",
              ariaNum: "Speed-Up Tempo (Faktor)",
              ariaRange: "Speed-Up Tempo Regler"
            });
            const quickRow = createEl("div", controls, null, "time-quick-row");
            for (const factor of [2, 4, 8]) {
              const qb = createEl("button", quickRow, `${factor}\xD7`, "small");
              qb.type = "button";
              qb.dataset.speedPreset = String(factor);
              qb.addEventListener("click", () => {
                sp.input.value = sp.range.value = String(factor);
                persistSpeedUp();
              });
            }
            const du = makeTimeParamRow(controls, {
              label: "Bereich",
              unit: "s",
              min: speed.SPEED_LIMITS.minDuration,
              max: speed.SPEED_LIMITS.maxDuration,
              step: "0.25",
              value: tp.duration,
              param: "duration",
              ariaNum: "Speed-Up Bereich (s)",
              ariaRange: "Speed-Up Bereich Regler"
            });
            const fcSel = makeTimeSelectRow(controls, {
              label: "Facecam",
              param: "facecamMode",
              aria: "Facecam-Verhalten beim Speed-Up",
              options: [
                ["sync", "Mitbeschleunigen (synchron)"],
                ["freeze", "Originaltempo (1\xD7, kein Zeitraffer)"]
              ],
              value: tp.facecamMode
            });
            const auSel = makeTimeSelectRow(controls, {
              label: "Ton",
              param: "audioMode",
              aria: "Ton beim Speed-Up",
              options: [
                ["mute", "Stumm"],
                ["pitch", "Hochgepitcht (mitbeschleunigen)"],
                ["keep", "Originalton k\xFCrzen (1\xD7)"]
              ],
              value: tp.audioMode
            });
            createEl("small", controls, "Konstantes Clip-Tempo ab Playhead (Premiere erlaubt keine Ramp-Keyframes per Script).", "time-note");
            const persistSpeedUp = () => {
              try {
                timePrefs["speed-up"] = speed.validateSpeedUp({
                  speed: Number(String(sp.input.value).replace(",", ".")),
                  duration: Number(String(du.input.value).replace(",", ".")),
                  facecamMode: fcSel.value,
                  audioMode: auSel.value
                });
                speed.saveTimePrefs(timePrefs);
              } catch (_) {
              }
            };
            sp.range.addEventListener("input", () => {
              sp.input.value = sp.range.value;
              persistSpeedUp();
            });
            sp.input.addEventListener("input", () => {
              sp.range.value = sp.input.value;
              persistSpeedUp();
            });
            du.range.addEventListener("input", () => {
              du.input.value = du.range.value;
              persistSpeedUp();
            });
            du.input.addEventListener("input", () => {
              du.range.value = du.input.value;
              persistSpeedUp();
            });
            fcSel.addEventListener("change", persistSpeedUp);
            auSel.addEventListener("change", persistSpeedUp);
            const actions = createEl("div", body, null, "zoom-actions");
            const applyBtn = createEl("button", actions, "Vorbereiten", "zoom-apply");
            applyBtn.type = "button";
            applyBtn.dataset.applyEffect = "speed-up";
            const confirmEl = createEl("span", actions, "", "zoom-confirm");
            confirmEl.setAttribute("aria-live", "polite");
            applyBtn.title = "Legt eine Sequenzkopie an, schneidet und markiert die Clips. Das Tempo stellst du danach mit Strg+R ein.";
            applyBtn.addEventListener("click", () => run2(() => applyTimeEffect("speed-up")));
            timeInputs["speed-up"] = { sp, du, fcSel, auSel, applyBtn, confirmEl };
            inputs.set("speed-up", { applyBtn, confirmEl });
          } else {
            const sp = makeTimeParamRow(controls, {
              label: "R\xFCcklauf",
              unit: "\xD7",
              min: speed.REWIND_LIMITS.minSpeed,
              max: speed.REWIND_LIMITS.maxSpeed,
              step: "0.5",
              value: tp.speed,
              param: "speed",
              ariaNum: "Rewind R\xFCckspul-Tempo (Faktor)",
              ariaRange: "Rewind R\xFCckspul-Tempo Regler"
            });
            const du = makeTimeParamRow(controls, {
              label: "Bereich",
              unit: "s",
              min: speed.REWIND_LIMITS.minDuration,
              max: speed.REWIND_LIMITS.maxDuration,
              step: "0.1",
              value: tp.duration,
              param: "duration",
              ariaNum: "Rewind Bereich (s)",
              ariaRange: "Rewind Bereich Regler"
            });
            const rp = makeTimeParamRow(controls, {
              label: "Wdh.",
              unit: "\xD7",
              min: speed.REWIND_LIMITS.minRepeats,
              max: speed.REWIND_LIMITS.maxRepeats,
              step: "1",
              value: tp.repeats,
              param: "repeats",
              ariaNum: "Rewind Anzahl Wiederholungen",
              ariaRange: "Rewind Wiederholungen Regler"
            });
            const replaySel = makeTimeSelectRow(controls, {
              label: "Replay",
              param: "replaySpeed",
              aria: "Tempo der Wiederholung nach dem Rewind",
              options: [
                ["1", "1\xD7 Normaltempo"],
                ["0.75", "0,75\xD7 Langsam"],
                ["0.5", "0,5\xD7 Zeitlupe"]
              ],
              value: tp.replaySpeed
            });
            const auSel = makeTimeSelectRow(controls, {
              label: "Ton",
              param: "audioMode",
              aria: "Ton im R\xFCcklauf",
              options: [
                ["mute", "Stumm"],
                ["reverse", "R\xFCckw\xE4rts abspielen"]
              ],
              value: tp.audioMode
            });
            const lookSel = makeTimeSelectRow(controls, {
              label: "Look",
              param: "look",
              aria: "Optionaler Look im R\xFCcklauf",
              options: [
                ["none", "Keiner"],
                ["vhs", "VHS-Look (Lumetri)"],
                ["glitch", "Glitch-Shake (Transform)"]
              ],
              value: tp.look
            });
            const sndSel = makeTimeSelectRow(controls, {
              label: "Sound A3",
              param: "soundFile",
              aria: "Optionaler Rewind-Sound aus Sound Library (A3)",
              options: [["", "Kein Sound"]],
              value: tp.soundFile || ""
            });
            sndSel.addEventListener("focus", populateRewindSounds);
            sndSel.addEventListener("mousedown", populateRewindSounds);
            const persistRewind = () => {
              try {
                timePrefs.rewind = speed.validateRewind({
                  speed: Number(String(sp.input.value).replace(",", ".")),
                  duration: Number(String(du.input.value).replace(",", ".")),
                  repeats: Number(rp.input.value),
                  replaySpeed: Number(replaySel.value),
                  audioMode: auSel.value,
                  look: lookSel.value,
                  soundFile: sndSel.value,
                  soundGain: 0
                });
                speed.saveTimePrefs(timePrefs);
              } catch (_) {
              }
            };
            sp.range.addEventListener("input", () => {
              sp.input.value = sp.range.value;
              persistRewind();
            });
            sp.input.addEventListener("input", () => {
              sp.range.value = sp.input.value;
              persistRewind();
            });
            du.range.addEventListener("input", () => {
              du.input.value = du.range.value;
              persistRewind();
            });
            du.input.addEventListener("input", () => {
              du.range.value = du.input.value;
              persistRewind();
            });
            rp.range.addEventListener("input", () => {
              rp.input.value = rp.range.value;
              persistRewind();
            });
            rp.input.addEventListener("input", () => {
              rp.range.value = rp.input.value;
              persistRewind();
            });
            replaySel.addEventListener("change", persistRewind);
            auSel.addEventListener("change", persistRewind);
            lookSel.addEventListener("change", persistRewind);
            sndSel.addEventListener("change", persistRewind);
            const actions = createEl("div", body, null, "zoom-actions");
            const applyBtn = createEl("button", actions, "Vorbereiten", "zoom-apply");
            applyBtn.type = "button";
            applyBtn.dataset.applyEffect = "rewind";
            const confirmEl = createEl("span", actions, "", "zoom-confirm");
            confirmEl.setAttribute("aria-live", "polite");
            applyBtn.title = "Legt eine Sequenzkopie an, schneidet und markiert die Clips. Das Tempo stellst du danach mit Strg+R ein.";
            applyBtn.addEventListener("click", () => run2(() => applyTimeEffect("rewind")));
            timeInputs.rewind = { sp, du, rp, replaySel, auSel, lookSel, sndSel, applyBtn, confirmEl };
            inputs.set("rewind", { applyBtn, confirmEl });
          }
        }
        function populateRewindSounds() {
          const rw = timeInputs.rewind;
          if (!rw || !rw.sndSel) return;
          const prev = rw.sndSel.value || timePrefs.rewind && timePrefs.rewind.soundFile || "";
          const sounds = readSoundLibraryOptions();
          rw.sndSel.replaceChildren();
          rw.sndSel.add(new Option("Kein Sound", ""));
          for (const s2 of sounds) rw.sndSel.add(new Option(s2.name, s2.file));
          if (prev && sounds.some((s2) => s2.file === prev)) rw.sndSel.value = prev;
          else rw.sndSel.value = "";
        }
        function syncTimeUIFromPrefs() {
          const su = timeInputs["speed-up"];
          if (su && timePrefs["speed-up"]) {
            su.sp.input.value = su.sp.range.value = String(timePrefs["speed-up"].speed);
            su.du.input.value = su.du.range.value = String(timePrefs["speed-up"].duration);
            su.fcSel.value = timePrefs["speed-up"].facecamMode;
            su.auSel.value = timePrefs["speed-up"].audioMode;
          }
          const rw = timeInputs.rewind;
          if (rw && timePrefs.rewind) {
            rw.sp.input.value = rw.sp.range.value = String(timePrefs.rewind.speed);
            rw.du.input.value = rw.du.range.value = String(timePrefs.rewind.duration);
            rw.rp.input.value = rw.rp.range.value = String(timePrefs.rewind.repeats);
            rw.replaySel.value = String(timePrefs.rewind.replaySpeed);
            rw.auSel.value = timePrefs.rewind.audioMode;
            rw.lookSel.value = timePrefs.rewind.look;
            if (timePrefs.rewind.soundFile && !Array.from(rw.sndSel.options).some((o) => o.value === timePrefs.rewind.soundFile)) {
              rw.sndSel.add(new Option(path.basename(timePrefs.rewind.soundFile), timePrefs.rewind.soundFile));
            }
            rw.sndSel.value = timePrefs.rewind.soundFile || "";
          }
        }
        const presetSection = createEl("section", sectionsHost, null, "effects-section");
        presetSection.dataset.section = "effect-presets";
        createEl("h2", presetSection, "Effekt-Presets");
        const presetSaveRow = createEl("div", presetSection, null, "effects-preset-row");
        const presetNameInput = createEl("input", presetSaveRow);
        presetNameInput.type = "text";
        presetNameInput.id = "effectPresetName";
        presetNameInput.placeholder = "Preset-Name";
        presetNameInput.setAttribute("aria-label", "Name f\xFCr Effekt-Preset");
        const presetSaveBtn = createEl("button", presetSaveRow, "Speichern", "small");
        presetSaveBtn.id = "effectPresetSave";
        presetSaveBtn.type = "button";
        const presetExportBtn = createEl("button", presetSaveRow, "Exportieren", "small");
        presetExportBtn.id = "effectPresetExport";
        presetExportBtn.type = "button";
        const presetImportBtn = createEl("button", presetSaveRow, "Importieren", "small");
        presetImportBtn.id = "effectPresetImport";
        presetImportBtn.type = "button";
        const presetFileInput = createEl("input", presetSaveRow);
        presetFileInput.type = "file";
        presetFileInput.id = "effectPresetFile";
        presetFileInput.accept = ".json";
        presetFileInput.hidden = true;
        const presetLoadRow = createEl("div", presetSection, null, "effects-preset-row");
        const presetSelect = createEl("select", presetLoadRow);
        presetSelect.id = "effectPresetSelect";
        presetSelect.setAttribute("aria-label", "Gespeichertes Effekt-Preset");
        const presetLoadBtn = createEl("button", presetLoadRow, "Laden", "small");
        presetLoadBtn.id = "effectPresetLoad";
        presetLoadBtn.type = "button";
        const presetDelBtn = createEl("button", presetLoadRow, "L\xF6schen", "small");
        presetDelBtn.id = "effectPresetDelete";
        presetDelBtn.type = "button";
        function syncUIFromPrefs() {
          for (const eff of zoom.EFFECTS) {
            const pair = inputs.get(eff.id);
            if (!pair || !prefs[eff.id]) continue;
            pair.sInput.value = pair.sRange.value = String(prefs[eff.id].strength);
            pair.dInput.value = pair.dRange.value = String(prefs[eff.id].duration);
            if (pair.stInput && prefs[eff.id].steps) pair.stInput.value = pair.stRange.value = String(prefs[eff.id].steps);
            if (pair.duInput && prefs[eff.id].duty) pair.duInput.value = pair.duRange.value = String(prefs[eff.id].duty);
            if (pair.fqInput && prefs[eff.id].freq) pair.fqInput.value = pair.fqRange.value = String(prefs[eff.id].freq);
            if (pair.eaSel && prefs[eff.id].ease) pair.eaSel.value = prefs[eff.id].ease;
          }
          targetSel.value = targetPrefs.target;
          anchorSel.value = targetPrefs.anchor;
          keepGameCheck.checked = !!targetPrefs.keepGameplay;
        }
        function renderPresetOptions() {
          const list = zoom.readEffectPresets();
          const prev = presetSelect.value;
          presetSelect.replaceChildren();
          if (!list.length) {
            presetSelect.add(new Option("Noch keine Presets", ""));
            presetLoadBtn.disabled = presetDelBtn.disabled = true;
            return;
          }
          for (const p of list) presetSelect.add(new Option(p.name, p.name));
          if (list.some((p) => p.name === prev)) presetSelect.value = prev;
          presetLoadBtn.disabled = presetDelBtn.disabled = false;
        }
        renderPresetOptions();
        presetSaveBtn.addEventListener("click", () => run2(async () => {
          const name = presetNameInput.value.trim();
          if (!name) throw Error("Bitte einen Preset-Namen eingeben.");
          const list = zoom.readEffectPresets().filter((p) => p.name !== name);
          list.push({ name, values: JSON.parse(JSON.stringify(prefs)), target: { ...targetPrefs } });
          zoom.saveEffectPresets(list);
          renderPresetOptions();
          presetSelect.value = name;
          status2(`Effekt-Preset \u201E${name}\u201C gespeichert.`);
        }));
        presetLoadBtn.addEventListener("click", () => run2(async () => {
          const name = presetSelect.value;
          const hit = zoom.readEffectPresets().find((p) => p.name === name);
          if (!hit) throw Error("Effekt-Preset nicht gefunden.");
          prefs = { ...zoom.readPrefs(), ...hit.values };
          zoom.savePrefs(prefs);
          if (hit.target) {
            targetPrefs = { ...targetPrefs, ...hit.target };
            zoom.saveTargetPrefs(targetPrefs);
          }
          syncUIFromPrefs();
          presetNameInput.value = hit.name;
          status2(`Effekt-Preset \u201E${hit.name}\u201C geladen.`);
        }));
        presetDelBtn.addEventListener("click", () => run2(async () => {
          const name = presetSelect.value;
          if (!name) return;
          const list = zoom.readEffectPresets().filter((p) => p.name !== name);
          zoom.saveEffectPresets(list);
          renderPresetOptions();
          status2(`Effekt-Preset \u201E${name}\u201C gel\xF6scht.`);
        }));
        presetExportBtn.addEventListener("click", () => run2(async () => {
          const name = presetNameInput.value.trim() || presetSelect.value || "Effekt-Preset";
          const json = zoom.exportEffectPreset(name, prefs, targetPrefs);
          const { storage: storage2 } = require_bridge();
          const targetFile = await storage2.localFileSystem.getFileForSaving(name.replace(/[^a-zA-Z0-9_-]+/g, "_") + ".json");
          if (!targetFile) {
            status2("Preset-Export abgebrochen.");
            return;
          }
          await targetFile.write(json);
          status2(`Effekt-Preset \u201E${name}\u201C exportiert: ${targetFile.nativePath}`);
        }));
        presetImportBtn.addEventListener("click", () => presetFileInput.click());
        presetFileInput.addEventListener("change", (e) => {
          const file = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!file) return;
          run2(async () => {
            const text = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ""));
              reader.onerror = () => reject(Error("Preset-Datei nicht lesbar."));
              reader.readAsText(file);
            });
            const parsed = zoom.parseEffectPreset(text);
            const list = zoom.readEffectPresets().filter((p) => p.name !== parsed.name);
            list.push(parsed);
            zoom.saveEffectPresets(list);
            prefs = { ...zoom.readPrefs(), ...parsed.values };
            zoom.savePrefs(prefs);
            if (parsed.target) {
              targetPrefs = { ...targetPrefs, ...parsed.target };
              zoom.saveTargetPrefs(targetPrefs);
            }
            syncUIFromPrefs();
            renderPresetOptions();
            presetSelect.value = parsed.name;
            presetNameInput.value = parsed.name;
            status2(`Effekt-Preset \u201E${parsed.name}\u201C importiert und geladen.`);
          });
        });
        const historySection = createEl("section", sectionsHost, null, "effects-section");
        historySection.dataset.section = "zoom-history";
        const histHead = createEl("div", historySection, null, "zoom-history-head");
        createEl("h2", histHead, "Gesetzte Effekte");
        const undoBtn = createEl("button", histHead, "Letzten Effekt r\xFCckg\xE4ngig", "small");
        undoBtn.id = "undoLastZoom";
        undoBtn.type = "button";
        undoBtn.disabled = true;
        const listEl = createEl("ul", historySection, null, "zoom-list");
        listEl.id = "zoomList";
        function renderContext() {
          updateTrackBadges();
          if (!current || !current.seqId) {
            contextText.textContent = "Kein aktiver Short";
          } else {
            const tc = zoom.formatTimecode(current.playhead, current.fps);
            contextText.textContent = (current.isShort ? "" : "Kein Short: ") + current.seqName + " \xB7 " + tc;
          }
          renderList();
        }
        function renderList() {
          listEl.replaceChildren();
          const items = current && current.seqId ? zoom.zoomsForSequence(zoom.readZooms(), current.projectId, current.seqId) : [];
          undoBtn.disabled = items.length === 0;
          if (!items.length) {
            const empty = createEl(
              "li",
              listEl,
              current && current.seqId ? "Noch keine Effekte in diesem Short." : "SHORT_-Timeline \xF6ffnen und \u201EAktualisieren\u201C w\xE4hlen.",
              "zoom-empty"
            );
            empty.dataset.empty = "true";
            return;
          }
          const fps = current && current.fps || 60;
          for (let i = items.length - 1; i >= 0; i--) {
            const z = items[i];
            const isTime = zoom.paramOf(z) === "time";
            const effDef = isTime ? speed.getTimeEffect(z.type) : zoom.getEffect(z.type);
            const li = createEl("li", listEl, null, "zoom-item");
            li.dataset.recordId = z.id;
            const vis = EFFECT_VISUALS[z.type];
            if (vis) li.style.setProperty("--eff-accent", vis.color);
            const mainRow = createEl("div", li, null, "zoom-item-main");
            createEl("strong", mainRow, z.label);
            if (isTime) {
              createEl("span", mainRow, speed.formatTimeSummary(z, fps));
            } else {
              const durText = Number(z.duration).toFixed(2).replace(".", ",");
              createEl(
                "span",
                mainRow,
                `${z.trackName} \xB7 ${zoom.formatTimecode(z.timelineStart, fps)} \xB7 ${zoom.paramOf(z) === "scale" ? "+" : ""}${String(z.strength).replace(".", ",")} % (${durText} s)`
              );
            }
            const delBtn = createEl("button", mainRow, "\u2715", "small zoom-item-del");
            delBtn.type = "button";
            delBtn.dataset.deleteEffect = z.id;
            delBtn.title = `Effekt entfernen: ${z.label}`;
            delBtn.setAttribute("aria-label", `Effekt l\xF6schen: ${z.label} auf ${z.trackName}`);
            delBtn.addEventListener("click", () => run2(() => removeEffectById(z.id)));
            if (isTime) continue;
            const L = zoom.limitsOf(effDef);
            const durRow = createEl("div", li, null, "zoom-item-dur-row");
            createEl("span", durRow, "Dauer (s)", "zoom-item-dur-label");
            const durRange = createEl("input", durRow, null, "zoom-item-dur-range");
            durRange.type = "range";
            durRange.min = String(L.minDuration);
            durRange.max = String(L.maxDuration);
            durRange.step = "0.05";
            durRange.value = String(z.duration);
            durRange.setAttribute("aria-label", `${z.label} Dauer anpassen Regler`);
            const durNum = createEl("input", durRow, null, "zoom-item-dur");
            durNum.type = "number";
            durNum.min = String(L.minDuration);
            durNum.max = String(L.maxDuration);
            durNum.step = "0.05";
            durNum.value = String(z.duration);
            durNum.dataset.editDur = z.id;
            durNum.setAttribute("aria-label", `${z.label} Dauer (s)`);
            durRange.addEventListener("input", () => {
              durNum.value = durRange.value;
            });
            durNum.addEventListener("input", () => {
              const v = Number(String(durNum.value).replace(",", "."));
              if (Number.isFinite(v) && v >= L.minDuration && v <= L.maxDuration) durRange.value = String(v);
            });
            const durApply = createEl("button", durRow, "\xC4ndern", "small zoom-item-apply-dur");
            durApply.type = "button";
            durApply.dataset.applyDur = z.id;
            durApply.addEventListener("click", () => run2(() => changeEffectDuration(z.id, Number(String(durNum.value).replace(",", ".")))));
          }
        }
        function showConfirmation(effectId, timecode) {
          const pair = inputs.get(effectId);
          if (!pair) return;
          if (confirmTimers.has(effectId)) {
            clearTimeout(confirmTimers.get(effectId));
          }
          pair.applyBtn.classList.add("is-confirmed");
          pair.applyBtn.textContent = "\u2713 Gesetzt";
          pair.confirmEl.textContent = `\u2713 ${timecode}`;
          pair.confirmEl.classList.add("visible");
          const timer = setTimeout(() => {
            pair.applyBtn.classList.remove("is-confirmed");
            pair.applyBtn.textContent = "Anwenden";
            pair.confirmEl.classList.remove("visible");
            confirmTimers.delete(effectId);
          }, 2200);
          if (timer && typeof timer.unref === "function") timer.unref();
          confirmTimers.set(effectId, timer);
        }
        async function resolveShortLayout(info, role) {
          try {
            const c = await update2.context({ id: info.projectId, seqId: info.seqId });
            const trackIndex = role === "face" ? c.T.face : role === "flash" ? FLASH_TRACK : c.T.game;
            let faceAnchor = null;
            const gameClip = c.clip("v" + (c.T.game + 1));
            const faceClip = c.old.camSource === "Separater Clip" ? c.clip("v" + (c.T.face + 1)) : null;
            if (gameClip) {
              const g = model2.layout(c.old, gameClip, faceClip);
              if (g && g.face && g.face.rect) faceAnchor = zoom.cropAnchor(g.face.rect);
            }
            return {
              trackIndex,
              anchor: role === "face" ? faceAnchor : null,
              faceAnchor,
              gameIndex: c.T.game,
              faceIndex: c.T.face,
              itemsIndex: c.T.items,
              dir: c.dir
            };
          } catch (ignore) {
            return { trackIndex: null, anchor: null, faceAnchor: null, gameIndex: null, faceIndex: null, itemsIndex: null, dir: null };
          }
        }
        function resolveTargetList(info, eff, resolved) {
          const fallbackGame = info.tracks && info.tracks[5] && info.tracks[5].clip ? 5 : 2;
          const gameIdx = resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame;
          const faceIdx = resolved.faceIndex !== null ? resolved.faceIndex : 1;
          const itemsIdx = resolved.itemsIndex !== null ? resolved.itemsIndex : 3;
          const overlayIdx = info.tracks && info.tracks[itemsIdx] && info.tracks[itemsIdx].clip ? itemsIdx : info.tracks && info.tracks[10] && info.tracks[10].clip ? 10 : itemsIdx;
          if (eff.role === "flash") {
            return [{ trackIndex: FLASH_TRACK, refIndex: gameIdx, role: "flash" }];
          }
          if (eff.role === "face") {
            const tr = info.tracks && info.tracks[faceIdx];
            if (tr && tr.exists && !tr.clip) {
              throw Error(`${eff.name} braucht eine Facecam auf V${faceIdx + 1}. Dieser Short hat dort keinen Clip.`);
            }
            return [{ trackIndex: faceIdx, refIndex: faceIdx, role: "face" }];
          }
          const mode = targetPrefs.target || "auto";
          let list;
          if (mode === "game") list = [{ trackIndex: gameIdx, refIndex: gameIdx, role: "game" }];
          else if (mode === "face") list = [{ trackIndex: faceIdx, refIndex: faceIdx, role: "face" }];
          else if (mode === "overlay") list = [{ trackIndex: overlayIdx, refIndex: overlayIdx, role: "overlay" }];
          else if (mode === "all") {
            const seen = /* @__PURE__ */ new Set();
            list = [];
            for (const entry of [
              { trackIndex: gameIdx, refIndex: gameIdx, role: "game" },
              { trackIndex: faceIdx, refIndex: faceIdx, role: "face" },
              { trackIndex: overlayIdx, refIndex: overlayIdx, role: "overlay" }
            ]) {
              if (seen.has(entry.trackIndex)) continue;
              const tr = info.tracks && info.tracks[entry.trackIndex];
              if (tr && tr.exists && tr.clipCount === 1 && tr.clip) {
                seen.add(entry.trackIndex);
                list.push(entry);
              }
            }
            if (!list.length) list = [{ trackIndex: gameIdx, refIndex: gameIdx, role: "game" }];
          } else {
            const idx = resolved.trackIndex !== null ? resolved.trackIndex : eff.role === "game" ? fallbackGame : eff.defaultTrack;
            list = [{ trackIndex: idx, refIndex: idx, role: eff.role }];
          }
          if (targetPrefs.keepGameplay) {
            list = list.filter((x) => x.trackIndex !== gameIdx);
            if (!list.length) {
              throw Error("Option \u201EGameplay bleibt gleich gro\xDF\u201C ist aktiv. Ziel-Ebene auf Kamera oder Overlay stellen oder Option deaktivieren.");
            }
          }
          return list;
        }
        async function refresh2(silent = false) {
          current = await call2("playhead");
          renderContext();
          if (!silent) {
            if (!current.seqId) status2("Keine aktive Sequenz in Premiere ge\xF6ffnet.");
            else if (!current.isShort)
              status2(`Aktive Sequenz \u201E${current.seqName}\u201C ist kein Short. Eine SHORT_-Timeline \xF6ffnen.`, true);
            else
              status2(
                `Playhead aktualisiert: ${current.seqName} \xB7 ${zoom.formatTimecode(current.playhead, current.fps)}`
              );
          }
        }
        async function applyEffect(effectId) {
          const eff = zoom.getEffect(effectId);
          const pair = inputs.get(effectId);
          const strength = Number(String(pair.sInput.value).replace(",", "."));
          const duration = Number(String(pair.dInput.value).replace(",", "."));
          const clean = zoom.validateParams(effectId, strength, duration);
          const extraOpts = {};
          if (pair.stInput) extraOpts.steps = Math.max(2, Math.min(6, Math.round(Number(pair.stInput.value) || 3)));
          if (pair.duInput) extraOpts.duty = Math.max(20, Math.min(85, Math.round(Number(pair.duInput.value) || 55)));
          if (pair.fqInput) extraOpts.freq = Math.max(8, Math.min(40, Math.round(Number(pair.fqInput.value) || 24)));
          if (pair.eaSel) extraOpts.ease = pair.eaSel.value;
          prefs[effectId] = { strength: clean.strength, duration: clean.duration, ...extraOpts };
          zoom.savePrefs(prefs);
          const info = await call2("playhead");
          current = info;
          renderContext();
          if (!info.seqId) throw Error("Zuerst eine SHORT_-Timeline in Premiere \xF6ffnen.");
          if (!info.isShort)
            throw Error(
              `Aktive Sequenz \u201E${info.seqName}\u201C ist kein Short. Bitte eine SHORT_-Timeline \xF6ffnen.`
            );
          const resolved = await resolveShortLayout(info, eff.role);
          const targets = resolveTargetList(info, eff, resolved);
          const isFlash = eff.role === "flash";
          const notes = [];
          const appliedTracks = [];
          let lastPlan = null;
          const existing = zoom.zoomsForSequence(
            zoom.readZooms(),
            info.projectId,
            info.seqId
          );
          const planned = [];
          const plannedRecords = existing.slice();
          for (const target of targets) {
            const trackIndex = target.trackIndex;
            const trackName = "V" + (trackIndex + 1);
            const refIndex = target.refIndex;
            const refName = "V" + (refIndex + 1);
            const trackInfo = info.tracks && info.tracks[refIndex];
            if (!trackInfo || !trackInfo.exists)
              throw Error(`Bildspur ${refName} fehlt im aktiven Short.`);
            if (!isFlash && trackInfo.locked)
              throw Error(`Bildspur ${refName} ist gesperrt. Spur zuerst entsperren.`);
            if (trackInfo.clipCount !== 1 || !trackInfo.clip)
              throw Error(
                `Auf ${refName} muss genau ein Clip liegen (gefunden: ${trackInfo.clipCount || 0}).`
              );
            const flashInfo = isFlash && info.tracks && info.tracks[trackIndex];
            if (flashInfo && flashInfo.exists && flashInfo.locked)
              throw Error(`Bildspur ${trackName} ist gesperrt. Spur zuerst entsperren.`);
            let anchor = null;
            if (targetPrefs.anchor === "center") anchor = [0.5, 0.5];
            else if (targetPrefs.anchor === "facecam") anchor = resolved.faceAnchor || resolved.anchor;
            else if (target.role === "face") anchor = resolved.faceAnchor || resolved.anchor;
            const plan = zoom.planZoom({
              effectId,
              strength: clean.strength,
              duration: clean.duration,
              playhead: info.playhead,
              clip: trackInfo.clip,
              fps: info.fps,
              existing: plannedRecords,
              trackIndex,
              anchor,
              ...extraOpts
            });
            if (isFlash && !resolved.dir)
              throw Error("Flash braucht einen mit TRIPPY STUDIO erstellten Short (Medienordner nicht gefunden).");
            planned.push({ target, plan });
            plannedRecords.push({
              trackIndex: plan.trackIndex,
              param: plan.param,
              timelineStart: plan.timelineStart,
              timelineEnd: plan.timelineEnd
            });
          }
          const applied = [];
          try {
            for (const item of planned) {
              const { target, plan } = item;
              let hostResult;
              if (isFlash) {
                const file = flashImage(resolved.dir, info.frameWidth || 1080, info.frameHeight || 1920);
                hostResult = await call2("flash", info.projectId, info.seqId, Object.assign({}, plan, { file }));
              } else {
                hostResult = await call2("zoom", info.projectId, info.seqId, Object.assign({}, plan, { role: target.role, keepKeys: zoom.keepKeysFor(plannedRecords, plan) }));
              }
              const record = {
                id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
                projectId: info.projectId,
                seqId: info.seqId,
                trackIndex: plan.trackIndex,
                trackName: plan.trackName,
                role: target.role,
                clipNodeId: hostResult && hostResult.clipNodeId || plan.clipNodeId,
                type: plan.effectId,
                param: plan.param,
                base: hostResult && hostResult.base || null,
                anchor: plan.anchor || null,
                label: plan.label,
                strength: plan.strength,
                duration: plan.duration,
                timelineStart: plan.timelineStart,
                timelineEnd: plan.timelineEnd,
                clipStart: plan.clipStart,
                clipEnd: plan.clipEnd,
                keys: plan.keys.map((k) => k.time),
                shortened: plan.shortened,
                ...extraOpts
              };
              zoom.addZoomRecord(record);
              applied.push(record);
              appliedTracks.push(plan.trackName);
              lastPlan = plan;
              if (hostResult && hostResult.note) notes.push(hostResult.note);
            }
          } catch (err) {
            if (applied.length) {
              const failedRollback = [];
              for (let i = applied.length - 1; i >= 0; i--) {
                const rec = applied[i];
                const remainingOnTrack = zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId).filter(
                  (z) => z.id !== rec.id && z.trackIndex === rec.trackIndex && zoom.paramOf(z) === zoom.paramOf(rec)
                ).length;
                try {
                  if (zoom.paramOf(rec) === "opacity") {
                    await call2("unflash", info.projectId, info.seqId, {
                      trackIndex: rec.trackIndex,
                      clipNodeId: rec.clipNodeId
                    });
                  } else {
                    await call2("unzoom", info.projectId, info.seqId, {
                      trackIndex: rec.trackIndex,
                      clipNodeId: rec.clipNodeId,
                      keys: rec.keys,
                      remainingCount: remainingOnTrack,
                      param: zoom.paramOf(rec),
                      base: rec.base || null,
                      keepKeys: zoom.keepKeysFor(zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId), rec)
                    });
                  }
                  zoom.removeZoomRecord(rec.id);
                } catch (_) {
                  failedRollback.push(rec.trackName);
                }
              }
              if (failedRollback.length) {
                throw Error(
                  `${err.message} R\xFCcknahme auf ${failedRollback.join(", ")} fehlgeschlagen; bitte Verlauf/Timeline pr\xFCfen.`
                );
              }
              throw Error(`${err.message} Bereits gesetzte Spuren wurden zur\xFCckgenommen.`);
            }
            throw err;
          } finally {
            renderList();
          }
          const tc = zoom.formatTimecode(lastPlan.timelineStart, info.fps);
          showConfirmation(effectId, tc);
          const parts = [
            `${lastPlan.label} auf ${appliedTracks.join(", ")} bei ${tc} gesetzt.`
          ];
          if (lastPlan.shortened) {
            parts.push(
              `Auf Clipende gek\xFCrzt (${lastPlan.duration.toFixed(2).replace(".", ",")} s statt ${lastPlan.requestedDuration.toFixed(2).replace(".", ",")} s).`
            );
          }
          if (notes.length) parts.push(notes.join(" "));
          status2(parts.join(" "));
        }
        async function applyTimeEffect(effectId) {
          if (pendingTime) throw Error("Erst den vorbereiteten Zeit-Effekt mit \u201EFertig\u201C abschlie\xDFen oder \u201EAbbrechen\u201C.");
          const info = await call2("playhead");
          current = info;
          renderContext();
          if (!info.seqId) throw Error("Zuerst eine SHORT_-Timeline in Premiere \xF6ffnen.");
          if (!info.isShort) {
            throw Error(`Aktive Sequenz \u201E${info.seqName}\u201C ist kein Short. Bitte eine SHORT_-Timeline \xF6ffnen.`);
          }
          const resolved = await resolveShortLayout(info, "game");
          const fallbackGame = info.tracks && info.tracks[5] && (info.tracks[5].clipAtPlayhead || info.tracks[5].clip) ? 5 : 2;
          const gameIndex = resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame;
          const faceIndex = resolved.faceIndex !== null ? resolved.faceIndex : 1;
          const itemsIndex = resolved.itemsIndex !== null ? resolved.itemsIndex : 3;
          const gameTrack = info.tracks && info.tracks[gameIndex];
          const gameClip = gameTrack && (gameTrack.clipAtPlayhead || gameTrack.clip);
          if (!gameTrack || !gameTrack.exists || !gameClip) {
            throw Error(`Auf V${gameIndex + 1} (Gameplay) wurde am Playhead kein Clip gefunden.`);
          }
          if (gameTrack.locked) {
            throw Error(`Bildspur V${gameIndex + 1} ist gesperrt. Spur zuerst entsperren.`);
          }
          if (effectId === "speed-up") {
            const ui2 = timeInputs["speed-up"];
            const opts2 = speed.validateSpeedUp({
              speed: Number(String(ui2.sp.input.value).replace(",", ".")),
              duration: Number(String(ui2.du.input.value).replace(",", ".")),
              facecamMode: ui2.fcSel.value,
              audioMode: ui2.auSel.value
            });
            timePrefs["speed-up"] = opts2;
            speed.saveTimePrefs(timePrefs);
            const plan2 = speed.planSpeedUp({
              ...opts2,
              playhead: info.playhead,
              clip: gameClip,
              fps: info.fps,
              gameIndex,
              faceIndex,
              itemsIndex
            });
            const hostResult2 = await call2("speedUp", info.projectId, info.seqId, plan2);
            startPending("speed-up", info, plan2, hostResult2, gameIndex);
            return;
          }
          const ui = timeInputs.rewind;
          const opts = speed.validateRewind({
            speed: Number(String(ui.sp.input.value).replace(",", ".")),
            duration: Number(String(ui.du.input.value).replace(",", ".")),
            repeats: Number(ui.rp.input.value),
            replaySpeed: Number(ui.replaySel.value),
            audioMode: ui.auSel.value,
            look: ui.lookSel.value,
            soundFile: ui.sndSel.value,
            soundGain: 0
          });
          timePrefs.rewind = opts;
          speed.saveTimePrefs(timePrefs);
          const plan = speed.planRewind({
            ...opts,
            playhead: info.playhead,
            clip: gameClip,
            fps: info.fps,
            gameIndex,
            faceIndex,
            itemsIndex
          });
          const hostResult = await call2("rewind", info.projectId, info.seqId, plan);
          startPending("rewind", info, plan, hostResult, gameIndex);
        }
        function refsText(refs) {
          const names = [];
          for (const r of refs || []) {
            const n = (r.audio ? "A" : "V") + (r.track + 1);
            if (!names.includes(n)) names.push(n);
          }
          return names.join(", ");
        }
        function startPending(effectId, info, plan, hostResult, gameIndex) {
          if (!hostResult || !hostResult.manual || !Array.isArray(hostResult.steps) || !hostResult.steps.length) {
            throw Error("Premiere hat keine Clips f\xFCr das Tempo vorbereitet.");
          }
          if (hostResult.seqId) {
            current = { ...info, seqId: hostResult.seqId, seqName: hostResult.seqName };
            renderContext();
          }
          pendingTime = {
            effectId,
            projectId: info.projectId,
            originalId: info.seqId,
            copyId: hostResult.seqId || info.seqId,
            copyName: hostResult.seqName || info.seqName,
            fps: info.fps,
            gameIndex,
            plan,
            host: hostResult,
            step: 0
          };
          renderPending();
          status2(`${effectId === "speed-up" ? "Speed-Up" : "Rewind"} vorbereitet: ${pendingStepText()}`);
        }
        function pendingStepText() {
          if (!pendingTime) return "";
          const st = pendingTime.host.steps[pendingTime.step];
          const pct = Math.round(Number(st.speed) * 100);
          const rev = st.reverse ? "\u201ER\xFCckw\xE4rts abspielen\u201C AN" : "\u201ER\xFCckw\xE4rts abspielen\u201C AUS";
          const sel = pendingTime.host.manualSelect || pendingTime.selectFailed ? `Clips auf ${refsText(st.refs)} bei ${zoom.formatTimecode(st.refs[0].start, pendingTime.fps)} selbst markieren (Strg+Klick), dann` : `Markiert sind ${refsText(st.refs)}. In Premiere`;
          return `${sel} Strg+R \u2192 Geschwindigkeit ${pct} %, ${rev}, \u201ENachfolgende Clips verschieben\u201C AUS \u2192 OK. Danach hier \u201E${pendingTime.step < pendingTime.host.steps.length - 1 ? "Weiter" : "Fertig"}\u201C klicken.`;
        }
        function renderPending() {
          pendingBox.textContent = "";
          pendingBox.hidden = !pendingTime;
          if (!pendingTime) return;
          const steps = pendingTime.host.steps;
          const title = pendingTime.effectId === "speed-up" ? "Speed-Up" : "Rewind";
          createEl("strong", pendingBox, `${title} \xB7 Schritt ${pendingTime.step + 1} von ${steps.length}`);
          createEl("p", pendingBox, pendingStepText(), "time-pending-text");
          createEl("p", pendingBox, `Arbeitskopie: ${pendingTime.copyName}. Dein Original bleibt unver\xE4ndert.`, "time-pending-note");
          const row2 = createEl("div", pendingBox, null, "time-pending-actions");
          const last = pendingTime.step >= steps.length - 1;
          const goBtn = createEl("button", row2, last ? "Fertig" : "Weiter", "zoom-apply");
          goBtn.type = "button";
          goBtn.dataset.timeAction = last ? "finish" : "next";
          goBtn.addEventListener("click", () => run2(() => last ? finishPending() : nextPendingStep()));
          const cancelBtn = createEl("button", row2, "Abbrechen", "small");
          cancelBtn.type = "button";
          cancelBtn.dataset.timeAction = "cancel";
          cancelBtn.title = "Zur\xFCck zum Original. Die Arbeitskopie bleibt mit \u201E(abgebrochen)\u201C im Projekt.";
          cancelBtn.addEventListener("click", () => run2(() => cancelPending()));
        }
        async function nextPendingStep() {
          if (!pendingTime) return;
          pendingTime.step++;
          const st = pendingTime.host.steps[pendingTime.step];
          const r = await call2("timeSelect", pendingTime.projectId, pendingTime.copyId, { refs: st.refs });
          pendingTime.selectFailed = !!(r && r.manualSelect);
          renderPending();
          status2(pendingStepText());
        }
        async function cancelPending() {
          if (!pendingTime) return;
          const p = pendingTime;
          const r = await call2("timeCancel", p.projectId, p.copyId, { originalId: p.originalId });
          pendingTime = null;
          renderPending();
          if (r && r.seqId) {
            current = { ...current, seqId: r.seqId, seqName: r.seqName };
            renderContext();
          }
          status2(`Abgebrochen. Original \u201E${r && r.seqName || ""}\u201C ist wieder aktiv; die Kopie hei\xDFt jetzt \u201E\u2026 (abgebrochen)\u201C und kann gel\xF6scht werden.`);
        }
        async function finishPending() {
          if (!pendingTime) return;
          const p = pendingTime;
          const plan = p.plan;
          const tracksLabel = Array.isArray(p.host.tracks) && p.host.tracks.length ? p.host.tracks.join(" + ") : `V${p.gameIndex + 1}`;
          const tc = zoom.formatTimecode(plan.timelineStart, p.fps);
          const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
          if (p.effectId === "speed-up") {
            const r2 = await call2("speedUpFinish", p.projectId, p.copyId, {
              segments: p.host.segments,
              freeze: p.host.freeze,
              audioTrim: p.host.audioTrim
            });
            zoom.addZoomRecord({
              id,
              projectId: p.projectId,
              seqId: p.copyId,
              trackIndex: p.gameIndex,
              trackName: tracksLabel,
              type: "speed-up",
              param: "time",
              label: "Speed-Up",
              speed: Math.round(r2.speed * 100) / 100,
              duration: plan.duration,
              newDuration: r2.newDuration,
              delta: r2.delta,
              facecamMode: plan.facecamMode,
              audioMode: plan.audioMode,
              timelineStart: plan.timelineStart,
              timelineEnd: plan.timelineStart + r2.newDuration
            });
            pendingTime = null;
            renderPending();
            renderList();
            showConfirmation("speed-up", tc);
            status2(`Speed-Up (${String(Math.round(r2.speed * 100) / 100).replace(".", ",")}\xD7) auf ${tracksLabel} bei ${tc} fertig (${plan.duration.toFixed(2).replace(".", ",")} s \u2192 ${r2.newDuration.toFixed(2).replace(".", ",")} s). Arbeitskopie: ${p.copyName}.`);
            return;
          }
          const r = await call2("rewindFinish", p.projectId, p.copyId, {
            segments: p.host.segments,
            look: plan.look,
            glitchKeys: plan.glitchKeys,
            soundFile: plan.soundFile,
            soundGain: plan.soundGain
          });
          zoom.addZoomRecord({
            id,
            projectId: p.projectId,
            seqId: p.copyId,
            trackIndex: p.gameIndex,
            trackName: tracksLabel,
            type: "rewind",
            param: "time",
            label: "Rewind",
            speed: plan.speed,
            duration: plan.duration,
            repeats: plan.repeats,
            replaySpeed: plan.replaySpeed,
            delta: r.delta,
            audioMode: plan.audioMode,
            look: plan.look,
            timelineStart: plan.timelineStart,
            timelineEnd: plan.timelineEnd + r.delta
          });
          pendingTime = null;
          renderPending();
          renderList();
          showConfirmation("rewind", tc);
          const parts = [`Rewind auf ${tracksLabel} bei ${tc} fertig (Timeline +${r.delta.toFixed(2).replace(".", ",")} s).`];
          if (Array.isArray(r.soundTracks) && r.soundTracks.length) parts.push(`Rewind-Sound auf ${r.soundTracks.join(", ")}.`);
          if (r.note) parts.push(r.note);
          parts.push(`Arbeitskopie: ${p.copyName}.`);
          status2(parts.join(" "));
        }
        async function removeEffectById(recordId) {
          const info = await call2("playhead");
          current = info;
          renderContext();
          if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline \xF6ffnen.");
          const items = zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId);
          const target = items.find((z) => z.id === recordId);
          if (!target) throw Error("Effekt im Verlauf nicht mehr gefunden.");
          if (zoom.paramOf(target) === "time") {
            zoom.removeZoomRecord(target.id);
            renderList();
            status2(`Verlaufseintrag entfernt: ${target.label}. Speed-Up und Rewind stecken in der Arbeitskopie \u201E${info.seqName}\u201C \u2013 dein Original-Short ist unver\xE4ndert. Zum Zur\xFCckgehen das Original im Projektfenster \xF6ffnen.`);
            return;
          }
          const remainingOnTrack = items.filter(
            (z) => z.id !== target.id && z.trackIndex === target.trackIndex && zoom.paramOf(z) === zoom.paramOf(target)
          ).length;
          const hostResult = zoom.paramOf(target) === "opacity" ? await call2("unflash", info.projectId, info.seqId, { trackIndex: target.trackIndex, clipNodeId: target.clipNodeId }) : await call2("unzoom", info.projectId, info.seqId, {
            trackIndex: target.trackIndex,
            clipNodeId: target.clipNodeId,
            keys: target.keys,
            remainingCount: remainingOnTrack,
            param: zoom.paramOf(target),
            base: target.base || null,
            keepKeys: zoom.keepKeysFor(items, target)
          });
          zoom.removeZoomRecord(target.id);
          renderList();
          status2(
            `Effekt entfernt: ${target.label} auf ${target.trackName}.` + (hostResult && hostResult.note ? " " + hostResult.note : "")
          );
        }
        async function changeEffectDuration(recordId, newDuration) {
          const info = await call2("playhead");
          current = info;
          renderContext();
          if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline \xF6ffnen.");
          const items = zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId);
          const target = items.find((z) => z.id === recordId);
          if (!target) throw Error("Effekt im Verlauf nicht mehr gefunden.");
          const eff = zoom.getEffect(target.type);
          const clean = zoom.validateParams(target.type, target.strength, newDuration);
          const isFlash = zoom.paramOf(target) === "opacity";
          const resolved = await resolveShortLayout(info, target.role || eff.role);
          const fallbackGame = info.tracks && info.tracks[5] && info.tracks[5].clip ? 5 : 2;
          const refIndex = isFlash ? resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame : target.trackIndex;
          const trackInfo = info.tracks && info.tracks[refIndex];
          if (!trackInfo || !trackInfo.exists || trackInfo.clipCount !== 1 || !trackInfo.clip) {
            throw Error(`Clip auf V${refIndex + 1} f\xFCr Dauer-\xC4nderung nicht gefunden.`);
          }
          const others = items.filter((z) => z.id !== target.id);
          const newPlan = zoom.planZoom({
            effectId: target.type,
            strength: target.strength,
            duration: clean.duration,
            playhead: target.timelineStart,
            clip: trackInfo.clip,
            fps: info.fps,
            existing: others,
            trackIndex: target.trackIndex,
            anchor: target.anchor || null,
            steps: target.steps,
            duty: target.duty,
            freq: target.freq,
            ease: target.ease
          });
          const remainingOnTrack = others.filter(
            (z) => z.trackIndex === target.trackIndex && zoom.paramOf(z) === zoom.paramOf(target)
          ).length;
          let oldPlan = null;
          try {
            oldPlan = zoom.planZoom({
              effectId: target.type,
              strength: target.strength,
              duration: target.duration,
              playhead: target.timelineStart,
              clip: trackInfo.clip,
              fps: info.fps,
              existing: others,
              trackIndex: target.trackIndex,
              anchor: target.anchor || null,
              steps: target.steps,
              duty: target.duty,
              freq: target.freq,
              ease: target.ease
            });
          } catch (_) {
            oldPlan = null;
          }
          if (isFlash) {
            if (!resolved.dir) throw Error("Flash-Medienordner nicht gefunden.");
            const file = flashImage(resolved.dir, info.frameWidth || 1080, info.frameHeight || 1920);
            await call2("unflash", info.projectId, info.seqId, { trackIndex: target.trackIndex, clipNodeId: target.clipNodeId });
            let hostResult;
            try {
              hostResult = await call2("flash", info.projectId, info.seqId, Object.assign({}, newPlan, { file }));
            } catch (err) {
              let restored = null;
              if (oldPlan) {
                try {
                  restored = await call2("flash", info.projectId, info.seqId, Object.assign({}, oldPlan, { file }));
                } catch (_) {
                  restored = null;
                }
              }
              if (restored) {
                zoom.updateZoomRecord(target.id, {
                  clipNodeId: restored.clipNodeId || target.clipNodeId
                });
                renderList();
                throw Error(`Dauer-\xC4nderung fehlgeschlagen (${err.message}). Alter Effekt wurde wiederhergestellt.`);
              }
              zoom.removeZoomRecord(target.id);
              renderList();
              throw Error(`Dauer-\xC4nderung fehlgeschlagen (${err.message}). Alter Effekt konnte nicht wiederhergestellt werden und wurde aus dem Verlauf entfernt.`);
            }
            zoom.updateZoomRecord(target.id, {
              clipNodeId: hostResult && hostResult.clipNodeId || newPlan.clipNodeId,
              duration: newPlan.duration,
              timelineEnd: newPlan.timelineEnd,
              clipEnd: newPlan.clipEnd,
              keys: newPlan.keys.map((k) => k.time),
              shortened: newPlan.shortened
            });
          } else {
            await call2("unzoom", info.projectId, info.seqId, {
              trackIndex: target.trackIndex,
              clipNodeId: target.clipNodeId,
              keys: target.keys,
              remainingCount: remainingOnTrack,
              param: zoom.paramOf(target),
              base: target.base || null,
              keepKeys: zoom.keepKeysFor(items, target)
            });
            let hostResult;
            try {
              hostResult = await call2("zoom", info.projectId, info.seqId, Object.assign({}, newPlan, { role: target.role || eff.role }));
            } catch (err) {
              let restored = null;
              if (oldPlan) {
                try {
                  restored = await call2("zoom", info.projectId, info.seqId, Object.assign({}, oldPlan, { role: target.role || eff.role }));
                } catch (_) {
                  restored = null;
                }
              }
              if (restored) {
                zoom.updateZoomRecord(target.id, {
                  clipNodeId: restored.clipNodeId || target.clipNodeId,
                  base: restored.base || target.base || null
                });
                renderList();
                throw Error(`Dauer-\xC4nderung fehlgeschlagen (${err.message}). Alter Effekt wurde wiederhergestellt.`);
              }
              zoom.removeZoomRecord(target.id);
              renderList();
              throw Error(`Dauer-\xC4nderung fehlgeschlagen (${err.message}). Alter Effekt konnte nicht wiederhergestellt werden und wurde aus dem Verlauf entfernt.`);
            }
            zoom.updateZoomRecord(target.id, {
              clipNodeId: hostResult && hostResult.clipNodeId || newPlan.clipNodeId,
              base: hostResult && hostResult.base || target.base || null,
              duration: newPlan.duration,
              timelineEnd: newPlan.timelineEnd,
              clipEnd: newPlan.clipEnd,
              keys: newPlan.keys.map((k) => k.time),
              shortened: newPlan.shortened
            });
          }
          renderList();
          status2(`Dauer ge\xE4ndert: ${target.label} auf ${target.trackName} \u2192 ${newPlan.duration.toFixed(2).replace(".", ",")} s.`);
        }
        async function undoLast() {
          const info = await call2("playhead");
          current = info;
          renderContext();
          if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline \xF6ffnen.");
          const items = zoom.zoomsForSequence(
            zoom.readZooms(),
            info.projectId,
            info.seqId
          );
          if (!items.length) throw Error("Kein eigener Effekt im aktiven Short vorhanden.");
          const last = items[items.length - 1];
          await removeEffectById(last.id);
          status2(
            `Effekt r\xFCckg\xE4ngig gemacht: ${last.label} auf ${last.trackName}.`
          );
        }
        refreshBtn.addEventListener("click", () => run2(() => refresh2(false)));
        undoBtn.addEventListener("click", () => run2(undoLast));
        renderList();
        return {
          onShow() {
            prefs = zoom.readPrefs();
            targetPrefs = zoom.readTargetPrefs();
            timePrefs = speed.readTimePrefs();
            syncUIFromPrefs();
            syncTimeUIFromPrefs();
            renderPresetOptions();
            renderList();
            run2(() => refresh2(true));
          },
          refresh: () => run2(() => refresh2(false))
        };
      }
      module.exports = { initEffectsTab };
    }
  });

  // src/core/voice.js
  var require_voice = __commonJS({
    "src/core/voice.js"(exports, module) {
      var KEY = "trippy.voice.v1";
      var DURATION = { key: "duration", label: "Dauer", unit: "s", min: 0.2, max: 20, step: 0.1, value: 2 };
      var EFFECTS = [
        { id: "reverb", name: "Reverb", color: "#60a5fa", description: "Legt Hall auf die Stimme.", fields: [
          DURATION,
          { key: "hall", label: "Hall", unit: "%", min: 1, max: 100, step: 1, value: 40 },
          { key: "decay", label: "Nachhall", unit: "s", min: 0.2, max: 10, step: 0.1, value: 2.5 }
        ] },
        { id: "demon", name: "Demon Voice", color: "#f87171", description: "Macht die Stimme tiefer.", fields: [
          DURATION,
          { key: "depth", label: "Halbt\xF6ne", unit: "", min: 3, max: 12, step: 1, value: 6 },
          { key: "hall", label: "Hall", unit: "%", min: 0, max: 100, step: 1, value: 0 }
        ] },
        { id: "slow", name: "Slow Pitch", color: "#c084fc", description: "L\xE4sst die Stimme langsam tiefer werden.", fields: [
          DURATION,
          { key: "depth", label: "Halbt\xF6ne", unit: "", min: 1, max: 12, step: 1, value: 5 }
        ], curve: true }
      ];
      var effect = (id) => {
        const e = EFFECTS.find((x) => x.id === id);
        if (!e) throw Error("Unbekannter Stimmeffekt.");
        return e;
      };
      function clean(id, raw = {}) {
        var _a;
        const e = effect(id), out = {};
        for (const f of e.fields) {
          const text = String((_a = raw[f.key]) != null ? _a : f.value).trim().replace(",", "."), n = Number(text);
          if (!text || !Number.isFinite(n) || n < f.min || n > f.max)
            throw Error(`${e.name}: ${f.label} nur von ${f.min} bis ${f.max}${f.unit && " " + f.unit}.`);
          out[f.key] = n;
        }
        if (e.curve) out.curve = raw.curve === "late" ? "late" : "even";
        return out;
      }
      function read(storage2 = localStorage) {
        let saved = null;
        try {
          saved = JSON.parse(storage2.getItem(KEY) || "null");
        } catch (_) {
        }
        return Object.fromEntries(EFFECTS.map(({ id }) => {
          try {
            return [id, clean(id, (saved == null ? void 0 : saved[id]) || {})];
          } catch (_) {
            return [id, clean(id)];
          }
        }));
      }
      var save2 = (prefs, storage2 = localStorage) => storage2.setItem(KEY, JSON.stringify(prefs));
      function plan(id, values, playhead, tracks, chosen2) {
        const voice = tracks.find((t) => t.role === "Stimme");
        const track = voice ? voice.index : chosen2 === "" || chosen2 == null ? null : Number(chosen2);
        if (track === null)
          throw Error("Dieser Short hat keine getrennte Stimme. Unter \u201EStimme\u201C eine Tonspur w\xE4hlen; der Effekt wirkt dann auf deren gesamten Ton.");
        if (!tracks.some((t) => t.index === track)) throw Error("Die gew\xE4hlte Tonspur ist im Short leer.");
        const v = clean(id, values);
        return {
          effect: id,
          at: playhead,
          track,
          whole: !voice,
          duration: v.duration,
          depth: v.depth || 0,
          hall: v.hall || 0,
          decay: v.decay || 2.5,
          curve: v.curve || "even"
        };
      }
      module.exports = { EFFECTS, KEY, clean, read, save: save2, plan };
    }
  });

  // src/voice-tab.js
  var require_voice_tab = __commonJS({
    "src/voice-tab.js"(exports, module) {
      var { call: call2, disk, path } = require_bridge();
      var voice = require_voice();
      function init2(root, status2, run2) {
        const make = (tag, parent, text, cls) => {
          const n = document.createElement(tag);
          if (text != null) n.textContent = text;
          if (cls) n.className = cls;
          parent.appendChild(n);
          return n;
        };
        const prefs = voice.read(), section = make("section", root, null, "effects-section");
        section.dataset.section = "voice";
        make("h2", section, "Stimme");
        make("p", section, "Wirkt ab dem Abspielkopf auf die Stimme (A2). Der erste Effekt legt eine Kopie deines Shorts an, das Original bleibt erhalten. Bild und L\xE4nge \xE4ndern sich nicht.", "time-note");
        const targetRow = make("label", section, null, "effects-inline-field");
        make("span", targetRow, "Tonspur");
        const target = make("select", targetRow);
        target.id = "voiceTarget";
        targetRow.hidden = true;
        const cards = make("div", section, null, "zoom-cards");
        let lastSequence;
        function showTargets(tracks, sequence) {
          const old = lastSequence === sequence ? target.value : "";
          lastSequence = sequence;
          targetRow.hidden = tracks.some((t) => t.role === "Stimme");
          target.textContent = "";
          target.add(new Option("Bitte w\xE4hlen \u2026", ""));
          for (const t of tracks) target.add(new Option("A" + (t.index + 1) + (t.role ? " \xB7 " + t.role : " \xB7 gesamter Ton"), String(t.index)));
          target.value = tracks.some((t) => String(t.index) === old) ? old : "";
        }
        async function context() {
          const info = await call2("playhead");
          if (!info.isShort) throw Error("Zuerst eine SHORT_-Timeline in Premiere \xF6ffnen.");
          const state = await call2("voiceInfo", info.projectId, info.seqId);
          showTargets(state.tracks, JSON.stringify([info.projectId, info.seqId]));
          return { info, ...state };
        }
        const seconds = (n) => n.toFixed(2).replace(".", ",") + " s";
        for (const eff of voice.EFFECTS) {
          const card = make("div", cards, null, "zoom-card");
          card.dataset.effect = eff.id;
          card.style.setProperty("--eff-accent", eff.color);
          const head = make("div", card, null, "zoom-card-head"), title = make("div", head, null, "zoom-card-title");
          make("strong", title, eff.name);
          title.title = eff.description;
          make("span", head, "Stimme", "track-badge");
          const body = make("div", card, null, "zoom-card-body"), controls = make("div", body, null, "zoom-controls"), inputs = {};
          const values = () => Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, n.value]));
          const store2 = () => {
            try {
              prefs[eff.id] = voice.clean(eff.id, values());
              voice.save(prefs);
            } catch (_) {
            }
          };
          for (const f of eff.fields) {
            const row2 = make("div", controls, null, "zoom-param-row");
            make("span", row2, f.label, "zoom-param-label");
            const wrap = make("span", row2, null, "zoom-num-wrap"), num = make("input", wrap, null, "zoom-num");
            make("span", wrap, f.unit, "zoom-unit");
            const range = make("input", row2, null, "zoom-slider");
            num.type = "number";
            range.type = "range";
            for (const n of [num, range]) {
              n.min = f.min;
              n.max = f.max;
              n.step = f.step;
              n.value = String(prefs[eff.id][f.key]);
              n.setAttribute("aria-label", eff.name + " " + f.label + (n === range ? " Regler" : ""));
            }
            num.dataset.param = f.key;
            inputs[f.key] = num;
            num.oninput = () => {
              range.value = num.value;
              store2();
            };
            range.oninput = () => {
              num.value = range.value;
              store2();
            };
          }
          if (eff.curve) {
            const row2 = make("div", controls, null, "zoom-param-row");
            make("span", row2, "Verlauf", "zoom-param-label");
            const sel = make("select", row2, null, "zoom-ease-select");
            sel.setAttribute("aria-label", eff.name + " Verlauf");
            sel.add(new Option("Gleichm\xE4\xDFig", "even"));
            sel.add(new Option("Am Ende st\xE4rker", "late"));
            sel.value = prefs[eff.id].curve;
            sel.onchange = store2;
            inputs.curve = sel;
          }
          const actions = make("div", body, null, "zoom-actions");
          const add = make("button", actions, "Einf\xFCgen", "zoom-apply"), remove = make("button", actions, "Entfernen", "small");
          add.type = remove.type = "button";
          add.dataset.voiceAdd = remove.dataset.voiceRemove = eff.id;
          add.onclick = () => run2(async () => {
            const { info, tracks } = await context();
            const job = voice.plan(eff.id, values(), info.playhead, tracks, target.value);
            store2();
            const r = await call2("voiceApply", info.projectId, info.seqId, job);
            status2(eff.name + " eingef\xFCgt: " + r.trackLabel + ", " + seconds(r.start) + " bis " + seconds(r.end) + (r.shortened ? " (am Clipende gek\xFCrzt)" : "") + ". " + (r.note || ""));
          });
          remove.onclick = () => run2(async () => {
            const { info } = await context();
            const r = await call2("voiceRemove", info.projectId, info.seqId, { effect: eff.id, at: info.playhead });
            status2(eff.name + " entfernt: " + r.trackLabel + ", " + seconds(r.start) + " bis " + seconds(r.end) + ".");
          });
        }
        const check = make("details", section);
        make("summary", check, "Live-Pr\xFCfung (nur Testkopie)");
        make("p", check, "Pr\xFCft in einem Projekt mit \u201ETestkopie\u201C im Namen, welche Regler Premiere freigibt. Das Ergebnis liegt danach als Datei neben dem Projekt.", "time-note");
        const probe = make("button", check, "Effekte pr\xFCfen", "small");
        probe.type = "button";
        probe.id = "voiceProbe";
        probe.onclick = () => run2(async () => {
          var _a;
          const { info, tracks } = await context(), project = await call2("project");
          const track = (_a = tracks.find((t) => t.role === "Stimme") || tracks[0]) == null ? void 0 : _a.index;
          if (track === void 0) throw Error("Der Short enth\xE4lt keinen Ton.");
          const report = await call2("voiceProbe", info.projectId, info.seqId, { track });
          const file = path.join(path.dirname(project.projectPath), "Stimmprobe_" + (/* @__PURE__ */ new Date()).toISOString().replace(/[-:.]/g, "") + ".json");
          disk.writeFileSync(file, JSON.stringify(report, null, 2));
          const failed = report.effects.filter((e) => e.error).map((e) => e.effect + ": " + e.error);
          status2(failed.length ? "Pr\xFCfung mit Fehlern. " + failed.join(" ") + " Bericht: " + file : "Pr\xFCfung gespeichert: " + file, !!failed.length);
        });
      }
      module.exports = { init: init2 };
    }
  });

  // src/remember.js
  var require_remember = __commonJS({
    "src/remember.js"(exports, module) {
      module.exports = (key, value) => {
        try {
          localStorage.setItem(key, value);
          return true;
        } catch (_) {
          return false;
        }
      };
    }
  });

  // src/overlay-scale.js
  var require_overlay_scale = __commonJS({
    "src/overlay-scale.js"(exports, module) {
      var { call: call2 } = require_bridge();
      var { liveSync } = require_live_sync();
      var DRAG_INTERVAL_MS = 120;
      function bindScale(root, prefix, method, track, status2, opts = {}) {
        const box = root.querySelector("#" + prefix + "Live");
        const hasDur = !!opts.durationMethod;
        box.innerHTML = `
    <strong></strong>
    <div class="overlay-size">
      <span class="overlay-label">Gr\xF6\xDFe</span>
      <input id="${prefix}LiveScale" type="number" min="1" max="1000" value="100" aria-label="Gr\xF6\xDFe auf ${track} in Prozent"> %
      <input id="${prefix}LiveRange" type="range" min="1" max="1000" value="100" aria-label="Gr\xF6\xDFe auf ${track} live \xE4ndern">
    </div>
    ${["X", "Y"].map((axis) => `
    <div class="overlay-size">
      <span class="overlay-label">${axis === "X" ? "X \u2194" : "Y \u2195"}</span>
      <input id="${prefix}Live${axis}" type="number" min="0" max="100" step="0.1" value="50" aria-label="${axis}-Position auf ${track} in Prozent"> %
      <input id="${prefix}Live${axis}Range" type="range" min="0" max="100" step="0.1" value="50" aria-label="${axis}-Position auf ${track} live \xE4ndern">
    </div>`).join("")}
    <div class="overlay-size">
      <label for="${prefix}LiveAnim">Einblenden</label>
      <select id="${prefix}LiveAnim">${require_model().animations.map((a) => `<option>${a}</option>`).join("")}</select>
      <button type="button" id="${prefix}LiveCenter">Zentrieren</button>
    </div>
    ${hasDur ? `
    <div class="overlay-size">
      <span class="overlay-label">Dauer</span>
      <input id="${prefix}LiveDur" type="number" min="0.1" max="60" step="0.1" value="2" aria-label="Dauer auf ${track} in Sekunden"> s
      <input id="${prefix}LiveDurRange" type="range" min="0.1" max="15" step="0.1" value="2" aria-label="Dauer auf ${track} live \xE4ndern">
    </div>` : ""}`;
        const range = box.querySelector("#" + prefix + "LiveRange");
        const number = box.querySelector("#" + prefix + "LiveScale");
        const field = (key) => box.querySelector("#" + prefix + "Live" + key);
        const animation = field("Anim");
        const sync = liveSync(async (values, target) => {
          const result = await call2(method, target.projectId, target.seqId, {
            clipNodeId: target.clipNodeId,
            ...values,
            previousKeys: target.keys || ""
          });
          target.keys = (result == null ? void 0 : result.keys) || "";
          return target.name + " auf " + track + " \xB7 " + values.scale + " % \xB7 " + values.animation;
        }, status2, void 0, { interval: DRAG_INTERVAL_MS });
        function edit() {
          sync.edit({
            scale: Number(range.value),
            x: Number(field("XRange").value) / 100,
            y: Number(field("YRange").value) / 100,
            animation: animation.value
          });
        }
        for (const key of ["X", "Y"]) {
          const input2 = field(key), slider = field(key + "Range");
          slider.oninput = () => {
            input2.value = slider.value;
            edit();
          };
          input2.oninput = () => {
            if (!input2.value || !input2.validity.valid) return;
            slider.value = input2.value;
            edit();
          };
          input2.onchange = () => {
            input2.value = slider.value;
          };
        }
        animation.onchange = edit;
        field("Center").onclick = () => {
          for (const key of ["X", "Y"]) field(key).value = field(key + "Range").value = "50";
          edit();
        };
        range.oninput = () => {
          number.value = range.value;
          edit();
        };
        number.oninput = () => {
          if (!number.value || !number.validity.valid) return;
          range.value = number.value;
          edit();
        };
        number.onchange = () => {
          number.value = range.value;
        };
        let durRange = null, durNumber = null, durSync = null;
        if (hasDur) {
          durRange = box.querySelector("#" + prefix + "LiveDurRange");
          durNumber = box.querySelector("#" + prefix + "LiveDur");
          durSync = liveSync(async (duration, target) => {
            await call2(opts.durationMethod, target.projectId, target.seqId, { clipNodeId: target.clipNodeId, duration });
            if (animation.value !== "Aus") edit();
            return target.name + " auf " + track + " \xB7 " + duration.toFixed(1).replace(".", ",") + " s";
          }, status2, void 0, { interval: DRAG_INTERVAL_MS });
          const editDur = (value) => {
            const duration = Number(String(value).replace(",", "."));
            if (duration >= 0.1 && duration <= 60) durSync.edit(duration);
          };
          durRange.oninput = () => {
            durNumber.value = durRange.value;
            editDur(durRange.value);
          };
          durNumber.oninput = () => {
            const d = Number(String(durNumber.value).replace(",", "."));
            if (!(d >= 0.1 && d <= 60)) return;
            durRange.value = String(Math.min(15, d));
            editDur(d);
          };
          durNumber.onchange = () => {
            const d = Number(String(durNumber.value).replace(",", "."));
            if (!(d >= 0.1 && d <= 60)) durNumber.value = durRange.value;
          };
        }
        return {
          async flush() {
            if (durSync) await durSync.flush();
            await sync.flush();
          },
          attach(info, placed, name, initialDuration) {
            var _a, _b;
            box.hidden = true;
            if (!(placed == null ? void 0 : placed.clipNodeId)) throw Error("Clip eingef\xFCgt, aber nicht eindeutig erkannt. Gr\xF6\xDFe in Premiere \xE4ndern.");
            const target = { projectId: info.projectId, seqId: info.seqId, clipNodeId: placed.clipNodeId, name };
            sync.bind(target);
            range.value = number.value = String(placed.scale || 100);
            field("X").value = field("XRange").value = "50";
            field("Y").value = field("YRange").value = String(Math.round(((_a = placed.y) != null ? _a : 0.5) * 1e3) / 10);
            animation.value = "Aus";
            if (durSync) {
              durSync.bind(target);
              const d = Number(placed.duration || initialDuration || 2);
              durNumber.value = String(d);
              durRange.value = String(Math.min(15, Math.max(0.1, d)));
            }
            box.querySelector("strong").textContent = "Live bearbeiten \xB7 " + track + " \xB7 " + name;
            box.hidden = false;
            (_b = box.scrollIntoView) == null ? void 0 : _b.call(box, { block: "nearest" });
          }
        };
      }
      module.exports = { bindScale };
    }
  });

  // src/assets-tab.js
  var require_assets_tab = __commonJS({
    "src/assets-tab.js"(exports, module) {
      var remember = require_remember();
      var { bindScale } = require_overlay_scale();
      var { disk, path, nativeRequire, call: call2, mediaURL } = require_bridge();
      var ARCHIVE = "Items-Archiv.json";
      function readAssets(folder2, name = "catalog.json") {
        const rows = JSON.parse(disk.readFileSync(path.join(folder2, name), "utf8"));
        if (!Array.isArray(rows)) throw Error("Ung\xFCltiger Asset-Katalog.");
        return rows.filter((a) => a && typeof a.file === "string" && /^(Helden|Items)\/(?:[^/\\:]+\/)+[^/\\:]+\.png$/i.test(a.file) && !a.file.split("/").some((part) => /^\.+ *$/.test(part)) && [a.name, a.hero, a.id, a.group, a.source].every((v) => typeof v === "string")).map((a) => ({
          ...a,
          key: a.token || a.id + ":" + a.source,
          file: path.join(folder2, a.file),
          _search: [a.hero, a.group, a.name, a.slot, a.brawl ? "Street Brawl" : "", a.tier ? "Tier " + a.tier : ""].join(" ").toLowerCase()
        }));
      }
      var EVENTS = "trippy.assets.hiddenEvents";
      var OLD_EVENTS = "trippy.assets.hideSeason";
      var eventOf = (a) => {
        var _a;
        return ((_a = (/\/items\/seasonal\/([^/]+)\//i.exec(a.source) || [])[1]) == null ? void 0 : _a.toLowerCase()) || "";
      };
      function hiddenEvents() {
        try {
          const v = JSON.parse(localStorage.getItem(EVENTS));
          if (Array.isArray(v)) return v;
        } catch (e) {
        }
        return localStorage.getItem(OLD_EVENTS) === "1" ? ["christmas"] : [];
      }
      function toggleEvent(name) {
        const now = hiddenEvents();
        remember(EVENTS, JSON.stringify(now.includes(name) ? now.filter((e) => e !== name) : [...now, name]));
        localStorage.removeItem(OLD_EVENTS);
      }
      function visibleAssets(rows) {
        const hidden = hiddenEvents();
        return hidden.length ? rows.filter((a) => !hidden.includes(eventOf(a))) : rows;
      }
      var eventTitle = (name) => name === "christmas" ? "Weihnachts-Items" : name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) + "-Items";
      function readArchive(folder2) {
        try {
          return readAssets(folder2, ARCHIVE);
        } catch (e) {
          return [];
        }
      }
      function archiveRemoved(folder2, before, after) {
        const now = new Set(after.map((a) => a.token)), rows = /* @__PURE__ */ new Map();
        for (const a of [...readArchive(folder2), ...before]) if (a.token && !now.has(a.token)) rows.set(a.token, a);
        const out = [...rows.values()].map(({ key, _search, ...a }) => ({ ...a, file: path.relative(folder2, a.file).split("\\").join("/") }));
        if (out.length || disk.existsSync(path.join(folder2, ARCHIVE))) disk.writeFileSync(path.join(folder2, ARCHIVE), JSON.stringify(out, null, 1));
      }
      function changes(before, after) {
        const missing = (rows, from) => {
          const has = new Set(from.map((a) => a.token));
          return rows.filter((a) => !has.has(a.token)).map((a) => a.name);
        };
        const list = (names) => names.slice(0, 5).join(", ") + (names.length > 5 ? " \u2026" : "");
        const added = missing(after, before), gone = missing(before, after), out = [];
        if (added.length) out.push(added.length + " neu (" + list(added) + ")");
        if (gone.length) out.push(gone.length + " entfernt (" + list(gone) + ")");
        return out.length ? "Items aktualisiert: " + out.join(", ") + "." : "Alles aktuell: " + after.length + " Items wie in den Spieldateien.";
      }
      function init2(root, status2, run2) {
        const $ = (id) => root.querySelector("#a" + id);
        root.innerHTML = `
    <div class="a-row"><strong>Deadlock Essentials</strong><button id="aManage">Pakete</button></div>
    <div id="aLibrary">
      <div class="a-row" id="aTypes"><button>Alle</button><button>Helden</button><button>Items</button>
        <button id="aFav" aria-pressed="false" title="Nur Favoriten">\u2606 Favoriten</button></div>
      <div class="a-row"><button id="aItemsUpdate" title="Liest die Spieldateien neu ein, l\xE4dt neue Items und entfernt verschwundene.">\u21BB Items aktualisieren</button><span id="aEvents" class="a-row"></span></div>
      <div class="a-row"><input id="aSearch" type="search" placeholder="Held, F\xE4higkeit oder Item" aria-label="Assets suchen">
        <select id="aGroup" aria-label="Kategorie"></select></div>
      <div class="a-row"><small id="aCount"></small><label>Vorschau <input type="range" min="64" max="140" value="90" id="aSize"></label></div>
      <div id="aGrid"></div>
      <div class="a-row" id="aPages" hidden><button id="aPrev" aria-label="Zur\xFCck">\u2039</button><small id="aPageInfo"></small><button id="aNext" aria-label="Weiter">\u203A</button></div>
      <section id="aDetail" hidden>
        <div class="a-row"><img id="aImage" alt=""><div><strong id="aName"></strong><small id="aMeta"></small></div>
          <button id="aStar" aria-label="Favorit umschalten"></button></div>
        <div class="field number-field">
          <label for="aDuration">Dauer (s)</label>
          <input type="number" id="aDuration" min="0.1" max="60" step="0.1" value="2">
          <input type="range" id="aDurationRange" min="0.1" max="15" step="0.1" value="2" aria-label="Asset-Dauer (s) Regler">
        </div>
        <div class="a-row">
          <label>Position<select id="aY"><option value=".25">Oben</option><option value=".5" selected>Mitte</option><option value=".75">Unten</option></select></label></div>
        <small>V12 wird auch f\xFCr Flash verwendet.</small>
      </section>
    </div>
      <section id="aLive" hidden></section>
    <div id="aPackages" hidden>
      <div class="a-row"><button id="aCheck">Updates pr\xFCfen</button><button id="aAll">Alle aktualisieren</button></div>
      <p role="status" id="aInfo"></p><div id="aRows"></div>
    </div>
    <div class="a-row"><button id="aFolder">Ordner w\xE4hlen\u2026</button><button id="aReload">Neu laden</button></div>
    <small id="aPath"></small>
    <button class="primary tab-action" id="aInsert" hidden>Am Abspielkopf auf V12 einf\xFCgen</button>`;
        let folder2, base, list = [], selected, type = "Alle", onlyFav = false, fav = /* @__PURE__ */ new Set(), busy2 = false, catalogStamp = -1, loadedFolder = "", page = 0, searchTimer = null;
        const PAGE = 60;
        const types = Array.from($("Types").querySelectorAll("button:not(#aFav)"));
        const prefs = "trippy.assets.";
        function chooseType(next) {
          type = next;
          page = 0;
          $("Grid").scrollTop = 0;
          types.forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === type)));
          const groups = ["Alle Kategorien"];
          if (type !== "Items") groups.push("Portr\xE4ts", "Minimap", "F\xE4higkeiten");
          if (type !== "Helden") groups.push("Weapon", "Vitality", "Spirit", "Legendary");
          $("Group").textContent = "";
          for (const text of groups) $("Group").add(new Option(text, text));
          render2();
        }
        function detail(item) {
          selected = item;
          $("Detail").hidden = !item;
          $("Insert").hidden = !item;
          if (!item) return;
          $("Image").src = mediaURL(item.file);
          $("Name").textContent = item.hero + " \xB7 " + item.name;
          $("Meta").textContent = [item.slot, item.brawl ? "Street Brawl" : null, item.width + " \xD7 " + item.height + " px"].filter(Boolean).join(" \xB7 ");
          $("Star").textContent = fav.has(item.key) ? "\u2605" : "\u2606";
          $("Star").setAttribute("aria-pressed", String(fav.has(item.key)));
        }
        function render2() {
          const grid = $("Grid"), words = $("Search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
          const top = grid.scrollTop;
          const frag = document.createDocumentFragment();
          const groupIdx = $("Group").selectedIndex, groupVal = $("Group").value;
          const filtered = [];
          const shown2 = visibleAssets(list), hidden = hiddenEvents(), events = /* @__PURE__ */ new Map();
          for (const a of list) if (eventOf(a)) events.set(eventOf(a), (events.get(eventOf(a)) || 0) + 1);
          $("Events").replaceChildren(...[...events].map(([name, count]) => {
            const b = document.createElement("button");
            b.textContent = eventTitle(name) + (hidden.includes(name) ? " wieder zeigen (" : " entfernen (") + count + ")";
            b.title = "Blendet sie in Assets und Longform aus. Die Bilder bleiben f\xFCr \xE4ltere Matches erhalten.";
            b.onclick = () => {
              toggleEvent(name);
              page = 0;
              render2();
            };
            return b;
          }));
          for (const a of shown2) {
            if (type !== "Alle" && a.kind === "item" !== (type === "Items")) continue;
            if (groupIdx > 0 && a.group !== groupVal) continue;
            if (onlyFav && !fav.has(a.key)) continue;
            const tags = a._search || [a.hero, a.group, a.name, a.slot, a.brawl ? "Street Brawl" : "", a.tier ? "Tier " + a.tier : ""].join(" ").toLowerCase();
            if (words.length && !words.every((w) => tags.includes(w))) continue;
            filtered.push(a);
          }
          const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
          page = Math.max(0, Math.min(page, pages - 1));
          const slice = filtered.slice(page * PAGE, (page + 1) * PAGE);
          let found = false;
          for (const a of slice) {
            const btn2 = document.createElement("button"), img = new Image(), label = document.createElement("span");
            btn2.title = a.hero + " \xB7 " + a.name;
            img.alt = "";
            img.loading = "lazy";
            img.onerror = () => {
              btn2.title = "PNG fehlt \u2013 Pakete pr\xFCfen";
              btn2.disabled = true;
            };
            img.src = mediaURL(a.file);
            label.textContent = (fav.has(a.key) ? "\u2605 " : "") + (a.kind === "item" ? a.name : btn2.title);
            btn2.append(img, label);
            btn2.setAttribute("aria-pressed", String(selected === a));
            if (selected === a) found = true;
            btn2.onclick = () => {
              const prev = grid.querySelector('[aria-pressed="true"]');
              if (prev) prev.setAttribute("aria-pressed", "false");
              btn2.setAttribute("aria-pressed", "true");
              detail(a);
            };
            frag.append(btn2);
          }
          grid.replaceChildren(frag);
          if (!found) detail(null);
          grid.scrollTop = top;
          $("Count").textContent = filtered.length ? filtered.length + " von " + shown2.length : "Keine Treffer";
          $("Pages").hidden = pages <= 1;
          $("PageInfo").textContent = "Seite " + (page + 1) + " / " + pages;
          $("Prev").disabled = page <= 0;
          $("Next").disabled = page >= pages - 1;
        }
        function reload(force = true) {
          const catFile = path.join(folder2, "catalog.json");
          const updated = disk.existsSync(catFile) ? disk.statSync(catFile).mtimeMs : 0;
          if (!force && loadedFolder === folder2 && updated === catalogStamp) return;
          detail(null);
          $("Path").textContent = folder2;
          try {
            list = readAssets(folder2);
            loadedFolder = folder2;
            catalogStamp = updated;
          } catch (e) {
            list = [];
            loadedFolder = "";
            catalogStamp = -1;
            status2("Katalog fehlt oder ist ung\xFCltig. Ordner mit catalog.json ausw\xE4hlen oder Pakete pr\xFCfen.", true);
          }
          render2();
        }
        function sync(action, report) {
          if (busy2) return;
          const say = (text, bad) => {
            $("Info").textContent = text;
            if (report) report(text, bad);
          };
          const catalogItems = () => {
            try {
              return readAssets(base).filter((a) => a.kind === "item");
            } catch (e) {
              return [];
            }
          };
          if (path.resolve(folder2).toLowerCase() !== path.resolve(base).toLowerCase()) {
            say("Eigene Ordner sind nur zum Lesen. F\xFCr Updates den lokalen Standardordner w\xE4hlen.", true);
            return;
          }
          const script = path.join(base, "Tools", "panel_sync.py");
          if (!disk.existsSync(script)) {
            say("Tools/panel_sync.py fehlt im lokalen Ordner.", true);
            return;
          }
          busy2 = true;
          const before = catalogItems();
          say(report ? "Spieldateien werden gelesen \u2026" : action === "check" ? "Pr\xFCfe Spieldaten \u2026" : "Aktualisiere Pakete \u2026");
          const toggle = () => root.querySelectorAll("#aPackages button,#aFolder,#aItemsUpdate").forEach((b) => b.disabled = busy2);
          toggle();
          function finish(err, out) {
            try {
              if (err && err.noPython) throw err;
              if (err) throw Error("Paketabgleich fehlgeschlagen. Python, Steam und Source 2 Viewer CLI pr\xFCfen.");
              const data = JSON.parse(out);
              $("Rows").textContent = "";
              let pending = 0;
              for (const [key, p] of Object.entries(data.packages)) {
                const row2 = document.createElement("div"), btn2 = document.createElement("button");
                row2.className = "a-row";
                row2.append((key.startsWith("items_") ? "Items \xB7 " : "") + p.hero + " \xB7 " + p.count + "/" + p.total);
                if (p.count < p.total || p.updates) {
                  pending++;
                  btn2.textContent = p.count ? "Aktualisieren" : "Installieren";
                  btn2.onclick = () => sync(key);
                  row2.append(btn2);
                } else row2.append(" \u2713");
                $("Rows").append(row2);
              }
              $("All").textContent = pending ? "Alle installieren / aktualisieren" : "Alle pr\xFCfen";
              $("Info").textContent = (data.changed ? data.changed + " PNGs exportiert. " : "") + (pending ? pending + " Pakete offen." : "Alle Pakete aktuell.");
              const after = catalogItems();
              if (action !== "check" && after.length) archiveRemoved(base, before, after);
              if (report) report(changes(before, after));
              reload();
            } catch (e) {
              say(e.message, true);
            } finally {
              busy2 = false;
              toggle();
            }
          }
          const candidates = [["py.exe", "-3"], ["python.exe"]];
          function probe() {
            if (!candidates.length) {
              finish(Object.assign(Error("Python 3.10+ installieren und Python Launcher oder PATH aktivieren."), { noPython: true }));
              return;
            }
            const [exe, ...args] = candidates.shift();
            const options = { windowsHide: true, timeout: 1e4, encoding: "utf8" };
            const cp = nativeRequire("child_process");
            cp.execFile(exe, [...args, "-I", "-c", "import sys; sys.exit(sys.version_info < (3,10))"], options, (err) => {
              if (err) return probe();
              cp.execFile(exe, [...args, "-I", script, action], { ...options, timeout: 3e5 }, finish);
            });
          }
          probe();
        }
        types.forEach((b) => b.onclick = () => chooseType(b.textContent));
        $("Fav").onclick = () => {
          onlyFav = !onlyFav;
          page = 0;
          $("Fav").setAttribute("aria-pressed", String(onlyFav));
          render2();
        };
        $("Prev").onclick = () => {
          if (page > 0) {
            page--;
            $("Grid").scrollTop = 0;
            render2();
          }
        };
        $("Next").onclick = () => {
          page++;
          $("Grid").scrollTop = 0;
          render2();
        };
        $("DurationRange").oninput = () => {
          $("Duration").value = $("DurationRange").value;
        };
        $("Duration").oninput = () => {
          const v = Number(String($("Duration").value).replace(",", "."));
          if (v >= 0.1 && v <= 60) $("DurationRange").value = String(Math.min(15, v));
        };
        $("Star").onclick = () => {
          if (!selected) return;
          const k = selected.key;
          if (fav.has(k)) fav.delete(k);
          else fav.add(k);
          require_store().writeMirror(prefs + "favorites", "Assets-Favoriten.json", JSON.stringify([...fav]));
          detail(selected);
          render2();
        };
        $("Size").oninput = () => {
          root.style.setProperty("--thumb", $("Size").value + "px");
          remember(prefs + "size", $("Size").value);
        };
        $("Group").onchange = () => {
          page = 0;
          $("Grid").scrollTop = 0;
          render2();
        };
        $("Search").oninput = () => {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => {
            page = 0;
            $("Grid").scrollTop = 0;
            render2();
          }, 120);
        };
        $("Folder").onclick = () => {
          try {
            const picked = require_folder_picker().pickFolder("Deadlock Essentials ausw\xE4hlen", folder2, true);
            if (!picked) return;
            folder2 = picked;
            remember(prefs + "folder", folder2);
            $("Rows").textContent = "";
            $("Info").textContent = "";
            reload();
          } catch (e) {
            status2(e.message, true);
          }
        };
        $("ItemsUpdate").onclick = () => sync("items", status2);
        $("Reload").onclick = reload;
        $("Check").onclick = () => sync("check");
        $("All").onclick = () => sync("all");
        $("Manage").onclick = () => {
          const open2 = $("Packages").hidden;
          $("Library").hidden = open2;
          $("Packages").hidden = !open2;
          $("Insert").hidden = open2 || !selected;
          $("Manage").textContent = open2 ? "Bibliothek" : "Pakete";
          if (open2) sync("check");
        };
        const liveScale = bindScale(root, "a", "assetScale", "V12", status2, { durationMethod: "assetDuration" });
        $("Insert").onclick = () => run2(async () => {
          const a = selected, duration = Number($("Duration").value);
          if (!a || !disk.existsSync(a.file)) throw Error("PNG fehlt. Pakete pr\xFCfen.");
          if (!(duration >= 0.1 && duration <= 60)) throw Error("Dauer 0,1\u201360 s w\xE4hlen.");
          const info = await call2("playhead");
          if (!info.isShort) throw Error("Zuerst eine SHORT_-Sequenz \xF6ffnen.");
          await liveScale.flush();
          const placed = await call2("asset", info.projectId, info.seqId, { file: a.file, at: info.playhead, scale: 100, duration, y: Number($("Y").value) });
          liveScale.attach(info, placed, a.hero + " \xB7 " + a.name);
          status2(a.name + " auf V12 eingef\xFCgt.");
        });
        return { flush: liveScale.flush, show() {
          if (!base) {
            base = require_studio_paths().studio("08 Deadlock Essentials");
            folder2 = localStorage.getItem(prefs + "folder") || base;
            try {
              fav = new Set(JSON.parse(require_store().readMirror(prefs + "favorites", "Assets-Favoriten.json") || "[]"));
            } catch (e) {
            }
            $("Size").value = localStorage.getItem(prefs + "size") || 90;
            $("Size").oninput();
            chooseType("Alle");
          }
          reload(false);
        } };
      }
      module.exports = { init: init2, readAssets, readArchive, visibleAssets, hiddenEvents };
    }
  });

  // src/longform-api.js
  var require_longform_api = __commonJS({
    "src/longform-api.js"(exports, module) {
      var API = "https://api.deadlock-api.com/v1/";
      async function load(url) {
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45e3);
        try {
          let r;
          try {
            r = await fetch(API + url, { signal: stop.signal });
          } catch (e) {
            throw Error("Spieldaten nicht erreichbar. Internetverbindung pr\xFCfen und erneut laden.");
          }
          if (r.status === 404) throw Object.assign(Error("Match nicht gefunden oder noch nicht verf\xFCgbar. Match-ID pr\xFCfen oder sp\xE4ter erneut laden."), { missing: true });
          if (r.status === 429) throw Error("Zu viele Abrufe. Der Dienst erlaubt nur 2 neue Matches pro Stunde. In etwa einer Stunde erneut laden.");
          if (!r.ok) throw Error("Spieldaten-Dienst meldet Fehler " + r.status + ".");
          try {
            return await r.json();
          } catch (_) {
            throw Error("Spieldaten-Dienst antwortet fehlerhaft. Sp\xE4ter erneut laden.");
          }
        } finally {
          clearTimeout(timer);
        }
      }
      module.exports = { load };
    }
  });

  // src/longform-python.js
  var require_longform_python = __commonJS({
    "src/longform-python.js"(exports, module) {
      var { nativeRequire } = require_bridge();
      var python = null;
      async function runPython(args, timeout) {
        const cp = nativeRequire("child_process"), options = { windowsHide: true, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 };
        const exec = (exe, list, limit) => new Promise((ok, fail) => cp.execFile(
          exe,
          list,
          { ...options, timeout: limit },
          (e, out, err) => e ? fail(Error(String(err || "").trim().split(/\r?\n/).pop() || e.message)) : ok(out)
        ));
        for (const c of [["py.exe", "-3"], ["python.exe"]]) if (!python)
          try {
            await exec(c[0], [...c.slice(1), "-I", "-c", "import sys; sys.exit(sys.version_info < (3,10))"], 1e4);
            python = c;
          } catch (_) {
          }
        if (!python) throw Error("Python fehlt");
        return exec(python[0], [...python.slice(1), "-I", ...args], timeout);
      }
      module.exports = { runPython };
    }
  });

  // src/longform-pauses.js
  var require_longform_pauses = __commonJS({
    "src/longform-pauses.js"(exports, module) {
      function pauses(info) {
        const raw = Array.isArray(info.match_pauses) ? info.match_pauses : [], out = [];
        for (const p of raw) {
          if (!p || !Number.isFinite(p.game_time_s)) return null;
          if (!(p.pause_duration_s > 0)) continue;
          const same2 = out.find((x) => x.at === p.game_time_s), length = p.pause_duration_s + 0.5;
          if (same2) {
            same2.length += length;
            same2.sure += p.pause_duration_s;
          } else out.push({ at: p.game_time_s, length, sure: p.pause_duration_s });
        }
        return out.sort((a, b) => a.at - b.at);
      }
      var real = (time, list) => list.reduce((sum, p) => time > p.at ? sum + p.length : sum, time);
      var cuts = (list) => list.map((p) => [real(p.at, list) + 2, real(p.at, list) + p.sure]).filter(([a, b]) => b - a >= 1);
      module.exports = { pauses, real, cuts };
    }
  });

  // src/longform-deaths.js
  var require_longform_deaths = __commonJS({
    "src/longform-deaths.js"(exports, module) {
      var BEFORE = 3;
      var AFTER = 2;
      var own = (d) => ({ ...Number.isFinite(d.before) ? { before: d.before } : {}, ...Number.isFinite(d.after) ? { after: d.after } : {} });
      var keep = (d) => ({ before: Number.isFinite(d.before) ? d.before : BEFORE, after: Number.isFinite(d.after) ? d.after : AFTER });
      function deaths(player, end) {
        return (player && player.death_details || []).filter((d) => d && Number.isFinite(d.game_time_s) && d.death_duration_s > 0).map((d) => ({ at: d.game_time_s, until: d.game_time_s + d.death_duration_s, ...own(d) })).filter((d) => !(end > 0) || d.until < end).sort((a, b) => a.at - b.at);
      }
      function span(death, inVideo) {
        const k = keep(death), from = inVideo(death.at) + k.before, to = inVideo(death.until) - k.after;
        return to - from >= 1 ? [from, to] : null;
      }
      function rescue(time, list, inVideo) {
        const at = inVideo(time);
        for (const d of list) {
          const s2 = span(d, inVideo);
          if (s2 && at >= s2[0] - 0.05 && at < s2[1]) return s2[1] + 0.02;
        }
        return void 0;
      }
      var complete = (info) => info.players.every((p) => !p.deaths || Array.isArray(p.death_details));
      module.exports = { deaths, own, keep, span, rescue, complete };
    }
  });

  // src/longform-match.js
  var require_longform_match = __commonJS({
    "src/longform-match.js"(exports, module) {
      var rememberValue = require_remember();
      var { call: call2, mediaURL } = require_bridge();
      var { load } = require_longform_api();
      var { runPython } = require_longform_python();
      var { pauses, real, cuts } = require_longform_pauses();
      var deaths = require_longform_deaths();
      var CACHE = "trippy.longform.gamedata.v1";
      var HISTORY = "trippy.longform.matches.v1";
      var KEEP = 5;
      var ACCOUNT = "trippy.longform.account";
      var GAP = { pop: 0.36, fly: 0.7 };
      var markup = `
      <div class="l-row"><input id="lMatchId" type="text" placeholder="Match-ID oder Link" aria-label="Match-ID oder Link"><button id="lMatchLoad">Laden</button></div>
      <label class="l-row" id="lMatchRecent" hidden>Zuletzt geladen <select id="lMatchHistory" aria-label="Zuletzt geladene Matches"></select></label>
      <div id="lMatchAsk" hidden><small id="lMatchAskText"></small><div class="l-row"><button id="lMatchSteam">ID stimmt, \xFCber den Dienst abfragen</button></div></div>
      <div id="lMatchBox" hidden>
        <select id="lMatchPlayer" aria-label="Spieler"></select>
        <div class="l-row"><label>Vorauswahl <select id="lMatchTier"><option value="1">Alle Items</option><option value="2" selected>Ab Stufe 2</option><option value="3">Ab Stufe 3</option><option value="4">Nur Stufe 4</option></select></label><small id="lMatchCount"></small></div>
        <div id="lMatchList"></div>
        <small>Klick auf ein Item zeigt es unten in der Vorschau.</small>
      </div>`;
      var finish = `
      <div id="lMatchEnd" hidden>
        <div class="l-row"><label>Spieluhr am Abspielkopf <input id="lMatchClock" type="text" placeholder="5:00"></label><button id="lMatchAnchor">Stelle neu \xFCbernehmen</button></div>
        <label class="l-row" id="lMatchPauseRow" hidden><input id="lMatchPause" type="checkbox" checked> <span id="lMatchPauseText"></span></label>
        <button id="lMatchCut" hidden>Pause rausschneiden</button>
        <div id="lMatchDeaths" hidden><strong>Deine Tode</strong>
          <small>Tode mit H\xE4kchen werden rausgeschnitten. \u201EAnsehen\u201C spielt den Tod ab, mit \u201EAnpassen\u201C beh\xE4ltst du eine Reaktion. Like/Abo r\xFCckt automatisch mit. Items und Musik erst danach einf\xFCgen.</small>
          <div id="lMatchDeathList"></div>
          <div class="l-row"><button id="lMatchDeathShow">Schnitte in der Timeline zeigen</button><button class="primary" id="lMatchDeathCut">Tode rausschneiden</button></div>
          <small id="lMatchDeathMarks" hidden>Die roten Bereiche oben in der Timeline werden geschnitten. Zieh ihre R\xE4nder in Premiere, das Panel \xFCbernimmt sie, sobald du mit der Maus zur\xFCckkommst. Bereich l\xF6schen = Tod bleibt drin.</small></div>
        <small id="lMatchHint"></small>
        <button class="primary" id="lMatchInsert">Ausgew\xE4hlte Items einf\xFCgen</button></div>`;
      var HINT = "Abspielkopf auf eine Stelle mit sichtbarer Spieluhr stellen, dann die Zeit eintippen. Die Liste zeigt danach, wo jedes Item im Video landet.";
      async function gameData(match) {
        let data = null;
        try {
          data = JSON.parse(localStorage.getItem(CACHE));
        } catch (_) {
        }
        const old = data, fresh = data && Date.now() - data.at < 7 * 864e5;
        const known = data && match.players.every((p) => data.heroes[p.hero_id] && p.items.every((x) => data.items[x.item_id] || data.other.includes(x.item_id)));
        if (known && fresh) return data;
        let upgrades, heroes;
        try {
          [upgrades, heroes] = await Promise.all([load("assets/items/by-type/upgrade"), load("assets/heroes")]);
        } catch (e) {
          if (!old) throw e;
          return { ...old, partial: !known };
        }
        data = { at: Date.now(), items: { ...old && old.items }, heroes: { ...old && old.heroes }, other: [] };
        for (const i of upgrades) data.items[i.id] = { token: i.class_name, name: i.name, tier: i.item_tier || 0 };
        for (const h of heroes) data.heroes[h.id] = h.name;
        data.other = [...new Set([...old && old.other || [], ...match.players.flatMap((p) => p.items.map((x) => x.item_id))].filter((x) => !data.items[x]))];
        try {
          rememberValue(CACHE, JSON.stringify(data));
        } catch (_) {
        }
        return data;
      }
      async function local(script, id) {
        try {
          const found = JSON.parse(await runPython([script(), id], 2e4));
          return found.missing ? {} : { raw: found };
        } catch (e) {
          return { reason: /Python fehlt|compression|zstd/.test(e.message) ? "Matches von deinem PC lassen sich nur mit Python 3.14 oder neuer lesen." : "Die Match-Datei auf deinem PC ist nicht lesbar (" + e.message + ")." };
        }
      }
      function history() {
        try {
          const list = JSON.parse(localStorage.getItem(HISTORY));
          return Array.isArray(list) ? list.filter((m) => m && m.id && m.info && Array.isArray(m.info.players)) : [];
        } catch (_) {
          return [];
        }
      }
      function remember(id, info, hero) {
        const old = history(), before = old.find((m) => m.id === id);
        const slim = { match_id: Number(id), duration_s: info.duration_s, match_pauses: (info.match_pauses || []).map((p) => ({ game_time_s: p.game_time_s, pause_duration_s: p.pause_duration_s })), players: info.players.map((p) => ({
          account_id: p.account_id,
          hero_id: p.hero_id,
          team: p.team,
          kills: p.kills,
          deaths: p.deaths,
          assists: p.assists,
          death_details: Array.isArray(p.death_details) ? p.death_details.map((d) => ({ game_time_s: d.game_time_s, death_duration_s: d.death_duration_s, ...deaths.own(d) })) : void 0,
          items: p.items.map((x) => ({ game_time_s: x.game_time_s, item_id: x.item_id }))
        })) };
        const list = [{ id, at: Date.now(), hero: hero || before && before.hero || "", info: slim }, ...old.filter((m) => m.id !== id)].slice(0, KEEP);
        try {
          rememberValue(HISTORY, JSON.stringify(list));
        } catch (_) {
        }
      }
      var TIP = "\xD6ffne das Match in Deadlock in deiner Match-Historie und klick dann noch mal auf \u201ELaden\u201C.";
      function clock(text) {
        const m = /^\s*(\d{1,3})[:.](\d{2})\s*$/.exec(text);
        if (!m || Number(m[2]) > 59) throw Error("Spieluhr als Minuten:Sekunden eingeben, z. B. 5:00.");
        return Number(m[1]) * 60 + Number(m[2]);
      }
      var comma = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
      var time = (s2) => Math.floor(s2 / 60) + ":" + String(Math.floor(s2 % 60)).padStart(2, "0");
      function init2($, status2, run2, tab) {
        let match = null, data = null, buys = [], shown2 = null, anchor = null, pending = null, checks = 0, breaks = [], sure = null, died = [], playing = null, drawn = null, testing = null, queue = Promise.resolve();
        const inVideo = (t) => real(t, $("MatchPause").checked ? breaks : []);
        const rescued = (b) => ({ time: inVideo(b.time), until: deaths.rescue(b.time, died, inVideo) });
        function count() {
          $("MatchCount").textContent = buys.filter((b) => b.on && b.file).length + " von " + buys.length + " gew\xE4hlt";
        }
        function places() {
          for (const b of buys) b.out.textContent = b.at === void 0 ? "" : b.at === null ? "nicht im Video" : "\u2192 " + time(b.at);
        }
        async function check() {
          const list = buys, own = anchor, turn = ++checks;
          if (!own || !list.length) return;
          const plan = await call2("longformPlan", own.projectId, own.seqId, { clock: inVideo(own.clock), pos: own.pos, items: list.map((b) => ({ ...rescued(b), file: "" })) });
          if (turn !== checks) return;
          list.forEach((b, i) => {
            b.at = plan.items[i].at;
          });
          places();
        }
        const forget = (text) => {
          anchor = null;
          checks++;
          for (const b of buys) b.at = void 0;
          places();
          $("MatchHint").textContent = text;
        };
        const outsidePause = (at) => {
          if (breaks.some((p) => Math.abs(at - p.at) <= 1)) throw Error("Bei " + time(at) + " war eine Pause, die Spieluhr stand. Bitte eine andere Stelle nehmen.");
        };
        async function capture() {
          const text = $("MatchClock").value, at = clock(text), info = await tab.sequence();
          if ($("MatchPause").checked) outsidePause(at);
          anchor = { projectId: info.projectId, seqId: info.seqId, pos: info.playhead, clock: at, text };
          $("MatchHint").textContent = "Spieluhr " + time(at) + " geh\xF6rt zu " + time(info.playhead) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
          try {
            await check();
          } catch (e) {
            forget(e.message);
            throw e;
          }
          if (died.length) await refresh2().catch(() => {
          });
        }
        $("MatchHint").textContent = HINT;
        $("MatchClock").onchange = () => {
          if (!$("MatchClock").value.trim()) {
            forget(HINT);
            return;
          }
          pending = capture().catch((e) => {
            forget(e.message);
          });
        };
        $("MatchPause").onchange = () => {
          try {
            if (anchor && $("MatchPause").checked) outsidePause(anchor.clock);
          } catch (e) {
            forget(e.message);
            return;
          }
          deathSum();
          check().catch((e) => forget(e.message));
          if (drawn) refresh2().catch(() => {
          });
        };
        $("MatchCut").onclick = () => run2(async () => {
          await pending;
          if (!$("MatchClock").value.trim()) throw Error("Zuerst unten die Spieluhr am Abspielkopf eintippen, damit das Panel die Pause im Video findet.");
          if (!anchor || anchor.text !== $("MatchClock").value) await capture();
          const info = await tab.sequence();
          if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr geh\xF6rt zu einer anderen Sequenz. \u201EStelle neu \xFCbernehmen\u201C klicken.");
          outsidePause(anchor.clock);
          $("MatchPause").checked = true;
          status2("Pause wird herausgeschnitten \u2026");
          const done = await call2("longformCut", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, ranges: cuts(breaks) });
          anchor = { ...anchor, seqId: done.seqId, pos: done.pos };
          $("MatchHint").textContent = "Spieluhr " + time(anchor.clock) + " geh\xF6rt zu " + time(done.pos) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
          await check();
          status2(Math.round(done.removed) + " s Pause herausgeschnitten. Offen ist jetzt die Kopie \u201E" + done.name + "\u201C, das Original ist unver\xE4ndert.");
        });
        async function placed() {
          await pending;
          if (!$("MatchClock").value.trim()) throw Error("Zuerst unten die Spieluhr am Abspielkopf eintippen, damit das Panel die Tode im Video findet.");
          if (!anchor || anchor.text !== $("MatchClock").value) await capture();
          const info = await tab.sequence();
          if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr geh\xF6rt zu einer anderen Sequenz. \u201EStelle neu \xFCbernehmen\u201C klicken.");
          if ($("MatchPause").checked) outsidePause(anchor.clock);
          return info;
        }
        const cutting = () => died.filter((d) => d.on && deaths.span(d, inVideo));
        function deathSum() {
          for (const d of died) d.show();
          const on = cutting(), sum = on.reduce((all, d) => {
            const s2 = deaths.span(d, inVideo);
            return s2 ? all + s2[1] - s2[0] : all;
          }, 0);
          $("MatchDeathCut").disabled = !on.length;
          $("MatchDeathCut").textContent = on.length ? on.length + (on.length === 1 ? " Tod" : " Tode") + " rausschneiden (" + Math.round(sum) + " s)" : "Kein Tod gew\xE4hlt";
        }
        const deathLength = (d) => inVideo(d.until) - inVideo(d.at);
        function storeDeath(d, side, seconds) {
          d[side] = Math.round(seconds * 1e6) / 1e6;
          const raw = died.owner && died.owner.death_details.find((x) => x && x.game_time_s === d.at);
          if (raw) raw[side] = d[side];
        }
        function deathsChanged() {
          remember(String(match.match_id), match, mark());
          deathSum();
          check().catch((e) => forget(e.message));
        }
        function keepDeath(d, side, seconds) {
          storeDeath(d, side, seconds);
          deathsChanged();
          redraw();
        }
        function silent() {
          if (playing) playing.look.textContent = "Ansehen";
          if (testing) testing.d.test.textContent = "Schnitt testen";
          playing = testing = null;
        }
        async function locate(list, info) {
          if (!list.length) return [];
          const plan = await call2("longformPlan", info.projectId, info.seqId, {
            clock: inVideo(anchor.clock),
            pos: anchor.pos,
            items: list.flatMap((d) => [{ time: inVideo(d.at), file: "" }, { time: inVideo(d.until) - 0.05, file: "" }])
          });
          return list.map((d, i) => {
            const from = plan.items[2 * i].at, to = plan.items[2 * i + 1].at;
            return from === null || to === null || Math.abs(to - from - deathLength(d) + 0.05) > 0.05 ? null : from;
          });
        }
        const serial = (job) => {
          const next = queue.then(job);
          queue = next.catch(() => {
          });
          return next;
        };
        function showDrawn(list) {
          drawn = list;
          $("MatchDeathMarks").hidden = !list;
          $("MatchDeathShow").textContent = list ? "Markierungen entfernen" : "Schnitte in der Timeline zeigen";
        }
        async function draw(info) {
          const list = cutting(), at = await locate(list, info);
          const set = list.map((d, i) => {
            const k = deaths.keep(d);
            return at[i] === null ? null : { at: d.at, base: at[i], from: at[i] + k.before, to: at[i] + deathLength(d) - k.after, name: "Schnitt \xB7 Tod " + time(d.at) };
          }).filter(Boolean);
          await call2("longformMarks", info.projectId, info.seqId, { match: String(match.match_id), set });
          showDrawn(set.map((m) => m.at));
          return { set, missing: list.length - set.length };
        }
        const redraw = () => {
          if (drawn && anchor) serial(() => drawn && draw(anchor)).catch((e) => status2(e.message));
        };
        async function adopt(info) {
          const found = await call2("longformMarks", info.projectId, info.seqId, { match: String(match.match_id) }), marks = found.marks || [];
          if (!marks.length) {
            if (drawn) showDrawn(null);
            return;
          }
          const before = drawn || [], at = await locate(died, info), slack = 1.05 / found.fps;
          let changed = false, moved = false;
          died.forEach((d, i) => {
            const m = marks.find((x) => x.at === d.at);
            if (!m) {
              if (before.includes(d.at) && d.on) {
                d.on = d.box.checked = false;
                changed = true;
              }
              return;
            }
            if (at[i] === null) return;
            if (Math.abs(at[i] - m.base) > 1.5) {
              moved = true;
              return;
            }
            const k = deaths.keep(d), now = { before: m.from - at[i], after: at[i] + deathLength(d) - m.to };
            for (const side of ["before", "after"]) if (Math.abs(now[side] - k[side]) > slack) {
              storeDeath(d, side, now[side]);
              changed = true;
            }
          });
          showDrawn(marks.map((m) => m.at));
          if (changed) deathsChanged();
          if (moved) await draw(info);
        }
        const refresh2 = () => serial(async () => {
          const info = await tab.sequence();
          if (match && anchor && info.seqId === anchor.seqId) await adopt(info);
        });
        $("MatchDeaths").onmouseenter = () => {
          if (drawn && !testing) refresh2().catch(() => {
          });
        };
        $("MatchDeathShow").onclick = () => run2(async () => {
          if (drawn) {
            await serial(() => call2("longformMarks", anchor.projectId, anchor.seqId, { match: String(match.match_id), set: [] }));
            showDrawn(null);
            status2("Markierungen entfernt. Deine Auswahl bleibt.");
            return;
          }
          const info = await placed();
          if (!cutting().length) throw Error("Kein Tod gew\xE4hlt.");
          const done = await serial(() => draw(info));
          if (!done.set.length) {
            showDrawn(null);
            throw Error("Keiner der gew\xE4hlten Tode liegt am St\xFCck im Video.");
          }
          status2(done.set.length + (done.set.length === 1 ? " Schnitt ist" : " Schnitte sind") + " in der Timeline rot markiert." + (done.missing ? " " + done.missing + " liegen nicht am St\xFCck im Video." : ""));
        });
        const wait = (ms) => new Promise((done) => setTimeout(done, ms));
        async function follow(own, info, start, from, to) {
          const play = (job) => call2("longformPlay", info.projectId, info.seqId, job), begin = Date.now();
          let last = start, still = Date.now();
          while (testing === own) {
            await wait(60);
            const head = (await play({ where: true })).at, now = Date.now();
            if (testing !== own) return;
            if (head >= from - 0.03) break;
            if (Math.abs(head - last) > 0.01) {
              last = head;
              still = now;
            } else if (last === start) {
              if (now - begin >= (from - start) * 1e3) break;
            } else if (now - still > 700) {
              silent();
              return;
            }
          }
          if (testing !== own) return;
          await play({ at: to });
          await wait(3e3);
          if (testing === own) {
            silent();
            await play({ stop: true });
          }
        }
        async function testCut(d) {
          if (testing && testing.d === d) {
            silent();
            await call2("longformPlay", anchor.projectId, anchor.seqId, { stop: true });
            status2("Angehalten.");
            return;
          }
          silent();
          const info = await placed();
          if (drawn) await refresh2();
          if (!deaths.span(d, inVideo)) throw Error("Dieser Tod bleibt ganz drin, es gibt keinen Schnitt zum Testen.");
          const [at] = await locate([d], info), k = deaths.keep(d);
          if (at === null) throw Error("Der Tod bei " + time(d.at) + " liegt nicht am St\xFCck im Video.");
          const from = at + k.before, to = at + deathLength(d) - k.after, start = Math.max(0, from - 2);
          const done = await call2("longformPlay", info.projectId, info.seqId, { at: start });
          if (!done.playing) throw Error("Premiere l\xE4sst sich vom Panel aus nicht abspielen. Der Abspielkopf steht 2 s vor dem Schnitt.");
          const own = testing = { d };
          d.test.textContent = "Stopp";
          status2("Schnitt wird getestet. Ein kurzer Ruckler beim Sprung ist normal.");
          follow(own, info, start, from, to).catch((e) => {
            if (testing === own) silent();
            status2(e.message);
          });
        }
        async function headInDeath(d) {
          const ready = anchor && anchor.text === $("MatchClock").value;
          let head = ready ? (await call2("longformPlay", anchor.projectId, anchor.seqId, { stop: true })).at : null;
          silent();
          const info = await placed(), start = inVideo(d.at);
          if (head === null) head = info.playhead;
          const find = async (t) => (await call2("longformPlan", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, items: [{ time: t, file: "" }] })).items[0].at;
          const at = await find(start);
          if (at === null) throw Error("Der Tod bei " + time(d.at) + " liegt nicht im Video.");
          const into = head - at;
          if (into < -2 || into > deathLength(d) + 2) throw Error("Der Abspielkopf steht nicht in diesem Tod (" + time(at) + " bis " + time(at + deathLength(d)) + " im Video).");
          const same2 = await find(start + into);
          if (same2 === null || Math.abs(same2 - head) > 0.05) throw Error("In diesem Tod ist schon geschnitten. Zum \xC4ndern die Originalsequenz \xF6ffnen.");
          return into;
        }
        function deathList(player) {
          silent();
          showDrawn(null);
          died = deaths.deaths(player, match.duration_s).map((d) => ({ ...d, on: true })).filter((d) => deaths.span({ at: d.at, until: d.until }, (t) => t));
          $("MatchDeaths").hidden = !died.length;
          $("MatchDeathList").replaceChildren(...died.map((d) => {
            const row2 = document.createElement("div"), box = document.createElement("input"), text = document.createElement("span"), look = document.createElement("button");
            box.type = "checkbox";
            box.checked = true;
            d.box = box;
            box.onchange = () => {
              d.on = box.checked;
              deathSum();
              redraw();
            };
            box.setAttribute("aria-label", "Tod bei " + time(d.at) + " rausschneiden");
            text.textContent = time(d.at) + " \xB7 " + Math.round(d.until - d.at) + " s tot";
            look.textContent = "Ansehen";
            d.look = look;
            look.onclick = () => run2(async () => {
              const info = await placed(), again = playing === d;
              if (!again) d.open(true);
              silent();
              if (again) {
                await call2("longformPlay", info.projectId, info.seqId, { stop: true });
                status2("Angehalten.");
                return;
              }
              const plan = await call2("longformPlan", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, items: [{ time: inVideo(d.at), file: "" }, { time: (deaths.span(d, inVideo) || [inVideo(d.at)])[0] + 0.5, file: "" }] });
              if (!plan.items[0].at && plan.items[0].at !== 0) throw Error("Der Tod bei " + time(d.at) + " liegt nicht im Video.");
              if (plan.items[1].at === null) throw Error("Der Tod bei " + time(d.at) + " ist schon herausgeschnitten.");
              const done = await call2("longformPlay", info.projectId, info.seqId, { at: Math.max(0, plan.items[0].at - 2) });
              if (done.playing) {
                playing = d;
                look.textContent = "Stopp";
              }
              status2("Tod bei " + time(d.at) + ", im Video " + time(plan.items[0].at) + ". Respawn nach " + Math.round(d.until - d.at) + " s." + (done.playing ? "" : " Zum Abspielen in Premiere die Leertaste dr\xFCcken."));
            });
            const el2 = (tag, name) => {
              const x = document.createElement(tag);
              if (name) x.className = name;
              return x;
            };
            const head = el2("div", "l-death-head"), left = el2("output"), edit = el2("button"), body = el2("div", "l-death-edit"), bar = el2("div", "l-death-bar"), ends = el2("div", "l-death-ends");
            edit.textContent = "Anpassen";
            edit.onclick = () => d.open(body.hidden);
            head.append(box, text, left, look, edit);
            const grips = [["before", "Schnitt beginnt"], ["after", "Schnitt endet"]].map(([side, title]) => {
              const grip = el2("input");
              grip.type = "range";
              grip.min = "0";
              grip.step = "0.1";
              grip.setAttribute("aria-label", title + ", Sekunden nach dem Tod bei " + time(d.at));
              const value = () => side === "before" ? Number(grip.value) : Math.max(0, deathLength(d) - Number(grip.value));
              grip.oninput = () => {
                d[side] = Math.round(value() * 10) / 10;
                deathSum();
              };
              grip.onchange = () => keepDeath(d, side, Math.round(value() * 10) / 10);
              return grip;
            });
            bar.append(el2("i"), ...grips);
            ends.append(...["Tod", "Respawn"].map((name) => {
              const x = el2("small");
              x.textContent = name;
              return x;
            }));
            const lines = [["before", "Nach dem Tod behalten", "Bis hier", "Abspielkopf ans Ende der Reaktion stellen, dann klicken"], ["after", "Vor dem Respawn behalten", "Ab hier", "Abspielkopf an den Anfang des Spruchs stellen, dann klicken"]].map(([side, title, name, tip]) => {
              const line = el2("div", "l-death-line"), label = el2("span"), field = el2("input"), here = el2("button");
              label.textContent = title;
              field.type = "text";
              field.setAttribute("aria-label", title + " in Sekunden, Tod bei " + time(d.at));
              field.onchange = () => {
                const n = field.value.trim() ? Number(field.value.replace(",", ".")) : NaN;
                if (n >= 0) keepDeath(d, side, Math.min(n, deathLength(d)));
                else d.show();
              };
              here.textContent = name;
              here.title = tip;
              here.onclick = () => run2(async () => {
                const into = await headInDeath(d), n = side === "before" ? into : deathLength(d) - into;
                keepDeath(d, side, n);
                status2(title + ": " + comma(deaths.keep(d)[side]) + " s, Tod bei " + time(d.at) + ".");
              });
              line.append(label, field, " s ", here);
              return { line, side, field };
            });
            const test = el2("button");
            test.textContent = "Schnitt testen";
            test.title = "Spielt 2 s vor dem Schnitt, springt dahinter und spielt 3 s weiter";
            test.onclick = () => run2(() => testCut(d));
            d.test = test;
            body.append(bar, ends, ...lines.map((l) => l.line), test);
            body.hidden = true;
            d.open = (on) => {
              for (const x of died) x.fold(x === d && on);
            };
            d.fold = (on) => {
              body.hidden = !on;
              edit.setAttribute("aria-expanded", String(on));
            };
            d.show = () => {
              const s2 = deaths.span(d, inVideo), k = deaths.keep(d), all = deathLength(d), part = (n) => Math.round(n / all * 1e3) / 10 + "%";
              for (const l of lines) l.field.value = comma(k[l.side]);
              for (const g of grips) g.max = String(Math.round(all * 10) / 10);
              grips[0].value = String(k.before);
              grips[1].value = String(Math.round((all - k.after) * 10) / 10);
              bar.style.setProperty("--from", s2 ? part(k.before) : "100%");
              bar.style.setProperty("--to", s2 ? part(all - k.after) : "100%");
              left.textContent = s2 && d.on ? comma(s2[1] - s2[0]) + " s weg" : "bleibt drin";
              row2.className = s2 && d.on ? "" : "l-death-kept";
            };
            row2.append(head, body);
            return row2;
          }));
          deathSum();
          if (anchor && died.length) refresh2().catch(() => {
          });
        }
        $("MatchDeathCut").onclick = () => run2(async () => {
          const info = await placed();
          silent();
          if (drawn) await refresh2();
          const chosen2 = cutting();
          if (!chosen2.length) throw Error("Kein Tod gew\xE4hlt.");
          await call2("longformPlay", info.projectId, info.seqId, { stop: true });
          status2("Tode werden herausgeschnitten \u2026");
          const done = await call2("longformCut", info.projectId, info.seqId, { kind: "deaths", clock: inVideo(anchor.clock), pos: anchor.pos, ranges: chosen2.map((d) => deaths.span(d, inVideo)) });
          anchor = { ...anchor, seqId: done.seqId, pos: done.pos };
          showDrawn(null);
          $("MatchHint").textContent = "Spieluhr " + time(anchor.clock) + " geh\xF6rt zu " + time(done.pos) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
          await check();
          status2(done.count + (done.count === 1 ? " Tod" : " Tode") + " herausgeschnitten, " + Math.round(done.removed) + " s k\xFCrzer." + (done.count < chosen2.length ? " " + (chosen2.length - done.count) + " lagen nicht am St\xFCck im Video." : "") + (done.likes ? " Like/Abo lag in einem Tod und steht jetzt direkt dahinter." : "") + " Offen ist jetzt die Kopie \u201E" + done.name + "\u201C, das Original ist unver\xE4ndert.");
        });
        $("MatchAnchor").onclick = () => run2(async () => {
          await pending;
          await capture();
          status2("Stelle \xFCbernommen.");
        });
        function present(b) {
          shown2 = b;
          for (const x of buys) x.button.setAttribute("aria-pressed", String(x === b));
          if (b) tab.show(b);
        }
        function render2() {
          if (!match) return;
          const player = match.players.find((p) => String(p.account_id) === $("MatchPlayer").value);
          if (died.owner !== player) {
            deathList(player);
            died.owner = player;
          }
          const icons = new Map(tab.items().map((a) => [a.token, a.file])), tier = Number($("MatchTier").value);
          buys = (player ? player.items : []).filter((x) => data.items[x.item_id]).map((x) => {
            const i = data.items[x.item_id];
            return { time: x.game_time_s, name: i.name, file: icons.get(i.token), token: i.token, on: i.tier >= tier };
          }).sort((a, b) => a.time - b.time);
          $("MatchList").replaceChildren(...buys.map((b) => {
            const row2 = document.createElement("div"), box = document.createElement("input"), pick = document.createElement("button"), at = document.createElement("b"), img = new Image(), name = document.createElement("span"), out = document.createElement("output");
            box.type = "checkbox";
            box.checked = b.on && !!b.file;
            box.disabled = !b.file;
            box.onchange = () => {
              b.on = box.checked;
              count();
            };
            at.textContent = time(b.time);
            name.textContent = " " + b.name + (b.file ? "" : " \xB7 Icon fehlt");
            img.alt = "";
            if (b.file) img.src = mediaURL(b.file);
            box.setAttribute("aria-label", b.name + " einf\xFCgen");
            pick.title = "In der Vorschau zeigen";
            pick.disabled = !b.file;
            pick.onclick = () => present(b);
            b.button = pick;
            b.out = out;
            pick.append(at, img, name, out);
            row2.append(box, pick);
            return row2;
          }));
          count();
          present(buys.find((b) => shown2 && b.token === shown2.token && b.file) || buys.find((b) => b.on && b.file) || null);
          check().catch((e) => forget(e.message));
        }
        $("MatchTier").onchange = render2;
        $("MatchPlayer").onchange = () => {
          rememberValue(ACCOUNT, $("MatchPlayer").value);
          render2();
          remember(String(match.match_id), match, mark());
          recent();
        };
        let asked = "";
        const typed = () => {
          const text = $("MatchId").value, link = /match(?:es)?\/(\d{5,})/i.exec(text);
          return link ? link[1] : (text.match(/\d{5,}/g) || []).pop();
        };
        $("MatchId").oninput = () => {
          asked = "";
          $("MatchAsk").hidden = true;
        };
        function recent() {
          const list = history();
          $("MatchRecent").hidden = !list.length;
          $("MatchHistory").replaceChildren(new Option("Match w\xE4hlen \u2026", ""), ...list.map((m) => new Option(
            m.id + (m.hero ? " \xB7 " + m.hero : "") + " \xB7 " + new Date(m.at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }),
            m.id
          )));
        }
        const mark = () => {
          const p = match && match.players.find((x) => String(x.account_id) === localStorage.getItem(ACCOUNT));
          return p ? data.heroes[p.hero_id] || "" : "";
        };
        const fetchMatch = (steam) => run2(async () => {
          const id = steam ? asked : typed();
          if (!id) throw Error("Match-ID eingeben, z. B. 160895138.");
          asked = "";
          $("MatchAsk").hidden = true;
          match = null;
          $("MatchBox").hidden = $("MatchEnd").hidden = true;
          status2("Match " + id + (steam ? " wird bei Steam abgefragt \u2026" : " wird geladen \u2026"));
          const saved = history().find((m) => m.id === id && pauses(m.info)), kept = saved && deaths.complete(saved.info) ? saved : null;
          const own = kept ? { raw: { match_info: kept.info } } : await local(tab.script, id), tip = own.reason || TIP;
          let raw = own.raw;
          const offline = !!raw;
          try {
            raw = raw || await load("matches/" + id + "/metadata" + (steam ? "" : "?disable_steam=true"));
          } catch (e) {
            if (saved) raw = { match_info: saved.info };
            else {
              if (steam || !e.missing) throw Error(e.message + " " + tip);
              asked = id;
              $("MatchAsk").hidden = false;
              $("MatchAskText").textContent = "Match " + id + " ist noch nicht gespeichert. Bitte die ID pr\xFCfen. " + (own.reason || "Am besten: " + TIP) + " Sonst \xFCber den Dienst, dort sind nur 2 Abfragen pro Stunde m\xF6glich.";
              status2("Match " + id + " ist noch nicht gespeichert. Hinweis unter \u201EItems aus Match\u201C beachten.");
              return;
            }
          }
          const info = raw.match_info || raw;
          if (!Array.isArray(info.players) || !info.players.length) throw Error("Das Match enth\xE4lt keine Spielerdaten.");
          for (const p of info.players) if (!Array.isArray(p.items)) p.items = [];
          data = await gameData(info);
          breaks = pauses(info) || [];
          sure = null;
          match = info;
          match.match_id = id;
          $("MatchPlayer").replaceChildren(...info.players.map((p) => new Option(
            (data.heroes[p.hero_id] || "Held " + p.hero_id) + " \xB7 " + p.kills + "/" + p.deaths + "/" + p.assists + " \xB7 Team " + (p.team + 1),
            p.account_id
          )));
          const mine = localStorage.getItem(ACCOUNT), found = info.players.some((p) => String(p.account_id) === mine);
          if (found) $("MatchPlayer").value = mine;
          $("MatchPauseRow").hidden = !breaks.length;
          $("MatchCut").hidden = !cuts(breaks).length;
          $("MatchPause").checked = true;
          $("MatchPauseText").textContent = "Pausen einrechnen (" + breaks.map((p) => "bei " + time(p.at) + ": " + Math.round(p.length) + " s").join(", ") + "). Nur ausschalten, wenn die Aufnahme die Pause nicht enth\xE4lt.";
          $("MatchBox").hidden = $("MatchEnd").hidden = false;
          render2();
          remember(id, info, mark());
          recent();
          status2((offline ? "Match von deinem PC geladen. " : "Match geladen. ") + (found ? "Dein Spieler ist ausgew\xE4hlt." : "Deinen Helden w\xE4hlen.") + (breaks.length ? " Pausen im Match werden eingerechnet." : "") + (data.partial ? " Neue Items oder Helden fehlen, weil die Spieldaten nicht erreichbar sind." : ""));
        });
        $("MatchHistory").onchange = () => {
          const id = $("MatchHistory").value;
          if (id) {
            $("MatchId").value = id;
            fetchMatch(false);
          }
        };
        recent();
        $("MatchLoad").onclick = () => fetchMatch(false);
        $("MatchSteam").onclick = () => fetchMatch(true);
        $("MatchInsert").onclick = () => run2(async () => {
          await pending;
          if (!anchor || anchor.text !== $("MatchClock").value) await capture();
          if ($("MatchPause").checked) outsidePause(anchor.clock);
          const chosen2 = buys.filter((b) => b.on && b.file);
          if (!chosen2.length) throw Error("Keine Items ausgew\xE4hlt.");
          const info = await tab.sequence(), jobs = [];
          if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr geh\xF6rt zu einer anderen Sequenz. \u201EStelle neu \xFCbernehmen\u201C klicken.");
          tab.notes.clear();
          for (const b of chosen2) jobs.push(await tab.job(b));
          const plan = await call2("longformPlan", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, items: chosen2.map((b, i) => ({ ...rescued(b), file: jobs[i].file, icon: b.file, token: b.token })) });
          const todo = plan.items.map((p, i) => ({ ...p, job: jobs[i], name: chosen2[i].name })).filter((p) => p.at !== null && !p.present).sort((a, b) => a.at - b.at);
          const missing = plan.items.filter((p) => p.at === null).length, present2 = plan.items.filter((p) => p.present).length;
          const again = sure && sure.seqId === info.seqId && Date.now() - sure.at < 15e3;
          sure = null;
          if (todo.length && plan.misplaced && !again) {
            sure = { seqId: info.seqId, at: Date.now() };
            throw Error((plan.misplaced === 1 ? "1 Item dieses Matches liegt" : plan.misplaced + " Items dieses Matches liegen") + " schon an anderer Stelle. Erst \u201EAlle Items entfernen\u201C klicken, sonst erscheinen sie doppelt. Noch mal klicken f\xFCgt trotzdem ein.");
          }
          let free = 0, done = 0, late = 0, first = null;
          const undo = tab.undo(info);
          for (const p of todo) {
            const length = p.job.hold + (GAP[p.job.anim] || GAP.pop), at = Math.max(p.at, free);
            if (at + length > plan.end) {
              late++;
              continue;
            }
            p.job.at = at;
            try {
              undo.add(await call2("longform", info.projectId, info.seqId, p.job));
            } catch (e) {
              throw Error(done + " Items eingef\xFCgt, dann Abbruch bei " + p.name + ": " + e.message + (done ? " \u201EZur\xFCck\u201C nimmt sie wieder heraus." : ""));
            }
            if (first === null) first = at;
            free = at + length + 0.04;
            done++;
            status2(done + " von " + todo.length + " Items eingef\xFCgt \u2026");
          }
          const lost = done ? await undo.show(first + 0.6) : 0;
          status2(done + " Items eingef\xFCgt." + (lost ? " Achtung: " + lost + " Bilder oder Sounds fehlen in der Timeline." : "") + (missing ? " " + missing + " nicht im Video." : "") + (present2 ? " " + present2 + " waren schon da." : "") + (late ? " " + late + " am Videoende ohne Platz." : "") + [...tab.notes].join(""));
        });
        return { render: render2 };
      }
      module.exports = { init: init2, markup, finish };
    }
  });

  // src/item-card.js
  var require_item_card = __commonJS({
    "src/item-card.js"(exports, module) {
      var W = 760;
      var PAD = 30;
      var SLOT = { weapon: ["#c8792b", "#4a2c12", "#2b1b0e"], vitality: ["#6f9a35", "#2c3d17", "#1a2410"], spirit: ["#8a5cc0", "#38245a", "#211636"] };
      var EFFECT = { StatusEffectEMP: "silenced", StatusEffectDisarmed: "disarmed", StatusEffectStun: "stun", StatusEffectImmobilize: "immobilize", StatusEffectInvisible: "invisible" };
      var WORDS = {
        english: { passive: "Passive", active: "Active", souls: "Souls" },
        german: { passive: "Passiv", active: "Aktiv", souls: "Seelen" }
      };
      function stat(p) {
        if (!p || p.value === void 0 || p.value === null || !p.label) return null;
        const raw = String(p.value).trim(), n = parseFloat(raw);
        if (!raw || n === 0) return null;
        const unit = p.postfix && !raw.endsWith(p.postfix.trim()) ? p.postfix : "";
        const sign = /sign/.test(p.prefix || "") ? n > 0 && !/^[+-]/.test(raw) ? "+" : "" : (p.prefix || "").replace(/\{[^}]*\}/g, "");
        return { value: sign + raw + unit, label: p.label, css: p.css_class || "" };
      }
      function runs(html) {
        const out = [];
        let hi = 0;
        const clean = String(html || "").replace(/\s+/g, " ").replace(/<svg[\s\S]*?<\/svg>/gi, "").replace(/<br\s*\/?>/gi, " \n ");
        const open2 = [];
        for (const part of clean.split(/(<[^>]*>)/)) {
          if (/^<span/i.test(part)) {
            const on = /highlight/i.test(part);
            open2.push(on);
            if (on) hi++;
          } else if (/^<\/span/i.test(part)) {
            if (open2.pop()) hi--;
          } else if (part && part[0] !== "<") out.push({ t: part.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"), hi: hi > 0 });
        }
        return out;
      }
      function parse(item) {
        const props = item.properties || {}, stats = (names, seen) => (names || []).filter((n) => !seen.has(n) && seen.add(n)).map((n) => stat(props[n])).filter(Boolean);
        const effects = (list) => (list || []).filter((x) => x && x.localized_name && !props[x.name]).map((x) => ({ value: "", label: x.localized_name, css: EFFECT[x.name] || "" }));
        const sections = (item.tooltip_sections || []).map((s2) => {
          const seen = /* @__PURE__ */ new Set(), cooldown = (s2.section_attributes || []).some((a) => [...a.properties || [], ...a.elevated_properties || []].includes("AbilityCooldown")) && stat(props.AbilityCooldown);
          if (cooldown) seen.add("AbilityCooldown");
          return { type: s2.section_type || "innate", cooldown: cooldown ? cooldown.value : "", blocks: (s2.section_attributes || []).map((a) => ({
            text: runs(a.loc_string),
            main: [...stats([...a.important_properties || [], ...(a.important_properties_with_icon || []).map((x) => x && x.name || x)], seen), ...effects(a.important_properties_with_icon)],
            more: stats([...a.elevated_properties || [], ...a.properties || []], seen)
          })).filter((b) => b.text.length || b.main.length || b.more.length) };
        }).filter((s2) => s2.blocks.length);
        if (!sections.some((s2) => s2.blocks.some((b) => b.text.length)) && item.description && item.description.desc)
          sections.push({ type: "passive", blocks: [{ text: runs(item.description.desc), main: [], more: [] }] });
        return { name: item.name, cost: item.cost || 0, slot: item.item_slot_type || "weapon", sections };
      }
      function wrap(g, parts, width, size) {
        const lines = [[]];
        let x = 0;
        for (const p of parts) for (const word of p.t.split(/( +|\n)/)) {
          if (!word) continue;
          if (word === "\n") {
            if (lines[lines.length - 1].length) lines.push([]);
            x = 0;
            continue;
          }
          g.font = (p.hi ? "700 " : "400 ") + size + "px 'Segoe UI', sans-serif";
          const w = g.measureText(word).width;
          if (x + w > width && x > 0) {
            lines.push([]);
            x = 0;
          }
          if (!x && !word.trim()) continue;
          lines[lines.length - 1].push({ t: word, x, hi: p.hi });
          x += w;
        }
        return lines.filter((l) => l.length);
      }
      function draw(canvas, model2, icon, language) {
        const g = canvas.getContext("2d"), words = WORDS[language] || WORDS.english, [accent, mid, dark] = SLOT[model2.slot] || SLOT.weapon;
        const font = (size, weight) => {
          g.font = (weight || 400) + " " + size + "px 'Segoe UI', sans-serif";
        };
        const text = (parts, x, y, size, paint) => {
          const lines = wrap(g, parts, W - PAD - x, size), step = Math.round(size * 1.32);
          if (paint) lines.forEach((l, i) => l.forEach((p) => {
            font(size, p.hi ? 700 : 400);
            g.fillStyle = p.hi ? "#ffffff" : "#e6dccb";
            g.fillText(p.t, x + p.x, y + i * step + size);
          }));
          return lines.length * step;
        };
        const row2 = (s2, x, y, paint, big) => text([{ t: s2.value, hi: true }, { t: " " + s2.label, hi: false }], x, y, big ? 32 : 28, paint);
        const pass = (paint) => {
          let y = 166;
          if (paint) {
            g.fillStyle = mid;
            g.fillRect(0, 0, W, y);
            g.fillStyle = accent;
            g.fillRect(0, y - 5, W, 5);
            g.fillStyle = "#f1e4cc";
            g.fillRect(PAD, 24, 112, 112);
            if (icon) g.drawImage(icon, PAD + 6, 30, 100, 100);
            let size = 46;
            font(size, 700);
            while (size > 26 && g.measureText(model2.name).width > W - PAD * 2 - 136) font(--size, 700);
            g.fillStyle = "#fff4dc";
            g.fillText(model2.name, PAD + 136, 72);
            font(34, 700);
            g.fillStyle = "#8df5cf";
            if (model2.cost) g.fillText(model2.cost.toLocaleString(language === "german" ? "de-DE" : "en-US") + " " + words.souls, PAD + 136, 122);
          }
          y += 18;
          for (const s2 of model2.sections) {
            if (words[s2.type]) {
              if (paint) {
                g.fillStyle = "rgba(0,0,0,.38)";
                g.fillRect(0, y, W, 46);
                font(26, 700);
                g.fillStyle = accent;
                g.fillText(words[s2.type] + (s2.cooldown ? " \xB7 " + s2.cooldown : ""), PAD, y + 33);
              }
              y += 60;
            }
            for (const b of s2.blocks) {
              if (b.text.length) y += text(b.text, PAD, y, 30, paint) + 12;
              for (const m of b.main) {
                const h = row2(m, PAD + 20, y + 10, false, true) + 24;
                if (paint) {
                  g.fillStyle = "rgba(0,0,0,.3)";
                  g.fillRect(PAD, y, W - PAD * 2, h);
                  g.fillStyle = accent;
                  g.fillRect(PAD, y, 6, h);
                  row2(m, PAD + 20, y + 10, true, true);
                }
                y += h + 8;
              }
              for (const m of b.more) y += row2(m, PAD, y, paint, false) + 2;
              y += 10;
            }
          }
          return y + 12;
        };
        canvas.width = W;
        canvas.height = 10;
        const H = Math.ceil(pass(false));
        canvas.height = H;
        g.beginPath();
        const r = 18;
        g.moveTo(r, 0);
        g.arcTo(W, 0, W, H, r);
        g.arcTo(W, H, 0, H, r);
        g.arcTo(0, H, 0, 0, r);
        g.arcTo(0, 0, W, 0, r);
        g.closePath();
        g.clip();
        g.fillStyle = dark;
        g.fillRect(0, 0, W, H);
        pass(true);
        return { width: W, height: H };
      }
      module.exports = { parse, draw };
    }
  });

  // src/item-original.js
  var require_item_original = __commonJS({
    "src/item-original.js"(exports, module) {
      var S = 2;
      var W = 450;
      var M = 15;
      var COURAGE = "#EC9719";
      var SPIRIT = "#CE90FF";
      var ARMOR = "#00FF99";
      var SHARD = "#99FFD6";
      var WHITE = "#FFEFD7";
      var ICONS = {
        souls: ["soul.svg", SHARD],
        cast: ["cast.png"],
        distance: ["distance.svg", WHITE],
        range: ["range.svg", WHITE],
        radius: ["range.svg", WHITE],
        health: ["health.svg", ARMOR],
        healing: ["heal.svg", ARMOR],
        bullet_armor_up: ["armor_bullet_color.svg"],
        bullet_armor_down: ["armor_bullet_color.svg"],
        combat_barrier: ["armor_alt.svg", ARMOR],
        bullet_damage: ["damage_bullet_color.svg"],
        melee_damage: ["melee.svg", COURAGE],
        tech_damage: ["damage_magic_color.svg"],
        tech_power: ["spirit.svg", SPIRIT],
        spirit: ["spirit.svg", SPIRIT],
        damage: ["damage_crit.svg", "#FF6A6A"],
        fire_rate: ["fire_rate.svg", COURAGE],
        tech_armor_up: ["armor_spirit_color.svg"],
        tech_armor_down: ["armor_spirit_color.svg"],
        duration: ["duration.svg", WHITE],
        slow: ["condition_slow.svg", SPIRIT],
        move_speed: ["move_speed.svg", ARMOR],
        movement_speed: ["move_speed.svg", ARMOR],
        clipsize: ["ammo_clip_size.svg", COURAGE],
        reload_speed: ["ammo_reload.svg", COURAGE],
        silenced: ["condition_silence.svg", SPIRIT],
        disarmed: ["condition_disarm.svg", COURAGE],
        stun: ["condition_stun.svg", WHITE],
        immobilize: ["condition_immobilize.svg", WHITE],
        invisible: ["invisible.svg", WHITE]
      };
      var LABEL_COLOR = { bullet_damage: COURAGE, tech_damage: SPIRIT, silenced: SPIRIT, healing: ARMOR, health: ARMOR, souls_penalty: "#ff8888" };
      var FONTS = {
        "TS Oracle": ["valveoracle-semibold.ttf", "700"],
        "TS Pulp": ["valvepulp-bold.ttf", "700"],
        "TS Radiance": ["radiance-regular.otf", "400"],
        "TS Radiance#600": ["radiance-semibold.otf", "600"],
        "TS Radiance#700": ["radiance-bold.otf", "700"],
        "TS Radiance#i": ["radiance-semibolditalic.otf", "600", "italic"]
      };
      var WORDS = { english: { passive: "Passive", active: "Active" }, german: { passive: "Passiv", active: "Aktiv" } };
      function files(model2) {
        const out = new Set(["backer", "mask", "header"].map((n) => n + "_" + model2.slot + ".png").concat("soul.svg", "cooldown.png"));
        for (const s2 of model2.sections) for (const b of s2.blocks) for (const m of b.main) if (ICONS[m.css]) out.add(ICONS[m.css][0]);
        return [...out];
      }
      function draw(canvas, model2, icon, language, parts) {
        const g = canvas.getContext("2d"), words = WORDS[language] || WORDS.english;
        const font = (size, weight, family, style) => {
          g.font = (style ? style + " " : "") + weight + " " + size + "px '" + (family || "TS Radiance") + "', 'Segoe UI', sans-serif";
        };
        function wash(img, color2, x, y, w, h) {
          if (!img) return;
          const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1), dw = Math.min(w, h * ratio), dh = dw / ratio;
          const c = document.createElement("canvas"), k2 = c.getContext("2d");
          c.width = Math.ceil(dw * S * 2);
          c.height = Math.ceil(dh * S * 2);
          k2.drawImage(img, 0, 0, c.width, c.height);
          if (color2) {
            k2.globalCompositeOperation = "source-in";
            k2.fillStyle = color2;
            k2.fillRect(0, 0, c.width, c.height);
          }
          g.drawImage(c, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        }
        function lines(parts2, width, size) {
          const out = [[]];
          let x = 0;
          for (const p of parts2) for (const word of p.t.split(/( +|\n)/)) {
            if (!word) continue;
            if (word === "\n") {
              if (out[out.length - 1].length) out.push([]);
              x = 0;
              continue;
            }
            font(size, p.w);
            const w = g.measureText(word).width;
            if (x + w > width && x > 0) {
              out.push([]);
              x = 0;
            }
            if (!x && !word.trim()) continue;
            out[out.length - 1].push({ ...p, t: word, x });
            x += w;
            out[out.length - 1].width = word.trim() ? x : out[out.length - 1].width;
          }
          return out.filter((l) => l.length);
        }
        function text(parts2, x, y, width, size, step, paint, centre) {
          const all = lines(parts2, width, size);
          if (paint) all.forEach((l, i) => l.forEach((p) => {
            font(size, p.w);
            g.fillStyle = p.c;
            g.fillText(p.t, x + p.x + (centre ? (width - l.width) / 2 : 0), y + i * step + step * 0.74);
          }));
          return all.length * step;
        }
        const row2 = (s2) => [{ t: s2.value + " ", w: 700, c: WHITE }, { t: s2.label, w: 400, c: "#CDCDCD" }];
        const box = (x, y, w, h, alpha) => {
          g.fillStyle = "rgba(0,0,0," + alpha + ")";
          g.fillRect(x, y, w, h);
        };
        function important(s2, x, y, w, h, paint) {
          const label = [{ t: s2.label, w: 600, c: LABEL_COLOR[s2.css] || WHITE }];
          let size = 16;
          const wide = () => {
            font(size, 600);
            return Math.max(...s2.label.split(/\s+/).map((x2) => g.measureText(x2).width));
          };
          while (size > 9 && wide() > w - 12) size--;
          const tall = text(label, 0, 0, w - 12, size, 17, false), total = (s2.value ? 27 : 24) + tall;
          if (!paint) return total + 20;
          box(x, y, w, h, 0.38);
          const top = y + (h - total) / 2, symbol = ICONS[s2.css], image = symbol && parts[symbol[0]];
          font(22, 700);
          const number = g.measureText(s2.value).width, all = number + (image ? 20 + (s2.value ? 4 : 0) : 0), left = x + (w - all) / 2;
          if (image) wash(image, symbol[1], left, top + 2, 20, 20);
          g.fillStyle = "#ffffff";
          g.fillText(s2.value, left + all - number, top + 20);
          text(label, x + 6, top + (s2.value ? 27 : 24), w - 12, size, 17, true, true);
          return total + 20;
        }
        function stats(b, x, y, w, innate, paint) {
          const main2 = b.main, more = b.more, list = (lx, ly, lw, p) => more.reduce((a, s2) => a + text(row2(s2), lx, ly + a, lw, 18, 24, p), 0);
          if (innate) return [...main2, ...more].reduce((a, s2) => a + text(row2(s2), x, y + a, w, 19, 26, paint), 0);
          if (!main2.length) {
            if (!more.length) return 0;
            const h2 = Math.max(40, list(0, 0, w - 30, false) + 20);
            if (paint) {
              box(x, y, w, h2, 0.38);
              list(x + 15, y + 10, w - 30, true);
            }
            return h2;
          }
          if (main2.length === 1 && more.length) {
            const h2 = Math.max(80, important(main2[0], 0, 0, 130, 0, false), list(0, 0, w - 162, false) + 20);
            if (paint) {
              important(main2[0], x, y, 130, h2, true);
              box(x + 132, y, w - 132, h2, 0.4);
              list(x + 147, y + (h2 - list(0, 0, w - 162, false)) / 2, w - 162, true);
            }
            return h2;
          }
          let used = 0;
          const columns = main2.length === 4 ? 2 : Math.min(3, main2.length), cell = (w - 3 * (columns - 1)) / columns;
          for (let i = 0; i < main2.length; i += columns) {
            const part = main2.slice(i, i + columns), h2 = Math.max(main2.length === 4 ? 70 : 80, ...part.map((s2) => important(s2, 0, 0, cell, 0, false)));
            if (paint) part.forEach((s2, k2) => important(s2, x + k2 * (cell + 3), y + used, cell, h2, true));
            used += h2 + 3;
          }
          if (!more.length) return used - 3;
          const half = (w - 40) / 2;
          let h = 20;
          const cells = [];
          for (let i = 0; i < more.length; i += 2) {
            const pair = more.slice(i, i + 2), wide = pair.length === 1 ? w - 30 : half;
            cells.push([pair, h - 10, wide]);
            h += Math.max(...pair.map((s2) => text(row2(s2), 0, 0, wide, 18, 24, false)));
          }
          if (paint) {
            box(x, y + used, w, h, 0.4);
            for (const [pair, dy, wide] of cells) pair.forEach((s2, k2) => text(row2(s2), x + 15 + k2 * (half + 10), y + used + dy, wide, 18, 24, true));
          }
          return used + h;
        }
        function pass(paint) {
          const head = 96;
          let y = head + 11;
          if (paint) {
            const top = parts["header_" + model2.slot + ".png"];
            if (top) {
              g.save();
              g.beginPath();
              g.rect(0, 0, W, head);
              g.clip();
              g.drawImage(top, 0, 0, W, W * (top.naturalHeight || 200) / (top.naturalWidth || 781));
              g.restore();
            }
            g.fillStyle = WHITE;
            g.fillRect(25, 20, 56, 56);
            if (icon) g.drawImage(icon, 27, 22, 52, 52);
            let size = 36;
            font(size, 700, "TS Oracle");
            while (size > 18 && g.measureText(model2.name).width > W - 95 - 22) font(--size, 700, "TS Oracle");
            const line = model2.cost ? 48 : 60;
            g.fillStyle = "rgba(0,0,0,.56)";
            g.fillText(model2.name, 97, line + 2);
            g.fillStyle = WHITE;
            g.fillText(model2.name, 95, line);
            if (model2.cost) {
              wash(parts["soul.svg"], SHARD, 95, 56, 16, 20);
              font(20, 700, "TS Pulp");
              g.fillStyle = SHARD;
              g.fillText(model2.cost.toLocaleString(language === "german" ? "de-DE" : "en-US"), 115, 73);
            }
          }
          for (const s2 of model2.sections) {
            const word = words[s2.type];
            if (word) {
              if (paint) {
                g.fillStyle = s2.type === "active" ? "rgba(16,19,13,.67)" : "rgba(16,19,13,.56)";
                g.fillRect(20, y, W - 40, 32);
                g.globalAlpha = s2.type === "active" ? 1 : 0.5;
                font(18, s2.type === "active" ? 700 : 600, "", s2.type === "active" ? "" : "italic");
                g.fillStyle = WHITE;
                g.fillText(word, 30, y + 22);
                g.globalAlpha = 1;
                if (s2.cooldown) {
                  font(18, 700);
                  const w = g.measureText(s2.cooldown).width + 67;
                  g.fillStyle = "#10130D";
                  g.fillRect(W - 20 - w, y, w, 32);
                  wash(parts["cooldown.png"], "", W - w, y + 5, 22, 22);
                  g.fillStyle = WHITE;
                  g.fillText(s2.cooldown, W - w + 27, y + 22);
                }
              }
              y += 32;
            }
            s2.blocks.forEach((b, i) => {
              if (i) y += 10;
              if (b.text.length) y += (word ? 8 : 0) + text(b.text.map((p) => ({ t: p.t, w: p.hi ? 600 : 400, c: p.hi ? "#F8F8F8" : "#CDCDCD" })), 21, y + (word ? 8 : 0), W - 42, 18, 24, paint);
              if (b.main.length || b.more.length) {
                if (word || b.text.length) y += 10;
                y += stats(b, 20, y, W - 40, !word, paint);
              }
            });
            y += 12;
          }
          return y + 18;
        }
        const H = Math.ceil(pass(false));
        canvas.width = W * S;
        canvas.height = H * S;
        g.scale(S, S);
        g.fillStyle = "#10130D";
        g.fillRect(0, 0, W, H);
        const back = parts["backer_" + model2.slot + ".png"], mask = parts["mask_" + model2.slot + ".png"];
        if (back) g.drawImage(back, 0, 0, W, H);
        pass(true);
        if (mask) {
          g.globalCompositeOperation = "destination-in";
          g.drawImage(mask, 0, 0, W, H);
          g.globalCompositeOperation = "source-over";
        }
        const card = document.createElement("canvas"), k = card.getContext("2d");
        card.width = canvas.width;
        card.height = canvas.height;
        k.drawImage(canvas, 0, 0);
        canvas.width = (W + M * 2) * S;
        canvas.height = (H + M * 2) * S;
        g.save();
        g.shadowColor = "#000";
        g.shadowBlur = 10 * S;
        g.drawImage(card, M * S, M * S);
        g.restore();
        g.drawImage(card, M * S, M * S);
      }
      module.exports = { draw, files, FONTS };
    }
  });

  // src/longform-items.js
  var require_longform_items = __commonJS({
    "src/longform-items.js"(exports, module) {
      var remember = require_remember();
      var { disk, path, mediaURL } = require_bridge();
      var { studio } = require_studio_paths();
      var { runPython } = require_longform_python();
      var card = require_item_card();
      var original = require_item_original();
      var { load } = require_longform_api();
      var KEY = "trippy.longform.itemview.v1";
      var WEEK = 7 * 24 * 3600 * 1e3;
      var HOLD = { card: 3, icon: 1.4 };
      var SPOTS = { "Links": [0.16, 0.36], "Mitte": [0.5, 0.5], "Oben Mitte": [0.5, 0.25], "Rechts": [0.84, 0.36] };
      var markup = `
      <div class="l-row"><label>Ansicht <select id="lItemView"><option value="card">Karte mit Beschreibung</option><option value="icon">Nur Icon</option></select></label>
        <label>Sprache <select id="lItemLang"><option value="english">Englisch</option><option value="german">Deutsch</option></select></label></div>
      <div id="lStage" role="group" aria-label="Position im Bild"><i></i><img id="lStageItem" alt="" draggable="false"></div>
      <small>Item in der Vorschau an die gew\xFCnschte Stelle ziehen. An der Bildmitte rastet es ein.</small>
      <div class="l-row">${Object.keys(SPOTS).map((n) => `<button data-spot="${n}">${n}</button>`).join("")}</div>
      <div class="l-row"><label>Gr\xF6\xDFe <input id="lItemSize" type="range" min="50" max="180" value="100"></label>
        <label>Standzeit (s) <input id="lItemHold" type="number" min="0.1" max="30" step="0.1" value="3"></label></div>
      <div class="l-row"><label>Animation <select id="lItemAnim"><option value="fly">Reinfliegen + Puls</option><option value="pop">Pop</option></select></label></div>
      <small>Schon eingef\xFCgt, passt aber nicht? Position oben \xE4ndern, dann:</small>
      <div class="l-row"><button id="lMoveHere">Item am Abspielkopf anpassen</button><button id="lMoveAll">Alle Items anpassen</button></div>`;
      function hash(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
        return (h >>> 0).toString(16);
      }
      function picture(file) {
        return new Promise((ok, fail) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = () => fail(Error("Icon nicht lesbar: " + path.basename(file)));
          img.src = "data:image/" + (/\.svg$/i.test(file) ? "svg+xml" : "png") + ";base64," + disk.readFileSync(file).toString("base64");
        });
      }
      var ready = null;
      var readyStamp = 0;
      function catalogTime() {
        try {
          return disk.statSync(path.join(studio("08 Deadlock Essentials"), "catalog.json")).mtimeMs;
        } catch (_) {
          return 0;
        }
      }
      function originals(folder2, script) {
        const target = path.join(folder2, "Original"), tools = path.join(studio("08 Deadlock Essentials"), "Tools");
        async function fetchParts() {
          if (!disk.existsSync(path.join(tools, "library.py")) || !disk.existsSync(script)) throw Error("Werkzeuge fehlen");
          await runPython([script, tools, target], 12e4);
        }
        const done = path.join(target, "teile.json"), stamp = catalogTime();
        if (stamp !== readyStamp) ready = null;
        if (!ready) ready = (async () => {
          readyStamp = stamp;
          if (!disk.existsSync(done)) await fetchParts();
          else if (disk.statSync(done).mtimeMs < stamp) try {
            await fetchParts();
          } catch (_) {
          }
          if (typeof FontFace === "function") for (const [name, [file, weight, style]] of Object.entries(original.FONTS)) {
            const face = new FontFace(name.split("#")[0], new Uint8Array(disk.readFileSync(path.join(target, file))).buffer, { weight, style: style || "normal" });
            document.fonts.add(await face.load());
          }
          return target;
        })().catch((e) => {
          ready = null;
          throw e;
        });
        return ready;
      }
      function init2($, run2, status2, script) {
        let state = { view: "card", lang: "english", x: 0.16, y: 0.36, size: 100, hold: null, anim: "fly" };
        try {
          state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) };
        } catch (_) {
        }
        const texts = {}, refreshed = {}, failed = {};
        const notes = /* @__PURE__ */ new Set();
        let note = "", shown2 = { file: "", width: 200, height: 200 }, asked = 0;
        const save2 = () => remember(KEY, JSON.stringify(state));
        async function descriptions(token) {
          const lang = state.lang, folder2 = path.join(studio("Longform-Medien"), "Karten"), file = path.join(folder2, "texte2-" + lang + ".json");
          if (!texts[lang]) try {
            texts[lang] = JSON.parse(disk.readFileSync(file, "utf8"));
          } catch (_) {
          }
          const old = texts[lang];
          const stale = !old || Date.now() - old.at > WEEK || old.at < catalogTime();
          const wait = Date.now() - failed[lang] < 6e4;
          if (!old || !wait && (stale || !old.items[token] && !refreshed[lang])) try {
            status2("Item-Beschreibungen werden geladen \u2026");
            const rows = await load("assets/items/by-type/upgrade?language=" + lang), items = {};
            for (const i of rows) if (i.shopable) items[i.class_name] = card.parse(i);
            refreshed[lang] = true;
            texts[lang] = { at: Date.now(), items: { ...old && old.items, ...items } };
            disk.mkdirSync(folder2, { recursive: true });
            disk.writeFileSync(file, JSON.stringify(texts[lang]));
          } catch (e) {
            failed[lang] = Date.now();
            if (!old) throw Error(e.message + " Alternativ Ansicht \u201ENur Icon\u201C w\xE4hlen.");
          }
          const model2 = texts[lang].items[token];
          if (!model2) return null;
          return { model: model2, lang, folder: folder2 };
        }
        async function visual(item) {
          if (state.view === "icon") return item.file;
          const found = await descriptions(item.token);
          if (!found) {
            note = " Ohne Beschreibung, darum nur als Icon.";
            notes.add(" " + item.name + " ohne Beschreibung, darum nur als Icon.");
            return item.file;
          }
          const { model: model2, lang, folder: folder2 } = found;
          let parts = null;
          try {
            parts = await originals(folder2, script());
          } catch (_) {
            note = " Originalteile nicht lesbar, darum einfache Karte.";
            notes.add(note);
          }
          const sizes = parts ? original.files(model2).map((n) => {
            try {
              return disk.statSync(path.join(parts, n)).size;
            } catch (_) {
              return 0;
            }
          }).join() : "";
          const file = path.join(folder2, String(item.token).replace(/[^\w-]/g, "_") + "-" + lang + "-" + hash((parts ? "original2" + sizes : "2") + JSON.stringify(model2)) + ".png");
          if (!disk.existsSync(file)) {
            const canvas = document.createElement("canvas"), icon = await picture(item.file);
            if (parts) {
              const images = {};
              for (const name of original.files(model2)) if (disk.existsSync(path.join(parts, name))) images[name] = await picture(path.join(parts, name));
              original.draw(canvas, model2, icon, lang, images);
            } else card.draw(canvas, model2, icon, lang);
            disk.mkdirSync(folder2, { recursive: true });
            disk.writeFileSync(file, canvas.toDataURL("image/png").split(",")[1], "base64");
          }
          return file;
        }
        function place(width, height, view = state.view) {
          const ratio = height / width * (16 / 9);
          let w = (view === "icon" ? 0.075 : 0.224) * state.size / 100;
          if (w * ratio > 0.94) w = 0.94 / ratio;
          const fit = (v, half) => Math.min(Math.max(v, half + 0.01), 0.99 - half);
          return { width: w, x: fit(state.x, w / 2), y: fit(state.y, w * ratio / 2) };
        }
        function layout() {
          const p = place(shown2.width, shown2.height), img = $("StageItem");
          img.style.width = p.width * 100 + "%";
          img.style.left = p.x * 100 + "%";
          img.style.top = p.y * 100 + "%";
        }
        async function preview2(item, quiet) {
          const turn = ++asked;
          if (!item) return;
          note = "";
          const file = await visual(item);
          if (turn !== asked) return;
          if (!quiet) status2(item.name + " ausgew\xE4hlt." + note);
          const img = $("StageItem");
          img.onload = () => {
            shown2 = { file, width: img.naturalWidth || 200, height: img.naturalHeight || 200 };
            layout();
          };
          img.src = mediaURL(file);
        }
        let current = null;
        function select(item) {
          current = item;
          run2(() => preview2(item));
        }
        function show(item) {
          current = item;
          return preview2(item, true).catch((e) => status2(e.message, true));
        }
        function controls() {
          $("ItemView").value = state.view;
          $("ItemLang").value = state.lang;
          $("ItemLang").disabled = state.view === "icon";
          $("ItemAnim").value = state.anim = state.anim === "pop" ? "pop" : "fly";
          $("ItemSize").value = state.size;
          $("ItemHold").value = state.hold || HOLD[state.view];
        }
        $("ItemView").onchange = () => {
          state.view = $("ItemView").value;
          state.hold = null;
          save2();
          controls();
          layout();
          select(current);
        };
        $("ItemLang").onchange = () => {
          state.lang = $("ItemLang").value;
          save2();
          select(current);
        };
        $("ItemAnim").onchange = () => {
          state.anim = $("ItemAnim").value;
          save2();
        };
        $("ItemSize").oninput = () => {
          state.size = Number($("ItemSize").value);
          save2();
          layout();
        };
        $("ItemHold").onchange = () => {
          state.hold = Number($("ItemHold").value) || null;
          save2();
        };
        for (const b of $("Stage").parentNode.querySelectorAll("[data-spot]"))
          b.onclick = () => {
            [state.x, state.y] = SPOTS[b.dataset.spot];
            save2();
            layout();
          };
        const drag2 = (e) => {
          const r = $("Stage").getBoundingClientRect(), snap = (v) => Math.abs(v - 0.5) < 0.02 ? 0.5 : Math.min(1, Math.max(0, v));
          if (!r.width || !r.height) return;
          state.x = snap((e.clientX - r.left) / r.width);
          state.y = snap((e.clientY - r.top) / r.height);
          layout();
        };
        $("Stage").onpointerdown = (e) => {
          if ($("Stage").setPointerCapture && e.pointerId !== void 0) $("Stage").setPointerCapture(e.pointerId);
          $("Stage").onpointermove = drag2;
          drag2(e);
        };
        $("Stage").onpointerup = $("Stage").onpointercancel = () => {
          $("Stage").onpointermove = null;
          save2();
        };
        controls();
        layout();
        return { visual, place, select, show, notes, anim: () => state.anim };
      }
      module.exports = { init: init2, markup };
    }
  });

  // src/intro-text.js
  var require_intro_text = __commonJS({
    "src/intro-text.js"(exports, module) {
      var W = 2560;
      var H = 720;
      var EDGE = 130;
      var TWITCH = "M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z";
      var DEFAULTS = {
        title: "TRIPPYMELO",
        link: "twitch.tv/trippymelo",
        logo: true,
        font: "Segoe UI",
        weight: 600,
        italic: false,
        size: 100,
        spacing: 6,
        color: "#ffffff",
        linkColor: "#ffffff",
        stroke: 0,
        strokeColor: "#000000",
        shadow: 45,
        shadowBlur: 20,
        shadowDistance: 6,
        shadowColor: "#000000"
      };
      var LOOKS = {
        "Schlicht": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 45, shadowBlur: 20, shadowDistance: 6, shadowColor: "#000000" },
        "Kontur": { color: "#ffffff", linkColor: "#ffffff", stroke: 12, strokeColor: "#000000", shadow: 0 },
        "Schatten": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 90, shadowBlur: 10, shadowDistance: 14, shadowColor: "#000000" },
        "Leuchten": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 100, shadowBlur: 60, shadowDistance: 0, shadowColor: "#a855f7" }
      };
      var number = (v, min, max, or) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : or;
      var colour = (v, or) => /^#[0-9a-f]{6}$/i.test(v) ? v : or;
      function clean(raw) {
        const s2 = { ...DEFAULTS, ...raw }, d = DEFAULTS;
        return {
          title: String(s2.title).slice(0, 60),
          link: String(s2.link).slice(0, 80),
          logo: !!s2.logo,
          font: String(s2.font || d.font),
          italic: !!s2.italic,
          weight: number(s2.weight, 100, 900, d.weight),
          size: number(s2.size, 30, 200, d.size),
          spacing: number(s2.spacing, 0, 40, d.spacing),
          color: colour(s2.color, d.color),
          linkColor: colour(s2.linkColor, d.linkColor),
          stroke: number(s2.stroke, 0, 40, 0),
          strokeColor: colour(s2.strokeColor, d.strokeColor),
          shadow: number(s2.shadow, 0, 100, 0),
          shadowBlur: number(s2.shadowBlur, 0, 100, 0),
          shadowDistance: number(s2.shadowDistance, 0, 60, 0),
          shadowColor: colour(s2.shadowColor, d.shadowColor)
        };
      }
      function draw(canvas, raw) {
        const s2 = clean(raw), layer = document.createElement("canvas"), g = layer.getContext("2d");
        layer.width = canvas.width = W;
        layer.height = canvas.height = H;
        const setFont = (px) => {
          g.font = (s2.italic ? "italic " : "") + s2.weight + " " + px + "px '" + s2.font.replace(/['\\]/g, "") + "', 'Segoe UI', sans-serif";
        };
        const lines = [];
        if (s2.title.trim()) lines.push({ text: s2.title.trim(), px: 250, color: s2.color });
        if (s2.link.trim()) lines.push({ text: s2.link.trim(), px: 96, color: s2.linkColor, logo: s2.logo });
        const measure = (l, k2) => {
          const px = l.px * k2, gap = px * s2.spacing / 100;
          setFont(px);
          const chars = gap ? [...l.text] : [l.text], widths = chars.map((c) => g.measureText(c).width), icon = l.logo ? px * 1.25 : 0;
          return { px, gap, chars, widths, icon, width: icon + widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1) };
        };
        let k = s2.size / 100;
        const widest = Math.max(1, ...lines.map((l) => measure(l, k).width)), tall = lines.reduce((a, l) => a + l.px * 1.3, 0) * k || 1;
        k *= Math.min(1, (W - EDGE * 2) / widest, (H - EDGE) / tall);
        let y = (H - lines.reduce((a, l) => a + l.px * 1.3, 0) * k) / 2;
        g.textBaseline = "alphabetic";
        g.lineJoin = "round";
        for (const l of lines) {
          const m = measure(l, k), base = y + m.px * 1.02, left = (W - m.width) / 2, stroke = s2.stroke * k * 2 * (l.px === 250 ? 1 : 0.55);
          const each = (paint) => {
            let x = left + m.icon;
            m.chars.forEach((c, i) => {
              g[paint](c, x, base);
              x += m.widths[i] + m.gap;
            });
          };
          const icon = l.logo && typeof Path2D === "function" ? new Path2D(TWITCH) : null, scale = m.px * 0.92 / 24;
          const logo = (paint) => {
            if (!icon) return;
            g.save();
            g.translate(left, base - m.px * 0.8);
            g.scale(scale, scale);
            if (paint === "stroke") g.lineWidth = stroke / scale;
            g[paint](icon);
            g.restore();
          };
          if (stroke) {
            g.strokeStyle = s2.strokeColor;
            g.lineWidth = stroke;
            logo("stroke");
            each("strokeText");
          }
          g.fillStyle = l.color;
          logo("fill");
          each("fillText");
          y += l.px * 1.3 * k;
        }
        const out = canvas.getContext("2d");
        out.clearRect(0, 0, W, H);
        if (s2.shadow) {
          out.save();
          out.shadowColor = s2.shadowColor + Math.round(s2.shadow * 2.55).toString(16).padStart(2, "0");
          out.shadowBlur = s2.shadowBlur;
          out.shadowOffsetX = out.shadowOffsetY = s2.shadowDistance;
          out.drawImage(layer, 0, 0);
          out.restore();
        }
        out.drawImage(layer, 0, 0);
      }
      module.exports = { draw, clean, DEFAULTS, LOOKS };
    }
  });

  // src/longform-intro.js
  var require_longform_intro = __commonJS({
    "src/longform-intro.js"(exports, module) {
      var remember = require_remember();
      var { disk, path } = require_bridge();
      var { studio } = require_studio_paths();
      var { families } = require_fonts();
      var { draw, clean, DEFAULTS, LOOKS } = require_intro_text();
      var KEY = "trippy.longform.introtext.v1";
      var slider = (id, label, min, max) => `<label>${label} <input id="lI${id}" type="range" min="${min}" max="${max}"></label>`;
      var markup = `<div id="lIntroEdit">
      <canvas id="lICanvas" aria-label="Vorschau des Introtexts"></canvas>
      <div class="l-row">${Object.keys(LOOKS).map((n) => `<button data-look="${n}">${n}</button>`).join("")}</div>
      <div class="l-grid">
        <label>Text <input id="lItitle" type="text" maxlength="60"></label>
        <label>Zweite Zeile <input id="lIlink" type="text" maxlength="80"></label>
        <label>Schriftart <select id="lIfont"></select></label>
        <label>Schnitt <select id="lIweight"><option value="400">Normal</option><option value="600">Halbfett</option><option value="700">Fett</option><option value="900">Extra fett</option></select></label>
        ${slider("size", "Gr\xF6\xDFe", 30, 200)}${slider("spacing", "Abstand", 0, 40)}
        <label>Textfarbe <input id="lIcolor" type="color"></label><label>Farbe 2. Zeile <input id="lIlinkColor" type="color"></label>
        ${slider("stroke", "Kontur", 0, 40)}<label>Konturfarbe <input id="lIstrokeColor" type="color"></label>
        ${slider("shadow", "Schatten", 0, 100)}<label>Schattenfarbe <input id="lIshadowColor" type="color"></label>
        ${slider("shadowBlur", "Weichheit", 0, 100)}${slider("shadowDistance", "Versatz", 0, 60)}
      </div>
      <div class="l-row"><label><input id="lIlogo" type="checkbox"> Twitch-Logo</label><label><input id="lIitalic" type="checkbox"> Kursiv</label></div></div>`;
      function hash(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
        return (h >>> 0).toString(16);
      }
      function init2($) {
        let style = clean({}), fonts = false;
        try {
          style = clean(JSON.parse(localStorage.getItem(KEY)) || {});
        } catch (_) {
        }
        const field = (k) => $("I" + k), keys = Object.keys(DEFAULTS);
        function fill() {
          if (![...field("font").options].some((o) => o.value === style.font)) field("font").add(new Option(style.font, style.font));
          for (const k of keys) if (typeof DEFAULTS[k] === "boolean") field(k).checked = style[k];
          else field(k).value = String(style[k]);
        }
        function change() {
          const next = {};
          for (const k of keys) next[k] = typeof DEFAULTS[k] === "boolean" ? field(k).checked : field(k).value;
          style = clean(next);
          remember(KEY, JSON.stringify(style));
          draw($("ICanvas"), style);
        }
        for (const k of keys) field(k).oninput = field(k).onchange = change;
        for (const b of $("IntroEdit").querySelectorAll("[data-look]"))
          b.onclick = () => {
            style = clean({ ...style, ...LOOKS[b.dataset.look] });
            fill();
            change();
          };
        fill();
        return {
          show() {
            if (!fonts) {
              fonts = true;
              field("font").replaceChildren(...families().map((f) => new Option(f, f)));
              fill();
            }
            draw($("ICanvas"), style);
          },
          file() {
            if (!style.title.trim() && !style.link.trim()) throw Error("Introtext ist leer. Text oder zweite Zeile eingeben.");
            const folder2 = path.join(studio("Longform-Medien"), "Intro"), file = path.join(folder2, "Intro-" + hash("1" + JSON.stringify(style)) + ".png");
            if (!disk.existsSync(file)) {
              const canvas = document.createElement("canvas");
              draw(canvas, style);
              disk.mkdirSync(folder2, { recursive: true });
              disk.writeFileSync(file, canvas.toDataURL("image/png").split(",")[1], "base64");
            }
            return file;
          }
        };
      }
      module.exports = { init: init2, markup };
    }
  });

  // src/longform-outro.js
  var require_longform_outro = __commonJS({
    "src/longform-outro.js"(exports, module) {
      var { disk, path } = require_bridge();
      var { outroArt } = require_outro();
      var { weights } = require_model();
      var SCALE = 0.68;
      function options(s2) {
        return {
          line: s2.outroLine,
          name: s2.outroName,
          bg: s2.outroBg,
          ink: s2.outroInk,
          stroke: s2.outroStroke,
          font: s2.outroFont,
          weight: weights[s2.outroWeight] || 900,
          logos: [["YouTube", s2.outroYouTube], ["TikTok", s2.outroTikTok], ["Twitch", s2.outroTwitch]].filter((l) => l[1]).map((l) => l[0]),
          lineSize: s2.outroLineSize,
          lineInk: s2.outroLineInk,
          lineStroke: s2.outroLineStroke,
          lineStrokeWidth: s2.outroLineStrokeWidth,
          nameSize: s2.outroNameSize,
          nameStrokeWidth: s2.outroNameStrokeWidth,
          logoSize: s2.outroLogoSize,
          logoStroke: s2.outroLogoStroke,
          logoBorder: s2.outroLogoBorder,
          scale: SCALE
        };
      }
      function hash(text) {
        let h = 5381;
        for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
        return h.toString(16);
      }
      function file(folder2, settings) {
        const o = options(settings), target = path.join(folder2, "Outro-" + hash("1" + JSON.stringify(o)) + ".tga");
        if (!disk.existsSync(target)) {
          disk.mkdirSync(folder2, { recursive: true });
          disk.writeFileSync(target, outroArt(1920, 1080, o).bytes);
        }
        return target;
      }
      function preview2(canvas, settings) {
        const art = outroArt(480, 270, options(settings)), g = canvas.getContext("2d"), image = g.createImageData(480, 270);
        for (let i = 0; i < 480 * 270 * 4; i += 4) {
          image.data[i] = art.bytes[18 + i + 2];
          image.data[i + 1] = art.bytes[18 + i + 1];
          image.data[i + 2] = art.bytes[18 + i];
          image.data[i + 3] = 255;
        }
        g.putImageData(image, 0, 0);
      }
      var markup = `
    <section class="l-card"><strong>Outro</strong>
      <canvas id="lOutroCanvas" width="480" height="270"></canvas>
      <small>Wie bei den Shorts. Text, Farben und Logos \xE4nderst du im Tab Short unter Outro.</small>
      <div class="l-row"><label>Dauer (s) <input id="lOutroHold" type="number" min="1" max="20" step="0.5" value="5"></label></div>
      <button class="primary" id="lOutroInsert">Outro ans Videoende setzen</button></section>`;
      module.exports = { file, preview: preview2, markup, options };
    }
  });

  // src/longform-likes.js
  var require_longform_likes = __commonJS({
    "src/longform-likes.js"(exports, module) {
      var AUTO = [[60, 1], [15 * 60, 2], [Infinity, 3]];
      var NEAR = 30;
      function spread(end, length, wanted) {
        const count = wanted || AUTO.find(([limit]) => end < limit)[1];
        const edge = Math.min(45, Math.max(8, end * 0.06)), first = edge, last = end - edge - length;
        if (last < 0 || count > 1 && last - first < (count - 1) * (length + 10))
          throw Error("Das Video ist f\xFCr " + count + " Einblendung" + (count > 1 ? "en" : "") + " zu kurz.");
        if (count === 1) return [Math.min(first, last)];
        return Array.from({ length: count }, (_, i) => first + (last - first) * i / (count - 1));
      }
      var missing = (times, present) => times.filter((t) => !present.some((p) => Math.abs(p - t) < NEAR));
      var clock = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
      module.exports = { spread, missing, clock };
    }
  });

  // src/wav.js
  var require_wav = __commonJS({
    "src/wav.js"(exports, module) {
      function encode(channels, rate) {
        const n = channels[0].length, c = channels.length, out = new ArrayBuffer(44 + n * c * 2), v = new DataView(out);
        const text = (at, s2) => {
          for (let i = 0; i < s2.length; i++) v.setUint8(at + i, s2.charCodeAt(i));
        };
        text(0, "RIFF");
        v.setUint32(4, 36 + n * c * 2, true);
        text(8, "WAVEfmt ");
        v.setUint32(16, 16, true);
        v.setUint16(20, 1, true);
        v.setUint16(22, c, true);
        v.setUint32(24, rate, true);
        v.setUint32(28, rate * c * 2, true);
        v.setUint16(32, c * 2, true);
        v.setUint16(34, 16, true);
        text(36, "data");
        v.setUint32(40, n * c * 2, true);
        for (let i = 0, at = 44; i < n; i++) for (let k = 0; k < c; k++, at += 2) v.setInt16(at, Math.round(Math.max(-1, Math.min(1, channels[k][i])) * 32767), true);
        return new Uint8Array(out);
      }
      function decode(bytes) {
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = (at2) => String.fromCharCode(v.getUint8(at2), v.getUint8(at2 + 1), v.getUint8(at2 + 2), v.getUint8(at2 + 3));
        if (v.byteLength < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw Error("Messdatei ist keine WAV-Datei.");
        let at = 12, format = null;
        while (at + 8 <= v.byteLength) {
          const name = tag(at), size = v.getUint32(at + 4, true), body = at + 8;
          if (name === "fmt ") format = { count: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
          if (name === "data") {
            if (!format || ![16, 24].includes(format.bits)) throw Error("WAV-Format der Messdatei nicht unterst\xFCtzt.");
            const step = format.bits / 8, n = Math.floor(Math.min(size, v.byteLength - body) / (step * format.count));
            const channels = Array.from({ length: format.count }, () => new Float32Array(n));
            for (let i = 0, p = body; i < n; i++) for (let c = 0; c < format.count; c++, p += step)
              channels[c][i] = step === 2 ? v.getInt16(p, true) / 32768 : (v.getInt8(p + 2) << 16 | v.getUint16(p, true)) / 8388608;
            return { rate: format.rate, channels };
          }
          at = body + size + (size & 1);
        }
        throw Error("Messdatei enth\xE4lt keinen Ton.");
      }
      var STAGES = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];
      function blocks({ rate, channels }) {
        if (rate !== 48e3) throw Error("Messdatei muss 48 kHz haben.");
        const hop = 4800, steps = Math.floor(channels[0].length / hop), energy = new Float64Array(steps);
        let peak = 0;
        for (const data of channels.slice(0, 2)) {
          const z = STAGES.map(() => [0, 0]);
          for (let i = 0; i < steps * hop; i++) {
            let x = data[i];
            const a = Math.abs(x);
            if (a > peak) peak = a;
            for (let k = 0; k < 2; k++) {
              const [b0, b1, b2, a1, a2] = STAGES[k], y = b0 * x + z[k][0];
              z[k][0] = b1 * x - a1 * y + z[k][1];
              z[k][1] = b2 * x - a2 * y;
              x = y;
            }
            energy[i / hop | 0] += x * x;
          }
        }
        const out = [];
        for (let i = 0; i + 4 <= steps; i++) out.push((energy[i] + energy[i + 1] + energy[i + 2] + energy[i + 3]) / (hop * 4));
        return { out, peak };
      }
      var mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
      var lufs = (e) => -0.691 + 10 * Math.log10(e);
      function loudness(parts) {
        let all = [], peak = 0;
        for (const p of parts) {
          const b = blocks(p);
          all = all.concat(b.out);
          peak = Math.max(peak, b.peak);
        }
        all = all.filter((e) => e > 0 && lufs(e) > -70);
        if (!all.length) return null;
        const gate = lufs(mean(all)) - 10, loud = all.filter((e) => lufs(e) > gate);
        return { lufs: lufs(mean(loud)), peak: 20 * Math.log10(peak) };
      }
      module.exports = { encode, decode, loudness };
    }
  });

  // src/whoosh.js
  var require_whoosh = __commonJS({
    "src/whoosh.js"(exports, module) {
      var { encode } = require_wav();
      var RATE = 48e3;
      var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
      var KINDS = {
        soft: { name: "Weich", low: 240, high: 1500, narrow: 1.3, rise: 2, fall: 1.8, sub: 0, room: [0.3, 0.9], size: (f) => {
          const l = clamp(f * 1.1 + 0.8, 1.8, 6);
          return [l, l * 0.5];
        } },
        swish: { name: "Schnell", low: 500, high: 5200, narrow: 0.75, rise: 3, fall: 2.6, sub: 0, room: [0.18, 0.4], size: () => [1.2, 0.42] },
        deep: { name: "Tief", low: 70, high: 480, narrow: 1.4, body: 0.6, air: 0.6, rise: 2.4, fall: 1.6, sub: 0.4, room: [0.35, 1.4], size: (f) => {
          const l = clamp(f + 1.4, 2.4, 6);
          return [l, l * 0.42];
        } },
        riser: { name: "Aufbauend", low: 300, high: 6500, narrow: 0.9, rise: 3.2, fall: 5, sub: 0.3, room: [0.4, 1.2], size: (f) => {
          const l = clamp(f * 1.1 + 1, 2.2, 6);
          return [l, l * 0.68];
        } }
      };
      var pick = (kind) => KINDS[kind] || KINDS.soft;
      function shape(fade, kind) {
        const [length, peak] = pick(kind).size(fade);
        return { length, peak };
      }
      function pink(seed) {
        let s2 = seed, a = 0, b = 0, c = 0;
        return () => {
          s2 = Math.imul(s2, 1664525) + 1013904223 >>> 0;
          const w = s2 / 2147483648 - 1;
          a = 0.99765 * a + 0.099046 * w;
          b = 0.963 * b + 0.2965164 * w;
          c = 0.57 * c + 1.0526913 * w;
          return (a + b + c + 0.1848 * w) * 0.25;
        };
      }
      function room(data, side, seconds) {
        const wet = new Float32Array(data.length);
        for (const ms of [29.7, 37.1, 41.1, 43.7]) {
          const d = Math.round((ms + side * 1.3) * RATE / 1e3), back = Math.pow(1e-3, d / RATE / seconds), line = new Float32Array(d);
          let damp = 0;
          for (let i = 0, p = 0; i < data.length; i++) {
            const y = line[p];
            damp = y * 0.7 + damp * 0.3;
            line[p] = data[i] + damp * back;
            wet[i] += y * 0.25;
            if (++p === d) p = 0;
          }
        }
        return wet;
      }
      function whoosh(fade, kind) {
        const k = pick(kind), { length, peak } = shape(fade, kind), n = Math.round(length * RATE), out = [];
        const swell = (t) => t < peak ? Math.pow(Math.sin(Math.PI / 2 * t / peak), k.rise) : Math.pow(Math.cos(Math.PI / 2 * (t - peak) / (length - peak)), k.fall);
        for (let c = 0; c < 2; c++) {
          const noise = pink(20261227 + c * 7919), data = new Float32Array(n);
          let z1 = 0, z2 = 0, phase = 0;
          for (let i = 0; i < n; i++) {
            const t = i / RATE, level = swell(t), move = (t - peak) / length;
            const f = k.low * Math.pow(k.high / k.low, Math.sqrt(level)) * (move > 0 ? 1 - 0.3 * move : 1);
            const g = Math.tan(Math.PI * f / RATE), a = 1 / (1 + g * (g + k.narrow)), x = noise(), v3 = x - z2, band = a * z1 + g * a * v3, low = z2 + g * band;
            z1 = 2 * band - z1;
            z2 = 2 * low - z2;
            const pan = clamp(move * 2.2, -1, 1), side = Math.sqrt((1 + (c ? pan : -pan) * 0.6) / 1.6);
            let v = level * side * ((k.air || 1) * k.narrow * band + (k.body || 0.25) * low);
            if (k.sub) {
              const at = t - peak + 0.04;
              if (at > 0) {
                phase += 2 * Math.PI * (42 + 50 * Math.exp(-at * 7)) / RATE;
                v += 0.3 * k.sub * Math.sin(phase) * Math.min(1, at / 0.04) * Math.exp(-at * 4.5);
              }
            }
            data[i] = v;
          }
          const wet = room(data, c, k.room[1]);
          for (let i = 0; i < n; i++) data[i] = (data[i] + k.room[0] * wet[i]) * Math.min(1, (n - 1 - i) / (0.2 * n));
          out.push(data);
        }
        let top = 0, loud = 0;
        for (const data of out) for (let i = 0, e = 0; i < n; i++) {
          const v = Math.abs(data[i]);
          if (v > top) top = v;
          e += v * v;
          if (i % 4800 === 4799) {
            loud = Math.max(loud, Math.sqrt(e / 4800));
            e = 0;
          }
        }
        const gain = Math.min(0.7 / top, 0.17 / loud);
        for (const data of out) for (let i = 0; i < n; i++) data[i] *= gain;
        return encode(out, RATE);
      }
      module.exports = { whoosh, shape, KINDS };
    }
  });

  // src/longform-tab.js
  var require_longform_tab = __commonJS({
    "src/longform-tab.js"(exports, module) {
      var remember = require_remember();
      var { disk, path, nativeRequire, call: call2, mediaURL } = require_bridge();
      var { studio } = require_studio_paths();
      var { readAssets, readArchive, visibleAssets, hiddenEvents } = require_assets_tab();
      var match = require_longform_match();
      var view = require_longform_items();
      var introText = require_longform_intro();
      var outro = require_longform_outro();
      var likes = require_longform_likes();
      var { whoosh, shape, KINDS } = require_whoosh();
      var PREFS = "trippy.longform.";
      var LIMIT = 60;
      function panelDir() {
        var _a, _b;
        const raw = String(((_b = (_a = window.__adobe_cep__) == null ? void 0 : _a.getSystemPath) == null ? void 0 : _b.call(_a, "extension")) || "");
        const dir = /^file:/i.test(raw) ? decodeURIComponent(raw.replace(/^file:\/\/\/?/i, "")) : raw;
        if (!dir) throw Error("Panelordner nicht gefunden. Panel in Premiere neu \xF6ffnen.");
        return dir;
      }
      function bundled(name) {
        const target = path.join(studio("Longform-Medien"), name);
        if (!disk.existsSync(target)) {
          const source = path.join(panelDir(), "longform", name);
          disk.mkdirSync(path.dirname(target), { recursive: true });
          disk.copyFileSync(source, target);
        }
        return target;
      }
      var helper = (name) => path.join(panelDir(), "longform", name);
      function pngSize(file) {
        const head = nativeRequire("buffer").Buffer.alloc(24), fd = disk.openSync(file, "r");
        try {
          disk.readSync(fd, head, 0, 24, 0);
        } finally {
          disk.closeSync(fd);
        }
        if (head.toString("latin1", 1, 4) !== "PNG" || !head.readUInt32BE(16) || !head.readUInt32BE(20)) throw Error("Keine g\xFCltige PNG-Datei: " + path.basename(file));
        return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
      }
      function pickFile() {
        const chooser = window.cep && window.cep.fs;
        if (!chooser || typeof chooser.showOpenDialog !== "function") throw Error("Dateiauswahl in dieser CEP-Sitzung nicht verf\xFCgbar.");
        const r = chooser.showOpenDialog(false, false, "PNG oder MOV w\xE4hlen", "", ["png", "mov"]);
        if (r.err) throw Error("CEP-Dateidialog meldet Fehler " + r.err);
        const file = r.data && r.data[0];
        if (file && !/\.(png|mov)$/i.test(file)) throw Error("Bitte eine PNG- oder MOV-Datei w\xE4hlen.");
        return file || null;
      }
      function init2(root, status2, run2, settings) {
        const $ = (id) => root.querySelector("#l" + id);
        const card = (key, title, spots, hold, extra) => `
    <section class="l-card"><strong>${title}</strong>
      <div class="l-row"><img id="l${key}Image" alt=""><small id="l${key}File"></small></div>
      <div class="l-row"><button id="l${key}Pick">Eigene Datei \u2026</button><button id="l${key}Reset">Standard</button></div>
      <div class="l-row"><label>Position <select id="l${key}Spot">${spots}</select></label>
        <label>Standzeit (s) <input id="l${key}Hold" type="number" min="0.1" max="30" step="0.1" value="${hold}"></label></div>
      ${extra}<button class="primary" id="l${key}Insert">${title} einf\xFCgen</button></section>`;
        root.innerHTML = `
    <small>Bausteine kommen am Abspielkopf auf freie Spuren einer 16:9-Sequenz.</small>
    <section class="l-card"><strong>Longform-Video</strong>
      <div class="l-row"><label><input id="lWithIntro" type="checkbox" checked> Intro</label><label><input id="lWithLike" type="checkbox" checked> Like/Abo</label><label><input id="lWithOutro" type="checkbox" checked> Outro</label></div>
      <button class="primary" id="lVideoCreate">Longform-Video erstellen</button>
      <div class="l-row"><button id="lVideoUndo" disabled>Zur\xFCck</button></div>
      <small>F\xFCgt alles mit einem Klick ein: Intro an den Anfang, Like/Abo verteilt, Outro ans Ende. Es gelten die Einstellungen der Karten unten. Was schon da ist, wird nicht doppelt eingef\xFCgt. Items f\xFCgst du selbst ein.</small></section>
    <section class="l-card"><strong>Items</strong>
      <div class="l-row l-modes" role="group" aria-label="Quelle der Items"><button data-mode="one">Einzelnes Item</button><button data-mode="match">Aus Match</button></div>
      <div id="lModeOne">
      <input id="lSearch" type="search" placeholder="Item suchen" aria-label="Item suchen">
      <div id="lGrid"></div><small id="lCount"></small></div>
      <div id="lModeMatch">${match.markup}</div>
${view.markup}
      <label class="l-row"><input id="lPop" type="checkbox" checked> Pop-Sound</label>
      <button class="primary" id="lItemInsert" disabled>Item einf\xFCgen</button>
      <div id="lModeEnd">${match.finish}</div>
      <div class="l-row"><button id="lItemUndo" disabled>Zur\xFCck</button><button id="lItemClear">Alle Items entfernen</button></div>
      <small>\u201EZur\xFCck\u201C nimmt das letzte Einf\xFCgen heraus. \u201EAlle Items entfernen\u201C l\xF6scht nur Items und ihre Sounds aus diesem Tab.</small></section>
    ${card(
          "Like",
          "Like/Abo",
          '<option value="0.5,0.7407">Unten Mitte</option><option value="0.5,0.15">Oben Mitte</option><option value="0.15625,0.5">Links</option>',
          "2.5",
          '<label class="l-row"><input id="lClick" type="checkbox" checked> Klick-Ton der Animation</label><div class="l-row"><label>Anzahl <select id="lLikeCount"><option value="0">Automatisch</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label><button id="lLikeSpread">\xDCbers ganze Video verteilen</button></div><small>Automatisch: Anfang und Ende, ab 15 Minuten auch die Mitte.</small>'
        )}
    ${card(
          "Intro",
          "Intro",
          '<option value="0.5,0.5">Mitte</option><option value="0.5,0.25">Oben</option>',
          "1.8",
          introText.markup + '<label class="l-row">Unsch\xE4rfe am Anfang <input id="lBlur" type="range" min="0" max="100" value="40"></label><label class="l-row">Verlauf ins Match <input id="lFade" type="range" min="0.5" max="10" step="0.5" value="3"> <output id="lFadeText"></output></label><small>Nach der Standzeit werden Text und Unsch\xE4rfe \xFCber diese Zeit immer schw\xE4cher. Im gesamten Intro darf kein Schnitt im Gameplay liegen.</small><div class="l-row"><label><input id="lWhoosh" type="checkbox" checked> Whoosh im \xDCbergang</label><label>Klang <select id="lWhooshKind">' + Object.entries(KINDS).map(([id, k]) => '<option value="' + id + '">' + k.name + "</option>").join("") + '</select></label><label>Lautst\xE4rke <input id="lWhooshGain" type="range" min="-30" max="0" value="-10"></label><button id="lWhooshPlay">Anh\xF6ren</button></div>'
        )}
    ${outro.markup}`;
        let items = [], archive = [], selected = null, stamp = "", outroLook = "";
        function render2() {
          const words = $("Search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
          const hits = visibleAssets(items).filter((a) => words.every((w) => a._search.includes(w)));
          $("Grid").replaceChildren(...hits.slice(0, LIMIT).map((a) => {
            const btn2 = document.createElement("button"), img = new Image(), label = document.createElement("span");
            img.alt = "";
            img.loading = "lazy";
            img.src = mediaURL(a.file);
            label.textContent = a.name;
            btn2.title = a.name;
            btn2.append(img, label);
            btn2.setAttribute("aria-pressed", String(selected === a));
            btn2.onclick = () => {
              for (const other of $("Grid").children) other.setAttribute("aria-pressed", String(other === btn2));
              selected = a;
              $("ItemInsert").disabled = false;
              look.select(a);
            };
            return btn2;
          }));
          $("Count").textContent = !hits.length ? "Keine Treffer" : hits.length > LIMIT ? LIMIT + " von " + hits.length + " \xB7 Suche eingrenzen" : hits.length + " Items";
          if (!hits.includes(selected)) {
            selected = null;
            $("ItemInsert").disabled = true;
          }
        }
        const look = view.init($, run2, status2, () => helper("karten_teile.py"));
        $("Search").oninput = render2;
        function makeJob(kind, key, file, extra) {
          if (!disk.existsSync(file)) throw Error("Datei fehlt: " + file);
          const hold = /\.mov$/i.test(file) ? 30 : Number($(key + "Hold").value);
          if (!(hold >= 0.1 && hold <= 30)) throw Error("Standzeit 0,1\u201330 s w\xE4hlen.");
          const [x, y] = extra && extra.x !== void 0 ? [extra.x, extra.y] : $(key + "Spot").value.split(",").map(Number);
          const job = { kind, file, hold, x, y, ...extra };
          if (/\.png$/i.test(file)) job.naturalWidth = pngSize(file).width;
          return job;
        }
        async function sequence() {
          const info = await call2("playhead");
          if (!info.seqId) throw Error("Zuerst eine 16:9-Sequenz \xF6ffnen.");
          if (info.isShort) throw Error("Longform-Bausteine geh\xF6ren in eine 16:9-Sequenz, nicht in einen Short.");
          return info;
        }
        function history(button, amount) {
          const steps = [];
          const state = () => {
            const last = steps[steps.length - 1];
            button.disabled = !last;
            button.textContent = last ? "Zur\xFCck (" + amount(last.count) + ")" : "Zur\xFCck";
          };
          button.onclick = () => run2(async () => {
            const info = await sequence(), last = steps[steps.length - 1];
            if (!last) return;
            if (last.seqId !== info.seqId || last.projectId !== info.projectId) throw Error("Das liegt in einer anderen Sequenz. Diese zuerst \xF6ffnen.");
            const done = await call2("longformRemove", info.projectId, info.seqId, { clips: last.clips });
            steps.pop();
            state();
            status2(amount(last.count) + " zur\xFCckgenommen." + (done.missing ? " " + done.missing + " Clips waren schon weg oder wurden ge\xE4ndert." : ""));
          });
          return {
            open(info) {
              const step = { seqId: info.seqId, projectId: info.projectId, clips: [], count: 0 };
              return {
                add(done) {
                  if (!step.count) steps.push(step);
                  step.clips.push(...done.clips || []);
                  step.count++;
                  state();
                },
                // Zeichnet die Timeline neu und liefert, wie viele der eingefügten Clips fehlen.
                async show(at) {
                  if (!step.count) return 0;
                  try {
                    return step.clips.length - (await call2("longformShow", info.projectId, info.seqId, { at, clips: step.clips })).found;
                  } catch (_) {
                    return 0;
                  }
                }
              };
            },
            forget(seqId) {
              for (let i = steps.length - 1; i >= 0; i--) if (steps[i].seqId === seqId) steps.splice(i, 1);
              state();
            }
          };
        }
        const itemSteps = history($("ItemUndo"), (n) => n === 1 ? "1 Item" : n + " Items");
        const partSteps = history($("VideoUndo"), (n) => n === 1 ? "1 Baustein" : n + " Bausteine");
        const insert = (kind, key, file, extra) => place(makeJob(kind, key, file, extra));
        async function place(job, item) {
          const info = await sequence();
          job.at = info.playhead;
          const done = await call2("longform", info.projectId, info.seqId, job);
          const step = (item ? itemSteps : partSteps).open(info);
          step.add(done);
          await step.show();
          status2("Eingef\xFCgt auf " + done.label + "." + (done.note ? " " + done.note : ""));
        }
        async function itemJob(item) {
          const file = await look.visual(item), size = pngSize(file);
          return makeJob("item", "Item", file, { ...look.place(size.width, size.height, file === item.file ? "icon" : void 0), anim: look.anim(), sound: $("Pop").checked ? { file: bundled("pop.wav"), gain: -6 } : null });
        }
        $("ItemInsert").onclick = () => run2(async () => place(await itemJob(selected), true));
        let armed = null;
        const disarm = () => {
          if (armed) clearTimeout(armed.timer);
          armed = null;
          $("ItemClear").textContent = "Alle Items entfernen";
        };
        $("ItemClear").onclick = () => run2(async () => {
          const info = await sequence(), sure = armed && armed.seqId === info.seqId;
          disarm();
          const job = { cards: path.join(studio("Longform-Medien"), "Karten"), icons: iconFolder(), pop: path.join(studio("Longform-Medien"), "pop.wav") };
          const found = await call2("longformClear", info.projectId, info.seqId, { ...job, count: !sure });
          const text = (found.images === 1 ? "1 Item" : found.images + " Items") + " und " + (found.sounds === 1 ? "1 Sound" : found.sounds + " Sounds");
          if (!found.images && !found.sounds) {
            status2("In der Sequenz liegen keine Items aus diesem Tab.");
            return;
          }
          if (!sure) {
            armed = { seqId: info.seqId, timer: setTimeout(disarm, 1e4) };
            $("ItemClear").textContent = "Wirklich entfernen: " + text;
            status2("Zum Best\xE4tigen noch mal klicken.");
            return;
          }
          itemSteps.forget(info.seqId);
          status2(text + " entfernt. Du kannst neu einf\xFCgen.");
        });
        const iconFolder = () => path.join(localStorage.getItem("trippy.assets.folder") || studio("08 Deadlock Essentials"), "Items");
        async function moveItems(here) {
          const info = await sequence(), cards = path.join(studio("Longform-Medien"), "Karten");
          const icons = iconFolder();
          const found = await call2("longformItems", info.projectId, info.seqId, { folders: [cards, icons], here }), list = [];
          const inCards = (file) => path.resolve(file).toLowerCase().startsWith(path.resolve(cards).toLowerCase() + path.sep);
          let skipped = found.skipped;
          for (const clip of found.items) {
            if (!disk.existsSync(clip.file)) {
              skipped++;
              continue;
            }
            const size = pngSize(clip.file);
            list.push({ clipNodeId: clip.clipNodeId, naturalWidth: size.width, ...look.place(size.width, size.height, inCards(clip.file) ? "card" : "icon") });
          }
          const rest = skipped ? " " + skipped + " \xFCbersprungen (gesperrt, von Hand ge\xE4ndert oder Bild fehlt)." : "";
          if (!list.length) throw Error((here ? "Kein passendes Item am Abspielkopf. Abspielkopf auf das Item setzen." : "Keine eingef\xFCgten Items gefunden.") + rest);
          const done = await call2("longformMove", info.projectId, info.seqId, { items: list });
          status2((done.moved === 1 ? "1 Item" : done.moved + " Items") + " angepasst." + rest);
        }
        $("MoveHere").onclick = () => run2(() => moveItems(true));
        $("MoveAll").onclick = () => run2(() => moveItems(false));
        let mode = localStorage.getItem(PREFS + "itemmode") === "match" ? "match" : "one", shownInMatch = null;
        function modes() {
          for (const b of root.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
          $("ModeOne").hidden = $("ItemInsert").hidden = mode !== "one";
          $("ModeMatch").hidden = $("ModeEnd").hidden = mode !== "match";
          const item = mode === "one" ? selected : shownInMatch;
          if (item) look.show(item);
        }
        for (const b of root.querySelectorAll("[data-mode]")) b.onclick = () => {
          mode = b.dataset.mode;
          remember(PREFS + "itemmode", mode);
          modes();
        };
        const matchTab = match.init($, status2, run2, { items: () => [...archive, ...items], sequence, job: itemJob, notes: look.notes, undo: itemSteps.open, show: (item) => {
          shownInMatch = item;
          if (mode === "match") look.show(item);
        }, script: () => helper("match_lokal.py") });
        modes();
        function animated(name) {
          const file = name && path.join(studio("Longform-Medien"), name + ".mov");
          return file && disk.existsSync(file) ? file : null;
        }
        const editor = introText.init($);
        function slot(kind, key, standard, extra, animation) {
          const pref = PREFS + kind + ".file";
          const show = () => {
            const own = localStorage.getItem(pref), file = own || animated(animation), mov = /\.mov$/i.test(file || "");
            $(key + "File").textContent = file ? path.basename(file) + (mov ? " \xB7 eigene L\xE4nge und Position" : "") : standard === editor ? "Eigener Text, unten bearbeiten" : "Standardgrafik";
            if (standard === editor) $("IntroEdit").hidden = !!file;
            $(key + "Image").hidden = mov || standard === editor && !file;
            $(key + "Spot").disabled = $(key + "Hold").disabled = mov;
            if (file && !mov) $(key + "Image").src = mediaURL(file);
            else if (!file && standard !== editor) $(key + "Image").src = "longform/" + standard;
            $(key + "Reset").disabled = !own;
            if (key === "Like") $("Click").disabled = file !== animated("Like-Abo-Glocke");
          };
          $(key + "Pick").onclick = () => run2(async () => {
            const file = pickFile();
            if (file) {
              remember(pref, file);
              show();
            }
          });
          $(key + "Reset").onclick = () => {
            localStorage.removeItem(pref);
            show();
          };
          const source = () => localStorage.getItem(pref) || animated(animation) || (standard === editor ? editor.file() : bundled(standard));
          $(key + "Insert").onclick = () => run2(() => {
            show();
            const file = source();
            return insert(kind, key, file, extra(file));
          });
          show();
          return () => {
            const file = source();
            return makeJob(kind, key, file, extra(file));
          };
        }
        const likeJob = slot("like", "Like", "Like-Abo.png", (file) => {
          const sound = file.replace(/\.mov$/i, ".wav");
          return { width: 0.25, sound: file === animated("Like-Abo-Glocke") && $("Click").checked && disk.existsSync(sound) ? { file: sound, gain: 6 } : null };
        }, "Like-Abo-Glocke");
        const outroFolder = () => path.join(studio("Longform-Medien"), "Outro");
        async function addIntro(info, step) {
          const job = introJob(), video = await call2("longformInfo", info.projectId, info.seqId, { file: job.file, prefix: path.join(studio("Longform-Medien"), "Intro", "Intro-") });
          if (video.present.length) return "Intro war schon da.";
          const done = await call2("longform", info.projectId, info.seqId, { ...job, at: 0 });
          step.add(done);
          return "Intro eingef\xFCgt." + (done.note ? " " + done.note : "");
        }
        async function addLikes(info, step) {
          const first = likeJob(), video = await call2("longformInfo", info.projectId, info.seqId, { file: first.file, skip: outroFolder() + path.sep });
          if (!(video.end > 0)) throw Error("Die Sequenz ist noch leer.");
          const length = video.length ? Math.min(video.length, first.hold + 0.5) : first.hold + 0.5;
          const all = likes.spread(video.end, length, Number($("LikeCount").value)), todo = likes.missing(all, video.present), done = [];
          for (const at of todo) {
            try {
              step.add(await call2("longform", info.projectId, info.seqId, { ...likeJob(), at }));
            } catch (e) {
              throw Error(done.length + " von " + todo.length + " eingef\xFCgt, dann Abbruch bei " + likes.clock(at) + ": " + e.message);
            }
            done.push(likes.clock(at));
          }
          const kept = all.length - todo.length;
          return (done.length ? "Like/Abo eingef\xFCgt bei " + done.join(", ") + "." : "Kein Like/Abo eingef\xFCgt.") + (kept ? " " + kept + " war" + (kept > 1 ? "en" : "") + " schon da." : "");
        }
        async function addOutro(info, step) {
          const hold = Number($("OutroHold").value);
          if (!(hold >= 1 && hold <= 20)) throw Error("Dauer 1\u201320 s w\xE4hlen.");
          const file = outro.file(outroFolder(), settings()), video = await call2("longformInfo", info.projectId, info.seqId, { file, prefix: path.join(outroFolder(), "Outro-") });
          if (!(video.end > 0)) throw Error("Die Sequenz ist noch leer.");
          if (video.present.length) return "Outro war schon da. F\xFCr ein neues das alte erst l\xF6schen.";
          step.add(await call2("longform", info.projectId, info.seqId, { kind: "outro", file, at: video.end, hold: hold - 0.75, x: 0.5, y: 0.5, width: 1, naturalWidth: 1920 }));
          return "Outro eingef\xFCgt bei " + likes.clock(video.end) + ".";
        }
        const single = (part) => run2(async () => {
          const info = await sequence(), step = partSteps.open(info);
          try {
            status2(await part(info, step));
          } finally {
            await step.show();
          }
        });
        $("OutroInsert").onclick = () => single(addOutro);
        $("LikeSpread").onclick = () => single(addLikes);
        const parts = [["WithIntro", "Intro", addIntro], ["WithLike", "Like/Abo", addLikes], ["WithOutro", "Outro", addOutro]];
        for (const [id] of parts) {
          $(id).checked = localStorage.getItem(PREFS + id) !== "false";
          $(id).onchange = () => remember(PREFS + id, $(id).checked);
        }
        $("VideoCreate").onclick = () => run2(async () => {
          const chosen2 = parts.filter(([id]) => $(id).checked), said = [], failed = [];
          if (!chosen2.length) throw Error("Mindestens einen Baustein ankreuzen.");
          const info = await sequence(), step = partSteps.open(info);
          for (const [, name, part] of chosen2) {
            status2(name + " wird eingef\xFCgt \u2026");
            try {
              said.push(await part(info, step));
            } catch (e) {
              failed.push(name + " fehlt: " + e.message);
            }
          }
          const lost = await step.show();
          if (lost) failed.push(lost + " Clips fehlen in der Timeline.");
          if (failed.length) throw Error([...failed, ...said].join(" "));
          status2(said.join(" "));
        });
        function whooshFile() {
          const fade = Number($("Fade").value), folder2 = path.join(studio("Longform-Medien"), "Intro"), file = path.join(folder2, "Whoosh-2-" + $("WhooshKind").value + "-" + fade.toFixed(1).replace(".", "_") + "s.wav");
          if (!disk.existsSync(file)) {
            disk.mkdirSync(folder2, { recursive: true });
            disk.writeFileSync(file, whoosh(fade, $("WhooshKind").value));
          }
          return file;
        }
        function whooshSound() {
          if (!$("Whoosh").checked) return null;
          const fade = Number($("Fade").value);
          return { file: whooshFile(), gain: Number($("WhooshGain").value), peak: shape(fade, $("WhooshKind").value).peak };
        }
        let playing = null;
        $("WhooshPlay").onclick = () => run2(async () => {
          if (playing) playing.pause();
          const audio2 = playing = new Audio(mediaURL(whooshFile()));
          audio2.volume = Math.pow(10, Number($("WhooshGain").value) / 20);
          await audio2.play();
        });
        for (const [id, key] of [["Whoosh", "checked"], ["WhooshKind", "value"], ["WhooshGain", "value"]]) {
          const saved = localStorage.getItem(PREFS + "intro." + id);
          if (saved !== null && (id !== "WhooshKind" || KINDS[saved])) $(id)[key] = key === "checked" ? saved === "true" : saved;
          $(id).onchange = () => remember(PREFS + "intro." + id, $(id)[key]);
        }
        const introJob = slot("intro", "Intro", editor, () => ({ width: localStorage.getItem(PREFS + "intro.file") ? 0.5 : 1, blur: Number($("Blur").value), fade: Number($("Fade").value), sound: whooshSound() }));
        for (const key of ["Blur", "Fade"]) {
          const saved = localStorage.getItem(PREFS + "intro." + key + (key === "Fade" ? "Seconds" : ""));
          if (saved !== null) $(key).value = saved;
          $(key).onchange = () => remember(PREFS + "intro." + key + (key === "Fade" ? "Seconds" : ""), $(key).value);
        }
        const fadeText = () => {
          $("FadeText").textContent = Number($("Fade").value).toLocaleString("de-DE") + " s";
        };
        $("Fade").oninput = fadeText;
        fadeText();
        return {
          show() {
            editor.show();
            try {
              const look2 = JSON.stringify(outro.options(settings()));
              if (look2 !== outroLook) {
                outro.preview($("OutroCanvas"), settings());
                outroLook = look2;
              }
            } catch (_) {
            }
            const folder2 = localStorage.getItem("trippy.assets.folder") || studio("08 Deadlock Essentials");
            try {
              const now = folder2 + disk.statSync(path.join(folder2, "catalog.json")).mtimeMs + hiddenEvents();
              if (now === stamp) return;
              items = readAssets(folder2).filter((a) => a.kind === "item");
              archive = readArchive(folder2);
              stamp = now;
              render2();
              matchTab.render();
            } catch (e) {
              items = [];
              stamp = "";
              render2();
              $("Count").textContent = "Item-Katalog nicht lesbar. Pakete im Tab \u201EAssets\u201C pr\xFCfen.";
            }
          }
        };
      }
      module.exports = { init: init2 };
    }
  });

  // src/music-balance.js
  var require_music_balance = __commonJS({
    "src/music-balance.js"(exports, module) {
      var VOICE = -16;
      var STEMS = { Gameplay: "game", Stimme: "mic", "Stream Mix": "mix" };
      var ROLES = { mic: "Mikrofon", game: "Game-Sound", music: "Musik", mix: "Stream Mix", vod: "Twitch-VOD", sfx: "Soundeffekt" };
      var VIDEO = /\.(mp4|mkv|mov|ts|m2ts|flv|webm|avi)$/i;
      function guess(info) {
        const out = {}, at = (i) => info.tracks.find((t) => t.index === i && !t.music), a = at(0), b = at(1), c = at(2);
        for (const t of info.tracks) if (t.music) out[t.index] = "music";
        else if (/(^|[\\/])Like-Abo-Glocke\.wav$/i.test(t.file)) out[t.index] = "sfx";
        if (info.isShort) {
          for (const t of info.tracks) if (STEMS[t.stem]) out[t.index] = STEMS[t.stem];
        } else if (a && b && c && a.file && a.file === b.file && a.file === c.file) {
          out[0] = "game";
          out[1] = "mix";
          out[2] = "mic";
        } else {
          const first = info.tracks.find((t) => !t.music);
          if (first && VIDEO.test(first.file) && !info.tracks.some((t) => t !== first && t.file === first.file)) out[first.index] = "vod";
        }
        return out;
      }
      function ranges(from, to) {
        if (to - from <= 100) return [[from, to]];
        return Array.from({ length: 5 }, (_, i) => {
          const mid = from + (to - from) * (i + 0.5) / 5;
          return [mid - 10, mid + 10];
        });
      }
      function balance(tracks, quieter) {
        const vod = tracks.find((t) => t.role === "vod");
        const target = vod ? { music: vod.lufs - quieter.music, sfx: vod.lufs - quieter.sfx } : { mic: VOICE, game: VOICE - quieter.game, music: VOICE - quieter.music, sfx: VOICE - quieter.sfx };
        const room = (t) => Math.min(-3 - t.peak, 15 - t.db), down = (v) => Math.floor(v * 10 + 1e-6) / 10;
        let shift = 0;
        if (!vod) {
          for (const t of tracks) if (t.role === "mic") shift = Math.min(shift, room(t) - (VOICE - t.lufs));
        }
        return tracks.filter((t) => target[t.role] !== void 0).map((t) => ({ index: t.index, delta: Math.max(-79, down(Math.min(target[t.role] + shift - t.lufs, room(t)))) }));
      }
      module.exports = { ROLES, VOICE, guess, ranges, balance };
    }
  });

  // src/music-tab.js
  var require_music_tab = __commonJS({
    "src/music-tab.js"(exports, module) {
      var remember = require_remember();
      var { nativeRequire, call: call2, disk, path } = require_bridge();
      var { decode, loudness } = require_wav();
      var { ROLES, guess, ranges, balance } = require_music_balance();
      var KEY = "trippy.music.v1";
      var TYPES = ["mp3", "wav", "m4a", "aac", "aif", "aiff"];
      var show = (db2) => (db2 > 0 ? "+" : "") + db2.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " dB";
      function init2(root, status2, run2) {
        const $ = (id) => root.querySelector("#u" + id);
        root.innerHTML = `
    <section class="l-card"><strong>Musik</strong>
      <div id="uFiles"></div>
      <button id="uPick">Musik hinzuf\xFCgen \u2026</button>
      <label class="l-row"><input id="uRepeat" type="checkbox" checked> Wiederholen bis zum Videoende</label>
      <label class="l-row"><input id="uAuto" type="checkbox" checked> Danach Lautst\xE4rke automatisch einstellen</label>
      <label class="l-row">Einblenden am Anfang (s) <input id="uFadeIn" type="number" min="0" max="20" step="0.5" value="1"></label>
      <label class="l-row">Ausblenden am Ende (s) <input id="uFade" type="number" min="0" max="20" step="0.5" value="3"></label>
      <button class="primary" id="uInsert">Musik einf\xFCgen</button>
      <button id="uRemove">Musik entfernen</button></section>
    <section class="l-card"><strong>Mischpult</strong>
      <button id="uLoad">Tonspuren laden</button>
      <div id="uTracks"></div><small id="uHint"></small>
      <label class="l-row" id="uGameRow" hidden>Game leiser als Stimme <input id="uGame" type="range" min="0" max="24" value="8"> <output id="uGameText"></output></label>
      <label class="l-row"><span id="uMusicLabel">Musik leiser als Video</span> <input id="uMusic" type="range" min="4" max="34" value="14"> <output id="uMusicText"></output></label>
      <label class="l-row" id="uSfxRow" hidden><span id="uSfxLabel">Soundeffekt leiser als Video</span> <input id="uSfx" type="range" min="0" max="30" value="14"> <output id="uSfxText"></output></label>
      <button class="primary" id="uBalance">Automatisch einstellen</button>
      <button id="uUndo" disabled>Automatik zur\xFCcknehmen</button>
      <small>Die Automatik misst f\xFCnf Stellen im Video. Premiere ist dabei kurz besch\xE4ftigt. Solo in Premiere vorher ausschalten, sonst stimmt die Messung nicht. Danach kannst du jede Spur oben von Hand nachregeln.</small></section>`;
        let state = { files: [], repeat: true, auto: true, fadeIn: 1, fade: 3, game: 8, music: 14, sfx: 14 };
        try {
          state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) };
        } catch (_) {
        }
        if (!Array.isArray(state.files)) state.files = [];
        const save2 = () => remember(KEY, JSON.stringify(state));
        let info = null, roles = {}, undo = null;
        function files() {
          $("Files").replaceChildren(...state.files.map((file, i) => {
            const row2 = document.createElement("div"), name = document.createElement("span"), drop = document.createElement("button"), up = document.createElement("button");
            row2.className = "u-file";
            name.textContent = i + 1 + ". " + path.basename(file);
            name.title = file;
            drop.textContent = "\u2715";
            drop.title = "Aus der Liste nehmen";
            drop.onclick = () => {
              state.files.splice(i, 1);
              save2();
              files();
            };
            up.textContent = "\u2191";
            up.title = "Fr\xFCher spielen";
            up.disabled = !i;
            up.onclick = () => {
              state.files.splice(i - 1, 0, state.files.splice(i, 1)[0]);
              save2();
              files();
            };
            row2.append(name, up, drop);
            return row2;
          }));
          $("Insert").disabled = !state.files.length;
        }
        $("Repeat").checked = state.repeat;
        $("Auto").checked = state.auto;
        $("Repeat").onchange = () => {
          state.repeat = $("Repeat").checked;
          save2();
        };
        $("Auto").onchange = () => {
          state.auto = $("Auto").checked;
          save2();
        };
        for (const [id, key] of [["FadeIn", "fadeIn"], ["Fade", "fade"]]) {
          $(id).value = state[key];
          $(id).onchange = () => {
            state[key] = Math.min(20, Math.max(0, Number($(id).value) || 0));
            $(id).value = state[key];
            save2();
          };
        }
        for (const [id, key] of [["Game", "game"], ["Music", "music"], ["Sfx", "sfx"]]) {
          const text = () => {
            $(id + "Text").textContent = $(id).value + " dB";
          };
          $(id).value = state[key];
          text();
          $(id).oninput = text;
          $(id).onchange = () => {
            state[key] = Number($(id).value);
            save2();
          };
        }
        $("Pick").onclick = () => run2(async () => {
          const chooser = window.cep && window.cep.fs;
          if (!chooser || typeof chooser.showOpenDialog !== "function") throw Error("Dateiauswahl in dieser CEP-Sitzung nicht verf\xFCgbar.");
          const r = chooser.showOpenDialog(true, false, "Musik w\xE4hlen", "", TYPES);
          if (r.err) throw Error("Dateiauswahl fehlgeschlagen.");
          for (const file of r.data || []) if (TYPES.includes(path.extname(file).slice(1).toLowerCase()) && !state.files.includes(file)) state.files.push(file);
          save2();
          files();
        });
        async function sequence() {
          const seq = await call2("playhead");
          if (!seq.seqId) throw Error("Zuerst eine Sequenz \xF6ffnen.");
          return seq;
        }
        const rolesKey = (seq) => "trippy.music.roles." + seq.seqId;
        async function load(seq) {
          info = { ...await call2("musicInfo", seq.projectId, seq.seqId), projectId: seq.projectId, seqId: seq.seqId };
          let own = {};
          try {
            own = JSON.parse(localStorage.getItem(rolesKey(seq))) || {};
          } catch (_) {
          }
          const found = guess(info);
          for (const i of Object.keys(own)) if (own[i] === "none") own[i] = "";
          else if (own[i] === "" && found[i] === "sfx") delete own[i];
          roles = { ...found, ...own };
          for (const t of info.tracks) if (t.music) roles[t.index] = "music";
          else if (roles[t.index] === "music" && own[t.index] !== "music") delete roles[t.index];
          render2();
        }
        const isVod = () => info.tracks.some((t) => roles[t.index] === "vod");
        function hint() {
          const vod = info.tracks.find((t) => roles[t.index] === "vod"), split = !vod && info.tracks.some((t) => ["mic", "game"].includes(roles[t.index]));
          $("GameRow").hidden = !split;
          $("MusicLabel").textContent = "Musik leiser als " + (split ? "Stimme" : "Video");
          $("SfxRow").hidden = !info.tracks.some((t) => roles[t.index] === "sfx");
          $("SfxLabel").textContent = "Soundeffekt leiser als " + (split ? "Stimme" : "Video");
          const mix = info.tracks.find((t) => roles[t.index] === "mix" && !t.muted);
          $("Hint").textContent = !info.tracks.length ? "In der Sequenz liegt kein Ton." : vod ? "A" + (vod.index + 1) + " ist ein Twitch-VOD: Stimme und Game sind schon gemischt. Die Automatik stellt nur Musik und Soundeffekte ein." : mix ? "A" + (mix.index + 1) + " Stream Mix ist h\xF6rbar. Er enth\xE4lt meist schon Stimme und Game, dann ist beides doppelt. In Premiere stummschalten." : !Object.values(roles).some((r) => r === "mic" || r === "game") ? "W\xE4hle je Spur, was dort liegt: Twitch-VOD, wenn Stimme und Game zusammen sind, sonst Mikrofon und Game-Sound." : "";
        }
        const forget = (index) => {
          if (undo) undo.tracks = index === void 0 ? [] : undo.tracks.filter((t) => t.index !== index);
          if (undo && !undo.tracks.length) undo = null;
          $("Undo").disabled = !undo;
        };
        function render2() {
          $("Tracks").replaceChildren(...info.tracks.map((t) => {
            const row2 = document.createElement("div"), name = document.createElement("b"), role = document.createElement("select"), slider = document.createElement("input"), text = document.createElement("output");
            row2.className = "u-track";
            name.textContent = "A" + (t.index + 1) + (t.muted ? " \xB7 stumm" : "") + (t.locked ? " \xB7 gesperrt" : "");
            name.title = t.name;
            role.append(new Option("Sonstiges", ""), ...Object.entries(ROLES).map(([k, v]) => new Option(v, k)));
            role.value = roles[t.index] || "";
            role.disabled = t.music;
            role.setAttribute("aria-label", "Inhalt von A" + (t.index + 1));
            role.onchange = () => {
              roles[t.index] = role.value;
              remember(rolesKey(info), JSON.stringify(Object.fromEntries(info.tracks.filter((x) => !x.music).map((x) => [x.index, roles[x.index] || "none"]))));
              hint();
            };
            slider.type = "range";
            slider.min = -60;
            slider.max = 15;
            slider.step = 0.5;
            slider.value = t.db;
            slider.disabled = t.locked || t.db <= -200;
            slider.setAttribute("aria-label", "Lautst\xE4rke A" + (t.index + 1));
            const label = (db2) => {
              text.textContent = db2 <= -200 ? "stumm" : show(db2);
              text.title = t.uneven ? "Lautester Clip. Unterschiede zwischen den Clips bleiben erhalten." : "";
            };
            label(t.db);
            slider.oninput = () => label(Number(slider.value));
            slider.onchange = () => run2(async () => {
              const want = Number(slider.value), used = info;
              try {
                await call2("musicLevels", used.projectId, used.seqId, { tracks: [{ index: t.index, delta: want - t.db }] });
              } catch (e) {
                slider.value = t.db;
                label(t.db);
                throw e;
              }
              t.db = want;
              forget(t.index);
              status2("A" + (t.index + 1) + " steht auf " + show(want) + ".");
            });
            row2.append(name, role, slider, text);
            return row2;
          }));
          hint();
        }
        $("Load").onclick = () => run2(async () => {
          await load(await sequence());
          status2(info.tracks.length + " Tonspuren geladen.");
        });
        async function measure(seq, tracks) {
          const folder2 = disk.mkdtempSync(path.join(nativeRequire("os").tmpdir(), "trippy-pegel-"));
          let late = false;
          try {
            const done = await call2("musicMeasure", seq.projectId, seq.seqId, { dir: folder2, tracks: tracks.map((t) => t.index), ranges: tracks.map((t) => ranges(t.from, t.until)) }), out = [];
            for (const t of done.tracks) {
              const found = loudness(t.files.map((f) => decode(disk.readFileSync(f)))), track = tracks.find((x) => x.index === t.index);
              if (found) out.push({ index: t.index, role: roles[t.index], db: track.db, ...found });
            }
            return { list: out, note: done.note };
          } catch (e) {
            late = /nicht rechtzeitig/.test(e.message);
            throw late ? Error(e.message + " Premiere misst eventuell noch: kurz warten und pr\xFCfen, ob wieder die Original-Sequenz offen ist.") : e;
          } finally {
            if (!late) try {
              for (const f of disk.readdirSync(folder2)) disk.unlinkSync(path.join(folder2, f));
              disk.rmdirSync(folder2);
            } catch (_) {
            }
          }
        }
        function effect(t) {
          try {
            const found = loudness([decode(disk.readFileSync(t.file))]);
            return found && { index: t.index, role: "sfx", db: t.db, lufs: found.lufs + t.db, peak: found.peak + t.db };
          } catch (_) {
            return null;
          }
        }
        async function auto(seq, prefix) {
          await load(seq);
          const tracks = info.tracks.filter((t) => (isVod() ? ["vod", "music", "sfx"] : ["mic", "game", "music", "sfx"]).includes(roles[t.index]) && !t.muted && !t.locked && t.db > -200);
          if (!tracks.some((t) => !["music", "sfx"].includes(roles[t.index]))) throw Error(prefix + "W\xE4hle im Mischpult, auf welcher Spur das Twitch-VOD oder Mikrofon und Game-Sound liegen. Die Spur darf nicht stumm oder gesperrt sein. Dann \u201EAutomatisch einstellen\u201C klicken.");
          if (isVod() && !tracks.some((t) => ["music", "sfx"].includes(roles[t.index]))) throw Error(prefix + "Zuerst Musik einf\xFCgen. Beim Twitch-VOD werden nur Musik und Soundeffekte eingestellt.");
          status2(prefix + "Premiere misst die Lautst\xE4rke \u2026");
          const effects = tracks.filter((t) => roles[t.index] === "sfx"), sounds = effects.map(effect).filter(Boolean);
          const measured = await measure(seq, tracks.filter((t) => !effects.includes(t)));
          if (isVod() && measured.list.length && !measured.list.some((m) => m.role === "vod")) throw Error(prefix + "Auf der VOD-Spur ist an den gemessenen Stellen kein Ton zu h\xF6ren.");
          const change = balance([...measured.list, ...sounds], state).filter((c) => Math.abs(c.delta) >= 0.1);
          if (!measured.list.length) throw Error(prefix + "An den gemessenen Stellen ist kein Ton zu h\xF6ren.");
          if (change.length) await call2("musicLevels", seq.projectId, seq.seqId, { tracks: change });
          undo = change.length ? { seqId: seq.seqId, tracks: change.map((c) => ({ index: c.index, delta: -c.delta })) } : null;
          $("Undo").disabled = !undo;
          await load(seq);
          const unknown = effects.filter((t) => !sounds.some((s2) => s2.index === t.index)).map((t) => "A" + (t.index + 1));
          const silent = tracks.filter((t) => !effects.includes(t) && !measured.list.some((m) => m.index === t.index)).map((t) => "A" + (t.index + 1));
          status2(prefix + (change.length ? "Eingestellt: " + change.map((c) => (ROLES[roles[c.index]] || "A" + (c.index + 1)) + " " + show(c.delta)).join(", ") + "." : "Die Lautst\xE4rke passt schon.") + (unknown.length ? " " + unknown.join(", ") + " ist zu kurz oder kein passendes WAV zum Messen, bitte von Hand regeln." : "") + (silent.length ? " Ohne Ton: " + silent.join(", ") + "." : "") + (measured.note ? " " + measured.note : ""));
        }
        $("Balance").onclick = () => run2(async () => auto(await sequence(), ""));
        $("Undo").onclick = () => run2(async () => {
          const seq = await sequence();
          if (!undo || undo.seqId !== seq.seqId) throw Error("Die Automatik lief in einer anderen Sequenz. Diese zuerst \xF6ffnen.");
          await call2("musicLevels", seq.projectId, seq.seqId, { tracks: undo.tracks });
          undo = null;
          $("Undo").disabled = true;
          await load(seq);
          status2("Automatik zur\xFCckgenommen.");
        });
        $("Insert").onclick = () => run2(async () => {
          const gone = state.files.find((f) => !disk.existsSync(f));
          if (gone) throw Error("Musikdatei fehlt: " + gone);
          const seq = await sequence();
          status2("Musik wird eingef\xFCgt \u2026");
          const done = await call2("musicAdd", seq.projectId, seq.seqId, { files: state.files, db: -18, fadeIn: state.fadeIn, fade: state.fade, repeat: state.repeat });
          forget();
          const text = "Musik liegt auf " + done.label + (done.until < done.end - 3 ? ", endet aber vor dem Video" : "") + ". ";
          if (state.auto) await auto(seq, text);
          else {
            await load(seq);
            status2(text.trim());
          }
        });
        $("Remove").onclick = () => run2(async () => {
          const seq = await sequence(), done = await call2("musicRemove", seq.projectId, seq.seqId);
          if (done.removed) forget();
          await load(seq);
          status2(done.removed ? "Musik entfernt." : "In der Sequenz liegt keine Musik aus diesem Tab.");
        });
        files();
      }
      module.exports = { init: init2 };
    }
  });

  // src/assets/deadlock-heroes.json
  var require_deadlock_heroes = __commonJS({
    "src/assets/deadlock-heroes.json"(exports, module) {
      module.exports = {
        stand: "2026-12-15",
        hinweis: "Spielbare Deadlock-Helden. Neue Helden hier erg\xE4nzen; die KI ordnet nur Namen aus dieser Liste zu. Aliase sind andere Schreibweisen, die auf den Namen links abgebildet werden.",
        helden: [
          "Abrams",
          "Apollo",
          "Baba",
          "Bebop",
          "Billy",
          "Calico",
          "Celeste",
          "Deadman Danny",
          "Doorman",
          "Drifter",
          "Dynamo",
          "Graves",
          "Grey Talon",
          "Haze",
          "Holliday",
          "Infernus",
          "Ivy",
          "Kelvin",
          "Lady Geist",
          "Lash",
          "McGinnis",
          "Mina",
          "Mirage",
          "Mo & Krill",
          "Nurse Harrow",
          "Paige",
          "Paradox",
          "Pocket",
          "Rat King",
          "Rem",
          "Seven",
          "Shiv",
          "Silver",
          "Sinclair",
          "Solomon",
          "Venator",
          "Victor",
          "Vindicta",
          "Violet",
          "Viscous",
          "Vyper",
          "Warden",
          "Wraith",
          "Yamato"
        ],
        aliase: {
          "The Doorman": "Doorman",
          "Mo and Krill": "Mo & Krill",
          Geist: "Lady Geist",
          Talon: "Grey Talon",
          Danny: "Deadman Danny",
          Harrow: "Nurse Harrow"
        }
      };
    }
  });

  // src/assets/meme-tags.json
  var require_meme_tags = __commonJS({
    "src/assets/meme-tags.json"(exports, module) {
      module.exports = {
        hinweis: "Tag-Kn\xF6pfe im Meme-Tab. Helden kommen aus deadlock-heroes.json. Eigene Tags legt das Panel selbst an.",
        gruppen: [
          {
            name: "Vorlage",
            tags: [
              "Skeleton wartet",
              "This is fine",
              "Drake",
              "Distracted Boyfriend",
              "Two Buttons",
              "Surprised Pikachu",
              "Stonks",
              "Gigachad",
              "Wojak",
              "Expanding Brain",
              "Change My Mind",
              "Is this a pigeon",
              "Spongebob Mocking",
              "Woman yelling at cat",
              "Hide the Pain Harold",
              "Panik Kalm Panik"
            ]
          },
          {
            name: "Stimmung",
            tags: ["lustig", "w\xFCtend", "Hype", "cringe", "ironisch", "traurig", "triumphierend", "wholesome", "verwirrt", "Rage"]
          },
          {
            name: "Situation",
            tags: ["Clutch", "Fail", "Teamfight", "Gank", "Ult", "Bug", "Patch", "Matchmaking", "Lane", "Boss", "Feeding", "Outplay"]
          }
        ]
      };
    }
  });

  // src/meme-ai.js
  var require_meme_ai = __commonJS({
    "src/meme-ai.js"(exports, module) {
      var heroData = require_deadlock_heroes();
      var tagData = require_meme_tags();
      var vocab = (name) => (tagData.gruppen.find((g) => g.name === name) || { tags: [] }).tags;
      var DEFAULTS = {
        url: "http://127.0.0.1:11434",
        model: "qwen4:35b-a3b",
        keepAlive: "2m",
        batch: 4,
        maxDistance: 10,
        thumbSize: 512
      };
      var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
      function heroes() {
        return heroData.helden.slice();
      }
      var heroIndex = (() => {
        const map = /* @__PURE__ */ new Map();
        for (const name of heroData.helden) map.set(name.toLowerCase(), name);
        for (const [alias, name] of Object.entries(heroData.aliase || {})) map.set(alias.trim().toLowerCase(), name);
        return map;
      })();
      function canonicalHero(name) {
        return heroIndex.get(String(name || "").trim().toLowerCase()) || null;
      }
      function dhash(gray) {
        if (!gray || gray.length !== 72) throw Error("dHash braucht 9\xD78 Helligkeitswerte.");
        let hex = "";
        for (let row2 = 0; row2 < 8; row2++) {
          let byte = 0;
          for (let col = 0; col < 8; col++) {
            byte = byte << 1 | (gray[row2 * 9 + col] < gray[row2 * 9 + col + 1] ? 1 : 0);
          }
          hex += byte.toString(16).padStart(2, "0");
        }
        return hex;
      }
      function popcount(n) {
        n = n - (n >>> 1 & 1431655765);
        n = (n & 858993459) + (n >>> 2 & 858993459);
        return (n + (n >>> 4) & 252645135) * 16843009 >>> 24;
      }
      function hamming(a, b) {
        return popcount((parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) >>> 0) + popcount((parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16)) >>> 0);
      }
      var validHash = (h) => typeof h === "string" && /^[0-9a-f]{16}$/.test(h);
      function similarPairs(entries, maxDistance = DEFAULTS.maxDistance) {
        const list = entries.filter((e) => e && validHash(e.hash));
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
      var pairKey = (a, b) => a < b ? a + "|" + b : b + "|" + a;
      function tagPrompt(list = heroes()) {
        return [
          "Du siehst ein Meme aus der Community des Spiels Deadlock (Valve).",
          "Antworte ausschlie\xDFlich mit JSON in genau dieser Form:",
          '{"template": "", "inhalt": "", "stimmung": "", "helden": [], "tags": []}',
          "template: Name der bekannten Meme-Vorlage (englischer Originalname), sonst leer.",
          "inhalt: kurze Beschreibung auf Deutsch, h\xF6chstens 12 W\xF6rter.",
          "stimmung: ein deutsches Wort (z. B. lustig, w\xFCtend, ironisch, triumphierend).",
          "tags: 3 bis 6 kurze deutsche Stichw\xF6rter zum Inhalt.",
          "Passt eine dieser Vorlagen, schreib sie genau so: " + vocab("Vorlage").join(", ") + ".",
          "Passt eine dieser Stimmungen, nimm sie: " + vocab("Stimmung").join(", ") + ".",
          "Passende Situationen d\xFCrfen als tags erscheinen: " + vocab("Situation").join(", ") + ".",
          "helden: nur Deadlock-Helden, die eindeutig im Bild zu sehen oder im Text genannt sind.",
          "Verwende f\xFCr helden ausschlie\xDFlich Namen aus dieser Liste, genau so geschrieben:",
          list.join(", "),
          "Bist du bei einem Helden unsicher, lass ihn weg. Nichts raten. Ohne erkennbaren Helden bleibt helden leer."
        ].join("\n");
      }
      function judgePrompt() {
        return [
          "Du bekommst zwei Bilder. Vergleiche sie.",
          'Antworte ausschlie\xDFlich mit JSON: {"urteil": "gleich" | "vorlage" | "anders", "grund": ""}',
          "gleich: dasselbe Meme mit demselben Text, nur andere Aufl\xF6sung, Kompression, Dateiformat oder kleiner Rand.",
          "vorlage: dieselbe Meme-Vorlage, aber anderer Text, andere Beschriftung oder andere Details.",
          "anders: verschiedene Bilder.",
          "grund: h\xF6chstens 12 W\xF6rter auf Deutsch."
        ].join("\n");
      }
      function parseJSONLoose(text) {
        if (text && typeof text === "object") return text;
        const raw = String(text || "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
        try {
          return JSON.parse(raw);
        } catch (_) {
        }
        const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
        if (start >= 0 && end > start) {
          try {
            return JSON.parse(raw.slice(start, end + 1));
          } catch (_) {
          }
        }
        return null;
      }
      var cleanWord = (s2) => String(s2 || "").replace(/[,\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
      function cleanTagAnswer(answer) {
        const data = parseJSONLoose(answer);
        if (!data || typeof data !== "object") throw Error("KI-Antwort war kein g\xFCltiges JSON.");
        const list = (v) => Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : [];
        const found = [];
        for (const name of list(data.helden)) {
          const hero = canonicalHero(name);
          if (hero && !found.includes(hero)) found.push(hero);
        }
        const tags = [];
        const seen = /* @__PURE__ */ new Set();
        const add = (value) => {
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
      function mergeTags(existing, fresh) {
        const old = String(existing || "").split(",").map((s2) => s2.trim()).filter(Boolean);
        const seen = new Set(old.map((s2) => s2.toLowerCase()));
        for (const tag of fresh || []) {
          if (!seen.has(tag.toLowerCase())) {
            seen.add(tag.toLowerCase());
            old.push(tag);
          }
        }
        return old.join(", ").slice(0, 240);
      }
      function parseVerdict(answer) {
        const data = parseJSONLoose(answer);
        const raw = String((data == null ? void 0 : data.urteil) || "").toLowerCase();
        const verdict = ["gleich", "vorlage", "anders"].includes(raw) ? raw : "unklar";
        return { verdict, reason: String((data == null ? void 0 : data.grund) || "").replace(/\s+/g, " ").trim().slice(0, 80) };
      }
      function nodeTransport(http) {
        return (method, url, body, timeoutMs) => new Promise((resolve, reject) => {
          const u = new URL(url);
          const req = http.request({
            hostname: u.hostname.replace(/^\[|\]$/g, ""),
            port: u.port || 80,
            path: u.pathname + u.search,
            method,
            headers: body ? { "Content-Type": "application/json" } : {}
          }, (res) => {
            let text = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
              text += chunk;
            });
            res.on("end", () => {
              var _a;
              if (res.statusCode >= 400) {
                const msg = ((_a = parseJSONLoose(text)) == null ? void 0 : _a.error) || "HTTP " + res.statusCode;
                reject(Error("Ollama: " + msg));
              } else resolve(text);
            });
            res.on("error", reject);
          });
          req.setTimeout(timeoutMs, () => req.destroy(Error("Ollama antwortet nicht (Zeit\xFCberschreitung).")));
          req.on("error", reject);
          req.end(body || void 0);
        });
      }
      function createClient(options = {}) {
        const url = String(options.url || DEFAULTS.url).replace(/\/+$/, "");
        const model2 = String(options.model || DEFAULTS.model);
        const keepAlive = options.keepAlive || DEFAULTS.keepAlive;
        let host2;
        try {
          host2 = new URL(url).hostname;
        } catch (_) {
          host2 = "";
        }
        if (!LOCAL_HOSTS.has(host2)) throw Error("Die KI l\xE4uft nur lokal: Ollama-Adresse muss localhost oder 127.0.0.1 sein.");
        const send = options.transport || nodeTransport(options.http);
        return {
          url,
          model: model2,
          keepAlive,
          async status() {
            let list;
            try {
              list = parseJSONLoose(await send("GET", url + "/api/tags", null, options.statusTimeout || 3e3));
            } catch (e) {
              return { ok: false, reason: "Ollama nicht erreichbar (" + url + "). Ollama starten, dann erneut versuchen." };
            }
            const names = Array.isArray(list == null ? void 0 : list.models) ? list.models.map((m) => String((m == null ? void 0 : m.name) || (m == null ? void 0 : m.model) || "")) : [];
            const base = model2.includes(":") ? model2 : model2 + ":latest";
            if (!names.some((n) => n === model2 || n === base))
              return { ok: false, reason: "Modell " + model2 + " fehlt in Ollama (ollama pull " + model2 + ")." };
            return { ok: true };
          },
          async chat(prompt, images) {
            var _a;
            const body = JSON.stringify({
              model: model2,
              stream: false,
              format: "json",
              keep_alive: keepAlive,
              options: { temperature: 0 },
              messages: [{ role: "user", content: prompt, images: images || [] }]
            });
            const data = parseJSONLoose(await send("POST", url + "/api/chat", body, options.chatTimeout || 3e5));
            const content = (_a = data == null ? void 0 : data.message) == null ? void 0 : _a.content;
            if (typeof content !== "string") throw Error("Ollama lieferte keine Antwort.");
            return content;
          }
        };
      }
      var MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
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
          if (!width || !height) throw Error("Bild hat keine Gr\xF6\xDFe: " + file);
          const small = win.document.createElement("canvas");
          small.width = 9;
          small.height = 8;
          const ctx = small.getContext("2d");
          if (!ctx) throw Error("Canvas nicht verf\xFCgbar.");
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
      async function inBatches(list, size, worker, { onProgress, cancelled } = {}) {
        let done = 0;
        for (let start = 0; start < list.length; start += size) {
          if (cancelled == null ? void 0 : cancelled()) return { done, cancelled: true };
          for (const entry of list.slice(start, start + size)) {
            if (cancelled == null ? void 0 : cancelled()) return { done, cancelled: true };
            await worker(entry);
            done++;
          }
          onProgress == null ? void 0 : onProgress(done, list.length);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        return { done, cancelled: false };
      }
      module.exports = {
        DEFAULTS,
        heroes,
        canonicalHero,
        dhash,
        hamming,
        similarPairs,
        pairKey,
        tagPrompt,
        judgePrompt,
        parseJSONLoose,
        cleanTagAnswer,
        mergeTags,
        parseVerdict,
        createClient,
        thumbnail,
        inBatches
      };
    }
  });

  // src/meme-ai-tab.js
  var require_meme_ai_tab = __commonJS({
    "src/meme-ai-tab.js"(exports, module) {
      var { disk, path, nativeRequire, call: call2, mediaURL } = require_bridge();
      var ai = require_meme_ai();
      var KEYS = { on: "trippy.memes.ai.on", url: "trippy.ollama.url", model: "trippy.ollama.model", pairs: "trippy.memes.ai.pairs" };
      var LABEL = { gleich: "KI: gleiches Meme", vorlage: "KI: gleiche Vorlage, anderer Text", anders: "KI: verschieden", unklar: "KI: unklar", ohne: "ohne KI (nur Bildvergleich)" };
      function markup() {
        return `
    <section id="mAi" class="m-ai" aria-label="KI (lokal): Tags und \xE4hnliche Memes">
      <label><input type="checkbox" id="mAiOn"> KI-Funktionen nutzen \xB7 Ollama mit <code id="mAiModel"></code></label>
      <div class="m-toolbar">
        <button id="mAiTag" title="Beschreibt die Memes des aktuellen Filters und erg\xE4nzt Tags (Vorlage, Stimmung, Helden)">KI-Tags erzeugen</button>
        <label title="Sonst werden schon getaggte Memes \xFCbersprungen"><input type="checkbox" id="mAiRetag"> auch bereits getaggte</label>
      </div>
      <div class="m-toolbar">
        <button id="mAiSimilar" title="Findet optisch gleiche Memes (andere Aufl\xF6sung oder anderes Format) und l\xE4sst die KI jedes Paar pr\xFCfen">\xC4hnliche Memes suchen</button>
        <button id="mAiStop" hidden>Abbrechen</button>
      </div>
      <progress id="mAiProgress" max="1" value="0" hidden></progress>
      <small id="mAiState" aria-live="polite"></small>
      <div id="mAiPairs" role="list" aria-label="\xC4hnliche Memes"></div>
      <div class="m-toolbar" id="mAiActions" hidden>
        <button id="mAiRemove">Markierte in den Papierkorb \u2026</button>
        <span id="mAiAsk" hidden><strong id="mAiAskText"></strong> <button id="mAiYes" class="primary">Ja, verschieben</button> <button id="mAiNo">Abbrechen</button></span>
      </div>
      <small>Nur lokal (Ollama, kurzes keep_alive). Es wird nichts automatisch gel\xF6scht. Projektmedien und Favoriten bleiben gesch\xFCtzt; \u201EZur\xFCckholen\u201C holt verschobene Memes zur\xFCck.</small>
    </section>`;
      }
      function bindMemeAI(root, ctx) {
        const find = (id) => root.querySelector("#" + id);
        const { status: status2, run: run2 } = ctx;
        const model2 = () => localStorage.getItem(KEYS.model) || ai.DEFAULTS.model;
        const enabled = () => localStorage.getItem(KEYS.on) !== "0";
        let job = null, pairs = [];
        find("mAiModel").textContent = model2();
        find("mAiOn").checked = enabled();
        const sync = () => {
          const busy2 = !!job, on = find("mAiOn").checked;
          find("mAiTag").disabled = find("mAiSimilar").disabled = busy2 || !on;
          find("mAiRetag").disabled = !on;
          find("mAiStop").hidden = !busy2;
          find("mAiProgress").hidden = !busy2;
          find("mAiRemove").disabled = busy2;
          const suggest2 = find("mAiSuggest");
          if (suggest2) suggest2.disabled = busy2 || !on;
        };
        find("mAiOn").onchange = () => {
          localStorage.setItem(KEYS.on, find("mAiOn").checked ? "1" : "0");
          if (!find("mAiOn").checked) clearPairs();
          sync();
        };
        const state = (text) => {
          find("mAiState").textContent = text;
        };
        const progress = (done, total, label) => {
          const bar = find("mAiProgress");
          bar.max = Math.max(1, total);
          bar.value = done;
          state(label + " " + done + " / " + total);
        };
        function client() {
          return ai.createClient({
            url: localStorage.getItem(KEYS.url) || ai.DEFAULTS.url,
            model: model2(),
            http: nativeRequire("http")
          });
        }
        async function start(label, fn) {
          if (job || !find("mAiOn").checked) return;
          const folder2 = ctx.folder();
          job = { cancelled: false, folder: folder2 };
          sync();
          state(label + " \u2026");
          try {
            await fn(job);
          } catch (e) {
            state(e.message || String(e));
            status2(e.message || String(e), true);
          } finally {
            job = null;
            sync();
          }
        }
        const cancelled = (j) => () => j.cancelled || j.folder !== ctx.folder();
        find("mAiStop").onclick = () => {
          if (job) {
            job.cancelled = true;
            state("Wird nach dem aktuellen Meme abgebrochen \u2026");
          }
        };
        const isImage = (item) => item.type === "Bild" || item.type === "GIF";
        find("mAiTag").onclick = () => start("KI-Tags", async (j) => {
          const retag = find("mAiRetag").checked;
          const todo = ctx.filtered().filter((item) => {
            var _a;
            return isImage(item) && (retag || !((_a = ctx.meta()[item.id]) == null ? void 0 : _a.aiTagged));
          });
          if (!todo.length) {
            state("Keine Memes ohne KI-Tags im aktuellen Filter (Videos werden \xFCbersprungen).");
            return;
          }
          const llm = client();
          const check = await llm.status();
          if (!check.ok) {
            state(check.reason);
            status2(check.reason, true);
            return;
          }
          let tagged = 0, failed = 0;
          const result = await ai.inBatches(todo, ai.DEFAULTS.batch, async (item) => {
            try {
              if (await tagOne(llm, item, j)) tagged++;
            } catch (e) {
              failed++;
              console.warn("KI-Tags", item.name, e);
            }
          }, { cancelled: cancelled(j), onProgress: (done, total) => {
            ctx.save();
            ctx.render();
            progress(done, total, "KI-Tags:");
          } });
          ctx.save();
          ctx.render();
          const text = tagged + " Memes getaggt" + (failed ? " \xB7 " + failed + " fehlgeschlagen" : "") + (result.cancelled ? " \xB7 abgebrochen" : "");
          state(text);
          status2(text);
        });
        async function tagOne(llm, item, j) {
          const thumb = await ai.thumbnail(item.file, { disk });
          const answer = ai.cleanTagAnswer(await llm.chat(ai.tagPrompt(), [thumb.jpeg]));
          if (j.folder !== ctx.folder()) return false;
          const info = ctx.meta()[item.id] || {};
          const current = info.tags !== void 0 ? info.tags : item.tags.join(", ");
          ctx.meta()[item.id] = {
            ...info,
            tags: ai.mergeTags(current, answer.tags),
            aiText: answer.text,
            aiTagged: llm.model,
            dhash: info.dhash || thumb.hash
          };
          return true;
        }
        function suggest(item) {
          if (!item || item.type !== "Bild" && item.type !== "GIF") {
            state("KI-Vorschlag gibt es nur f\xFCr Bilder und GIFs.");
            return Promise.resolve();
          }
          return start("KI-Vorschlag", async (j) => {
            const llm = client();
            const check = await llm.status();
            if (!check.ok) {
              state(check.reason);
              status2(check.reason, true);
              return;
            }
            state("KI-Vorschlag f\xFCr " + item.name + " \u2026");
            if (!await tagOne(llm, item, j)) return;
            ctx.save();
            ctx.render();
            const text = "KI-Vorschlag \xFCbernommen: " + item.name + " \xB7 Tags per Klick anpassen";
            state(text);
            status2(text);
          });
        }
        const verdicts = () => {
          try {
            return JSON.parse(localStorage.getItem(KEYS.pairs) || "{}") || {};
          } catch (_) {
            return {};
          }
        };
        find("mAiSimilar").onclick = () => start("\xC4hnliche Memes", async (j) => {
          clearPairs();
          const images = ctx.items().filter(isImage);
          const byId = new Map(images.map((item) => [item.id, item]));
          const sizes = /* @__PURE__ */ new Map();
          let unreadable = 0;
          const hashed = await ai.inBatches(images, 8, async (item) => {
            var _a, _b;
            const meta = ctx.meta();
            if (/^[0-9a-f]{16}$/.test(((_a = meta[item.id]) == null ? void 0 : _a.dhash) || "") && ((_b = meta[item.id]) == null ? void 0 : _b.size)) {
              sizes.set(item.id, meta[item.id].size);
              return;
            }
            try {
              const thumb = await ai.thumbnail(item.file, { disk, jpeg: false });
              meta[item.id] = { ...meta[item.id], dhash: thumb.hash, size: thumb.width + "\xD7" + thumb.height };
              sizes.set(item.id, meta[item.id].size);
            } catch (e) {
              unreadable++;
            }
          }, { cancelled: cancelled(j), onProgress: (done, total) => progress(done, total, "Bildvergleich:") });
          ctx.save();
          if (hashed.cancelled) {
            state("Abgebrochen.");
            return;
          }
          const found = ai.similarPairs(images.map((item) => {
            var _a;
            return { id: item.id, hash: (_a = ctx.meta()[item.id]) == null ? void 0 : _a.dhash };
          }));
          if (!found.length) {
            state("Keine \xE4hnlichen Memes gefunden (" + images.length + " Bilder verglichen" + (unreadable ? ", " + unreadable + " nicht lesbar" : "") + ").");
            return;
          }
          const llm = client();
          const check = await llm.status();
          const cache = verdicts();
          const prompt = ai.judgePrompt();
          const judged = await ai.inBatches(found, 2, async (pair) => {
            const key = ai.pairKey(pair.a, pair.b);
            if (cache[key]) {
              Object.assign(pair, cache[key]);
              return;
            }
            if (!check.ok) {
              pair.verdict = "ohne";
              return;
            }
            try {
              const [a, b] = await Promise.all([ai.thumbnail(byId.get(pair.a).file, { disk }), ai.thumbnail(byId.get(pair.b).file, { disk })]);
              Object.assign(pair, ai.parseVerdict(await llm.chat(prompt, [a.jpeg, b.jpeg])));
            } catch (e) {
              pair.verdict = "unklar";
              pair.reason = e.message;
            }
            if (pair.verdict !== "unklar") cache[key] = { verdict: pair.verdict, reason: pair.reason || "" };
          }, { cancelled: cancelled(j), onProgress: (done, total) => progress(done, total, "KI pr\xFCft Paare:") });
          localStorage.setItem(KEYS.pairs, JSON.stringify(cache));
          if (j.folder !== ctx.folder()) return;
          for (const pair of found) if (!pair.verdict) pair.verdict = "unklar";
          pairs = found.filter((p) => p.verdict === "gleich" || p.verdict === "unklar" || p.verdict === "ohne");
          const hidden = found.length - pairs.length;
          for (const pair of pairs) {
            pair.left = byId.get(pair.a);
            pair.right = byId.get(pair.b);
            pair.choice = pair.verdict === "gleich" ? defaultRemoval(pair, sizes) : "keep";
          }
          showPairs(sizes);
          const note = !check.ok ? " \xB7 " + check.reason + " Paare nur per Bildvergleich." : "";
          state(pairs.length + " \xE4hnliche Paare zum Pr\xFCfen" + (hidden ? " \xB7 " + hidden + " nur gleiche Vorlage oder verschieden (ausgeblendet)" : "") + note + (judged.cancelled ? " \xB7 KI-Pr\xFCfung abgebrochen" : ""));
        });
        function pixels(size) {
          const [w, h] = String(size || "").split("\xD7").map(Number);
          return (w || 0) * (h || 0);
        }
        function defaultRemoval(pair, sizes) {
          var _a, _b, _c, _d;
          const meta = ctx.meta();
          if (((_a = meta[pair.a]) == null ? void 0 : _a.favorite) && ((_b = meta[pair.b]) == null ? void 0 : _b.favorite)) return "keep";
          if ((_c = meta[pair.a]) == null ? void 0 : _c.favorite) return "b";
          if ((_d = meta[pair.b]) == null ? void 0 : _d.favorite) return "a";
          return pixels(sizes.get(pair.a)) >= pixels(sizes.get(pair.b)) ? "b" : "a";
        }
        function clearPairs() {
          pairs = [];
          find("mAiPairs").replaceChildren();
          find("mAiActions").hidden = true;
          find("mAiAsk").hidden = true;
        }
        function showPairs(sizes) {
          const list = find("mAiPairs");
          list.replaceChildren();
          pairs.forEach((pair, index) => {
            const row2 = document.createElement("div");
            row2.className = "m-ai-pair";
            row2.setAttribute("role", "listitem");
            row2.dataset.a = pair.a;
            row2.dataset.b = pair.b;
            const side = (item, id) => {
              var _a;
              const box = document.createElement("figure");
              const img = document.createElement("img");
              img.src = mediaURL(item.file);
              img.alt = item.name;
              const cap = document.createElement("figcaption");
              cap.textContent = item.name + " \xB7 " + (sizes.get(id) || "?") + (((_a = ctx.meta()[id]) == null ? void 0 : _a.favorite) ? " \xB7 \u2605" : "");
              box.append(img, cap);
              return box;
            };
            const info = document.createElement("small");
            info.textContent = (LABEL[pair.verdict] || LABEL.unklar) + (pair.reason ? " \u2013 " + pair.reason : "") + " \xB7 Abstand " + pair.distance + "/64";
            const select = document.createElement("select");
            select.id = "mAiChoice" + index;
            select.setAttribute("aria-label", "Auswahl f\xFCr Paar " + (index + 1));
            for (const [value, text] of [["keep", "Beide behalten"], ["a", "Links entfernen"], ["b", "Rechts entfernen"]]) select.add(new Option(text, value));
            select.value = pair.choice;
            select.onchange = () => {
              pair.choice = select.value;
              find("mAiAsk").hidden = true;
            };
            row2.append(side(pair.left, pair.a), side(pair.right, pair.b), info, select);
            list.appendChild(row2);
          });
          find("mAiActions").hidden = !pairs.length;
          find("mAiAsk").hidden = true;
        }
        const marked = () => pairs.filter((p) => p.choice === "a" || p.choice === "b");
        find("mAiRemove").onclick = () => {
          const count = new Set(marked().map((p) => p.choice === "a" ? p.a : p.b)).size;
          if (!count) {
            state("Nichts markiert. Bei einem Paar \u201ELinks entfernen\u201C oder \u201ERechts entfernen\u201C w\xE4hlen.");
            return;
          }
          find("mAiAskText").textContent = count + (count === 1 ? " Meme" : " Memes") + " in den Bibliotheks-Papierkorb verschieben?";
          find("mAiAsk").hidden = false;
        };
        find("mAiNo").onclick = () => {
          find("mAiAsk").hidden = true;
        };
        find("mAiYes").onclick = () => run2(async () => {
          var _a;
          find("mAiAsk").hidden = true;
          const base = ctx.folder();
          let used;
          try {
            used = ctx.verifiedMediaPaths(await call2("mediaPaths", true));
          } catch (err) {
            throw Error("Abgebrochen: Projektmedien konnten nicht gepr\xFCft werden (" + (err.message || err) + "). Keine Memes wurden verschoben.");
          }
          if (base !== ctx.folder()) throw Error("Abgebrochen: Bibliotheksordner wurde gewechselt. Keine Memes wurden verschoben.");
          const usedIds = new Set(used.map((f) => path.basename(f).split(".")[0].toLowerCase()));
          const usedPaths = new Set(used.map((f) => ctx.normPath(f)));
          const meta = ctx.meta();
          const removed = /* @__PURE__ */ new Set();
          let moved = 0, kept = 0;
          for (const pair of marked()) {
            const drop = pair.choice === "a" ? pair.left : pair.right;
            const keep = pair.choice === "a" ? pair.right : pair.left;
            if (removed.has(drop.id)) continue;
            if (removed.has(keep.id) || usedIds.has(drop.id) || usedPaths.has(ctx.normPath(drop.file)) || ((_a = meta[drop.id]) == null ? void 0 : _a.favorite)) {
              kept++;
              continue;
            }
            if (!disk.existsSync(drop.file) || !disk.lstatSync(drop.file).isFile()) {
              kept++;
              continue;
            }
            const kind = path.basename(path.dirname(drop.file));
            if (kind !== "Medien" && kind !== "Import") {
              kept++;
              continue;
            }
            const dest = path.join(base, "Papierkorb", kind, path.basename(drop.file));
            if (disk.existsSync(dest)) {
              kept++;
              continue;
            }
            disk.mkdirSync(path.dirname(dest), { recursive: true });
            disk.renameSync(drop.file, dest);
            removed.add(drop.id);
            const from = meta[drop.id] || {}, to = meta[keep.id] || {};
            meta[keep.id] = {
              ...to,
              tags: ai.mergeTags(
                to.tags !== void 0 ? to.tags : keep.tags.join(", "),
                String(from.tags !== void 0 ? from.tags : drop.tags.join(", ")).split(",").map((s2) => s2.trim()).filter(Boolean)
              ),
              favorite: !!(to.favorite || from.favorite),
              ...to.inserted || from.inserted ? { inserted: true } : {}
            };
            moved++;
          }
          ctx.save();
          clearPairs();
          ctx.refresh();
          const text = moved + " Memes im Bibliotheks-Papierkorb" + (kept ? " \xB7 " + kept + " gesch\xFCtzt oder \xFCbersprungen" : "") + ". \u201EZur\xFCckholen\u201C macht das r\xFCckg\xE4ngig.";
          state(text);
          status2(text);
        });
        sync();
        return { clear: clearPairs, busy: () => !!job, suggest };
      }
      module.exports = { markup, bindMemeAI };
    }
  });

  // src/meme-tag-picker.js
  var require_meme_tag_picker = __commonJS({
    "src/meme-tag-picker.js"(exports, module) {
      var heroData = require_deadlock_heroes();
      var tagData = require_meme_tags();
      var CUSTOM_KEY = "trippy.memes.tags.custom";
      var OPEN_KEY = "trippy.memes.tags.open";
      var HERO_PREVIEW = 16;
      function splitTags(text) {
        return String(text || "").split(",").map((s2) => s2.trim()).filter(Boolean);
      }
      function hasTag(text, tag) {
        const lower = tag.toLowerCase();
        return splitTags(text).some((t) => t.toLowerCase() === lower);
      }
      function toggleTag(text, tag) {
        const list = splitTags(text);
        const lower = tag.toLowerCase();
        const rest = list.filter((t) => t.toLowerCase() !== lower);
        if (rest.length === list.length) rest.push(tag);
        return rest.join(", ").slice(0, 240);
      }
      function groups(custom) {
        const known = /* @__PURE__ */ new Set();
        const out = [{ name: "Helden", tags: heroData.helden.slice(), preview: HERO_PREVIEW }];
        for (const g of tagData.gruppen) out.push({ name: g.name, tags: g.tags.slice() });
        for (const g of out) for (const t of g.tags) known.add(t.toLowerCase());
        out.push({ name: "Eigene", tags: custom.filter((t) => !known.has(t.toLowerCase())), preview: 30 });
        return out;
      }
      function sortByUse(tags, usage) {
        return tags.map((tag, index) => {
          var _a;
          return { tag, index, count: ((_a = usage.get(tag.toLowerCase())) == null ? void 0 : _a.count) || 0 };
        }).sort((a, b) => b.count - a.count || a.index - b.index).map((e) => e.tag);
      }
      function markup() {
        return `
      <details id="mTagPicker" class="m-tag-picker" open>
        <summary>Tag-Kn\xF6pfe <small id="mTagCount"></small></summary>
        <div class="m-toolbar">
          <input id="mTagFilter" type="search" placeholder="Tag-Kn\xF6pfe filtern" aria-label="Tag-Kn\xF6pfe filtern">
          <button id="mAiSuggest" type="button" title="L\xE4sst das lokale KI-Modell Tags f\xFCr dieses Meme vorschlagen (dauert etwas)">KI-Vorschlag</button>
        </div>
        <div id="mTagGroups"></div>
        <div class="m-toolbar">
          <input id="mTagNew" maxlength="40" placeholder="Eigener Tag" aria-label="Eigenen Tag hinzuf\xFCgen">
          <button id="mTagAdd" type="button">\uFF0B Tag</button>
        </div>
      </details>`;
      }
      function bindTagPicker(root, ctx) {
        const find = (id) => root.querySelector("#" + id);
        const showAll = /* @__PURE__ */ new Set();
        const custom = () => {
          try {
            const list = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
            return Array.isArray(list) ? list.filter((t) => typeof t === "string" && t.trim()) : [];
          } catch (_) {
            return [];
          }
        };
        const remember = (tag) => {
          const list = custom();
          if (!list.some((t) => t.toLowerCase() === tag.toLowerCase())) {
            list.push(tag);
            localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(-200)));
          }
        };
        function render2() {
          const current = ctx.getTags();
          const usage = ctx.usage();
          const filter = find("mTagFilter").value.trim().toLowerCase();
          const own = [];
          const addOwn = (t) => {
            if (!own.some((o) => o.toLowerCase() === t.toLowerCase())) own.push(t);
          };
          custom().forEach(addOwn);
          for (const entry of usage.values()) addOwn(entry.tag);
          splitTags(current).forEach(addOwn);
          const box = find("mTagGroups");
          const frag = document.createDocumentFragment();
          for (const group of groups(own)) {
            const all = showAll.has(group.name);
            let tags = sortByUse(group.tags, usage);
            if (filter) tags = tags.filter((t) => t.toLowerCase().includes(filter));
            let hidden = 0;
            if (group.preview && !filter && !all && tags.length > group.preview) {
              const head = tags.slice(0, group.preview);
              for (const t of tags.slice(group.preview)) if (hasTag(current, t)) head.push(t);
              hidden = tags.length - head.length;
              tags = head;
            }
            if (!tags.length && !hidden) continue;
            const row2 = document.createElement("div");
            row2.className = "m-tag-group";
            row2.dataset.group = group.name;
            const label = document.createElement("small");
            label.textContent = group.name;
            if (group.preview && !filter && (hidden || all && tags.length > group.preview)) {
              label.className = "m-group-toggle";
              label.setAttribute("role", "button");
              label.tabIndex = 0;
              label.textContent = group.name + (all ? " \u25B4 weniger" : " \u25BE alle");
              label.onclick = () => {
                if (all) showAll.delete(group.name);
                else showAll.add(group.name);
                render2();
              };
            }
            row2.appendChild(label);
            for (const tag of tags) {
              const chip = document.createElement("button");
              chip.type = "button";
              chip.className = "m-chip";
              chip.textContent = tag;
              chip.dataset.tag = tag;
              chip.setAttribute("aria-pressed", String(hasTag(current, tag)));
              chip.onclick = () => {
                ctx.setTags(toggleTag(ctx.getTags(), tag));
                render2();
              };
              row2.appendChild(chip);
            }
            if (group.preview && !filter && (hidden || all && tags.length > group.preview)) {
              const more = document.createElement("button");
              more.type = "button";
              more.className = "m-chip m-chip-more";
              more.textContent = all ? "weniger" : "+" + hidden + " weitere";
              more.onclick = () => {
                if (all) showAll.delete(group.name);
                else showAll.add(group.name);
                render2();
              };
              row2.appendChild(more);
            }
            frag.appendChild(row2);
          }
          box.replaceChildren(frag);
          const count = splitTags(current).length;
          find("mTagCount").textContent = count ? "\xB7 " + count + " gew\xE4hlt" : "";
        }
        const details = find("mTagPicker");
        if (localStorage.getItem(OPEN_KEY) === "0") details.open = false;
        details.addEventListener("toggle", () => localStorage.setItem(OPEN_KEY, details.open ? "1" : "0"));
        find("mTagFilter").oninput = render2;
        const add = () => {
          const tag = find("mTagNew").value.replace(/[,\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
          if (!tag) return;
          remember(tag);
          if (!hasTag(ctx.getTags(), tag)) ctx.setTags(toggleTag(ctx.getTags(), tag));
          find("mTagNew").value = "";
          render2();
        };
        find("mTagAdd").onclick = add;
        find("mTagNew").onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        };
        return { render: render2 };
      }
      module.exports = { markup, bindTagPicker, splitTags, hasTag, toggleTag, sortByUse };
    }
  });

  // src/open-browser.js
  var require_open_browser = __commonJS({
    "src/open-browser.js"(exports, module) {
      var { nativeRequire, disk, path } = require_bridge();
      function findBrave() {
        const env = nativeRequire("process") && nativeRequire("process").env || {};
        return [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).map((dir) => path.join(dir, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")).find((file) => disk.existsSync(file));
      }
      function openUrl(url, onError) {
        const brave = findBrave();
        if (brave) {
          const child2 = nativeRequire("child_process").spawn(brave, [url], { detached: true, stdio: "ignore" });
          if (typeof onError === "function") child2.on("error", (err) => onError(err, "brave"));
          child2.unref();
          return "brave";
        }
        if (typeof window !== "undefined" && window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === "function") {
          window.cep.util.openURLInDefaultBrowser(url);
          return "cep";
        }
        const child = nativeRequire("child_process").spawn("cmd.exe", ["/c", "start", "", url], {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        });
        if (typeof onError === "function") child.on("error", (err) => onError(err, "cmd"));
        child.unref();
        return "cmd";
      }
      module.exports = { findBrave, openUrl };
    }
  });

  // src/discord-channels.json
  var require_discord_channels = __commonJS({
    "src/discord-channels.json"(exports, module) {
      module.exports = {
        "1243977533133820045/1245526502901284935": "Community \xB7 #memes",
        "1243977533133820045/1244976268534091816": "Community \xB7 #general",
        "1231286446472691825/1231286447131328544": "Deadlock \xB7 #deadlock-chat"
      };
    }
  });

  // src/discord.js
  var require_discord = __commonJS({
    "src/discord.js"(exports, module) {
      var { openUrl } = require_open_browser();
      function bindDiscord(root, status2) {
        const selector = root.querySelector("#mChannel");
        const key = "trippy.discord.channel";
        const channels = require_discord_channels();
        for (const [channel, name] of Object.entries(channels)) {
          selector.add(new Option(name, channel));
        }
        const last = localStorage.getItem(key);
        if (channels[last]) selector.value = last;
        selector.onchange = () => localStorage.setItem(key, selector.value);
        const button = root.querySelector("#mDiscord");
        button.onclick = () => {
          const channel = selector.value;
          if (!Object.prototype.hasOwnProperty.call(channels, channel)) return;
          const url = "https://discord.com/channels/" + channel + "#trippy-export";
          button.disabled = true;
          const via = openUrl(
            url,
            (err, kind) => status2((kind === "brave" ? "Brave" : "Browser") + " konnte nicht starten: " + err.message, true)
          );
          if (via === "brave") {
            status2(channels[channel] + " \xB7 Export in Brave best\xE4tigen. Falls das Fenster fehlt, den TRIPPY Exporter \xFCber das Erweiterungsmen\xFC \xF6ffnen (Bereich Discord).");
          } else {
            status2(channels[channel] + " \xB7 Discord im Browser ge\xF6ffnet. Dort den TRIPPY Exporter \xFCber das Erweiterungs-Icon \xF6ffnen (Bereich Discord).");
          }
          setTimeout(() => {
            button.disabled = false;
          }, 2e3);
        };
      }
      module.exports = { bindDiscord };
    }
  });

  // src/meme-grid.js
  var require_meme_grid = __commonJS({
    "src/meme-grid.js"(exports, module) {
      module.exports = function createGallery(grid, makeCard) {
        const view = grid.ownerDocument.defaultView;
        const pitch = 132, gap = 7;
        const cards = /* @__PURE__ */ new Map();
        let items = [], columns = 0, pending = false;
        function remove(index, card) {
          const video = card.querySelector("video");
          if (video) {
            video.onerror = null;
            video.pause();
            video.removeAttribute("src");
            video.load();
          }
          card.remove();
          cards.delete(index);
        }
        function draw(focusId) {
          const anchor = Math.floor(grid.scrollTop / pitch) * columns;
          const previous = columns;
          const width = grid.clientWidth;
          if (!width && columns && cards.size && !focusId) return;
          columns = Math.max(1, Math.floor(((width || 405) + gap) / (96 + gap)));
          const height = Math.max(0, Math.ceil(items.length / columns) * pitch - gap);
          grid.style.setProperty("--media-height", height + "px");
          const focus = focusId ? items.findIndex((item) => item.id === focusId) : -1;
          if (focus >= 0 || previous && columns !== previous)
            grid.scrollTop = Math.floor((focus >= 0 ? focus : anchor) / columns) * pitch;
          const top = grid.scrollTop;
          const first = Math.max(0, Math.floor(top / pitch) - 2) * columns;
          const end = Math.min(items.length, (Math.ceil((top + (grid.clientHeight || 400)) / pitch) + 2) * columns);
          for (const [i, card] of cards) {
            if (i < first || i >= end) remove(i, card);
            else if (Math.floor(i / columns) * pitch + pitch <= top || Math.floor(i / columns) * pitch >= top + grid.clientHeight) {
              const video = card.querySelector("video");
              if (video && !video.paused) video.pause();
            }
          }
          let next = null;
          for (let i = end - 1; i >= first; i--) {
            let card = cards.get(i);
            if (!card) {
              card = makeCard(items[i]);
              cards.set(i, card);
              grid.insertBefore(card, next);
            } else if (columns === previous) {
              next = card;
              continue;
            }
            card.style.top = Math.floor(i / columns) * pitch + "px";
            card.style.left = "calc((100% + 7px) * " + i % columns / columns + ")";
            card.style.width = "calc((100% + 7px) / " + columns + " - 7px)";
            card.style.height = pitch - gap + "px";
            next = card;
          }
        }
        function schedule() {
          if (pending) return;
          pending = true;
          const run2 = () => {
            pending = false;
            draw();
          };
          if (view.requestAnimationFrame) view.requestAnimationFrame(run2);
          else view.setTimeout(run2, 0);
        }
        grid.addEventListener("scroll", schedule, { passive: true });
        if (view.ResizeObserver) new view.ResizeObserver(schedule).observe(grid);
        else view.addEventListener("resize", schedule);
        return {
          draw,
          reset() {
            grid.scrollTop = 0;
          },
          update(list, focusId) {
            for (const [i, card] of cards) remove(i, card);
            items = list;
            draw(focusId);
          }
        };
      };
    }
  });

  // src/lib-import.js
  var require_lib_import = __commonJS({
    "src/lib-import.js"(exports, module) {
      var { disk, path, nativeRequire } = require_bridge();
      function isImportRunning(folder2) {
        try {
          const data = JSON.parse(disk.readFileSync(path.join(folder2, "Status.json"), "utf8"));
          return !!(data.watching && Date.now() - Date.parse(data.time) < 6e4);
        } catch (_) {
          return false;
        }
      }
      function startLibImport({ folder: folder2, loud, status: status2, startedMsg }) {
        if (!loud && isImportRunning(folder2)) return false;
        const script = path.join(folder2, "import.cjs");
        if (!disk.existsSync(script)) {
          if (loud) throw Error("import.cjs fehlt im Bibliotheksordner.");
          return false;
        }
        const child = nativeRequire("child_process").spawn("node", [script, "--watch", "--duration", "90"], {
          cwd: folder2,
          detached: true,
          stdio: "ignore",
          windowsHide: true
        });
        child.on("error", () => status2("Node.js nicht gefunden. Start.cmd im Bibliotheksordner ausf\xFChren.", true));
        child.unref();
        if (loud && startedMsg) status2(startedMsg);
        return true;
      }
      module.exports = { isImportRunning, startLibImport };
    }
  });

  // src/memes.js
  var require_memes = __commonJS({
    "src/memes.js"(exports, module) {
      var { disk, path, nativeRequire, call: call2, mediaURL } = require_bridge();
      var { bindScale } = require_overlay_scale();
      var memeAI = require_meme_ai_tab();
      var tagPicker = require_meme_tag_picker();
      function init2(root, status2, run2) {
        const find = (id) => root.querySelector("#" + id);
        root.innerHTML = `
    <div class="m-toolbar" id="mFirst">
      <button id="mImport" class="importAction">Datei ausw\xE4hlen</button>
      <button id="mReload">\u21BB Aktualisieren</button>
      <button id="mStartImport" title="Importdienst f\xFCr 90 Sekunden starten (beendet sich automatisch)">\u25B6 Import (90 s)</button>
      <small>Discord-Export (chat.json) oder Medien</small>
      <input id="mFiles" type="file" multiple hidden accept=".json,.jpg,.jpeg,.png,.gif,.webp,.mov,.mp4,.webm">
    </div>
    <div class="m-toolbar">
      <input id="mSearch" type="search" placeholder="Name, Hero oder Tag suchen" aria-label="Memes suchen">
    </div>
    <div class="m-toolbar">
      <select id="mType" aria-label="Medientyp"><option value="">Alle Medien</option><option>Bild</option><option>GIF</option><option>Video</option></select>
      <select id="mSource" aria-label="Quelle"></select>
      <button id="mFav" aria-pressed="false" title="Nur Favoriten" aria-label="Nur Favoriten">\u2606</button>
      <button id="mFolder" title="Bibliotheksordner w\xE4hlen">Ordner\u2026</button>
    </div>
    <div class="m-toolbar" id="mDiscordBar">
      <select id="mChannel" aria-label="Discord-Kanal"></select>
      <button id="mDiscord">Discord &amp; Exporter \xF6ffnen</button>
    </div>
    <div id="mQuick" role="group" aria-label="Memes nach Kanal filtern"></div>
    <small id="mSync" aria-live="polite"></small>
    <div id="mGrid"></div>
    <div id="mEmpty"><strong>Dein erstes Meme</strong><p>Dateien hierher ziehen oder ein Bild mit Strg+V einf\xFCgen.</p><button id="mChoose">Dateien ausw\xE4hlen</button></div>
    <div class="m-toolbar" id="mPages"><small id="mCount"></small></div>
    <section id="mOptions" hidden>
      <div class="m-toolbar"><strong id="mName"></strong><button id="mPreviewBtn" type="button" title="Gro\xDFe Vorschau \xF6ffnen">\u{1F50D} Vorschau</button><button id="mStar" aria-label="Favorit"></button></div>
      <label>Tags<input id="mTags" maxlength="240" placeholder="z. B. Lash, Clutch"></label>
      ${tagPicker.markup()}
      <div class="m-dur-row">
        <label for="mDuration">Dauer (s)</label>
        <input type="number" id="mDuration" min="0.1" max="60" step="0.1" value="2">
        <input type="range" id="mDurationRange" min="0.1" max="15" step="0.1" value="2" aria-label="Meme-Dauer in Sekunden">
      </div>
      <label>Position<select id="mPosition"><option value="0.5">Mitte</option><option value="0.25">Oben</option><option value="0.75">Unten</option></select></label>
      <label><input type="checkbox" id="mNextGap"> Bei belegter V11 n\xE4chste freie L\xFCcke nutzen</label>
    </section>
    <section id="mLive" hidden></section>
    <div class="m-toolbar"><button id="mDedupe">Doppelte Memes entfernen</button><button id="mClean">Ungenutzte Memes aufr\xE4umen</button><button id="mRestore">Zur\xFCckholen</button></div>
    <small>Doppelte Memes gehen direkt in den Windows-Papierkorb (Projektmedien bleiben gesch\xFCtzt). Ungenutzte Memes landen im Bibliotheks-Papierkorb und lassen sich zur\xFCckholen.</small>
    ${memeAI.markup()}
    <small id="mPath"></small>
    <button class="primary tab-action" id="mInsert" hidden>Am Abspielkopf auf V11 einf\xFCgen</button>`;
        require_discord().bindDiscord(root, status2);
        const prefs = "trippy.memes.v1";
        let folder2, items = [], selected, timer, stamp, favorites = false;
        let meta = {};
        const gallery = require_meme_grid()(find("mGrid"), makeCard);
        const types = { png: "Bild", jpg: "Bild", jpeg: "Bild", webp: "Bild", gif: "GIF", mp4: "Video", mov: "Video", webm: "Video" };
        const { readMirror, writeMirror } = require_store();
        const save2 = () => writeMirror(prefs, "Memes-Metadaten.json", JSON.stringify(meta));
        const guard = (fn) => {
          try {
            fn();
          } catch (e) {
            status2(e.message, true);
          }
        };
        const channels = require_discord_channels();
        const sources = Object.values(channels).map((name) => name.replace(" \xB7 #", " - "));
        for (const [index, label] of ["Alle", "#memes", "#general", "#deadlock-chat"].entries()) {
          const button = document.createElement("button");
          button.textContent = label;
          button.title = index ? Object.values(channels)[index - 1] + " \xB7 filtern und f\xFCr Export ausw\xE4hlen" : "Alle Quellen";
          button.dataset.source = sources[index - 1] || "";
          button.onclick = () => {
            if (index) {
              find("mChannel").selectedIndex = index - 1;
              find("mChannel").onchange();
            }
            find("mSource").value = button.dataset.source;
            gallery.reset();
            render2();
          };
          find("mQuick").appendChild(button);
        }
        const liveScale = bindScale(root, "m", "memeScale", "V11", status2, { durationMethod: "memeDuration" });
        const durNum = find("mDuration"), durRange = find("mDurationRange");
        durRange.oninput = () => {
          durNum.value = durRange.value;
        };
        durNum.oninput = () => {
          const v = Number(String(durNum.value).replace(",", "."));
          if (v >= 0.1 && v <= 60) durRange.value = String(Math.min(15, v));
        };
        let modal = document.getElementById("mPreviewModal");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "mPreviewModal";
          modal.className = "m-preview-modal";
          modal.hidden = true;
          modal.setAttribute("role", "dialog");
          modal.setAttribute("aria-modal", "true");
          modal.setAttribute("aria-label", "Meme-Vorschau");
          modal.innerHTML = `
      <div class="m-preview-dialog">
        <div class="m-preview-head">
          <strong id="mPreviewTitle"></strong>
          <button type="button" id="mPreviewClose" aria-label="Vorschau schlie\xDFen">\u2715 Schlie\xDFen</button>
        </div>
        <div id="mPreviewStage" class="m-preview-stage"></div>
        <small id="mPreviewMeta"></small>
      </div>`;
          document.body.appendChild(modal);
        }
        function closePreview() {
          const vid = modal.querySelector("video");
          if (vid) try {
            vid.pause();
          } catch (_) {
          }
          modal.hidden = true;
        }
        function openPreview(item) {
          var _a, _b, _c, _d;
          if (!item || !disk.existsSync(item.file)) return;
          const stage = modal.querySelector("#mPreviewStage");
          stage.replaceChildren();
          const isVideo = item.type === "Video";
          const media = document.createElement(isVideo ? "video" : "img");
          media.src = mediaURL(item.file);
          if (isVideo) {
            media.controls = true;
            media.loop = true;
            media.autoplay = true;
            media.muted = true;
            (_a = media.play) == null ? void 0 : _a.call(media).catch(() => {
            });
          } else {
            media.alt = item.name;
          }
          stage.appendChild(media);
          modal.querySelector("#mPreviewTitle").textContent = item.name;
          const tagText = (_c = (_b = meta[item.id]) == null ? void 0 : _b.tags) != null ? _c : item.tags.join(", ");
          modal.querySelector("#mPreviewMeta").textContent = [item.type, item.sources.join(", "), tagText, (_d = meta[item.id]) == null ? void 0 : _d.aiText].filter(Boolean).join(" \xB7 ");
          modal.hidden = false;
        }
        modal.querySelector("#mPreviewClose").onclick = closePreview;
        modal.onclick = (e) => {
          if (e.target === modal) closePreview();
        };
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape" && !modal.hidden) {
            e.preventDefault();
            closePreview();
          }
        });
        find("mPreviewBtn").onclick = () => {
          if (selected) openPreview(selected);
        };
        function refresh2(force = false, focusId) {
          var _a, _b;
          const file = path.join(folder2, "Katalog.json");
          const updated = disk.existsSync(file) ? disk.statSync(file).mtimeMs : 0;
          const state = path.join(folder2, "Status.json");
          let sync = "";
          if (disk.existsSync(state)) {
            try {
              const data = JSON.parse(disk.readFileSync(state, "utf8"));
              if (!data.watching || Date.now() - Date.parse(data.time) > 6e5) sync = "Import ruht \xB7 \u201E\u25B6 Import (90 s)\u201C oder \u201EAktualisieren\u201C dr\xFCcken";
              else if ((_a = data.errors) == null ? void 0 : _a.length) sync = "Import unvollst\xE4ndig \xB7 Status.json pr\xFCfen, ggf. neu exportieren";
              else sync = data.pending ? "Anh\xE4nge werden geladen \u2026" : "Import aktiv (endet automatisch)";
            } catch (_) {
              sync = "Importstatus wird aktualisiert \u2026";
            }
          }
          find("mSync").textContent = sync;
          if (!force && updated === stamp) return;
          let records = [];
          if (updated) {
            try {
              records = JSON.parse(disk.readFileSync(file, "utf8"));
            } catch (_) {
              throw Error("Meme-Katalog (Katalog.json) ist besch\xE4digt.");
            }
            if (!Array.isArray(records)) throw Error("Meme-Katalog (Katalog.json) hat ein ung\xFCltiges Format.");
          }
          const mediaDir = path.join(folder2, "Medien");
          const mediaFiles = disk.existsSync(mediaDir) ? new Set(disk.readdirSync(mediaDir).map((name) => name.toLowerCase())) : /* @__PURE__ */ new Set();
          const unique = /* @__PURE__ */ new Map();
          for (const row2 of records) {
            if (!row2 || typeof row2 !== "object" || typeof row2.file !== "string") continue;
            if (!/^[a-f0-9]{64}$/.test(row2.sha256) || !row2.file.startsWith("Medien/" + row2.sha256 + ".")) continue;
            const ext = row2.file.split(".").pop().toLowerCase();
            if (!types[ext] || row2.file !== "Medien/" + row2.sha256 + "." + ext) continue;
            if (!mediaFiles.has((row2.sha256 + "." + ext).toLowerCase())) continue;
            const rowSources = Array.isArray(row2.sources) ? row2.sources.map((s2) => s2 && typeof s2.channel === "string" ? s2.channel : "").filter(Boolean) : [];
            const rowTags = Array.isArray(row2.tags) ? row2.tags.filter((t) => typeof t === "string") : [];
            const rowName = String(row2.name || row2.sha256);
            unique.set(row2.sha256, {
              id: row2.sha256,
              name: rowName,
              type: types[ext],
              file: path.join(folder2, row2.file),
              sources: rowSources,
              tags: rowTags,
              _baseSearch: [rowName, ...rowSources].join(" ").toLowerCase(),
              _defaultTags: rowTags.join(" ").toLowerCase()
            });
          }
          const manual = path.join(folder2, "Import");
          if (disk.existsSync(manual)) {
            for (const name of disk.readdirSync(manual)) {
              const match = /^([a-f0-9]{64})\.(\w+)$/.exec(name);
              if (!match || !types[match[2]] || unique.has(match[1])) continue;
              const id = match[1];
              const displayName = ((_b = meta[id]) == null ? void 0 : _b.name) || name;
              unique.set(id, {
                id,
                name: displayName,
                file: path.join(manual, name),
                type: types[match[2]],
                sources: ["Panel"],
                tags: [],
                _baseSearch: (displayName + " panel").toLowerCase(),
                _defaultTags: ""
              });
            }
          }
          items = Array.from(unique.values()).reverse();
          const source = find("mSource");
          const previous = source.value;
          source.innerHTML = '<option value="">Alle Quellen</option>';
          for (const channel of /* @__PURE__ */ new Set([...sources, ...items.flatMap((item) => item.sources)])) source.add(new Option(channel, channel));
          source.value = previous;
          if (source.selectedIndex < 0) source.selectedIndex = 0;
          find("mPath").textContent = folder2;
          stamp = updated;
          if (focusId) {
            const index = items.findIndex((item) => item.id === focusId);
            selected = items[index];
          }
          render2(focusId);
        }
        function filteredItems() {
          const query = find("mSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
          const type = find("mType").value;
          const source = find("mSource").value;
          return items.filter((item) => {
            const info = meta[item.id] || {};
            if (type && item.type !== type || source && !item.sources.includes(source) || favorites && !info.favorite) return false;
            if (!query.length) return true;
            const tags = info.tags !== void 0 ? String(info.tags).toLowerCase() : item._defaultTags;
            const text = item._baseSearch + " " + tags + (info.aiText ? " " + String(info.aiText).toLowerCase() : "");
            return query.every((word) => text.includes(word));
          });
        }
        function render2(focusId) {
          const source = find("mSource").value;
          for (const button of find("mQuick").children)
            button.setAttribute("aria-pressed", String(source === button.dataset.source));
          const toggle = find("mFilterToggle");
          if (toggle) {
            const active = !!(source || favorites || find("mType").value || find("mSearch").value.trim());
            toggle.classList.toggle("active", active);
            toggle.textContent = active ? "Filter aktiv" : "Suche & Filter";
          }
          const filtered = filteredItems();
          find("mEmpty").hidden = !!filtered.length;
          find("mEmpty").querySelector("strong").textContent = items.length ? "Keine Treffer" : "Dein erstes Meme";
          find("mEmpty").querySelector("p").textContent = items.length ? "Suche oder Filter \xE4ndern." : "Dateien hierher ziehen oder ein Bild mit Strg+V einf\xFCgen.";
          find("mChoose").hidden = !!items.length;
          find("mPages").hidden = !filtered.length;
          find("mCount").textContent = filtered.length + " Medien";
          gallery.update(filtered, focusId);
          choose(filtered.find((item) => item.id === (selected == null ? void 0 : selected.id)));
        }
        function makeCard(item) {
          var _a;
          const card = document.createElement("button");
          card.title = item.name + " \xB7 " + item.sources.join(", ");
          const video = item.type === "Video";
          const preview2 = document.createElement(video ? "video" : "img");
          if (video) {
            preview2.muted = true;
            preview2.loop = true;
            preview2.preload = "metadata";
            card.onmouseenter = () => preview2.play().catch(() => {
            });
            card.onmouseleave = () => preview2.pause();
          }
          preview2.onerror = () => {
            preview2.replaceWith(document.createTextNode("Vorschau fehlt"));
          };
          preview2.src = mediaURL(item.file);
          const caption = document.createElement("span");
          caption.textContent = (((_a = meta[item.id]) == null ? void 0 : _a.favorite) ? "\u2605 " : "") + item.name;
          const zoomBtn = document.createElement("span");
          zoomBtn.className = "m-zoom-badge";
          zoomBtn.textContent = "\u{1F50D}";
          zoomBtn.title = "Gro\xDFe Vorschau";
          zoomBtn.onclick = (e) => {
            e.stopPropagation();
            choose(item);
            openPreview(item);
          };
          card.append(preview2, caption, zoomBtn);
          card.onclick = () => choose(item);
          card.ondblclick = () => {
            choose(item);
            openPreview(item);
          };
          card.dataset.id = item.id;
          card.setAttribute("aria-pressed", String(item.id === (selected == null ? void 0 : selected.id)));
          return card;
        }
        function choose(item) {
          var _a, _b, _c;
          selected = item;
          find("mOptions").hidden = !item;
          find("mInsert").hidden = !item;
          if (!item) return;
          for (const card of find("mGrid").children) card.setAttribute("aria-pressed", String(card.dataset.id === item.id));
          find("mName").textContent = item.name;
          find("mStar").textContent = ((_a = meta[item.id]) == null ? void 0 : _a.favorite) ? "\u2605 Favorit" : "\u2606 Favorit";
          find("mTags").value = (_c = (_b = meta[item.id]) == null ? void 0 : _b.tags) != null ? _c : item.tags.join(", ");
          picker.render();
        }
        async function importFiles(files) {
          const dir = path.join(folder2, "Import");
          disk.mkdirSync(dir, { recursive: true });
          let count = 0, duplicates = 0, skipped = 0, focusId, lists = 0;
          const known = new Set(items.map((item) => item.id));
          for (const file of files) {
            const ext = file.name.split(".").pop().toLowerCase();
            if (ext === "json") {
              const script = path.join(folder2, "import.cjs");
              if (!disk.existsSync(script)) throw Error("Meme-Importdienst fehlt im Bibliotheksordner.");
              if (!file.size || file.size > 50 * 1024 * 1024) throw Error("Discord-Export ist leer oder gr\xF6\xDFer als 50 MB.");
              const text = await file.text();
              let data;
              try {
                data = JSON.parse(text);
              } catch {
                throw Error("Ung\xFCltige JSON-Datei.");
              }
              const channel = String((data == null ? void 0 : data.url) || "").replace(/^https:\/\/discord\.com\/channels\//, "");
              if (!String(data == null ? void 0 : data.url).startsWith("https://discord.com/channels/") || !Object.prototype.hasOwnProperty.call(channels, channel) || !Array.isArray(data.messages))
                throw Error("Bitte chat.json aus einem unterst\xFCtzten Discord-Kanal w\xE4hlen.");
              const hash2 = nativeRequire("crypto").createHash("sha256").update(text).digest("hex");
              const inbox = path.join(folder2, "Eingang", "Export-" + hash2);
              disk.mkdirSync(inbox, { recursive: true });
              const target = path.join(inbox, "chat.json");
              if (!disk.existsSync(target)) disk.writeFileSync(target, text, { flag: "wx" });
              lists++;
              continue;
            }
            if (!Object.hasOwnProperty.call(types, ext) || !file.size) {
              skipped++;
              continue;
            }
            const hash = nativeRequire("crypto").createHash("sha256");
            const Buffer2 = nativeRequire("buffer").Buffer;
            const temp = path.join(dir, nativeRequire("crypto").randomBytes(12).toString("hex") + ".part");
            try {
              for (let offset = 0; offset < file.size; offset += 1048576) {
                const chunk = await new Promise((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(Buffer2.from(new Uint8Array(reader.result)));
                  reader.onerror = () => reject(Error("Datei nicht lesbar: " + file.name));
                  reader.readAsArrayBuffer(file.slice(offset, offset + 1048576));
                });
                hash.update(chunk);
                disk.appendFileSync(temp, chunk);
              }
              const id = hash.digest("hex");
              if (known.has(id)) {
                duplicates++;
                focusId = id;
                continue;
              }
              disk.renameSync(temp, path.join(dir, id + "." + ext));
              known.add(id);
              meta[id] = { ...meta[id], name: file.name };
              save2();
              focusId = id;
              count++;
            } finally {
              if (disk.existsSync(temp)) disk.unlinkSync(temp);
            }
          }
          gallery.reset();
          favorites = false;
          find("mFav").setAttribute("aria-pressed", "false");
          find("mSearch").value = find("mType").value = find("mSource").value = "";
          refresh2(true, focusId);
          if (lists) {
            try {
              startImport(false);
            } catch (_) {
            }
            status2(lists + " Discord-Exporte im Eingang \xB7 Import l\xE4uft automatisch (90 s) und aktualisiert den Katalog.");
          } else status2(count + " importiert \xB7 " + duplicates + " Duplikate \xB7 " + skipped + " \xFCbersprungen");
        }
        const { startLibImport } = require_lib_import();
        const { pickFolder } = require_folder_picker();
        function startImport(loud) {
          return startLibImport({
            folder: folder2,
            loud,
            status: status2,
            startedMsg: "Meme-Import gestartet (90 s, beendet sich automatisch). Neue Exporte aus Downloads\\DiscordExport und Eingang werden geladen."
          });
        }
        function receive(files) {
          const list = Array.from(files);
          if (list.length) run2(async () => {
            try {
              await importFiles(list);
            } catch (error) {
              refresh2(true);
              throw error;
            }
          });
        }
        find("mChoose").onclick = find("mImport").onclick = () => find("mFiles").click();
        find("mStartImport").onclick = () => guard(() => startImport(true));
        find("mReload").onclick = () => guard(() => {
          const started = startImport(false);
          refresh2(true);
          status2("Meme-Bibliothek aktualisiert \xB7 " + items.length + " Medien" + (started ? " \xB7 Import l\xE4uft 90 s" : ""));
        });
        find("mFiles").onchange = (e) => {
          receive(e.target.files);
          e.target.value = "";
        };
        root.ondragover = (e) => e.preventDefault();
        root.ondrop = (e) => {
          e.preventDefault();
          receive(e.dataTransfer.files);
        };
        document.addEventListener("paste", (e) => {
          var _a;
          if (root.hidden || !((_a = e.clipboardData) == null ? void 0 : _a.files.length)) return;
          e.preventDefault();
          receive(e.clipboardData.files);
        });
        find("mFolder").onclick = () => guard(() => {
          const picked = pickFolder("Meme-Bibliothek w\xE4hlen", folder2);
          if (picked) {
            folder2 = picked;
            aiTab.clear();
            localStorage.setItem("trippy.memeFolder", folder2);
            refresh2(true);
          }
        });
        for (const id of ["mSearch", "mType", "mSource"]) find(id).oninput = () => {
          gallery.reset();
          render2();
        };
        find("mFav").onclick = () => {
          favorites = !favorites;
          find("mFav").setAttribute("aria-pressed", String(favorites));
          gallery.reset();
          render2();
        };
        find("mStar").onclick = () => guard(() => {
          const info = meta[selected.id] || {};
          meta[selected.id] = { ...info, favorite: !info.favorite };
          save2();
          render2();
        });
        find("mTags").oninput = (e) => guard(() => {
          meta[selected.id] = { ...meta[selected.id], tags: e.target.value };
          save2();
          picker.render();
        });
        const tagsOf = (item) => {
          var _a;
          return ((_a = meta[item.id]) == null ? void 0 : _a.tags) !== void 0 ? String(meta[item.id].tags) : item.tags.join(", ");
        };
        const picker = tagPicker.bindTagPicker(root, {
          getTags: () => selected ? tagsOf(selected) : "",
          setTags: (text) => guard(() => {
            if (!selected) return;
            meta[selected.id] = { ...meta[selected.id], tags: text };
            save2();
            find("mTags").value = text;
          }),
          usage: () => {
            const map = /* @__PURE__ */ new Map();
            for (const item of items) for (const tag of tagPicker.splitTags(tagsOf(item))) {
              const key = tag.toLowerCase();
              const entry = map.get(key) || { tag, count: 0 };
              entry.count++;
              map.set(key, entry);
            }
            return map;
          }
        });
        find("mAiSuggest").onclick = () => {
          const item = selected;
          if (item) aiTab.suggest(item).then(() => {
            if ((selected == null ? void 0 : selected.id) === item.id) choose(item);
          });
        };
        find("mInsert").onclick = () => run2(async () => {
          var _a;
          const item = selected;
          if (!item || !disk.existsSync(item.file)) throw Error("Mediendatei fehlt. Bitte erneut importieren.");
          await liveScale.flush();
          const duration = Number(find("mDuration").value);
          if (!(duration >= 0.1 && duration <= 60))
            throw Error("Dauer 0,1\u201360 s w\xE4hlen.");
          const info = await call2("playhead");
          if (!info.isShort) throw Error("Zuerst eine SHORT_-Sequenz \xF6ffnen.");
          const placed = await call2("meme", info.projectId, info.seqId, {
            file: item.file,
            scale: 100,
            duration,
            y: Number(find("mPosition").value),
            at: info.playhead,
            ...find("mNextGap").checked ? { nextGap: true } : {}
          });
          meta[item.id] = { ...meta[item.id], inserted: true };
          save2();
          liveScale.attach(info, placed, item.name, duration);
          status2(item.name + " auf V11 eingef\xFCgt \xB7 " + ((_a = placed.start) != null ? _a : info.playhead).toFixed(2) + " s");
        });
        function normPath(p) {
          return path.resolve(String(p)).replace(/\//g, "\\").toLowerCase();
        }
        function canonicalPath(p) {
          const full = path.resolve(String(p));
          if (typeof disk.realpathSync === "function") {
            try {
              const real = disk.realpathSync.native ? disk.realpathSync.native(full) : disk.realpathSync(full);
              return real.replace(/\//g, "\\").toLowerCase();
            } catch (_) {
            }
          }
          return full.replace(/\//g, "\\").toLowerCase();
        }
        function verifiedMediaPaths(res) {
          if (!Array.isArray(res) || res.some((f) => typeof f !== "string" || !f.trim() || f.includes("\0")))
            throw Error("Projektmedien konnten nicht zuverl\xE4ssig gepr\xFCft werden (ung\xFCltige Antwort von Premiere). Keine Memes wurden verschoben oder gel\xF6scht.");
          return res;
        }
        async function tidy(restore) {
          const base = folder2;
          let used = [];
          if (!restore) {
            let res;
            try {
              res = await call2("mediaPaths", true);
            } catch (err) {
              throw Error("Aufr\xE4umen abgebrochen: Projektmedien konnten nicht gepr\xFCft werden (" + (err.message || err) + "). Keine Memes wurden verschoben.");
            }
            used = verifiedMediaPaths(res);
            if (base !== folder2) throw Error("Aufr\xE4umen abgebrochen: Bibliotheksordner wurde w\xE4hrend der Pr\xFCfung gewechselt.");
          }
          const protectIds = new Set(used.map((f) => path.basename(f).split(".")[0].toLowerCase()));
          const protectPaths = /* @__PURE__ */ new Set();
          for (const f of used) {
            protectPaths.add(normPath(f));
            protectPaths.add(canonicalPath(f));
          }
          const trash = path.join(base, "Papierkorb");
          const directory = (dir) => {
            if (!disk.existsSync(dir)) return false;
            if (!disk.lstatSync(dir).isDirectory()) throw Error("Verkn\xFCpfungen werden nicht bearbeitet.");
            return true;
          };
          if (!directory(base)) throw Error("Bibliothek fehlt.");
          directory(trash);
          let moved = 0;
          try {
            for (const kind of ["Import", "Medien"]) {
              const original = path.join(base, kind), bin = path.join(trash, kind);
              const from = restore ? bin : original, to = restore ? original : bin;
              if (!directory(from)) continue;
              directory(to);
              for (const name of disk.readdirSync(from)) {
                const match = /^([a-f0-9]{64})\.(png|jpe?g|gif|webp|mp4|mov|webm)$/.exec(name);
                if (!match) continue;
                const id = match[1], info = meta[id] || {};
                const file = path.join(from, name), dest = path.join(to, name);
                const isUsed = protectIds.has(id) || protectPaths.has(normPath(file)) || protectPaths.has(canonicalPath(file));
                if (!restore && (isUsed || info.favorite || kind === "Medien" && !info.inserted)) continue;
                if (!disk.lstatSync(file).isFile() || disk.existsSync(dest)) continue;
                disk.mkdirSync(to, { recursive: true });
                disk.renameSync(file, dest);
                moved++;
              }
            }
          } finally {
            refresh2(true);
          }
          status2(moved + (restore ? " Memes zur\xFCckgeholt." : " Memes im Papierkorb. Projektmedien und Favoriten bleiben erhalten."));
        }
        find("mDedupe").onclick = () => run2(async () => {
          const base = folder2;
          const script = path.join(base, "import.cjs");
          if (!disk.existsSync(script)) throw Error("import.cjs fehlt im Bibliotheksordner.");
          let res;
          try {
            res = await call2("mediaPaths", true);
          } catch (err) {
            throw Error("Duplikatbereinigung abgebrochen: Projektmedien konnten nicht gepr\xFCft werden (" + (err.message || err) + "). Keine Memes wurden verschoben oder gel\xF6scht.");
          }
          const used = verifiedMediaPaths(res);
          if (base !== folder2)
            throw Error("Duplikatbereinigung abgebrochen: Bibliotheksordner wurde w\xE4hrend der Pr\xFCfung gewechselt. Keine Memes wurden verschoben.");
          const os = nativeRequire("os");
          const crypto = nativeRequire("crypto");
          const cp = nativeRequire("child_process");
          const protectFile = path.join(os.tmpdir(), "trippy-protect-" + crypto.randomBytes(6).toString("hex") + ".json");
          const payload = { version: 1, verified: true, source: "premiere.mediaPaths", paths: used };
          disk.writeFileSync(protectFile, JSON.stringify(payload), "utf8");
          try {
            status2("Pr\xFCfe doppelte Memes \u2026");
            const out = await new Promise((resolve, reject) => {
              cp.execFile(
                "node",
                [script, "--dedupe-images", "--allow-running", "--protect-file", protectFile],
                { cwd: base, windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 12e4 },
                (err, stdout, stderr) => {
                  if (err) return reject(Error((stderr || err.message || "Duplikatpr\xFCfung fehlgeschlagen.").trim()));
                  resolve(stdout);
                }
              );
            });
            let data;
            try {
              data = JSON.parse(out);
            } catch (_) {
              throw Error("Duplikatpr\xFCfung lieferte eine ung\xFCltige Antwort.");
            }
            refresh2(true);
            if (data.moved > 0) {
              status2(data.moved + " doppelte Memes in den Windows-Papierkorb verschoben (" + data.checked + " gepr\xFCft).");
            } else {
              status2("Keine doppelten Memes gefunden (" + data.checked + " gepr\xFCft).");
            }
          } finally {
            try {
              if (disk.existsSync(protectFile)) disk.unlinkSync(protectFile);
            } catch (_) {
            }
          }
        });
        const aiTab = memeAI.bindMemeAI(root, {
          status: status2,
          run: run2,
          normPath,
          verifiedMediaPaths,
          folder: () => folder2,
          items: () => items,
          filtered: filteredItems,
          meta: () => meta,
          save: save2,
          render: render2,
          refresh: () => refresh2(true)
        });
        find("mClean").onclick = () => run2(() => tidy(false));
        find("mRestore").onclick = () => run2(() => tidy(true));
        let isVisible = false;
        function stopVideos() {
          for (const v of find("mGrid").querySelectorAll("video")) try {
            v.pause();
          } catch (_) {
          }
        }
        document.addEventListener("visibilitychange", () => {
          if (!isVisible) return;
          clearInterval(timer);
          if (document.hidden) {
            stopVideos();
            return;
          }
          guard(() => refresh2());
          timer = setInterval(() => guard(() => refresh2()), 5e3);
        });
        return { flush: liveScale.flush, setVisible(active) {
          isVisible = !!active;
          clearInterval(timer);
          if (!active) {
            stopVideos();
            return;
          }
          gallery.draw();
          guard(() => {
            const nextFolder = require_studio_paths().library("07 Meme Library", "trippy.memeFolder");
            const folderChanged = nextFolder !== folder2;
            folder2 = nextFolder;
            if (folderChanged) {
              selected = void 0;
              aiTab.clear();
            }
            try {
              const parsed = JSON.parse(readMirror(prefs, "Memes-Metadaten.json") || "{}");
              meta = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
            } catch (_) {
              meta = {};
            }
            refresh2(folderChanged || stamp === void 0);
            if (!document.hidden) timer = setInterval(() => guard(() => refresh2()), 5e3);
          });
        } };
      }
      module.exports = { init: init2 };
    }
  });

  // src/waveform.js
  var require_waveform = __commonJS({
    "src/waveform.js"(exports, module) {
      var CLIP = 0.999;
      var db2 = (x) => x > 0 ? 20 * Math.log10(x) : -Infinity;
      var fromDb = (d) => Math.pow(10, d / 20);
      function analyze(channels, sampleRate, columns = 240) {
        const length = channels.length ? channels[0].length : 0;
        const per = Math.max(1, Math.ceil(length / columns));
        const peaks = [], rmsCols = [];
        let peak = 0, sum = 0, clipped = 0, count = 0;
        for (let start = 0; start < length; start += per) {
          const end = Math.min(length, start + per);
          let colPeak = 0, colSum = 0;
          for (let i = start; i < end; i++) {
            let v = 0;
            for (const ch of channels) {
              const a = Math.abs(ch[i]);
              if (a > v) v = a;
            }
            if (v > colPeak) colPeak = v;
            if (v >= CLIP) clipped++;
            colSum += v * v;
          }
          peaks.push(colPeak);
          rmsCols.push(Math.sqrt(colSum / (end - start)));
          if (colPeak > peak) peak = colPeak;
          sum += colSum;
          count += end - start;
        }
        return {
          duration: sampleRate > 0 ? length / sampleRate : 0,
          peaks,
          rmsCols,
          peak,
          peakDb: db2(peak),
          rms: count ? Math.sqrt(sum / count) : 0,
          rmsDb: count ? db2(Math.sqrt(sum / count)) : -Infinity,
          clippedShare: count ? clipped / count : 0
        };
      }
      function suggestGain(stats) {
        if (!(stats.peak > 0)) return 0;
        const byLoudness = -20 - stats.rmsDb;
        const byPeak = -1 - stats.peakDb;
        const g = Math.min(byLoudness, byPeak);
        return Math.max(-48, Math.min(6, Math.round(g * 2) / 2));
      }
      function verdict(stats, gainDb) {
        const peakAfter = stats.peakDb + gainDb;
        const loudAfter = stats.rmsDb + gainDb;
        let level = "ok";
        if (peakAfter > -1 || loudAfter > -10) level = "laut";
        if (peakAfter >= -0.1 || loudAfter > -6 || stats.clippedShare > 1e-3 && gainDb > -3) level = "zu laut";
        return { peakAfter, loudAfter, level, clippedInFile: stats.clippedShare > 1e-3 };
      }
      var fmt = (d) => isFinite(d) ? (d > 0 ? "+" : d < 0 ? "\u2212" : "") + Math.abs(d).toFixed(1).replace(".", ",") : "\u2212\u221E";
      function describe(stats, gainDb) {
        const v = verdict(stats, gainDb);
        const parts = ["Spitze " + fmt(v.peakAfter) + " dBFS", "Lautheit " + fmt(v.loudAfter) + " dBFS"];
        if (v.clippedInFile) parts.push((stats.clippedShare * 100).toFixed(1).replace(".", ",") + " % der Datei am Anschlag");
        const label = v.level === "zu laut" ? "\u26A0 Zu laut / \xFCbersteuert" : v.level === "laut" ? "Laut" : "Pegel ok";
        return { text: label + " \xB7 " + parts.join(" \xB7 "), level: v.level };
      }
      function draw(canvas, stats, gainDb) {
        var _a;
        const ctx = (_a = canvas.getContext) == null ? void 0 : _a.call(canvas, "2d");
        if (!ctx) return false;
        const w = canvas.width, h = canvas.height, mid = h / 2, scale = mid * 0.89, g = fromDb(gainDb);
        ctx.fillStyle = "#101116";
        ctx.fillRect(0, 0, w, h);
        const amplitude = (v) => Math.sqrt(Math.min(1, v)) * scale;
        const line = (y, c) => {
          ctx.fillStyle = c;
          ctx.fillRect(0, y, w, 1);
        };
        line(mid, "#56505a");
        for (const sign of [-1, 1]) {
          line(mid + sign * scale, "#773b40");
          line(mid + sign * amplitude(fromDb(-6)), "#34283d");
        }
        const count = Math.max(1, Math.min(stats.peaks.length, Math.floor((canvas.clientWidth || w) / 3)));
        const step = w / count;
        for (let i = 0; i < count; i++) {
          const start = Math.floor(i * stats.peaks.length / count), end = Math.floor((i + 1) * stats.peaks.length / count);
          let p = 0, r = 0;
          for (let j = start; j < end; j++) {
            p = Math.max(p, stats.peaks[j]);
            r = Math.max(r, stats.rmsCols[j]);
          }
          p *= g;
          r *= g;
          const bar = (height, color2) => {
            ctx.fillStyle = color2;
            ctx.fillRect((i + 0.12) * step, mid - height, step * 0.76, 2 * height);
          };
          bar(Math.max(1, amplitude(p)), p >= CLIP ? "#ff3b3b" : db2(p) > -6 ? "#ffd378" : "#ae47db");
          bar(amplitude(r), p >= CLIP ? "#ff8585" : "#f193ff");
        }
        return true;
      }
      module.exports = { analyze, suggestGain, verdict, describe, draw, db: db2, fromDb, CLIP };
    }
  });

  // src/sounds.js
  var require_sounds = __commonJS({
    "src/sounds.js"(exports, module) {
      var { disk, path, nativeRequire, call: call2, mediaURL } = require_bridge();
      var wave = require_waveform();
      var CATEGORIES = ["Viral", "TikTok Trends", "Sound Effects", "Eigene"];
      var PAGE = 20;
      function init2(root, status2, run2) {
        const find = (id) => root.querySelector("#" + id);
        root.innerHTML = `
    <div class="s-toolbar" id="sFirst">
      <button id="sAdd" class="importAction">Datei ausw\xE4hlen</button>
      <input id="sFiles" type="file" multiple hidden accept=".mp3,.wav,.json">
      <button id="sReload">\u21BB Aktualisieren</button>
      <button id="sStartImport" title="Sound-Import f\xFCr 90 Sekunden starten (beendet sich automatisch)">\u25B6 Import (90 s)</button>
      <button id="sMyinstants" title="Instant Buttons (myinstants) im Browser \xF6ffnen">Instant Buttons \xF6ffnen</button>
      <small>Exporter-Liste (JSON), WAV oder MP3</small>
    </div>
    <div class="s-toolbar">
      <input id="sSearch" type="search" placeholder="Sound suchen" aria-label="Sounds suchen">
      <button id="sFav" aria-pressed="false" title="Nur Favoriten" aria-label="Nur Favoriten">\u2606</button>
      <button id="sFolder" title="Bibliotheksordner w\xE4hlen">Ordner\u2026</button>
    </div>
    <div id="sQuick" class="s-toolbar" role="group" aria-label="Kategorie"></div>
    <small id="sSync" aria-live="polite"></small>
    <div id="sList" role="listbox" aria-label="Sounds"></div>
    <div id="sEmpty"><strong>Noch keine Sounds</strong><p>Mit \u201EInstant Buttons \xF6ffnen\u201C myinstants im Browser (Brave/Firefox) \xF6ffnen, \xFCber den TRIPPY Exporter (Bereich Sounds) exportieren und den Import starten.</p></div>
    <div class="s-toolbar" id="sPages"><button id="sPrev" aria-label="Zur\xFCck">\u2039</button><small id="sCount"></small><button id="sNext" aria-label="Weiter">\u203A</button></div>
    <section id="sOptions" hidden>
      <div class="s-toolbar"><button id="sListen" aria-label="Vorh\xF6ren">\u25B6</button><strong id="sName"></strong><button id="sStar" aria-label="Favorit"></button></div>
      <div class="waveBox">
        <canvas id="sWave" width="960" height="224" aria-label="Wellenform mit Pegel"></canvas>
        <div id="sCut"></div><div id="sCursor" hidden></div>
      </div>
      <div class="waveTime"><span id="sNow">0:00,0</span><span id="sFormat"></span><span id="sEnd"></span></div>
      <div class="field number-field">
        <label for="sDuration">Dauer (s)</label>
        <input id="sDuration" type="number" step="any" min="0.001">
        <input id="sTrim" type="range" min="0.001" step="0.001" aria-label="Sounddauer in Sekunden">
        <button id="sFull">Ganze Datei</button>
      </div>
      <div id="sLevel" aria-live="polite"></div>
      <div class="field number-field">
        <label for="sGain">Lautst\xE4rke (dB)</label>
        <input type="text" id="sGain" inputmode="decimal" value="0">
        <input type="range" id="sGainRange" min="-48" max="6" step="0.5" value="0" aria-label="Lautst\xE4rke (dB)">
      </div>
      <div class="s-toolbar"><button id="sSuggest" hidden></button></div>
      <label class="check"><input type="checkbox" id="sStrictA3"> Nur A3 nutzen (bei Belegung abbrechen)</label>
    </section>
    <div class="s-toolbar">
      <button id="sOpen" title="Bibliotheksordner im Explorer \xF6ffnen">Ordner \xF6ffnen</button>
    </div>
    <small>Sounds landen auf A3 oder automatisch auf der n\xE4chsten freien Tonspur (A4, A5 \u2026).</small>
    <small id="sPath"></small>
    <button class="primary tab-action" id="sInsert" hidden>Am Abspielkopf einf\xFCgen (ab A3)</button>`;
        const prefs = "trippy.sounds.v1";
        let folder2, items = [], selected, timer, stamp, page = 0, favorites = false, category = "", meta = {};
        const player = new Audio();
        const analyses = /* @__PURE__ */ new Map();
        const MAX_ANALYSES = 64;
        let audioContext = null, shown2 = null;
        function decode(item) {
          if (analyses.has(item.id)) {
            const hit = analyses.get(item.id);
            analyses.delete(item.id);
            analyses.set(item.id, hit);
            return hit;
          }
          const job = new Promise((resolve, reject) => {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) throw Error("Wellenform braucht Web Audio.");
            audioContext = audioContext || new Context();
            if (audioContext.state === "suspended" && typeof audioContext.resume === "function") {
              audioContext.resume().catch(() => {
              });
            }
            const raw = disk.readFileSync(item.file);
            const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
            const done = (buffer) => {
              const channels = [];
              for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
              resolve(wave.analyze(channels, buffer.sampleRate));
            };
            const result = audioContext.decodeAudioData(bytes, done, () => reject(Error("Datei nicht lesbar.")));
            if (result && result.then) result.then(() => {
            }, () => {
            });
          });
          job.catch(() => analyses.delete(item.id));
          analyses.set(item.id, job);
          while (analyses.size > MAX_ANALYSES) analyses.delete(analyses.keys().next().value);
          return job;
        }
        function showLevel() {
          const stats = shown2 && analyses.get(shown2.id) && shown2.stats;
          const canvas = find("sWave"), suggest = find("sSuggest");
          if (!stats) {
            suggest.hidden = true;
            return;
          }
          let db2;
          try {
            db2 = gain();
          } catch (_) {
            return;
          }
          wave.draw(canvas, stats, db2);
          const info = wave.describe(stats, db2);
          find("sLevel").replaceChildren(...info.text.split(" \xB7 ").map((text) => {
            const part = document.createElement("span");
            part.textContent = text;
            return part;
          }));
          find("sLevel").dataset.level = info.level;
          const proposal = wave.suggestGain(stats);
          suggest.hidden = Math.abs(proposal - db2) < 0.5;
          suggest.textContent = "Vorschlag \xFCbernehmen: " + (proposal > 0 ? "+" : "") + String(proposal).replace(".", ",") + " dB";
          suggest.dataset.gain = String(proposal);
        }
        function loadWave(item) {
          shown2 = { id: item.id, stats: null };
          find("sLevel").textContent = "Wellenform wird berechnet \u2026";
          find("sLevel").dataset.level = "";
          find("sSuggest").hidden = true;
          const ctx = find("sWave").getContext && find("sWave").getContext("2d");
          if (ctx) ctx.clearRect(0, 0, find("sWave").width, find("sWave").height);
          let job;
          try {
            job = decode(item);
          } catch (e) {
            find("sLevel").textContent = e.message;
            return;
          }
          job.then((stats) => {
            if (!shown2 || shown2.id !== item.id) return;
            shown2.stats = stats;
            showLevel();
          }, (e) => {
            if (shown2 && shown2.id === item.id) find("sLevel").textContent = "Wellenform nicht verf\xFCgbar: " + e.message;
          });
        }
        let playing = null;
        const { readMirror, writeMirror } = require_store();
        const save2 = () => writeMirror(prefs, "Sounds-Metadaten.json", JSON.stringify(meta));
        const guard = (fn) => {
          try {
            fn();
          } catch (e) {
            status2(e.message, true);
          }
        };
        for (const name of ["", ...CATEGORIES]) {
          const button = document.createElement("button");
          button.textContent = name || "Alle";
          button.dataset.category = name;
          button.onclick = () => {
            category = name;
            page = 0;
            render2();
          };
          find("sQuick").appendChild(button);
        }
        const gain = () => {
          const value = Number(String(find("sGain").value).replace(",", "."));
          if (!(value >= -60 && value <= 15)) throw Error("Lautst\xE4rke -60 bis +15 dB w\xE4hlen.");
          return Math.round(value * 10) / 10;
        };
        const savedGain = Number(localStorage.getItem("trippy.sounds.gain"));
        if (savedGain >= -48 && savedGain <= 6) find("sGain").value = find("sGainRange").value = String(savedGain);
        find("sStrictA3").checked = localStorage.getItem("trippy.sounds.strictA3") === "1";
        find("sStrictA3").onchange = () => localStorage.setItem("trippy.sounds.strictA3", find("sStrictA3").checked ? "1" : "0");
        const applyGain = () => {
          localStorage.setItem("trippy.sounds.gain", String(gain()));
          player.volume = Math.min(1, Math.pow(10, gain() / 20));
          showLevel();
        };
        find("sGainRange").oninput = () => guard(() => {
          find("sGain").value = find("sGainRange").value;
          applyGain();
        });
        find("sGain").onchange = () => guard(() => {
          find("sGainRange").value = String(Math.max(-48, Math.min(6, gain())));
          applyGain();
        });
        const time = (s2) => s2 >= 60 ? Math.floor(s2 / 60) + ":" + String(Math.round(s2 % 60)).padStart(2, "0") : s2.toFixed(1) + " s";
        function refresh2(force = false) {
          var _a;
          const file = path.join(folder2, "Katalog.json");
          const updated = disk.existsSync(file) ? disk.statSync(file).mtimeMs : 0;
          const state = path.join(folder2, "Status.json");
          let sync = disk.existsSync(path.join(folder2, "import.cjs")) ? "Import nicht gestartet \xB7 \u201E\u25B6 Import (90 s)\u201C dr\xFCcken" : "import.cjs fehlt im Bibliotheksordner";
          if (disk.existsSync(state)) {
            try {
              const data = JSON.parse(disk.readFileSync(state, "utf8"));
              if (!data.watching || Date.now() - Date.parse(data.time) > 6e5) sync = "Import aus \xB7 \u201E\u25B6 Import (90 s)\u201C dr\xFCcken";
              else if ((_a = data.errors) == null ? void 0 : _a.length) sync = "Import aktiv \xB7 " + data.errors[0];
              else sync = data.pending ? "Sounds werden geladen \u2026" : "Import aktiv \xB7 " + data.unique + " Sounds";
            } catch (_) {
              sync = "Importstatus wird aktualisiert \u2026";
            }
          }
          find("sSync").textContent = sync;
          find("sPath").textContent = folder2;
          if (!force && updated === stamp) return;
          let records = [];
          if (updated) {
            try {
              records = JSON.parse(disk.readFileSync(file, "utf8"));
            } catch (_) {
              throw Error("Sound-Katalog (Katalog.json) ist besch\xE4digt.");
            }
            if (!Array.isArray(records)) throw Error("Sound-Katalog (Katalog.json) hat ein ung\xFCltiges Format.");
          }
          stamp = updated;
          const mediaDir = path.join(folder2, "Medien");
          const mediaFiles = disk.existsSync(mediaDir) ? new Set(disk.readdirSync(mediaDir).map((name) => name.toLowerCase())) : /* @__PURE__ */ new Set();
          const unique = /* @__PURE__ */ new Map();
          for (const row2 of Array.isArray(records) ? records : []) {
            if (!row2 || !/^[a-f0-9]{64}$/.test(row2.sha256)) continue;
            const match = /^Medien\/([a-f0-9]{64})\.(mp3|wav)$/.exec(row2.file);
            if (!match || match[1] !== row2.sha256 || !(row2.duration > 0)) continue;
            if (!mediaFiles.has((match[1] + "." + match[2]).toLowerCase())) continue;
            const full = path.join(folder2, row2.file);
            const displayName = String(row2.name || row2.sha256).slice(0, 120);
            unique.set(row2.sha256, {
              id: row2.sha256,
              name: displayName,
              _search: displayName.toLowerCase(),
              file: full,
              duration: Number(row2.duration),
              categories: Array.isArray(row2.categories) ? row2.categories.filter((c) => typeof c === "string") : []
            });
          }
          items = Array.from(unique.values());
          render2();
        }
        function render2() {
          var _a;
          const words = find("sSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
          for (const button of find("sQuick").children) button.setAttribute("aria-pressed", String(button.dataset.category === category));
          const filtered = items.filter((item) => {
            var _a2;
            return (!category || item.categories.includes(category)) && (!favorites || ((_a2 = meta[item.id]) == null ? void 0 : _a2.favorite)) && (!words.length || words.every((w) => item._search.includes(w)));
          });
          page = Math.max(0, Math.min(page, Math.ceil(filtered.length / PAGE) - 1));
          const visible = filtered.slice(page * PAGE, (page + 1) * PAGE);
          const list = find("sList");
          const frag = document.createDocumentFragment();
          find("sEmpty").hidden = !!filtered.length;
          find("sEmpty").querySelector("strong").textContent = items.length ? "Keine Treffer" : "Noch keine Sounds";
          find("sEmpty").querySelector("p").textContent = items.length ? "Suche oder Kategorie \xE4ndern." : "Mit \u201EInstant Buttons \xF6ffnen\u201C myinstants im Browser (Brave/Firefox) \xF6ffnen, \xFCber den TRIPPY Exporter (Bereich Sounds) exportieren und den Import starten.";
          find("sPages").hidden = !filtered.length;
          find("sCount").textContent = filtered.length + " Sounds \xB7 Seite " + (page + 1) + " / " + Math.max(1, Math.ceil(filtered.length / PAGE));
          find("sPrev").disabled = page === 0;
          find("sNext").disabled = (page + 1) * PAGE >= filtered.length;
          for (const item of visible) {
            const row2 = document.createElement("div");
            row2.className = "s-row";
            row2.setAttribute("role", "option");
            row2.dataset.id = item.id;
            const play = document.createElement("button");
            play.className = "s-play";
            play.textContent = playing === item.id ? "\u25A0" : "\u25B6";
            play.setAttribute("aria-label", (playing === item.id ? "Stopp: " : "Anh\xF6ren: ") + item.name);
            play.onclick = (e) => {
              e.stopPropagation();
              toggle(item);
            };
            const name = document.createElement("span");
            name.className = "s-name";
            name.textContent = (((_a = meta[item.id]) == null ? void 0 : _a.favorite) ? "\u2605 " : "") + item.name;
            name.title = item.name + " \xB7 " + item.categories.join(", ");
            const length = document.createElement("small");
            length.textContent = time(item.duration);
            row2.append(play, name, length);
            row2.onclick = () => choose(item);
            frag.appendChild(row2);
          }
          list.replaceChildren(frag);
          choose(visible.find((item) => item.id === (selected == null ? void 0 : selected.id)));
        }
        const clock = (seconds) => {
          const t = Math.round(seconds * 10);
          return Math.floor(t / 600) + ":" + String(Math.floor(t / 10) % 60).padStart(2, "0") + "," + t % 10;
        };
        function position() {
          const active = !!playing && playing === (selected == null ? void 0 : selected.id);
          const t = active ? player.currentTime || 0 : 0;
          find("sCursor").hidden = !active;
          find("sCursor").style.left = (active ? Math.min(100, t / selected.duration * 100) : 0) + "%";
          find("sNow").textContent = clock(t);
          find("sListen").textContent = active ? "\u25A0" : "\u25B6";
          find("sListen").setAttribute("aria-label", active ? "Stoppen" : "Vorh\xF6ren");
        }
        function setDuration(value) {
          if (!selected) return;
          const length = Math.min(selected.duration, Math.max(1e-3, value));
          find("sTrim").value = find("sDuration").value = String(length);
          find("sCut").style.left = 100 * length / selected.duration + "%";
        }
        find("sFull").onclick = () => setDuration(selected.duration);
        find("sTrim").oninput = () => setDuration(Number(find("sTrim").value));
        find("sDuration").onchange = () => setDuration(Number(find("sDuration").value) || selected.duration);
        player.ontimeupdate = () => {
          if (!selected) return;
          if (playing && player.currentTime >= Number(find("sDuration").value) && Number(find("sDuration").value) < selected.duration) {
            stop();
            render2();
          } else position();
        };
        find("sListen").onclick = () => {
          if (selected) toggle(selected);
        };
        find("sReload").onclick = () => guard(() => {
          const started = startImport(false);
          refresh2(true);
          status2("Sound-Bibliothek aktualisiert \xB7 " + items.length + " Sounds" + (started ? " \xB7 Import l\xE4uft 90 s" : ""));
        });
        find("sStartImport").onclick = () => guard(() => startImport(true));
        find("sMyinstants").onclick = () => guard(() => {
          const url = "https://www.myinstants.com/de/index/de/";
          const { openUrl } = require_open_browser();
          const via = openUrl(url, (err) => status2("Browser konnte nicht starten: " + err.message, true));
          if (via === "brave") status2("Instant Buttons (myinstants) in Brave ge\xF6ffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
          else if (via === "cep") status2("Instant Buttons (myinstants) im Standardbrowser ge\xF6ffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
          else status2("Instant Buttons (myinstants) im Browser ge\xF6ffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
        });
        function choose(item) {
          var _a;
          if (playing && playing !== (item == null ? void 0 : item.id)) stop();
          const changed = (selected == null ? void 0 : selected.id) !== (item == null ? void 0 : item.id);
          selected = item;
          if (item && changed) {
            find("sTrim").max = find("sDuration").max = String(item.duration);
            setDuration(item.duration);
          }
          find("sOptions").hidden = !item;
          find("sInsert").hidden = !item;
          if (!item) return;
          for (const row2 of find("sList").children) row2.setAttribute("aria-selected", String(row2.dataset.id === item.id));
          find("sName").textContent = item.name;
          find("sName").title = item.name;
          find("sFormat").textContent = item.file.split(".").pop().toUpperCase();
          find("sEnd").textContent = clock(item.duration);
          position();
          find("sStar").textContent = ((_a = meta[item.id]) == null ? void 0 : _a.favorite) ? "\u2605 Favorit" : "\u2606 Favorit";
          if (!shown2 || shown2.id !== item.id) loadWave(item);
        }
        function stop() {
          player.pause();
          playing = null;
          position();
        }
        function toggle(item) {
          guard(() => {
            if (playing === item.id) {
              stop();
              render2();
              return;
            }
            stop();
            applyGain();
            player.src = mediaURL(item.file);
            playing = item.id;
            const result = player.play();
            if (result && result.catch) result.catch(() => {
              if (playing === item.id) {
                playing = null;
                render2();
              }
              status2("Vorh\xF6ren nicht m\xF6glich: " + item.name, true);
            });
            choose(item);
            render2();
          });
        }
        player.onended = () => {
          playing = null;
          render2();
        };
        find("sSuggest").onclick = () => guard(() => {
          const value = Number(find("sSuggest").dataset.gain);
          find("sGain").value = find("sGainRange").value = String(value);
          applyGain();
        });
        find("sSearch").oninput = () => {
          page = 0;
          render2();
        };
        find("sFav").onclick = () => {
          favorites = !favorites;
          find("sFav").setAttribute("aria-pressed", String(favorites));
          page = 0;
          render2();
        };
        find("sPrev").onclick = () => {
          page--;
          render2();
        };
        find("sNext").onclick = () => {
          page++;
          render2();
        };
        find("sStar").onclick = () => guard(() => {
          var _a;
          meta[selected.id] = { ...meta[selected.id], favorite: !((_a = meta[selected.id]) == null ? void 0 : _a.favorite) };
          save2();
          render2();
        });
        find("sFolder").onclick = () => guard(() => {
          const picked = require_folder_picker().pickFolder("Sound-Bibliothek w\xE4hlen", folder2);
          if (picked) {
            folder2 = picked;
            localStorage.setItem("trippy.soundFolder", folder2);
            refresh2(true);
          }
        });
        async function addFiles(files) {
          const inbox = path.join(folder2, "Eingang");
          disk.mkdirSync(inbox, { recursive: true });
          const Buffer2 = nativeRequire("buffer").Buffer;
          let sounds = 0, lists = 0, skipped = 0;
          for (const file of files) {
            const ext = (file.name.split(".").pop() || "").toLowerCase();
            if (!["mp3", "wav", "json"].includes(ext) || !file.size || file.size > 20 * 1024 * 1024) {
              skipped++;
              continue;
            }
            const bytes = Buffer2.from(new Uint8Array(await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(Error("Datei nicht lesbar: " + file.name));
              reader.readAsArrayBuffer(file);
            })));
            let name = file.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 120);
            if (ext === "json") {
              let data;
              try {
                data = JSON.parse(bytes.toString("utf8"));
              } catch (_) {
                data = null;
              }
              if (!data || data.format !== "trippy-sounds" || !Array.isArray(data.sounds)) {
                skipped++;
                continue;
              }
              if (!/^sounds_.*\.json$/i.test(name)) name = "sounds_" + Date.now() + "_" + name;
              lists++;
            } else sounds++;
            let target = path.join(inbox, name), n = 1;
            while (disk.existsSync(target)) target = path.join(inbox, name.replace(/(\.\w+)$/, " (" + ++n + ")$1"));
            disk.writeFileSync(target, bytes);
          }
          if (sounds || lists) startImport(false);
          status2(sounds + " Sounds und " + lists + " Listen an den Import \xFCbergeben" + (skipped ? " \xB7 " + skipped + " \xFCbersprungen" : "") + ". Sie erscheinen in wenigen Sekunden.");
        }
        find("sAdd").onclick = () => find("sFiles").click();
        find("sFiles").onchange = (e) => {
          const files = Array.from(e.target.files);
          e.target.value = "";
          if (files.length) run2(() => addFiles(files));
        };
        root.ondragover = (e) => e.preventDefault();
        root.ondrop = (e) => {
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files);
          if (files.length) run2(() => addFiles(files));
        };
        find("sOpen").onclick = () => guard(() => {
          if (!disk.existsSync(folder2)) throw Error("Bibliotheksordner fehlt: " + folder2);
          nativeRequire("child_process").spawn("explorer.exe", [folder2], { detached: true, stdio: "ignore" }).unref();
        });
        const { startLibImport } = require_lib_import();
        function startImport(loud) {
          return startLibImport({
            folder: folder2,
            loud,
            status: status2,
            startedMsg: "Sound-Import gestartet (90 s, beendet sich automatisch). Neue Listen aus Downloads\\TrippySounds und Desktop\\TrippySounds werden geladen."
          });
        }
        find("sInsert").onclick = () => run2(async () => {
          const item = selected;
          if (!item || !disk.existsSync(item.file)) throw Error("Sounddatei fehlt. Import pr\xFCfen.");
          const db2 = gain(), duration = Number(find("sDuration").value);
          if (!(duration > 0 && duration <= item.duration)) throw Error("G\xFCltige Sounddauer w\xE4hlen.");
          stop();
          render2();
          const info = await call2("playhead");
          if (!info.isShort) throw Error("Zuerst eine SHORT_-Sequenz \xF6ffnen.");
          const strictA3 = !!find("sStrictA3").checked;
          const placed = await call2("sound", info.projectId, info.seqId, { file: item.file, at: info.playhead, duration, gain: db2, trim: duration < item.duration, strictA3 });
          meta[item.id] = { ...meta[item.id], inserted: true };
          save2();
          const trackLabel = placed.trackLabel || "A3";
          status2(item.name + " auf " + trackLabel + " eingef\xFCgt \xB7 " + placed.start.toFixed(2) + "\u2013" + placed.end.toFixed(2) + " s" + (db2 ? " \xB7 " + db2 + " dB" : ""));
        });
        let isVisible = false;
        function suspendAudio() {
          if (audioContext && audioContext.state === "running" && typeof audioContext.suspend === "function") {
            audioContext.suspend().catch(() => {
            });
          }
        }
        document.addEventListener("visibilitychange", () => {
          if (!isVisible) return;
          clearInterval(timer);
          if (document.hidden) {
            stop();
            suspendAudio();
            return;
          }
          guard(() => refresh2());
          timer = setInterval(() => guard(() => refresh2()), 5e3);
        });
        return {
          setVisible(active) {
            isVisible = !!active;
            clearInterval(timer);
            if (!active) {
              stop();
              suspendAudio();
              return;
            }
            guard(() => {
              const nextFolder = require_studio_paths().library("09 Sound Library", "trippy.soundFolder");
              const folderChanged = nextFolder !== folder2;
              folder2 = nextFolder;
              try {
                const parsed = JSON.parse(readMirror(prefs, "Sounds-Metadaten.json") || "{}");
                meta = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
              } catch (_) {
                meta = {};
              }
              refresh2(folderChanged || stamp === void 0);
              if (!document.hidden) timer = setInterval(() => guard(() => refresh2()), 5e3);
            });
          }
        };
      }
      module.exports = { init: init2 };
    }
  });

  // src/main.js
  var { storage, call } = require_bridge();
  var fs = storage.localFileSystem;
  var host = require_adapter();
  var model = require_model();
  var store = require_store();
  var { drag, scrub, bounded } = require_drag();
  var units = require_units();
  var { preview } = require_preview();
  var color = require_color();
  var { STANDARD, canvas2d, fonts: featured } = require_artwork();
  var deadlockFonts = require_deadlock_fonts();
  var systemFontsLoaded = false;
  var sortedInstalledFonts = null;
  function systemFonts(loadNow = false) {
    if (!systemFontsLoaded && !loadNow) return /* @__PURE__ */ new Map();
    try {
      const map = require_fonts().installedFonts();
      systemFontsLoaded = true;
      return map;
    } catch (e) {
      return /* @__PURE__ */ new Map();
    }
  }
  function sortedSystemFonts() {
    if (!systemFontsLoaded) return [];
    if (!sortedInstalledFonts) {
      sortedInstalledFonts = [...systemFonts(true).keys()].sort((a, b) => a.localeCompare(b, "de"));
    }
    return sortedInstalledFonts;
  }
  var needs = {
    stroke: "strokeOn",
    strokeColor: "strokeOn",
    plateColor: "plate",
    plateRadius: "plate",
    shadowColor: "shadow",
    shadowX: "shadow",
    shadowY: "shadow",
    shadowBlur: "shadow",
    shadowOpacity: "shadow",
    ...Object.fromEntries(model.groups.Farbkorrektur.map((f) => f[0]).filter((k) => k !== "lcOn").map((k) => [k, "lcOn"])),
    ...Object.fromEntries(model.groups.Outro.map((f) => f[0]).filter((k) => k !== "outro").map((k) => [k, "outro"]))
  };
  for (const [key, parent] of Object.entries(needs)) {
    if (model.groups.Textstil.some((f) => f[0] === key)) needs[model.brandKey(key)] = model.brandKey(parent);
  }
  var switches = new Set(Object.values(needs));
  var headings = {
    font: "Schrift",
    ink: "Farbe & Kontur",
    plate: "Hinterlegung",
    shadow: "Schatten",
    lcExposure: "Manuell anpassen",
    outroLineSize: "Spruch gestalten",
    outroNameSize: "Kanalname gestalten",
    outroLogoSize: "Logos gestalten"
  };
  var fontCache = /* @__PURE__ */ new Map();
  function fontInstalled(name) {
    if (name === STANDARD) return true;
    if (systemFonts().has(name)) return true;
    if (name === "The Bold Font" && fontInstalled("THE BOLD FONT (FREE VERSION)") === true) return true;
    if (fontCache.has(name)) return fontCache.get(name);
    const ctx = canvas2d();
    let found = null;
    if (ctx) {
      found = false;
      for (const base of ["monospace", "serif"]) {
        ctx.font = "72px " + base;
        const plain = ctx.measureText("mmmmmmmmmmlliWW@#1").width;
        ctx.font = '72px "' + name + '", ' + base;
        if (ctx.measureText("mmmmmmmmmmlliWW@#1").width !== plain) found = true;
      }
    }
    fontCache.set(name, found);
    return found;
  }
  var db;
  var s;
  var main;
  var cam;
  var audio;
  var loadedSources;
  var busy = false;
  var initialized = false;
  var titleDraft = null;
  var chosen = "";
  var focusLayout = require_focus();
  var open = focusLayout.sections;
  var update = require_update();
  var tone = require_audio_tracks();
  var live = require_live_sync().liveSync(update.apply, status, () => status("Im Panel gespeichert. F\xFCr Live-Bearbeitung die SHORT_-Timeline \xF6ffnen und \u201EWerte aus aktivem Short laden\u201C w\xE4hlen."));
  var by = (id) => document.getElementById(id);
  function el(tag, parent, text) {
    const node = document.createElement(tag);
    if (text !== void 0) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function status(text, error = false) {
    by("status").textContent = text;
    by("status").style.color = error ? "#ffabb2" : "#f5f5f5";
    const log = by("history");
    log.textContent = [
      (/* @__PURE__ */ new Date()).toLocaleTimeString() + "  " + text,
      ...log.textContent.split("\n")
    ].slice(0, 6).join("\n");
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    by("loadShort").disabled = by("generate").disabled = true;
    by("panel").inert = true;
    try {
      await live.flush();
      await fn();
    } catch (e) {
      status(e.message || String(e), true);
    } finally {
      const active = document.activeElement;
      if (active && active.tagName === "BUTTON" && typeof active.blur === "function") active.blur();
      by("panel").inert = false;
      busy = false;
      by("loadShort").disabled = by("generate").disabled = false;
    }
  }
  function btn(parent, label, fn, cls) {
    const b = el("button", parent, label);
    if (cls) b.className = cls;
    b.addEventListener("click", () => run(fn));
    return b;
  }
  function save() {
    db.last = model.validate(s);
    db.activePreset = chosen;
    store.persist(db);
  }
  function refresh(sync = true, onlyKey = null) {
    save();
    if (sync) live.edit(db.last);
    showLook();
    syncFieldResets(by("panel"), onlyKey);
  }
  var resettableKeys = new Set(Object.keys(model.groups).flatMap((g) => model.resetKeys(g)));
  function standardValues() {
    var _a;
    return ((_a = db.entries.find((entry) => entry.name === chosen)) == null ? void 0 : _a.settings) || store.withDefaults(db, model.preset(s.layout));
  }
  function same(a, b) {
    return typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
  function shown(key, v) {
    if (typeof v === "number" && units.axes[key]) return units.toDisplay(key, v, dims()) + " px";
    return typeof v === "boolean" ? v ? "Ein" : "Aus" : String(v);
  }
  function fieldLabel(key) {
    const f = model.fields.find((x) => x[0] === key);
    return units.labels[key] || (f ? f[1] : key);
  }
  function syncFieldResets(root = by("panel"), onlyKey = null) {
    if (!s || !root) return;
    const standard = standardValues();
    const selector = onlyKey ? 'button.reset-field[data-reset-key="' + onlyKey + '"]' : "button.reset-field";
    for (const b of root.querySelectorAll(selector)) {
      const k = b.dataset.resetKey;
      const diff = !same(s[k], standard[k]);
      b.disabled = !diff;
      if (chosen) {
        b.title = fieldLabel(k) + " \xB7 " + chosen + " (" + shown(k, standard[k]) + ")";
        b.setAttribute("aria-label", fieldLabel(k) + " auf " + chosen + " zur\xFCcksetzen");
        continue;
      }
      b.title = diff ? fieldLabel(k) + " auf Standard zur\xFCcksetzen (" + shown(k, standard[k]) + ")" : "Auf Standardwert (" + shown(k, standard[k]) + ")";
    }
  }
  function attachFieldReset(r, key, applyUi) {
    if (!resettableKeys.has(key)) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reset-field";
    b.textContent = "\u21BA";
    b.dataset.resetKey = key;
    const label = fieldLabel(key);
    b.setAttribute("aria-label", label + " auf Standard zur\xFCcksetzen");
    r.insertBefore(b, r.firstChild);
    b.addEventListener("click", () => {
      if (busy || b.disabled) return;
      const standard = standardValues();
      if (same(s[key], standard[key])) return;
      const next = { ...s, [key]: standard[key] };
      try {
        model.validate(next);
      } catch (e) {
        status(e.message || String(e), true);
        return;
      }
      s[key] = standard[key];
      if (applyUi) applyUi(s[key]);
      try {
        refresh();
        if (switches.has(key) || key === "bg" || key === "brandType") render();
        else status(label + " auf " + (chosen || "Standard") + " zur\xFCckgesetzt (" + shown(key, s[key]) + ").");
      } catch (e) {
        status(e.message || String(e), true);
      }
    });
  }
  function fold(parent, name, draw) {
    const group = el("div", parent);
    group.className = "group";
    group.dataset.dock = name;
    const header = el("button", group);
    header.className = "fold";
    const body = el("div", group);
    function toggle() {
      const yes = open.has(name);
      header.setAttribute("aria-expanded", String(yes));
      header.textContent = (yes ? "\u25BE  " : "\u25B8  ") + name;
      body.style.display = yes ? "block" : "none";
    }
    header.addEventListener("click", () => {
      if (open.has(name)) open.delete(name);
      else open.add(name);
      focusLayout.save();
      toggle();
    });
    draw(body);
    toggle();
  }
  function row(parent, label) {
    const r = el("div", parent);
    r.className = "field";
    el("label", r, label);
    return r;
  }
  function input(parent, value, label) {
    const i = el("input", parent);
    i.type = "text";
    i.value = String(value);
    i.setAttribute("aria-label", label);
    return i;
  }
  function dims(source = (loadedSources == null ? void 0 : loadedSources.game) || main) {
    const { W, H } = model.dimensions(s);
    return { W, H, SW: source && source.w || 1920, SH: source && source.h || 1080 };
  }
  function cameraSource() {
    return s.camSource === "Separater Clip" ? (loadedSources == null ? void 0 : loadedSources.camera) || cam : (loadedSources == null ? void 0 : loadedSources.game) || main;
  }
  function fontField(parent, f) {
    const r = row(parent, f[1]), select = el("select", r);
    select.className = "font-select";
    select.setAttribute("aria-label", f[1]);
    const option = (parent2, name) => {
      const known = fontInstalled(name);
      const o = el("option", parent2, name + (known === false ? " (nicht installiert)" : ""));
      o.disabled = known === false;
      o.value = name;
      if (name !== STANDARD) o.style.fontFamily = '"' + name + '", Arial';
    };
    const deadlock = el("optgroup", select);
    deadlock.label = "Deadlock";
    for (const name of deadlockFonts) option(deadlock, name);
    const top = el("optgroup", select);
    top.label = "Empfohlen";
    for (const name of featured) option(top, name);
    let allGroup = null;
    function populateAllFonts() {
      if (allGroup) return;
      systemFonts(true);
      const installed = sortedSystemFonts();
      if (!installed.length) return;
      allGroup = el("optgroup", select);
      allGroup.label = "Alle installierten Schriften";
      const frag = document.createDocumentFragment();
      for (const name of installed) if (!featured.includes(name) && !deadlockFonts.includes(name)) option(frag, name);
      allGroup.appendChild(frag);
      select.value = s[f[0]];
    }
    if (systemFontsLoaded) populateAllFonts();
    else {
      const loadOnce = () => {
        populateAllFonts();
        select.removeEventListener("focus", loadOnce);
        select.removeEventListener("pointerdown", loadOnce);
      };
      select.addEventListener("focus", loadOnce);
      select.addEventListener("pointerdown", loadOnce);
    }
    if (![...select.options].some((o) => o.value === s[f[0]])) option(select, s[f[0]]);
    select.value = s[f[0]];
    const hint = el("p", parent);
    hint.className = "hint";
    const names = { 100: "D\xFCnn", 200: "D\xFCnn", 300: "Leicht", 400: "Normal", 500: "Mittel", 600: "Halbfett", 700: "Fett", 800: "Extrafett", 900: "Black" };
    const explain = () => {
      const faces = systemFonts().get(s[f[0]]) || [];
      const cuts = [...new Set(faces.filter((x) => !x.italic).sort((a, b) => a.weight - b.weight).map((x) => names[Math.round(x.weight / 100) * 100] || x.weight))];
      hint.textContent = s[f[0]] === STANDARD ? "Eingebettete Schrift, funktioniert auf jedem Rechner. Schriftschnitt: Normal oder ab Halbfett verst\xE4rkt." : fontInstalled(s[f[0]]) === false ? "Diese Schrift ist unter Windows nicht installiert. Der Titel nutzt dann Arial. Schrift installieren und Premiere neu starten." : "Windows-Schrift; der Titel wird als Grafik erzeugt." + (cuts.length ? " Vorhandene Schnitte: " + cuts.join(", ") + (cuts.length === 1 ? " (diese Schrift gibt es nur in einem Schnitt)." : ".") : "");
    };
    explain();
    select.addEventListener("change", () => {
      s[f[0]] = select.value;
      explain();
      try {
        refresh();
      } catch (e) {
        status(e.message, true);
      }
    });
    attachFieldReset(r, f[0], (v) => {
      select.value = v;
      explain();
    });
  }
  function textField(parent, f) {
    if (f[0] === "font" || f[0] === "brandTextFont" || f[0] === "outroFont") return fontField(parent, f);
    if (typeof f[2] === "string" && f[2].startsWith("#")) return colorField(parent, f);
    const [key, label0, base, options] = f, label = units.labels[key] || label0, r = row(parent, label);
    if (typeof base === "boolean") {
      const toggle = el("input", r);
      toggle.type = "checkbox";
      toggle.checked = s[key];
      toggle.setAttribute("aria-label", label);
      toggle.onchange = () => {
        s[key] = toggle.checked;
        refresh();
        if (switches.has(key) || key === "bg" || key === "brandType") render();
      };
      attachFieldReset(r, key, (v) => {
        toggle.checked = v;
      });
    } else if (Array.isArray(options)) {
      const list = Array.isArray(options) ? options : [true, false], show = (v) => typeof v === "boolean" ? v ? "Ein" : "Aus" : String(v);
      const choices = el("div", parent);
      choices.className = "choices";
      choices.style.display = "none";
      const toggle = el("button", r, show(s[key]) + " \u25BE");
      toggle.addEventListener("click", () => {
        choices.style.display = choices.style.display === "none" ? "flex" : "none";
      });
      for (const v of list)
        btn(choices, show(v), () => {
          s[key] = v;
          toggle.textContent = show(v) + " \u25BE";
          choices.style.display = "none";
          refresh();
          if (switches.has(key) || key === "bg" || key === "brandType") render();
        });
      attachFieldReset(r, key, (v) => {
        toggle.textContent = show(v) + " \u25BE";
        choices.style.display = "none";
      });
    } else {
      const px = typeof base === "number" && units.axes[key];
      const show = (v) => px ? units.toDisplay(key, v, dims()) : v;
      let i;
      if (key === "text") {
        i = el("textarea", r);
        i.rows = 2;
        i.maxLength = 180;
        i.value = s[key];
        i.setAttribute("aria-label", label);
      } else i = input(r, show(s[key]), label);
      if (typeof base === "number") {
        i.dataset.setting = key;
        const opposite = { left: "right", right: "left", top: "bottom", bottom: "top", itemLeft: "itemRight", itemRight: "itemLeft", itemTop: "itemBottom", itemBottom: "itemTop" }[key];
        const max = () => show(opposite ? Math.min(f[4], (key.startsWith("item") ? 99.9 : 99.999) - s[opposite]) : f[4]);
        scrub(i, show(options), max, px ? 1 : key === "seconds" ? 0.025 : key === "lcExposure" ? 0.01 : 0.25);
      }
      let range = null;
      if (typeof base === "number" && typeof options === "number" && Number.isFinite(f[4])) {
        r.classList.add("number-field");
        const lo = Number(show(options)), hi = Number(show(f[4])), span = hi - lo;
        range = el("input", r);
        range.type = "range";
        range.min = String(Math.min(lo, hi));
        range.max = String(Math.max(lo, hi));
        range.step = px ? "1" : /seconds|Seconds|Time/.test(key) ? "0.05" : span >= 50 ? "1" : span >= 5 ? "0.05" : "0.01";
        range.value = String(show(s[key]));
        range.setAttribute("aria-label", label + " Regler");
        range.addEventListener("input", () => {
          const v = Number(range.value);
          s[key] = px ? units.fromDisplay(key, v, dims()) : v;
          i.value = String(px ? show(s[key]) : v);
          try {
            refresh(true, key);
          } catch (e) {
            by("status").textContent = e.message;
          }
        });
      }
      i.addEventListener("input", () => {
        const n = i.value.trim() ? Number(i.value.replace(",", ".")) : NaN;
        s[key] = typeof base === "number" ? px ? units.fromDisplay(key, n, dims()) : n : i.value;
        if (range && Number.isFinite(n)) range.value = String(n);
        try {
          refresh(true, key);
        } catch (e) {
          by("status").textContent = e.message;
        }
      });
      attachFieldReset(r, key, (v) => {
        i.value = String(show(v));
        if (range) range.value = String(show(v));
      });
    }
  }
  var palette = ["#FFFFFF", "#000000", "#19191F", "#8B5CF6", "#6D28D9", "#EC4899", "#EF4444", "#F97316", "#FACC15", "#22C55E", "#06B6D4", "#3B82F6"];
  var grays = ["#0D0D0D", "#1A1A1A", "#262626", "#333333", "#404040", "#4D4D4D", "#595959", "#666666", "#737373", "#808080", "#8C8C8C", "#999999", "#A6A6A6", "#B3B3B3", "#BFBFBF", "#CCCCCC", "#D9D9D9", "#E6E6E6"];
  function colorField(parent, f) {
    const [key, label] = f, r = row(parent, label);
    r.classList.add("color-row");
    const swatch = el("button", r);
    swatch.className = "swatch";
    swatch.title = "Farbe w\xE4hlen";
    swatch.setAttribute("aria-label", label + " w\xE4hlen");
    const hex = input(r, s[key], label);
    hex.className = "hex";
    hex.maxLength = 7;
    const box = el("div", parent);
    box.className = "colorbox";
    box.hidden = true;
    const chips = el("div", box);
    chips.className = "chips";
    const sliders = ["R", "G", "B"].map((c) => {
      const line = el("label", box);
      line.className = "rgb";
      el("span", line, c);
      const range = el("input", line);
      range.type = "range";
      range.min = "0";
      range.max = "255";
      range.setAttribute("aria-label", label + " " + c);
      const num = el("output", line);
      return { range, num };
    });
    function set(v, from) {
      v = String(v).toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(v)) return false;
      s[key] = v;
      swatch.style.background = v;
      if (from !== "hex") hex.value = v;
      const rgb = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
      sliders.forEach((x, i) => {
        if (from !== "slider") x.range.value = String(rgb[i]);
        x.num.textContent = String(rgb[i]);
      });
      return true;
    }
    function commit(v, from) {
      if (!set(v, from)) return;
      try {
        refresh();
        by("status").textContent = label + ": " + s[key];
      } catch (e) {
        status(e.message, true);
      }
    }
    for (const c of key.startsWith("outro") ? [...palette, ...grays] : palette) {
      const b = el("button", chips);
      b.className = "chip";
      b.style.background = c;
      b.title = c;
      b.setAttribute("aria-label", label + " " + c);
      b.addEventListener("click", () => commit(c));
    }
    sliders.forEach(
      (x) => x.range.addEventListener(
        "input",
        () => commit("#" + sliders.map((y) => Number(y.range.value).toString(16).padStart(2, "0")).join(""), "slider")
      )
    );
    hex.addEventListener("input", () => {
      let v = hex.value.trim();
      if (!v.startsWith("#")) v = "#" + v;
      if (/^#[0-9a-f]{6}$/i.test(v)) commit(v, "hex");
    });
    swatch.addEventListener("click", () => {
      box.hidden = !box.hidden;
    });
    set(s[key]);
    attachFieldReset(r, key, (v) => {
      set(v);
    });
  }
  function sourceInfo(c) {
    return c.name + "\n" + (c.w ? c.w + " \xD7 " + c.h + " \xB7 " : "") + c.fps.toFixed(2) + " fps \xB7 " + (c.end - c.start).toFixed(2) + " s\nIn " + c.start.toFixed(2) + " s  /  Out " + c.end.toFixed(2) + " s";
  }
  function sourcePicker(body, camera) {
    const area = el("div", body);
    btn(body, camera ? "Facecam im Quellbild markieren" : "Items im Quellbild markieren", async () => {
      if (!loadedSources && (!main || main.sequence)) main = await host.captureTimeline();
      const source = camera ? cameraSource() : (loadedSources == null ? void 0 : loadedSources.game) || main;
      if (!source) throw Error(camera && s.camSource === "Separater Clip" ? "Zuerst \u201EAuswahl als Facecam\u201C verwenden." : "Zuerst den Gameplay-Clip \xFCbernehmen.");
      if (area.firstChild) {
        area.replaceChildren();
        return;
      }
      el("p", area, camera ? "Im Quellbild ein Rechteck um die Kamera ziehen." : "Im Quellbild ein Rechteck um die gew\xFCnschten Items ziehen.");
      const stage = el("div", area);
      stage.className = "item-source";
      stage.style.aspectRatio = source.w + " / " + source.h;
      const video = el("video", stage);
      video.muted = true;
      video.preload = "auto";
      video.draggable = false;
      const mark = el("div", stage);
      mark.className = "item-mark";
      function paint(l, t, r, b) {
        Object.assign(mark.style, { left: l + "%", top: t + "%", width: r - l + "%", height: b - t + "%", borderColor: camera ? s.borderColor : s.itemColor });
      }
      function original() {
        if (camera) paint(100 * s.cx, 100 * s.cy, 100 * (s.cx + s.cw), 100 * (s.cy + s.ch));
        else paint(s.itemLeft, s.itemTop, 100 - s.itemRight, 100 - s.itemBottom);
      }
      original();
      const seek = input(row(area, "Vorschaubild w\xE4hlen"), source.start || 0, "Zeit im Quellclip");
      seek.type = "range";
      seek.min = source.start || 0;
      seek.max = source.end;
      seek.step = 1 / (source.fps || 30);
      seek.value = String(source.start || 0);
      seek.addEventListener("input", () => {
        if (video.readyState >= 1) video.currentTime = Number(seek.value);
      });
      video.addEventListener("loadedmetadata", () => {
        video.currentTime = source.start || 0;
      });
      video.addEventListener("error", () => {
        area.replaceChildren();
        el("p", area, "Das Panel kann dieses Video nicht anzeigen. Den Ausschnitt \xFCber die vier Pixelwerte einstellen.");
      }, { once: true });
      const still = source.sequence ? source.preview : source.path;
      if (!still || /^sequence:/i.test(still)) {
        area.replaceChildren();
        el("p", area, "F\xFCr diese Timeline gibt es kein Vorschauvideo. Den Ausschnitt \xFCber die vier Pixelwerte einstellen.");
        return;
      }
      if (source.sequence) {
        seek.min = source.previewStart || 0;
        seek.max = source.previewEnd || source.end;
        seek.value = String(source.previewStart || 0);
      }
      video.addEventListener("loadedmetadata", () => {
        if (source.sequence) video.currentTime = source.previewStart || 0;
      });
      video.src = require_bridge().mediaURL(still);
      let anchor = null, pointer = null;
      const point = (e) => {
        const r = stage.getBoundingClientRect();
        return [bounded(100 * (e.clientX - r.left) / r.width, 0, 100), bounded(100 * (e.clientY - r.top) / r.height, 0, 100)];
      };
      function rect(e) {
        const [x, y] = point(e);
        return [Math.min(anchor[0], x), Math.min(anchor[1], y), Math.max(anchor[0], x), Math.max(anchor[1], y)];
      }
      stage.onpointerdown = (e) => {
        if (e.button !== 0 || anchor || video.readyState < 2) return;
        e.preventDefault();
        anchor = point(e);
        pointer = e.pointerId;
        stage.setPointerCapture(pointer);
      };
      stage.onpointermove = (e) => {
        if (anchor && pointer === e.pointerId) paint(...rect(e));
      };
      stage.onpointercancel = stage.onlostpointercapture = () => {
        anchor = null;
        original();
      };
      stage.onpointerup = (e) => {
        if (!anchor || pointer !== e.pointerId) return;
        const [l, t, r, b] = rect(e);
        anchor = null;
        if (r - l < 0.1 || b - t < 0.1) {
          original();
          return;
        }
        if (camera) Object.assign(s, { cam: true, cx: l / 100, cy: t / 100, cw: (r - l) / 100, ch: (b - t) / 100 });
        else Object.assign(s, { itemOn: true, itemLeft: l, itemTop: t, itemRight: 100 - r, itemBottom: 100 - b });
        refresh();
        render();
        status(camera ? "Facecam-Ausschnitt \xFCbernommen." : "Item-Bereich \xFCbernommen. Position und Gr\xF6\xDFe stehen im Feintuning.");
      };
    });
  }
  function cameraCrop(body) {
    el("h3", body, "Ausschnitt aus dem Kamerabild");
    const src = dims(cameraSource()), axis = [src.SW, src.SH, src.SW, src.SH];
    const hint = el("p", body, "Pixel im Quellvideo " + src.SW + " \xD7 " + src.SH + (cameraSource() ? "" : " (Annahme, bis ein Clip \xFCbernommen ist)"));
    hint.className = "hint";
    const values = [s.cx, s.cy, 1 - s.cx - s.cw, 1 - s.cy - s.ch];
    const labels = ["Links", "Oben", "Rechts", "Unten"];
    const ranges = [];
    const controls = labels.map((label, i) => {
      const text = "Facecam-Crop " + label + " (px)";
      const r = row(body, text);
      const val = units.round(values[i] * axis[i]);
      const field = input(r, val, text);
      const range = el("input", r);
      range.type = "range";
      range.min = "0";
      range.max = String(Math.max(1, Math.floor(axis[i] * 0.95)));
      range.step = "1";
      range.value = String(val);
      range.setAttribute("aria-label", text + " Regler");
      range.oninput = () => {
        field.value = range.value;
        applyCrop();
      };
      ranges.push(range);
      const resetBtn = btn(r, "\u21BA", () => {
        field.value = "0";
        range.value = "0";
        applyCrop();
      });
      resetBtn.className = "ghost reset-field";
      resetBtn.title = text + " zur\xFCcksetzen";
      resetBtn.setAttribute("aria-label", text + " zur\xFCcksetzen");
      return field;
    });
    controls.forEach((field, i) => scrub(field, 0, () => {
      const opposite = Number(controls[(i + 2) % 4].value.replace(",", "."));
      return Number.isFinite(opposite) ? Math.max(0, axis[i] * 0.999 - opposite) : axis[i] * 0.999;
    }, 1));
    const applyCrop = () => {
      const [left, top, right, bottom] = controls.map((f, i) => f.value.trim() ? Number(f.value.replace(",", ".")) / axis[i] : NaN);
      controls.forEach((f, i) => {
        if (ranges[i]) ranges[i].value = String(Math.max(0, Number(f.value.replace(",", ".")) || 0));
      });
      Object.assign(s, { cx: left, cy: top, cw: +(1 - left - right).toFixed(12), ch: +(1 - top - bottom).toFixed(12) });
      try {
        if ([left, top, right, bottom].some((v) => !Number.isFinite(v) || v < 0) || s.cw < 1e-3 || s.ch < 1e-3)
          throw Error("Je Richtung mindestens 0,1 % des Kamerabildes stehen lassen.");
        refresh();
        status("Facecam-Ausschnitt gespeichert.");
      } catch (e) {
        status(e.message, true);
      }
    };
    controls.forEach((f) => f.addEventListener("input", applyCrop));
    btn(body, "Ganzes Kamerabild verwenden", () => {
      Object.assign(s, { cx: 0, cy: 0, cw: 1, ch: 1 });
      refresh();
      render();
    });
  }
  function pickProfile(body) {
    const r = row(body, "OBS-Profil"), name = input(r, "", "Profilname");
    name.placeholder = "Profilname";
    btn(body, "OBS-Bereich speichern", () => {
      if (!name.value.trim()) throw Error("Zuerst im Feld \u201EOBS-Profil\u201C einen Profilnamen eingeben.");
      const n = store.nameOf(name.value);
      model.validate(s);
      const v = { name: n, rect: [s.cx, s.cy, s.cw, s.ch], ratio: s.camRatio, placement: { camX: s.camX, camY: s.camY, camSize: s.camSize } };
      const old = store.find(db.profiles, n);
      if (old) Object.assign(old, v);
      else db.profiles.push(v);
      store.persist(db);
      render();
      status("OBS-Profil gespeichert: " + n);
    });
    for (const p of db.profiles) {
      const line = el("div", body);
      line.className = "row";
      btn(line, p.name, () => {
        [s.cx, s.cy, s.cw, s.ch] = p.rect;
        s.camRatio = p.ratio;
        if (p.placement) Object.assign(s, p.placement);
        refresh();
        render();
      });
      const del = btn(line, "\u2715", () => {
        db.profiles = db.profiles.filter((x) => x !== p);
        store.persist(db);
        render();
        status("OBS-Profil gel\xF6scht: " + p.name);
      });
      del.className = "ghost";
      del.title = "OBS-Profil \u201E" + p.name + "\u201C l\xF6schen";
      del.setAttribute("aria-label", "OBS-Profil " + p.name + " l\xF6schen");
    }
  }
  async function pickLogo() {
    const file = await fs.getFileForOpening({ types: ["png"] });
    if (!file) return;
    const data = new DataView(
      await file.read({ format: storage.formats.binary })
    );
    if (data.byteLength < 24 || data.getUint32(0) !== 2303741511 || data.getUint32(12) !== 1229472850)
      throw Error("Ung\xFCltiges PNG.");
    Object.assign(s, {
      logo: file.nativePath,
      logoW: data.getUint32(16),
      logoH: data.getUint32(20),
      brandType: "PNG-Logo"
    });
    refresh();
    render();
  }
  function saveNamedPreset(value) {
    commitTitle();
    const name = store.nameOf(value), entry = store.find(db.entries, name);
    if (!entry) chosen = store.add(db.entries, name, s);
    else {
      if (entry.name !== chosen) throw Error("Zum \xDCberschreiben zuerst dieses Preset laden.");
      entry.settings = model.validate(s);
      chosen = entry.name;
    }
  }
  function library(body) {
    const select = el("select", row(body, "Aktives Preset"));
    select.setAttribute("aria-label", "Aktives Preset");
    el("option", select, "Kein gespeichertes Preset").value = "";
    for (const entry of db.entries) el("option", select, entry.name).value = entry.name;
    select.value = chosen;
    select.onchange = () => run(() => {
      const entry = store.find(db.entries, select.value);
      chosen = (entry == null ? void 0 : entry.name) || "";
      if (entry) s = model.validate(entry.settings);
      done(entry ? "Preset geladen: " + chosen : "Preset-Auswahl aufgehoben.", !!entry);
    });
    const r = row(body, "Presetname"), name = input(r, chosen, "Presetname");
    const actions = el("div", body);
    actions.className = "tools";
    function selected() {
      const entry = store.find(db.entries, chosen);
      if (!entry) throw Error("Zuerst ein gespeichertes Preset laden.");
      return entry;
    }
    function done(msg, changed = false) {
      refresh(changed);
      render();
      status(msg);
    }
    btn(actions, "Speichern", () => {
      saveNamedPreset(name.value);
      done("Preset gespeichert.");
    });
    btn(actions, "Umbenennen", () => {
      chosen = store.rename(db.entries, selected().name, name.value);
      done("Preset umbenannt.");
    });
    btn(actions, "Duplizieren", () => {
      const e = selected();
      chosen = store.add(
        db.entries,
        name.value === chosen ? chosen + " Kopie" : name.value,
        e.settings
      );
      s = model.validate(e.settings);
      done("Kopie gespeichert.", true);
    });
    btn(actions, "L\xF6schen", () => {
      const e = selected();
      db.entries.splice(db.entries.indexOf(e), 1);
      chosen = "";
      done("Preset gel\xF6scht.");
    });
    btn(body, "JSON importieren", async () => {
      const f = await fs.getFileForOpening({ types: ["json"] });
      if (!f) return;
      s = store.unpack(await f.read());
      chosen = "";
      done("Import geladen. Mit Namen speichern.", true);
    });
    btn(body, "JSON exportieren", async () => {
      const raw = store.pack(s), f = await fs.getFileForSaving((chosen || s.layout) + ".json", {
        types: ["json"]
      });
      if (f) await f.write(raw);
    });
    btn(body, "Layout zur\xFCcksetzen", () => {
      s = store.withDefaults(db, model.preset(s.layout));
      chosen = "";
      done("Layout zur\xFCckgesetzt.", true);
    });
  }
  function stylePresets(body, kind) {
    const list = db.styles[kind];
    el("h3", body, kind + "-Presets");
    const name = input(row(body, "Presetname"), "", kind + "-Presetname");
    btn(body, "Als Preset speichern (wird Standard)", () => {
      const n = store.nameOf(name.value), values = store.pickStyle(kind, model.validate(s)), old = store.find(list, n);
      if (old) old.values = values;
      else list.push({ name: n, values });
      db.defaults[kind] = (old || list[list.length - 1]).name;
      store.persist(db);
      render();
      status(kind + "-Preset gespeichert und als Standard gesetzt: " + n);
    });
    for (const entry of list) {
      const line = el("div", body);
      line.className = "preset-row";
      const standard = db.defaults[kind] === entry.name;
      btn(line, (standard ? "\u2605 " : "") + entry.name, () => {
        Object.assign(s, entry.values);
        refresh();
        render();
        status(kind + "-Preset geladen: " + entry.name);
      }, standard ? "active" : "");
      btn(line, standard ? "Standard" : "Als Standard", () => {
        if (standard) delete db.defaults[kind];
        else db.defaults[kind] = entry.name;
        store.persist(db);
        render();
      }, "small");
      btn(line, "\u2715", () => {
        list.splice(list.indexOf(entry), 1);
        if (standard) delete db.defaults[kind];
        store.persist(db);
        render();
        status(kind + "-Preset gel\xF6scht: " + entry.name);
      }, "small");
    }
  }
  function waitFor(video, event, ms) {
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(Error("Das Video antwortet nicht. Auto-Korrektur abgebrochen.")), ms);
      video.addEventListener(event, () => {
        clearTimeout(timer);
        ok();
      }, { once: true });
      video.addEventListener("error", () => {
        clearTimeout(timer);
        fail(Error("Das Panel kann dieses Video nicht lesen. Werte manuell einstellen."));
      }, { once: true });
    });
  }
  async function sampleFrames(source) {
    const file = source.sequence ? source.preview : source.path;
    if (!file || /^sequence:/i.test(file)) throw Error("F\xFCr die Auto-Korrektur fehlt ein lesbarer Videoclip in der Quelle.");
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = require_bridge().mediaURL(file);
    await waitFor(video, "loadeddata", 1e4);
    const from = source.sequence ? source.previewStart || 0 : source.start, to = source.sequence ? source.previewEnd || video.duration : source.end;
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 108;
    const ctx = canvas.getContext("2d", { willReadFrequently: true }), frames = [];
    try {
      for (let k = 0; k < 6; k++) {
        video.currentTime = from + (to - from) * (k + 0.5) / 6;
        await waitFor(video, "seeked", 6e3);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        frames.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
      }
    } catch (e) {
      if (e && e.name === "SecurityError") throw Error("Premiere-Panel darf das Video nicht auslesen. Premiere nach dem Update neu starten.");
      throw e;
    } finally {
      video.removeAttribute("src");
      video.load();
    }
    return frames;
  }
  async function autoColor() {
    const source = (loadedSources == null ? void 0 : loadedSources.game) || main;
    if (!source) throw Error("Zuerst die Timeline oder einen Clip \xFCbernehmen.");
    status("Auto-Korrektur: Einzelbilder auswerten \u2026");
    const values = color.autoLook(color.analyze(await sampleFrames(source)));
    Object.assign(s, values, { lcOn: true });
    open.add("Farbkorrektur");
    refresh();
    render();
    status("Auto-Korrektur gesetzt: " + color.describe(values) + ". Unten von Hand nachjustieren.");
  }
  function colorIntro(body) {
    const hint = el("p", body, "Auto wertet Einzelbilder der Quelle aus (Helligkeit, Kontrast, Farbstich, S\xE4ttigung) und setzt die Regler. Danach unten von Hand nachjustieren. In Premiere wird daf\xFCr \u201ELumetri-Farbe\u201C angelegt.");
    hint.className = "hint";
    btn(body, "Auto-Korrektur", autoColor, "primary");
    el("h3", body, "Looks");
    const looks = el("div", body);
    looks.className = "tools";
    for (const [name, values] of Object.entries(color.looks))
      btn(looks, name, () => {
        Object.assign(s, values, { lcOn: true });
        refresh();
        render();
        status("Look \u201E" + name + "\u201C gesetzt.");
      });
  }
  function lookOptions() {
    const select = by("look");
    select.innerHTML = "";
    el("option", select, "Aktuelle Einstellungen").value = "";
    for (const [label, prefix, names] of [
      ["Gespeicherte Presets", "preset:", db.entries.map((entry) => entry.name)],
      ["Layouts", "layout:", Object.keys(model.layouts)]
    ]) {
      if (!names.length) continue;
      const group = el("optgroup", select);
      group.label = label;
      for (const name of names) el("option", group, name).value = prefix + name;
    }
  }
  function candidate() {
    const value = by("look").value;
    if (value.startsWith("preset:")) {
      const entry = store.find(db.entries, value.slice(7));
      return { name: entry.name, settings: model.validate(entry.settings) };
    }
    if (value.startsWith("layout:")) {
      commitTitle();
      const name = value.slice(7);
      const keep = [
        ...model.styleKeys.Textstil,
        ...model.styleKeys.Farbkorrektur,
        ...model.groups.Branding.map((f) => f[0]),
        ...model.groups.Ausgabe.map((f) => f[0]),
        "title",
        "text"
      ];
      const settings = name === s.layout ? { ...s } : Object.assign(
        model.preset(name),
        Object.fromEntries(keep.map((key) => [key, s[key]]))
      );
      return { name: "", settings: { ...settings, shortForm: true } };
    }
    return { name: chosen, settings: s };
  }
  function commitTitle() {
    if (!titleDraft || titleDraft.owner !== s) return;
    const { text, size } = titleDraft;
    model.validate({ ...s, text, size });
    Object.assign(s, { text, size });
    titleDraft = null;
  }
  function showLook() {
    if (titleDraft && titleDraft.owner !== s) titleDraft = null;
    const state = titleDraft ? { ...s, text: titleDraft.text, size: titleDraft.size } : s;
    by("titlePixels").textContent = state.size + " px";
    by("titleSize").value = state.size;
    by("applyTitle").disabled = !s.title || !titleDraft;
    by("titleSize").disabled = !s.title;
    preview(state, (loadedSources == null ? void 0 : loadedSources.game) || main, state.camSource === "Separater Clip" ? (loadedSources == null ? void 0 : loadedSources.camera) || cam : (loadedSources == null ? void 0 : loadedSources.game) || main);
  }
  var toneChoices = /* @__PURE__ */ new Map();
  var toneChoice = () => toneChoices.get(tone.sourceKey(main)) || tone.detect(main == null ? void 0 : main.audioLayout);
  function toneSplit() {
    if (!s.shortForm || s.audio !== "Quelle" || !(main == null ? void 0 : main.channels) || tone.detect(main.audioLayout).mode === "whole") return null;
    return tone.validate(toneChoice(), main.audioLayout);
  }
  function renderTone() {
    const box = by("audioTracks"), layout = main == null ? void 0 : main.audioLayout;
    box.textContent = "";
    box.hidden = !s.shortForm || s.audio !== "Quelle" || !(main == null ? void 0 : main.channels) || tone.detect(layout).mode === "whole";
    if (box.hidden) return;
    const choice = toneChoice();
    el("strong", box, "Tonspuren");
    const pickTrack = (id, label, options, value, change) => {
      const wrap = el("label", box, label + " "), select = el("select", wrap);
      select.id = id;
      for (const [v, text] of options) select.add(new Option(text, v));
      select.value = value;
      select.onchange = () => {
        var _a;
        toneChoices.set(tone.sourceKey(main), change(select.value));
        renderTone();
        (_a = by(id)) == null ? void 0 : _a.focus();
      };
    };
    const tracks = layout.occupied.map((n) => [String(n), tone.label(n)]);
    pickTrack(
      "voiceTrack",
      "Stimme",
      [...choice.mode === "ask" ? [["", "Bitte w\xE4hlen \u2026"]] : [], ...tracks, ["whole", "Gesamtton (nicht trennen)"]],
      choice.mode === "split" ? String(choice.voice) : choice.mode === "whole" ? "whole" : "",
      (v) => v === "" ? { mode: "ask" } : v === "whole" ? { mode: "whole" } : { mode: "split", voice: Number(v), mix: Number.isInteger(choice.mix) && choice.mix !== Number(v) ? choice.mix : null }
    );
    if (choice.mode === "split")
      pickTrack(
        "mixTrack",
        "Stream Mix",
        [["", "Keine Spur"], ...tracks.filter(([v]) => Number(v) !== choice.voice)],
        Number.isInteger(choice.mix) ? String(choice.mix) : "",
        (v) => ({ ...choice, mix: v === "" ? null : Number(v) })
      );
    el("small", box, tone.describe(choice, layout));
  }
  function render() {
    const { W, H } = model.dimensions(s);
    renderTone();
    by("summary").textContent = (main ? main.name : "Markierter Clip") + (s.shortForm ? ((main == null ? void 0 : main.sequence) ? " \xB7 Timeline \u2192 " : " \xB7 Replay + ") + (chosen || s.layout) + " \xB7 " + W + " \xD7 " + H : " \xB7 Replay im Quellformat");
    by("generate").textContent = !main || main.sequence ? "Short aus Timeline erstellen" : s.shortForm ? "Replay + Short erstellen" : "Replay erstellen";
    by("shortForm").checked = s.shortForm;
    by("shortControls").hidden = !s.shortForm;
    by("settings").hidden = !s.shortForm;
    by("aspect").value = s.aspect;
    by("withTitle").checked = s.title;
    by("hookText").value = (titleDraft == null ? void 0 : titleDraft.owner) === s ? titleDraft.text : s.text;
    by("hookText").disabled = !s.title;
    lookOptions();
    by("look").value = chosen ? "preset:" + chosen : "";
    by("hudName").placeholder = chosen || "Neues Preset";
    if (!by("hudPickers").children.length) {
      sourcePicker(by("hudPickers"), true);
      sourcePicker(by("hudPickers"), false);
    }
    const fineScroll = by("fine").scrollTop;
    const panelScroll = by("panel").scrollTop;
    const settingsFrag = document.createDocumentFragment();
    for (const [name, fields] of Object.entries(model.groups)) {
      const drawFields = (body) => {
        const crop = ["Gameplay", "Item-Box", "Facecam"].includes(name) ? focusLayout.crop(body, name) : null;
        if (name === "Item-Box" || name === "Facecam") sourcePicker(crop, name === "Facecam");
        if (name === "Facecam") cameraCrop(crop);
        if (name === "Farbkorrektur") colorIntro(body);
        fields.filter((f) => !["cx", "cy", "cw", "ch", "logo", "logoW", "logoH", "aspect", "shortForm", "title", "text"].includes(f[0])).filter(([key]) => !key.startsWith("brandText") || s.brandType === "Benutzername").filter(([key]) => key !== "brandTextSize").filter(([key]) => !["bgTint", "bgTintAmount"].includes(key) || s.bg === "Gameplay Blur").filter((f) => !needs[f[0]] || s[needs[f[0]]]).forEach((f) => {
          if (headings[f[0]]) el("h3", body, headings[f[0]]);
          const edge = /^(left|right|top|bottom|itemLeft|itemRight|itemTop|itemBottom)$/.test(f[0]);
          textField(crop && edge ? crop : body, f);
        });
        if (crop) body.appendChild(crop);
        if (name === "Textstil" || name === "Farbkorrektur") stylePresets(body, name);
        if (name === "Gameplay")
          btn(body, "Horizontal zentrieren", () => {
            s.gameX = 50;
            refresh();
            render();
          });
        if (name === "Gameplay")
          btn(body, "Leinwandmitte", () => {
            s.gameX = 50;
            s.gameY = 50;
            refresh();
            render();
          });
        if (name === "Facecam") {
          btn(body, "Auswahl als Facecam", async () => {
            cam = await host.capture();
            if (loadedSources) loadedSources.camera = cam;
            Object.assign(s, {
              cam: true,
              camSource: "Separater Clip"
            });
            refresh();
            render();
          });
          if (cam) el("p", body, sourceInfo(cam));
          pickProfile(body);
        }
        if (name === "Ausgabe") {
          btn(body, "Auswahl als Zusatzton A2", async () => {
            audio = await host.capture(true);
            render();
          });
          if (audio) {
            el("p", body, sourceInfo(audio));
            btn(body, "Zusatzton entfernen", () => {
              audio = null;
              render();
            });
          }
          btn(body, "Medienordner w\xE4hlen", async () => {
            await folder(true);
          });
          btn(body, "Medienordner aufr\xE4umen", async () => {
            status(await host.cleanMedia());
          });
        }
        if (name === "Branding") {
          btn(body, "PNG-Logo w\xE4hlen", pickLogo);
          if (s.logo) el("p", body, s.logo);
        }
        if (name === "Titel")
          btn(
            body,
            "Text & Stil im aktiven Short aktualisieren",
            async () => status(await host.updateHook(model.validate(s)))
          );
      };
      if (name === "Ausgabe") {
        const output = document.createDocumentFragment();
        drawFields(output);
        by("outputSettings").replaceChildren(output);
      } else fold(settingsFrag, name, drawFields);
    }
    by("settings").replaceChildren(settingsFrag);
    require_workspace().fineGroups(by("settings"));
    const presetsFrag = document.createDocumentFragment();
    library(presetsFrag);
    by("presets").replaceChildren(presetsFrag);
    by("fine").scrollTop = fineScroll;
    by("panel").scrollTop = panelScroll;
    syncFieldResets();
    showLook();
  }
  function setFine(expanded) {
    by("fine").hidden = !expanded;
    by("fineButton").setAttribute("aria-expanded", String(expanded));
    by("fineButton").textContent = expanded ? "Feintuning schlie\xDFen" : "Feintuning \xF6ffnen";
    by("columns").classList.toggle("expanded", expanded);
  }
  async function folder(force = false) {
    const key = "trippy.assets.token", token = localStorage.getItem(key);
    if (token && !force) {
      try {
        return await fs.getEntryForPersistentToken(token);
      } catch (e) {
        status("Medienordner erneut ausw\xE4hlen.");
      }
    }
    if (!force) return host.defaultFolder(main.projectId);
    status("Ordnerauswahl ge\xF6ffnet. Bitte den Ordner best\xE4tigen oder den Dialog abbrechen.");
    const f = await fs.getFolder();
    if (!f) {
      status("Ordnerauswahl abgebrochen.");
      return null;
    }
    localStorage.setItem(key, await fs.createPersistentToken(f));
    status("Medienordner: " + f.nativePath);
    return f;
  }
  async function init() {
    var _a;
    if (initialized || !by("panel")) return;
    initialized = true;
    const screen = by("screen");
    drag(screen, (event) => {
      const item = event.target.closest(".item-drag");
      if (!item && !event.target.closest(".facecam-drag") || busy) return;
      const [x, y] = item ? ["itemX", "itemY"] : ["camX", "camY"];
      const width = screen.clientWidth, height = screen.clientHeight;
      if (!width || !height) return;
      const startX = s[x], startY = s[y];
      return (dx, dy) => {
        var _a2;
        s[x] = bounded(startX + 100 * dx / width, -100, 200);
        s[y] = bounded(startY + 100 * dy / height, -100, 200);
        for (const key of [x, y]) {
          const field = by("settings").querySelector('[data-setting="' + key + '"]');
          if (field) {
            const displayVal = String(units.toDisplay(key, s[key], dims()));
            field.value = displayVal;
            const range = (_a2 = field.closest(".field")) == null ? void 0 : _a2.querySelector('input[type="range"]');
            if (range) range.value = displayVal;
          }
        }
        try {
          refresh();
        } catch (e) {
          status(e.message, true);
        }
      };
    });
    for (const ratio of model.fields.find((f) => f[0] === "aspect")[3]) el("option", by("aspect"), ratio);
    for (const [id, key] of [["aspect", "aspect"], ["shortForm", "shortForm"], ["withTitle", "title"]]) {
      by(id).onchange = () => {
        s[key] = by(id).type === "checkbox" ? by(id).checked : by(id).value;
        try {
          refresh();
          render();
        } catch (e) {
          status(e.message, true);
        }
      };
    }
    by("hookText").oninput = by("titleSize").oninput = () => {
      titleDraft = { owner: s, text: by("hookText").value, size: Number(by("titleSize").value) };
      try {
        showLook();
      } catch (e) {
        status(e.message, true);
      }
    };
    by("applyTitle").onclick = () => run(async () => {
      commitTitle();
      refresh();
      render();
      if (live.bound) await live.flush();
      else status("Titel im Panel \xFCbernommen.");
    });
    try {
      db = store.read();
      s = db.last;
      chosen = ((_a = db.entries.find((e) => e.name === db.activePreset)) == null ? void 0 : _a.name) || "";
      if (!("activePreset" in db)) {
        const matches = db.entries.filter((e) => JSON.stringify(e.settings) === JSON.stringify(s));
        if (matches.length === 1) chosen = matches[0].name;
      }
      by("confirmLook").onclick = () => run(() => {
        const next = candidate();
        if (next.settings !== s) {
          s = next.settings;
          chosen = next.name;
          refresh();
        }
        render();
        status("Vorlage geladen: " + (chosen || s.layout));
      });
      by("saveHud").onclick = () => run(() => {
        saveNamedPreset(by("hudName").value || chosen);
        save();
        render();
        by("hudName").value = "";
        status("UI-Bereiche als Preset gespeichert: " + chosen);
      });
      focusLayout.mount(setFine, render);
      render();
      if (db.notice) {
        const notice = db.notice;
        delete db.notice;
        store.persist(db);
        status(notice);
      }
    } catch (e) {
      status("Startfehler: " + e.message, true);
      return;
    }
    async function takeSource(filename = "", timeline = false) {
      const c = timeline ? await host.captureTimeline() : await host.capture(false, filename);
      if (c.sequence && !s.shortForm) {
        s.shortForm = true;
        save();
      }
      if ((main == null ? void 0 : main.projectId) !== c.projectId) {
        cam = null;
        audio = null;
      }
      live.bind(null);
      main = c;
      loadedSources = null;
      by("project").textContent = c.projectName + " \xB7 " + c.seqName;
      by("source").textContent = sourceInfo(c);
      render();
      status(c.sequence ? "Timeline \xFCbernommen: " + c.name + ". Die Sequenz wird verschachtelt in den Short gelegt." : "Quellclip \xFCbernommen.");
    }
    by("timeline").onclick = () => run(() => takeSource("", true));
    by("capture").onclick = () => run(() => takeSource());
    by("browseClip").onclick = () => run(async () => {
      var _a2, _b;
      status("Videodatei auf diesem Rechner ausw\xE4hlen \u2026");
      const chooser = (_a2 = window.cep) == null ? void 0 : _a2.fs;
      let filename;
      if (chooser == null ? void 0 : chooser.showOpenDialog) {
        const result = chooser.showOpenDialog(false, false, "Gameplay-Clip ausw\xE4hlen", "", []);
        filename = result.err ? await call("pick", "video") : (_b = result.data) == null ? void 0 : _b[0];
      } else filename = await call("pick", "video");
      if (!filename) {
        status("Dateiauswahl abgebrochen.");
        return;
      }
      await takeSource(filename);
    });
    by("loadShort").onclick = () => run(async () => {
      var _a2;
      const c = await update.context();
      loadedSources = { game: c.clip("v" + (c.T.game + 1)), camera: c.old.camSource === "Separater Clip" ? c.clip("v" + (c.T.face + 1)) : null };
      live.bind(c.p);
      s = c.old;
      chosen = ((_a2 = db.entries.find((e) => e.name === localStorage.getItem("trippy.preset." + c.p.id + "." + c.p.seqId))) == null ? void 0 : _a2.name) || "";
      refresh(false);
      render();
      status("Einstellungen geladen: " + c.p.seqName);
    });
    by("generate").addEventListener(
      "click",
      () => run(async () => {
        commitTitle();
        if (!main || main.sequence) {
          status("Aktive Timeline aus Premiere \xFCbernehmen \u2026");
          const current = await host.captureTimeline();
          if (main && main.projectId !== current.projectId) {
            cam = null;
            audio = null;
          }
          main = current;
          loadedSources = null;
          if (!s.shortForm) {
            s.shortForm = true;
            save();
          }
          by("source").textContent = sourceInfo(main);
          render();
        }
        const split = toneSplit();
        status((chosen || s.layout) + " \xB7 Medienordner vorbereiten \u2026");
        const settings = model.validate(s), target = await folder();
        live.bind(null);
        const result = await host.generate(settings, main, cam, audio, target, status, chosen, split);
        live.bind(result.target);
        if (result.target) localStorage.setItem("trippy.preset." + result.target.id + "." + result.target.seqId, chosen);
        loadedSources = null;
        render();
        status(result.message);
      })
    );
    const effectsTab = require_effects_tab().initEffectsTab({
      root: by("effects"),
      status,
      run
    });
    require_voice_tab().init(by("effects"), status, run);
    const assets = require_assets_tab().init(by("assets"), status, run);
    const longform = require_longform_tab().init(by("longform"), status, run, () => s);
    require_music_tab().init(by("music"), status, run);
    const memes = require_memes().init(by("memes"), status, run);
    const sounds = require_sounds().init(by("sounds"), status, run);
    const exportOptions = require_export_presets().init(by, status);
    by("exportShort").onclick = () => run(async () => {
      await memes.flush();
      await assets.flush();
      status("MP4-Export vorbereiten \u2026");
      status(await host.exportShort(by("startQueue").checked, exportOptions()));
    });
    require_workspace().libraries();
    const tabs = Array.from(document.querySelectorAll("#tabs [role=tab]"));
    for (const tab of tabs) {
      tab.onclick = () => {
        for (const button of tabs) {
          const active = button === tab;
          button.classList.toggle("active", active);
          button.setAttribute("aria-selected", String(active));
          by(button.getAttribute("aria-controls")).hidden = !active;
        }
        if (tab.id === "tabAssets") assets.show();
        if (tab.id === "tabLongform") longform.show();
        memes.setVisible(tab.id === "tabMemes");
        sounds.setVisible(tab.id === "tabSounds");
        if (tab.id === "tabEffects") effectsTab.onShow();
      };
    }
    by("project").textContent = "Projekt wird beim \xDCbernehmen des Quellclips gepr\xFCft.";
  }
  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
})();
