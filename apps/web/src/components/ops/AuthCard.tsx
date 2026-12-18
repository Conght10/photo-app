import type { ReactNode } from 'react';

export function AuthCard({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="backdrop-customer grid min-h-screen place-items-center p-6">
      <div className="card-soft w-full max-w-md p-6">
        <p className="text-eyebrow">{eyebrow}</p>
        <h1 className="mt-1 font-display text-2xl text-neutral-900">{title}</h1>
        <div className="mt-4">{children}</div>
      </div>
    </main>
  );
}

export const inputClass =
  'mt-1 block min-h-touch w-full rounded-inner bg-secondary px-4 text-base text-neutral-900 focus:outline focus:outline-2 focus:outline-accent';
export const primaryButton =
  'min-h-touch w-full rounded-pill bg-ink px-6 font-bold text-white disabled:opacity-50';
