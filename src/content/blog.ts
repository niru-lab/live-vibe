/**
 * Blog posts for feyrn.de/blog — edit this file to publish.
 *
 * So schreibst du einen Artikel:
 * 1. Kopiere einen Eintrag unten, gib ihm einen neuen `slug` (wird zur URL: feyrn.de/blog/<slug>).
 * 2. Schreib den Text in `body`: jeder Eintrag ist ein Absatz. Ein Eintrag, der mit "## " beginnt, ist eine Zwischenüberschrift,
 *    einer mit "- " ein Aufzählungspunkt.
 * 3. Setz `published: true`. Nur veröffentlichte Artikel erscheinen; unveröffentlichte werden als "Bald" angeteasert.
 */
export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  category: 'Party-Tipps' | 'Nightlife' | 'Feyrn' | 'Für Venues';
  /** ISO date, e.g. '2027-01-15' */
  date: string;
  readingMinutes: number;
  published: boolean;
  body: string[];
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'perfekte-hausparty',
    title: 'So schmeißt du die perfekte Hausparty',
    excerpt: 'Von der Gästeliste bis zur Playlist – worauf es wirklich ankommt.',
    category: 'Party-Tipps',
    date: '2027-01-10',
    readingMinutes: 5,
    published: false,
    body: [],
  },
  {
    slug: 'erster-abend-neue-stadt',
    title: 'Neu in der Stadt? So findest du die besten Spots',
    excerpt: 'Wie du in einer fremden Stadt schnell herausfindest, wo was geht.',
    category: 'Nightlife',
    date: '2027-01-17',
    readingMinutes: 4,
    published: false,
    body: [],
  },
  {
    slug: 'mehr-gaeste-fuer-deine-bar',
    title: 'Mehr Gäste unter der Woche: 5 Ideen für Bars & Clubs',
    excerpt: 'Deals, Stempelkarten und Events, die Stammgäste machen.',
    category: 'Für Venues',
    date: '2027-01-24',
    readingMinutes: 6,
    published: false,
    body: [],
  },
];

export const publishedPosts = () =>
  BLOG_POSTS.filter((p) => p.published && p.body.length > 0).sort((a, b) => b.date.localeCompare(a.date));
export const upcomingPosts = () => BLOG_POSTS.filter((p) => !(p.published && p.body.length > 0));
export const findPost = (slug: string | undefined) => publishedPosts().find((p) => p.slug === slug) ?? null;
