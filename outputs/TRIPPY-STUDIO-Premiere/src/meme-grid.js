// Keep only the viewport and two buffer rows on each side in the DOM.
module.exports = function createGallery(grid, makeCard) {
  const view = grid.ownerDocument.defaultView;
  const pitch = 132, gap = 7;
  const cards = new Map();
  let items = [], columns = 0, pending = false;

  function remove(index, card) {
    const video = card.querySelector("video");
    if (video) {
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    card.remove();
    cards.delete(index);
  }

  function draw(focusId) {
    const anchor = Math.floor(grid.scrollTop / pitch) * columns;
    const previous = columns;
    const width = grid.clientWidth;
    if (!width && columns && cards.size && !focusId) return;
    columns = Math.max(1, Math.floor(((width || 405) + gap) / (96 + gap)));
    const height = Math.max(0, Math.ceil(items.length / columns) * pitch - gap);
    grid.style.setProperty("--media-height", height + "px");
    const focus = focusId ? items.findIndex(item => item.id === focusId) : -1;
    if (focus >= 0 || (previous && columns !== previous))
      grid.scrollTop = Math.floor((focus >= 0 ? focus : anchor) / columns) * pitch;

    const top = grid.scrollTop;
    const first = Math.max(0, Math.floor(top / pitch) - 2) * columns;
    const end = Math.min(items.length, (Math.ceil((top + (grid.clientHeight || 400)) / pitch) + 2) * columns);
    for (const [i, card] of cards) {
      if (i < first || i >= end) remove(i, card);
      else if (Math.floor(i / columns) * pitch + pitch <= top ||
               Math.floor(i / columns) * pitch >= top + grid.clientHeight) {
        const video = card.querySelector("video");
        if (video && !video.paused) video.pause();
      }
    }

    // Insert backwards to retain keyboard order when scrolling up.
    let next = null;
    for (let i = end - 1; i >= first; i--) {
      let card = cards.get(i);
      if (!card) {
        card = makeCard(items[i]);
        cards.set(i, card);
        grid.insertBefore(card, next);
      } else if (columns === previous) {
        next = card;
        continue;
      }
      card.style.top = Math.floor(i / columns) * pitch + "px";
      card.style.left = "calc((100% + 7px) * " + (i % columns) / columns + ")";
      card.style.width = "calc((100% + 7px) / " + columns + " - 7px)";
      card.style.height = (pitch - gap) + "px";
      next = card;
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    const run = () => {
      pending = false;
      draw();
    };
    if (view.requestAnimationFrame) view.requestAnimationFrame(run);
    else view.setTimeout(run, 0);
  }
  grid.addEventListener("scroll", schedule, { passive: true });
  if (view.ResizeObserver) new view.ResizeObserver(schedule).observe(grid);
  else view.addEventListener("resize", schedule);

  return {
    draw,
    reset() { grid.scrollTop = 0; },
    update(list, focusId) {
      for (const [i, card] of cards) remove(i, card);
      items = list;
      draw(focusId);
    }
  };
};
