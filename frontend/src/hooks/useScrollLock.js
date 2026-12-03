import { useLayoutEffect } from 'react';

let locks = 0;
let previousOverflow;

export function useScrollLock(active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    if (locks++ === 0) {
      previousOverflow = root.style.overflow;
      root.style.overflow = 'hidden';
    }
    return () => {
      if (--locks === 0) root.style.overflow = previousOverflow;
    };
  }, [active]);
}
