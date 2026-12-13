(() => {
  if (window.__dceLoaded) return;
  window.__dceLoaded = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let running = false;
  let stopRequested = false;

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'DCE_START' && !running) {
      run(msg.options).catch(error => {
        running = false;
        ui("Export fehlgeschlagen: " + error.message, true);
      });
    }
  });

  // ---------- Overlay (Fortschritt + Stopp) ----------
  let overlay;
  function ui(text, done = false) {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.style.cssText =
        'position:fixed;top:12px;right:12px;z-index:999999;background:#1e1f22;color:#dbdee1;' +
        'border:1px solid #5865f2;border-radius:8px;padding:10px 12px;font:13px system-ui;' +
        'box-shadow:0 4px 16px rgba(0,0,0,.5);min-width:220px';
      overlay.innerHTML =
        '<div style="font-weight:600;margin-bottom:6px">Discord Export</div>' +
        '<div id="dce-text"></div>' +
        '<button id="dce-btn" style="margin-top:8px;width:100%;padding:6px;border:0;border-radius:4px;' +
        'background:#da373c;color:#fff;cursor:pointer">Stoppen &amp; speichern</button>';
      document.body.appendChild(overlay);
      overlay.querySelector('#dce-btn').onclick = () => {
        if (running) { stopRequested = true; ui('Stoppe …'); }
        else { overlay.remove(); overlay = null; }
      };
    }
    overlay.querySelector('#dce-text').textContent = text;
    const btn = overlay.querySelector('#dce-btn');
    btn.textContent = done ? 'Schließen' : 'Stoppen & speichern';
    btn.style.background = done ? '#4e5058' : '#da373c';
  }

  // ---------- DOM-Helfer ----------
  const getList = () => document.querySelector('ol[data-list-id="chat-messages"]');

  function getScroller(el) {
    while (el && el !== document.body) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight) return el;
      el = el.parentElement;
    }
    return null;
  }

  function isChannelStart(list) {
    // Discord zeigt am Anfang eines Kanals/DMs einen Willkommensblock
    return !!list.querySelector('[class*="emptyChannel"], [class*="beginningOf"], [class*="welcomeMessage"]');
  }

  const BLOCK = new Set(['DIV', 'PRE', 'BLOCKQUOTE', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'P']);

  // Text inkl. Emoji-Alt-Texten und Zeilenumbrüchen
  function nodeText(node) {
    let out = '';
    node.childNodes.forEach((c) => {
      if (c.nodeType === Node.TEXT_NODE) { out += c.textContent; return; }
      if (c.nodeType !== Node.ELEMENT_NODE) return;
      const cls = typeof c.className === 'string' ? c.className : '';
      if (/edited|timestamp/i.test(cls) || c.tagName === 'TIME') return;
      if (c.tagName === 'IMG') { out += c.alt || ''; return; }
      if (c.tagName === 'BR') { out += '\n'; return; }
      const inner = nodeText(c);
      out += BLOCK.has(c.tagName) ? '\n' + inner + '\n' : inner;
    });
    return out;
  }
  const clean = (t) => t.replace(/\n{3,}/g, '\n\n').trim();

  function normalizeUrl(u) {
    try {
      const url = new URL(u, location.href);
      if (url.hostname === 'media.discordapp.net' && url.pathname.startsWith('/attachments/')) {
        url.hostname = 'cdn.discordapp.com';
      }
      ['width', 'height', 'format', 'quality'].forEach((p) => url.searchParams.delete(p));
      return url.toString();
    } catch { return null; }
  }

  function extract(li) {
    const id = li.id.split('-').pop();
    if (!/^\d+$/.test(id)) return null;

    const nameEl = document.getElementById('message-username-' + id);
    const author = nameEl ? (nameEl.querySelector('[class*="username"]') || nameEl).textContent.trim() : null;
    const avatar = nameEl ? li.querySelector('img[class*="avatar"]')?.src || null : null;

    const timeEl = document.getElementById('message-timestamp-' + id) || li.querySelector('time[datetime]');
    const timestamp = timeEl ? timeEl.getAttribute('datetime') : null;

    const contentEl = document.getElementById('message-content-' + id);
    const content = contentEl ? clean(nodeText(contentEl)) : '';
    const edited = !!contentEl?.querySelector('[class*="edited"]');

    let reply = null;
    const replyEl = document.getElementById('message-reply-context-' + id);
    if (replyEl) {
      const rAuthor = replyEl.querySelector('[class*="username"]')?.textContent.trim() || '';
      const rText = replyEl.querySelector('[id^="message-content-"]');
      reply = { author: rAuthor.replace(/^@/, ''), text: rText ? clean(nodeText(rText)) : '' };
    }

    const attachments = new Set();
    const links = new Set();
    const acc = document.getElementById('message-accessories-' + id);
    if (acc) {
      acc.querySelectorAll('a[href], img[src], video[src], video source[src], audio[src], audio source[src]').forEach((el) => {
        const raw = el.getAttribute('href') || el.getAttribute('src');
        const u = normalizeUrl(raw);
        if (!u) return;
        if (/\/attachments\//.test(u)) attachments.add(u);
        else if (el.tagName === 'A' && /^https?:/.test(u)) links.add(u);
      });
    }

    return { id, timestamp, author, avatar, content, edited, reply, attachments: [...attachments], links: [...links] };
  }

  // ---------- Hauptablauf ----------
  async function run(opt) {
    running = true;
    stopRequested = false;
    const msgs = new Map();

    const list = getList();
    const scroller = list && getScroller(list);
    if (!list || !scroller) {
      ui('Kein Chat gefunden. Öffne einen Kanal oder DM.', true);
      running = false;
      return;
    }

    const sinceTs = opt.since ? new Date(opt.since + 'T00:00:00').getTime() : null;

    const collect = () => {
      let added = 0;
      if (opt.panelTarget && location.pathname !== opt.panelTarget) {
        stopRequested = true;
        return 0;
      }
      const l = getList();
      if (!l) return 0;
      l.querySelectorAll('li[id^="chat-messages-"]').forEach((li) => {
        const m = extract(li);
        if (!m) return;
        const old = msgs.get(m.id);
        if (!old) { msgs.set(m.id, m); added++; }
        else if (!old.author && m.author) { old.author = m.author; old.avatar = m.avatar; }
      });
      return added;
    };

    const oldestTs = () => {
      let min = Infinity;
      msgs.forEach((m) => { if (m.timestamp) min = Math.min(min, Date.parse(m.timestamp)); });
      return min;
    };

    ui('Starte …');
    scroller.scrollTop = scroller.scrollHeight;
    await sleep(800);
    collect();

    let idle = 0;
    while (!stopRequested) {
      scroller.scrollTop = Math.max(0, scroller.scrollTop - scroller.clientHeight * 0.8);
      await sleep(opt.delay);
      const added = collect();
      ui(`${msgs.size} Nachrichten gesammelt …`);

      if (opt.limit && msgs.size >= opt.limit) break;
      if (sinceTs && oldestTs() < sinceTs) break;

      if (scroller.scrollTop <= 2) {
        if (isChannelStart(getList())) { collect(); break; }
        idle = added === 0 ? idle + 1 : 0;
        if (idle >= 8) break; // ~8 s nichts nachgeladen → Ende
        await sleep(1000);
      } else {
        idle = 0;
      }
    }

    // Sortieren (Discord-IDs sind zeitlich sortierbar)
    let all = [...msgs.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    // Gruppierte Nachrichten erben Autor/Avatar der vorherigen
    let last = { author: 'Unbekannt', avatar: null };
    all.forEach((m) => {
      if (m.author) last = m; else { m.author = last.author; m.avatar = last.avatar; }
    });
    if (sinceTs) all = all.filter((m) => !m.timestamp || Date.parse(m.timestamp) >= sinceTs);
    if (opt.limit && all.length > opt.limit) all = all.slice(-opt.limit);

    if (opt.panelTarget && location.pathname !== opt.panelTarget) {
      ui("Kanal gewechselt. Export abgebrochen.", true);
      running = false;
      return;
    }
    await save(all, opt);
    running = false;
  }

  // ---------- Export ----------
  const safe = (s) => (s || 'export').replace(/[^\p{L}\p{N} ._-]+/gu, '_').replace(/\s+/g, ' ').trim().slice(0, 60);

  function channelName() {
    const parts = document.title.split('|').map((s) => s.trim()).filter((s) => s && s !== 'Discord');
    return parts.join(' - ') || 'Discord';
  }

  function download(url, filename) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'DCE_DOWNLOAD', url, filename }, (res) => resolve(res || { ok: false }));
    });
  }

  const dataUrl = (text, mime) => `data:${mime};charset=utf-8,` + encodeURIComponent(text);

  async function save(all, opt) {
    const title = channelName();
    const stamp = opt.panelTarget ? new Date().toISOString().replace(/[:.]/g, "-") : new Date().toISOString().slice(0, 10);
    const channelNames = {
      "1245526502901284935": "Community-memes",
      "1244976268534091816": "Community-general",
      "1231286447131328544": "Deadlock-deadlock-chat"
    };
    const label = opt.panelTarget && channelNames[opt.panelTarget.split("/").pop()];
    const folder = `DiscordExport/${label || safe(title)} ${stamp}`;
    const localPath = new Map();

    if (!opt.panelTarget && opt.attachments) {
      const urls = all.flatMap((m) => m.attachments.map((u, i) => ({ m, u, i })));
      let n = 0;
      for (const { m, u, i } of urls) {
        let name = decodeURIComponent(new URL(u).pathname.split('/').pop() || 'datei');
        name = `${m.id}_${i}_${safe(name)}`;
        const res = await download(u, `${folder}/attachments/${name}`);
        if (res.ok) localPath.set(u, `attachments/${name}`);
        n++;
        ui(`Anhänge: ${n}/${urls.length}`);
        await sleep(150);
      }
    }

    const messages = opt.panelTarget ? all.filter(m => m.attachments.length)
      .map(({id,timestamp,attachments}) => ({id,timestamp,attachments})) : all;
    const files = {
      html: () => [buildHtml(all, title, localPath), 'text/html'],
      json: () => [JSON.stringify({ trippyImport: opt.panelTarget ? 1 : undefined, channel: title, url: opt.panelTarget ? location.origin + opt.panelTarget : location.href, exportedAt: new Date().toISOString(), count: messages.length, messages }, null, 2), 'application/json'],
      txt: () => [buildTxt(all, title), 'text/plain'],
      csv: () => [buildCsv(all), 'text/csv'],
    };
    for (const f of (opt.panelTarget ? ['json'] : opt.formats)) {
      const [text, mime] = files[f]();
      const res = await download(dataUrl(text, mime), `${folder}/chat.${f}`);
      if (!res.ok && opt.panelTarget) {
        fallbackDownload(text, mime, 'chat.json');
        return ui('chat.json bitte in 07 Meme Library/Eingang speichern.', true);
      }
      if (!res.ok) fallbackDownload(text, mime, `${safe(title)}.${f}`);
    }

    if (opt.panelTarget) return ui(`Fertig · ${messages.length} Nachrichten mit Anhängen.\nDownloads/${folder}/chat.json`, true);
    ui(`Fertig: ${all.length} Nachrichten exportiert.\nOrdner: Downloads/${folder}`, true);
  }

  function fallbackDownload(text, mime, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const fmtDate = (ts) => (ts ? new Date(ts).toLocaleString('de-DE') : '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linkify = (s) => esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);

  function buildTxt(all, title) {
    const lines = [`Discord-Export: ${title}`, `Exportiert: ${new Date().toLocaleString('de-DE')}`, `Nachrichten: ${all.length}`, ''];
    all.forEach((m) => {
      lines.push(`[${fmtDate(m.timestamp)}] ${m.author}${m.edited ? ' (bearbeitet)' : ''}`);
      if (m.reply) lines.push(`  ↳ Antwort auf ${m.reply.author}: ${m.reply.text.slice(0, 80)}`);
      if (m.content) lines.push(m.content);
      m.attachments.forEach((u) => lines.push(`  [Anhang] ${u}`));
      lines.push('');
    });
    return lines.join('\n');
  }

  function buildCsv(all) {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['id', 'timestamp', 'author', 'content', 'edited', 'reply_to', 'attachments'].join(',')];
    all.forEach((m) => rows.push([m.id, m.timestamp, m.author, m.content, m.edited, m.reply ? m.reply.author : '', m.attachments.join(' ')].map(q).join(',')));
    return '﻿' + rows.join('\n');
  }

  function buildHtml(all, title, localPath) {
    const isImg = (u) => /\.(png|jpe?g|gif|webp)(\?|$)/i.test(u);
    const isVid = (u) => /\.(mp4|webm|mov)(\?|$)/i.test(u);
    let prev = null;
    const body = all.map((m) => {
      const grouped = prev && prev.author === m.author && !m.reply &&
        m.timestamp && prev.timestamp && Date.parse(m.timestamp) - Date.parse(prev.timestamp) < 7 * 60 * 1000;
      prev = m;
      const att = m.attachments.map((u) => {
        const src = localPath.get(u) || u;
        if (isImg(u)) return `<a href="${esc(src)}" target="_blank"><img class="att" src="${esc(src)}" loading="lazy"></a>`;
        if (isVid(u)) return `<video class="att" controls src="${esc(src)}"></video>`;
        return `<a class="file" href="${esc(src)}" target="_blank">📎 ${esc(decodeURIComponent(u.split('/').pop().split('?')[0]))}</a>`;
      }).join('');
      const links = m.links.length ? `<div class="links">${m.links.map((l) => `<a href="${esc(l)}" target="_blank">${esc(l)}</a>`).join('<br>')}</div>` : '';
      const reply = m.reply ? `<div class="reply">↳ <b>${esc(m.reply.author)}</b> ${esc(m.reply.text.slice(0, 120))}</div>` : '';
      const head = grouped ? '' :
        `<img class="av" src="${esc(m.avatar || '')}" onerror="this.style.visibility='hidden'"><div class="head"><b>${esc(m.author)}</b><span>${fmtDate(m.timestamp)}</span></div>`;
      return `<div class="msg${grouped ? ' g' : ''}" id="m${m.id}">${head}<div class="body">${reply}<div class="txt">${linkify(m.content)}${m.edited ? ' <small>(bearbeitet)</small>' : ''}</div>${att}${links}</div></div>`;
    }).join('\n');

    return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{margin:0;background:#313338;color:#dbdee1;font:15px/1.375 system-ui,sans-serif}
header{position:sticky;top:0;background:#2b2d31;padding:12px 20px;border-bottom:1px solid #1e1f22}
header h1{margin:0;font-size:16px;color:#fff}header p{margin:2px 0 0;color:#949ba4;font-size:12px}
main{padding:16px 0}.msg{position:relative;padding:2px 20px 2px 76px;margin-top:16px}.msg.g{margin-top:0}
.msg:hover{background:#2e3035}.av{position:absolute;left:20px;top:4px;width:40px;height:40px;border-radius:50%}
.head b{color:#fff;margin-right:8px}.head span{color:#949ba4;font-size:12px}
.txt{white-space:pre-wrap;word-wrap:break-word}.txt small{color:#949ba4;font-size:10px}
.reply{color:#b5bac1;font-size:13px;margin-bottom:2px}.att{display:block;max-width:400px;max-height:350px;border-radius:6px;margin-top:6px}
.file{display:inline-block;margin-top:6px;background:#2b2d31;border:1px solid #1e1f22;padding:8px 12px;border-radius:6px}
a{color:#00a8fc}.links{font-size:13px;margin-top:4px}
</style></head><body><header><h1>${esc(title)}</h1><p>${all.length} Nachrichten · exportiert am ${new Date().toLocaleString('de-DE')}</p></header><main>
${body}
</main></body></html>`;
  }
})();
