const $ = (id) => document.getElementById(id);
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
