const { call } = require("./bridge");
const { liveSync } = require("./live-sync");

// Capture the exact timeline clip, independently of later library selections.
function bindScale(root, prefix, method, track, status) {
  const box = root.querySelector("#" + prefix + "Live");
  box.innerHTML = `
    <strong></strong>
    <div class="overlay-size">
      <input id="${prefix}LiveRange" type="range" min="1" max="1000" value="100" aria-label="Größe auf ${track} live ändern">
      <input id="${prefix}LiveScale" type="number" min="1" max="1000" value="100" aria-label="Größe auf ${track} in Prozent"> %
    </div>`;
  const [range, number] = box.querySelectorAll("input");
  const sync = liveSync(async (scale, target) => {
    await call(method, target.projectId, target.seqId, {clipNodeId: target.clipNodeId, scale});
    return target.name + " auf " + track + " · " + scale + " %";
  }, status);
  function edit(value) {
    const scale = Number(value);
    if (scale >= 1 && scale <= 1000) sync.edit(scale);
  }
  range.oninput = () => { number.value = range.value; edit(range.value); };
  number.oninput = () => {
    if (!number.value || !number.validity.valid) return;
    range.value = number.value;
    edit(number.value);
  };
  number.onchange = () => { number.value = range.value; };
  return {
    flush: sync.flush,
    attach(info, placed, name) {
      box.hidden = true;
      if (!placed?.clipNodeId) throw Error("Clip eingefügt, aber nicht eindeutig erkannt. Größe in Premiere ändern.");
      sync.bind({projectId: info.projectId, seqId: info.seqId, clipNodeId: placed.clipNodeId, name});
      range.value = number.value = "100";
      box.querySelector("strong").textContent = "Live-Größe · " + track + " · " + name;
      box.hidden = false;
      box.scrollIntoView?.({block:"nearest"});
    }
  };
}
module.exports = { bindScale };
