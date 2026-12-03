'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Button } from './button';

/** Dark/light toggle. Renders a stable placeholder until mounted to avoid a hydration flash. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme !== 'light';
  const nextTheme = isDark ? 'light' : 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={mounted ? `Switch to ${nextTheme} theme` : 'Toggle theme'}
      title={mounted ? `Switch to ${nextTheme} theme` : undefined}
      onClick={() => setTheme(nextTheme)}
      disabled={!mounted}
    >
      {mounted && !isDark ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}
