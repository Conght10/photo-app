import type { Metadata } from 'next';
import { LegalPage } from '../../src/components/LegalPage';
import { privacyDoc } from '../../src/content/privacy';

export const metadata: Metadata = { title: privacyDoc.title };

export default function PrivacyPage() {
  return <LegalPage doc={privacyDoc} />;
}
