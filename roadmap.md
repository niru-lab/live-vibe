# Umsetzung
- [x] Vier bisherige Beta-Anmeldungen: jeweils eine Willkommens-Mail als gesendet bestätigt; alle vier Zeitstempel gesetzt.
- [x] Discover: Event-Pins mit auswählbaren Eventkarten verbinden und Suche im sichtbaren Kartenausschnitt ergänzen.
- [x] Eventkarten: Startzeit, ungefähre Entfernung vom Kartenzentrum und datenschutzkonformen Crew-Kontext ergänzen.
- [x] Feed, Discover und Events: passende Aktionen in Leeransichten anbieten.
- [x] Bereichslogik: vier Tests bestanden; App ohne Kompilierungsfehler; Karte und Such-Reset im angemeldeten Zustand geprüft.
- [ ] Pin↔Eventkarte und Crew-Anzeige mit echten Events prüfen — blockiert, weil keine sichtbaren zukünftigen Events vorhanden sind.
# Heatmap mit echten Signalen
- [x] Kreise wachsen mit Zusagen, Fotos vor Ort und Leuten in der Nähe (ab 3, nur live, anonym).
- [x] Einmalige Standort-Abfrage „Mitzählen" auf Discover; Datenschutzerklärung ergänzt.
# Release
- [x] Migration 0011 einspielen und Zeitplan sowie Funktion in der Datenbank prüfen.
- [x] Alle neun Edge Functions neu bereitstellen und den Abschluss prüfen.
# Feyrn for Business
- [x] Datenablage: Abos, Planwahl, Anzeigen mit Grenzen 0/3/10.
- [x] Bezahlung: Checkout, Abo-Verwaltung, Zahlungsbestätigung.
- [x] Website: Knopf oben rechts (nicht in der iPhone-App), Business-Seite, Planauswahl, Dashboard, Ads Manager.
- [x] Tests für Plan-Regeln; Ablauf im Browser prüfen.
- [x] Planende und Downgrade: überzählige Anzeigen automatisch pausieren und Regel testen.
- [x] Planwechsel: Upgrade sofort mit Preisdifferenz, Downgrade zur nächsten Verlängerung; Ablauf testen.
- [x] Venue Intelligence: geschützte Auswertung mit Planprüfung und anonymer 10-Personen-Regel.
- [x] Dashboard: Kennzahlen mit Vorzeitraum, Customer Journey und Zeitverlauf.
- [x] Dashboard: Aktivität, Publikum, Deals, Bewertungen, Events und Stammgäste.
- [x] Dashboard: Plan-Sperren und CSV-Export nur für zusammengefasste Pro-Daten.
- [x] Dashboard: 10 Regeltests, zurückgerollte Zugriffs-/Datenschutztests und Browserprüfung mit echten Leerzuständen sowie nur im Browser simulierten vollen Antworten.
- [x] Datenschutzerklärung bleibt unverändert — ausdrücklich vom Inhaber abgelehnt.
- [ ] Echte Zahlungen: wartet auf die Freischaltung im Zahlungs-Bereich durch den Inhaber.
- [x] Party Persona (nur Pro): Auswertung nach Alter oder Genre über alle Feyrn-Nutzer der Stadt, erst ab 10 Personen.
- [x] Live-Zahlen: Kachel „Heute Abend live", Aktualisierung jede Minute, Publikum nur einmal pro Nacht neu.
- [x] App zählt Aufrufe von Venue-Profil und Events unsichtbar mit (vom Inhaber erlaubt), nur mit Analyse-Einwilligung.
- [x] Regeltests, Zugriffstests und Browserprüfung für Persona und Live-Zahlen.
# Anzeigen im App-Feed (freigegeben 2026-12-17)
- [x] Datenablage: Reichweite, Musik, Getränke, Event je Anzeige; Punktesystem; Einblendungen, Klicks, „Nicht interessiert".
- [x] Ads Manager: Reichweite, Musik, Getränke und Event wählbar.
- [x] App-Feed: Anzeige nach je fünf Beiträgen, als „Anzeige" gekennzeichnet, mit „Nicht interessiert".
- [x] App: Interesse an Locations und Suchen mitzählen (nur mit Werbe-Einwilligung).
- [x] Dashboard (Pro): echte Einblendungen und Klicks je Anzeige.
- [x] Regeltests für das Punktesystem (zurückgerollt) und Browserprüfung; Feed-Anzeige nur mit simulierten Beiträgen und simulierter Anzeige geprüft.
- [ ] Echte Anzeige im Feed prüfen — wartet auf eine freigegebene Location mit aktiver Anzeige und mindestens fünf Beiträge im Feed.
- [ ] Zusatzbudget für mehr Reichweite — wartet auf die Preise des Inhabers.
# Zielgruppe im Ads Manager (freigegeben 2026-12-17)
- [x] Datenablage: Ort (eigene Stadt, gewählte Städte, Deutschlandweit), Altersgruppen, Musik, Getränke, Feier-Ort je Anzeige; Auswahl im Feed danach.
- [x] Ads Manager: Abschnitt „Zielgruppe" mit den festen Werten der Anmeldefragen.
- [x] Regeltests (zurückgerollt) und Browserprüfung im Ads Manager mit dem Pro-Testkonto.
