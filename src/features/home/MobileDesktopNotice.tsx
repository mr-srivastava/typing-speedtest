import React from 'react';
import { Laptop } from '@/shared/ui/illustrations';
import { cn } from '@/shared/lib/cn';

interface MobileDesktopNoticeProps {
  isReady: boolean;
  /** The user's stats; empty when no test has been saved on this device. */
  children: React.ReactNode;
}

/** Touch-only screens cannot take the test, so they show progress instead. */
const MobileDesktopNotice: React.FC<MobileDesktopNoticeProps> = ({ isReady, children }) => {
  return (
    <section
      className={cn(
        'mx-auto flex w-full max-w-md flex-col items-center gap-3 px-6 pb-8',
        children ? 'pt-5' : 'pt-16',
      )}
      aria-labelledby="desktop-only-heading"
    >
      <Laptop className={children ? 'w-36' : 'w-56'} />
      <h1 id="desktop-only-heading" className="text-xl font-semibold tracking-tight">
        Take the test on a laptop
      </h1>
      <p className="text-sm text-muted-foreground">It needs a real keyboard.</p>
      {children ? (
        <div className="mt-3 flex w-full flex-col gap-3">
          <h2 className="text-sm font-semibold">Your stats</h2>
          {children}
        </div>
      ) : isReady ? (
        <p className="mt-3 w-full rounded-lg bg-popover px-4.5 py-4 text-center text-sm leading-6 text-muted-foreground">
          No tests on this device yet. Your stats appear here after your first one.
        </p>
      ) : null}
    </section>
  );
};

export default MobileDesktopNotice;
