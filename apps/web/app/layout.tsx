import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { layoutStrings } from '../src/strings/layout';

// Một họ font cho cả sản phẩm (ADR-017). next/font tự host file lúc build → không nới CSP.
const sans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = { title: 'Shotbook', description: layoutStrings.description };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={sans.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
