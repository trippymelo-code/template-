const $ = (id) => document.getElementById(id);

// ---- Bereiche: Discord · Memes / Sounds -------------------------------------
function show(tab) {
  for (const name of ['discord', 'sounds']) {
    $(name).hidden = name !== tab;
    $('tab-' + name).classList.toggle('active', name === tab);
    $('tab-' + name).setAttribute('aria-selected', String(name === tab));
  }
  localStorage.setItem('trippy.exporter.tab', tab);
}
for (const button of document.querySelectorAll('.tabs button')) button.addEventListener('click', () => show(button.dataset.tab));

// Auf discord.com öffnet sich der Discord-Bereich, auf myinstants der Sound-Bereich, sonst der zuletzt benutzte.
async function chooseTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const host = tab?.url ? new URL(tab.url).hostname : '';
  if (host === 'discord.com') return show('discord');
  if (host.endsWith('myinstants.com')) return show('sounds');
  show(localStorage.getItem('trippy.exporter.tab') === 'sounds' ? 'sounds' : 'discord');
}
chooseTab().catch(() => show('discord'));

// ---- Discord ----------------------------------------------------------------
const status = (t) => { $('status').textContent = t; };

let panelTarget;
async function prepare() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;
  const url = new URL(tab.url);
  const channels = chrome.runtime.getManifest().content_scripts[0].matches;
  if (!channels.includes(url.origin + url.pathname + '*')) return;
  panelTarget = url.pathname;
  $('fmt-html').checked = false;
  $('fmt-json').checked = true;
  for (const id of ['fmt-html','fmt-json','fmt-txt','fmt-csv','attachments']) {
    $(id).checked = id === 'fmt-json';
    $(id).disabled = true;
  }
  const since = new Date(Date.now() - 72 * 3600000);
  $('since').value = new Date(since.getTime() - since.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('start').textContent = 'Für TRIPPY STUDIO exportieren';
  status('Nur chat.json · Der lokale Import holt die Anhänge der letzten 72 Stunden.');
}
$('start').disabled = true;
prepare().catch(e => status(e.message)).finally(() => { $('start').disabled = false; });

$('start').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/discord\.com\/channels\//.test(tab.url || '')) {
    status('Bitte zuerst einen Kanal oder DM auf discord.com öffnen.');
    return;
  }

  if (panelTarget && new URL(tab.url).pathname !== panelTarget) {
    status("Kanal gewechselt. Exporter neu öffnen.");
    return;
  }
  const options = {
    panelTarget,
    formats: ['html', 'json', 'txt', 'csv'].filter((f) => $('fmt-' + f).checked),
    attachments: $('attachments').checked,
    since: $('since').value || null,
    limit: parseInt($('limit').value, 10) || null,
    delay: parseInt($('speed').value, 10) || 350,
  };
  if (!options.formats.length) { status('Mindestens ein Format wählen.'); return; }

  $('start').disabled = true;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tab.id, { type: 'DCE_START', options });
    status('Läuft – Fortschritt siehst du oben rechts in Discord.');
    setTimeout(() => window.close(), 1200);
  } catch (e) {
    status('Fehler: ' + e.message);
    $('start').disabled = false;
  }
});

// ---- Sounds (myinstants) ------------------------------------------------------
const send = message => chrome.runtime.sendMessage(message);

const saved = parseInt(localStorage.getItem('trippy.sounds.limit'), 10);
if (saved >= 1 && saved <= 500) $('s-limit').value = $('s-limitRange').value = saved;

function clamp(value) {
  const n = parseInt(value, 10);
  return Math.max(1, Math.min(500, isNaN(n) ? 200 : n));
}
$('s-limit').addEventListener('change', () => { $('s-limit').value = $('s-limitRange').value = clamp($('s-limit').value); });
$('s-limitRange').addEventListener('input', () => { $('s-limit').value = $('s-limitRange').value; });

function showSounds(state) {
  $('s-status').textContent = state.text || '';
  $('s-start').disabled = !!state.running;
  $('s-stop').disabled = !state.running;
  $('s-done').replaceChildren(...(state.done || []).map(line => {
    const li = document.createElement('li');
    li.textContent = line;
    return li;
  }));
}

async function refreshSounds() {
  try { showSounds(await send({ type: 'TSE_STATUS' })); } catch (e) { $('s-status').textContent = e.message; }
}

$('s-start').addEventListener('click', async () => {
  const limit = clamp($('s-limit').value);
  localStorage.setItem('trippy.sounds.limit', String(limit));
  const keys = [...document.querySelectorAll('.cat:checked')].map(box => box.value);
  const answer = await send({ type: 'TSE_START', keys, limit });
  if (!answer.ok) $('s-status').textContent = answer.error;
  refreshSounds();
});
$('s-stop').addEventListener('click', () => send({ type: 'TSE_STOP' }).then(refreshSounds));

refreshSounds();
setInterval(refreshSounds, 500);
