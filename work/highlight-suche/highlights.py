"""Wählt Highlights aus Kill-Liste (kill_liste.py) und Nightcut-Mitschrift (transcript.json).

Aufruf: highlights.py <Kill-Liste.csv> <transcript.json> <Start der Mitschrift im VOD, z. B. 20:00> <Ausgabe.csv>

Genommen werden: eigene Kills, eigene Tode mit Reaktion, Ausraster ohne Kill oder Tod und Chat-Stellen
(Zuschauerfragen, Tipps, Meinungen). Chat-Stellen stehen als eigene Gruppe in der Liste, damit sie keine Kills verdrängen.
Bewusst nicht genommen: Level-Up, Shop, Kills der Mitspieler.
"""
import csv
import json
import re
import sys
from pathlib import Path

# Punkte pro Ausruf. Jeder Ausruf zählt pro Stelle nur einmal, damit Wiederholungen nichts aufblasen.
REAKTION = {
    3: [r"i (?:\w+ )?hate", r"ich hasse", r"delete this", r"zero skill", r"solo ?ult\w*", r"(?:that's|maybe a) clip", r"was hell", r"clip (?:that|this)"],
    2: [r"holy shit", r"what the (?:fuck|hell)", r"oh my god", r"oh mein gott", r"ach du schei(?:ß|ss)e", r"so (?:fucking )?(?:bad|stupid|dead)",
        r"that(?:'s| was) (?:insane|crazy|clean\w*)", r"no way", r"are you kidding", r"i'm dead", r"was war das", r"what's my team doing", r"so tired of", r"i'm banning"],
    1: [r"fuck\w*", r"insane", r"crazy", r"bro(?:ther)?", r"dude", r"digga", r"alter", r"geil", r"krass", r"nein", r"was\?", r"gg", r"let's go"],
}
MUSTER = [(p, re.compile(r"(?<!\w)" + m + r"(?!\w)", re.I)) for p, ms in REAKTION.items() for m in ms]
# Anzeichen für Gespräche mit dem Chat. Auch hier zählt jedes pro Stelle nur einmal.
CHAT = {
    3: [r"how to", r"how (?:bad|good|long|old|many|much) (?:were|are|do|did|have) you", r"tips? (?:for|on|with)", r"people ask", r"(?:do|did|are|were) you (?:like|play|think|prefer)",
        r"what do you", r"what's your", r"welcome", r"(?:thanks|thank you|danke) (?:for|für)", r"chat", r"wie (?:lange|oft|gut|spielt|bist|findest)", r"was (?:hältst|denkst|spielst) du", r"willkommen"],
    2: [r"when you started", r"i had experience", r"don't ask", r"\w+ hater", r"you mean", r"(?:best|worst) (?:hero|character|counter|item|build)", r"back in the day", r"like it on", r"is (?:superior|overrated|underrated)"],
    1: [r"i think", r"i guess", r"you know", r"just (?:play|avoid|don't|get)", r"look for", r"if you're", r"ich glaube", r"ich finde", r"weißt du"],
}
CHATMUSTER = [(p, re.compile(r"(?<!\w)" + m + r"(?!\w)", re.I)) for p, ms in CHAT.items() for m in ms]
CHAT_AB = 4      # Punkte, ab denen ein Gespräch vorgeschlagen wird
CHAT_MAX = 8     # höchstens so viele Chat-Stellen pro 15 Minuten
# Wörter, die einen Clip auf Twitch oder YouTube gefährden können: Stelle bleibt drin, wird aber markiert.
HEIKEL = re.compile(r"(?<!\w)(?:n[i1]gg\w*|fagg?\w*|retard\w*)(?!\w)", re.I)
TOD_AB = 4       # Punkte, ab denen ein eigener Tod ein Highlight ist
AUSRASTER_AB = 5  # Punkte ohne Kill oder Tod; 5 und 6 landen in der Reserve, ab TOP_AB ist es eine Top-Stelle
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


def reaktion(teile, a, b, muster=MUSTER):
    text = " ".join(t["text"].strip() for t in teile if t["end"] > a and t["start"] < b)
    return sum(p for p, m in muster if m.search(text)), text


def chatstellen(teile, clips):
    """Gespräche mit dem Chat: beginnt bei einer Frage oder Begrüßung, höchstens 30 Sekunden, beste zuerst.
    Kommt vorher schon ein anderer Clip, endet die Stelle dort (mindestens 12 Sekunden müssen bleiben)."""
    offen, frei = [], []
    for t in teile:
        if not any(p == 3 and m.search(t["text"]) for p, m in CHATMUSTER):
            continue
        a, b = satzgrenzen(teile, t["start"] - 1, t["start"] + 29)
        b = min([b] + [c["a"] for c in clips if a < c["a"] < b])
        if b - a < 12:
            continue
        punkte, text = reaktion(teile, a, b, CHATMUSTER)
        if punkte >= CHAT_AB:
            offen.append(dict(a=a, b=b, punkte=punkte, art="Chat", was="", text=text))
    dauer = teile[-1]["end"] - teile[0]["start"] if teile else 0
    for o in sorted(offen, key=lambda c: -c["punkte"]):
        if all(o["b"] <= c["a"] or o["a"] >= c["b"] for c in clips + frei):
            frei.append(o)
    return frei[:max(CHAT_MAX, round(CHAT_MAX * dauer / 900))]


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
    clips += chatstellen(teile, clips)
    return sorted(clips, key=lambda c: c["a"])


def tipp(c):
    if c["art"] == "Chat":
        return "Chat"
    return "TOP" if c["punkte"] >= TOP_AB else "Reserve"


def heikel(c):
    return "Wortwahl prüfen" if HEIKEL.search(c["text"]) else ""


if __name__ == "__main__":
    liste, mitschrift, start, ziel = sys.argv[1:]
    with open(liste, encoding="utf-8-sig") as f:
        ereignisse = [{**z, "t": float(z["VOD_Sekunden"])} for z in csv.DictReader(f, delimiter=";")]
    versatz = sek(start)
    teile = [dict(start=t["start"] + versatz, end=t["end"] + versatz, text=t["text"]) for t in json.loads(Path(mitschrift).read_text(encoding="utf-8"))]
    clips = auswahl(ereignisse, teile)
    with open(ziel, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["Tipp", "Von", "Bis", "Punkte", "Art", "Was", "Prüfen", "Gesagt"])
        w.writerows([tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], heikel(c), c["text"]] for c in clips)
    for c in clips:
        print(tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], heikel(c), c["text"][:230], sep=" | ")
