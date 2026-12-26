# Live-Prüfung Stimmeffekte 0.2.31

Nur mit einer Projektkopie arbeiten. Der Projektname muss „Testkopie“ enthalten, sonst startet die Effektprüfung nicht.

## Vorbereiten

1. Das normale Projekt selbst speichern und schließen.
2. Die `.prproj` kopieren, z. B. als `Stimme Testkopie.prproj`, und nur diese Kopie öffnen.
3. Das Panel aus dem Branch `feature/0.2.31-stimmeffekte` muss installiert sein. Das braucht eine eigene Freigabe und einen Premiere-Neustart.

## Phase 1 · Tonspuren

| Prüfung | Erwartet |
|---|---|
| Timeline mit OBS-MKV, „Aktive Timeline verwenden“ | „Tonspuren“: Stimme A3, Stream Mix A2 |
| Short erstellen | A1 Gameplay, A2 Stimme, A3–A5 leer, A6 Stream Mix; keine Spur stumm |
| A1, A2 und A6 einzeln abhören | Je Spur nur die passende Quelle, synchron zum Bild |
| Alles zusammen abhören | Spiel, Stimme und Stream Mix je genau einmal, kein Doppelton |
| Spur in der Quelle stummschalten, neuen Short erstellen | Spur bleibt auch im Short still, das Panel nennt sie |
| Sound am Abspielkopf einfügen | Landet auf A3 (sonst A4, A5, dann A7), nie auf A6 |
| Alter Einspurclip | Keine Auswahl, Gesamtton auf A1 wie in 0.2.30 |
| Clip direkt übernehmen („Markierten Clip übernehmen“) | Gleiche Aufteilung, Replay behält alle Spuren |
| Timeline-Tabs danach | Keine offenen `TON_`-Tabs; die drei Tonkopien liegen im Ordner „TRIPPY Ton“ und dürfen nicht gelöscht werden |
| Quell-Timeline danach | Unverändert, keine Spur stumm |

## Phase 2 · Effekte auslesen

Den Short aus Phase 1 öffnen, dann Effekte → Stimme → Live-Prüfung → „Effekte prüfen“.
Das Panel arbeitet auf einer Sequenzkopie „· Stimmprobe“, löscht sie danach und legt `Stimmprobe_….json` neben das Projekt.

Aus der Datei ablesen:

- `Pitch Shifter`: Name und Startwert des Reglers für die Tonhöhe. Premiere 26 liefert `Transpose Ratio` mit Startwert 1/3 (0,5–2 auf 0–1 normiert, live am 23.12.2026 gesehen). Das Panel kennt 1/3 und 1.
- `keyframes` und `keyWritable` bei diesem Regler. Nur bei zweimal `true` kann Slow Pitch arbeiten.
- `Studio Reverb`: `Decay` und `Wet Output Level`. Startwerte bis 1 bedeuten normierte Werte, `Decay` ab 200 echte Millisekunden.
- `writable` muss bei allen drei Reglern `true` sein.

Weicht etwas ab, bricht das Panel beim Einfügen ab und lässt den Short unverändert. Dann die Skala in `applyPitch` oder `applyReverb` (`panel/jsx/host.jsx`) anpassen.

## Phase 3 · Effekte

Je Effekt: Einfügen, abhören, Entfernen, erneut abhören.

- Nur die Stimme ändert sich, Gameplay und Stream Mix nicht.
- Demon Voice ist 6 Halbtöne tiefer. Slow Pitch gleitet von 0 auf −5 Halbtöne.
- Kein Knacken an den Schnittstellen. Bei Reverb endet der Hall derzeit hart am Segmentende.
- Bild und Sequenzlänge bleiben gleich.
- Nach dem Entfernen ist der Tonclip wieder ein Stück.
- Effekt direkt am Clipanfang: Das erste Bild bleibt ohne Effekt.
- Export prüfen: A1, A2 und A6 sind in der MP4 hörbar und synchron.

## Belegt und offen

Aus den Programmdateien von Premiere 26 gelesen: Effekt- und Reglernamen (Englisch und Deutsch) sowie die Bereiche von Studio Reverb, z. B. Decay 200–10000 ms.
Offen, bis die Prüfung oben gelaufen ist: ob Demon Voice wirklich 6 Halbtöne tiefer klingt, Keyframes auf `Transpose Ratio`, Verhalten von Hall und Pitch am Clipende, Stummschalten in Sequenzkopien.
