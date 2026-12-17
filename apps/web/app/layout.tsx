import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { layoutStrings } from '../src/strings/layout';

// Hai họ font (ADR-020): Jakarta chỉ cho tiêu đề/eyebrow/số chính, nội dung dùng font hệ thống.
// next/font tự host file lúc build → không nới CSP.
const display = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['700', '800'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = { title: 'Shotbook', description: layoutStrings.description };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={display.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
