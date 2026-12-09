const INTERVAL_MS = 60;

// Keep one host request in flight and replace queued samples with the latest edit.
function liveSync(apply, report) {
  let target = null, pending = null, timer = null, active = null;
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
    bind(sequence) { target = sequence; },
    edit(settings) {
      if (!target) return;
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
