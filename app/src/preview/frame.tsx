import type { ReactNode } from 'react';

/** On the phone this is a pass-through; the web preview (frame.web.tsx) draws an iPhone's safe areas. */
export function PreviewFrame({ children }: { children: ReactNode }) {
  return children;
}
