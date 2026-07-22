import Link from 'next/link';
import { type ReactNode } from 'react';

export type LegalSection = {
  id: string;
  title: string;
  body: ReactNode;
};

export function LegalDocument({
  title,
  summary,
  lastUpdated,
  sections,
}: {
  title: string;
  summary: string;
  lastUpdated: string;
  sections: LegalSection[];
}) {
  return (
    <article className="mx-auto max-w-3xl">
      <header className="mb-10 border-b border-border pb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Wave</p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{summary}</p>
        <p className="mt-4 text-xs text-muted-foreground">Last updated: {lastUpdated}</p>
      </header>

      <nav className="mb-10 rounded-xl border border-border bg-muted/40 p-4 text-sm">
        <p className="mb-2 font-semibold">On this page</p>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="text-primary underline-offset-4 hover:underline">
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-10">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-8">
            <h2 className="font-display text-xl font-bold tracking-tight">{section.title}</h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
              {section.body}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-12 border-t border-border pt-6 text-sm text-muted-foreground">
        Questions? Contact{' '}
        <a href="mailto:legal@wave.audio" className="text-primary underline-offset-4 hover:underline">
          legal@wave.audio
        </a>
        . See also{' '}
        <Link href="/terms" className="text-primary underline-offset-4 hover:underline">
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">
          Privacy
        </Link>
        .
      </footer>
    </article>
  );
}
