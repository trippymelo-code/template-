// Fuehrt den Export im Hintergrund aus, damit das Popup geschlossen werden darf.
importScripts('parse.js');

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
    chrome.downloads.download({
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
