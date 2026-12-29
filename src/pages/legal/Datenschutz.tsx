import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from '@phosphor-icons/react';
import { goBack } from '@/lib/goBack';

function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 px-4 py-3 backdrop-blur" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full"
          onClick={() => goBack(navigate, '/')}
          aria-label="Zurück"
        >
          <ArrowLeft weight="thin" size={20} />
        </Button>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8 space-y-6 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children}
      </main>
    </div>
  );
}

export default function Datenschutz() {
  return (
    <LegalPage title="Datenschutzerklärung">
      <section className="space-y-2">
        <h2 className="font-semibold">1. Verantwortlicher</h2>
        <p>
          Verantwortlicher im Sinne der DSGVO ist:
        </p>
        <p>
          Niruban Yeyavathanan<br />
          Breslauer Str. 70<br />
          73432 Aalen<br />
          E-Mail: hello@feyrn.de
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">2. Welche Daten wir erheben</h2>
        <p>Bei der Nutzung von Feyrn erheben wir folgende Daten:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>E-Mail-Adresse (bei Registrierung)</li>
          <li>Benutzername und Anzeigename</li>
          <li>Profilbild (optional, von dir hochgeladen)</li>
          <li>Stadt und Standortpräferenzen (von dir angegeben)</li>
          <li>Geburtsdatum (zur Altersverifizierung, insbesondere für Flirty Cards)</li>
          <li>Von dir erstellte Posts, Events und Kommentare</li>
          <li>RSVP- und Teilnahmedaten für Events</li>
          <li>Nachrichten an andere Nutzer (verschlüsselt übertragen)</li>
          <li>Interaktionsdaten (Likes, Follows, Shares)</li>
          <li>Geräteinformationen und App-Nutzungsdaten (anonymisiert)</li>
          <li>Inhalte von Direktnachrichten und Gruppen-Chats (Roomz) — nur zwischen den beteiligten Nutzern sichtbar</li>
          <li>Antworten auf Feyrn Cards — privat, nur für Sender und Empfänger sichtbar, nicht öffentlich</li>
          <li>Musikpräferenzen und an Posts angehängte Musiktitel (Künstler, Trackname)</li>
          <li>Push-Benachrichtigungs-Token (nur bei expliziter Einwilligung, optional)</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">3. Zweck der Datenverarbeitung</h2>
        <p>Wir verarbeiten deine Daten für folgende Zwecke:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Bereitstellung und Betrieb der Feyrn-App</li>
          <li>Personalisierung deines Feeds und deiner Entdeckungsseite</li>
          <li>Event- und Venue-Empfehlungen basierend auf deinen Präferenzen</li>
          <li>Kommunikation zwischen Nutzern</li>
          <li>Sicherheit und Missbrauchsprävention</li>
          <li>Verbesserung der App-Funktionen (anonymisierte Nutzungsanalyse)</li>
          <li>Altersverifikation für altersabhängige Inhalte</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">4. Rechtsgrundlage</h2>
        <p>
          Die Verarbeitung deiner Daten erfolgt auf Basis von Art. 6 Abs. 1 lit. b DSGVO
          (Vertragserfüllung) für die Kernfunktionen der App sowie Art. 6 Abs. 1 lit. a DSGVO
          (Einwilligung) für optionale Funktionen wie Standortdienste und altersabhängige Inhalte.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">5. Datenweitergabe</h2>
        <p>
          Wir geben deine Daten nicht an Dritte zu Werbezwecken weiter. Zur technischen
          Bereitstellung der App nutzen wir folgende Dienstleister:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Supabase Inc. (Datenbankinfrastruktur, USA) — EU-Standardvertragsklauseln</li>
          <li>Mapbox Inc. (Kartendienstleistungen, USA) — EU-Standardvertragsklauseln</li>
          <li>Apple Inc. / Google LLC (App-Distribution, Push-Benachrichtigungen)</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">6. Speicherdauer</h2>
        <p>
          Wir speichern deine Daten so lange, wie dein Konto aktiv ist oder wie es zur Erbringung
          unserer Dienste notwendig ist. Nach Löschung deines Kontos werden deine personenbezogenen
          Daten innerhalb von 30 Tagen gelöscht, sofern keine gesetzlichen Aufbewahrungspflichten
          entgegenstehen.
        </p>
        <p>
          Posts mit aktivierter 24-Stunden-Funktion werden nach Ablauf automatisch
          aus dem Feed ausgeblendet. Die zugehörigen Mediendateien werden innerhalb
          von 7 Tagen aus dem Speicher entfernt. Push-Tokens werden bei Deaktivierung
          der Benachrichtigungen oder Kontolöschung sofort entfernt.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">7. Deine Rechte</h2>
        <p>Du hast gemäß DSGVO folgende Rechte:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Auskunft über deine gespeicherten Daten (Art. 15 DSGVO)</li>
          <li>Berichtigung unrichtiger Daten (Art. 16 DSGVO)</li>
          <li>Löschung deiner Daten (Art. 17 DSGVO)</li>
          <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
          <li>Datenübertragbarkeit (Art. 20 DSGVO)</li>
          <li>Widerspruch gegen die Verarbeitung (Art. 21 DSGVO)</li>
          <li>Beschwerde bei der zuständigen Aufsichtsbehörde</li>
        </ul>
        <p>
          Zur Ausübung deiner Rechte wende dich an: hello@feyrn.de
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">8. Kontolöschung</h2>
        <p>
          Du kannst dein Konto jederzeit in der App unter Profil → Einstellungen → „Konto löschen"
          vollständig und unwiderruflich löschen. Eine öffentliche Anleitung findest du unter{' '}
          <Link to="/konto-loeschen" className="underline">feyrn.de/konto-loeschen</Link>.
        </p>
        <p>Nach der Bestätigung werden folgende Daten gelöscht:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Profil und alle Profilinformationen — sofort</li>
          <li>Alle Posts, Kommentare und Interaktionen — sofort</li>
          <li>Alle Nachrichten und Roomz-Inhalte — sofort</li>
          <li>Alle Feyrn Cards und Antworten — sofort</li>
          <li>Hochgeladene Medien (Bilder, Videos) — innerhalb von 30 Tagen</li>
          <li>E-Mail-Adresse und Authentifizierungsdaten — sofort</li>
          <li>Push-Benachrichtigungs-Token — sofort</li>
        </ul>
        <p>
          Bei Fragen zur Datenlöschung: hello@feyrn.de
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">9. Minderjährige</h2>
        <p>
          Feyrn richtet sich an Nutzer ab 16 Jahren. Bestimmte Inhalte (Flirty Cards) sind nur für
          verifizierte Nutzer ab 18 Jahren zugänglich. Wir erheben wissentlich keine Daten von
          Kindern unter 16 Jahren.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">10. Cookies und lokale Speicherung</h2>
        <p>
          Die App nutzt lokalen Gerätespeicher (Local Storage) ausschließlich für technisch
          notwendige Funktionen wie die Sitzungsverwaltung und Themeeinstellungen. Es werden keine
          Tracking-Cookies oder Cross-Site-Cookies eingesetzt.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">11. Standortdaten</h2>
        <p>
          Feyrn fragt optional nach deinem Standort, um Events und Venues in deiner Nähe anzuzeigen.
          Standortdaten werden nicht dauerhaft gespeichert und nicht an Dritte weitergegeben.
          Du kannst den Standortzugriff jederzeit in den Geräteeinstellungen deaktivieren.
        </p>
        <p>
          Wenn du der Standortnutzung zustimmst (beim ersten Start der App oder später im Profil unter „Privacy“),
          prüft Feyrn bei geöffneter App etwa alle 5 Minuten, ob du dich bei einem gerade laufenden Event befindest:
          im Umkreis von 100 m, wenn du für das Event zugesagt hast, sonst im Umkreis von 50 m. Gezählt wirst du nur
          beim nächstgelegenen Event. Dein Standort wird dabei nicht gespeichert; gespeichert wird nur, bei welchem
          Event du vor Ort bist und ob du zugesagt hast, und dieser Eintrag wird nach 30 Minuten automatisch gelöscht.
          Andere sehen nur eine anonyme Gesamtzahl, und erst ab 3 Personen. Mit Standort kann ein Post außerdem als
          „Vor Ort“ bestätigt werden (Abstand höchstens 200 m zum markierten Spot); ohne Standort wird er normal
          veröffentlicht. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit
          im Profil unter „Privacy → Standort nutzen“ widerrufen; deine Einträge werden dann sofort gelöscht.
        </p>
        <p>
          Hast du die Standortnutzung abgelehnt, erinnert dich Feyrn höchstens einmal pro Woche innerhalb der App
          daran, wenn du die App innerhalb einer Stunde ein zweites Mal öffnest, und nach dreimaligem „Nicht jetzt“
          gar nicht mehr. Dafür merkt sich nur dein Gerät, wann die App zuletzt geöffnet wurde; diese Angabe wird
          nicht an uns übertragen.
        </p>
        <p>
          <strong>Stempelkarten und Deals vor Ort.</strong> Stempeln (Theken-QR scannen) und das Einlösen von Deals und
          Belohnungen („Gedrückt halten“) funktionieren nur direkt bei der Location. Dafür liest Feyrn in diesem Moment
          einmal deinen Standort und prüft auf dem Server, ob du höchstens etwa 150 m von der Location entfernt bist.
          Deine Koordinaten werden dabei nicht gespeichert; gespeichert werden nur das Ergebnis (z. B. „gestempelt“,
          „eingelöst“ oder „nicht vor Ort“) und der Zeitpunkt – die Location sieht davon nur Gesamtzahlen. Um einen Deal
          zu holen, muss die Standortnutzung eingeschaltet sein. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1
          lit. a DSGVO) bzw. die Erfüllung der von dir gewählten Funktion (Art. 6 Abs. 1 lit. b DSGVO).
        </p>
        <p>
          <strong>Erinnerung im Vorbeigehen (freiwillig, nur iPhone).</strong> Erlaubst du in den iPhone-Einstellungen
          den Standortzugriff „Immer“, übergibt Feyrn deinem iPhone die Orte von bis zu 20 Locations, bei denen du einen
          Deal geholt hast oder deren Deals dich interessieren können (Locations, denen du folgst oder deren
          Stempelkarte du hast). Dein iPhone prüft selbst, ob du einen dieser Orte betrittst, und zeigt dann eine
          Mitteilung – höchstens einmal pro Location und dreimal pro Nacht. Dabei wird dein Standort weder an uns noch
          an die Location übertragen. Du kannst das jederzeit beenden, indem du in den iPhone-Einstellungen unter
          Feyrn → Standort „Beim Verwenden der App“ wählst oder die Standortnutzung in Feyrn ausschaltest; die Orte
          werden dann vom Gerät entfernt. Deals und Stempelkarten funktionieren auch ohne „Immer“.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">12. Anmeldung zur Testversion (Beta)</h2>
        <p>
          Wenn du dich auf feyrn.de/beta für die Testversion anmeldest, speichern wir deinen Vor- und Nachnamen,
          deine E-Mail-Adresse, dein Handy-System (iPhone oder Android), den Zeitpunkt deiner Einwilligung und ggf.
          über welchen Link du gekommen bist. Wir nutzen diese Daten nur, um dich zur Testversion einzuladen
          (für iPhones über Apples TestFlight, dazu geben wir Name und E-Mail an Apple weiter) und dich über den Start
          von Feyrn zu informieren. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie
          jederzeit per Mail an hello@feyrn.de widerrufen; wir löschen deine Anmeldung dann. Spätestens 12 Monate nach
          dem offiziellen Start löschen wir die Liste.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">13. Änderungen dieser Datenschutzerklärung</h2>
        <p>
          Wir behalten uns vor, diese Datenschutzerklärung anzupassen, wenn sich rechtliche
          Anforderungen oder unsere Dienste ändern. Wesentliche Änderungen teilen wir dir über
          die App mit.
        </p>
      </section>

      <p className="pt-6 text-xs text-muted-foreground">Stand: 29. Dezember 2026</p>
    </LegalPage>
  );
}
