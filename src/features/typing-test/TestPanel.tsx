import React from 'react';
import TestToolbar from '@/features/typing-test/TestToolbar';
import TestSettingsBar from '@/features/typing-test/TestSettingsBar';
import TypingSurface from '@/features/typing-test/TypingSurface';
import {
  calculateCharacterAccuracy,
  deriveLiveTypingAnalytics,
  type TestConfig,
} from '@/modules/typing-test';
import { cn } from '@/shared/lib/cn';
import { EmptyTypeTray } from '@/shared/ui/illustrations';
import { useTypingTestActions, useTypingTestState } from './typing-test-react';

interface TestPanelProps {
  config: TestConfig;
  onConfigChange: (next: TestConfig) => void;
  onRestart: () => void;
  className?: string;
}

const TestPanel: React.FC<TestPanelProps> = ({
  config,
  onConfigChange,
  onRestart,
  className = '',
}) => {
  const state = useTypingTestState();
  const analytics = deriveLiveTypingAnalytics(state);
  const { setInput } = useTypingTestActions();
  const started = state.phase === 'active' || state.phase === 'finished';
  const finished = state.phase === 'finished';
  const elapsed = Math.floor(state.elapsedSeconds);
  const timer = state.mode === 'time' ? state.timerRemaining : elapsed;
  const timerDuration = state.mode === 'time' ? state.timerDuration : elapsed;

  return (
    <div className={cn('flex w-full flex-col gap-1', className)}>
      <TestSettingsBar
        config={config}
        onConfigChange={onConfigChange}
        disabled={started}
        className="mb-6"
      />
      <TestToolbar
        timer={timer}
        timerDuration={timerDuration}
        mode={state.mode}
        targetWordCount={state.mode === 'words' ? config.wordCount : undefined}
        phase={state.phase}
        onRestart={onRestart}
        wpm={analytics.wpm}
        accuracy={calculateCharacterAccuracy(analytics.correctChars, analytics.typedChars)}
        correctWords={state.correctWordCount}
      />
      {state.phase === 'error' ? (
        <div className="mt-2 flex h-48 items-center justify-center">
          <EmptyTypeTray className="w-72" />
        </div>
      ) : (
        <TypingSurface
          referenceText={state.referenceText}
          input={state.input}
          onInputChange={setInput}
          readOnly={finished || state.phase === 'loading'}
          focusKey={state.referenceText}
          className="mt-2"
        />
      )}
    </div>
  );
};

export default TestPanel;
