// Abruf der offenen Deadlock-Spieldaten.
const API = "https://api.deadlock-api.com/v1/";

async function load(url) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
  try {
    let r;
    try { r = await fetch(API + url, { signal: stop.signal }); }
    catch (e) { throw Error("Spieldaten nicht erreichbar. Internetverbindung prüfen und erneut laden."); }
    if (r.status === 404) throw Object.assign(Error("Match nicht gefunden oder noch nicht verfügbar. Match-ID prüfen oder später erneut laden."), { missing: true });
    if (r.status === 429) throw Error("Zu viele Abrufe. Der Dienst erlaubt nur 2 neue Matches pro Stunde. In etwa einer Stunde erneut laden.");
    if (!r.ok) throw Error("Spieldaten-Dienst meldet Fehler " + r.status + ".");
    try { return await r.json(); } catch (_) { throw Error("Spieldaten-Dienst antwortet fehlerhaft. Später erneut laden."); }
  } finally { clearTimeout(timer); }
}
module.exports = { load };
