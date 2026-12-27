import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapTrifold, Ticket, UsersThree, HouseLine, CaretLeft, CaretRight, MusicNotes, CalendarBlank, MapPin,
  ChartLineUp, Stamp, Megaphone, EnvelopeSimple, Handshake, Newspaper, ArrowRight, Sparkle,
} from '@phosphor-icons/react';
import { SiteLayout, SectionTitle, useSiteTitle } from '@/components/site/SiteLayout';
import { BIG_EVENTS } from '@/content/events';
import { publishedPosts, upcomingPosts } from '@/content/blog';
import { COMPANY, mailto } from '@/content/company';

/** Public showcase on feyrn.de (browser only). The native app keeps <Welcome /> at "/". */
const FEATURES = [
  { icon: MapTrifold, title: 'Live-Karte', text: 'Sieh auf einen Blick, wo gerade Events laufen und wie viel los ist.' },
  { icon: Ticket, title: 'Deals & Stempelkarten', text: 'Drinks und Eintritt günstiger – direkt in der App aktivieren, an der Bar scannen lassen.' },
  { icon: UsersThree, title: 'Deine Crew', text: 'Sieh, wohin deine Leute gehen, und zieht zusammen los.' },
  { icon: HouseLine, title: 'Hauspartys', text: 'Anfragen statt Adresse posten – die genaue Location sieht nur, wer zugesagt bekommt.' },
];

const VENUE_POINTS = [
  { icon: Megaphone, title: 'Events & Deals', text: 'Erreiche Leute, die heute Abend in deiner Nähe raus wollen.' },
  { icon: Stamp, title: 'Digitale Stempelkarte', text: 'In wenigen Klicks erstellt, ohne Druck – Stammgäste belohnen.' },
  { icon: ChartLineUp, title: 'Insights', text: 'Verstehe, wer zu dir kommt und was funktioniert.' },
];

const GRADIENTS = [
  'from-violet-600/70 to-fuchsia-500/50', 'from-pink-600/70 to-orange-500/40', 'from-indigo-600/70 to-violet-500/40',
  'from-fuchsia-600/70 to-rose-500/40', 'from-purple-700/70 to-indigo-500/40',
];

function EventsCarousel() {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: 'smooth' });
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="events-title">
      <div className="flex items-end justify-between gap-4">
        <SectionTitle eyebrow="Highlights" title="Die größten Events in Deutschland" text="Von Techno bis Metal – die Festivals, über die jeder spricht." />
        <div className="hidden gap-2 sm:flex">
          <button type="button" aria-label="Zurück" onClick={() => scroll(-1)} className="rounded-full border border-border/70 p-2.5 hover:bg-muted/40"><CaretLeft className="h-5 w-5" /></button>
          <button type="button" aria-label="Weiter" onClick={() => scroll(1)} className="rounded-full border border-border/70 p-2.5 hover:bg-muted/40"><CaretRight className="h-5 w-5" /></button>
        </div>
      </div>
      <div ref={ref} data-testid="events-carousel" className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {BIG_EVENTS.map((e, i) => (
          <article key={e.name} className={`relative flex h-56 w-64 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br p-5 ${GRADIENTS[i % GRADIENTS.length]}`}>
            <MusicNotes weight="duotone" className="absolute -right-4 -top-4 h-28 w-28 text-white/10" />
            <span className="w-fit rounded-full bg-black/30 px-3 py-1 text-xs font-medium text-white">{e.genre}</span>
            <div>
              <h3 className="text-2xl font-bold text-white">{e.name}</h3>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-white/85"><MapPin className="h-4 w-4" /> {e.city}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-white/85"><CalendarBlank className="h-4 w-4" /> {e.period}</p>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Typischer Zeitraum, Termine ohne Gewähr – die genauen Daten findest du beim jeweiligen Veranstalter.</p>
    </section>
  );
}

export default function Landing() {
  useSiteTitle('Feyrn – Entdecke, was gerade abgeht');
  const navigate = useNavigate();
  const posts = publishedPosts().slice(0, 3);
  const teasers = posts.length ? [] : upcomingPosts().slice(0, 3);

  return (
    <SiteLayout>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Sparkle weight="fill" className="h-3.5 w-3.5" /> Jetzt in {COMPANY.cities.join(', ')}
        </span>
        <h1 className="mt-5 max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Entdecke, was <span className="bg-gradient-to-r from-primary to-pink-500 bg-clip-text text-transparent">gerade abgeht.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          Events, Partys, Bars und Deals in deiner Stadt – live auf der Karte und mit deiner Crew.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" data-testid="hero-register" onClick={() => navigate('/auth?tab=register')}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-pink-500 px-6 py-3.5 font-semibold text-primary-foreground shadow-[0_0_30px_hsl(var(--primary)/0.35)]">
            Kostenlos registrieren <ArrowRight className="h-5 w-5" />
          </button>
          <Link to="/beta" className="inline-flex items-center rounded-2xl border border-border/70 px-6 py-3.5 font-semibold hover:bg-muted/40">iPhone-App testen</Link>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-label="Funktionen">
        <SectionTitle eyebrow="Für dich" title="Dein Abend, an einem Ort" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-3xl border border-border/60 bg-card/40 p-5 backdrop-blur">
              <Icon weight="duotone" className="h-8 w-8 text-primary" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <EventsCarousel />

      {/* Blog */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-label="Blog">
        <div className="flex items-end justify-between gap-4">
          <SectionTitle eyebrow="Blog" title="Tipps rund ums Feiern" text="Party-Ideen, Nightlife-Guides und Neues von Feyrn." />
          <Link to="/blog" className="hidden shrink-0 text-sm font-semibold text-primary hover:underline sm:block">Alle Artikel</Link>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {posts.map((p) => (
            <Link key={p.slug} to={`/blog/${p.slug}`} className="group rounded-3xl border border-border/60 bg-card/40 p-5 hover:border-primary/50">
              <p className="text-xs font-semibold text-primary">{p.category}</p>
              <h3 className="mt-2 text-lg font-semibold group-hover:underline">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{p.excerpt}</p>
              <p className="mt-4 text-xs text-muted-foreground">{p.readingMinutes} Min. Lesezeit</p>
            </Link>
          ))}
          {teasers.map((p) => (
            <div key={p.slug} className="rounded-3xl border border-dashed border-border/70 bg-card/20 p-5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Newspaper className="h-4 w-4" /> Bald · {p.category}</p>
              <h3 className="mt-2 text-lg font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{p.excerpt}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Business */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-label="Für Venues">
        <div className="overflow-hidden rounded-[32px] border border-primary/30 bg-gradient-to-br from-primary/15 via-card/40 to-pink-500/10 p-6 sm:p-10">
          <SectionTitle eyebrow="Für Clubs, Bars & Veranstalter" title="Mach deine Location sichtbar" text="Mit Feyrn for Business erreichst du Gäste in deiner Nähe – Deals und Stempelkarte sind im kostenlosen Basic-Plan enthalten." />
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {VENUE_POINTS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-background/50 p-4">
                <Icon weight="duotone" className="h-7 w-7 text-primary" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
          <Link to="/business" data-testid="landing-business" className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-foreground px-6 py-3.5 font-semibold text-background">
            Feyrn for Business entdecken <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>

      {/* References – real ones only; until then an honest partner call */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-label="Referenzen">
        <SectionTitle eyebrow="Referenzen" title="Wir starten gerade – sei von Anfang an dabei" text="Feyrn ist in der Beta. Die ersten Clubs, Bars und Veranstalter gestalten mit uns, wie Nightlife-Marketing in Zukunft funktioniert." />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-border/60 bg-card/40 p-5">
            <p className="text-3xl font-bold">{COMPANY.cities.length}</p>
            <p className="mt-1 text-sm text-muted-foreground">Startstädte: {COMPANY.cities.join(', ')}</p>
          </div>
          <div className="rounded-3xl border border-border/60 bg-card/40 p-5">
            <p className="text-3xl font-bold">0 €</p>
            <p className="mt-1 text-sm text-muted-foreground">Basic-Plan für Venues – Deals & Stempelkarte inklusive</p>
          </div>
          <a href={mailto('Partner werden')} className="group rounded-3xl border border-dashed border-primary/50 bg-primary/5 p-5 hover:bg-primary/10">
            <Handshake weight="duotone" className="h-8 w-8 text-primary" />
            <p className="mt-3 font-semibold">Hier könnte deine Location stehen</p>
            <p className="mt-1 text-sm text-muted-foreground group-hover:text-foreground">Werde einer der ersten Partner →</p>
          </a>
        </div>
      </section>

      {/* Contact – plain mail links: no form, no database, no cost */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-label="Kontakt" id="kontakt">
        <div className="rounded-[32px] border border-border/60 bg-card/40 p-6 text-center sm:p-10">
          <EnvelopeSimple weight="duotone" className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-4 text-3xl font-bold tracking-tight">Lass uns reden</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">Fragen, Partnerschaften oder Presse? Schreib uns – wir antworten persönlich.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href={mailto('Anfrage über feyrn.de')} data-testid="contact-general" className="rounded-2xl bg-gradient-to-r from-primary to-pink-500 px-5 py-3 font-semibold text-primary-foreground">Allgemeine Anfrage</a>
            <a href={mailto('Partner werden')} className="rounded-2xl border border-border/70 px-5 py-3 font-semibold hover:bg-muted/40">Partner werden</a>
            <a href={mailto('Presseanfrage')} className="rounded-2xl border border-border/70 px-5 py-3 font-semibold hover:bg-muted/40">Presse</a>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">hello@feyrn.de</p>
        </div>
      </section>
    </SiteLayout>
  );
}
