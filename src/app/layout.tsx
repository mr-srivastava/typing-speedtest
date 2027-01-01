import type { Metadata } from 'next';
import { Epilogue, Kanit } from 'next/font/google';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { SessionProvider } from '@/modules/session/session-provider';
import './globals.css';

import { cn } from '@/shared/lib/cn';

const epilogue = Epilogue({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-epilogue',
});

const kanit = Kanit({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-kanit',
});

export const metadata: Metadata = {
  title: 'Octane Type: typing speed test',
  description: 'Test your typing speed and see which keys you miss.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={cn(
          'min-h-screen bg-background antialiased',
          epilogue.variable,
          kanit.variable,
          epilogue.className,
        )}
      >
        <ThemeProvider>
          <SessionProvider>{children}</SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
