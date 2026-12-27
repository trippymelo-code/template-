"""Wählt Highlights aus Kill-Liste (kill_liste.py) und Nightcut-Mitschrift (transcript.json).

Aufruf: highlights.py <Kill-Liste.csv> <transcript.json> <Start der Mitschrift im VOD, z. B. 20:00> <Ausgabe.csv>

Genommen werden: eigene Kills, eigene Tode mit Reaktion und starke Ausraster ohne Kill oder Tod.
Bewusst nicht genommen: Level-Up, Shop, Chat-Fragen, ruhiges Reden, Kills der Mitspieler.
"""
import csv
import json
import re
import sys
from pathlib import Path

# Punkte pro Ausruf. Jeder Ausruf zählt pro Stelle nur einmal, damit Wiederholungen nichts aufblasen.
REAKTION = {
    3: [r"i (?:\w+ )?hate", r"ich hasse", r"delete this", r"zero skill", r"solo ?ult\w*", r"(?:that's|maybe a) clip", r"was hell"],
    2: [r"holy shit", r"what the (?:fuck|hell)", r"oh my god", r"oh mein gott", r"ach du schei(?:ß|ss)e", r"so (?:fucking )?(?:bad|stupid|dead)",
        r"that(?:'s| was) (?:insane|crazy|clean\w*)", r"no way", r"are you kidding", r"i'm dead", r"was war das", r"what's my team doing"],
    1: [r"fuck\w*", r"insane", r"crazy", r"bro(?:ther)?", r"dude", r"digga", r"alter", r"geil", r"krass", r"nein", r"was\?", r"gg", r"let's go"],
}
MUSTER = [(p, re.compile(r"(?<!\w)" + m + r"(?!\w)", re.I)) for p, ms in REAKTION.items() for m in ms]
TOD_AB = 4       # Punkte, ab denen ein eigener Tod ein Highlight ist
AUSRASTER_AB = 7  # Punkte ohne Kill oder Tod: deutlich strenger, sonst rutscht normales Reden rein
TOP_AB = 7        # darunter nur Reserve, z. B. ein einzelner Kill ohne Reaktion
KILLREIHE = 25   # Kills mit höchstens so vielen Sekunden Abstand werden ein Clip


def sek(t):
    m, s = t.split(":")
    return int(m) * 60 + int(s)


def uhr(s):
    return f"{int(s) // 60}:{int(s) % 60:02d}"


def sauber(teile):
    """Whisper erfindet bei Stille Wiederholungen („Okay. Okay. Okay.“). Gleiche Sätze zählen darum nur einmal."""
    raus = []
    for t in teile:
        if t["text"].strip().lower() not in {x["text"].strip().lower() for x in raus[-6:]}:
            raus.append(t)
    return raus


def reaktion(teile, a, b):
    text = " ".join(t["text"].strip() for t in teile if t["end"] > a and t["start"] < b)
    return sum(p for p, m in MUSTER if m.search(text)), text


def satzgrenzen(teile, a, b):
    """Clip nicht mitten im Satz anfangen oder enden lassen (höchstens 4 s Zugabe)."""
    for t in teile:
        if t["start"] < a < t["end"] and a - t["start"] <= 4:
            a = t["start"] - 0.3
        if t["start"] < b < t["end"] and t["end"] - b <= 4:
            b = t["end"] + 0.3
    return a, b


def nachsatz(teile, b):
    """Kommt direkt nach dem Clip noch ein starker Ausruf, gehört er dazu (höchstens 8 s länger)."""
    ende = b
    for t in teile:
        if b <= t["start"] <= b + 5 and t["end"] <= b + 8 and any(p >= 2 and m.search(t["text"]) for p, m in MUSTER):
            ende = max(ende, t["end"] + 0.3)
    return ende


def auswahl(ereignisse, teile):
    teile = sauber(teile)
    kills = [e for e in ereignisse if e["Was"] == "Kill"]
    tode = [e for e in ereignisse if e["Was"] == "Tod"]
    clips, gruppen = [], []
    for k in kills:
        if gruppen and k["t"] - gruppen[-1][-1]["t"] <= KILLREIHE:
            gruppen[-1].append(k)
        else:
            gruppen.append([k])
    for g in gruppen:
        a, b = satzgrenzen(teile, g[0]["t"] - 8, g[-1]["t"] + 6)
        b = nachsatz(teile, b)
        punkte, text = reaktion(teile, a, b)
        namen = ", ".join(k["Gegner"] for k in g)
        clips.append(dict(a=a, b=b, punkte=4 * len(g) + punkte, art=f"{len(g)} Kills" if len(g) > 1 else "Kill", was=namen, text=text))
    for d in tode:
        a, b = satzgrenzen(teile, d["t"] - 8, d["t"] + 12)
        punkte, text = reaktion(teile, a, b)
        if punkte >= TOD_AB:
            clips.append(dict(a=a, b=b, punkte=punkte, art="Tod + Reaktion", was="durch " + d["Gegner"], text=text))
    # Ausraster ohne Kill oder Tod: bestes 18-Sekunden-Fenster suchen, belegte Stellen auslassen.
    offen = []
    for t in teile:
        a, b = satzgrenzen(teile, t["start"] - 1, t["start"] + 17)
        punkte, text = reaktion(teile, a, b)
        if punkte >= AUSRASTER_AB:
            offen.append(dict(a=a, b=b, punkte=punkte, art="Reaktion", was="", text=text))
    for o in sorted(offen, key=lambda c: -c["punkte"]):
        if all(o["b"] <= c["a"] or o["a"] >= c["b"] for c in clips):
            clips.append(o)
    return sorted(clips, key=lambda c: c["a"])


def tipp(c):
    return "TOP" if c["punkte"] >= TOP_AB else "Reserve"


if __name__ == "__main__":
    liste, mitschrift, start, ziel = sys.argv[1:]
    with open(liste, encoding="utf-8-sig") as f:
        ereignisse = [{**z, "t": float(z["VOD_Sekunden"])} for z in csv.DictReader(f, delimiter=";")]
    versatz = sek(start)
    teile = [dict(start=t["start"] + versatz, end=t["end"] + versatz, text=t["text"]) for t in json.loads(Path(mitschrift).read_text(encoding="utf-8"))]
    clips = auswahl(ereignisse, teile)
    with open(ziel, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["Tipp", "Von", "Bis", "Punkte", "Art", "Was", "Gesagt"])
        w.writerows([tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], c["text"]] for c in clips)
    for c in clips:
        print(tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], c["text"][:230], sep=" | ")
