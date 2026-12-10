import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Noto_Serif } from 'next/font/google';
import './globals.css';
import { layoutStrings } from '../src/strings/layout';

// next/font tự host file font lúc build → không cần nới CSP cho fonts.googleapis.com.
const body = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});
const display = Noto_Serif({
  subsets: ['latin', 'vietnamese'],
  weight: ['600'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = { title: 'Shotbook', description: layoutStrings.description };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
