'use client';

import { MoonIcon, SunIcon } from '@radix-ui/react-icons';
import { useTheme } from 'next-themes';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';
import { size } from '@/shared/lib/tokens';

/** Follows the system theme until the user picks light or dark. */
export default function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className={cn('relative', className)}
      // The server cannot know the theme, so the label does not name it.
      aria-label="Toggle light or dark theme"
    >
      <SunIcon
        className={`${size.icon} opacity-100 transition-opacity duration-ui ease-out dark:opacity-0`}
      />
      <MoonIcon
        className={`absolute ${size.icon} opacity-0 transition-opacity duration-ui ease-out dark:opacity-100`}
      />
    </Button>
  );
}
