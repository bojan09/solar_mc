import type { Metadata, Viewport } from 'next';
import './globals.css';
import { getLang } from '@/lib/i18n';

export const metadata: Metadata = {
  title: { default: 'SolarOps', template: '%s · SolarOps' },
  description: 'Solar plant maintenance: plants, equipment, faults, work orders and stock.',
  icons: { icon: '/logo.svg' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0369a1' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
