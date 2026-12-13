const { nativeRequire, disk, path } = require("./bridge");

function bindDiscord(root, status) {
  const selector = root.querySelector("#mChannel");
  const key = "trippy.discord.channel";
  const channels = require("./discord-channels.json");
  for (const [channel, name] of Object.entries(channels)) {
    selector.add(new Option(name, channel));
  }
  const last = localStorage.getItem(key);
  if (channels[last]) selector.value = last;
  selector.onchange = () => localStorage.setItem(key, selector.value);
  const button = root.querySelector("#mDiscord");
  button.onclick = () => {
    const channel = selector.value;
    if (!Object.prototype.hasOwnProperty.call(channels, channel)) return;
    const url = "https://discord.com/channels/" + channel + "#trippy-export";
    const env = nativeRequire("process").env;
    const brave = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA]
      .filter(Boolean)
      .map(dir => path.join(dir, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"))
      .find(file => disk.existsSync(file));
    if (!brave) {
      window.cep.util.openURLInDefaultBrowser(url);
      status("Discord im Standardbrowser geöffnet. Dort muss der TRIPPY Exporter aktiviert sein.");
      return;
    }
    button.disabled = true;
    const child = nativeRequire("child_process").spawn(brave, [url], { detached: true, stdio: "ignore" });
    child.on("error", err => status("Brave konnte nicht starten: " + err.message, true));
    child.unref();
    status(channels[channel] + " · Export in Brave bestätigen. Falls das Fenster fehlt, den TRIPPY Exporter über das Erweiterungsmenü öffnen (Bereich Discord).");
    setTimeout(() => { button.disabled = false; }, 2000);
  };
}

module.exports = { bindDiscord };
