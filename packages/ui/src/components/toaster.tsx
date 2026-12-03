'use client';

import { Toaster as Sonner } from 'sonner';
import type { ComponentProps } from 'react';

export function Toaster(props: ComponentProps<typeof Sonner>) {
  return (
    <Sonner
      theme="system"
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border border-line bg-surface text-fg shadow-soft',
          description: 'text-muted',
          actionButton: 'bg-accent text-accent-ink',
        },
      }}
      {...props}
    />
  );
}
