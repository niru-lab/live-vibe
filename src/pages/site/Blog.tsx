import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Newspaper } from '@phosphor-icons/react';
import { SiteLayout, useSiteTitle } from '@/components/site/SiteLayout';
import { findPost, publishedPosts, upcomingPosts } from '@/content/blog';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });

export function BlogIndex() {
  useSiteTitle('Blog – Feyrn');
  const posts = publishedPosts();
  const upcoming = upcomingPosts();
  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-4 pb-6 pt-16 sm:px-6 sm:pt-20">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Blog</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Tipps rund ums Feiern</h1>
        <p className="mt-4 text-lg text-muted-foreground">Party-Ideen, Nightlife-Guides und Neues von Feyrn.</p>
      </section>
      <section className="mx-auto grid max-w-4xl gap-4 px-4 py-8 sm:px-6" data-testid="blog-list">
        {posts.map((p) => (
          <Link key={p.slug} to={`/blog/${p.slug}`} className="group rounded-3xl border border-border/60 bg-card/40 p-6 hover:border-primary/50">
            <p className="text-xs font-semibold text-primary">{p.category} · {fmtDate(p.date)}</p>
            <h2 className="mt-2 text-2xl font-semibold group-hover:underline">{p.title}</h2>
            <p className="mt-2 text-muted-foreground">{p.excerpt}</p>
            <p className="mt-3 text-xs text-muted-foreground">{p.readingMinutes} Min. Lesezeit</p>
          </Link>
        ))}
        {upcoming.length > 0 && (
          <>
            <h2 className="mt-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Bald hier</h2>
            {upcoming.map((p) => (
              <div key={p.slug} className="rounded-3xl border border-dashed border-border/70 bg-card/20 p-6">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Newspaper className="h-4 w-4" /> {p.category}</p>
                <h3 className="mt-2 text-xl font-semibold">{p.title}</h3>
                <p className="mt-2 text-muted-foreground">{p.excerpt}</p>
              </div>
            ))}
          </>
        )}
      </section>
    </SiteLayout>
  );
}

export function BlogPostPage() {
  const { slug } = useParams();
  const post = findPost(slug);
  useSiteTitle(post ? `${post.title} – Feyrn Blog` : 'Artikel nicht gefunden – Feyrn');
  return (
    <SiteLayout>
      <article className="mx-auto max-w-2xl px-4 pb-16 pt-12 sm:px-6">
        <Link to="/blog" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Alle Artikel</Link>
        {!post ? (
          <div className="py-16">
            <h1 className="text-3xl font-bold">Diesen Artikel gibt es (noch) nicht.</h1>
            <p className="mt-3 text-muted-foreground">Schau im Blog, was schon online ist.</p>
          </div>
        ) : (
          <>
            <p className="mt-8 text-xs font-semibold text-primary">{post.category} · {fmtDate(post.date)} · {post.readingMinutes} Min.</p>
            <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight">{post.title}</h1>
            <p className="mt-4 text-lg text-muted-foreground">{post.excerpt}</p>
            <div className="mt-8 space-y-4 text-[17px] leading-relaxed text-foreground/90">
              {post.body.map((block, i) =>
                block.startsWith('## ') ? <h2 key={i} className="pt-4 text-2xl font-semibold text-foreground">{block.slice(3)}</h2>
                : block.startsWith('- ') ? <p key={i} className="pl-5 before:-ml-4 before:mr-2 before:content-['•']">{block.slice(2)}</p>
                : <p key={i}>{block}</p>,
              )}
            </div>
          </>
        )}
      </article>
    </SiteLayout>
  );
}
