// Einstellung merken. Ist der Speicher voll, läuft das Panel ohne Merken weiter.
module.exports = (key, value) => { try { localStorage.setItem(key, value); return true; } catch (_) { return false; } };
