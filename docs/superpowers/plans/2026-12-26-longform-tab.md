# Longform-Tab Implementation Plan

**Goal:** Tab „Longform“ mit Item-Kauf, Like/Follow und Intro für 16:9-Sequenzen.
**Architecture:** Eine Host-Funktion `longform(pid,sid,job)` in `host.jsx`, ein Panelmodul `src/longform-tab.js`, Medien in `panel/longform`. Vorhandene SHORT_-Funktionen bleiben unverändert.
**Spec:** `docs/superpowers/specs/2026-12-26-longform-tab-design.md`

## Global Constraints
- ES3 in `host.jsx`; bestehende Clips nie verschieben, schneiden oder überschreiben.
- `SHORT_`- und Nicht-16:9-Sequenzen ablehnen. Bei Fehlern alles Eingefügte zurücknehmen.
- Zeiten von ChatGPT: Item 0,18/1,40/0,18 · Like 0,25/2,50/0,25 · Intro 0,30/1,80/0,50.

## Review Focus
- Späterer Clip auf derselben Spur: Baustein weicht aus oder kommt in die Lücke, Clip bleibt unverändert.
- Gesperrte oder stummgeschaltete Spur: überspringen.
- Gameplay mit geändertem Tempo oder animierter Bewegung: Intro bricht vor dem Einfügen ab.
- Ton lässt sich nicht einfügen: auch die Grafik wird entfernt.
- Bildschnitt innerhalb des Intros: Abbruch mit Hinweis.

## Tasks
- [x] 1. `tests/longform.cjs`: Host-Tests für alle drei Bausteine und Review Focus; danach `longform()`.
- [x] 2. `src/longform-tab.js`, Tab in `index.html`, Bridge, Main; Panel-Test in derselben Datei.
- [x] 3. Pop-Sound selbst erzeugen (`panel/longform/pop.wav`), Build, alle Node-Tests.
