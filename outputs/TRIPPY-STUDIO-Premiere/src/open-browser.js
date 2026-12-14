const { nativeRequire, disk, path } = require("./bridge");

function findBrave() {
  const env = (nativeRequire("process") && nativeRequire("process").env) || {};
  return [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA]
    .filter(Boolean)
    .map((dir) => path.join(dir, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"))
    .find((file) => disk.existsSync(file));
}

function openUrl(url, onError) {
  const brave = findBrave();
  if (brave) {
    const child = nativeRequire("child_process").spawn(brave, [url], { detached: true, stdio: "ignore" });
    if (typeof onError === "function") child.on("error", (err) => onError(err, "brave"));
    child.unref();
    return "brave";
  }
  if (typeof window !== "undefined" && window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === "function") {
    window.cep.util.openURLInDefaultBrowser(url);
    return "cep";
  }
  const child = nativeRequire("child_process").spawn("cmd.exe", ["/c", "start", "", url], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  if (typeof onError === "function") child.on("error", (err) => onError(err, "cmd"));
  child.unref();
  return "cmd";
}

module.exports = { findBrave, openUrl };
