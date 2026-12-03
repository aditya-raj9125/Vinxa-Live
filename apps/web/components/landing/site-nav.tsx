'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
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

  return (
    <>
      <div className="w-full bg-neutral-950 px-4 py-2 text-center text-xs text-neutral-300">
        <span>
          Vinxa Live captures Google Meet, Teams, and Zoom-web without a bot joining your call.{' '}
        </span>
        <Link href="/extension" className="font-medium text-teal-400 hover:underline">
          Install Extension →
        </Link>
      </div>

      <header className="sticky top-3 z-40 mx-auto w-full max-w-4xl px-4">
        <div className="flex h-12 items-center justify-between gap-4 rounded-full border border-neutral-800 bg-neutral-950/95 px-4 text-neutral-100 shadow-lg backdrop-blur">
          <Link href="/" aria-label="Vinxa Live home" className="flex items-center gap-2">
            <Logo />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-5 md:flex">
            {NAV_LINKS.map((link) => {
              const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-xs font-medium transition-colors ${
                    active ? 'text-teal-400' : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/app"
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-teal-400 transition-colors hover:bg-neutral-900 hover:text-teal-300"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
