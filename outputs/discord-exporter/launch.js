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
      await chrome.runtime.sendMessage({ type: 'TRIPPY_OPEN', target });
    } catch (error) {
      console.warn('Discord Chat Exporter:', error.message);
    }
  }, 500);
})();
