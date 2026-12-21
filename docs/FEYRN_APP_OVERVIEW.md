# Feyrn – Gesamtüberblick für KI-Modelle

Stand: 2026-12-21. Dieses Dokument erklärt einem anderen KI-Modell (oder neuen Entwickler) die App **Feyrn** so, dass es ohne Vorwissen am Code arbeiten kann. Verbindliche technische Regeln stehen zusätzlich in `AGENTS.md` (Projektwurzel) und `src/pages/business/AGENTS.md`; offene Aufgaben in `roadmap.md`. Bei Widerspruch gilt der Code, dann `AGENTS.md`, dann dieses Dokument.

Zugangsdaten, Schlüssel und Passwörter stehen bewusst **nicht** in dieser Datei.

---

## 1. Was ist Feyrn?

Feyrn ist eine deutschsprachige **Nightlife-Social-App**: Gäste entdecken Events, Bars und Clubs auf einer Karte, sagen zu, posten Fotos vom Abend, aktivieren Deals und bewerten Locations. Locations (Venues) betreiben ein Profil, veröffentlichen Events und Deals und werten ihr Publikum aus.

Es gibt zwei Produkte in **einem** Code und **einer** Datenbank:

| Produkt | Zielgruppe | Wo | Status |
|---|---|---|---|
| **Feyrn-App** | Gäste (und Venues für Events/Deals/Scanner) | iOS/Android per Capacitor + Website `www.feyrn.de` | live |
| **Feyrn for Business (FFB)** | Venue-Inhaber | nur Website unter `/business/*` | **Under Construction** auf der veröffentlichten Seite, voll nutzbar nur in der Vorschau |

- UI-Sprache: Deutsch, Du-Form, lockerer Ton.
- Städte: Start in Stuttgart, Aalen, Frankfurt am Main; Tabelle `cities` enthält inzwischen 26 aktive Städte. Inhalte sind nach `city_id` gegliedert.
- App-ID: `de.feyrn.app`, URL-Schema `de.feyrn.app://`.

### Rollen

| Rolle (`app_role`) | Bedeutung |
|---|---|
| `guest` | normaler Nutzer |
| `venue_owner` | Location-Konto; besitzt Venues über `venue_members` |
| `admin` | Freigabe von Venues, Moderation von Meldungen |

Zusätzlich: `venue_staff` = Barpersonal, darf **nur** Deals scannen (keine Rolle, eigene Tabelle).

---

## 2. Technik

- **Frontend:** React 18, Vite, TypeScript, React Router 6 (SPA), Tailwind CSS 3, shadcn/ui (Radix), TanStack Query 5, framer-motion, react-hook-form + zod, Recharts.
- **Karte:** Mapbox GL JS (`react-map-gl`), Token nur aus `src/lib/mapbox.ts`.
- **Icons:** Phosphor Icons (global `thin`, 24 px); aktiver Tab = `fill`.
- **Native:** Capacitor 8 (iOS + Android): Push, Kamera, Geolocation, Browser, Speech Recognition. iOS nutzt UIScene (`SceneDelegate`).
- **Backend:** Lovable Cloud (Supabase-kompatibel): Postgres mit Row Level Security, Auth, Storage, Edge Functions (Deno), pg_cron + pg_net.
- **Zahlung:** Stripe über Lovable Payments, **nur** für Venue-Abos in FFB, aktuell nur Test-Zahlungen.
- **Tests:** `bun test` (Regeltests in `src/__tests__/integration/*.test.ts`), SQL-Rollback-Tests (`*.sql` im selben Ordner), Playwright (`playwright/`).
- **Paketmanager:** bun.

### Ordner

```text
src/
  App.tsx                 alle Routen + einmalig gemountete Brücken (Tour, Push, Auth)
  pages/                  eine Seite pro Datei; pages/business = FFB; pages/legal = Rechtstexte
  components/<bereich>/   auth, business, cards, create, discover, events, feed, maps,
                          messaging, moderation, notifications, offers, onboarding, profile,
                          push, reviews, venue, venue-onboarding, ui (shadcn) ...
  hooks/                  Datenzugriff je Fachbereich (useEvents, useFeedAds, useReviews ...)
  lib/                    reine Logik ohne React (Regeln, Gewichte, Routing-Entscheidungen)
  integrations/supabase/  generierter Client + Typen (NICHT bearbeiten)
  __tests__/integration/  Regeltests (.test.ts) und SQL-Tests (.sql)
supabase/functions/       Edge Functions; _shared = gemeinsamer Code
drizzle/migrations/       Kopie der Datenbank-Migrationen 0000–0026 (Nachschlagewerk)
ios/                      natives iOS-Projekt
docs/release, docs/security   Release- und Sicherheitsnotizen
```

---

## 3. Seiten und Routen (`src/App.tsx`)

**Öffentlich:** `/` und `/welcome` (Start), `/auth` (Passwort-Anmeldung), `/register`, `/verify` (Code), `/reset-password`, `/auth/callback`, `/native-auth` (OAuth-Brücke für die App), Rechtstexte `/impressum`, `/datenschutz`, `/agb`, `/community`, `/support`, `/konto-loeschen`.

**Nur angemeldet (`ProtectedRoute`):**

| Route | Inhalt |
|---|---|
| `/role` | Wahl Gast oder Venue |
| `/onboarding`, `/onboarding-venue` | Anmeldefragen Gast bzw. Venue-Einrichtung |
| `/feed` | Beiträge, Vorschläge, Anzeigen, Glocke (Mitteilungen) |
| `/discover` (`/map`) | Karte mit Events/Venues, Suche, Filter, Heat |
| `/events`, `/events/create`, `/events/:id` | Eventliste, Erstellen, Detail mit Zusage |
| `/venues/:id` | Venue-Profil |
| `/create`, `/create/carousel` | Beitrag erstellen |
| `/profile`, `/profile/:username` (`/u/:username`) | eigenes / fremdes Profil |
| `/messages` | Nachrichten (DM + Event-Logistik) |
| `/cards`, `/cards/received` | Feyrn Cards (Icebreaker) |
| `/deals` | privates Deal-Wallet |
| `/scan` | QR-Scanner für Personal |
| `/reviews` | offene Bewertungen |
| `/roomz`, `/roomz/create`, `/roomz/:id` | Communities |
| `/settings/privacy/blocked` | Blockierte Nutzer |

**Nur Rolle (`RoleRoute`):** `/admin/venues`, `/admin/reports` (admin); `/venue`, `/dashboard`, `/venue/dashboard` (venue_owner).

**Feyrn for Business:** `/business` (Landing), `/business/plans`, `/business/dashboard`, `/business/ads`, `/business/checkout/return` – alle unter `BusinessGate`.

**Navigation unten (5 Punkte):** Feed · Discover · „+" (Erstellen) · Events · Profil. Nachrichten erreicht man über den Profil-Kopf, Roomz über Discover.

**Einmalig in `App` gemountet (nie pro Seite):** `AuthUrlHandler`, `OnboardingGate`, `ReferralCapture`, `PushPrimer`, `PushBridge`, `NativeAuthBridge`, `LocationGate`, `AppTour`.

---

## 4. Anmeldung und Einstieg

- Konten: E-Mail + Passwort, E-Mail-Code, Google und Apple (wo Google angeboten wird, muss auch Apple angeboten werden – Apple-Richtlinie 4.8).
- Profile entstehen **nur** durch den Datenbank-Trigger `on_auth_user_created`; der Client legt nie Profile an.
- Rollen liegen in `user_roles` (Prüfung `has_role`). `profiles.role` ist nur ein Spiegel, gesetzt ausschließlich über `set_account_type`.
- Ziel nach Anmeldung (`src/lib/authDestination.ts`): keine Rolle → `/role`; Einrichtung offen → `/onboarding` bzw. `/onboarding-venue`; sonst Gast → `/feed`, Venue → `/events`. Ein gespeicherter Rücksprung nach `/business…` gilt nur für Venue-Konten – Gäste landen immer im Feed.
- Native App: Google/Apple laufen über die Website-Seite `/native-auth` im Safari-Sheet; Übergabe per `create_native_auth_handoff` / `claim_native_auth_handoff` (5 Minuten gültig, keine Geheimnisse in URLs).

### Die 13 Anmeldefragen (Gast, `OnboardingFlow.tsx`)

1. Alter (Geburtsdatum) · 2. Nutzername · 3. Musik (mehrere) · 4. Lieblings-Artist · 5. Freitagstyp · 6. Getränk · 7. Städte (mind. eine) · 8. Wie oft raus · 9. Lieblingstage (mehrere) · 10. Budget pro Abend · 11. Wo fühlst du dich wohl (Club, Bar, Café, Festival) · 12. Einwilligungen · 13. Freunde einladen (optional)

Die festen Auswahlwerte (Musik, Getränke, Venue-Typen) sind die **einzige** erlaubte Wertemenge für Anzeigen-Zielgruppen; Freitext der Gäste ist dort nicht wählbar.

Nach der Einrichtung: Standort-Frage (`LocationGate`, einmal) und App-Tour (`AppTour`; maßgeblich ist `profiles.app_tour_completed_at`).

### Einwilligungen (`user_consents`, je Art der neueste Eintrag zählt)

| Art | Wirkung |
|---|---|
| Standort (`privacy_settings.location_enabled`, Standard aus) | Präsenz auf der Karte, Vor-Ort-Beiträge; nur über `set_location_enabled` |
| `analytics` | Nutzer zählt in Venue-Auswertungen mit |
| `marketing` („News & Angebote") | Alter, Vorlieben und Suchen dürfen für Anzeigen genutzt werden |

---

## 5. Funktionen der Feyrn-App

### Feed
- Beiträge (`posts`, `post_media`), Likes, Kommentare, Folgen (`follows`).
- Typen: `normal` und `moment_x`. Moment-X- und Event-getaggte Beiträge verfallen nach 24 Stunden (`scheduled-cleanup`).
- Ranking im Client (`useFeedAlgorithm`): Aktualität bis 50, Likes ×2, Kommentare ×3, Autor-Beliebtheit bis 30, Follower +25, Ort +15, Moment X +20, Musik +5, dazu weicher Bonus für Stadt/Genre.
- Zustellung hybrid: Schreiben in `timeline_items` (Fanout-on-Write); ab 5000 Followern Fanout-on-Read.
- Anzeigen aus FFB erscheinen nach je fünf Beiträgen (siehe 6.4).
- Glocke oben im Feed = Mitteilungen (`notifications`), aktualisiert sich live.

### Discover (Karte)
- Mapbox-Karte mit Events und Venues, Stadt- und Kategorie-Filter (Bar, Club, Café – Restaurants zählen als Café), Zeitfilter, Suche im sichtbaren Ausschnitt.
- Suchleiste: Mikrofon = Sprachsuche, Kamera = Foto/Video aufnehmen und in `/create` weitermachen.
- **Heat** (Größe der Kreise/Heatmap) nur aus echten Signalen (`event_heat`, Gewichte in `src/lib/eventHeat.ts`): Zusage 1, Beitrag 1, vor Ort bestätigter Beitrag 3, Zugesagte in ≤ 100 m 3, Laufkundschaft in ≤ 50 m 1; live ×1,5, heute Abend ×1,2, vorbei ×0,4. „Leute in der Nähe" erst ab 3 Personen, anonym, läuft nach 30 Minuten ab. Nie die Schätzung des Veranstalters verwenden.

### Events
- Öffentliche Events mit Zusage („dabei"/„interessiert") und private Hauspartys mit Anfrage → Bestätigung durch den Host.
- **Adress-Schutz:** Bei Hauspartys ist die genaue Adresse verborgen, der Pin ist ca. 1,2 km versetzt; erst nach Bestätigung wird die Adresse geteilt.
- Einladungen nur an eigene Follower (`event_attendees.status = 'invited'`).
- Sichtbarkeit (Entwürfe, Mindestalter, Blockierungen) erzwingt die Lese-Regel der Tabelle `events`, nicht die Oberfläche.
- Teilnehmer nur über `event_visible_attendees` (freiwillig, höchstens 8) – keine vollständigen Gästelisten.

### Deals
- Venues veröffentlichen Angebote (`venue_offers`), optional mit Kontingent.
- Gast aktiviert über `claim_deal` (Zeitfenster, Alkohol nur 18+, einmal pro Person, nicht für die eigene Location) → `offer_activations` mit QR-Token und 6-stelligem Kurzcode.
- Wallet `/deals` ist privat und auf dem Gerät zwischengespeichert (QR auch offline).
- Einlösen nur per Scan (`redeem_deal`) durch Venue-Mitglieder oder `venue_staff`; jeder Versuch wird in `deal_scans` protokolliert.
- Die Location sieht nur Zahlen („1/50 aktiviert · 0 eingelöst"), nie Namen.

### Bewertungen
- Nur nach nachgewiesenem Besuch: eingelöster Deal, vor Ort bestätigter Beitrag oder Präsenz bei einem Event. Eine reine Zusage reicht nicht.
- Eine Einladung pro Gast/Venue/Nacht (Nacht = 06:00–06:00 Europe/Berlin), 7 Tage offen.
- Punkte für jede Bewertung gleich (+5, +3 für Text ab 30 Zeichen, +5 einmal pro abgeschlossener Nacht) – unabhängig von der Sternezahl.
- Öffentlich nur Durchschnitte ab 5 Bewertungen; Venues können nicht löschen, nur einmal antworten.
- Moderation über `reports`; drei Meldungen von Gästen blenden nur den Text aus, nie die Sterne.

### Nachrichten
- Ein Postfach für Direktnachrichten und Event-Logistik.
- Anfrage-Modell: erste Nachricht ist eine Anfrage, weitere erst nach Annahme (`dm_allowed`).

### Feyrn Cards
- Jeder Nutzer bekommt einmalig 20 feste Icebreaker-Karten (10 normal, 6 deep, 4 flirty; flirty nur 18+).
- Versand 1–5 Karten pro Sendung, höchstens 20 pro Stunde und 50 pro Tag; Antworten immer privat.

### Roomz
- Communities mit eigenem Feed und wiederkehrenden Events; Rollen Hoster, Contributor, Member; Inhalte nur für Mitglieder.

### Social Cloud (Punkte)
- 9 Stufen, Punkte in `profiles.social_cloud_points`, nachvollziehbar in `point_ledger`.
- Beispiele: erste Zusage 10, Event-Beitrag 25, Venue-Beitrag 15, Venue folgen 5, Kommentar 5, erfolgreiche Einladung 20. Der Server ist maßgeblich.
- Punkte und Abzeichen sind standardmäßig privat.

### Mitteilungen und Push
- Push-Erlaubnis nur nach ausdrücklicher Frage (nach erster Zusage oder beim Antippen einer Profil-Glocke).
- Jeder Versand läuft über `_shared/push.ts` (`sendPush`: Einstellungen, Obergrenzen, Duplikate).
- iOS direkt über Apple (APNs), Android über FCM. FCM ist noch nicht eingerichtet → Android-Push pausiert.
- Profil-Glocke (`profile_subscriptions`): neue Beiträge/Deals eines abonnierten Kontos.

### Privatsphäre und Sicherheit
- Profil öffentlich/privat, Nachrichten von allen/Followern/niemandem, Blockieren (`blocks`), Melden (`reports`).
- Konto löschen ist dauerhaft (`delete-account`, `purge_user_data`). Eine Konto-Deaktivierung existiert im Code derzeit **nicht**.

---

## 6. Feyrn for Business (FFB)

Nur Website, nie aus der nativen App verlinken (Apple 3.1.3). Jede Business-Seite hat einen sichtbaren Button „Zur Feyrn-App".

### 6.1 Startsperre
`BusinessGate` in `App.tsx` zeigt auf veröffentlichten Adressen `BusinessUnderConstruction`; offen ist der Bereich nur auf Vorschau-Adressen und localhost (`src/lib/businessLaunch.ts`). Erst öffnen, wenn der Inhaber es sagt. Die Sperre steuert nur die Anzeige, keine Berechtigung.

### 6.2 Pläne (`src/lib/businessPlans.ts`)

| Plan | Preis/Monat | Anzeigen gleichzeitig | Dashboard |
|---|---|---|---|
| Kostenlos | 0 € | 0 (nur Entwürfe) | 7 Tage, Kennzahlen, Gesamtbewertung |
| Prime | 99 € | 3 | 90 Tage, Trends, Aktivität, Deals, Events, Basis-Publikum |
| Pro | 159 € | 10 | 12 Monate, volles Publikum, Städtevergleich, Stammgäste, Anzeigen-Auswertung, CSV-Export, Party Persona |

- Plan kommt aus `subscriptions` (geschrieben nur von `payments-webhook`) über `venue_business_plan`.
- Upgrade sofort mit Preisdifferenz, Downgrade zur nächsten Verlängerung (`change-business-plan`).
- Sinkt das Limit, pausieren automatisch die neuesten Anzeigen über dem Limit; sie bleiben erhalten.
- Grenzen stehen im Server (`enforce_venue_ad_limit`) **und** in `businessPlans.ts` – immer beide ändern.

### 6.3 Dashboard (`/business/dashboard`)
- Reiter: Überblick · Publikum · Deals · Events · Bewertungen & Anzeigen (URL-Parameter `bereich`).
- Liest nur fertige, serverseitig geprüfte Summen (`venue_business_dashboard`, `venue_business_audience`); nie Daten einzelner Gäste im Browser.
- **Datenschutz-Regeln:** nur Erwachsene mit `analytics`-Einwilligung, Gruppen erst ab 10 Personen, kleine Kategorien werden zu „Sonstige", immer nur ein Merkmal auf einmal.
- **Heute Abend live** (`venue_business_live`): Zusagen für heute, eingelöste Deals, Gäste vor Ort (ab 3). Aktualisiert sich bei offenem Dashboard jede Minute; kein Hintergrundlauf. Die Publikums-Zusammensetzung ändert sich nur einmal pro Nacht (Stichtag 06:00).
- **Party Persona** (nur Pro, `venue_business_persona`): Alter/Altersspanne wählen → beliebte Genres, Getränke, Ausgeh-Tage, Budget; oder Genre wählen → Altersgruppen. Basis: alle berechtigten Feyrn-Nutzer der Stadt. Einzige erlaubte Kreuzung zweier Merkmale; liefert nur auf 5 % gerundete Anteile und auf 10 abgerundete Gruppengrößen, nie exakte Zahlen.

### 6.4 Ads Manager und Anzeigen im Feed
- Anzeigen (`venue_ads`) werden nur in FFB erstellt; sie erscheinen im Gast-Feed als „Anzeige" mit „Nicht interessiert".
- Nur freigegebene Locations (`approved`) mit bezahltem Plan werben.

**Zielgruppe je Anzeige:**

| Feld | Werte | Wirkung |
|---|---|---|
| Ort | Meine Stadt / ausgewählte Städte (bis 10) / Deutschlandweit | feste Grenze |
| Alter | 18–21, 22–26, 27–30, 31–35, 36–45, 46+ | feste Grenze |
| Musik, Getränke (je bis 5) | feste Werte der Anmeldefragen | eine passende Angabe genügt |
| Feiert gerne in | Club, Bar, Café, Festival oder „Gemischt" | eine passende Angabe genügt |

Leere Felder schließen niemanden aus. Alter und Vorlieben werden nur bei Gästen mit `marketing`-Einwilligung ausgewertet; ohne diese sehen Gäste nur Anzeigen aus der eigenen Stadt.

**Punktesystem (0–100, Anzeige ab 40 Punkten; Server: `feed_ads` → `ad_candidates`):**

| Signal | Punkte |
|---|---|
| Interesse an genau dieser Location (geöffnet/gesucht an 1/2/3+ Tagen = 8/15/20) | 20 |
| Bezug zur Location (folgt 5, war dort 10) | 10 |
| Musik passt | 15 |
| Getränke passen | 10 |
| aktuelle Suche | 10 |
| ähnliche Beiträge geliked | 10 |
| Leute, denen man folgt, folgen der Location | 10 |
| Nähe | 10 |
| Ausgeh-Tag und Budget | 5 |

- Suchen und Likes klingen ab: voll bis 7 Tage, halb bis 14, ein Viertel bis 30.
- Abzug: −20 nach „Nicht interessiert" bei einer anderen Anzeige der Location, −10 wenn zweimal gesehen und nie angetippt.
- Die aktuelle Stadt ist **keine** harte Bedingung (deutschlandweite Werbung muss möglich sein).
- Im Feed: erste Anzeige nach fünf Beiträgen, dieselbe Anzeige höchstens zweimal am Tag, Alkohol-Anzeigen nur für Erwachsene.
- `ad_interest_signals`, `ad_impressions`, `ad_dismissals` sind für Clients gesperrt; geschrieben nur über `record_ad_*` / `dismiss_ad`, gelesen nur als Summen über `venue_ad_report` (Pro). Nie Punktzahlen oder Empfänger offenlegen.
- Gewichte immer zusammen mit `src/__tests__/integration/feedAds.sql` ändern.
- Noch nicht gebaut: Zusatzbudget für mehr Reichweite (Preise fehlen).

---

## 7. Datenmodell (wichtigste Tabellen, Schema `public`)

| Bereich | Tabellen |
|---|---|
| Konten | `profiles`, `user_roles`, `privacy_settings`, `user_consents`, `user_preferences`, `blocks`, `follows`, `native_auth_handoffs` |
| Inhalte | `posts`, `post_media`, `likes`, `comments`, `timeline_items`, `hotspot_cells` |
| Events | `events`, `event_attendees`, `event_participants`, `event_invites`, `event_messages`, `event_presence` |
| Venues | `venues`, `venue_members`, `venue_staff`, `venue_staff_invites`, `venue_agreements`, `venue_waitlist`, `cities` |
| Deals | `venue_offers`, `offer_activations`, `deal_scans` |
| Bewertungen | `review_invitations`, `venue_reviews` |
| Nachrichten | `direct_messages`, `chat_requests`, `message_reads`, `notifications` |
| Cards | `card_pool`, `user_card_sets`, `user_card_assignments`, `card_send_batches`, `card_send_items`, `card_answers`, `card_reports`, `card_interactions` |
| Roomz | `rooms`, `room_members`, `room_posts`, `room_recurring_events` |
| Punkte | `point_ledger`, `user_points`, `referrals`, `referral_shares` |
| Push/E-Mail | `push_tokens`, `push_preferences`, `push_sends`, `profile_subscriptions`, `email_send_log`, `suppressed_emails` |
| Business | `venue_business`, `subscriptions`, `venue_ads`, `ad_interest_signals`, `ad_impressions`, `ad_dismissals`, `analytics_events` |
| System | `outbox_events`, `reports` |

Grundsätze:
- **Row Level Security auf allem.** Regeln, die zählen (Sichtbarkeit, Alter, Kontingente, Punkte, Pläne), liegen in Datenbank-Funktionen und Lese-/Schreibregeln, nicht in der Oberfläche.
- Schreibvorgänge mit Regeln laufen über Funktionen (RPC), z. B. `claim_deal`, `redeem_deal`, `submit_venue_review`, `set_location_enabled`, `ping_event_presence`, `verify_post_location`, `set_account_type`, `admin_set_venue_status`.
- `venues`: Kontaktdaten (`phone`, `whatsapp_ok`, `contact_name`, `register_number`) sind für Clients nicht lesbar. Immer mit `VENUE_PUBLIC_COLUMNS` abfragen, nie `select('*')`.
- Nutzernamen/E-Mails als `CITEXT`; kritische Tabellen mit Soft-Delete (`deleted_at`); Funktionen mit festem `search_path`.
- Speicher: Bucket `post-media` (öffentlich), Venue-Logos und Event-Cover unter `<user_id>/venue-logos|event-covers/`.

### Hintergrundabläufe (Edge Functions)

| Funktion | Aufgabe |
|---|---|
| `process-outbox` | alle 20 s (nur bei offenen Einträgen): Zustellung, Mitteilungen, Punkte, Push aus `outbox_events` |
| `scheduled-cleanup`, `cleanup-expired-posts` | stündlich: abgelaufene 24-h-Beiträge, alte Protokolle |
| `push-lifecycle` | Push-Kampagnen (pausiert, bis FCM eingerichtet ist) |
| `auth-email-hook`, `process-email-queue` | gebrandete E-Mails (Absender `notify.feyrn.de`) |
| `create-checkout`, `create-portal-session`, `change-business-plan`, `payments-webhook` | Venue-Abos |
| `delete-account`, `admin-delete-user` | Konto-Löschung |
| `test-seed-users` | Testkonten (durch Geheimnis geschützt) |

Datenbank-Zeitplan zusätzlich: `send_review_digests` täglich 11:00 UTC.

---

## 8. Design

- Zwei Themes, **hell ist Standard**: hell = Orange/Creme (Akzent `#FF5C00`, Hintergrund `#FFFBF8`); dunkel = „Dark Glassmorphism" (Hintergrund `#0A0A0F`, Flächen `#12121A`, Akzent Neon-Lila `#7C3AED`).
- Marken-Verlauf über `--gradient-primary` (dunkel `#7C3AED → #EC4899`, hell `#FF5C00 → #FF9F5C`).
- Schrift: Satoshi. Rahmen 0,5 px. Scrollbar 3 px.
- Farben nur über die Design-Variablen in `src/index.css` / `tailwind.config.ts`, keine festen Farbwerte in Komponenten.
- Profil: Avatar 84 px mit Verlaufsring und Stufenzahl; Abzeichen als schmale Glas-Pillen ohne Emojis.
- iOS: jede Kopfleiste berücksichtigt `env(safe-area-inset-top)`; Eingabefelder mindestens 16 px (sonst zoomt die App).

---

## 9. Feste Verbote und Entscheidungen des Inhabers

1. **Kein Ticketing** (kein Ticketverkauf, keine Ticket-QR-Codes). Stripe nur für Venue-Abos in FFB.
2. FFB bleibt auf der veröffentlichten Seite „Under Construction", bis der Inhaber es freigibt.
3. Die Datenschutzerklärung wurde für die Business-Auswertungen bewusst **nicht** erweitert – nicht ungefragt ändern.
4. Keine Namen oder Listen einzelner Gäste an Venues – nur Summen, Mindestgruppe 10 (Präsenz: 3).
5. Keine Knöpfe ohne funktionierende Aktion (App-Review-Ablehnung 2.1).
6. Nie per Push nach dem Standort fragen; kein Standort im Hintergrund.
7. Barpersonal nie in `venue_members` aufnehmen (das gäbe Event- und Beitragsrechte).
8. Für Produktionsbuilds darf `capacitor.config.ts` kein `server.url` enthalten.
9. Arbeitsweise: Änderungen eng am Auftrag halten; vor größeren Umbauten erst sagen, ob die Idee gut ist und was sich ändert, dann auf Freigabe warten.

---

## 10. Bekannte Stolperstellen

- **Zusage-Status uneinheitlich:** privater Ablauf nutzt `requested`/`accepted`, Einladungen `going`, die Zähl-Badge sucht `interested`. Änderungen an einem Ablauf immer durch Host-Listen, Zähler und Badge verfolgen.
- **Hausparty-Adresse:** Karte und Event-Detail prüfen die Freigabe unterschiedlich – immer beide Ansichten für bestätigte und unbestätigte Gäste testen.
- **Deal-Verfügbarkeit:** Listen, Aktivierung, Wallet und Scan haben getrennte Regeln; das Wallet kann „bereit" zeigen, obwohl ein pausierter Deal am Scanner abgelehnt wird.
- **Venue-Typen:** stehen in `src/lib/onboardingChoices.ts` und zusätzlich als Prüfregel in der Datenbank (`venue_ads.venue_types`) – beide zusammen ändern.
- **Discover-Zeitfilter:** `useEvents` schneidet laufende Events früh ab; „Jetzt" kann sie nicht zurückholen.
- **Heat:** `event_heat` liest höchstens 300 Event-IDs pro Aufruf.
- **Testkonten** aus `test-seed-users` haben die Einrichtung bereits abgeschlossen und eignen sich nicht, um die Anmeldefragen zu testen.
- **Code-Anmeldung:** verschickt einen E-Mail-Code; Testkonten ohne Postfach müssen die Passwort-Anmeldung (`/auth`) nutzen.
- `src/integrations/supabase/client.ts`, `types.ts` und `.env` sind generiert und werden nie von Hand geändert.

---

## 11. Offene Punkte (`roadmap.md`)

- Echte Zahlungen für FFB – wartet auf Freischaltung durch den Inhaber.
- Zusatzbudget für Anzeigen – wartet auf Preise.
- Echte Anzeige im Feed prüfen – braucht eine freigegebene Location mit aktiver Anzeige und mindestens fünf Beiträge.
- Pin ↔ Eventkarte mit echten zukünftigen Events prüfen.
- Android-Push – wartet auf die FCM-Einrichtung.

## 12. Testkonten

Es gibt ein Gast-Testkonto für die App und ein Venue-Testkonto mit Pro-Plan („Feyrn Test Bar") für FFB. Die Zugangsdaten hat der Inhaber; sie stehen nicht im Code und nicht in dieser Datei.
