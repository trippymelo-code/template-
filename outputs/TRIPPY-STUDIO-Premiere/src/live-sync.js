const INTERVAL_MS = 60;

// Keep one host request in flight and replace queued samples with the latest edit.
// 0.1.14: Ohne verbundenen Short meldet idle() einmal, wie die Verbindung entsteht.
// 0.2.25: Mit options.interval drosselt liveSync statt zu entprellen: Beim Ziehen geht spätestens
// alle interval ms der neueste Wert an Premiere, und nach jedem Aufruf bleibt diese Pause zum Zeichnen.
function liveSync(apply, report, idle = () => {}, options = {}) {
  const throttle = options.interval > 0 ? options.interval : 0;
  let target = null, pending = null, timer = null, active = null, hinted = false, epoch = 0, lastEnd = 0;
  function schedule() {
    if (!pending || active || timer !== null) return;
    const wait = throttle ? Math.max(0, lastEnd + throttle - Date.now()) : INTERVAL_MS;
    timer = setTimeout(start, wait);
  }
  function start() {
    clearTimeout(timer);
    timer = null;
    if (!pending || active) return;
    const settings = pending;
    const runEpoch = epoch;
    const runTarget = target;
    pending = null;
    active = apply(settings, runTarget)
      .then(message => { if (runEpoch === epoch && !pending) report(message); })
      .catch(error => { if (runEpoch === epoch) report(error.message, true); })
      .finally(() => { active = null; lastEnd = Date.now(); schedule(); });
  }
  return {
    bind(sequence) {
      epoch++;
      clearTimeout(timer);
      timer = null;
      pending = null;
      target = sequence;
      hinted = false;
    },
    get bound() { return !!target; },
    edit(settings) {
      if (!target) {
        if (!hinted) { hinted = true; idle(); }
        return;
      }
      pending = settings;
      if (throttle) { schedule(); return; }
      // Reglerbewegungen erst nach einer kurzen Pause an Premiere senden.
      clearTimeout(timer);
      timer = null;
      schedule();
    },
    async flush() {
      while (active || pending) {
        start();
        await active;
      }
    },
  };
}
module.exports = { liveSync };
