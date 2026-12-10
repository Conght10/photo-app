import type { Metadata } from 'next';
import './globals.css';
import { layoutStrings } from '../src/strings/layout';

export const metadata: Metadata = { title: 'Shotbook', description: layoutStrings.description };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
