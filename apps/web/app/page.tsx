import type { Metadata } from 'next';
import { StaticShell } from '../src/components/StaticShell';
import { StoreButton } from '../src/components/StoreButton';
import { landingContent as c } from '../src/content/landing';

export const metadata: Metadata = {
  title: c.meta.title,
  description: c.meta.description,
  openGraph: { title: c.meta.title, description: c.meta.description, type: 'website' },
};

// UI: trang giới thiệu cho thợ (cùng tinh thần M1, docs/05): không số liệu/đánh giá giả, không hứa tính năng chưa có.
export default function LandingPage() {
  return (
    <StaticShell>
      <section className="mt-6">
        <p className="text-eyebrow">{c.eyebrow}</p>
        <h1 className="mt-2 font-display text-title leading-10">{c.title}</h1>
        <p className="mt-3 text-lg font-medium leading-relaxed text-neutral-800">{c.subtitle}</p>
        <div className="mt-6">
          <StoreButton />
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="mt-10">
        <h2 id="steps-heading" className="text-section-label">
          {c.stepsHeading}
        </h2>
        <ol className="mt-3 space-y-3">
          {c.steps.map((step, i) => (
            <li key={step.title} className="card-soft flex gap-4 p-4">
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-pill bg-ink font-display text-white"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-bold">{step.title}</h3>
                <p className="mt-1 font-medium text-neutral-600">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="honest-heading" className="mt-10">
        <h2 id="honest-heading" className="text-section-label">
          {c.honestHeading}
        </h2>
        <ul className="card-soft mt-3 list-disc space-y-2 p-4 pl-9 font-medium text-neutral-800">
          {c.honest.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </StaticShell>
  );
}
