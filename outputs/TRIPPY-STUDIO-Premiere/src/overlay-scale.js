const { call } = require("./bridge");
const { liveSync } = require("./live-sync");

// Capture the exact timeline clip, independently of later library selections.
function bindScale(root, prefix, method, track, status, opts = {}) {
  const box = root.querySelector("#" + prefix + "Live");
  const hasDur = !!opts.durationMethod;
  box.innerHTML = `
    <strong></strong>
    <div class="overlay-size">
      <span class="overlay-label">Größe</span>
      <input id="${prefix}LiveScale" type="number" min="1" max="1000" value="100" aria-label="Größe auf ${track} in Prozent"> %
      <input id="${prefix}LiveRange" type="range" min="1" max="1000" value="100" aria-label="Größe auf ${track} live ändern">
    </div>
    ${hasDur ? `
    <div class="overlay-size">
      <span class="overlay-label">Dauer</span>
      <input id="${prefix}LiveDur" type="number" min="0.1" max="60" step="0.1" value="2" aria-label="Dauer auf ${track} in Sekunden"> s
      <input id="${prefix}LiveDurRange" type="range" min="0.1" max="15" step="0.1" value="2" aria-label="Dauer auf ${track} live ändern">
    </div>` : ""}`;
  const range = box.querySelector("#" + prefix + "LiveRange");
  const number = box.querySelector("#" + prefix + "LiveScale");
  const sync = liveSync(async (scale, target) => {
    await call(method, target.projectId, target.seqId, { clipNodeId: target.clipNodeId, scale });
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

  let durRange = null, durNumber = null, durSync = null;
  if (hasDur) {
    durRange = box.querySelector("#" + prefix + "LiveDurRange");
    durNumber = box.querySelector("#" + prefix + "LiveDur");
    durSync = liveSync(async (duration, target) => {
      await call(opts.durationMethod, target.projectId, target.seqId, { clipNodeId: target.clipNodeId, duration });
      return target.name + " auf " + track + " · " + duration.toFixed(1).replace(".", ",") + " s";
    }, status);
    const editDur = (value) => {
      const duration = Number(String(value).replace(",", "."));
      if (duration >= 0.1 && duration <= 60) durSync.edit(duration);
    };
    durRange.oninput = () => { durNumber.value = durRange.value; editDur(durRange.value); };
    durNumber.oninput = () => {
      const d = Number(String(durNumber.value).replace(",", "."));
      if (!(d >= 0.1 && d <= 60)) return;
      durRange.value = String(Math.min(15, d));
      editDur(d);
    };
    durNumber.onchange = () => {
      const d = Number(String(durNumber.value).replace(",", "."));
      if (!(d >= 0.1 && d <= 60)) durNumber.value = durRange.value;
    };
  }

  return {
    async flush() {
      await sync.flush();
      if (durSync) await durSync.flush();
    },
    attach(info, placed, name, initialDuration) {
      box.hidden = true;
      if (!placed?.clipNodeId) throw Error("Clip eingefügt, aber nicht eindeutig erkannt. Größe in Premiere ändern.");
      const target = { projectId: info.projectId, seqId: info.seqId, clipNodeId: placed.clipNodeId, name };
      sync.bind(target);
      range.value = number.value = "100";
      if (durSync) {
        durSync.bind(target);
        const d = Number(initialDuration || placed.duration || 2);
        durNumber.value = String(d);
        durRange.value = String(Math.min(15, Math.max(0.1, d)));
      }
      box.querySelector("strong").textContent = (hasDur ? "Live-Größe & Dauer · " : "Live-Größe · ") + track + " · " + name;
      box.hidden = false;
      box.scrollIntoView?.({ block: "nearest" });
    }
  };
}
module.exports = { bindScale };
