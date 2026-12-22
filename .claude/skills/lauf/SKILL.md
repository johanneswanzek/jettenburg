---
name: lauf
description: Einen vollständigen Lauf als Claude im Repo Jettenburg durchführen (Argument leitung oder umsetzung). Für geplante Läufe und wenn der Eigentümer „mach einen Lauf“ sagt.
---

# Ein Lauf als Claude

Starte `node tools/agent.js lauf start --rolle leitung` oder `--rolle umsetzung` (Zeitlimit des Aufrufs 10 Minuten). Die Ausgabe enthält die Anleitung deiner Rolle und deinen Vorgang. Ihr folgst du bis `lauf ende`. Exit 3 oder 4: Sitzung sofort beenden, nichts ändern, nichts anstoßen.

Nennt weder Argument noch Auftrag eine Rolle: erst ein ganzer Lauf als `leitung`, dann einer als `umsetzung`. Die Anleitungen stehen in `docs/rollen/`.
