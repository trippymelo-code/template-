const pp = require("premierepro");
const { storage } = require("uxp");
const fs = storage.localFileSystem;
const { plan, xml, hookSrt } = require("./timeline");
const { pack } = require("./model");

async function active() {
  const project = await pp.Project.getActiveProject();
  if (!project) throw Error("Zuerst ein Premiere-Projekt öffnen.");
  return project;
}
async function selected(project, audio) {
  const seq = await project.getActiveSequence(),
    matches = [];
  if (seq) {
    const count = audio
      ? await seq.getAudioTrackCount()
      : await seq.getVideoTrackCount();
    for (let i = 0; i < count; i++) {
      const track = audio
        ? await seq.getAudioTrack(i)
        : await seq.getVideoTrack(i);
      for (const item of await track.getTrackItems(
        pp.Constants.TrackItemType.CLIP,
        false,
      )) {
        if (await item.getIsSelected()) matches.push(item);
      }
    }
  }
  if (matches.length > 1)
    throw Error("Nur einen Clip der gewünschten Medienart auswählen.");
  if (matches.length)
    return { item: await matches[0].getProjectItem(), track: matches[0], seq };
  const selection = await pp.ProjectUtils.getSelection(project);
  const items = selection ? await selection.getItems() : [];
  if (items.length !== 1)
    throw Error("Einen Clip in Timeline oder Projektfenster markieren.");
  return { item: items[0], track: null, seq };
}
async function capture(audio = false) {
  const project = await active(),
    { item, track, seq } = await selected(project, audio);
  const clip = pp.ClipProjectItem.cast(item);
  if (!clip || (await clip.getContentType()) !== pp.Constants.ContentType.MEDIA)
    throw Error(
      "Eine Mediendatei auswählen. Sequenzen und Ordner werden nicht unterstützt.",
    );
  const path = await clip.getMediaFilePath();
  if (!path || (await clip.isOffline())) throw Error("Quelldatei ist offline.");
  const meta = JSON.parse(
    (await pp.Metadata.getProjectColumnsMetadata(item)) || "[]",
  );
  const column = (id) =>
    String(
      meta.find((m) => String(m.ColumnID).endsWith(id))?.ColumnValue || "",
    );
  let rect =
    typeof clip.getVideoFrameRect === "function"
      ? await clip.getVideoFrameRect()
      : null;
  if (!rect) {
    const m = column("VideoInfo").match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
    if (m) rect = { width: +m[1], height: +m[2] };
  }
  if (!audio && !rect)
    throw Error(
      "Quellauflösung fehlt. Projektfenster → Metadatenanzeige → Videoinformationen einblenden.",
    );
  const interpretation = rect ? await clip.getFootageInterpretation() : null;
  const fps =
    Number(interpretation && (await interpretation.getFrameRate())) ||
    parseFloat(column("FrameRate").replace(",", ".")) ||
    (audio ? 30 : 0);
  if (!Number.isFinite(fps) || fps <= 0)
    throw Error("Bildrate der Quelle fehlt.");
  if (
    !audio &&
    Math.abs((await interpretation.getPixelAspectRatio()) - 1) > 0.001
  )
    throw Error("Quelle mit quadratischen Pixeln auswählen.");
  const media = await clip.getMedia(),
    duration = (await media.getDuration()).seconds;
  const type = audio
    ? pp.Constants.MediaType.AUDIO
    : pp.Constants.MediaType.VIDEO;
  let start =
    (track ? await track.getInPoint() : await clip.getInPoint(type))?.seconds ??
    0;
  let end = (track ? await track.getOutPoint() : await clip.getOutPoint(type))
    ?.seconds;
  if (!track && (end == null || end <= 0 || end > duration)) end = duration;
  if (
    track &&
    ((await track.isSpeedReversed()) ||
      Math.abs((await track.getDuration()).seconds - (end - start)) > 0.6 / fps)
  )
    throw Error(
      "Clip mit normalem Tempo und ohne Zeit-Neuzuordnung auswählen.",
    );
  if (!(start >= 0 && end > start && end <= duration + 1 / fps))
    throw Error("In/Out liegt außerhalb der Medienlaufzeit.");
  const audioInfo = column("AudioInfo");
  let channels =
    typeof clip.getAudioChannelCount === "function"
      ? Number(await clip.getAudioChannelCount())
      : null;
  if (channels === null) {
    if (/stereo/i.test(audioInfo)) channels = 2;
    else if (/mono/i.test(audioInfo)) channels = 1;
    else if (/^(?:-|none|keine?)$/i.test(audioInfo)) channels = 0;
  }
  return {
    projectId: project.guid.toString(),
    projectName: project.name,
    seqName: seq?.name || "–",
    seqId: track ? seq.guid.toString() : null,
    timelineStart: track ? (await track.getStartTime()).seconds : null,
    path,
    name: item.name,
    w: rect?.width || 0,
    h: rect?.height || 0,
    fps,
    start,
    end,
    duration,
    channels,
  };
}
function sync(main, other) {
  if (!other || !main.seqId || other.seqId !== main.seqId) return other;
  const start = other.start + main.timelineStart - other.timelineStart;
  if (start < other.start - 0.5 / other.fps)
    throw Error("Zusatzclip deckt den Gameplay-Anfang nicht ab.");
  return { ...other, start: Math.max(other.start, start) };
}
function txn(project, label, build) {
  let ok = false;
  project.lockedAccess(() => {
    ok = project.executeTransaction(
      (action) => build((a) => action.addAction(a)),
      label,
    );
  });
  if (!ok) throw Error("Premiere hat die Transaktion abgelehnt: " + label);
}
async function components(chain) {
  const found = [];
  for (let i = 0; i < (await chain.getComponentCount()); i++) {
    const c = await chain.getComponentAtIndex(i);
    found.push({
      c,
      match: await c.getMatchName(),
      label: await c.getDisplayName(),
    });
  }
  return found;
}
async function parameters(c) {
  const params = [];
  for (let i = 0; i < (await c.getParamCount()); i++)
    params.push(await c.getParam(i));
  return params;
}
function parameter(params, regex) {
  const p = params.find((v) => regex.test(v.displayName));
  if (!p)
    throw Error(
      "Effektparameter fehlt (" +
        regex.source +
        "). Vorhanden: " +
        params.map((v) => v.displayName).join(", "),
    );
  return p;
}
async function transforms(project, p, layers, warn) {
  const changes = [];
  for (const { layer, item } of layers) {
    const chain = await item.getComponentChain(),
      all = await components(chain);
    const motion = all.find(
      (c) =>
        /^(?:AE\.|PR\.)?ADBE Motion$/i.test(c.match) ||
        /^(Motion|Bewegung)$/i.test(c.label),
    );
    if (!motion) throw Error("Bewegung fehlt auf " + layer.key);
    const params = await parameters(motion.c);
    const [x, y] = layer.motion.position;
    changes.push([parameter(params, /^Position$/i), new pp.PointF(x, y)]);
    if (layer.motion.scaleY) {
      changes.push(
        [
          parameter(
            params,
            /uniform scale|gleichm.*skalier|proportional skalier/i,
          ),
          false,
        ],
        [
          parameter(
            params,
            /scale width|skalierungsbreite|breite skalieren|skalierungsbreite/i,
          ),
          100 * layer.motion.scale,
        ],
      );
    }
    changes.push([
      parameter(
        params,
        /^(Scale|Scale Height|Skalierung|Skalieren|Skalierungshöhe|Höhe skalieren)$/i,
      ),
      100 * (layer.motion.scaleY || layer.motion.scale),
    ]);
    if (layer.opacity !== 100) {
      const op = all.find((v) =>
        /opacity|deckkraft/i.test(v.match + " " + v.label),
      );
      if (!op) throw Error("Deckkraft-Effekt fehlt.");
      changes.push([
        parameter(await parameters(op.c), /^(Opacity|Deckkraft)$/i),
        layer.opacity,
      ]);
    }
    const [l, t, w, h] = layer.motion.rect;
    const crop = [l, t, Math.max(0, 1 - l - w), Math.max(0, 1 - t - h)];
    if (crop.some((v) => v > 0.000001)) {
      const names = [
        /\b(left|links)\b/i,
        /\b(top|oben)\b/i,
        /\b(right|rechts)\b/i,
        /\b(bottom|unten)\b/i,
      ];
      let controls = params;
      if (!names.every((re) => controls.some((v) => re.test(v.displayName)))) {
        const cropComp = all.find((v) =>
          /crop|beschneiden|zuschneiden/i.test(v.match + " " + v.label),
        );
        if (cropComp) controls = await parameters(cropComp.c);
        else {
          const available = await pp.VideoFilterFactory.getMatchNames();
          const match = available.find((name) => /(?:^|\s)crop$/i.test(name));
          if (match) {
            const effect = await pp.VideoFilterFactory.createComponent(match);
            txn(project, "TRIPPY · Ausschnitt", (add) =>
              add(chain.createAppendComponentAction(effect)),
            );
            controls = await parameters(effect);
          }
        }
      }
      for (let i = 0; i < 4; i++)
        changes.push([parameter(controls, names[i]), crop[i] * 100]);
    }
    if (layer === p.tracks[0] && p.blur) {
      const names = await pp.VideoFilterFactory.getMatchNames();
      const match = names.find((v) => /gaussian blur/i.test(v));
      if (!match) {
        warn(
          "Gaußschen Weichzeichner auf V1 manuell ergänzen: " + p.blur + ".",
        );
        continue;
      }
      const blur = await pp.VideoFilterFactory.createComponent(match);
      txn(project, "TRIPPY · Hintergrund weichzeichnen", (add) =>
        add(chain.createAppendComponentAction(blur)),
      );
      const values = await parameters(blur),
        amount = values.find((v) =>
          /blurriness|weichheit|unschärfe|weichzeichnung|weichzeichnungsgrad|blur amount/i.test(
            v.displayName,
          ),
        );
      if (amount) changes.push([amount, p.blur]);
      else
        warn("Unschärfe in den Effekteinstellungen auf " + p.blur + " setzen.");
      const repeat = values.find((v) =>
        /repeat edge|kantenpixel wiederholen/i.test(v.displayName),
      );
      if (repeat) changes.push([repeat, true]);
    }
  }
  txn(project, "TRIPPY · Short-Layout", (add) => {
    for (const [param, value] of changes)
      add(param.createSetValueAction(param.createKeyframe(value), true));
  });
  const zero = pp.TickTime.createWithSeconds(0);
  for (const [param, expected] of changes) {
    const actual = await param.getValueAtTime(zero);
    const close = (a, b) => typeof a === "number" && Math.abs(a - b) <= 0.011;
    const ok =
      typeof expected === "object"
        ? actual && close(actual.x, expected.x) && close(actual.y, expected.y)
        : typeof expected === "number"
          ? close(actual, expected)
          : actual === expected;
    if (!ok)
      throw Error(
        "Premiere hat den Zielwert für " +
          param.displayName +
          " nicht übernommen.",
      );
  }
}
function nextName(source, preset, sequences) {
  const clean = (v) => v.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 60);
  const base =
    "SHORT_" +
    clean(source.replace(/\.[^.]+$/, "")) +
    "_" +
    clean(preset) +
    "_";
  const existing = new Set(sequences.map((s) => s.name.toLowerCase()));
  let i = 1;
  while (existing.has((base + String(i).padStart(3, "0")).toLowerCase())) i++;
  return base + String(i).padStart(3, "0");
}
async function generate(s, main, cam, extra, folder, progress, presetName) {
  const project = await active(),
    id = project.guid.toString();
  if (
    !main ||
    [main, s.cam && s.camSource === "Separater Clip" ? cam : null, extra].some(
      (c) => c && c.projectId !== id,
    )
  )
    throw Error("Quellclip im aktiven Projekt neu übernehmen.");
  const before = await project.getSequences(),
    ids = new Set(before.map((v) => v.guid.toString()));
  const name = nextName(main.name, presetName || s.layout, before);
  progress("Layout und Grafiken berechnen …");
  const separate = s.cam && s.camSource === "Separater Clip";
  const p = plan(s, main, separate ? sync(main, cam) : null, sync(main, extra));
  const dir = await folder.createFolder(name + "_" + Date.now().toString(36));
  for (const asset of p.assets) {
    const f = await dir.createFile(asset.c.name);
    await f.write(asset.bytes.buffer, { format: storage.formats.binary });
    asset.c.path = f.nativePath;
  }
  await (await dir.createFile("Einstellungen.json")).write(pack(s));
  if (p.tracks[3])
    await (
      await dir.createFile("Hook.srt")
    ).write(hookSrt(s.text, p.tracks[3].frames, p.fps));
  const file = await dir.createFile("Timeline.xml");
  await file.write(xml(name, p));
  progress("Sequenz in Premiere importieren …");
  if ((await active()).guid.toString() !== id)
    throw Error("Aktives Projekt hat gewechselt.");
  if (
    !(await project.importFiles(
      [file.nativePath],
      true,
      await project.getRootItem(),
      false,
    ))
  )
    throw Error("XML-Import fehlgeschlagen: " + file.nativePath);
  const sequence = (await project.getSequences()).find(
    (v) => v.name === name && !ids.has(v.guid.toString()),
  );
  if (!sequence)
    throw Error("Importierte Short-Sequenz nicht gefunden: " + name);
  try {
    const size = await sequence.getFrameSize(),
      timebase = Number(await sequence.getTimebase());
    const seqSettings = await sequence.getSettings();
    if (
      (await seqSettings.getAudioSampleRate()).value !== 48000 ||
      (await seqSettings.getVideoFieldType()) !==
        pp.Constants.VideoFieldType.PROGRESSIVE
    )
      throw Error("Sequenz ist nicht progressiv mit 48-kHz-Audio.");
    if (
      size.width !== p.g.W ||
      size.height !== p.g.H ||
      Math.abs(254016000000 / timebase - p.fps) > 0.01
    )
      throw Error("Ausgabeformat weicht vom Auftrag ab.");
    const length = (await sequence.getEndTime()).seconds;
    if (Math.abs(length - p.frames / p.fps) > 0.51 / p.fps)
      throw Error("Sequenzdauer stimmt nicht.");
    const layers = [];
    for (let i = 0; i < p.tracks.length; i++) {
      const layer = p.tracks[i];
      if (!layer) continue;
      const items = await (
        await sequence.getVideoTrack(i)
      ).getTrackItems(pp.Constants.TrackItemType.CLIP, false);
      if (items.length !== 1)
        throw Error("Bildspur V" + (i + 1) + " ist unvollständig.");
      const item = items[0],
        clip = pp.ClipProjectItem.cast(await item.getProjectItem());
      if (!clip || (await clip.isOffline()))
        throw Error("Offline-Medium auf V" + (i + 1));
      if (
        (await clip.getMediaFilePath()).toLowerCase() !==
        layer.c.path.toLowerCase()
      )
        throw Error("Falsches Medium auf V" + (i + 1));
      if (
        Math.abs((await item.getDuration()).seconds - layer.frames / p.fps) >
        0.51 / p.fps
      )
        throw Error("Falsche Länge auf V" + (i + 1));
      if (
        !layer.c.still &&
        Math.abs((await item.getInPoint()).seconds - layer.c.start) >
          0.51 / layer.c.fps
      )
        throw Error("Falscher Quell-In-Punkt auf V" + (i + 1));
      layers.push({ layer, item });
    }
    let count = 0;
    for (let i = 0; i < (await sequence.getAudioTrackCount()); i++) {
      const items = await (
        await sequence.getAudioTrack(i)
      ).getTrackItems(pp.Constants.TrackItemType.CLIP, false);
      if (items.length !== (p.audio[i] ? 1 : 0))
        throw Error("Unerwartete Audiobelegung auf A" + (i + 1));
      if (items.length) {
        const c = p.audio[i].c,
          clip = pp.ClipProjectItem.cast(await items[0].getProjectItem());
        if (
          !clip ||
          (await clip.isOffline()) ||
          (await clip.getMediaFilePath()).toLowerCase() !==
            c.path.toLowerCase() ||
          Math.abs((await items[0].getInPoint()).seconds - c.start) >
            0.51 / c.fps
        )
          throw Error("Audioquelle oder In-Punkt falsch auf A" + (i + 1));
      }
      count += items.length;
    }
    if (count !== p.audio.filter(Boolean).length)
      throw Error("Audiospur fehlt.");
    const warnings = ["Sequenzfarbraum SDR/Rec.709 in Premiere prüfen."];
    progress("Bewegung, Crop und Effekte anwenden …");
    await transforms(project, p, layers, (v) => warnings.push(v));
    if (!(await project.openSequence(sequence)))
      throw Error("Öffnen der Sequenz fehlgeschlagen.");
    if (p.tracks[3]) {
      const key = "trippy.hook." + id + "." + sequence.guid.toString();
      localStorage.setItem(
        key,
        JSON.stringify({
          token: await fs.createPersistentToken(dir),
          path: p.tracks[3].c.path,
          width: p.g.W,
        }),
      );
    }
    return (
      "Erstellt: " +
      name +
      " · " +
      p.frames +
      " Frames" +
      (warnings.length ? "\nNacharbeit: " + warnings.join(" ") : "")
    );
  } catch (e) {
    throw Error(name + " wurde importiert und ist unvollständig. " + e.message);
  }
}
async function updateHook(settings) {
  const project = await active(),
    seq = await project.getActiveSequence();
  const key =
    seq && "trippy.hook." + project.guid.toString() + "." + seq.guid.toString();
  const saved = key && JSON.parse(localStorage.getItem(key) || "null");
  if (!saved)
    throw Error("Einen mit diesem Panel erzeugten Short mit Hook öffnen.");
  const items = await (
    await seq.getVideoTrack(3)
  ).getTrackItems(pp.Constants.TrackItemType.CLIP, false);
  if (items.length !== 1)
    throw Error("V4 muss genau die erzeugte Titelgrafik enthalten.");
  const clip = pp.ClipProjectItem.cast(await items[0].getProjectItem());
  if (
    !clip ||
    (await clip.getMediaFilePath()) !== saved.path ||
    !(await clip.canChangeMediaPath())
  )
    throw Error(
      "Die ursprüngliche Hook-Grafik auf V4 ist nicht mehr verknüpft.",
    );
  const dir = await fs.getEntryForPersistentToken(saved.token),
    s = settings,
    W = saved.width;
  const { textArt } = require("./artwork");
  const art = textArt(
    s.text,
    (s.size * W) / 1080,
    s.ink,
    s.strokeColor,
    (s.stroke * W) / 1080,
    s.plate ? s.plateColor : null,
    W * 0.96,
  );
  const f = await dir.createFile("Hook_" + Date.now().toString(36) + ".tga");
  await f.write(art.bytes.buffer, { format: storage.formats.binary });
  if (!(await clip.changeMediaFilePath(f.nativePath, true)))
    throw Error("Premiere konnte die neue Titelgrafik nicht verknüpfen.");
  saved.path = f.nativePath;
  localStorage.setItem(key, JSON.stringify(saved));
  return "Text und Stil der verknüpften Hook-Grafik aktualisiert.";
}
module.exports = { capture, active, generate, nextName, sync, updateHook };
