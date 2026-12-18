import type { Metadata } from 'next';
import { StaticShell } from '../../src/components/StaticShell';
import { deleteAccountContent as c } from '../../src/content/delete-account';
import { contactEmail, siteConfig } from '../../src/content/site';

export const metadata: Metadata = { title: c.title };

function Block({ heading, items }: { heading: string; items: readonly string[] }) {
  return (
    <div className="mt-4">
      <h3 className="font-bold">{heading}</h3>
      <ul className="mt-1 list-disc space-y-1.5 pl-5 text-neutral-800">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

// Trang xoá tài khoản ngoài app (Google Play). Không có đăng nhập web: yêu cầu qua email (docs/15 §5).
export default function DeleteAccountPage() {
  const email = contactEmail();
  const hasEmail = Boolean(siteConfig.contactEmail);
  const mailto = `mailto:${email}?subject=${encodeURIComponent(c.outside.subject)}`;
  return (
    <StaticShell>
      <h1 className="mt-4 font-display text-titleLong leading-9">{c.title}</h1>
      <p className="mt-3 leading-relaxed text-neutral-800">{c.intro}</p>

      <section aria-labelledby="in-app" className="card-soft mt-6 p-4">
        <h2 id="in-app" className="text-lg font-bold">
          {c.inApp.heading}
        </h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-neutral-800">
          {c.inApp.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-2 text-sm font-medium text-neutral-600">{c.inApp.note}</p>
      </section>

      <section aria-labelledby="outside" className="card-soft mt-4 p-4">
        <h2 id="outside" className="text-lg font-bold">
          {c.outside.heading}
        </h2>
        <p className="mt-2 text-neutral-800">{c.outside.intro}</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-neutral-800">
          {c.outside.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <p className="mt-3 font-semibold">
          {c.outside.emailLabel}:{' '}
          {hasEmail ? (
            <a
              href={mailto}
              className="text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              {email}
            </a>
          ) : (
            <span>{email}</span>
          )}
        </p>
        {hasEmail ? null : (
          <p className="mt-1 text-sm font-medium text-neutral-600">{c.outside.emailPending}</p>
        )}
        <p className="mt-3 text-sm font-medium text-neutral-600">{c.outside.after}</p>
      </section>

      <section aria-labelledby="what" className="mt-8">
        <h2 id="what" className="text-lg font-bold">
          {c.whatHappens.heading}
        </h2>
        <Block heading={c.whatHappens.immediate.heading} items={c.whatHappens.immediate.items} />
        <Block heading={c.whatHappens.deleted.heading} items={c.whatHappens.deleted.items} />
        <Block heading={c.whatHappens.retained.heading} items={c.whatHappens.retained.items} />
      </section>

      <section aria-labelledby="warn" className="mt-8">
        <h2 id="warn" className="text-lg font-bold">
          {c.warnings.heading}
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-neutral-800">
          {c.warnings.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="customers" className="mt-8">
        <h2 id="customers" className="text-lg font-bold">
          {c.customers.heading}
        </h2>
        <p className="mt-2 leading-relaxed text-neutral-800">{c.customers.body}</p>
      </section>
    </StaticShell>
  );
}
