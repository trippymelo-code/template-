// TRIPPY Exporter 2.0.0: Discord-Export (Meme Library) und Sound-Export (Sound Library) in einer Erweiterung.
// Chrome/Brave starten einen Service Worker, Firefox lädt parse.js über das Manifest.
if (typeof importScripts === 'function') importScripts('parse.js');

// Firefox lehnt data:-URLs bei downloads.download ab, deshalb dort über blob:-URLs.
// Im Service Worker von Chrome fehlt URL.createObjectURL, dort bleibt die data:-URL.
function startDownload(options, callback) {
  const match = /^data:([^,]*),(.*)$/s.exec(options.url);
  if (match && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(new Blob([decodeURIComponent(match[2])], { type: match[1] }));
    options = { ...options, url };
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  chrome.downloads.download(options, callback);
}

// ---- Discord ----------------------------------------------------------------
// Übernimmt alle Downloads, damit Exportdateien und Anhänge im selben Unterordner landen.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== 'DCE_DOWNLOAD') return;
  startDownload(
    { url: msg.url, filename: msg.filename, conflictAction: 'uniquify', saveAs: false },
    (id) => {
      const err = chrome.runtime.lastError;
      sendResponse({ ok: !err && id !== undefined, error: err ? err.message : null });
    }
  );
  return true; // asynchrone Antwort
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== 'TRIPPY_OPEN' || !sender.tab || sender.frameId !== 0) return;
  const source = new URL(sender.url);
  const allowed = chrome.runtime.getManifest().content_scripts[0].matches;
  if (source.pathname !== message.target || !allowed.includes(source.origin + source.pathname + '*')) return;
  (async () => {
    const current = await chrome.tabs.get(sender.tab.id);
    if (!current.active || new URL(current.url).pathname !== source.pathname) return false;
    await chrome.action.openPopup({ windowId: current.windowId });
    return true;
  })().then(reply, () => reply(false));
  return true;
});

// ---- Sounds (myinstants) ------------------------------------------------------
let state = { running: false, text: 'Bereit.', done: null };
let controller = null;

function stamp(date) {
  const p = n => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate()) + '_' + p(date.getHours()) + '-' + p(date.getMinutes());
}

async function fetchPage(url) {
  const response = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: controller.signal });
  const final = new URL(response.url);
  if (final.origin !== TrippySounds.ORIGIN) throw Error('Unerwartete Weiterleitung: ' + final.origin);
  return { status: response.status, text: response.status === 200 ? await response.text() : '', url: response.url };
}

function save(result) {
  const json = JSON.stringify(result, null, 2);
  const filename = 'TrippySounds/sounds_' + stamp(new Date()) + '.json';
  return new Promise((resolve, reject) => {
    startDownload({
      url: 'data:application/json;charset=utf-8,' + encodeURIComponent(json),
      filename,
      conflictAction: 'uniquify',
      saveAs: false
    }, id => {
      const err = chrome.runtime.lastError;
      if (err || id === undefined) reject(Error(err ? err.message : 'Download fehlgeschlagen'));
      else resolve(filename);
    });
  });
}

async function run(options) {
  controller = new AbortController();
  state = { running: true, text: 'Starte …', done: null };
  try {
    const result = await TrippySounds.exportSounds(fetchPage, {
      keys: options.keys,
      limit: options.limit,
      signal: controller.signal,
      onProgress: p => { state.text = p.category + ': ' + p.count + ' / ' + p.limit + ' (Seite ' + p.page + ')'; }
    });
    if (!result.sounds.length) throw Error('Keine Sounds gefunden. Hat myinstants das Seitenlayout geändert?');
    const file = await save(result);
    state = {
      running: false,
      text: result.sounds.length + ' Sounds gespeichert: Downloads/' + file,
      done: result.categories.map(c => c.name + ': ' + c.count)
    };
  } catch (error) {
    state = { running: false, text: 'Fehler: ' + error.message, done: null };
  } finally {
    controller = null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab) return;
  if (message.type === 'TSE_STATUS') {
    reply(state);
  } else if (message.type === 'TSE_START') {
    if (state.running) return reply({ ok: false, error: 'Export läuft schon.' });
    const keys = Array.isArray(message.keys) ? message.keys.filter(k => TrippySounds.CATEGORIES.some(c => c.key === k)) : [];
    if (!keys.length) return reply({ ok: false, error: 'Mindestens eine Kategorie wählen.' });
    run({ keys, limit: message.limit });
    reply({ ok: true });
  } else if (message.type === 'TSE_STOP') {
    if (controller) controller.abort();
    reply({ ok: true });
  }
});
