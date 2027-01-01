import React from 'react';
import { cn } from '@/shared/lib/cn';

interface TestIntroProps {
  className?: string;
}

const TestIntro: React.FC<TestIntroProps> = ({ className = '' }) => {
  return (
    <h1 className={cn('text-center text-sm text-muted-foreground', className)}>
      Practice your typing speed.
    </h1>
  );
};

export default TestIntro;
