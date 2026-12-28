import * as React from 'npm:react@18.3.1';
import { Html, Head, Preview, Body, Container, Heading, Text, Button, Section, Hr } from 'npm:@react-email/components@0.0.22';
import type { TemplateEntry } from './registry.ts';

const BetaInvitation = ({ firstName = '', email = '' }: { firstName?: string; email?: string }) => (
  <Html lang="de"><Head /><Preview>Dein Zugang zur Feyrn-Beta ist bereit – so startest du mit TestFlight.</Preview>
    <Body style={{ backgroundColor: '#ffffff', color: '#292938', fontFamily: 'Arial, sans-serif', margin: 0 }}>
      <Container style={{ maxWidth: '560px', padding: '36px 24px' }}>
        <Heading style={{ color: '#7F77DD', fontSize: '38px', margin: '0 0 30px' }}>feyrn</Heading>
        <Text style={{ color: '#7F77DD', fontSize: '12px', fontWeight: 'bold', letterSpacing: '1px' }}>DEINE IPHONE-BETA</Text>
        <Heading style={{ fontSize: '28px', color: '#191925' }}>Dein Zugang ist bereit.</Heading>
        <Text style={copy}>{firstName ? `Hallo ${firstName},` : 'Hallo!'}</Text>
        <Text style={copy}>schön, dass du dabei bist! Du kannst Feyrn jetzt auf deinem iPhone ausprobieren. Deine Einladung über Apple TestFlight ist raus.</Text>
        <Heading as="h2" style={{ fontSize: '20px', marginTop: '28px' }}>In drei Schritten bist du startklar:</Heading>
        <Section>
          <Heading as="h3" style={step}>1 · TestFlight installieren</Heading>
          <Text style={copy}>Lade die kostenlose App „TestFlight“ von Apple aus dem App Store.</Text>
          <Button href="https://apps.apple.com/app/testflight/id899247664" style={{ backgroundColor: '#7F77DD', color: '#ffffff', padding: '14px 22px', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold' }}>TestFlight herunterladen</Button>
          <Heading as="h3" style={step}>2 · Einladung öffnen</Heading>
          <Text style={copy}>Öffne die TestFlight-Einladung an {email}. Schau auch im Spam-Ordner nach.</Text>
          <Heading as="h3" style={step}>3 · Feyrn ausprobieren</Heading>
          <Text style={copy}>Nimm die Einladung an und installiere Feyrn über TestFlight.</Text>
        </Section>
        <Hr style={{ borderColor: '#e8e8ee', margin: '28px 0' }} />
        <Text style={copy}>Feyrn ist noch in der Beta. Wenn etwas nicht funktioniert oder dir etwas fehlt, antworte einfach auf diese Mail. Dein ehrliches Feedback hilft uns, Feyrn besser zu machen.</Text>
        <Text style={copy}>Viel Spaß beim Ausprobieren!</Text>
        <Text style={{ ...copy, fontWeight: 'bold', marginBottom: '4px' }}>Niruban</Text>
        <Text style={{ fontSize: '14px', color: '#686879', marginTop: 0 }}>Gründer von Feyrn</Text>
      </Container>
    </Body>
  </Html>
);
const copy = { fontSize: '16px', lineHeight: '26px' };
const step = { fontSize: '18px', marginTop: '26px' };
export const template = { component: BetaInvitation, subject: 'Dein Zugang zur Feyrn-Beta ist bereit 🎉', from: 'Feyrn <hello@feyrn.de>', displayName: 'Persönliche Beta-Einladung', previewData: { firstName: 'Marc', email: 'marc@example.de' } } satisfies TemplateEntry;