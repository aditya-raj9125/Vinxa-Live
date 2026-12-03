'use client';

import { Command } from 'cmdk';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
  placeholder?: string;
  label?: string;
}

/** ⌘K shell. Callers render CommandPaletteItem/Group/List contents as children. */
export function CommandPalette({
  open,
  onOpenChange,
  children,
  placeholder = 'Search meetings and actions…',
  label = 'Command palette',
}: CommandPaletteProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[color-mix(in_srgb,var(--navy-b)_70%,transparent)] backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[15%] z-50 w-[min(92vw,40rem)] -translate-x-1/2 rounded-lg border border-line bg-surface shadow-soft focus:outline-none">
          <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Type to search, use arrow keys to navigate and Enter to open.
          </DialogPrimitive.Description>
          <Command label={label} className="flex flex-col">
            <Command.Input
              autoFocus
              placeholder={placeholder}
              className="h-12 w-full border-b border-line bg-transparent px-4 text-sm text-fg placeholder:text-muted focus:outline-none"
            />
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-sm text-muted">
                No results.
              </Command.Empty>
              {children}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
