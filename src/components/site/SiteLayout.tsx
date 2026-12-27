import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { List, X } from '@phosphor-icons/react';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { CONTACT_EMAIL } from '@/content/company';

/**
 * Public website shell (feyrn.de in the browser only — the native app never renders these pages at "/").
 * Login/registration stay on the existing sign-in page (/auth, /auth?tab=register).
 */
const NAV = [
  { to: '/unternehmen', label: 'Unternehmen' },
  { to: '/blog', label: 'Blog' },
  { to: '/business', label: 'Für Venues' },
];

export function useSiteTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    return () => { document.title = prev; };
  }, [title]);
}

export function SiteHeader() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3 py-2 text-sm transition ${isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`;
  return (
    <header className="sticky top-0 z-40 border-b border-border/50 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Feyrn Startseite">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/35 bg-primary/10">
              <img src="/icon-192.png" alt="" className="h-6 w-6 rounded-md" />
            </span>
            <FeyrnLogo size="md" asLink={false} />
          </Link>
          <nav className="hidden items-center md:flex" aria-label="Hauptnavigation">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} className={linkCls}>{n.label}</NavLink>)}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" data-testid="site-login" onClick={() => navigate('/auth')}
            className="hidden rounded-full px-4 py-2 text-sm font-medium text-foreground hover:bg-muted/40 sm:block">Anmelden</button>
          <button type="button" data-testid="site-register" onClick={() => navigate('/auth?tab=register')}
            className="rounded-full bg-gradient-to-r from-primary to-pink-500 px-4 py-2 text-sm font-semibold text-primary-foreground shadow-[0_0_24px_hsl(var(--primary)/0.35)]">Registrieren</button>
          <button type="button" className="rounded-full p-2 text-foreground md:hidden" aria-label={open ? 'Menü schließen' : 'Menü öffnen'}
            aria-expanded={open} data-testid="site-menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X className="h-6 w-6" /> : <List className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-border/50 px-4 pb-4 pt-2 md:hidden" aria-label="Mobile Navigation">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-base text-foreground hover:bg-muted/40">{n.label}</Link>
          ))}
          <button type="button" onClick={() => navigate('/auth')} className="mt-1 block w-full rounded-xl px-3 py-3 text-left text-base text-foreground hover:bg-muted/40">Anmelden</button>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/50">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
        <div>
          <FeyrnLogo size="md" asLink={false} />
          <p className="mt-2 text-sm text-muted-foreground">Entdecke, was gerade abgeht.</p>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold">Feyrn</p>
          <ul className="space-y-1.5 text-muted-foreground">
            <li><Link to="/unternehmen" className="hover:text-foreground">Unternehmen</Link></li>
            <li><Link to="/blog" className="hover:text-foreground">Blog</Link></li>
            <li><Link to="/business" className="hover:text-foreground">Für Venues</Link></li>
            <li><Link to="/beta" className="hover:text-foreground">Beta testen</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold">Hilfe & Rechtliches</p>
          <ul className="space-y-1.5 text-muted-foreground">
            <li><Link to="/support" className="hover:text-foreground">Support</Link></li>
            <li><a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-foreground">{CONTACT_EMAIL}</a></li>
            <li><Link to="/impressum" className="hover:text-foreground">Impressum</Link></li>
            <li><Link to="/datenschutz" className="hover:text-foreground">Datenschutz</Link></li>
            <li><Link to="/agb" className="hover:text-foreground">AGB</Link></li>
          </ul>
        </div>
      </div>
      <p className="pb-8 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Feyrn</p>
    </footer>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dark min-h-[100dvh] bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.18),transparent_55%)]" />
      <div className="relative">
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </div>
    </div>
  );
}

export const SectionTitle = ({ eyebrow, title, text }: { eyebrow?: string; title: string; text?: string }) => (
  <div className="max-w-2xl">
    {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>}
    <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
    {text && <p className="mt-3 text-muted-foreground">{text}</p>}
  </div>
);
