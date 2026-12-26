const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const navigation = require("../src/navigation");
const pkg = require("../package.json");

const panelDir = path.join(__dirname, "../panel");
const html = fs.readFileSync(path.join(panelDir, "index.html"), "utf8");
const css = fs.readFileSync(path.join(panelDir, "navigation.css"), "utf8");

function setup(t, opts = {}) {
  const dom = new JSDOM(html, { url: "https://preview.invalid" });
  const w = dom.window;
  const d = w.document;
  t.after(() => w.close());
  if (opts.saved !== undefined) {
    w.localStorage.setItem(navigation.STORAGE_KEY, opts.saved);
  }
  const ctrl = navigation.mount({
    doc: d,
    win: w,
    storage: w.localStorage,
    openDelay: opts.openDelay ?? 20,
    closeDelay: opts.closeDelay ?? 25,
    ...(opts.version !== undefined ? { version: opts.version } : {})
  });
  t.after(() => ctrl && ctrl.destroy());
  return { w, d, ctrl, q: (s) => d.querySelector(s) };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("Navigation Phase 1: HTML-Struktur, CSS-Reihenfolge, IDs und Layout-Button", (t) => {
  const { d, q } = setup(t);
  const links = Array.from(d.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute("href"));
  const wsIdx = links.indexOf("workspace.css");
  const navIdx = links.indexOf("navigation.css");
  assert.ok(wsIdx >= 0 && navIdx > wsIdx, "navigation.css muss nach workspace.css eingebunden sein");

  const tabButtons = d.querySelectorAll("#tabs button");
  assert.equal(tabButtons.length, 8, "Genau 8 Tab-Buttons in #tabs erhalten");
  const expectedIds = ["tabShort", "tabEffects", "tabMemes", "tabSounds", "tabAssets", "tabLongform", "tabMusic", "tabPreferences"];
  assert.deepEqual(Array.from(tabButtons).map((b) => b.id), expectedIds);

  assert.ok(q("header .studioLogo"));
  assert.equal(q("#navActiveTab").textContent, "Short");
  assert.equal(q("#appVersion").textContent, "v" + pkg.version);

  const layoutBtn = q("#layoutEdit");
  assert.ok(layoutBtn);
  assert.equal(layoutBtn.getAttribute("aria-pressed"), "false");
  assert.equal(layoutBtn.textContent.trim(), "Layout");
  // Phase 1 stellt nur den Button bereit; Klick ändert aria-pressed nicht.
  layoutBtn.click();
  assert.equal(layoutBtn.getAttribute("aria-pressed"), "false");

  assert.match(css, /--nav-rail-w:\s*40px/);
  assert.match(css, /--nav-header-h:\s*30px/);
  assert.match(css, /#tabPreferences\s*\{[^}]*margin-top:\s*auto/);
  assert.match(css, /@media\s*\(max-width:\s*699px\)/);
});

test("Navigation Phase 1: Hover-Overlay verzögert auf/zu ohne Layoutsprung", async (t) => {
  const { w, q, ctrl } = setup(t, { openDelay: 30, closeDelay: 35 });
  const rail = q("#navRail");
  const panel = q("#panel");

  assert.equal(ctrl.isOpen(), false);
  assert.equal(rail.getAttribute("data-nav-state"), "collapsed");

  // Kurzes Streifen öffnet nicht.
  rail.dispatchEvent(new w.MouseEvent("mouseenter"));
  assert.equal(rail.classList.contains("is-open"), false);
  await wait(10);
  rail.dispatchEvent(new w.MouseEvent("mouseleave"));
  await wait(40);
  assert.equal(rail.classList.contains("is-open"), false);
  assert.equal(panel.classList.contains("nav-pinned"), false);

  // Verweilen öffnet Overlay, ohne nav-pinned am Panel zu setzen.
  rail.dispatchEvent(new w.MouseEvent("mouseenter"));
  await wait(45);
  assert.equal(rail.classList.contains("is-open"), true);
  assert.equal(rail.getAttribute("data-nav-state"), "open");
  assert.equal(panel.classList.contains("nav-pinned"), false);

  // Kurzes Verlassen und Zurückkehren hält offen.
  rail.dispatchEvent(new w.MouseEvent("mouseleave"));
  await wait(10);
  assert.equal(rail.classList.contains("is-open"), true);
  rail.dispatchEvent(new w.MouseEvent("mouseenter"));
  await wait(45);
  assert.equal(rail.classList.contains("is-open"), true);

  // Dauerhaftes Verlassen schließt verzögert.
  rail.dispatchEvent(new w.MouseEvent("mouseleave"));
  await wait(50);
  assert.equal(rail.classList.contains("is-open"), false);
  assert.equal(rail.getAttribute("data-nav-state"), "collapsed");
});

test("Navigation Phase 1: Anheften wird lokal gespeichert und wiederhergestellt", (t) => {
  const first = setup(t);
  const pin = first.q("#navPin");
  assert.equal(pin.getAttribute("aria-pressed"), "false");
  assert.equal(first.q("#panel").classList.contains("nav-pinned"), false);

  pin.click();
  assert.equal(pin.getAttribute("aria-pressed"), "true");
  assert.equal(first.q("#navRail").classList.contains("is-pinned"), true);
  assert.equal(first.q("#panel").classList.contains("nav-pinned"), true);

  const saved = first.w.localStorage.getItem(navigation.STORAGE_KEY);
  assert.deepEqual(JSON.parse(saved), { pinned: true });

  const restored = setup(t, { saved });
  assert.equal(restored.ctrl.isPinned(), true);
  assert.equal(restored.q("#navPin").getAttribute("aria-pressed"), "true");
  assert.equal(restored.q("#panel").classList.contains("nav-pinned"), true);

  restored.q("#navPin").click();
  assert.equal(restored.ctrl.isPinned(), false);
  assert.deepEqual(JSON.parse(restored.w.localStorage.getItem(navigation.STORAGE_KEY)), { pinned: false });

  const corrupt = setup(t, { saved: "{kaputt" });
  assert.equal(corrupt.ctrl.isPinned(), false);
});

test("Navigation Phase 1: Tastatursteuerung und Kopfzeilen-Tab-Synchronisierung", async (t) => {
  const { w, d, q } = setup(t);
  const rail = q("#navRail");
  const tabs = q("#tabs");
  const tabShort = q("#tabShort");
  const tabEffects = q("#tabEffects");
  const tabPreferences = q("#tabPreferences");

  // Fokus öffnet Overlay sofort, Escape schließt es.
  tabShort.focus();
  rail.dispatchEvent(new w.FocusEvent("focusin", { bubbles: true }));
  assert.equal(rail.classList.contains("is-open"), true);

  rail.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(rail.classList.contains("is-open"), false);

  // Pfeiltasten, Home und End navigieren durch alle Tabs inkl. Einstellungen.
  tabShort.focus();
  tabShort.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  assert.equal(d.activeElement, tabEffects);
  assert.equal(tabEffects.tabIndex, 0);
  assert.equal(tabShort.tabIndex, -1);

  tabEffects.dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true }));
  assert.equal(d.activeElement, tabPreferences);

  tabPreferences.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  assert.equal(d.activeElement, tabShort);

  tabShort.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  assert.equal(d.activeElement, tabPreferences);

  tabPreferences.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  assert.equal(d.activeElement, tabShort);

  // Klick auf einen Tab aktualisiert die aktive Tab-Anzeige in der Kopfzeile.
  tabPreferences.click();
  assert.equal(q("#navActiveTab").textContent, "Einstellungen");

  // Programmatisches Umschalten (wie in main.js) synchronisiert ebenfalls.
  tabShort.setAttribute("aria-selected", "false");
  tabShort.classList.remove("active");
  tabPreferences.setAttribute("aria-selected", "false");
  tabPreferences.classList.remove("active");
  tabEffects.setAttribute("aria-selected", "true");
  tabEffects.classList.add("active");
  await wait(5);
  assert.equal(q("#navActiveTab").textContent, "Effekte");

  assert.ok(tabs);
});

test("Navigation klappt nach Mausklick trotz Button-Fokus wieder ein", async t => {
  const {w,q}=setup(t,{openDelay:1,closeDelay:1});
  const rail=q("#navRail"), tab=q("#tabMemes");
  rail.dispatchEvent(new w.MouseEvent("mouseenter"));
  await wait(15);
  assert.ok(rail.classList.contains("is-open"));
  tab.dispatchEvent(new w.MouseEvent("mousedown",{bubbles:true}));
  tab.focus();
  tab.click();
  rail.dispatchEvent(new w.MouseEvent("mouseleave"));
  await wait(15);
  assert.equal(rail.classList.contains("is-open"),false);
});

test("Kompaktmodus bleibt unabhängig von Pin und Layout gespeichert", t=>{
  const {w,d,ctrl,q}=setup(t);
  const button=q("#compactUI");
  assert.equal(button.getAttribute("aria-pressed"),"false");
  button.click();
  assert.ok(q("#panel").classList.contains("compact"));
  assert.equal(q("#layoutEdit").getAttribute("aria-pressed"),"false");
  assert.equal(ctrl.isPinned(),false);
  ctrl.destroy();
  q("#panel").classList.remove("compact");
  const next=navigation.mount({doc:d,win:w});
  assert.ok(q("#panel").classList.contains("compact"));
  assert.equal(button.getAttribute("aria-pressed"),"true");
  button.click();
  assert.equal(w.localStorage.getItem("trippy.compact.v1"),"0");
  assert.equal(q("#panel").classList.contains("compact"),false);
  next.destroy();
});
