import * as React from 'npm:react@18.3.1';
import { Html, Head, Preview, Body, Container, Heading, Text, Button } from 'npm:@react-email/components@0.0.22';
import type { TemplateEntry } from './registry.ts';
interface Props { firstName?: string; email?: string; platform?: string; testflightUrl?: string | null }
const BetaWelcome = ({ firstName = 'du', email = '', platform = 'ios', testflightUrl }: Props) => (
  <Html lang="de"><Head /><Preview>Deine Anmeldung zur Feyrn-Beta</Preview>
    <Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#242435' }}>
      <Container style={{ padding: '28px', maxWidth: '520px' }}>
        <Heading style={{ color: '#7F77DD' }}>feyrn</Heading>
        <Text>Hey {firstName},</Text>
        <Text>danke, dass du dich für die Beta von Feyrn angemeldet hast!</Text>
        {platform === 'android' ? <Text>Die Testversion gibt es zuerst fürs iPhone. Android ist in Arbeit – deine Anmeldung steht auf unserer Warteliste.</Text> : <>
          <Heading as="h2">So testest du Feyrn</Heading>
          <Text>1. TestFlight holen: Lade dir die kostenlose App „TestFlight“ von Apple aus dem App Store.</Text>
          <Button href="https://apps.apple.com/app/testflight/id899247664" style={button}>TestFlight laden</Button>
          {testflightUrl ? <><Text>2. Feyrn freischalten: Öffne diesen Link auf deinem iPhone und tippe auf „Testen starten“.</Text><Button href={testflightUrl} style={button}>Feyrn jetzt testen</Button></> : <Text>2. Einladung öffnen: Wir schalten dich in den nächsten Tagen frei. Dann bekommst du an {email} eine Mail von Apple TestFlight. Öffne sie auf deinem iPhone und tippe auf „Testen starten“. Schau auch im Spam-Ordner nach.</Text>}
          <Text>3. Feyrn installieren: In TestFlight auf „Installieren“ tippen – fertig.</Text>
          <Text>Feedback? Mach einen Screenshot in der App – TestFlight fragt dich, ob du ihn an uns schicken willst.</Text>
        </>}
        <Text>Bis bald!</Text>
        <Text>Niruban, Gründer von Feyrn</Text>
      </Container>
    </Body>
  </Html>
);
const button = { backgroundColor: '#7F77DD', color: '#ffffff', padding: '12px 18px', borderRadius: '10px' };
export const template = { component: BetaWelcome, subject: (data) => data.platform === 'android' ? 'Danke – du stehst auf der Feyrn-Liste 🙌' : 'Du bist drin – so testest du Feyrn 🎉', displayName: 'Beta-Willkommens-Mail', previewData: { firstName: 'Lena', email: 'lena@example.de', platform: 'ios' } } satisfies TemplateEntry;
