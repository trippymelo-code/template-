const { disk, path, nativeRequire } = require("./bridge");

function isImportRunning(folder) {
  try {
    const data = JSON.parse(disk.readFileSync(path.join(folder, "Status.json"), "utf8"));
    return !!(data.watching && Date.now() - Date.parse(data.time) < 60000);
  } catch (_) {
    return false;
  }
}

function startLibImport({ folder, loud, status, startedMsg }) {
  if (!loud && isImportRunning(folder)) return false;
  const script = path.join(folder, "import.cjs");
  if (!disk.existsSync(script)) {
    if (loud) throw Error("import.cjs fehlt im Bibliotheksordner.");
    return false;
  }
  const child = nativeRequire("child_process").spawn("node", [script, "--watch", "--duration", "90"], {
    cwd: folder,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.on("error", () => status("Node.js nicht gefunden. Start.cmd im Bibliotheksordner ausführen.", true));
  child.unref();
  if (loud && startedMsg) status(startedMsg);
  return true;
}

module.exports = { isImportRunning, startLibImport };
