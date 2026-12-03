import Link from 'next/link';
import { Button, Logo, ThemeToggle } from '@vinxa/ui';

const LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/extension', label: 'Install' },
];

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[color-mix(in_srgb,var(--bg)_85%,transparent)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="Vinxa Live home">
          <Logo />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-pill px-3 py-2 text-sm text-muted transition-colors hover:bg-surface2 hover:text-fg"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button variant="secondary" size="sm" asChild>
            <Link href="/app">Open dashboard</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
