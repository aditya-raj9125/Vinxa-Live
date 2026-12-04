'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Logo, ThemeToggle } from '@vinxa/ui';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/#how-it-works', label: 'Product' },
  { href: '/extension', label: 'Extension' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/#faq', label: 'FAQs' },
];

export function SiteNav() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <div className="w-full border-b border-line bg-surface2/90 px-4 py-2 text-center text-xs text-muted">
        <span>
          Vinxa Live captures Google Meet, Teams, and Zoom-web without a bot joining your call.{' '}
        </span>
        <Link href="/extension" className="font-semibold text-fg underline decoration-accent decoration-2 underline-offset-2 hover:text-accent">
          Install Extension →
        </Link>
      </div>

      <header className="sticky top-3 z-40 mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-10">
        <div className="flex h-12 items-center justify-between gap-4 rounded-full border border-line bg-surface/90 px-4 text-fg shadow-md backdrop-blur-md">
          <Link href="/" aria-label="Vinxa Live home" className="flex shrink-0 items-center gap-2">
            <Logo />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => {
              const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-xs font-medium transition-colors ${
                    active ? 'font-semibold text-fg' : 'text-muted hover:text-fg'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              href="/app"
              className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-ink transition-transform duration-150 hover:-translate-y-0.5"
            >
              Dashboard
            </Link>
            <button
              type="button"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface2 text-fg md:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="mt-2 flex flex-col gap-1 rounded-2xl border border-line bg-surface/95 p-3 shadow-lg backdrop-blur-md md:hidden"
          >
            {NAV_LINKS.map((link) => {
              const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    active ? 'bg-surface2 font-semibold text-fg' : 'text-muted hover:bg-surface2 hover:text-fg'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>
    </>
  );
}
