# Highlight-Suche (Prototyp)

Sucht Highlights in Deadlock-VODs. Noch nicht im Panel eingebaut und bisher nur an einem VOD geprüft.

1. `Nightcut-Deadlock.ipynb`: läuft in Google Colab, nutzt [Nightcut](https://github.com/Nilson89/nightcut) (MIT) und liefert die Mitschrift `transcript.json`.
2. `kill_liste.py`: rechnet Matchdaten von deadlock-api.com in VOD-Zeiten um, Spielpausen eingerechnet.
   `python kill_liste.py match.json heroes.json <Held> <Spieluhr> <VOD-Zeit> <Zielordner>`
3. `highlights.py`: wählt eigene Kills, Tode mit Reaktion und Ausraster aus.
   `python highlights.py <Kill-Liste.csv> transcript.json <Start der Mitschrift im VOD> <Ausgabe.csv>`

Mitschriften, Matchdaten und Videos gehören nicht ins Repository.
