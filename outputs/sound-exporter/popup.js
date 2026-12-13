const $ = id => document.getElementById(id);
const send = message => chrome.runtime.sendMessage(message);

const saved = parseInt(localStorage.getItem('trippy.sounds.limit'), 10);
if (saved >= 1 && saved <= 500) $('limit').value = $('limitRange').value = saved;

function clamp(value) {
  const n = parseInt(value, 10);
  return Math.max(1, Math.min(500, isNaN(n) ? 200 : n));
}
$('limit').addEventListener('change', () => { $('limit').value = $('limitRange').value = clamp($('limit').value); });
$('limitRange').addEventListener('input', () => { $('limit').value = $('limitRange').value; });

function show(state) {
  $('status').textContent = state.text || '';
  $('start').disabled = !!state.running;
  $('stop').disabled = !state.running;
  $('done').replaceChildren(...(state.done || []).map(line => {
    const li = document.createElement('li');
    li.textContent = line;
    return li;
  }));
}

async function refresh() {
  try { show(await send({ type: 'TSE_STATUS' })); } catch (e) { $('status').textContent = e.message; }
}

$('start').addEventListener('click', async () => {
  const limit = clamp($('limit').value);
  localStorage.setItem('trippy.sounds.limit', String(limit));
  const keys = [...document.querySelectorAll('.cat:checked')].map(box => box.value);
  const answer = await send({ type: 'TSE_START', keys, limit });
  if (!answer.ok) $('status').textContent = answer.error;
  refresh();
});
$('stop').addEventListener('click', () => send({ type: 'TSE_STOP' }).then(refresh));

refresh();
setInterval(refresh, 500);
