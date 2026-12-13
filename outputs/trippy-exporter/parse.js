// Liest Kategorieseiten von myinstants.com und baut daraus die Sound-Liste fuer TRIPPY STUDIO.
// Wird von background.js (Erweiterung) und von den Node-Tests gemeinsam genutzt.
(function (root) {
  'use strict';

  const ORIGIN = 'https://www.myinstants.com';
  const CATEGORIES = [
    { key: 'viral', name: 'Viral', path: '/en/categories/viral/' },
    { key: 'tiktok', name: 'TikTok Trends', path: '/en/categories/tiktok%20trends/' },
    { key: 'sfx', name: 'Sound Effects', path: '/en/categories/sound%20effects/' }
  ];
  const MAX_PAGES = 30;
  const MAX_LIMIT = 500;

  const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function decode(text) {
    return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
      if (code[0] === '#') {
        const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
      }
      return Object.prototype.hasOwnProperty.call(NAMED, code.toLowerCase()) ? NAMED[code.toLowerCase()] : all;
    });
  }

  function cleanName(raw) {
    return decode(String(raw).replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  // Ein Treffer pro <div class="instant">: Play-Knopf (MP3, ID, Slug) und Link mit dem Namen.
  function parsePage(html) {
    const sounds = [];
    const blocks = String(html).split('<div class="instant">').slice(1);
    for (const block of blocks) {
      const play = block.match(/play\('([^']+)',\s*'loader-(\d{1,12})',\s*'([A-Za-z0-9_-]{1,160})'\)/);
      const link = block.match(/<a href="(\/[a-z]{2}(?:-[a-z]{2})?\/instant\/[A-Za-z0-9_-]{1,160}\/)"[^>]*class="instant-link[^"]*"[^>]*>([\s\S]*?)<\/a>/);
      if (!play || !link) continue;
      const mp3 = play[1];
      if (!/^\/media\/sounds\/[A-Za-z0-9._%()\-]{1,200}\.mp3$/i.test(mp3)) continue;
      const name = cleanName(link[2]);
      if (!name) continue;
      sounds.push({
        id: play[2],
        slug: play[3],
        name,
        mp3: ORIGIN + mp3,
        page: ORIGIN + link[1]
      });
    }
    return sounds;
  }

  function pageUrl(category, page) {
    return ORIGIN + category.path + (page > 1 ? '?page=' + page : '');
  }

  // Seite 1 leitet auf eine Laenderliste weiter (z. B. .../de/); die Folgeseiten bleiben in derselben Liste.
  function listBase(url, category) {
    try {
      const u = new URL(url);
      if (u.origin === ORIGIN && u.pathname.startsWith(category.path)) return ORIGIN + u.pathname;
    } catch (e) { /* faellt auf den Kategoriepfad zurueck */ }
    return ORIGIN + category.path;
  }

  const wait = (ms, signal) => new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(Error('Abgebrochen'));
    const timer = setTimeout(resolve, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(timer); reject(Error('Abgebrochen')); }, { once: true });
  });

  // fetchPage(url) -> { status, text, url }  (url = Adresse nach Weiterleitung, z. B. .../de/)
  async function exportSounds(fetchPage, options) {
    const opts = options || {};
    const keys = Array.isArray(opts.keys) && opts.keys.length ? opts.keys : CATEGORIES.map(c => c.key);
    const limit = Math.max(1, Math.min(MAX_LIMIT, parseInt(opts.limit, 10) || 200));
    const delay = opts.delay == null ? 700 : opts.delay;
    const progress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const byId = new Map();
    const categories = [];
    let first = true;

    for (const category of CATEGORIES.filter(c => keys.includes(c.key))) {
      const seen = new Set();
      let finalUrl = pageUrl(category, 1);
      let pages = 0;
      for (let page = 1; page <= MAX_PAGES && seen.size < limit; page++) {
        if (!first) await wait(delay, opts.signal);
        first = false;
        if (opts.signal && opts.signal.aborted) throw Error('Abgebrochen');
        const url = page === 1 ? pageUrl(category, 1) : listBase(finalUrl, category) + '?page=' + page;
        const response = await fetchPage(url);
        if (response.status === 404) break;
        if (response.status !== 200) throw Error(category.name + ' Seite ' + page + ': HTTP ' + response.status);
        if (page === 1 && response.url) finalUrl = response.url;
        const found = parsePage(response.text);
        pages++;
        if (!found.length) break;
        for (const sound of found) {
          if (seen.size >= limit || seen.has(sound.id)) continue;
          seen.add(sound.id);
          const known = byId.get(sound.id);
          if (known) {
            known.categories.push(category.name);
          } else {
            byId.set(sound.id, Object.assign(sound, { categories: [category.name], rank: seen.size }));
          }
        }
        progress({ category: category.name, page, count: seen.size, limit });
      }
      categories.push({ key: category.key, name: category.name, url: finalUrl, pages, count: seen.size });
    }

    return {
      format: 'trippy-sounds',
      version: 1,
      source: 'myinstants',
      exportedAt: new Date().toISOString(),
      limit,
      categories,
      sounds: Array.from(byId.values())
    };
  }

  const api = { ORIGIN, CATEGORIES, MAX_LIMIT, decode, parsePage, pageUrl, exportSounds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TrippySounds = api;
})(typeof self !== 'undefined' ? self : this);
