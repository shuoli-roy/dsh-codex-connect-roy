# DSH-Codex Connect — 0.3.0

Autor: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-codex-connect · Lizenz: Apache-2.0

DSH-Codex Connect ist ein unabhängig gepflegtes lokales Plugin, das die OpenAI-Codex-Modellverbindung per ChatGPT-OAuth bereitstellt, optional mit OpenAI-API-Modus. Es ist ein veränderter Zweig und kein offizieller Bestandteil von DSH oder OpenAI. Der sichtbare Name ist **DSH-Codex Connect**, der Paketname `dsh-codex-connect`.

## Installation

1. Öffne links in der Seitenleiste **Plugins → Add plugin**.
2. Empfohlen: Füge die Git-Adresse mit Fixierung auf einen vollständigen 40-stelligen Commit hinzu:
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<vollständiger 40-stelliger Commit>`
   Die Release-Seiten des Repositorys nennen die Adresse mit dem tatsächlichen vollständigen Commit-SHA.
3. Alternativ lädst du die `.tgz` unter **Releases** herunter und installierst sie über denselben Einstieg. Git-Kopien lassen sich auf der Plugin-Seite mit einem Klick aktualisieren; `.tgz`- und Release-Kopien müssen manuell aktualisiert werden.

Bevor du das alte Paket `dsh-codex-connect-roy` (0.2.1-roy.21) entfernst, beende aktive Anfragen und Aufgaben und sichere dein DSH-Profil. Aktiviere altes und neues Paket nicht gleichzeitig: Beide registrieren den Provider `openai-codex`. Vorhandene Anmeldedaten und API-Schlüssel bleiben in ihren Zugangsdatenrecords erhalten; aus Kompatibilitätsgründen kann der persistente Schlüssel der Zugangsdaten weiterhin das Präfix `dsh-codex-connect-roy/...` verwenden. Vorhandene Konfiguration geht dadurch nicht automatisch verloren, sollte aber nicht als garantierte Ein-Klick-Migration gelten: Profil-Overrides, die den alten Modulnamen nennen, müssen möglicherweise angepasst werden. Dieses Release überschreibt oder löscht keine alten Anmeldedaten.

## Einstellungen und Verbindung

Öffne links **Plugins → DSH-Codex Connect**. Die Plugin-Seite enthält das Update-Panel und den Verbindungseditor. Der frühere Einstieg „Settings → Plugin settings“ wird nicht mehr verwendet, und „Settings → Models“ enthält keinen doppelten Connect-Editor mehr.

- **Account & quota:** Wechsle zwischen **ChatGPT-Abo** und **OpenAI API**, prüfe Konto und Kontingent und speichere den API-Schlüssel. Netzwerk- und Fähigkeitseinstellungen gelten für ChatGPT, nicht für die API-Verbindung.
- **Models:** Nutze **Fetch models**, wähle die gewünschten Modelle und speichere ausdrücklich. Das Abrufen allein aktiviert nicht jedes gefundene Modell und ändert nicht das Standardmodell. Beide Modi zeigen nur Effort-Stufen, die das gewählte Modell unterstützt, bis Max, einschließlich Off, sofern das Modell es anbietet; Ultra und Persistent werden nie angeboten. Zeigt eine ältere Unterhaltung noch eine nicht unterstützte Stufe, wähle in dieser Unterhaltung erneut einen Effort; ein Klick auf das bereits gewählte Modell allein löscht den alten Wert nicht.
- Der Modus bleibt erhalten und ist standardmäßig ChatGPT, bis du ausdrücklich wechselst. Ein Wechsel meldet dich nicht ab, widerruft keine Schlüssel und ändert keine laufenden Aufrufe; beende zuerst aktive Arbeit. API-Auswahlen tragen einen API-Zusatz und verwenden intern das Präfix `api.`, damit eine Abo-Auswahl nicht stillschweigend einen kostenpflichtigen API-Aufruf autorisiert. Portable Historie wird bei der nächsten Anfrage an den gewählten Dienst gesendet; Projektzugriff, unterstützte Parameter, Kontextgrenzen und Abrechnung gelten weiterhin.
- **API-Schlüssel:** Gib den Schlüssel nur im maskierten Account-Feld ein. Er wird separat im lokalen Zugangsdienst von DSH gespeichert – nicht in der Connect-Konfiguration oder einer gemeinsamen Umgebungsreferenz – und sollte niemals in den Chat eingefügt werden. Das Speichern eines Schlüssels ändert nicht das Standardmodell. Im API-Modus werden keine Nutzungs-, Guthaben- oder Restkontingentbalken angezeigt; die API-Nutzung wird getrennt von ChatGPT abgerechnet. Das Entfernen des Schlüssels erfordert eine Bestätigung und widerruft ihn nicht bei OpenAI.

## Updates

Die Plugin-Seite liest die GitHub-Tags dieses Repositorys und zeigt die aktuelle Version sowie den neuesten Release. **Erneut prüfen** startet die Prüfung neu. Gibt es einen neueren Release und meldet DSH, dass diese Kopie aus dem erwarteten Git-Repository stammt, erscheint **Auf vX aktualisieren**. Der native Plugin-Manager von DSH deaktiviert das Plugin kurz, entfernt die alte Kopie, installiert die commit-gebundene Git-Angabe und stellt die vorherige Version wieder her, wenn die Installation scheitert. In manchen Fällen ist ein Neustart von DSH erforderlich; folge der Neustart-Aufforderung und warte, bis aktive Arbeit beendet ist.

Prüfergebnisse werden etwa eine Stunde lang zwischengespeichert. Netzwerk- oder GitHub-API-Limitfehler zeigen eine Meldung; die Release-Downloads bleiben verfügbar. Eine fehlgeschlagene Prüfung belegt nicht, dass die installierte Version aktuell ist. Bei `.tgz`- und Release-Kopien lädst du das neue Archiv unter **Releases** herunter und ersetzt das Bundle über den DSH-Plugin-Manager. Bearbeite das Profil nicht von Hand, lösche keine installierten Module und melde dich nicht ab, um zu aktualisieren.

## Sicherheits- und Datenhinweise

- Nutze nur eine vertrauenswürdige DSH-Installation, ein vertrauenswürdiges Konto und einen vertrauenswürdigen lokalen Rechner. Die standardmäßige lokale Zugangsdatendatei von DSH ist kein verschlüsselter Tresor; schütze sie vor anderen Programmen und Agenten, die mit deinen OS-Benutzerrechten laufen. Füge Schlüssel niemals in Chat oder Logs ein.
- Die Schlüsselverwaltung erfordert den angemeldeten Besitzer-Browser, einen reinen Loopback-Listener und die aktuellen Admission- und Record-APIs von DSH. Normale Status- und Modelllistenantworten enthalten niemals einen Schlüssel. **Show full key** ist eine ausdrückliche Nur-Lese-Aktion im API-Modus; blende den Schlüssel manuell aus oder warte 30 Sekunden, und vermeide Bildschirmfreigaben, solange er sichtbar ist.
- Eine fehlgeschlagene Katalogaktualisierung behält den letzten erfolgreichen Katalog als zwischengespeicherte Daten und wird nicht als aktuell gemeldet. Kontoberechtigungen, Rollout und Kontingente werden von Upstream gesteuert; ein Modellname in einem Release oder Test belegt nicht, dass das Konto es nutzen kann.
- Das Deaktivieren des Bundles entfernt den Provider `openai-codex`, ohne Zugangsdaten, generierte Bilder oder Sitzungsverläufe zu löschen. Bestehende Konto-, Kontingent-, Fast-Mode-, Proxy-, Such-, Bild- und native Kontextverwaltungsfunktionen bleiben mit ihren aktuellen ausdrücklichen Einstellungen verfügbar.

## Attribution

Upstream: dsh-codex-connect von Frank Song und Yan-Zero/dsh-codex von Yan-Zero; Beiträgenachweise bleiben erhalten. OAuth-Login- und Refresh-Code stammt aus earendil-works/pi (@earendil-works/pi-ai 0.84.4, MIT). Klassifikation des Update-Zustands und Versionsvergleich sind aus DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao) adaptiert. Lizenziert unter Apache-2.0; LICENSE und NOTICE bleiben erhalten. Autor: shuoli-roy.
