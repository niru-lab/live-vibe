// Welcome mail for feyrn.de/beta sign-ups (migration 0036 → outbox 'beta_welcome' → process-outbox).
// Pure template code: no I/O, so it can be unit-tested from the app's test runner.

export type BetaWelcomeInput = {
  firstName: string;
  email: string;
  platform: 'ios' | 'android';
  /** Public TestFlight link (secret BETA_TESTFLIGHT_URL). Without it the mail says we unlock them personally. */
  testflightUrl?: string | null;
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TESTFLIGHT_APP = 'https://apps.apple.com/app/testflight/id899247664';
const FOOTER =
  'Du bekommst diese Mail, weil du dich auf feyrn.de/beta angemeldet hast. Keine weiteren Mails? Antworte einfach mit „Abmelden“.';

const shell = (inner: string) => `<!doctype html><html lang="de"><body style="margin:0;background:#0b0b10;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ececf1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b10"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#14141c;border:1px solid #2a2a38;border-radius:20px">
<tr><td style="padding:28px 28px 8px"><div style="font-size:26px;font-weight:800;letter-spacing:-0.5px;color:#ffffff">feyrn</div></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.6;color:#d4d4de">${inner}</td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#7c7c8c">${esc(FOOTER)}<br>Feyrn · hello@feyrn.de · <a href="https://www.feyrn.de/datenschutz" style="color:#7c7c8c">Datenschutz</a></p>
</td></tr></table></body></html>`;

const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:linear-gradient(90deg,#8b5cf6,#ec4899);background-color:#8b5cf6;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:14px">${esc(label)}</a></p>`;

export function buildBetaWelcome(input: BetaWelcomeInput) {
  const name = input.firstName.trim() || 'du';
  const hi = `Hey ${name},`;

  if (input.platform === 'android') {
    const subject = 'Danke – du stehst auf der Feyrn-Liste 🙌';
    const text = `${hi}

danke, dass du dich für die Beta von Feyrn angemeldet hast!

Die Testversion gibt es zuerst fürs iPhone. Android ist in Arbeit – du stehst auf der Liste und gehörst zu den Ersten, die wir benachrichtigen, sobald Feyrn für Android startet.

Bis dahin: Erzähl deiner Crew von Feyrn. Wer ein iPhone hat, kann sich hier anmelden und direkt mittesten: https://www.feyrn.de/beta

Bis bald!
Niruban, Gründer von Feyrn

${FOOTER}`;
    const html = shell(`<h1 style="margin:0 0 12px;font-size:22px;color:#ffffff">Danke, ${esc(name)}! 🙌</h1>
<p>danke, dass du dich für die Beta von Feyrn angemeldet hast!</p>
<p>Die Testversion gibt es zuerst fürs <b>iPhone</b>. Android ist in Arbeit – du stehst auf der Liste und gehörst zu den Ersten, die wir benachrichtigen, sobald Feyrn für Android startet.</p>
<p>Bis dahin: Erzähl deiner Crew von Feyrn. Wer ein iPhone hat, kann direkt mittesten:</p>
${button('https://www.feyrn.de/beta', 'feyrn.de/beta teilen')}
<p>Bis bald!<br>Niruban, Gründer von Feyrn</p>`);
    return { subject, text, html };
  }

  const subject = 'Du bist drin – so testest du Feyrn 🎉';
  const link = input.testflightUrl?.trim() || null;
  const step2Text = link
    ? `2. Feyrn freischalten\nÖffne auf deinem iPhone diesen Link und tippe auf „Testen starten“: ${link}`
    : `2. Einladung öffnen\nWir schalten dich in den nächsten Tagen frei. Dann bekommst du an diese Adresse (${input.email}) eine Mail von Apple TestFlight. Öffne sie auf deinem iPhone und tippe auf „Testen starten“. Schau auch im Spam-Ordner nach.`;
  const step2Html = link
    ? `<p style="margin:16px 0 4px"><b>2. Feyrn freischalten</b><br>Öffne diesen Link auf deinem iPhone und tippe auf „Testen starten“.</p>${button(link, 'Feyrn jetzt testen')}`
    : `<p style="margin:16px 0 4px"><b>2. Einladung öffnen</b><br>Wir schalten dich in den nächsten Tagen frei. Dann bekommst du an <b>${esc(input.email)}</b> eine Mail von Apple TestFlight. Öffne sie auf deinem iPhone und tippe auf „Testen starten“. Schau auch im Spam-Ordner nach.</p>`;

  const text = `${hi}

danke, dass du dich für die Beta von Feyrn angemeldet hast – du gehörst zu den Ersten, die die App testen dürfen!

So kommst du rein:

1. TestFlight holen
Lade dir die kostenlose App „TestFlight“ von Apple aus dem App Store: ${TESTFLIGHT_APP}

${step2Text}

3. Feyrn installieren
In TestFlight auf „Installieren“ tippen – fertig.

Erlaube beim ersten Start bitte Mitteilungen und Standort. So siehst du Events in deiner Nähe, Live-Deals und Einladungen von deiner Crew.

Feedback? Mach einen Screenshot in der App – TestFlight fragt dich, ob du ihn an uns schicken willst. Oder antworte direkt auf diese Mail.

Viel Spaß beim Ausgehen!
Niruban, Gründer von Feyrn

${FOOTER}`;

  const html = shell(`<h1 style="margin:0 0 12px;font-size:22px;color:#ffffff">Du bist drin, ${esc(name)}! 🎉</h1>
<p>danke, dass du dich für die Beta von Feyrn angemeldet hast – du gehörst zu den Ersten, die die App testen dürfen.</p>
<p style="margin:16px 0 4px"><b>1. TestFlight holen</b><br>Lade dir die kostenlose App „TestFlight“ von Apple aus dem App Store.</p>
${button(TESTFLIGHT_APP, 'TestFlight laden')}
${step2Html}
<p style="margin:16px 0 4px"><b>3. Feyrn installieren</b><br>In TestFlight auf „Installieren“ tippen – fertig.</p>
<p style="margin-top:20px">Erlaube beim ersten Start bitte <b>Mitteilungen</b> und <b>Standort</b>. So siehst du Events in deiner Nähe, Live-Deals und Einladungen von deiner Crew.</p>
<p>Feedback? Mach einen Screenshot in der App – TestFlight fragt dich, ob du ihn an uns schicken willst. Oder antworte direkt auf diese Mail.</p>
<p>Viel Spaß beim Ausgehen!<br>Niruban, Gründer von Feyrn</p>`);
  return { subject, text, html };
}
