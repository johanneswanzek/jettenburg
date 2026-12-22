---
name: spieltest
description: Das Spiel Jettenburg im Browser-Harness durchspielen und ansehen, Befunde festhalten und daraus Arbeitspakete machen. Für die Planung, nach größeren Merges und wenn der Eigentümer fragt, wie das Spiel gerade aussieht.
---

# Spieltest

Ziel: sehen, was eine Spielerin sieht, und daraus die nächsten Pakete ableiten. Maßstab ist `docs/ZIELE.md`.

## Ablauf

1. **Überblick holen.** `node tools/schnappschuss.js --liste` nennt Orte und Personen.
2. **Rundgang.** Den Subagenten `spieltester` beauftragen. Gib ihm den Schwerpunkt mit: was sich zuletzt geändert hat (`git log --oneline -15`), welche Ziele gerade vorn stehen, welche Orte und Personen er ansehen soll. Ohne Schwerpunkt: Startbildschirm, drei Orte, alle Personen, ein Auftrag von Anfang bis Ende, einmal im Handy-Format.
3. **Selbst nachsehen.** Die drei wichtigsten Befunde prüfst du selbst: Bild mit `node tools/schnappschuss.js … --out <datei>` erzeugen und mit dem Lesewerkzeug ansehen. Was du nicht bestätigen kannst, wird kein Paket.
4. **Pakete anlegen.** Je bestätigtem Befund ein Paket:

   ```bash
   node tools/agent.js paket neu "Kurzer Titel" --datei <text.md> --fuer claude --bereich grafik --prio 2
   ```

   Der Text nennt Ziel, Abnahmekriterien, betroffene Stellen, den Befehl zum Nachstellen und den Test. Befunde aus dem Spieltest setzt Claude um, auch Gestaltung und Inhalt. An ChatGPT geht nur ein Erfinder-Paket, höchstens eines zugleich (E-015, `docs/PAKETVORLAGE.md`). Unklares wird `--idee`.
5. **Festhalten.** Ein Satz je Befund in den Laufbericht (`notiz`). Bilder gehören nicht ins Repo. In Issues beschreibst du, wie man das Bild neu erzeugt.

## Hinweise

- Ohne Grafikkarte läuft das Spiel mit wenigen Bildern je Sekunde. Das ist kein Befund.
- Urteile über Grafik nur anhand von Bildern, die du gesehen hast.
- Doppelte Pakete vermeiden: Vor dem Anlegen im Lagebild unter „Bereit“ und „Ideen/offen“ nachsehen.
