function drag(element, begin) {
  element.addEventListener("pointerdown", down => {
    if (down.button !== 0 || down.isPrimary === false) return;
    const move = begin(down);
    if (!move) return;
    const id = down.pointerId;
    let dragging = false;
    function update(event) {
      if (event.pointerId !== id) return;
      const dx = event.clientX - down.clientX, dy = event.clientY - down.clientY;
      if (!dragging && Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
      dragging = true;
      event.preventDefault();
      move(dx, dy);
    }
    function finish(event) {
      if (event.pointerId !== undefined && event.pointerId !== id) return;
      window.removeEventListener("pointermove", update);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
      element.removeEventListener("lostpointercapture", finish);
      if (element.hasPointerCapture?.(id)) element.releasePointerCapture(id);
    }
    element.setPointerCapture?.(id);
    window.addEventListener("pointermove", update);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
    element.addEventListener("lostpointercapture", finish);
  });
}
function bounded(value, min, max) {
  return Math.min(max, Math.max(min, Math.round(value * 10000) / 10000));
}
function scrub(field, min, maximum, rate = 0.25) {
  field.classList.add("scrub");
  field.title = "Wert eingeben oder nach links und rechts ziehen";
  drag(field, () => {
    const start = Number(field.value.replace(",", "."));
    if (!Number.isFinite(start)) return;
    return dx => {
      const next = String(bounded(start + dx * rate, min, maximum()));
      if (field.value === next) return;
      field.value = next;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    };
  });
}
module.exports = {drag, scrub, bounded};
