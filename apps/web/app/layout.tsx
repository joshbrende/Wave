import { ClerkProvider } from '@clerk/nextjs';
import { shadcn } from '@clerk/ui/themes';
import type { Metadata } from 'next';
import { DM_Sans, Space_Grotesk } from 'next/font/google';
import { PlayerProvider } from '@/src/components/PlayerProvider';
import { ThemeProvider, themeInitScript } from '@/src/components/ThemeProvider';
import { waveClerkAppearance } from '@/src/lib/clerk-appearance';
import './globals.css';

const display = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-display-loaded',
});

const body = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-body-loaded',
});

export const metadata: Metadata = {
  title: 'Wave',
  description: 'AI music streaming — Discover, charts, and creator commissions',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${display.variable} ${body.variable} font-sans`}>
        <ThemeProvider>
          <ClerkProvider
            appearance={{
              theme: shadcn,
              ...waveClerkAppearance,
            }}
          >
            <PlayerProvider>{children}</PlayerProvider>
          </ClerkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
