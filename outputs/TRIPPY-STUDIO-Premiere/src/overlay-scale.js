const { call } = require("./bridge");
const { liveSync } = require("./live-sync");
// 0.2.25: Beim Ziehen höchstens alle 120 ms an Premiere senden, damit der Programmmonitor nachzeichnen kann.
const DRAG_INTERVAL_MS = 120;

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
    ${["X","Y"].map(axis=>`
    <div class="overlay-size">
      <span class="overlay-label">${axis==="X"?"X ↔":"Y ↕"}</span>
      <input id="${prefix}Live${axis}" type="number" min="0" max="100" step="0.1" value="50" aria-label="${axis}-Position auf ${track} in Prozent"> %
      <input id="${prefix}Live${axis}Range" type="range" min="0" max="100" step="0.1" value="50" aria-label="${axis}-Position auf ${track} live ändern">
    </div>`).join("")}
    <div class="overlay-size">
      <label for="${prefix}LiveAnim">Einblenden</label>
      <select id="${prefix}LiveAnim">${require("./core/model").animations.map(a=>`<option>${a}</option>`).join("")}</select>
      <button type="button" id="${prefix}LiveCenter">Zentrieren</button>
    </div>
    ${hasDur ? `
    <div class="overlay-size">
      <span class="overlay-label">Dauer</span>
      <input id="${prefix}LiveDur" type="number" min="0.1" max="60" step="0.1" value="2" aria-label="Dauer auf ${track} in Sekunden"> s
      <input id="${prefix}LiveDurRange" type="range" min="0.1" max="15" step="0.1" value="2" aria-label="Dauer auf ${track} live ändern">
    </div>` : ""}`;
  const range = box.querySelector("#" + prefix + "LiveRange");
  const number = box.querySelector("#" + prefix + "LiveScale");
  const field = key => box.querySelector("#" + prefix + "Live" + key);
  const animation = field("Anim");
  const sync = liveSync(async (values, target) => {
    const result = await call(method, target.projectId, target.seqId, {
      clipNodeId: target.clipNodeId, ...values, previousKeys: target.keys || ""
    });
    target.keys = result?.keys || "";
    return target.name + " auf " + track + " · " + values.scale + " % · " + values.animation;
  }, status, undefined, { interval: DRAG_INTERVAL_MS });
  function edit() {
    sync.edit({ scale: Number(range.value), x: Number(field("XRange").value)/100,
      y: Number(field("YRange").value)/100, animation: animation.value });
  }
  for(const key of ["X","Y"]) {
    const input=field(key), slider=field(key+"Range");
    slider.oninput=()=>{ input.value=slider.value; edit(); };
    input.oninput=()=>{
      if(!input.value || !input.validity.valid)return;
      slider.value=input.value; edit();
    };
    input.onchange=()=>{ input.value=slider.value; };
  }
  animation.onchange=edit;
  field("Center").onclick=()=>{
    for(const key of ["X","Y"])field(key).value=field(key+"Range").value="50";
    edit();
  };
  range.oninput = () => { number.value = range.value; edit(); };
  number.oninput = () => {
    if (!number.value || !number.validity.valid) return;
    range.value = number.value;
    edit();
  };
  number.onchange = () => { number.value = range.value; };

  let durRange = null, durNumber = null, durSync = null;
  if (hasDur) {
    durRange = box.querySelector("#" + prefix + "LiveDurRange");
    durNumber = box.querySelector("#" + prefix + "LiveDur");
    durSync = liveSync(async (duration, target) => {
      await call(opts.durationMethod, target.projectId, target.seqId, { clipNodeId: target.clipNodeId, duration });
      if(animation.value!=="Aus")edit();
      return target.name + " auf " + track + " · " + duration.toFixed(1).replace(".", ",") + " s";
    }, status, undefined, { interval: DRAG_INTERVAL_MS });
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
      if (durSync) await durSync.flush();
      await sync.flush();
    },
    attach(info, placed, name, initialDuration) {
      box.hidden = true;
      if (!placed?.clipNodeId) throw Error("Clip eingefügt, aber nicht eindeutig erkannt. Größe in Premiere ändern.");
      const target = { projectId: info.projectId, seqId: info.seqId, clipNodeId: placed.clipNodeId, name };
      sync.bind(target);
      range.value = number.value = String(placed.scale || 100);
      field("X").value=field("XRange").value="50";
      field("Y").value=field("YRange").value=String(Math.round((placed.y ?? 0.5)*1000)/10);
      animation.value="Aus";
      if (durSync) {
        durSync.bind(target);
        const d = Number(placed.duration || initialDuration || 2);
        durNumber.value = String(d);
        durRange.value = String(Math.min(15, Math.max(0.1, d)));
      }
      box.querySelector("strong").textContent = "Live bearbeiten · " + track + " · " + name;
      box.hidden = false;
      box.scrollIntoView?.({ block: "nearest" });
    }
  };
}
module.exports = { bindScale };
