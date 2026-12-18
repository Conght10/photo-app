import type { Metadata } from 'next';
import { LegalPage } from '../../src/components/LegalPage';
import { termsDoc } from '../../src/content/terms';

export const metadata: Metadata = { title: termsDoc.title };

export default function TermsPage() {
  return <LegalPage doc={termsDoc} />;
}
