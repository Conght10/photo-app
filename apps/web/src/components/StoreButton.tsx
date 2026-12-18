import { landingContent } from '../content/landing';
import { siteConfig } from '../content/site';

/** CTA tải app. Chưa có link Google Play → hiển thị "Sắp có trên Google Play" (không phải nút bấm). */
export function StoreButton({ url = siteConfig.playStoreUrl }: { url?: string }) {
  const c = landingContent.cta;
  if (url)
    return (
      <a
        href={url}
        rel="noopener"
        className="inline-flex h-14 items-center justify-center rounded-pill bg-ink px-8 font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:bg-inkPressed"
      >
        {c.install}
      </a>
    );
  return (
    <div>
      <p className="inline-flex h-14 items-center rounded-pill border border-divider bg-secondary px-8 font-bold text-accent">
        {c.soon}
      </p>
      <p className="mt-2 text-sm font-medium text-neutral-600">{c.soonHint}</p>
    </div>
  );
}
