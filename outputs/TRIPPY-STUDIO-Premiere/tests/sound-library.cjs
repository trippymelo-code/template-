const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require(path.join(__dirname, '..', '..', '09 Sound Library', 'import.cjs'));

// MPEG-1 Layer III, 128 kbit/s, 44,1 kHz: 417 Bytes und 1152 Samples pro Frame.
function mp3(frames, seed, tag) {
  const parts = [];
  if (tag) {
    const body = Buffer.from('TIT2 ' + tag);
    parts.push(Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, body.length]), body);
  }
  for (let f = 0; f < frames; f++) {
    const frame = Buffer.alloc(417, (seed + f) & 0x7f);
    frame[0] = 0xff; frame[1] = 0xfb; frame[2] = 0x90; frame[3] = 0x00;
    parts.push(frame);
  }
  return Buffer.concat(parts);
}
function wav(seconds) {
  const rate = 8000, data = Buffer.alloc(rate * seconds * 2, 1);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

test('Sound Library: MP3-Länge und Audio-Hash ohne Tags', () => {
  const a = L.readMp3(mp3(100, 1));
  assert.equal(a.duration, Math.round(100 * 1152 / 44100 * 1000) / 1000);
  const b = L.readMp3(mp3(100, 1, 'Anderer Name'));
  assert.equal(b.audioHash, a.audioHash, 'gleiche Aufnahme mit anderem ID3-Tag');
  assert.notEqual(L.readMp3(mp3(100, 2)).audioHash, a.audioHash);
  assert.equal(L.readMp3(Buffer.from('keine audiodatei')), null);
  assert.equal(L.readWav(wav(2)).duration, 2);
});

test('Sound Library: Exportliste nur mit myinstants-MP3s', () => {
  const ok = { id: '5336', name: ' Deadlock  ult ', mp3: 'https://www.myinstants.com/media/sounds/deadlock-ult.mp3', page: 'https://www.myinstants.com/en/instant/deadlock-ult-5336/', categories: ['Viral'], rank: 3 };
  assert.deepEqual(L.safeSound(ok), { id: '5336', name: 'Deadlock ult', mp3: ok.mp3, page: ok.page, categories: ['Viral'], rank: 3 });
  for (const mp3 of ['https://evil.example/media/sounds/a.mp3', 'http://www.myinstants.com/media/sounds/a.mp3',
    'https://www.myinstants.com/media/sounds/a.mp3?x=1', 'https://www.myinstants.com/media/other/a.mp3', 'https://www.myinstants.com/media/sounds/a.exe'])
    assert.equal(L.safeSound({ ...ok, mp3 }), null, mp3);
  assert.equal(L.safeSound({ ...ok, id: '../1' }), null);
  const limited = L.limitPerCategory([
    { id: '1', rank: 2, categories: ['Viral'] }, { id: '2', rank: 1, categories: ['Viral'] },
    { id: '3', rank: 3, categories: ['Viral'] }, { id: '4', rank: 1, categories: ['Sound Effects'] }], 2);
  assert.deepEqual(limited.map(s => s.id).sort(), ['1', '2', '4']);
});

test('Sound Library: Import lädt, sortiert Doppelte aus und lädt nichts zweimal', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'trippy-sounds-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const lists = path.join(root, 'Liste');
  fs.mkdirSync(lists);
  const base = 'https://www.myinstants.com/media/sounds/';
  const sound = (id, slug, name, cat, rank) => ({ id, slug, name, mp3: base + slug + '.mp3', page: 'https://www.myinstants.com/en/instant/' + slug + '/', categories: [cat], rank });
  fs.writeFileSync(path.join(lists, 'sounds_2026-12-13_02-07.json'), JSON.stringify({
    format: 'trippy-sounds', version: 1, source: 'myinstants', sounds: [
      sound('1', 'vine-boom', 'VINE BOOM', 'Sound Effects', 1),
      sound('2', 'vine-boom-reupload', 'Vine Boom (laut)', 'Viral', 1), // gleiche Audiodaten, anderer Tag
      sound('3', 'bruh', 'Bruh', 'Viral', 2),
      sound('4', 'bruh-2', 'bruh!!', 'TikTok Trends', 1), // gleicher Name + Länge
      sound('5', 'kaputt', 'Kaputt', 'Viral', 3),
      { id: '6', name: 'Fremd', mp3: 'https://evil.example/x.mp3', categories: ['Viral'] }
    ]
  }));
  const files = {
    'vine-boom': mp3(40, 1), 'vine-boom-reupload': mp3(40, 1, 'reupload'),
    bruh: mp3(30, 5), 'bruh-2': mp3(30, 9), kaputt: Buffer.from('<html>')
  };
  const fetched = [];
  const fakeFetch = async url => {
    fetched.push(url);
    const slug = url.slice(base.length, -4);
    const body = files[slug];
    return { ok: !!body, status: body ? 200 : 404, headers: { get: () => 'audio/mpeg' }, body: null,
      arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length) };
  };
  const lib = L.createLibrary(root, { lists: [lists], fetch: fakeFetch, delay: 0 });
  fs.writeFileSync(path.join(root, 'Eingang', 'Mein Sound.wav'), wav(1));
  fs.utimesSync(path.join(root, 'Eingang', 'Mein Sound.wav'), new Date(Date.now() - 10000), new Date(Date.now() - 10000));
  const first = await lib.scan();
  assert.equal(first.unique, 3, 'Vine Boom, Bruh, eigene WAV');
  assert.equal(first.duplicates, 2);
  assert.ok(first.errors.some(e => /Kaputt/.test(e)));
  assert.ok(!fetched.some(u => u.includes('evil')));
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'Katalog.json'), 'utf8'));
  const vine = catalog.find(i => i.name === 'VINE BOOM');
  assert.deepEqual(vine.categories.sort(), ['Sound Effects', 'Viral']);
  assert.deepEqual(vine.sources.map(s => s.id).sort(), ['1', '2']);
  assert.ok(catalog.find(i => i.name === 'Mein Sound' && i.categories[0] === 'Eigene' && i.file.endsWith('.wav')));
  for (const item of catalog) {
    assert.match(item.file, /^Medien\/[a-f0-9]{64}\.(mp3|wav)$/);
    assert.ok(fs.existsSync(path.join(root, item.file)));
  }
  assert.equal(fs.readdirSync(path.join(root, 'Medien')).length, 3);
  const count = fetched.length;
  const second = await lib.scan();
  assert.equal(second.added, 0);
  assert.equal(fetched.length, count, 'bekannte Sounds werden nicht erneut geladen, kaputte erst nach Wartezeit');
});
