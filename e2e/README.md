# Browser-Tests

Die wichtigsten Abläufe der App, durchgespielt in Chromium auf einem Handy-Bildschirm (Pixel 7) mit
[Playwright](https://playwright.dev). Sie laufen in GitHub Actions vor jedem Deploy (Job «Browser-Tests» in
[`ci.yml`](../.github/workflows/ci.yml)).

| Datei | Inhalt |
| --- | --- |
| `app.spec.ts` | Registrierung mit Einladungscode, Anmelden/Abmelden, Tabs, feste Umschalter und Farbe pro Bereich, grosser Knopf führt zu fehlenden Mitspielenden, Scroll-Position (neue Seite oben, «Zurück» an die alte Stelle), Bewegung (Start-Bild, Phoni springt, Tabs mit Richtung, Kachel neigt sich, Farbflut beim Spielstart, Ruhe mit «Bewegung reduzieren»), «Entdecken» mit allen 31 Spielen (Abschnitte, Filter «1», Suche, «Zurück» von «Allein» und Arena), alle Spielseiten, Barrierefreiheit, 280 px |
| `spickzettel.spec.ts` | Tab «Lernen» (Einführung, Heute dran, Badge auf dem Tab), Stapelseite, allein ohne Gruppe, ein Tipp bis zur Karte, Antwortart pro Person, Abfragerichtung bei Wörtli, Personen entfernen und zurückholen (auch auf einem zweiten Gerät), Namenstafeln und Badges (auch 360 px), Ende der Runde mit Duell-Vorschlag, Lernserie, Stapelliste mit Suche |
| `spielformen.spec.ts` | «Wer spielt mit?», Duell, Blitzrunde, Schätzrunde (kleines Handy, 360 × 520 px), Lückentext |
| `stapel.spec.ts` | Fotos (Kamera/Galerie, genau übernehmen, neue Aufgaben erfinden), Teilen per Link, Löschen mit «Rückgängig» (Stapel, Karten, Gruppen, Personen) |
| `aufgaben.spec.ts` | Thema aus Stichworten oder selbst geschrieben, Lernziele prüfen und bearbeiten, Wissenstest mit und ohne Lösungen, PDF, in der App lösen, Ergebnis vom Papier, «Gezielt üben», Lernkarten aus dem Thema, Prüfung in «Heute dran» · Aufgaben mit Bildern: Schaubild beschriften (jedes Teil zählt einzeln), Grafik ablesen, Kreislauf ergänzen, PDF mit Bild · Mathe und Geometrie: Zahlenmauer lösen, Fläche und Winkel am Bild |
| `allein.spec.ts` | «Allein» im Tab «Spiele» (der Tab merkt sich den Bereich), Memo-Blitz mit Rekord, die vier anderen 2D-Spiele starten und beenden; «Belohnungen»: Münzen an, Einstellungen mit PIN schützen, im Kartenkasten verdienen, schenken, Runde und Auto bezahlen |
| `familie.spec.ts` | Gruppen beim Spielstart löschen (mit «Rückgängig», die Familie nicht) · Familie in den Einstellungen erfassen (bekannte Namen, kein Name doppelt), bei einem Spiel als Gruppe wählen (Person setzt aus, «Familie & Gäste») und einzeln oder alle zu einer anderen Gruppe hinzufügen; Seite einer Person (Kennzahlen, Karten pro Tag, Lernfortschritt, Münzen geben und abziehen, eigene Tagesgrenze, entfernen mit «Rückgängig»); Schutz der Einstellungen mit Passwort, PIN (falscher PIN, Wartezeit nach fünf Versuchen) und **Passkey** – dafür legt der Test im Browser einen virtuellen Authenticator an und öffnet die App auf `localhost` (Passkeys hängen an einer Domain), auch ohne Internet |
| `arena.spec.ts` | Einstellung «Grafik», Raumdenker mit Familien-Rangliste, Level in Kugelbahn, Orbit und Kettenreaktion, Pistenjagd und Beat-Bahn starten; Eltern blenden die Arena aus (auch in «Entdecken») |
| `curling.spec.ts` | «Polar-Curling» (3D): eine ganze Partie gegen die Pinguine – zielen durch Zurückziehen, «Wischen!» und Reiben, Tasten (Pfeile, Leertaste, D), Wertung, zweites End, Ergebnis mit Rangliste; für 8–12 mit Kurve, 320 × 568 px und Querformat. Der Test liest von der kleinen Karte des Hauses ab, wo der Stein liegen bleiben würde, und drückt bei den Pinguinen aufs Eis, damit sie sich beeilen |
| `frosch.spec.ts` | «Frosch-Konzert» (3D): Der Test hört wie ein Kind zu – er notiert, welche Frösche beim Vorsingen aufleuchten (`data-lit` auf den Knöpfen), und tippt sie nach. Die Melodie wächst, Ziffern und Tab/Enter spielen mit, ein falscher Frosch kostet ein Herz und die Melodie wird wiederholt, nach drei Fehlern das Ergebnis mit Rangliste; für 8–12 sechs Frösche, 320 × 568 px und Querformat (alle Knöpfe treffbar) |
| `plumps.spec.ts` | «Plumps!» (Stäbchen-Würfelspiel): ganze Partie mit dem Zahlenwürfel bis zur Rangliste, Farbwürfel, beide Würfel mit Wahl und Doppeltreffer, Weiterwürfeln, 320 × 568 px und Querformat mit acht Personen. Die Würfel bekommen ihre Augen aus `Math.random`, der Test gibt sie für einen Wurf vor |
| `rangliste.spec.ts` | Punkte pro Person in einem Gemeinschaftsspiel und die Rangliste der Familie auf seinem Startbildschirm |
| `rechtliches.spec.ts` | Impressum, AGB und Datenschutz ohne Konto; Zustimmung bei der Registrierung und für bestehende Konten – bzw. ohne Betreiberangaben keine Zustimmung (je nach `legalReady()` läuft der eine oder der andere Teil) |
| `abo.spec.ts` | Jahresabo: 7 Tage gratis testen, im Konto verwalten und kündigen, abgebrochene Zahlung, mit Einladungscode kostenlos |

- **Testserver** ([`server.ts`](server.ts)): die echte App mit Datenbank im Speicher, ohne Rate-Limits, mit einer
  Schein-KI, die immer dieselben Karten, Lernziele und Unterlagen liefert, und einer Stripe-Attrappe – Infomaniak und
  Stripe werden nie aufgerufen. Anders als vorerst in Produktion ist das Abo hier eingeschaltet; der Einladungscode
  `PARTY-2026` gibt kostenlose Konten. Playwright startet ihn selbst (Port 3100).
- **Service Worker** sind in den Tests ausgeschaltet; das Update-Verhalten der PWA ist hier nicht abgedeckt.
- **3D:** Der Testbrowser zeichnet ohne Grafikkarte; die Arena-Spiele, «Polar-Curling» und «Frosch-Konzert» laufen darum ohne Effekte
  und langsam (rund 10 bis 15 Bilder pro Sekunde), diese Tests haben entsprechend mehr Zeit. Die Tests der beiden 3D-Einzelspiele
  rechnen mit einem Bildpunkt pro CSS-Pixel, damit die Bilder schneller kommen.
- **Barrierefreiheit**: `expectAccessible()` prüft mit axe-core (WCAG 2.2 AA), nachdem die Einblend-Animationen
  fertig sind.

```bash
npm run test:e2e                                   # baut die App und startet alle Tests
npx playwright test --trace off                    # App schon gebaut
npx playwright test -g "Lückentext" --trace off    # nur ein Test
```

Bei einem Fehler in GitHub Actions liegt der Bericht (mit Trace des Wiederholungsversuchs) als Artefakt
«playwright-report» beim Lauf.
