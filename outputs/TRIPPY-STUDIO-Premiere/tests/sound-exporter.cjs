const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const S = require(path.join(__dirname, '..', '..', 'sound-exporter', 'parse.js'));

function instant(id, slug, name, mp3) {
  return '<div class="instant">\n<div class="circle small-button-background" style="background-color:#FF0000;"></div>\n' +
    '<button class="small-button" onclick="play(\'' + (mp3 || '/media/sounds/' + slug + '.mp3') + '\', \'loader-' + id + '\', \'' + slug + '-1\')" title="Play" type="button"></button>\n' +
    '<div id="loader-' + id + '" class="loader"></div>\n<div class="small-button-shadow"></div>\n' +
    '<a href="/en/instant/' + slug + '-1/" class="instant-link link-secondary">' + name + '</a>\n</div>';
}
const page = items => '<html><body><div id="instants_container">' + items.join('\n') + '</div></body></html>';

test('parsePage liest Name, MP3, ID und Seite', () => {
  const sounds = S.parsePage(page([instant(390826, 'indian-christmas', 'Hello I&#x27;m Bark &amp; Co')]));
  assert.deepStrictEqual(sounds, [{
    id: '390826', slug: 'indian-christmas-1', name: "Hello I'm Bark & Co",
    mp3: 'https://www.myinstants.com/media/sounds/indian-christmas.mp3',
    page: 'https://www.myinstants.com/en/instant/indian-christmas-1/'
  }]);
});

test('parsePage verwirft fremde oder kaputte Links', () => {
  const sounds = S.parsePage(page([
    instant(1, 'ok', 'OK'),
    instant(2, 'evil', 'Evil', 'https://evil.example/x.mp3'),
    instant(3, 'dots', 'Dots', '/media/sounds/../../x.mp3x'),
    instant(4, 'empty', '   ')
  ]));
  assert.deepStrictEqual(sounds.map(s => s.id), ['1']);
});

function site(pages) {
  const calls = [];
  const fetchPage = async url => {
    calls.push(url);
    const u = new URL(url);
    const n = parseInt(u.searchParams.get('page') || '1', 10);
    const key = decodeURIComponent(u.pathname).replace(/\/[a-z]{2}\/$/, '/') + '#' + n;
    if (!pages[key]) return { status: 404, text: '', url };
    return { status: 200, text: page(pages[key]), url: url.replace('/viral/', '/viral/de/') };
  };
  return { calls, fetchPage };
}

test('exportSounds blättert, begrenzt pro Kategorie und führt Doppelte zusammen', async () => {
  const viral1 = Array.from({ length: 36 }, (_, i) => instant(100 + i, 'v' + i, 'Viral ' + i));
  const viral2 = Array.from({ length: 36 }, (_, i) => instant(200 + i, 'w' + i, 'Viral2 ' + i));
  const sfx1 = [instant(100, 'v0', 'Viral 0'), instant(300, 's1', 'Boom'), instant(300, 's1', 'Boom')];
  const { calls, fetchPage } = site({
    '/en/categories/viral/#1': viral1,
    '/en/categories/viral/#2': viral2,
    '/en/categories/sound effects/#1': sfx1
  });
  const progress = [];
  const result = await S.exportSounds(fetchPage, { keys: ['viral', 'sfx'], limit: 40, delay: 0, onProgress: p => progress.push(p) });
  assert.strictEqual(result.format, 'trippy-sounds');
  assert.deepStrictEqual(result.categories.map(c => [c.key, c.count, c.pages]), [['viral', 40, 2], ['sfx', 2, 1]]);
  assert.strictEqual(result.categories[0].url, 'https://www.myinstants.com/en/categories/viral/de/');
  assert.strictEqual(result.sounds.length, 41);
  const shared = result.sounds.find(s => s.id === '100');
  assert.deepStrictEqual(shared.categories, ['Viral', 'Sound Effects']);
  assert.strictEqual(result.sounds.find(s => s.id === '203').rank, 40);
  assert.ok(!calls.some(u => u.includes('tiktok')), 'nicht gewählte Kategorie wird nicht geladen');
  assert.ok(calls.includes('https://www.myinstants.com/en/categories/sound%20effects/?page=2'));
  assert.ok(calls.includes('https://www.myinstants.com/en/categories/viral/de/?page=2'), 'Folgeseite bleibt in der Laenderliste');
  assert.ok(progress.length >= 3);
});

test('exportSounds stoppt bei Fehlern und Abbruch', async () => {
  await assert.rejects(S.exportSounds(async url => ({ status: 503, text: '', url }), { keys: ['viral'], delay: 0 }), /HTTP 503/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(S.exportSounds(async url => ({ status: 200, text: page([instant(1, 'a', 'A')]), url }),
    { keys: ['viral', 'sfx'], delay: 5, signal: controller.signal }), /Abgebrochen/);
});

test('Erweiterung: Manifest verlangt nur Downloads und myinstants', () => {
  const manifest = require(path.join(__dirname, '..', '..', 'sound-exporter', 'manifest.json'));
  assert.deepStrictEqual(manifest.permissions, ['downloads']);
  assert.deepStrictEqual(manifest.host_permissions, ['https://www.myinstants.com/*']);
  assert.deepStrictEqual(S.CATEGORIES.map(c => c.name), ['Viral', 'TikTok Trends', 'Sound Effects']);
});
