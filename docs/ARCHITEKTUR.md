# Architektur

```
┌──────────────────────── Handy (Browser / installierte PWA) ────────────────────────┐
│                                                                                     │
│  React-App ──► Zustand-Stores ──► localStorage   (Konto, Spiele, Gruppen, Settings) │
│      │              │                                                               │
│      │              └──► Sync-Engine ──fetch──┐                                     │
│      │                                        │                                     │
│  Service Worker (Workbox): App-Shell, JS, CSS, Schriften, Icons im Cache            │
└───────────────────────────────────────────────┼─────────────────────────────────────┘
                                                │ HTTPS (Caddy)
                                   ┌────────────▼────────────┐
                                   │ Fastify (Node.js 24)    │
                                   │  /api/auth  /api/account│
                                   │  /api/sync  /api/health │
                                   │  /api/learn /api/tasks  │
                                   │  /api/shares /api/tts … │
                                   │  + statische PWA-Dateien│
                                   └────────────┬────────────┘
                                                │ node:sqlite
                                        ┌───────▼───────┐
                                        │ phonegames.db │
                                        └───────────────┘
```

Ein einziger Node-Prozess liefert die API **und** die gebaute PWA aus. Caddy davor kümmert sich um HTTPS,
Kompression und HTTP/3.

## Design-System

Das Aussehen steckt komplett in CSS-Variablen ([`client/src/styles/global.css`](../client/src/styles/global.css)):
Tinte (`--ink`) für Konturen und Text, Creme-Papier (`--bg`), kräftige Akzentfarben (`--pink`, `--yellow`, `--cyan`,
`--lime` …), harte Schatten (`--shadow`, `--shadow-lg`) und Konturen (`--border`). Komponenten
([`components.css`](../client/src/styles/components.css)), Seiten ([`pages.css`](../client/src/styles/pages.css)) und
Spiele ([`games/shared/game-shell.css`](../client/src/games/shared/game-shell.css)) bauen darauf auf. Jedes Spiel setzt
mit `accent` seine eigene Farbe; `GameShell` mit `night` schaltet auf die dunkle Variante um.

Ordnung auf der Seite:

- **Jeder Bereich hat seine Farbe** – die seines Tabs (Spiele Pink, Lernen Orange, Entdecken Gelb, Gruppen Blau, Konto
  Grün). `areaOf()` in [`Layout.tsx`](../client/src/components/Layout.tsx) leitet den Bereich aus dem Pfad ab und setzt
  `data-area` am Wurzelelement; `--accent` färbt damit den Markerstrich unter dem Seitentitel
  (`.page__title-mark`), die Marken der Abschnitte und die Tönung des Hintergrunds (`--tint-a/b/c`).
- **Umschalter bleiben an ihrem Platz.** «Zusammen | Allein | Arena» steht in allen drei Bereichen direkt unter Logo und
  Konto (`PlayTop`/`PlayPage` in [`SoloPages.tsx`](../client/src/pages/SoloPages.tsx)), «Karten | Aufgaben» direkt unter
  dem Titel (`Page` mit `nav`) – die Unterzeile folgt danach. So springt der Umschalter beim Wechseln nicht.
- **Drei Stufen von Gewicht:** Was irgendwohin führt (Knöpfe, Kacheln, Zeilen) hat die dicke Kontur und den harten
  Schatten. Aufklapper (`.fold`: Regeln, Einstellungen, Rangliste) sind flacher – dünnere Kontur, kaum Schatten, das
  Plus wird erst geöffnet gelb. Hinweise sind gestrichelt.
- **Formen im Hintergrund stehen im Rand**, nie unter Text: Auf dem Handy schauen drei davon nur aus dem Seitenrand
  hervor, ab 900 px Breite rahmen sechs die Inhaltsspalte ein.
- **Eine neue Seite beginnt oben, «Zurück» führt an die verlassene Stelle.** `<ScrollRestoration />` von React Router
  setzt die Scroll-Position bei jedem Seitenwechsel zurück und stellt sie beim Zurückgehen wieder her. Der
  Zurück-Knopf der Seiten (`Page` mit `back`) geht dafür wirklich in der Browser-History zurück, wenn die Zielseite die
  vorherige war (`useTrail()` merkt sich den Weg) – sonst öffnet er sie neu. Ein Spiel führt mit «Zurück» in die
  Liste, aus der es geöffnet wurde (Startseite oder «Entdecken», `cameFrom()`). Wer aus der Mitte von «Entdecken» ein
  Spiel öffnet und zurückgeht, steht wieder bei diesem Spiel.
- **Der grosse Knopf unten ist nie eine Sackgasse.** Fehlen Mitspielende, heisst er «Mitspielende hinzufügen» bzw.
  «Noch 2 Personen hinzufügen» und führt zum Namensfeld (`useAddMissing()`), statt ausgegraut zu sein.
- **Reihen, die seitlich scrollen** (Kategorien, «Neu für euch», Symbole) blenden am Rand aus und rasten am Seitenrand
  ein – das Abgeschnittene liest sich als «da kommt noch mehr».
- **Die Lernkarte** steht in der Mitte des freien Raums, der Fortschritt oben, die Knöpfe unten beim Daumen; sie dreht
  sich auch per Tipp auf die Karte.
- **Tablet und Desktop:** Kacheln stehen ab 600 px Breite zu dritt nebeneinander.

Bewegung – die App fühlt sich an wie ein Ding, nicht wie Seiten:

- **Spielstart als Farbflut** ([`lib/launch.ts`](../client/src/lib/launch.ts)): Beim Start eines Spiels (Zusammen,
  Allein, Arena, Lernen) flutet die Farbe des Spiels vom angetippten Punkt aus den Bildschirm (`clip-path: circle`
  per Web Animations API), sein Emoji poppt auf, dahinter wird das Spiel aufgebaut, dann hebt sich der Vorhang.
  `launch(look, go, hold)` ruft `go` auf, sobald der Bildschirm bedeckt ist; bei Spielen, die sofort loslaufen, ist
  `hold` kurz. Ohne die API (Tests einzelner Komponenten) oder mit «Bewegung reduzieren» startet das Spiel direkt.
- **Übergänge mit Richtung** ([`lib/transition.ts`](../client/src/lib/transition.ts), View Transitions API): Tabs und
  die Umschalter der Bereiche gleiten zu der Seite, auf die getippt wurde, «Zurück» (auch die Geste des Browsers)
  holt die vorige Seite von links. `nextMove()` setzt dafür `data-vt` am Wurzelelement für genau einen Wechsel.
- **Das Bild des Spiels fliegt mit:** Die angetippte Kachel bekommt im Moment des Tipps den Namen `game-art`, die
  Startkarte der Zielseite trägt ihn immer (`.setup-hero__art`, `.solo-hero__cover`, `.arena-hero`) – der Browser
  lässt das Bild von der Liste in die Karte fliegen. Tab-Leiste und Start-Knopf haben eigene Namen: Die Leiste
  bleibt stehen, während Seiten gleiten, und macht dem Start-Knopf Platz, der von unten kommt.
- **Lebendige Karten:** Die grossen Karten haben wandernde Streifen (`::before`), einen Lichtglanz, der alle paar
  Sekunden darüberläuft (`::after`), und ein schwebendes Bild. Gedrückte Kacheln neigen sich zum Finger
  (`--px`/`--py`, gesetzt beim `pointerdown`) und sinken in ihren Schatten.
- **Phoni lebt:** Die grossen Maskottchen schauen dem Finger nach (`--lx`/`--ly`) und springen beim Antippen mit
  einem Quietschen ([`Brand.tsx`](../client/src/components/Brand.tsx)). Ein Listener für alle, höchstens eine
  Berechnung pro Bild.
- **Start ohne leere Seite:** `index.html` zeigt Phoni, den Schriftzug und drei hüpfende Punkte, bis die App
  geladen ist; React ersetzt das beim ersten Rendern.
- **Tiefe:** Die Formen im Hintergrund bewegen sich beim Scrollen unterschiedlich schnell
  (`animation-timeline: scroll()`, nur wo der Browser es kann).
- **Leistung und Rücksicht:** Bewegt werden nur `transform`, `opacity` und `clip-path`. Mit «Bewegung reduzieren»
  im Betriebssystem entfallen alle Animationen und Übergänge (globale Regel in `global.css`, `prefersReducedMotion()`
  im Code).

Regeln für Lesbarkeit und Bedienbarkeit (geprüft mit axe-core gegen WCAG 2.2 AA):

- **Text auf Farbe ist Tinte**, nicht Weiss: Weiss auf Pink oder Rot erreicht nur 3:1, Tinte rund 6:1. Weisse Schrift
  gibt es nur mit dicker Tinten-Kontur (Sticker-Titel).
- **Fliesstext nie in `--faint`** – das ist für Platzhalter und Symbole. Kleine Texte nutzen `--muted`.
- **Spielnamen brechen nur an Wortfugen** (`breakableName()` in [`lib/util.ts`](../client/src/lib/util.ts) plus
  `hyphens: manual`), sonst trennt der Browser «Zufallsfin-ger».
- **Titel in Karten wachsen mit ihrem Platz.** Karten sind Container (`container-type: inline-size`), ihre Titel nehmen
  eine Grösse in `cqi` zwischen einer Unter- und Obergrenze – «Wahrheit» oder «Kettenreaktion» passen so auch auf ein
  360 px breites Handy, ohne mitten im Wort zu brechen. Seitentitel mit einem langen Wort (oft vom Nutzer: «Französisch
  Unité 3») werden kleiner (`.page__title.is-long`). Überschriften brechen ausgewogen (`text-wrap: balance`).
- **Tippflächen sind mindestens 44 × 44 px.** Kleine Symbole (Entfernen-Kreuz, Plus auf Mini-Karten, Schliessen) behalten
  ihr Aussehen, ein unsichtbares `::after` vergrössert die Fläche. Links mitten im Satz bekommen Polster nach oben und
  unten, ohne die Zeile zu verschieben.
- **Meldungen (Toasts) erscheinen unten**, wo der Daumen ist – über der Tab-Leiste bzw. dem Start-Knopf (`:root:has(…)`),
  so bleiben Titel und Zurück-Knopf sichtbar. Ist ein Blatt (Sheet) offen oder läuft ein Spiel (Antwort-Knöpfe unten),
  stehen sie oben.
- **Bilder der Spiele:** Die Kacheln, Startseiten und Einträge in «Entdecken» von «Allein» und «Arena» zeigen echte
  Aufnahmen aus den Spielen (`client/public/covers/solo-<id>.webp` bzw. `arena-<id>.webp`, 360 px breit, zusammen
  rund 100 KB, im Offline-Cache). Sie wurden mit Playwright im Grafikmodus «Schön» aufgenommen, zugeschnitten und als
  WebP gespeichert; ändert sich ein Spiel sichtbar, werden sie neu aufgenommen. Das Emoji bleibt als Sticker daneben – fehlt ein Bild, steht die Kachel trotzdem.
- **Lernen sichtbar machen** ([`components/LearnCharts.tsx`](../client/src/components/LearnCharts.tsx)): Jeder Stapel
  zeigt seinen Lernstand als Balken in den Farben der fünf Fächer (`stackMastery()`: über alle Lernenden, neue Karten
  sind der leere Rest, der Prozentwert ist der Weg bis Fach 5). «Diese Woche» zeigt pro Person einen Punkt für jeden
  Tag mit Lernen und die Serie (`learningWeek()` aus den Lerntagen in `LearnProgress.days`).
- **Rangliste als Podest:** Ab zwei Personen stehen die besten drei auf einem Podest (Zweite links, Erste in der Mitte,
  Dritte rechts); die Liste bleibt im Code 1, 2, 3 – für Screenreader in der richtigen Reihenfolge.
- **Knöpfe in Formularen bleiben drückbar.** Fehlt etwas, steht beim Absenden direkt am Feld, was – und der Cursor
  springt dorthin. Ein grauer Knopf ohne Erklärung lässt Leute rätseln.
- Jede Ansicht hat genau ein `<main>` und eine `<h1>`; Deko (Formen, Konfetti, Laufband) ist `aria-hidden`.

Maskottchen und Logo sind reine SVG-Komponenten (`Mascot`, `Logo` in
[`components/Brand.tsx`](../client/src/components/Brand.tsx)) mit den Stimmungen `happy`, `wink`, `wow`, `party`,
`sleepy` und `oops`. Die App-Icons werden mit `npm run icons` aus `client/public/icons/phoni.svg` erzeugt. Ändert sich das Motiv, bekommen
die Dateien neue Namen – Browser und Homescreens halten Icons sonst unter der alten Adresse fest.

## Offline-first

**Was offline geht:** alles nach der Anmeldung – Spiele starten und spielen (auch «Allein» und die Arena),
Spielgruppen anlegen und bearbeiten, Spiele zur Liste hinzufügen oder entfernen, mit vorhandenen Stapeln lernen,
Unterlagen lesen und lösen, Münzen verdienen und ausgeben.
**Was online sein muss:** Registrierung, Anmeldung, Profil-/Passwortänderungen, Datenexport und Konto löschen, alles
mit der KI (Fotos auswerten, Lernziele, Unterlagen und Lernkarten erstellen), Teilen und das Abo.

### Caching (Service Worker)

`vite-plugin-pwa` erzeugt beim Build einen Workbox-Service-Worker, der alle Dateien des Builds vorab cacht
(App-Shell, JavaScript aller Spiele inklusive Inhalten, three.js für die Arena, pdfmake, CSS, Schriften, Icons und
Bilder der Spiele – zusammen rund 4 MB). Navigationen fallen offline auf
`index.html` zurück. `/api/*` wird **nicht** gecacht – die Daten verwaltet die App selbst.

**Neue Versionen ohne Neustart** ([`lib/pwa.ts`](../client/src/lib/pwa.ts),
[`components/UpdateHint.tsx`](../client/src/components/UpdateHint.tsx)):

- Gesucht wird, wenn die App wieder in den Vordergrund kommt, wenn sie wieder online ist und alle 15 Minuten,
  solange sie sichtbar ist (höchstens einmal pro Minute; `sw.js` wird mit `no-cache` ausgeliefert). Browser
  prüfen sonst nur beim Öffnen – eine PWA, die im Hintergrund schläft, blieb so bis zum Schliessen alt.
- Liegt eine neue Version bereit, lädt die App sie beim nächsten sicheren Moment: beim nächsten Seitenwechsel oder
  wenn die App wieder in den Vordergrund kommt – nie in einem laufenden Spiel, beim Bearbeiten eines Stapels oder
  in Anmelde- und Registrierungsformularen. Bis dahin steht oben «✨ Neue Version ist da – Jetzt laden».
- Gelegentlich blockiert der Browser den Wechsel, weil die alte Version noch eine Anfrage bearbeitet. Dann lädt die
  App nach 4 Sekunden trotzdem neu (höchstens einmal pro Minute, nur auf sicheren Seiten). Übernimmt die neue
  Version erst danach, merkt die App das am `index.html` des Service Workers (anderes Hauptskript) und lädt nochmals.
- Hängt die alte Version an einer Anfrage, die nicht fertig wird (z. B. schlechtes Mobilnetz), hilft auch das
  Neuladen nicht. Wartet die neue Version 8 Sekunden nach dem Neuladen immer noch, meldet die App die alte ab und
  lädt die neue direkt vom Server; die Offline-Kopie wird im Hintergrund neu eingerichtet. Nur online, auf sicheren
  Seiten und höchstens einmal pro Stunde. Nachgestellt mit einem Service Worker, der eine Anfrage nie beantwortet:
  vorher blieb die alte Version stehen, jetzt läuft nach rund 12 Sekunden die neue.
- Unter Konto gibt es «Nach Updates suchen».

### Synchronisation

Die Nutzerdaten (Spieleliste, Spielgruppen, Familie, Lernstapel und Lernstand, Themen, Münzen und Einstellungen der
Belohnungen) werden **zuerst lokal** gespeichert (Zustand + `localStorage`)
und im Hintergrund mit dem Server abgeglichen ([`client/src/lib/sync.ts`](../client/src/lib/sync.ts)):

- Jeder Datensatz hat `updatedAt` und `deleted` (Löschungen bleiben 180 Tage als «Grabstein» erhalten,
  damit andere Geräte davon erfahren).
- Der Client sendet alle Datensätze an `POST /api/sync`. Der Server übernimmt pro Datensatz die **neuere Version**
  (*last write wins*) und antwortet mit dem zusammengeführten Stand. Der Client führt diesen mit der gleichen
  Regel ([`shared/sync.ts`](../shared/sync.ts)) in seinen lokalen Stand ein.
- Synchronisiert wird nach jeder Änderung (entprellt), beim Start, wenn das Gerät wieder online ist, wenn die App
  in den Vordergrund kommt und alle 5 Minuten.
- Zeitstempel aus der Zukunft (falsche Geräteuhr) werden vom Server auf «jetzt + 1 Minute» begrenzt.
- **Löschen mit «Rückgängig»** ([`store/undo.ts`](../client/src/store/undo.ts)): Stapel, Gruppen, Personen,
  Karten im Editor, Entwürfe und Spiele in «Meine Spiele» verschwinden sofort; der Hinweis bietet einige Sekunden
  lang «Rückgängig». Wiederherstellen schreibt einen neueren Zeitstempel (`restoreStack`, `restoreGroup`,
  `restorePlayer`), damit der Datensatz auch auf anderen Geräten zurückkommt. Stapel und Gruppen lassen sich in der
  Liste über «⋯» und auf ihrer Seite oben rechts löschen – nicht nur ganz unten; Gruppen ausserdem beim Spielstart
  mit «Löschen» neben «Spielgruppe» (die Familie nicht, sie wird in den Einstellungen geführt).

Die Datenmengen sind klein (Gruppen mit Namen, Karten als Text), deshalb wird immer der komplette Stand übertragen –
das ist einfach und robust. Die Unterlagen von «Aufgaben» sind grösser und laufen nicht über den Sync, sondern über
`/api/tasks/documents`.

Spieleinstellungen (z. B. Zünddauer, «Grafik» der Arena), Ton und Vibration sind **Geräteeinstellungen** und werden
nicht synchronisiert.

## Sicherheit

| Thema | Umsetzung |
| --- | --- |
| Passwörter | `scrypt` (N=2¹⁵, r=8, p=3, 16-Byte-Salt) aus `node:crypto`; Parameter werden mit dem Hash gespeichert und sind damit später erhöhbar |
| Sessions | Zufälliges 256-Bit-Token im Cookie `phonegames_session` (`HttpOnly`, `Secure`, `SameSite=Lax`); in der DB liegt nur der SHA-256-Hash. Gültig 180 Tage, verlängert sich bei Nutzung |
| CSRF | Ändernde API-Aufrufe brauchen den Header `X-Requested-With: phonegames`. Browser senden eigene Header nur bei Same-Origin-Anfragen (CORS ist nicht aktiviert) |
| Passkeys | WebAuthn mit [SimpleWebAuthn](https://simplewebauthn.dev): auffindbare Passkeys mit Pflicht zur Benutzerprüfung (Face ID, Fingerabdruck, PIN), keine Attestierung. Challenges sind einmalig und 5 Minuten gültig; Origin und RP-ID kommen aus `APP_ORIGIN`. In der DB liegt nur der öffentliche Schlüssel. Gelöschte Passkeys werden dem Gerät per Signal-API gemeldet, damit es sie vergisst |
| Einladungscodes | Vergleich in konstanter Zeit (SHA-256 + `timingSafeEqual`), geprüft **vor** der E-Mail-Prüfung – ohne gültigen Code lässt sich nicht herausfinden, ob ein Konto existiert |
| Brute Force | Rate-Limit auf Registrierung, Anmeldung, Passwort- und Kontoänderungen; konstante Antwortzeit bei unbekannten E-Mails |
| Passwortänderung | Meldet alle anderen Geräte ab. E-Mail-Änderung und Kontolöschung erfordern das aktuelle Passwort |
| Einstellungen | «Konto» (Familie, Profil, Abo, Schutz, App, Daten), «Belohnungen» und die Seiten der Familie sind auf dem Gerät gesperrt und öffnen sich mit Passkey, PIN oder dem Passwort des Kontos – eine Kindersicherung, siehe [Familie und geschützte Einstellungen](#familie-und-geschützte-einstellungen) |
| HTTP-Header | Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, HSTS (Caddy) |
| Eingaben | Validierung aller Requests mit Zod (Längen, Formate, Anzahl Gruppen/Personen) |
| Container | Läuft als unprivilegierter Benutzer `node`; nur Caddy ist von aussen erreichbar |

### Datenschutz

Gespeichert werden nur Name, E-Mail, Passwort-Hash, Avatar, Passkeys (öffentlicher Schlüssel), Version und Zeitpunkt
der Zustimmung, die Spieleliste, die Spielgruppen (Vornamen der Mitspielenden), die Familie (Vorname, Bild, Farbe,
eigene Tagesgrenze), die Lernstapel und der Lernstand pro Person, Themen mit Unterlagen und Ergebnissen sowie pro
Vorname eine Brieftasche (Münzen, Gekauftes, Rekorde aus «Allein» und Arena, Punkte, Siege und Partien der
Gemeinschaftsspiele, Zähler der Aktivität pro Tag für sechs Wochen) und die Einstellungen der Belohnungen. Es gibt
keine Tracker und keine externen Requests aus dem Browser (Schriften sind eingebettet). Fotos für Lernstapel und
Themen reicht der Server an die Infomaniak AI Tools weiter (Rechenzentren in der Schweiz); sie werden weder gespeichert
noch protokolliert, nur die erkannten Karten bzw. Lernziele bleiben. Nutzer können ihre Daten als JSON exportieren und
ihr Konto samt allen Daten selbst löschen. Das Jahresabo (nur mit `STRIPE_SECRET_KEY`) läuft über Stripe:
Zahlungsdaten gibt man nur auf der Zahlungsseite und im Kundenportal von Stripe ein; der Server kennt nur die
Kunden- und Abo-Nummer bei Stripe, den Status und das Ablaufdatum.

**Rechtstexte:** Impressum, Nutzungsbedingungen (AGB) und Datenschutzerklärung sind öffentliche Seiten
(`/impressum`, `/agb`, `/datenschutz`, Texte in `client/src/legal/`), verlinkt auf der Startseite, bei Anmeldung,
Registrierung, Abo, Konto und geteilten Stapeln. Die Betreiberangaben stehen an einer Stelle:
`client/src/legal/operator.ts`. Bei der Registrierung stimmt man per Checkbox zu; der Server speichert Version
(`TERMS_VERSION` in `shared/legal.ts`) und Zeitpunkt. Konten ohne Zustimmung zur aktuellen Version – ältere Konten
oder nach einer Änderung der Texte – sehen vor allem anderen die Seite «Kurz zustimmen» (`/bedingungen`). Wer die
Texte ändert, setzt `TERMS_VERSION` und `TERMS_DATE` auf das neue Datum. Solange in `operator.ts` noch Platzhalter
(`[…]`) stehen, ist die Zustimmung ausgeschaltet (`legalReady()`): keine Checkbox bei der Registrierung, keine Seite
«Kurz zustimmen»; die Platzhalter sind auf den Seiten markiert. Mit den echten Angaben wird sie ohne weitere Änderung
aktiv. Mit einem Infomaniak-VPS liegen die Daten in der Schweiz.

## Datenmodell (SQLite)

| Tabelle | Inhalt |
| --- | --- |
| `users` | `id`, `email` (eindeutig, case-insensitive), `name`, `avatar`, `color`, `password_hash`, `passkey_hint_dismissed`, `plan` (`free`/`paid`), `stripe_customer_id`, `stripe_subscription_id`, `subscription_status`, `subscription_until`, `subscription_cancel_at_end`, `subscription_checked_at`, `trial_used`, `terms_version`, `terms_accepted_at`, Zeitstempel |
| `passkeys` | `id` (Credential-ID), `user_id`, `public_key`, `counter`, `transports`, `device_type`, `backed_up`, `name`, `created_at`, `last_used_at` |
| `sessions` | `token_hash`, `user_id`, `expires_at`, `last_seen_at`, `user_agent` |
| `library` | `user_id`, `game_id`, `added_at`, `updated_at`, `deleted` |
| `player_groups` | `user_id`, `id`, `name`, `emoji`, `players` (JSON), `created_at`, `updated_at`, `deleted` |
| `learn_stacks` | `user_id`, `id`, `data` (JSON: Titel, Fach, Sprachen, Karten, empfohlene Spielformen, Quelle), `created_at`, `updated_at`, `deleted` |
| `learn_progress` | `user_id`, `id` (aus Stapel und Personenname abgeleitet), `stack_id`, `data` (JSON: Name, Fach und Fälligkeit pro Karte, Lerntage für die Lernserie), `updated_at`, `deleted` |
| `learn_usage` | `user_id`, `month` (Kalendermonat in der Schweiz, z. B. `2026-11`), `count` – für das Monatslimit der Foto-Auswertung |
| `learn_topics` | `user_id`, `id`, `data` (JSON: Titel, Fach, Stufe, Prüfungsdatum, Lernziele mit Kernstoff, Notizen, Quelle), `created_at`, `updated_at`, `deleted` – synchronisiert wie die Stapel |
| `learn_documents` | `user_id`, `id`, `topic_id`, `kind` (`quiz`/`tasks`/`exam`), `status` (`pending`/`ready`/`failed`), `data` (JSON: Titel, Anleitung, Dauer, Schwierigkeit, Aufgaben mit Musterlösungen, Ergebnisse), Zeitstempel – nicht im Sync, sondern über `/api/tasks/documents` |
| `task_usage` | `user_id`, `month`, `count` – Monatslimit der Unterlagen |
| `coin_wallets` | `user_id`, `id` (aus dem Namen), `data` (JSON: Name, Münzen verdient/ausgegeben **pro Gerät**, letzte 40 Buchungen, Gekauftes, Rekorde, Punkte/Siege/Partien der Gemeinschaftsspiele pro Gerät, Aktivität pro Tag und Gerät für 42 Tage), `updated_at`, `deleted` |
| `reward_settings` | `user_id`, `data` (JSON: Münzen an/aus, Hash des PINs der Einstellungen, Münzen pro Karte/Punkt, Tageslimit, Preis pro Runde, Arena sichtbar), `updated_at` |
| `family_members` | `user_id`, `id`, `data` (JSON: Name, Bild, Farbe, eigene Tagesgrenze oder `null`), `created_at`, `updated_at`, `deleted` – synchronisiert wie die Gruppen, höchstens 12 Personen |
| `learn_shares` | `id` (zufällig, 128 Bit), `owner_id`, `stack_id` (ein Link pro Stapel), `data` (JSON: Kopie der Karten ohne Lernstand), `imports`, `signups`, Zeitstempel |

Migrationen stehen in [`server/src/db.ts`](../server/src/db.ts) und laufen beim Start automatisch. Neue
Migrationen immer **anhängen**, nie bestehende ändern.

## API

Alle Antworten sind JSON. Fehler haben die Form `{ "error": "code", "message": "Deutscher Text" }`.
Ändernde Requests brauchen `X-Requested-With: phonegames`.

| Methode & Pfad | Auth | Body | Antwort |
| --- | --- | --- | --- |
| `GET /api/health` | – | – | `{ ok, version }` |
| `GET /api/tts?voice=thorsten&text=…` | ✅ | – | `audio/wav` (ein Satz, max. 300 Zeichen) · `503 tts_unavailable` |
| `GET /api/auth/options` | – | – | `{ inviteRequired, passkeys, tts, billing }` |
| `POST /api/auth/register` | – | `{ name, email, password, inviteCode?, shareId?, termsVersion? }` | `201 { user }` + Cookie – mit Code kostenlos (`plan: 'free'`), ohne Code mit Abo (`plan: 'paid'`, `access: false` bis zum Abo) · `403 invite_required` (ohne Stripe) / `invalid_invite` |
| `POST /api/auth/login` | – | `{ email, password }` | `{ user }` + Cookie |
| `POST /api/auth/logout` | – | – | `204` |
| `POST /api/passkeys/login/options` | – | – | WebAuthn-Optionen zum Anmelden |
| `POST /api/passkeys/login/verify` | – | `{ response }` | `{ user }` + Cookie · `404 unknown_passkey` |
| `GET /api/passkeys` | ✅ | – | `{ passkeys, userHandle }` |
| `POST /api/passkeys/register/options` | ✅ | – | WebAuthn-Optionen zum Einrichten |
| `POST /api/passkeys/register/verify` | ✅ | `{ response }` | `201 { passkey, user }` |
| `DELETE /api/passkeys/:id` | ✅ | – | `{ user, remaining }` |
| `POST /api/passkeys/confirm/options` | ✅ | – | WebAuthn-Optionen, um mit einem Passkey des Kontos zu bestätigen (öffnet die Einstellungen) · `409 no_passkey` |
| `POST /api/passkeys/confirm/verify` | ✅ | `{ response }` | `204` · `403 passkey_invalid` (auch für den Passkey eines anderen Kontos) |
| `GET /api/auth/me` | ✅ | – | `{ user }` – fragt Stripe, wenn das Abojahr abgelaufen ist |
| `POST /api/billing/checkout` | ✅ | – | `{ url }` der Zahlungsseite von Stripe (beim ersten Mal mit 7 Tagen gratis) · `409 free_plan` / `already_subscribed` |
| `POST /api/billing/confirm` | ✅ | `{ sessionId }` | `{ user, confirmed }` – nach der Zahlungsseite · `403 checkout_foreign` |
| `POST /api/billing/portal` | ✅ | – | `{ url }` des Kundenportals von Stripe · `409 no_subscription` |
| `POST /api/billing/refresh` | ✅ | – | `{ user }` – nach dem Kundenportal |
| `PATCH /api/account` | ✅ | `{ name?, avatar?, color?, email?, password?, passkeyHintDismissed? }` | `{ user }` |
| `POST /api/account/password` | ✅ | `{ currentPassword, newPassword }` | `204` |
| `POST /api/account/terms` | ✅ | `{ version }` | `{ user }` – Zustimmung zu Nutzungsbedingungen und Datenschutzerklärung (`shared/legal.ts`) |
| `POST /api/account/check-password` | ✅ | `{ password }` | `204` · `403 invalid_password` – öffnet die Einstellungen ohne Passkey und PIN |
| `DELETE /api/account` | ✅ | `{ password }` | `204` |
| `GET /api/account/export` | ✅ | – | JSON-Datei mit allen Daten |
| `POST /api/sync` | ✅ | `{ library, groups, stacks, progress, topics, wallets, rewards, family }` (ältere Apps ohne die neueren Felder gehen auch) | `{ library, groups, stacks, progress, topics, wallets, rewards, family, serverTime }` |
| `GET /api/learn/usage` | ✅ | – | `{ available, used, limit, remaining, resetsOn, maxPhotos }` |
| `GET /api/shares/mine` | ✅ | – | `{ shares: LearnShareInfo[] }` |
| `POST /api/shares` | ✅ | `{ stackId, title, subject, languages, cards, suggestedModes }` | `{ share }` – legt den Link an oder aktualisiert die Karten dahinter |
| `DELETE /api/shares/:id` | ✅ | – | `204` – der Link funktioniert danach nicht mehr |
| `GET /api/shares/:id` | – | – | Vorschau `{ title, subject, cardCount, sample }` · `404 share_not_found` |
| `POST /api/shares/:id/import` | ✅ | – | `{ stack }` (Kopie der Karten) |
| `POST /api/learn/extract` | ✅ | `{ images: string[], mode?: 'exact' \| 'creative', count?: 5–30 }` (1–6 JPEG/PNG/WebP als Data-URL) | `{ draft, usage }` · `429 learn_limit` / `learn_running` · `422 learn_empty` · `502 learn_failed` · `503 learn_unavailable` / `learn_busy` |
| `POST /api/tasks/topic` | ✅ | `{ images: string[], text, subject, level }` (Fotos und/oder Stichworte) | `{ draft, usage }` – Lernziele mit Kernstoff; zählt wie eine Foto-Auswertung · `429 learn_limit` / `learn_running` · `422 learn_empty` |
| `GET /api/tasks/usage` | ✅ | – | `{ available, used, limit, remaining, resetsOn }` – Unterlagen in diesem Monat |
| `GET /api/tasks/documents?topicId=…` | ✅ | – | `{ documents }` eines Themas, neueste zuerst |
| `GET /api/tasks/documents/:id` | ✅ | – | `{ document }` · `404 document_not_found` |
| `POST /api/tasks/documents` | ✅ | `{ topicId, topic, kind, durationMin: 15\|30\|45, difficulty, goalIds }` | `{ document, usage }` – sofort mit `status: 'pending'`; die KI schreibt im Hintergrund · `429 task_limit` / `task_running` |
| `DELETE /api/tasks/documents/:id` | ✅ | – | `204` |
| `POST /api/tasks/documents/:id/attempts` | ✅ | `{ id, at, mode: 'app'\|'paper', learner, scores }` | `{ document }` – Ergebnis (höchstens 20 pro Unterlage) · `409 document_not_ready` |
| `DELETE /api/tasks/documents/:id/attempts/:attemptId` | ✅ | – | `{ document }` |
| `POST /api/tasks/cards` | ✅ | `{ topic, goalIds, count: 5–30 }` | `{ draft, usage }` – Lernkarten zu den Lernzielen, zählt wie eine Foto-Auswertung |

Sync, Lernen, Aufgaben, Teilen (anlegen, übernehmen) und die Erzählstimme brauchen zusätzlich ein laufendes Abo oder
ein kostenloses Konto, sonst `402 subscription_required`. Konto, Export und Löschen gehen immer. Ohne
`STRIPE_SECRET_KEY` (vorerst der Fall) ist das Abo aus: `billing` in `/api/auth/options` ist `null`, neue Konten
sind immer kostenlos (`plan: 'free'`), und die Routen unter `/api/billing` antworten mit `404 billing_off`.

Die Typen stehen in [`shared/types.ts`](../shared/types.ts).

## Konfiguration (Umgebungsvariablen des Servers)

| Variable | Standard | Beschreibung |
| --- | --- | --- |
| `PORT` | `3000` | Port der API |
| `HOST` | `127.0.0.1` (Prod: `0.0.0.0`) | Bind-Adresse |
| `DATA_DIR` | `./data` (Docker: `/data`) | Ordner der SQLite-Datenbank |
| `CLIENT_DIR` | `dist/client` | Gebaute PWA |
| `SERVE_CLIENT` | in Produktion `true` | PWA ausliefern |
| `COOKIE_SECURE` | in Produktion `true` | `Secure`-Flag für das Session-Cookie |
| `TRUST_PROXY` | in Produktion `true` | `X-Forwarded-*` von Caddy vertrauen (für Rate-Limit nach Client-IP) |
| `LOG_LEVEL` | `info` / `debug` | Fastify/Pino-Loglevel |
| `APP_VERSION` | `dev` | Wird im Health-Check und in der App angezeigt |
| `INVITE_CODES` | – | Einladungscodes, mit Komma getrennt. Ein Code gibt ein kostenloses Konto. Ohne Stripe: gesetzt = Registrierung nur mit Code; leer = offen |
| `STRIPE_SECRET_KEY` | – | Geheimer Stripe-Schlüssel für das Jahresabo (CHF 5, 7 Tage gratis). Ohne Schlüssel kein Abo – so läuft die App vorerst |
| `STRIPE_API_URL` | `https://api.stripe.com` | Nur für Tests (Stripe-Attrappe) |
| `TTS_URL` | – | Piper-Dienst für die Erzählstimme (Docker: `http://tts:5000`). Ohne Wert gibt es nur Gerätestimmen |
| `APP_ORIGIN` | Dev: `http://localhost:5173,http://localhost:3000` | Öffentliche Adresse der App (Docker: `https://${APP_DOMAIN}`). Passkeys sind an diese Domain gebunden; ohne Wert sind sie in Produktion ausgeschaltet |
| `INFOMANIAK_AI_TOKEN` | – | API-Token der Infomaniak AI Tools für die Foto-Auswertung. Ohne Token ist sie ausgeschaltet (Abtippen geht weiterhin) |
| `INFOMANIAK_AI_PRODUCT_ID` | – | Produkt-ID der AI Tools (`GET /1/ai`) |
| `LEARN_AI_MODEL` | `Qwen/Qwen3.8-27B-FP8` | Modell mit Bildverständnis |
| `LEARN_MONTHLY_LIMIT` | `5` | Foto-Auswertungen pro Person und Kalendermonat |
| `LEARN_GLOBAL_MONTHLY_LIMIT` | `2000` | Notbremse: Auswertungen pro Monat über alle Konten |
| `TASK_MONTHLY_LIMIT` | `20` | Unterlagen («Aufgaben»: Wissenstests, Übungsaufgaben, Probeprüfungen) pro Person und Kalendermonat |
| `LEARN_AI_URL` | `https://api.infomaniak.com` | Basis-URL der KI-Schnittstelle (für Tests) |

## Sound, Grafik & Haptik

- **Sounds** werden mit der Web Audio API synthetisiert ([`client/src/lib/audio.ts`](../client/src/lib/audio.ts),
  [`client/src/games/bombe/sounds.ts`](../client/src/games/bombe/sounds.ts)) – Ticken, Zündschnur-Knistern,
  Explosion mit Sub-Bass und Verzerrung. Es gibt keine Audiodateien. Auf iOS wird `navigator.audioSession` auf
  `playback` gesetzt, damit der Ton auch im Lautlos-Modus zu hören ist.
- **Audio bleibt wach:** Die Engine hängt sich an jede Berührung (`pointerup`, `touchend`, `click`, `keydown`) und
  startet oder weckt den Audio-Kontext dort – auch nachdem iOS ihn im Hintergrund pausiert hat. Beim ersten Start
  spielt sie einen stummen Puffer ab, den iOS zum «Aufwärmen» braucht.
- **Sound-Baukasten:** Neben `correct()`, `wrong()`, `buzzer()` usw. gibt es `tap()`, `flip()`, `pluck(i)`
  (pentatonische Töne, z. B. pro Finger), `swirl()`, `ding()`, `coin()`, `countTick()`, `sparkle()`, `fanfare()`,
  `fail()`, `sting()`, `gong()`, `birds()`, `tension()` sowie die Schleifen `drumroll()` und `heartbeat()`. Alle
  Töne liegen im Bereich, den Handy-Lautsprecher gut wiedergeben.
- **Timing:** Der Bomben-Timer plant Ticks mit dem präzisen Audio-Clock voraus («Two Clocks»-Prinzip), die Spielzeit
  selbst misst `performance.now()`. So bleibt das Ticken gleichmässig, auch wenn die Animation viel Rechenzeit braucht.
- **Explosion:** Canvas-Partikelsystem (Feuerball, Schockwellen, Funken mit Schweif, Trümmer, Rauch, Glut) plus
  Blitz, Screen-Shake und Comic-Schriftzug. Bei «Bewegung reduzieren» wird alles abgeschwächt.
- **Haptik:** Vibration (Android) beim Ticken in der heissen Phase, bei der Explosion, bei richtigen/falschen Antworten.
- **Wake Lock:** Der Bildschirm bleibt während des Spiels eingeschaltet.
- **Erzählstimme (Phonegames-Stimmen):** Natürliche neuronale Stimmen («Thorsten», «Kerstin») von
  [Piper](https://github.com/OHF-Voice/piper1-gpl) laufen in einem eigenen Container ([`tts/`](../tts)) auf dem
  Server. Die App fragt `GET /api/tts?voice=…&text=…` ab; der Server reicht an Piper weiter und speichert jeden
  fertigen Satz als WAV im Daten-Volume (`tts-cache/`, max. 500 MB). Im Browser werden die Sätze per Web Audio
  abgespielt und in der Cache Storage abgelegt – «Nachts im Dorf» lädt beim Rollenverteilen alle Ansagen (auch mit
  den Spielernamen) vor, damit es nachts ohne Wartezeit und später auch offline klingt. So klingt die Stimme auf
  jedem Gerät gleich, auch auf dem iPhone. Ist ein Satz nicht verfügbar (offline und nicht im Cache, Dienst
  gestört), liest ihn die beste Gerätestimme.
- **Gerätestimmen:** Ohne Phonegames-Stimme liest die Web Speech API vor
  ([`client/src/lib/speech.ts`](../client/src/lib/speech.ts)). Die Qualität hängt fast nur von der Stimme ab, deshalb
  werden die deutschen Stimmen des Geräts bewertet: natürliche/neuronale, Premium- und erweiterte Stimmen zuerst,
  Schweizer vor deutschen und österreichischen, alte Desktop-Stimmen zuletzt, Spassstimmen von iOS («Eddy»,
  «Grandma» …) nie. Gesprochen wird Satz für Satz mit kurzen Pausen; Ansagen werden nacheinander abgespielt. Fällt
  eine Online-Stimme aus (z. B. offline), springt die beste Stimme auf dem Gerät ein. Unter **Konto → Erzählstimme**
  und in den Spieleinstellungen lässt sich die Stimme mit Hörprobe wählen. **Einschränkung iPhone/iPad:** WebKit gibt
  Webseiten nur die vorinstallierten Stimmen frei; heruntergeladene Premium-/Enhanced-Stimmen sind Apps vorbehalten
  (gilt für alle Browser auf iOS). Ohne Sprachausgabe übernimmt eine Person die Spielleitung.
- **Bewegungssensor:** «Wer bin ich?» erkennt Nicken nach vorne/hinten über `deviceorientation`
  ([`client/src/lib/motion.ts`](../client/src/lib/motion.ts)). Die Neigung wird als vertikale Komponente der
  Display-Normalen berechnet (`cos β · cos γ`) und ist damit unabhängig von Hoch- oder Querformat. iOS fragt einmal
  um Erlaubnis; ohne Sensor wird per Tippen gesteuert.
- **Multi-Touch:** «Zufallsfinger» verfolgt bis zu zehn Finger gleichzeitig über Pointer Events.
- **Zeichenfläche:** «Zeichnen & Raten» speichert Striche als normalisierte Punkte und zeichnet sie mit Quadratkurven
  geglättet neu – so bleibt die Zeichnung bei Grössenänderungen erhalten.
- **Würfel und Kiste:** «Plumps!» (das Stäbchen-Würfelspiel) trennt Regeln und Bild. Die Regeln stehen als reine
  Funktionen in [`games/plumps/logic.ts`](../client/src/games/plumps/logic.ts) (Wurf, Löcher, stecken/nehmen/Kiste,
  Wahl bei zwei Würfeln, Doppeltreffer, Weiterwürfeln, Sieg – mit Tests ganzer Partien). Der Bildschirm zeigt einen
  Zwischenstand, der Schritt für Schritt nachzieht: Das Stäbchen verlässt zuerst die Hand, fliegt (Web Animations
  API) und steht erst dann im Loch. Die Würfel sind echte CSS-3D-Würfel (`Dice.tsx`): Jeder Wurf dreht sie um zwei
  volle Umdrehungen auf beiden Achsen weiter. Die Kiste ist in Prozent ihrer Breite gezeichnet (Container-Einheit
  `cqi`) und nimmt den Platz, der zwischen Zug-Anzeige und Würfeln bleibt – auch auf 320 × 568 px und im Querformat.
  Die drei Würfel-Varianten (Zahlen, Farben, beide) ändern nur, welche Würfel fallen; Zahl und Farbe meinen dasselbe
  Loch, die Farbe wird immer auch als Wort genannt.

## Lernstapel und Foto-Auswertung

«Lernen» (früher «Spickzettel») arbeitet mit **Lernstapeln** (Konzept: [KONZEPT-LERNSTAPEL.md](KONZEPT-LERNSTAPEL.md)).

- **Erfassen:** Die App verkleinert Fotos im Browser auf höchstens 2000 px (JPEG) und schickt bis zu 6 an
  `POST /api/learn/extract`. Der Server prüft Format und Magic Bytes, das Monatslimit pro Person und die globale
  Notbremse und ruft dann die OpenAI-kompatible Schnittstelle der Infomaniak AI Tools auf
  (`/2/ai/{product_id}/openai/v1/chat/completions`) – mit festem JSON-Schema (`response_format: json_schema`) und
  **ohne «Nachdenken»** (`reasoning_effort: "none"`; mit Denken verbraucht das Modell sonst die ganze Ausgabe dafür).
  Die Antwort wird nicht vertraut, sondern bereinigt ([`routes/learn.ts`](../server/src/routes/learn.ts), `toDraft`):
  leere und doppelte Karten fallen weg, falsche Antworten dürfen nicht der richtigen entsprechen, Längen werden
  begrenzt. Bei Fehlern wird einmal wiederholt; nur erfolgreiche Auswertungen zählen ans Limit.
  Zwei Arten (`mode`): `exact` übernimmt nur, was auf den Fotos steht (`systemPrompt('exact')`, Temperatur 0.2);
  `creative` erfindet `count` neue Karten zum erkannten Thema (Temperatur 0.7, `generated: true` im Entwurf). Erfundene
  Karten prüft ein zweiter, reiner Textaufruf (`checkCards`, Temperatur 0); beanstandete Karten bekommen
  `uncertain = «Möglicherweise falsch – …»` und sind in der Prüfansicht gelb. Fällt die Kontrolle aus, bleibt der
  Entwurf trotzdem gültig.
- **Prüfen:** Das Ergebnis ist ein Entwurf (`LearnDraft`), den die Person in der Prüfansicht korrigiert. Der Entwurf
  liegt bis zum Speichern im Browser (`phonegames-learn-draft`), damit eine Auswertung nicht verloren geht.
  Abtippen («le chien = der Hund», eine Zeile pro Karte) funktioniert ohne KI und offline
  ([`lib/learn.ts`](../client/src/lib/learn.ts), `parseTextCards`).
- **Speichern:** Stapel (`LearnStack`) und Lernstand (`LearnProgress`) werden wie Spielgruppen offline-first
  gespeichert und synchronisiert. Der Lernstand hat pro Stapel und Person eine feste ID (`progressId`), damit alle
  Geräte denselben Datensatz bearbeiten.
- **Kartenkasten:** Lernkartei mit 5 Fächern. Gewusst → ein Fach weiter (fällig nach 0, 1, 3, 7, 14 Tagen; im
  letzten Fach nach 30 Tagen), nicht gewusst → Fach 1 und in derselben Runde noch einmal. Fällig sind zuerst die
  Karten aus den vorderen Fächern, neue zuletzt.
- **Erinnerung:** «Heute dran» im Tab «Lernen» zeigt fällige Karten (`DueRows` in `components/LearnDue.tsx`): pro
  Person und Stapel die Karten mit Lernstand, deren Fälligkeit erreicht ist. Ein Tipp führt über
  `/lernen/<stapel>/kasten?person=…` (`soloLearnPath`) direkt zur ersten Karte; das Symbol des Tabs trägt einen roten
  Badge mit allen fälligen Karten (`useDueTotal`).
- **Antworten eintippen:** `checkTypedAnswer` vergleicht ohne Gross-/Kleinschreibung, Leer- und Satzzeichen; ein
  fehlender Akzent oder Artikel und ein kleiner Tippfehler (Damerau-Levenshtein, ab 5 Zeichen 1, ab 10 Zeichen 2)
  gelten als «fast richtig» und zählen.
- **Duell:** Zwei Personen, geteilter Bildschirm (die obere Hälfte ist um 180° gedreht). Antworten reagieren auf
  `pointerdown` statt `click`, damit beide gleichzeitig tippen können. Ein falscher Tipp sperrt die Seite kurz und
  setzt die Karte im Kartenkasten dieser Person zurück in Fach 1; richtige Antworten im Duell verschieben nichts,
  weil die Auswahl aus vier leichter ist als freies Antworten.
- **Schätzrunde:** Karten, deren Antwort eine Zahl ist (`cardNumber`: «1291», «4478 m», «ca. 8,7 Mio.»), werden
  geheim geschätzt (`PassTurns`). `estimateVerdict` bewertet Jahre absolut, andere Zahlen relativ; weit daneben
  setzt die Karte bei dieser Person zurück in Fach 1. Eingabe und Hochzählen teilen sich Schätzrunde und
  Schätzmeister (`shared/estimate.tsx`).
- **Lückentext:** Karten der Art `cloze` haben genau eine Lücke `___` im Satz (`shared/learn.ts`, `normalizeGap` –
  auf dem Server für die KI-Antwort, im Client für Abtippen und Prüfansicht). Die Spielform zeigt die Sätze in
  Textreihenfolge auf Seiten zu höchstens 5 Lücken, mit Wortbank (Antworten plus bis zu zwei falsche Wörter) oder
  Eingabefeldern (`checkTypedAnswer`). Fehler gehen in Fach 1.
- **Teilen:** Auf der Stapel-Seite erzeugt «Link teilen» eine Freigabe (`POST /api/shares`) mit zufälliger ID
  (`/s/<id>`) und öffnet das Teilen-Menü des Handys (sonst wird der Link kopiert). Der Server speichert eine Kopie
  der Karten, ohne Lernstand und ohne Namen. Die Vorschau sehen alle mit dem Link (Titel, Fach, Anzahl, drei
  Beispielkarten, `X-Robots-Tag: noindex`); übernehmen können nur angemeldete Personen – als eigene Kopie. Wer noch
  kein Konto hat, registriert sich normal (mit Abo oder Einladungscode); danach wird der Stapel gleich übernommen. Wer
  teilt, sieht, wie oft übernommen wurde, kann die geteilte Version aktualisieren und die Freigabe beenden.

## Aufgaben (Prüfungsvorbereitung)

Der zweite Bereich im Tab «Lernen» (Konzept: [KONZEPT-AUFGABEN.md](KONZEPT-AUFGABEN.md)) – für Stoff, der sich
schlecht in Karten fassen lässt.

- **Thema:** Titel, Fach, Stufe, Prüfungsdatum und Lernziele («Du kannst …») mit Kernstoff (`LearnTopic`,
  synchronisiert wie die Stapel). Die Lernziele schreibt die KI aus Fotos (Lernziel-Blatt, Buchseiten) und/oder
  Stichworten (`POST /api/tasks/topic`, Prompt `topicPrompt` mit Lehrplan-21-Zyklus der Stufe, `levelHint`); man
  prüft sie in derselben Ansicht wie beim Bearbeiten (`TopicEditor`). Ohne KI lassen sie sich selbst schreiben.
- **Unterlagen:** Wissenstest, Übungsaufgaben oder Probeprüfung zu ausgewählten Lernzielen, 15/30/45 Minuten,
  drei Schwierigkeiten (`documentSize`, `documentPrompt`). `POST /api/tasks/documents` antwortet sofort mit
  `pending`; ein Hintergrundauftrag lässt die KI schreiben (`toTasks` bereinigt: Antwort einer Auswahlfrage muss
  unter den Optionen sein, sonst wird es eine Kurzantwort; Punkte, Zeilen, Lernziel-Nummern) und in einem zweiten
  Aufruf prüfen (`DOC_CHECK_PROMPT`, `applyChecks`: korrigierte Lösungen werden übernommen, sonst bleibt ein
  «Bitte prüfen»). Die App fragt alle 3 Sekunden nach (`usePollPending`); hängt eine Unterlage länger als
  5 Minuten, gilt sie als fehlgeschlagen. Nur fertige Unterlagen zählen ans Monatslimit (`TASK_MONTHLY_LIMIT`).
  Unterlagen liegen auf dem Server und als Kopie im Gerät (`phonegames-documents`), damit sie offline lesbar sind.
- **Bilder und Grafiken** ([`shared/figures.ts`](../shared/figures.ts), [`shared/diagrams/`](../shared/diagrams)):
  Die KI zeichnet nie – sie beschreibt nur, welches Bild zu einer Aufgabe gehört (`DocTask.figure`). Drei Arten:
  - **Schaubild oder Karte der Sammlung** (`DIAGRAMS`, nach Gebiet in `koerper.ts`, `natur.ts`, `erde.ts`,
    `technik.ts`, `karten.ts`): SVG mit Teilen, je mit Kennung, Namen, weiteren Schreibweisen, Erklärung und zwei
    Punkten für Zeiger und Nummer. Schaubilder sind von Hand gezeichnet; die Karten erzeugt
    [`scripts/make-maps.mts`](../scripts/make-maps.mts) aus den npm-Paketen «datamaps» (Kantone, MIT) und
    «world-atlas» (Natural Earth, gemeinfrei; ISC) – «swiss-maps» wird nicht verwendet, dessen Daten sind nicht
    kommerziell nutzbar; Lizenztexte in `shared/diagrams/KARTEN-LIZENZEN.md` – Formen nie
    von Hand, Nummern kleiner Gebiete im Skript von Hand gesetzt.
  - **Grafik aus Texten** (`TextFigure`: `timeline`, `chain`, `cycle`, `tree`, `table`): Die KI liefert die Einträge;
    einzelne können hinter Nummern versteckt sein (`hidden`).
  - **Grafik aus Zahlen**: Diagramme (`bar`, `line`, `pie`), `numberline`, `fraction` (Kreis, Balken,
    Hunderterfeld), `clock` – und in [`shared/mathFigures.ts`](../shared/mathFigures.ts) Geometrie und Rechnen:
    `shape` (zwölf Figuren mit Massen), `angle`, `solid` (Körper im Schrägbild), `grid` (Koordinatensystem), `wall`
    (Zahlenmauer), `dots`, `thermometer`, `ruler`, `money`. Die App rechnet mit: `wallBricks` füllt die Zahlenmauer
    aus der untersten Reihe (versteckt wird nur, was sich Stein für Stein ergibt, sonst die klassische Mauer),
    `mathFacts` liefert Umfang, Fläche, Volumen, fehlende Winkel, Steigung und Summen für die zweite Kontrolle.
    Gemeinsame Zeichenhilfen stehen in [`shared/figureKit.ts`](../shared/figureKit.ts).

  Der Server bietet an, was passt (`figureOffer` → `picturesFor`): Schaubilder nach Stichworten in Titel, Fach und
  gewählten Lernzielen (`diagramsFor`; ein Stichwort mit «=» zählt nur als ganzes Wort), Text-Grafiken und Diagramme
  für jedes Thema, die Bilder für Mathematik und Geometrie nach Stichworten (`graphicsFor`, `MATH_WORDS`). Dafür erweitert er Schema und Prompt
  (`docSchema`, `figurePrompt`) und prüft die Antwort mit `toFigure` (unbekannte Schaubilder oder Teile, unmögliche
  Zahlen → die Aufgabe fällt weg; ebenso Aufgaben, die von einem Bild reden, das sie nicht haben, oder zur gefragten
  Nummer etwas anderes nennen). Bei der Aufgabenart `label` («Beschriften» bzw. «Ergänzen») steht hinter jeder Nummer
  ein `FigureBlank` (`figureBlanks`): Die Aufgabenstellung schreibt immer die App (`labelPrompt`), Antwort, Punkte
  (einer pro Nummer) und Zeilen folgen aus dem Bild; bei Schaubildern kommt auch die Musterlösung aus der Sammlung.
  Eine Zahlenmauer ist immer eine solche Aufgabe, ihre Lösung rechnet die App.
  Die zweite Kontrolle bekommt `figureFacts`; die Antworten einer `label`-Aufgabe ändert sie nie; zweifelt sie an
  einer Grafik, die die KI gefüllt hat, fällt die Aufgabe weg. `figureSvg` zeichnet für Bildschirm (`components/TaskFigure.tsx`, mit `figureAlt`
  als Beschreibung, die die Antwort nicht verrät) und PDF dasselbe SVG. Bilder gibt es nur, wenn die App
  `figures: true` mitschickt – ältere App-Versionen im Gerät bekommen keine Aufgaben, die sie nicht zeigen können.
  Die Seiten von «Aufgaben» samt Sammlung lädt die App erst beim ersten Öffnen (eigenes Paket, `lazy` in `App.tsx`).
- **PDF:** im Browser mit pdfmake (`lib/taskPdf.ts`, erst bei Bedarf geladen, Schrift Roboto aus dem
  virtuellen Dateisystem – kein `eval`, läuft unter der CSP). Kopf mit Name/Datum/Punkten (Probeprüfung mit Note),
  Linien bzw. 5-mm-Häuschen in Mathematik, Bilder als SVG, nummerierte Linien zum Beschriften, Musterlösung auf
  neuer Seite, Notenskala (Note = Punkte ÷ Total × 5 + 1, auf Halbe gerundet). Auf dem Handy über das Teilen-Menü,
  sonst als Download.
- **Lösen in der App** (`pages/TaskSolvePages.tsx`): eine Aufgabe pro Seite; Auswahl und «richtig/falsch» per
  Tipp, Kurzantworten getippt und tolerant geprüft (`autoScore` → `checkTypedAnswer`), beim Beschriften ein Feld
  pro Nummer (gespeichert als eine Zeile pro Nummer, `labelChecks` wertet jede Nummer einzeln – in einer Übersicht
  ohne Reihenfolge, Zahlen unabhängig von der Schreibweise der Tausender; breite Bilder bleiben beim Tippen
  sichtbar), ausführliche Aufgaben mit
  Textfeld und **Notizblatt** (`components/Notepad.tsx`: Finger oder Stift, Druckstärke beim Stift, die Hand auf dem
  Bildschirm zeichnet nicht, sobald ein Stift erkannt wurde; Radierer entfernt ganze Striche; in Mathematik
  Häuschen). Antworten bleiben beim Verlassen erhalten (`phonegames-solve`). Nach dem Abgeben zeigt die App die
  Lösungen; die Punkte der ausführlichen Aufgaben gibt man sich mit der Musterlösung selbst.
- **Ergebnisse:** `DocAttempt` (`app` oder `paper`, wer, Punkte pro Aufgabe). Auf Papier gelöste Unterlagen
  bekommen ihre Punkte über «Ergebnis vom Papier eintragen». Ohne Internet wartet ein Ergebnis im Gerät und wird
  später gesendet (`flushAttempts`). Pro Lernziel zählt das letzte Ergebnis jeder Unterlage (`goalStatus`):
  ab 80 % «sitzt», ab 50 % «fast», sonst «üben». «Gezielt üben» öffnet eine neue Unterlage mit diesen Lernzielen.
- **Lernkarten daraus machen:** `POST /api/tasks/cards` schreibt Karten zum Kernstoff (zweiter Prüfaufruf wie bei
  erfundenen Karten); sie landen in der Prüfansicht von «Neuer Stapel».
- **Heute dran:** Prüfungen der nächsten 7 Tage stehen oben in «Heute dran» (`upcomingExams`).

## Allein spielen und Belohnungen

- **Bereich:** Der Tab «Spiele» hat oben «Zusammen | Allein | Arena» (`PlayAreaSwitch`, `settings.playArea`; der
  Tab öffnet den zuletzt benutzten Bereich); `/allein`
  zeigt die Spiele aus [`client/src/solo/registry.ts`](../client/src/solo/registry.ts), `/allein/:id` Start,
  Spiel und Ergebnis (`pages/SoloPages.tsx`). Die Spiele laufen im gemeinsamen Spielrahmen (`GameShell`) und
  bekommen `level` (1 = 6–9, 2 = 8–12 Jahre), die Person und – im Rennen – das Auto; sie melden Punkte, Sterne und
  eine Zusammenfassung zurück. Die Regeln (Memo-Punkte, Muster-Rätsel, Sortier-Sets, Tempo) stehen getestet in
  `solo/logic.ts`; das Rennen zeichnet auf ein Canvas.
- **Entdecken** (`pages/DiscoverPage.tsx`) führt alle drei Kataloge zusammen: `GAMES` (18), `SOLO_GAMES` (7) und
  `ARENA_GAMES` (8) als Einträge einer Liste – blendet die Familie die Arena aus, fehlen ihre Spiele (25). Ohne Filter
  stehen «⭐ Tagestipp» (ein Spiel für die Runde, für alle am selben Tag gleich) und drei Abschnitte «Zusammen spielen»,
  «Allein spielen», «Arena» mit Anzahl; mit Suche oder Filter eine gemeinsame Liste «N Spiele gefunden» (Spiele für die
  Runde zuerst, dann «Allein», Arena, «Demnächst»). Nur Spiele für die Runde lassen sich zu «Meine Spiele»
  hinzufügen; die anderen sind Zeilen mit Bild (`PlayRow`), die ihre Seite öffnen und den Weg zurück im
  Navigationszustand mitgeben (`state.from`, `useBackTo` – «Zurück» führt dann wieder zu Entdecken). Die Suche
  durchsucht auch, was ein Spiel übt (`skills`); für die Kategorien tragen die Spiele von «Allein» die Etiketten
  «Allein» und «Kinder», die der Arena «Allein» und «Arena». Die Grösse «1» zeigt «Allein» und Arena sowie Spiele
  für die Runde mit `minPlayers: 1` (Werkzeuge mit `noGroup` nicht).
- **Frosch-Konzert** ist ein Merkspiel mit Tonfolgen in 3D (`needs3d`): Leuchtfrösche singen eine Melodie vor, man
  tippt sie nach. Die Regeln stehen in `solo/logic.ts` (`growMelody`: ein Ton mehr pro Runde, nie dreimal derselbe
  Frosch hintereinander; `concertBeat`: das Tempo; Punkte und Sterne nach der längsten Melodie; drei Herzen). Die
  sechs Stimmen bilden eine pentatonische Tonleiter, tiefe Stimmen sind grosse Frösche; jede Folge klingt freundlich.
  Der Teich ([`solo/frosch/`](../client/src/solo/frosch/)) ist von oben gesehen: Ein eigener Shader zeichnet das
  Wasser mit gespiegelten Sternen und Mond, bis zu acht Wellenringen (wo ein Frosch singt, ins Wasser springt oder
  ein Finger das Wasser berührt) und Farbschleiern, die mit der Länge der Melodie zunehmen – dazu Glühwürmchen.
  Über jedem Frosch liegt ein unsichtbarer Knopf (Position aus der Projektion der Kamera, neu berechnet, wenn sich
  das Seitenverhältnis ändert): Tippen, Tab und Enter oder die Ziffern 1–6 spielen den Frosch; er trägt `data-lit`,
  solange der Frosch singt – daran hört der Browser-Test die Melodie ab. Im Hochformat sitzen die Frösche zu zweit
  nebeneinander, im Querformat in zwei Reihen; die Kamera sucht den nächsten Standort, von dem alle unter die
  Schrift passen. Der Ablauf läuft nach der Uhr, nicht nach Bildern, damit die Melodie auf einem langsamen Gerät
  nicht schleppt.
- **Polar-Curling** ist ein Einzelspiel in 3D (`needs3d` in der Registry; ohne 3D-Grafik startet es nicht).
  Regeln und Physik stehen ohne three.js in [`solo/curling.ts`](../client/src/solo/curling.ts): die Bahn in Metern,
  feste Schritte von 1/120 s (`step`), Reibung, der Dreh (die Bahn biegt umso stärker, je langsamer der Stein ist),
  Wischen (weniger Reibung, weniger Kurve), Stösse zwischen Steinen, Seitenlinie, hintere Linie und Hog-Linie, die
  Wertung eines Ends (`scoreEnd`) und die Punkte fürs Spiel. Die Pinguine spielen damit selbst: `chooseShot` probiert
  rund 150 bis 330 Würfe im Kopf durch (`simulate`), nimmt den besten und lässt dann die Flosse zittern (`PENGUINS`:
  wie oft sie gar nicht hinschauen, wie stark Ziel und Kraft streuen) – Tests spielen ganze Partien.
  Der Bildschirm ([`solo/curling/`](../client/src/solo/curling/)) zeichnet mit der Engine der Arena: Zielen wie mit
  einer Schleuder (zurückziehen = Kraft, seitlich = Richtung), eine gepunktete Linie zeigt den Weg, ein Ring, wo der
  Stein von selbst liegen bleibt, und ein Band, wie weit Wischen ihn trägt – dasselbe auf einer kleinen Karte des
  Hauses von oben (SVG, pro Bild direkt nachgeführt, ohne React). Gewischt wird durch Reiben: Der Weg des Fingers
  pro Sekunde ergibt die Stärke. Mit Tasten: Pfeile zielen, Leertaste wirft und wischt, D wechselt die Kurve. Das
  Eis spiegelt die Steine ohne zweiten Zeichendurchgang: Unter der halb durchsichtigen Bahn liegt in einer dunklen
  Wanne eine auf den Kopf gestellte Kopie jedes Steins. Pinguine, Bäume, Berge und Schneehaufen sind zu wenigen
  Zeichenaufrufen zusammengefasst (ein Netz pro Pinguin mit Farben an den Punkten, sonst `InstancedMesh`). Die Engine
  gibt höchstens 0.05 s pro Bild weiter; das Spiel nimmt selbst bis 0.1 s, damit es auf einem langsamen Handy nicht
  in Zeitlupe läuft. Ohne Effekte (Einstellung «Schnell», schwache Geräte) sind die Schatten gröber, das Eis
  schlichter und es fällt weniger Schnee.
- **Münzen** (`shared/coins.ts`): Eine Brieftasche pro Person (`CoinWallet`, Id aus dem Namen wie der Lernstand)
  zählt verdiente und ausgegebene Münzen **pro Gerät** (`earned[device]`, `spent[device]`). Beim Zusammenführen
  gilt pro Gerät der grössere Zähler, Verlauf, Gekauftes und Rekorde werden vereinigt (`mergeWallet`) – zwei Handys,
  die gleichzeitig Münzen gutschreiben, verlieren nichts, und nichts lässt sich durch alte Daten überschreiben.
  Server und App verwenden dieselbe Funktion; der Server bereinigt die Werte (`cleanWallet`). Die Geräte-Id liegt im
  `localStorage` (`deviceId`).
- **Verdienen:** Nach einer Runde im Kartenkasten (ohne Übungsrunden) und im Lückentext gibt es pro gewusste Karte
  bzw. Lücke `perCard` Münzen, für Ergebnisse in «Aufgaben» (in der App oder vom Papier) `perPoint` pro Punkt
  (`CoinGain`, `earnCoins`) – höchstens `dailyMax` pro Person und Tag (Geschenke zählen nicht). Nur solange die
  Münzen an sind.
- **Ausgeben:** Eine Runde kostet `pricePerRound` (`spendCoins`), Autos im Rennen 30/60/120 (`unlock`). Mit
  Münzen aus ist alles frei.
- **Einstellungen** (`RewardSettings`, letzte Änderung gewinnt) gelten auf allen Geräten. «Belohnungen» gehört zu den
  geschützten Einstellungen; der frühere Code der Belohnungen ist heute deren PIN (dieselben Felder `codeHash` und
  `codeSalt`) – siehe nächster Abschnitt. Eine Person der Familie kann eine eigene Tagesgrenze haben
  (`FamilyMember.dailyMax`, sonst gilt `dailyMax` der Belohnungen).

## Familie und geschützte Einstellungen

- **Familie** (`FamilyMember` in [`shared/types.ts`](../shared/types.ts), `store/data.ts`): Personen mit Name, Bild
  (Emoji) und Farbe, erfasst unter «Konto» (Seitentitel «Einstellungen»; der Tab behält den kurzen Namen, weil
  «Einstellungen» auf einem schmalen Handy keinen Platz hat). Synchronisiert wie die Gruppen (neuere Version gewinnt,
  Grabstein beim Entfernen). Am **Namen** hängen Kartenkasten, Brieftasche, Rekorde und Ergebnisse – wie überall in
  der App ist derselbe Name dieselbe Person. Darum lässt sich der Name nicht ändern; wer aus der Familie entfernt wird,
  behält seine Daten und bekommt sie zurück, wenn der Name wieder dazukommt. Schon bekannte Namen (Konto, wer lernt,
  wer Münzen hat) werden beim Erfassen vorgeschlagen (`suggestMembers` in [`lib/family.ts`](../client/src/lib/family.ts)).
- **Bei den Spielen – als Gruppe:** «Familie» ist eine Gruppe, die nicht gespeichert wird (`FAMILY_GROUP_ID`,
  `familyGroup`): Sie besteht immer aus den Personen der Familie und steht in der Gruppenwahl zuvorderst
  (`usePlayGroups`, `useGroup`). Statt des Spieler-Editors zeigt sie die Personen als Chips; ein Tipp lässt jemanden
  aussetzen (`settings.familyAway`, pro Gerät). Fehlen Personen für ein Spiel, legt der grosse Knopf eine Gruppe
  «Familie & Gäste» an, die mit den Mitspielenden der Familie beginnt.
- **Einzeln:** In jeder anderen Gruppe bietet der Spieler-Editor die Personen der Familie an, die noch fehlen – ein
  Tipp fügt eine hinzu, «Alle» alle (`FamilyAdd` in `components/FamilyRoster.tsx`); sie kommen mit ihrer Farbe.
  «Wer lernt?» und «Wer spielt?» (Allein, Arena, Aufgaben) bieten die Familie ebenfalls an (`collectLearners`); mit
  einer Familie wird die Person, der das Konto gehört, nur noch angeboten, wenn sie dazugehört. Das Bild einer
  Person erscheint überall, wo ihr Name als Avatar steht (`familyAvatar` in `Avatar`).
- **Aktivität:** Was eine Person an einem Tag gemacht hat, zählt ihre Brieftasche pro Gerät
  (`CoinWallet.activity[Tag][Gerät]`, `addActivity`/`activityOn` in [`shared/coins.ts`](../shared/coins.ts)): gelernte
  und gewusste Karten (Kartenkasten pro Antwort, Lückentext pro Lücke), gelöste Unterlagen mit Punkten, Runden in
  «Allein» und Arena, gemeinsame Spiele (ein Spielbildschirm, der mindestens eine Minute offen war). Zusammengeführt
  wird wie bei den Münzen pro Gerät mit dem grösseren Zähler; behalten werden 42 Tage. Die Zähler laufen auch, wenn
  die Münzen aus sind.
- **Seite pro Person** (`/familie/:id`, `pages/FamilyPages.tsx`, Logik getestet in
  [`lib/insights.ts`](../client/src/lib/insights.ts)): vier Kennzahlen der letzten 7 Tage, «Karten pro Tag» der
  letzten 14 Tage (eine Säule pro Tag, ein Punkt für anderes; ein Tipp zeigt den Tag in Worten, «Tag für Tag» die
  Liste), Lernfortschritt pro Stapel (Fächer, «sitzen» = Fach 4 und 5, fällig, zuletzt gelernt), Ergebnisse von Tests
  und Aufgaben (die Unterlagen der Themen werden dafür nachgeladen), Abzeichen (`badges`), Rekorde, gemeinsame Spiele
  und die Münzen: Stand, heute verdient, geben oder abziehen (auch ein freier Betrag), eigene Tagesgrenze, Verlauf.
- **Schutz** ([`lib/lock.ts`](../client/src/lib/lock.ts), `components/SettingsLock.tsx`): `/konto`, `/belohnungen`
  und `/familie/…` liegen in `<Protected>`. Geöffnet wird in dieser Reihenfolge: **Passkey**, wenn das Konto einen
  hat und der Browser Passkeys kann – der Dialog erscheint beim Betreten von selbst –, sonst **PIN** (4–8 Ziffern, als
  Hash mit Salz in `RewardSettings`, auf dem Gerät geprüft, also auch offline; nach fünf falschen Versuchen wächst
  die Wartezeit von 30 Sekunden bis 15 Minuten), sonst das **Passwort des Kontos** (`/api/account/check-password`,
  braucht Internet); die anderen Wege stehen als Links darunter. Offen bleiben die Einstellungen 10 Minuten (jede
  Seite und jeder Tipp darin verlängert), sie schliessen nach einer Minute im Hintergrund, mit «Jetzt sperren», beim
  Abmelden und wenn die App geschlossen wird (`sessionStorage`: neu laden sperrt nicht). Nach dem Anmelden sind sie
  offen – wer sich eben angemeldet hat, hat Passwort oder Passkey gezeigt.
- **Passkey bestätigen:** Der Server prüft wie beim Anmelden, aber für das angemeldete Konto
  (`/api/passkeys/confirm/*`, eigene Challenge pro Konto, nur dessen Passkeys). Die Optionen werden schon beim
  Antippen des Tabs geladen, damit Safari den Dialog noch als Teil des Tipps gelten lässt. Ohne Internet fragt die
  App den Passkey nur auf dem Gerät ab (`confirmOnDevice`): Das Gerät antwortet erst nach Face ID, Fingerabdruck oder
  Gerätecode und nennt das Konto, zu dem der Passkey gehört – für eine Kindersicherung genügt das; Anmelden geht immer
  über den Server.
- **Grenze:** Die Sperre hält Kinder am Gerät von den Einstellungen fern. Sie ist keine zweite Anmeldung: Die Sitzung
  des Geräts bleibt gültig, der Server verlangt für Sync und Konto weiterhin nur das Sitzungs-Cookie. Ein Passkey
  lässt sich auch mit dem Code des Geräts bestätigen – kennt ein Kind diesen, schützt ein PIN besser.

## Arena (3D-Spiele ab 13) und Familien-Rangliste

- **Bereich:** «Arena» ist der dritte Teil von «Zusammen | Allein | Arena» (`/arena`, `/arena/:id`,
  `pages/ArenaPages.tsx`). Eltern blenden sie unter «Belohnungen» aus (`RewardSettings.arena`, gilt auf allen
  Geräten des Kontos und hinter dem Code); dann leitet `/arena` auf «Allein» um, und auch «Entdecken» zeigt sie nicht.
- **3D:** three.js (Version fest in `package.json`) liegt in einem eigenen Teil des Bundles, den nur die Spiele
  laden; die Seiten fragen die 3D-Fähigkeit über `arena/support.ts` ab, ohne three.js zu laden.
  `useArenaScene` (`arena/engine.ts`) erstellt Renderer, Szene und Kamera, folgt der Grösse, senkt die
  Auflösung, wenn Bilder länger als 26 ms brauchen (und hebt sie wieder), und gibt beim Verlassen Geometrien,
  Materialien und den WebGL-Kontext frei. Gesteuert wird mit dem Finger (Ziehen ab der Berührung), Pfeiltasten oder
  durch Neigen (`useSteer`, relativ zur Haltung beim Start; iOS fragt einmal um Erlaubnis).
- **Grafik:** Mit Effekten zeichnet die Engine in hohem Dynamikumfang und bearbeitet das Bild nach
  (`EffectComposer`): Helles leuchtet (Bloom – nur was heller ist als weisses Papier im vollen Licht, also
  Lampen, Funken, Neon), eigener Ausgabe-Pass mit Vignette, ACES-Abbildung und sRGB, danach Kantenglättung
  (FXAA). Ein Spiel beschreibt seinen Look in `ArenaScene.fx` und darf ihn laufend ändern (die Beat-Bahn leuchtet
  stärker, je länger die Serie). Reicht die Leistung auch mit der kleinsten Auflösung nicht, schaltet die Engine
  die Effekte für den Rest des Spiels ab; ohne Grafikchip (Testbrowser) sind sie von Anfang an aus. Die
  Einstellung «Grafik» in der Arena (`gameSettings.arena.grafik`: `auto`, `schoen`, `schnell`) erzwingt oder
  verhindert sie; «Schnell» zeichnet zudem weniger Pixel. Ein einzelner ungültiger Pixel (nicht darstellbare
  Zahl, etwa von einer auf Höhe 0 gestauchten Fläche) würde vom Bloom über das ganze Bild verschmiert – der
  Helligkeitsfilter lässt solche Werte deshalb aus.
- **Effekt-Baukasten** (`arena/fx.ts`, getestet soweit ohne Grafik möglich): `Sky` (Verlauf, Sonne mit Hof,
  ziehende Wolken, funkelnde Sterne, Polarlicht) und `environmentFrom` (das Licht dieses Himmels als Spiegelung
  auf allen Standard-Materialien), `Nebula` (Gaswolken und Sterne auf einer fernen Ebene – verschiebt sich gegen
  die Szene), `Water` (Wellen mit Sonnenglitzern oder Lava mit glühenden Rissen), `Particles` (ein Ring-Puffer
  weicher Punkte: Funken, Staub, Glut), `Trail` (leuchtendes Band, das der Kamera zugewandt bleibt), `Confetti`
  (Papierschnipsel im Bild der Kamera), `Shake`. Alle Shader schreiben Szenenlicht und überlassen die Abbildung
  auf den Bildschirm three.js – so sehen sie mit und ohne Nachbearbeitung gleich aus. Farben für Flächen werden
  als Bildschirmfarben angegeben (`setHSL(…, SRGBColorSpace)`); als Lichtmenge gelesen wirken sie viel blasser.
  Viele dünne Leuchtlinien (Kachelkanten) bleiben knapp unter der Bloom-Schwelle und tragen ihren Schein in der
  Textur – sonst summieren sie sich zu einem Schleier.
- **Spiele:** Die Regeln stehen getestet ausserhalb der 3D-Szenen – Pisten (`makeCourse`, kein Hindernis in einem
  Tor), Kugelbahn-Level (`kugelLevel`, `solvable` prüft per Breitensuche mit Schalterzustand), Songs der Beat-Bahn
  (`makeSong`, `judge`: ±60 ms «Perfekt», ±130 ms «Gut»), Aufgaben des Raumdenkers (`project`, die 24 Drehungen,
  `sameShape`; Spiegelbilder nur aus chiralen Formen), Drohnen-Parcours (`drone.ts`: Tore auf festen Bahnen, Flugmodell
  «Einfach»/«Profi»), Golfinsel (`golf.ts`: Löcher als Zeichenraster, `playable` prüft jedes Loch), Orbit (`orbit.ts`:
  Schwerkraft-Schritt, den Spiel und Vorschau gleich rechnen; `solve` sucht für jedes erzeugte Level einen Abschuss)
  und Kettenreaktion (`chain.ts`: 2D-Physik mit Kugeln, Rampen, Federn, Brettern, Dominosteinen, Schaltern und Toren
  in festen 1/240-s-Schritten; jedes Level trägt eine Lösung, die der Test nachspielt – ohne Teile muss es scheitern,
  mit der Lösung ins Ziel mit beiden Sternen). Die Beat-Bahn plant Töne über `AudioContext.currentTime` voraus und
  rechnet Bild und Tippen auf dieselbe Uhr (inkl. Ausgabelatenz). Die Geister von Pistenjagd und Drohne liegen nur
  im Gerät (`localStorage`). In Kettenreaktion liegt über dem 3D-Bild ein Raster aus Knöpfen, das jedes Bild an die
  Projektion des Spielfelds angepasst wird – so lässt es sich auch mit Tastatur und Screenreader bauen.
- **Skins** kosten Münzen, solange «Belohnungen» an ist (`unlock`, z. B. `kugel:lava`); sonst sind alle frei.
- **Familien-Rangliste** (`lib/ranking.ts`, `components/FamilyRanking.tsx`): Rekorde stehen in den Brieftaschen
  (`CoinWallet.best`), die Rangliste zeigt für einen Schlüssel (z. B. `memo:2`, `piste:1`, `kugel:level`) alle
  Personen des Kontos, Gleichstände teilen den Platz. Sie steht auf Start- und Ergebnisseite aller Einzelspiele
  («Allein» pro Altersstufe, «Arena» pro Piste, Stil, Strecke bzw. Insel; Kugelbahn, Orbit, Kettenreaktion: Level
  geschafft, dazu die Punkte pro Level).
- **Gemeinschaftsspiele** mit Wertung (`scored` in der Spieldefinition) melden ihre Punkte pro Person mit
  `useReportScores` (`games/shared/results.ts`); in Teamspielen bekommt die Person die Punkte, die ihr Team holte,
  während sie erklärte oder darstellte, den Sieg das ganze Siegerteam; «Nachts im Dorf» zählt nur Siege. Beim
  Verlassen des Spiels (oder «Neues Spiel») kommen Punkte, Sieg und Partie in die Brieftasche jeder Person
  (`CoinWallet.tally`, wie die Münzen pro Gerät gezählt, `recordGame`). Der Startbildschirm zeigt die Rangliste:
  Punkte, Siege und Partien aller Personen des Kontos (`familyTotals`). Bombe, «Wer würde eher …?», «Ich hab noch
  nie …» und die Werkzeuge zählen nicht – dort gibt es keine Leistung zu werten.
