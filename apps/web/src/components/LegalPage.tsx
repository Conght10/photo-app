import { legalChrome, type LegalDoc } from '../content/legal-types';
import { fillPlaceholders, legalVersion, siteConfig } from '../content/site';
import { formatViDate } from '../lib/format-date';
import { StaticShell } from './StaticShell';

/** Trang pháp lý dựng từ file nội dung. Banner bản nháp bật/tắt bằng `siteConfig.legalDraft`. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const c = legalChrome;
  return (
    <StaticShell>
      <h1 className="mt-4 font-display text-titleLong leading-9">{doc.title}</h1>
      {siteConfig.legalDraft ? (
        <div
          role="note"
          className="mt-4 rounded-inner border border-claimedCard-border bg-claimedCard-bg p-4"
        >
          <p className="font-bold text-status-warning-fg">{c.draftBanner}</p>
          <p className="mt-1 text-sm font-medium text-neutral-800">{c.draftBannerDetail}</p>
        </div>
      ) : null}
      <p className="mt-3 text-sm font-medium tabular-nums text-neutral-600">
        {c.versionLabel} {legalVersion.version} · {c.effectiveLabel}{' '}
        {formatViDate(legalVersion.effectiveDate)}
      </p>
      {doc.intro.map((p) => (
        <p key={p} className="mt-3 leading-relaxed text-neutral-800">
          {fillPlaceholders(p)}
        </p>
      ))}
      <nav aria-label={c.tocLabel} className="card-soft mt-6 p-4">
        <p className="font-bold">{c.tocLabel}</p>
        <ol className="mt-1 space-y-0.5 text-sm">
          {doc.sections.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex min-h-touch items-center text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                {s.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {doc.sections.map((s) => (
        <section key={s.id} aria-labelledby={s.id} className="mt-6">
          <h2 id={s.id} className="scroll-mt-4 text-lg font-bold">
            {s.heading}
          </h2>
          {s.paragraphs?.map((p) => (
            <p key={p} className="mt-2 leading-relaxed text-neutral-800">
              {fillPlaceholders(p)}
            </p>
          ))}
          {s.items ? (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-neutral-800">
              {s.items.map((i) => (
                <li key={i}>{fillPlaceholders(i)}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </StaticShell>
  );
}
