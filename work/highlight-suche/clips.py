"""Schneidet die Stellen aus der Highlight-Liste (highlights.py) als einzelne Clips aus dem Video.

Aufruf: clips.py <Highlights.csv> <Video> <Zielordner>

Es wird nur kopiert, nicht neu kodiert: volle Qualität, alle Tonspuren, kaum Last. Dafür beginnt ein Clip
am Schlüsselbild davor, also etwas früher als geplant. Das Video selbst wird nicht verändert.
Mit den Spalten Ordner und Held landen die Clips in Unterordnern und heißen z. B. „Snipes\\Vindicta 122-52 Wraith“.
Die Zeiten in der Liste müssen ab dem Anfang dieses Videos zählen.
"""
import csv
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

VORLAUF, NACHLAUF = 2, 2  # Sekunden Zugabe, damit beim Feinschnitt Luft bleibt
LEISE = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0)  # Spiel und Stream haben Vorrang


def sek(t):
    m, s = t.split(":")
    return int(m) * 60 + int(s)


def werkzeug(name):
    """ffmpeg aus dem PATH, sonst direkt aus dem winget-Ordner (PATH gilt erst nach einem Neustart der Shell)."""
    pfad = shutil.which(name)
    if not pfad:
        pakete = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/WinGet/Packages"
        pfad = next((str(p) for p in pakete.glob(f"Gyan.FFmpeg*/*/bin/{name}.exe")), None)
    if not pfad:
        raise SystemExit(name + " nicht gefunden.")
    return pfad


def dateiname(nr, z, endung):
    if z.get("Ordner"):
        teile = [z.get("Held") or "", z["Von"].replace(":", "-"), z["Art"] if z["Art"] not in ("Kill", "Clip-Ruf") else "", z["Was"],
                 "(Wortwahl prüfen)" if z["Prüfen"] else ""]
        name = re.sub(r'[<>:"/\\|?*]', "", " ".join(t for t in teile if t))
        return Path(re.sub(r'[<>:"/\\|?*.]', "", z["Ordner"])) / (name[:120].strip(" .") + endung)
    teile = [f"{nr:02d}", z["Tipp"], z["Von"].replace(":", "-"), z["Art"] if z["Art"] != z["Tipp"] else "", z["Was"],
             "(Wortwahl prüfen)" if z["Prüfen"] else ""]
    name = re.sub(r'[<>:"/\\|?*]', "", " ".join(t for t in teile if t))
    return name[:120].strip(" .") + endung


def main(liste, video, ziel):
    video, ziel = Path(video), Path(ziel)
    with open(liste, encoding="utf-8-sig") as f:
        zeilen = list(csv.DictReader(f, delimiter=";"))
    if not zeilen:
        raise SystemExit("Die Liste ist leer.")
    if ziel.exists() and any(ziel.iterdir()):
        raise SystemExit(f"Zielordner ist nicht leer, es wird nichts überschrieben: {ziel}")
    laenge = float(subprocess.run([werkzeug("ffprobe"), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
                                  check=True, capture_output=True, text=True).stdout)
    ziel.mkdir(parents=True, exist_ok=True)
    frei, bedarf = shutil.disk_usage(ziel).free, video.stat().st_size * sum(sek(z["Bis"]) - sek(z["Von"]) + 6 for z in zeilen) / laenge
    if bedarf > frei * 0.8:
        raise SystemExit(f"Zu wenig Platz: etwa {bedarf / 1e9:.0f} GB nötig, {frei / 1e9:.0f} GB frei.")
    fehler = 0
    for nr, z in enumerate(zeilen, 1):
        a, b = max(0, sek(z["Von"]) - VORLAUF), min(laenge, sek(z["Bis"]) + NACHLAUF)
        datei = ziel / dateiname(nr, z, video.suffix.lower())
        if a >= b:
            print("FEHLER, liegt hinter dem Videoende:", datei.name)
            fehler += 1
            continue
        datei.parent.mkdir(exist_ok=True)
        lauf = subprocess.run([werkzeug("ffmpeg"), "-nostdin", "-v", "error", "-n", "-ss", str(a), "-i", str(video), "-t", str(b - a),
                               "-map", "0:v:0", "-map", "0:a", "-c", "copy", "-avoid_negative_ts", "make_zero", str(datei)],
                              capture_output=True, text=True, encoding="utf-8", errors="replace", creationflags=LEISE)
        if lauf.returncode or not datei.exists() or not datei.stat().st_size:
            print("FEHLER", datei.name, lauf.stderr.strip()[-300:])
            fehler += 1
        else:
            print("OK", datei.name, f"{datei.stat().st_size / 1e6:.0f} MB", flush=True)
    print(f"CLIPS_FERTIG {len(zeilen) - fehler} von {len(zeilen)} in {ziel}")
    return 1 if fehler else 0


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main(*sys.argv[1:]))
