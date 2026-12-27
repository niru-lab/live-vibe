/**
 * "Die größten Events in Deutschland" carousel on feyrn.de. Edit freely.
 * Zeitraum = typischer Zeitraum im Jahr; genaue Termine stehen beim Veranstalter (Hinweis steht auf der Seite).
 * Keine Logos/Fotos der Veranstalter einbinden (Bildrechte) – die Karten arbeiten mit Farben & Icons.
 */
export type BigEvent = { name: string; city: string; period: string; genre: string };

export const BIG_EVENTS: BigEvent[] = [
  { name: 'Time Warp', city: 'Mannheim', period: 'Frühjahr', genre: 'Techno' },
  { name: 'Rock am Ring', city: 'Nürburgring', period: 'Juni', genre: 'Rock & Pop' },
  { name: 'Southside', city: 'Neuhausen ob Eck', period: 'Juni', genre: 'Rock & Indie' },
  { name: 'Hurricane', city: 'Scheeßel', period: 'Juni', genre: 'Rock & Indie' },
  { name: 'Fusion', city: 'Lärz', period: 'Sommer', genre: 'Elektro & Kultur' },
  { name: 'Parookaville', city: 'Weeze', period: 'Juli', genre: 'EDM' },
  { name: 'Airbeat One', city: 'Neustadt-Glewe', period: 'Juli', genre: 'EDM' },
  { name: 'Nature One', city: 'Kastellaun', period: 'August', genre: 'Techno & Trance' },
  { name: 'Wacken Open Air', city: 'Wacken', period: 'August', genre: 'Metal' },
];
