import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Khu vận hành không được lập chỉ mục (kèm header X-Robots-Tag ở proxy.ts) và không có analytics.
export const metadata: Metadata = {
  title: 'Shotbook · Vận hành',
  robots: { index: false, follow: false, nocache: true },
};

export default function OpsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
