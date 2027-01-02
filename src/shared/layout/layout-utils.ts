/**
 * Layout recipes composed from design tokens.
 */

import { pad, space, width } from '@/shared/lib/tokens';

export const layoutClasses = {
  flexCenter: 'flex items-center justify-center',
  flexBetween: 'flex items-center justify-between',
  flexStart: 'flex items-center',

  containerPadding: pad.page,

  pageShell: 'h-dvh w-full bg-background relative flex flex-col antialiased overflow-hidden',
  contentShell: `mx-auto w-full ${width.content}`,

  gap2: space.inline,
} as const;
