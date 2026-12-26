// Mitgelieferte Python-Skripte ausführen (Python 3.10 oder neuer).
const { nativeRequire } = require("./bridge");
let python = null;

async function runPython(args, timeout) {
  const cp = nativeRequire("child_process"), options = { windowsHide: true, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 };
  const exec = (exe, list, limit) => new Promise((ok, fail) => cp.execFile(exe, list, { ...options, timeout: limit },
    (e, out, err) => (e ? fail(Error(String(err || "").trim().split(/\r?\n/).pop() || e.message)) : ok(out))));
  for (const c of [["py.exe", "-3"], ["python.exe"]]) if (!python)
    try { await exec(c[0], [...c.slice(1), "-I", "-c", "import sys; sys.exit(sys.version_info < (3,10))"], 10000); python = c; } catch (_) {}
  if (!python) throw Error("Python fehlt");
  return exec(python[0], [...python.slice(1), "-I", ...args], timeout);
}
module.exports = { runPython };
