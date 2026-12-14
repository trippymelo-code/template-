// Nur der markierte Aufruf aus dem Panel öffnet die Bedienoberfläche.
(() => {
  const target = location.pathname;
  if (location.hash !== '#trippy-export') return;
  let attempts = 0;
  const timer = setInterval(async () => {
    if (location.pathname !== target || ++attempts > 90) {
      clearInterval(timer);
      return;
    }
    if (document.hidden || !document.hasFocus() ||
        !document.querySelector('[data-list-id="chat-messages"], li[id^="chat-messages-"]')) return;
    clearInterval(timer);
    try {
      const opened = await chrome.runtime.sendMessage({ type: 'TRIPPY_OPEN', target });
      if (!opened) {
        console.info('TRIPPY Exporter: Popup nicht automatisch geöffnet (z. B. in Firefox). Bitte manuell über das Erweiterungs-Icon öffnen.');
      }
    } catch (error) {
      console.warn('TRIPPY Exporter:', error.message);
    }
  }, 500);
})();
