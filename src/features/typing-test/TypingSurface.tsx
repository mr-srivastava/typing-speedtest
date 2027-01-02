'use client';

import { CursorArrowIcon } from '@radix-ui/react-icons';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  getCurrentWordSpanIndex,
  parseReferenceSpans,
  TYPING_SURFACE_VISIBLE_LINES,
  type TextSpan,
  typingSurfacePadding,
  typingSurfaceTypography,
} from '@/features/typing-test/typing-surface-utils';
import { getAccuracyColorClass } from '@/shared/layout/theme-display-utils';
import { cn } from '@/shared/lib/cn';
import { WakingKeyboard } from '@/shared/ui/illustrations';
import { motion as motionTokens, size } from '@/shared/lib/tokens';
import { alignInput, MARK } from '@/modules/typing-test';

interface TypingSurfaceProps {
  referenceText: string;
  input: string;
  onInputChange: (value: string) => void;
  readOnly: boolean;
  focusKey?: string;
  className?: string;
}

interface ReferenceSpanProps {
  span: TextSpan;
  index: number;
  /** Marks for the characters of this span typed so far. */
  marks: string;
  isCurrentWord: boolean;
  /** Position of the cursor within this span, if it is here. */
  caretOffset?: number;
  setSpanRef: (index: number, element: HTMLSpanElement | null) => void;
}

/**
 * Only the span receiving the current keystroke changes. Completed and future
 * spans keep stable primitive props, letting React skip their character trees.
 */
const ReferenceSpan = React.memo(function ReferenceSpan({
  span,
  index,
  marks,
  isCurrentWord,
  caretOffset,
  setSpanRef,
}: ReferenceSpanProps) {
  return (
    <span
      ref={(element) => setSpanRef(index, element)}
      className={cn(isCurrentWord && 'rounded bg-primary/10 px-0.5')}
    >
      {span.text.split('').map((char, charIndex) => {
        const mark = marks[charIndex];
        const className = mark
          ? getAccuracyColorClass(mark === MARK.correct)
          : isCurrentWord && charIndex === marks.length
            ? 'bg-primary/30 text-foreground'
            : 'text-muted-foreground';

        return (
          <span
            key={span.startIndex + charIndex}
            className={cn('relative', motionTokens.transitionColors, className)}
          >
            {charIndex === caretOffset ? (
              <span className="absolute inset-y-0 -left-px w-0.5 animate-caret-blink bg-primary" />
            ) : null}
            {char}
          </span>
        );
      })}
      {caretOffset === span.text.length ? (
        <span className="relative">
          <span className="absolute inset-y-0 -left-px w-0.5 animate-caret-blink bg-primary" />
        </span>
      ) : null}
    </span>
  );
});

interface LineScrollState {
  offsetPx: number;
  lineHeightPx: number;
}

const initialLineScrollState: LineScrollState = { offsetPx: 0, lineHeightPx: 0 };

const TypingSurface: React.FC<TypingSurfaceProps> = ({
  referenceText,
  input,
  onInputChange,
  readOnly,
  focusKey,
  className = '',
}) => {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const spanRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [isFocused, setIsFocused] = useState(true);
  const [lineScroll, setLineScroll] = useState<LineScrollState>(initialLineScrollState);

  const spans = useMemo(() => parseReferenceSpans(referenceText), [referenceText]);

  const { marks, cursor: cursorIndex } = useMemo(
    () => alignInput(referenceText, input),
    [referenceText, input],
  );
  const currentSpanIndex = getCurrentWordSpanIndex(spans, cursorIndex);
  const setSpanRef = useCallback((index: number, element: HTMLSpanElement | null) => {
    spanRefs.current[index] = element;
  }, []);

  useEffect(() => {
    if (!readOnly) {
      inputRef.current?.focus();
    }
  }, [readOnly, focusKey]);

  /** Focusing during keydown lets that same keystroke land in the typing area. */
  useEffect(() => {
    if (readOnly) return;

    function focusOnTyping(event: KeyboardEvent) {
      const { key, metaKey, ctrlKey, altKey } = event;
      if (key.length !== 1 || key === ' ' || metaKey || ctrlKey || altKey) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      inputRef.current?.focus();
    }

    window.addEventListener('keydown', focusOnTyping);
    return () => window.removeEventListener('keydown', focusOnTyping);
  }, [readOnly]);

  /**
   * Keeps the reference text clipped to a fixed number of lines: measures which
   * row the active word sits on from the rendered spans, then translates the
   * whole block up by whole line-heights so the active line becomes the top
   * visible row — completed lines scroll out, new ones scroll in underneath.
   *
   * The transformed block itself carries no padding (that lives on a
   * non-transformed wrapper), so the first span's offsetTop is just line-box
   * leading — line math stays exact and no sliver of the previous line bleeds
   * into the window.
   */
  const recalcLineScroll = useCallback(() => {
    const firstSpan = spanRefs.current[0];
    const currentSpan = spanRefs.current[currentSpanIndex];
    if (!firstSpan || !currentSpan) return;

    const firstRowTop = firstSpan.offsetTop;
    const secondRowSpan = spanRefs.current.find((el) => !!el && el.offsetTop > firstRowTop);
    const lineHeightPx = secondRowSpan
      ? secondRowSpan.offsetTop - firstRowTop
      : currentSpan.offsetHeight;

    if (lineHeightPx <= 0) return;

    const rowIndex = Math.round((currentSpan.offsetTop - firstRowTop) / lineHeightPx);
    const offsetPx = Math.max(0, rowIndex) * lineHeightPx;

    setLineScroll((previous) =>
      previous.offsetPx === offsetPx && previous.lineHeightPx === lineHeightPx
        ? previous
        : { offsetPx, lineHeightPx },
    );
  }, [currentSpanIndex]);

  useLayoutEffect(() => {
    recalcLineScroll();
  }, [recalcLineScroll, focusKey]);

  useEffect(() => {
    window.addEventListener('resize', recalcLineScroll);
    return () => window.removeEventListener('resize', recalcLineScroll);
  }, [recalcLineScroll]);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
  };

  const windowHeightPx =
    lineScroll.lineHeightPx > 0
      ? lineScroll.lineHeightPx * TYPING_SURFACE_VISIBLE_LINES
      : undefined;

  const showFocusHint = !isFocused && !readOnly;
  const showCaret = isFocused && !readOnly;

  // The drawn cursor is always at the end of the input, so typing must happen there too.
  const keepCursorAtEnd = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const { selectionStart, selectionEnd, value } = e.currentTarget;
    // No selections either: typing over one would log every character after it again.
    if (selectionStart !== value.length || selectionEnd !== value.length) {
      e.currentTarget.setSelectionRange(value.length, value.length);
    }
  };

  return (
    <div className={cn('relative', className)}>
      {showFocusHint ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 rounded-lg bg-popover px-8 pt-3 pb-4 [--figure-ground:hsl(var(--popover))]">
            <WakingKeyboard className="w-52" />
            <p className="flex items-center gap-2 text-sm text-foreground">
              <CursorArrowIcon className="h-4 w-4 text-primary" aria-hidden />
              Click here or start typing to continue
            </p>
          </div>
        </div>
      ) : null}
      <div
        className={cn(
          typingSurfacePadding,
          'transition-[filter,opacity] duration-ui ease-out',
          showFocusHint && 'opacity-50 blur-[6px]',
        )}
      >
        <div
          className={cn('relative overflow-hidden', !windowHeightPx && size.typingMin)}
          style={windowHeightPx ? { height: windowHeightPx } : undefined}
        >
          <div
            className={cn(
              'typing-face pointer-events-none select-none whitespace-pre-wrap break-words',
              motionTokens.transitionUi,
              typingSurfaceTypography,
            )}
            style={{ transform: `translateY(-${lineScroll.offsetPx}px)` }}
            aria-hidden
          >
            {spans.map((span, spanIndex) => (
              <ReferenceSpan
                key={`${span.startIndex}-${span.text}`}
                span={span}
                index={spanIndex}
                marks={marks.slice(span.startIndex, span.startIndex + span.text.length)}
                isCurrentWord={!span.isWhitespace && spanIndex === currentSpanIndex}
                caretOffset={
                  showCaret &&
                  cursorIndex >= span.startIndex &&
                  (cursorIndex < span.startIndex + span.text.length ||
                    (spanIndex === spans.length - 1 && cursorIndex === referenceText.length))
                    ? cursorIndex - span.startIndex
                    : undefined
                }
                setSpanRef={setSpanRef}
              />
            ))}
          </div>
        </div>
      </div>

      <textarea
        ref={inputRef}
        value={input}
        // Undo would put deleted text back and log it as new keystrokes.
        onChange={(e) => {
          if ((e.nativeEvent as InputEvent).inputType?.startsWith('history')) return;
          onInputChange(e.target.value);
        }}
        readOnly={readOnly}
        onPaste={handlePaste}
        onDrop={(e) => e.preventDefault()}
        // The passage is one line of words, so Enter has nothing to match.
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
        onSelect={keepCursorAtEnd}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        aria-label="Typing area"
        className={cn(
          'absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent',
          'typing-face text-transparent caret-transparent',
          'focus:outline-none focus-visible:ring-0',
          typingSurfaceTypography,
          typingSurfacePadding,
        )}
      />
    </div>
  );
};

export default TypingSurface;
