import Link from 'next/link';
import { notFoundStrings as s } from '../src/strings/not-found';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl p-6 text-center">
      <h1 className="text-2xl font-bold">{s.title}</h1>
      <p className="mt-3 text-neutral-600">{s.body}</p>
      <Link className="mt-5 inline-flex min-h-touch items-center text-primary" href="/">
        {s.home}
      </Link>
    </main>
  );
}
