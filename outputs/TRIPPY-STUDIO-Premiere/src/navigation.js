// Phase 1: Kompakte 40px-Navigation mit verzögertem Hover-Overlay, Tastaturbedienung,
// lokal gespeichertem Anheften, dynamischer Version und aktiver Tab-Anzeige in der Kopfzeile.
const pkg = require("../package.json");

const STORAGE_KEY = "trippy.navigation.v1";
const OPEN_DELAY = 160;
const CLOSE_DELAY = 220;

function readPinned(storage) {
  if (!storage) return false;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    return Boolean(saved && typeof saved === "object" && saved.pinned === true);
  } catch (_) {
    return false;
  }
}

function writePinned(storage, pinned) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ pinned: Boolean(pinned) }));
  } catch (_) {
    /* Private or unavailable storage */
  }
}

function labelOf(tab) {
  if (!tab) return "";
  const label = tab.querySelector?.(".navLabel");
  const text = label ? label.textContent : (tab.getAttribute?.("aria-label") || tab.textContent || "");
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

  let storage = options.storage;
  if (storage === undefined) {
    try {
      storage = (win && win.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
    } catch (_) {
      storage = null;
    }
  }

  const openDelay = Number.isFinite(options.openDelay) ? Math.max(0, options.openDelay) : OPEN_DELAY;
  const closeDelay = Number.isFinite(options.closeDelay) ? Math.max(0, options.closeDelay) : CLOSE_DELAY;
  const version = options.version !== undefined ? String(options.version) : (pkg && pkg.version ? String(pkg.version) : "");

  if (versionEl && version) {
    versionEl.textContent = version.startsWith("v") ? version : "v" + version;
  }

  const setTimer = (fn, ms) => (win && win.setTimeout ? win.setTimeout(fn, ms) : setTimeout(fn, ms));
  const clearTimer = (id) => {
    if (id == null) return;
    if (win && win.clearTimeout) win.clearTimeout(id);
    else clearTimeout(id);
  };

  const density = doc.getElementById("compactUI");
  const densityKey = "trippy.compact.v1";
  function applyDensity(compact) {
    panel?.classList.toggle("compact", compact);
    density?.setAttribute("aria-pressed", String(compact));
    if (density) density.title = compact ? "Standardabstände verwenden" : "Kompaktmodus aktivieren";
  }
  function toggleDensity() {
    const compact = !panel?.classList.contains("compact");
    applyDensity(compact);
    try { storage?.setItem(densityKey, compact ? "1" : "0"); } catch (_) {}
  }
  let compact = false;
  try { compact = storage?.getItem(densityKey) === "1"; } catch (_) {}
  applyDensity(compact);
  density?.addEventListener("click", toggleDensity);

  let pinned = readPinned(storage);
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
    rail.setAttribute("data-nav-state", pinned ? "pinned" : (overlayOpen ? "open" : "collapsed"));
    if (panel) panel.classList.toggle("nav-pinned", pinned);
    if (pinBtn) {
      pinBtn.setAttribute("aria-pressed", String(pinned));
      const tip = pinned ? "Navigation lösen" : "Navigation anheften";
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
    writePinned(storage, pinned);
    paint();
  }

  function syncActiveTab(preferred) {
    const tabs = getTabs();
    if (!tabs.length) return;
    const active =
      (preferred && tabs.includes(preferred) ? preferred : null) ||
      tabs.find((t) => t.getAttribute("aria-selected") === "true") ||
      tabs.find((t) => t.classList.contains("active")) ||
      tabs[0];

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

  // A mouse click can leave a tab focused after the pointer has left.
  let pointerFocus = false;
  const onPointerDown = () => {
    pointerFocus = true;
    focusWithin = false;
    setTimer(() => { pointerFocus = false; }, 0);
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

  const Observer = (win && win.MutationObserver) || (typeof MutationObserver !== "undefined" ? MutationObserver : null);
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
      density?.removeEventListener("click", toggleDensity);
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
