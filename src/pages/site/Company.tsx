import { useNavigate } from 'react-router-dom';
import { Target, Eye, MapPin, ArrowRight } from '@phosphor-icons/react';
import { SiteLayout, SectionTitle, useSiteTitle } from '@/components/site/SiteLayout';
import { COMPANY, mailto } from '@/content/company';

export default function Company() {
  useSiteTitle('Unternehmen – Feyrn');
  const navigate = useNavigate();
  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-4 pb-10 pt-16 sm:px-6 sm:pt-20">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Unternehmen</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{COMPANY.headline}</h1>
        <p className="mt-5 text-lg text-muted-foreground">{COMPANY.intro}</p>
      </section>
      <section className="mx-auto grid max-w-4xl gap-4 px-4 py-6 sm:grid-cols-2 sm:px-6">
        {[{ icon: Target, ...COMPANY.mission }, { icon: Eye, ...COMPANY.vision }].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-3xl border border-border/60 bg-card/40 p-6">
            <Icon weight="duotone" className="h-8 w-8 text-primary" />
            <h2 className="mt-4 text-xl font-semibold">{title}</h2>
            <p className="mt-2 text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <SectionTitle title="Wofür wir stehen" />
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {COMPANY.values.map((v) => (
            <div key={v.title} className="rounded-3xl border border-border/60 bg-card/40 p-5">
              <h3 className="font-semibold">{v.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{v.text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 to-pink-500/10 p-6 sm:p-8">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> Zuhause in {COMPANY.basedIn}</p>
          <h2 className="mt-3 text-2xl font-bold">Jetzt in {COMPANY.cities.join(', ')}</h2>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => navigate('/auth?tab=register')} className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-pink-500 px-5 py-3 font-semibold text-primary-foreground">Feyrn ausprobieren <ArrowRight className="h-5 w-5" /></button>
            <a href={mailto('Anfrage über feyrn.de/unternehmen')} className="rounded-2xl border border-border/70 px-5 py-3 font-semibold hover:bg-muted/40">Kontakt aufnehmen</a>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
