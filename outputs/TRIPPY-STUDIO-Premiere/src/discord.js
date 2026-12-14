const { openUrl } = require("./open-browser");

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
    button.disabled = true;
    const via = openUrl(url, (err, kind) =>
      status((kind === "brave" ? "Brave" : "Browser") + " konnte nicht starten: " + err.message, true),
    );
    if (via === "brave") {
      status(channels[channel] + " · Export in Brave bestätigen. Falls das Fenster fehlt, den TRIPPY Exporter über das Erweiterungsmenü öffnen (Bereich Discord).");
    } else {
      status(channels[channel] + " · Discord im Browser geöffnet. Dort den TRIPPY Exporter über das Erweiterungs-Icon öffnen (Bereich Discord).");
    }
    setTimeout(() => { button.disabled = false; }, 2000);
  };
}

module.exports = { bindDiscord };
