import type { KeyboardEvent } from 'react';

/** Props that make a board object a button for the mouse, Enter and Space (audit L6). */
export const pressable = (label: string, act: () => void) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': label,
  onClick: act,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      act();
    }
  },
});
