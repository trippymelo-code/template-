"""Baut aus Matchdaten eine Liste eigener Kills und Tode mit VOD-Zeiten.

Aufruf: kill_liste.py match.json heroes.json <Held> <Spieluhr> <VOD-Zeit> <Zielordner>
Spieluhr und VOD-Zeit (z. B. 24:13 25:00) sind eine beliebige Stelle im VOD, an der die Uhr sichtbar ist.
"""
import csv
import json
import math
import sys
from pathlib import Path

NAH = 15  # Kills mit höchstens so vielen Sekunden Abstand gelten als zusammenhängend


def sek(t):
    m, s = t.split(":")
    return int(m) * 60 + int(s)


def uhr(s):
    return f"{int(s) // 60}:{int(s) % 60:02d}"


def liste(info, namen, held, spieluhr, vodzeit):
    pausen = [(p["game_time_s"], p["pause_duration_s"]) for p in info.get("match_pauses") or []]

    def echt(t):  # Spielzeit plus alle Pausen davor
        return t + sum(dauer for ab, dauer in pausen if ab < t)

    start = vodzeit - echt(spieluhr)
    ich = [p for p in info["players"] if namen[p["hero_id"]].lower() == held.lower()]
    if len(ich) != 1:
        raise SystemExit("Held nicht eindeutig gefunden: " + held)
    ich, name = ich[0], {p["player_slot"]: namen[p["hero_id"]] for p in info["players"]}
    def meter(d):  # Abstand zum Gegner beim Kill, Spieleinheiten sind Zoll
        a, b = d.get("death_pos"), d.get("killer_pos")
        return round(math.dist([a[k] for k in "xyz"], [b[k] for k in "xyz"]) / 39.37) if a and b else ""

    kills = sorted((d["game_time_s"], name[p["player_slot"]], meter(d)) for p in info["players"] if p["team"] != ich["team"]
                   for d in p["death_details"] if d["killer_player_slot"] == ich["player_slot"])
    zeilen, reihe, vorher = [], 0, None
    for t, gegner, weit in kills:
        reihe = reihe + 1 if vorher is not None and t - vorher <= NAH else 1
        vorher = t
        zeilen.append((t, "Kill", gegner, f"{reihe}. Kill in Folge" if reihe > 1 else "", weit))
    zeilen += [(d["game_time_s"], "Tod", name.get(d["killer_player_slot"], "kein Spieler"), "", "") for d in ich["death_details"]]
    return [dict(VOD=uhr(start + echt(t)), VOD_Sekunden=start + echt(t), Spieluhr=uhr(t), Was=w, Gegner=g, Hinweis=h, Held=held, Meter=m)
            for t, w, g, h, m in sorted(zeilen)], ich


if __name__ == "__main__":
    daten, helden, held, spieluhr, vod, ziel = sys.argv[1:]
    info = json.loads(Path(daten).read_text(encoding="utf-8"))["match_info"]
    namen = {h["id"]: h["name"] for h in json.loads(Path(helden).read_text(encoding="utf-8"))}
    zeilen, ich = liste(info, namen, held, sek(spieluhr), sek(vod))
    anzahl = sum(z["Was"] == "Kill" for z in zeilen)
    if anzahl != ich["kills"]:
        print(f"Achtung: {anzahl} Kills gefunden, laut Match {ich['kills']}")
    with open(Path(ziel) / f"Kill-Liste {info['match_id']}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, list(zeilen[0]), delimiter=";")
        w.writeheader()
        w.writerows(zeilen)
    for z in zeilen:
        print(z["VOD"], z["VOD_Sekunden"], z["Spieluhr"], z["Was"], z["Gegner"], z["Hinweis"], sep=" | ")
