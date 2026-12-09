(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // outputs/trippy-studio/presets/layouts.json
  var require_layouts = __commonJS({
    "outputs/trippy-studio/presets/layouts.json"(exports, module) {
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

  // outputs/trippy-studio/src/model.js
  var require_model = __commonJS({
    "outputs/trippy-studio/src/model.js"(exports, module) {
      var layouts = require_layouts();
      var groups = {
        Ausgabe: [
          ["width", "Breite (9:16)", 1080, [1080, 1440, 2160]],
          ["fps", "Bilder/s", "60", ["Auto", "30", "60"]],
          ["audio", "Hauptaudio", "Quelle", ["Quelle", "Stumm"]]
        ],
        Gameplay: [
          ["zoom", "Zoom (%)", 120, 10, 500],
          ["gameX", "Mitte X (%)", 50, -100, 200],
          ["gameY", "Mitte Y (%)", 62, -100, 200],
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
          ["cx", "Quelle links (0\u20131)", 0.02, 0, 0.999],
          ["cy", "Quelle oben (0\u20131)", 0.03, 0, 0.999],
          ["cw", "Quellbreite (0\u20131)", 0.25, 1e-3, 1],
          ["ch", "Quellh\xF6he (0\u20131)", 0.25, 1e-3, 1],
          [
            "camRatio",
            "Bildformat",
            "Quelle",
            ["Quelle", "16:9", "4:3", "1:1", "9:16"]
          ],
          ["camSize", "Breite (%)", 68, 2, 200],
          ["camX", "Mitte X (%)", 50, -100, 200],
          ["camY", "Mitte Y (%)", 22, -100, 200],
          ["border", "Rahmen (px bei 1080)", 0, 0, 40],
          ["borderColor", "Rahmenfarbe", "#8B5CF6"]
        ],
        Hintergrund: [
          [
            "bg",
            "Hintergrund",
            "Gameplay Blur",
            ["Aus", "Gameplay Blur", "Schwarz", "Violett", "Farbe"]
          ],
          ["bgColor", "Eigene Farbe", "#19191F"],
          ["bgZoom", "F\xFCllzoom (%)", 100, 100, 300],
          ["blur", "Unsch\xE4rfe (%)", 45, 0, 100],
          ["brightness", "Helligkeit (%)", 78, 0, 100],
          ["opacity", "Deckkraft (%)", 100, 0, 100]
        ],
        Titel: [
          ["title", "Hook aktiv", true],
          ["text", "Titeltext", "#1 VIN LARPER"],
          ["size", "Schriftgr\xF6\xDFe (px bei 1080)", 74, 8, 240],
          ["ink", "Schriftfarbe", "#FFFFFF"],
          ["strokeColor", "Konturfarbe", "#000000"],
          ["stroke", "Kontur (px bei 1080)", 4, 0, 20],
          ["plate", "Hinterlegung", true],
          ["plateColor", "Hintergrundfarbe", "#6D28D9"],
          ["titleX", "Mitte X (%)", 50, -100, 200],
          ["titleY", "Mitte Y (%)", 37, -100, 200],
          ["full", "Gesamter Clip", false],
          ["seconds", "Einstieg (s)", 3, 0.05, 120]
        ],
        Branding: [
          ["brand", "Branding aktiv", false],
          ["brandType", "Element", "Benutzername", ["Benutzername", "PNG-Logo"]],
          ["handle", "Benutzername", "@TRIPPYMELO"],
          ["brandSize", "Gr\xF6\xDFe (% der Breite)", 30, 2, 100],
          ["brandX", "Mitte X (%)", 50, -100, 200],
          ["brandY", "Mitte Y (%)", 89, -100, 200],
          ["brandOpacity", "Deckkraft (%)", 80, 0, 100],
          ["logo", "PNG-Dateipfad", ""],
          ["logoW", "Logo-Breite (px)", 512, 1, 32768],
          ["logoH", "Logo-H\xF6he (px)", 512, 1, 32768]
        ]
      };
      var fields = Object.values(groups).flat();
      function preset2(layout3 = "Classic") {
        if (!Object.prototype.hasOwnProperty.call(layouts, layout3))
          throw Error("Unbekanntes Layout.");
        return Object.assign(
          Object.fromEntries(fields.map(([k, , v]) => [k, v])),
          { layout: layout3 },
          layouts[layout3]
        );
      }
      function validate(s) {
        if (!s || typeof s !== "object" || typeof s.layout !== "string")
          throw Error("Einstellungen oder Layout fehlen.");
        const clean = preset2(s.layout);
        for (const [k, label, base, range, max] of fields) {
          const v = s[k];
          if (typeof v !== typeof base || Array.isArray(range) && !range.includes(v) || typeof v === "number" && (!Number.isFinite(v) || typeof range === "number" && (v < range || v > max)) || typeof v === "string" && (v.length > (k === "logo" ? 1024 : 180) || /[\x00-\x1f]/.test(v)) || typeof base === "string" && base.startsWith("#") && base.length === 7 && !/^#[a-f0-9]{6}$/i.test(v))
            throw Error("Ung\xFCltiger Wert f\xFCr " + label + ".");
          clean[k] = v;
        }
        if (clean.left + clean.right >= 100 || clean.top + clean.bottom >= 100)
          throw Error("Gameplay-Crop entfernt das gesamte Bild.");
        if (clean.cx + clean.cw > 1.0000001 || clean.cy + clean.ch > 1.0000001)
          throw Error("Facecam-Quellbereich liegt au\xDFerhalb des Bildes.");
        if (clean.title && !clean.text.trim()) throw Error("Titeltext fehlt.");
        if (clean.brand && clean.brandType === "Benutzername" && !clean.handle.trim())
          throw Error("Benutzername fehlt.");
        return clean;
      }
      function pack(s) {
        return JSON.stringify({ version: 1, settings: validate(s) }, null, 2);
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
      function layout2(s, source, camera) {
        sourceCheck(source);
        s = validate(s);
        const W = s.width, H = W * 16 / 9;
        const game = fit(
          source,
          [
            s.left / 100,
            s.top / 100,
            1 - (s.left + s.right) / 100,
            1 - (s.top + s.bottom) / 100
          ],
          W * s.zoom / 100,
          s.gameX / 100,
          s.gameY / 100,
          W,
          H
        );
        if (!s.lockAspect) {
          game.scaleY = game.scale * s.stretch / 100;
          game.h *= s.stretch / 100;
          game.position[1] = game.y + (game.position[1] - game.y) * s.stretch / 100;
        }
        const c = s.camSource === "Separater Clip" ? camera : source;
        let face = null;
        if (s.cam && c) {
          sourceCheck(c);
          let [x, y, w, h] = [s.cx, s.cy, s.cw, s.ch];
          if (s.camRatio !== "Quelle") {
            const [a, b] = s.camRatio.split(":").map(Number), ratio = a / b;
            const nw = Math.min(w, h * c.h * ratio / c.w), nh = Math.min(h, w * c.w / (ratio * c.h));
            x += (w - nw) / 2;
            y += (h - nh) / 2;
            w = nw;
            h = nh;
          }
          face = fit(
            c,
            [x, y, w, h],
            W * s.camSize / 100,
            s.camX / 100,
            s.camY / 100,
            W,
            H
          );
        }
        const back = fit(
          source,
          [0, 0, 1, 1],
          Math.max(W, H * source.w / source.h) * s.bgZoom / 100,
          0.5,
          0.5,
          W,
          H
        );
        return { W, H, game, face, back };
      }
      module.exports = {
        layouts,
        groups,
        fields,
        preset: preset2,
        validate,
        pack,
        unpack,
        layout: layout2,
        sourceCheck
      };
    }
  });

  // work/offline-entry.js
  var { preset, layout } = require_model();
  var $ = (id) => document.getElementById(id);
  var canvas = $("preview");
  var ctx = canvas.getContext("2d", { alpha: false });
  var video = $("source");
  var form = $("controls");
  var background = document.createElement("canvas");
  background.width = 135;
  background.height = 240;
  var backCtx = background.getContext("2d", { alpha: false });
  var conf;
  var audio;
  var destination;
  var inputURL;
  var renderedURL;
  var recorder;
  var busy = false;
  var frameId = 0;
  var number = (id) => $(id).valueAsNumber;
  function message(text) {
    $("status").textContent = text;
  }
  function applyPreset() {
    conf = preset($("layout").value);
    for (const key of ["zoom", "gameY", "camX", "camY", "camSize", "cx", "cy", "cw", "ch"]) $(key).value = conf[key];
    $("cam").checked = conf.cam;
    $("brand").checked = conf.brand;
    draw();
  }
  function sourceRect() {
    return { w: video.videoWidth, h: video.videoHeight, start: 0, end: video.duration, fps: 60 };
  }
  function paintLayer(layer) {
    const [x, y, w, h] = layer.rect;
    ctx.drawImage(
      video,
      x * video.videoWidth,
      y * video.videoHeight,
      w * video.videoWidth,
      h * video.videoHeight,
      layer.x * canvas.width - layer.w / 2,
      layer.y * canvas.height - layer.h / 2,
      layer.w,
      layer.h
    );
  }
  function draw() {
    if (video.readyState < 2) return;
    const s = { ...conf, cam: $("cam").checked, brand: $("brand").checked };
    for (const key of ["zoom", "gameY", "camX", "camY", "camSize", "cx", "cy", "cw", "ch"]) s[key] = number(key);
    const g = layout(s, sourceRect());
    ctx.fillStyle = "#101014";
    ctx.fillRect(0, 0, g.W, g.H);
    const scale = background.width / g.W, bw = g.back.w * scale, bh = g.back.h * scale;
    backCtx.fillStyle = "#101014";
    backCtx.fillRect(0, 0, background.width, background.height);
    backCtx.filter = "blur(3px) brightness(65%)";
    backCtx.drawImage(video, (background.width - bw) / 2, (background.height - bh) / 2, bw, bh);
    ctx.drawImage(background, 0, 0, g.W, g.H);
    paintLayer(g.game);
    if (g.face) paintLayer(g.face);
    const title = $("title").value.trim();
    if (title && video.currentTime < number("start") + 3) {
      ctx.font = "bold 74px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const w = Math.min(g.W * 0.96, ctx.measureText(title).width + 44), y = s.titleY * g.H / 100;
      ctx.fillStyle = "#6d28d9";
      ctx.fillRect((g.W - w) / 2, y - 54, w, 108);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 7;
      ctx.lineJoin = "round";
      ctx.strokeText(title, g.W / 2, y, w - 32);
      ctx.fillStyle = "#fff";
      ctx.fillText(title, g.W / 2, y, w - 32);
    }
    if (s.brand) {
      ctx.font = "bold 44px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.fillText("@TRIPPYMELO", g.W / 2, g.H * 0.89);
    }
  }
  function redraw() {
    try {
      draw();
    } catch (e) {
      message(e.message);
    }
  }
  function interval() {
    const a = number("start"), b = number("end");
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= a || b > video.duration + 1e-3) throw Error("Start und Ende m\xFCssen innerhalb des Clips liegen. Das Ende muss nach dem Start liegen.");
    return [a, b];
  }
  async function seek(time) {
    if (Math.abs(video.currentTime - time) < 1e-4 && !video.seeking) return;
    await new Promise((ok, fail) => {
      const timer = setTimeout(() => {
        video.removeEventListener("seeked", done);
        fail(Error("Sprung zur Clipposition fehlgeschlagen."));
      }, 8e3);
      function done() {
        clearTimeout(timer);
        ok();
      }
      video.addEventListener("seeked", done, { once: true });
      video.currentTime = time;
    });
  }
  function clearDownload() {
    $("download").hidden = true;
    if (renderedURL) URL.revokeObjectURL(renderedURL);
    renderedURL = null;
  }
  $("file").onchange = () => {
    const f = $("file").files[0];
    if (!f) return;
    video.pause();
    clearDownload();
    $("export").disabled = true;
    if (inputURL) URL.revokeObjectURL(inputURL);
    inputURL = URL.createObjectURL(f);
    video.src = inputURL;
    message("Clip wird ge\xF6ffnet \u2026");
  };
  video.addEventListener("loadeddata", () => {
    if (!Number.isFinite(video.duration)) {
      message("Die Datei meldet keine endliche Laufzeit. Bitte eine MP4-Datei mit bekannter Dauer w\xE4hlen.");
      return;
    }
    $("start").value = 0;
    $("end").value = Math.floor(video.duration * 1e3) / 1e3;
    $("export").disabled = false;
    $("scrub").max = video.duration;
    $("scrub").value = 0;
    redraw();
    message(video.videoWidth + " \xD7 " + video.videoHeight + " \xB7 " + video.duration.toFixed(2) + " Sekunden");
  });
  video.addEventListener("error", () => {
    message("Chrome konnte diese Videodatei nicht lesen. Versuche eine MP4-Datei mit H.264-Video.");
    $("export").disabled = true;
  });
  video.addEventListener("seeked", redraw);
  $("scrub").oninput = () => {
    if (!busy && video.readyState >= 2) video.currentTime = number("scrub");
  };
  form.addEventListener("input", redraw);
  $("layout").onchange = applyPreset;
  $("export").onclick = async () => {
    if (busy) return;
    let stream, canceled = false, failure = null;
    try {
      const [start, end] = interval();
      draw();
      busy = true;
      form.disabled = true;
      $("export").disabled = true;
      $("cancel").hidden = false;
      $("cancel").onclick = () => {
        canceled = true;
        if (recorder?.state === "recording") recorder.stop();
      };
      clearDownload();
      if (!window.MediaRecorder || !canvas.captureStream) throw Error("Diese Datei bitte in Google Chrome \xF6ffnen.");
      if (!audio) {
        audio = new AudioContext();
        destination = audio.createMediaStreamDestination();
        audio.createMediaElementSource(video).connect(destination);
      }
      await audio.resume();
      await seek(start);
      draw();
      if (canceled) return;
      stream = canvas.captureStream(30);
      if ($("sound").checked) stream.addTrack(destination.stream.getAudioTracks()[0].clone());
      const types = $("sound").checked ? ["video/mp4;codecs=avc1.42002a,mp4a.40.2", "video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus"] : ["video/mp4;codecs=avc1.42002a", "video/webm;codecs=vp8", "video/webm;codecs=vp9"];
      for (const mimeType of types) {
        if (!MediaRecorder.isTypeSupported(mimeType)) continue;
        try {
          const candidate = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 11e6 });
          candidate.start(500);
          recorder = candidate;
          break;
        } catch (e) {
          continue;
        }
      }
      if (!recorder) throw Error("Kein passender Video-Encoder in diesem Browser.");
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      const stopped = new Promise((ok) => {
        recorder.onstop = ok;
        recorder.onerror = (e) => {
          failure = e.error || Error("Encoderfehler");
          if (recorder.state !== "inactive") recorder.stop();
          else ok();
        };
      });
      const stop = () => {
        if (recorder?.state === "recording") recorder.stop();
      };
      video.onended = stop;
      const tick = () => {
        if (recorder?.state !== "recording") return;
        try {
          draw();
          message("Export l\xE4uft \xB7 " + Math.min(100, Math.round(100 * (video.currentTime - start) / (end - start))) + " %");
        } catch (e) {
          failure = e;
          stop();
          return;
        }
        if (video.currentTime >= end) stop();
        else frameId = requestAnimationFrame(tick);
      };
      await video.play();
      frameId = requestAnimationFrame(tick);
      await stopped;
      if (failure) throw failure;
      if (canceled) {
        message("Export abgebrochen.");
        return;
      }
      const blob = new Blob(chunks, { type: recorder.mimeType });
      if (!blob.size) throw Error("Der Encoder hat keine Videodaten ausgegeben.");
      renderedURL = URL.createObjectURL(blob);
      const link = $("download");
      link.href = renderedURL;
      link.download = "SHORT_" + $("file").files[0].name.replace(/\.[^.]+$/, "") + "_" + $("layout").value + (blob.type.includes("mp4") ? ".mp4" : ".webm");
      link.hidden = false;
      message("Fertig. Klicke auf \u201EVideo speichern\u201C.");
    } catch (e) {
      message(e.message || String(e));
    } finally {
      cancelAnimationFrame(frameId);
      video.onended = null;
      video.pause();
      if (recorder?.state === "recording") recorder.stop();
      recorder = null;
      stream?.getTracks().forEach((t) => t.stop());
      busy = false;
      form.disabled = false;
      $("cancel").hidden = true;
      $("export").disabled = video.readyState < 2;
    }
  };
  applyPreset();
})();
