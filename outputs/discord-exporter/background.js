// Übernimmt alle Downloads, damit Exportdateien und Anhänge im selben Unterordner landen.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== 'DCE_DOWNLOAD') return;
  chrome.downloads.download(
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
