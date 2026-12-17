import Link from 'next/link';
import { notFoundStrings as s } from '../src/strings/not-found';

export default function NotFound() {
  return (
    <main className="backdrop-customer grid min-h-screen place-items-center p-6 text-center">
      <div className="card-soft w-full max-w-xl p-6">
        <h1 className="font-display text-titleLong leading-9">{s.title}</h1>
        <p className="mt-3 font-medium text-neutral-600">{s.body}</p>
        <Link
          className="mt-5 inline-flex h-11 items-center rounded-pill bg-ink px-6 font-bold text-white"
          href="/"
        >
          {s.home}
        </Link>
      </div>
    </main>
  );
}
