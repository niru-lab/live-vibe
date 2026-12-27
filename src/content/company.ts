/** Texts for feyrn.de/unternehmen — edit freely (Du-Form). */
export const COMPANY = {
  headline: 'Wir machen sichtbar, wo gerade was geht.',
  intro:
    'Feyrn ist die Nightlife-App für deine Stadt. Du siehst live, welche Events, Partys und Bars gerade angesagt sind, wohin deine Crew geht und wo es Deals gibt – und Clubs, Bars und Veranstalter erreichen genau die Leute, die heute Abend raus wollen.',
  mission: {
    title: 'Unsere Mission',
    text: 'Ausgehen soll wieder spontan und gemeinsam sein. Statt zehn Gruppen-Chats und veralteter Flyer zeigt dir Feyrn auf einer Karte, was jetzt gerade los ist – echt, lokal und von Leuten aus deiner Stadt.',
  },
  vision: {
    title: 'Unsere Vision',
    text: 'Wir bauen die Plattform, auf der sich Nachtleben in Deutschland, Österreich und der Schweiz trifft: für Gäste der schnellste Weg zum richtigen Abend, für Venues das Werkzeug, um ihre Gäste zu verstehen, zu binden und neue zu gewinnen.',
  },
  values: [
    { title: 'Echt statt inszeniert', text: 'Momente von Leuten vor Ort statt Werbefotos.' },
    { title: 'Lokal zuerst', text: 'Wir starten Stadt für Stadt – mit den Venues und Leuten vor Ort.' },
    { title: 'Privatsphäre ernst nehmen', text: 'Dein Standort und deine Daten gehören dir. Hauspartys bleiben privat.' },
  ],
  cities: ['Aalen', 'Ulm', 'Stuttgart', 'Frankfurt'],
  basedIn: 'Aalen, Baden-Württemberg',
};

export const CONTACT_EMAIL = 'hello@feyrn.de';
export const mailto = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
