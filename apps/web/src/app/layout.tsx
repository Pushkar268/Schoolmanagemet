import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Geist } from 'next/font/google';
import { appName } from '@school/ui';
import { AutoSignOut } from '@/components/auto-sign-out';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });

export const metadata: Metadata = {
  title: appName,
  description: 'Admissions, fees, attendance and academics for your school',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* Reads the path; outside Suspense it would block prerendering. */}
        <Suspense fallback={null}>
          <AutoSignOut />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
