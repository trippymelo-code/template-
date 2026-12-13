const INTERVAL_MS = 60;

// Keep one host request in flight and replace queued samples with the latest edit.
// 0.1.14: Ohne verbundenen Short meldet idle() einmal, wie die Verbindung entsteht.
function liveSync(apply, report, idle = () => {}) {
  let target = null, pending = null, timer = null, active = null, hinted = false;
  function schedule() {
    if (pending && !active && timer === null) timer = setTimeout(start, INTERVAL_MS);
  }
  function start() {
    clearTimeout(timer);
    timer = null;
    if (!pending || active) return;
    const settings = pending;
    pending = null;
    active = apply(settings, target)
      .then(message => { if (!pending) report(message); })
      .catch(error => report(error.message, true))
      .finally(() => { active = null; schedule(); });
  }
  return {
    bind(sequence) { target = sequence; hinted = false; },
    get bound() { return !!target; },
    edit(settings) {
      if (!target) {
        if (!hinted) { hinted = true; idle(); }
        return;
      }
      // Reglerbewegungen erst nach einer kurzen Pause an Premiere senden.
      clearTimeout(timer);
      timer = null;
      pending = settings;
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
