"""Wählt Highlights aus Kill-Liste (kill_liste.py) und Nightcut-Mitschrift (transcript.json).

Aufruf: highlights.py <Kill-Liste.csv> <transcript.json> <Start der Mitschrift im VOD, z. B. 20:00> <Ausgabe.csv>

Genommen werden: Clip-Rufe („Clip that“), eigene Kills, eigene Tode und Ausraster nur bei sehr starker Reaktion.
Chat-Gespräche sind seit 30.12.2026 aus (CHAT_AN), weil der Nutzer sie nie geklippt hätte.
Die Spalte Ordner sortiert die Clips: Clip-Rufe, Kills, Snipes, Funny Moments.
Schwache Einzelkills stehen seit 02.01.2027 nur in „<Ausgabe> Reserve.csv“ und werden nicht geschnitten (111 bewertete Clips).
Zum Nachholen die Reserve-Liste an clips.py geben, solange die Aufnahme noch da ist.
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
CHAT_AN = False
# Clip-Ruf: Der Nutzer sagt es selbst, die Stelle wird immer genommen. „I got a clip“ oder „the clips from …“ zählen nicht.
RUF = re.compile(r"(?<!\w)(?:clip(?:ped)? ?(?:that|this|it|dat|das)|(?:that's|that was|das (?:ist|war)) (?:a|ein|'n) clip|(?:klipp?|clippe?) (?:das|es|mal))(?!\w)"
                 r"|^\W*(?:clip|klipp?)(?:\W+(?:clip|klipp?))*\W*$", re.I)
RUF_VOR, RUF_NACH = 30, 5  # Sekunden vor und nach dem Ruf
SNIPER, SNIPE_AB = {"Vindicta"}, 20  # Kill dieser Helden ab so vielen Metern gilt als Snipe (Schätzung, Zielfernrohr steht nicht in den Matchdaten)
CHAT_AB = 4      # Punkte, ab denen ein Gespräch vorgeschlagen wird
CHAT_MAX = 8     # höchstens so viele Chat-Stellen pro 15 Minuten
# Wörter, die einen Clip auf Twitch oder YouTube gefährden können: Stelle bleibt drin, wird aber markiert.
HEIKEL = re.compile(r"(?<!\w)(?:n[i1]gg\w*|fagg?\w*|retard\w*)(?!\w)", re.I)
TOD_AB = 8       # Punkte, ab denen ein eigener Tod ein Highlight ist
AUSRASTER_AB = 8  # Punkte ohne Kill oder Tod; ein „Fuck, bro“ allein reicht bewusst nicht
TOP_AB = 8        # darunter nur Reserve-Liste, z. B. ein einzelner Kill ohne starke Reaktion
# Haze-Ult: Sagt er das, ist es meist ein guter Clip, auch ohne starke Reaktion.
PRESS_4 = re.compile(r"(?<!\w)press(?:ing)? (?:4|four|for w)(?!\w)", re.I)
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


def clip_rufe(teile, clips):
    """Jeder Clip-Ruf wird ein Clip. Überschneidet er sich mit einer anderen Stelle, wird diese erweitert statt doppelt geschnitten."""
    for t in teile:
        if not RUF.search(t["text"].strip()):
            continue
        a, b = satzgrenzen(teile, max(0, t["start"] - RUF_VOR), t["end"] + RUF_NACH)
        neu = dict(a=a, b=b, punkte=20, art="Clip-Ruf", was="", held="", ordner="Clip-Rufe")
        for c in [c for c in clips if c["a"] < b and c["b"] > a]:
            neu.update(a=min(neu["a"], c["a"]), b=max(neu["b"], c["b"]), held=c["held"] or neu["held"],
                       was=", ".join(dict.fromkeys(x for x in (neu["was"], c["was"]) if x)))
            clips.remove(c)
        neu["text"] = reaktion(teile, neu["a"], neu["b"])[1]
        clips.append(neu)


def held_bei(ereignisse, t):
    """Held des zeitlich nächsten Kills oder Todes, höchstens 10 Minuten entfernt."""
    e = min(ereignisse, key=lambda e: abs(e["t"] - t), default=None)
    return e.get("Held") or "" if e and abs(e["t"] - t) <= 600 else ""


def auswahl(ereignisse, teile):
    alle = teile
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
        snipe = any(k.get("Held") in SNIPER and float(k.get("Meter") or 0) >= SNIPE_AB for k in g)
        clips.append(dict(held=g[0].get("Held") or "", ordner="Snipes" if snipe else "Kills", a=a, b=b, punkte=4 * len(g) + punkte, art=f"{len(g)} Kills" if len(g) > 1 else "Kill", was=namen, text=text))
    for d in tode:
        a, b = satzgrenzen(teile, d["t"] - 8, d["t"] + 12)
        punkte, text = reaktion(teile, a, b)
        if punkte >= TOD_AB:
            clips.append(dict(held=d.get("Held") or "", ordner="Funny Moments", a=a, b=b, punkte=punkte, art="Tod + Reaktion", was="durch " + d["Gegner"], text=text))
    # Ausraster ohne Kill oder Tod: bestes 18-Sekunden-Fenster suchen, belegte Stellen auslassen.
    offen = []
    for t in teile:
        a, b = satzgrenzen(teile, t["start"] - 1, t["start"] + 17)
        punkte, text = reaktion(teile, a, b)
        if punkte >= AUSRASTER_AB:
            offen.append(dict(held=held_bei(ereignisse, a), ordner="Funny Moments", a=a, b=b, punkte=punkte, art="Reaktion", was="", text=text))
    for o in sorted(offen, key=lambda c: -c["punkte"]):
        if all(o["b"] <= c["a"] or o["a"] >= c["b"] for c in clips):
            clips.append(o)
    if CHAT_AN:
        clips += [{**c, "held": held_bei(ereignisse, c["a"]), "ordner": "Chat"} for c in chatstellen(teile, clips)]
    clip_rufe(alle, clips)
    for c in clips:
        c["held"] = c["held"] or held_bei(ereignisse, c["a"])
    return sorted(clips, key=lambda c: c["a"])


def tipp(c):
    if c["art"] == "Chat":
        return "Chat"
    return "TOP" if c["punkte"] >= TOP_AB or PRESS_4.search(c["text"]) else "Reserve"


def heikel(c):
    return "Wortwahl prüfen" if HEIKEL.search(c["text"]) else ""


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # Mitschriften enthalten auch fremde Schriftzeichen
    liste, mitschrift, start, ziel = sys.argv[1:]
    with open(liste, encoding="utf-8-sig") as f:
        ereignisse = [{**z, "t": float(z["VOD_Sekunden"])} for z in csv.DictReader(f, delimiter=";")]
    versatz = sek(start)
    teile = [dict(start=t["start"] + versatz, end=t["end"] + versatz, text=t["text"]) for t in json.loads(Path(mitschrift).read_text(encoding="utf-8"))]
    clips = auswahl(ereignisse, teile)
    ziel = Path(ziel)
    for datei, reserve in ((ziel, False), (ziel.with_name(ziel.stem + " Reserve.csv"), True)):
        with open(datei, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f, delimiter=";")
            w.writerow(["Tipp", "Von", "Bis", "Punkte", "Art", "Was", "Prüfen", "Gesagt", "Held", "Ordner"])
            w.writerows([tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], heikel(c), c["text"], c["held"], c["ordner"]]
                        for c in clips if (tipp(c) == "Reserve") == reserve)
    for c in clips:
        print(c["ordner"], c["held"], tipp(c), uhr(c["a"]), uhr(c["b"]), c["punkte"], c["art"], c["was"], heikel(c), c["text"][:230], sep=" | ")
