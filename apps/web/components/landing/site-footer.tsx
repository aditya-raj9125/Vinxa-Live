import Link from 'next/link';
import { Logo } from '@vinxa/ui';

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-2 max-w-sm text-sm text-muted">
            Bot-free meeting notes for people who have another call in two minutes.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <Link href="/privacy" className="hover:text-fg">
            Privacy
          </Link>
          <Link href="/extension" className="hover:text-fg">
            Install
          </Link>
          <Link href="/app" className="hover:text-fg">
            Dashboard
          </Link>
          <span>Track 01 · Escape Velocity 2.0</span>
        </nav>
      </div>
    </footer>
  );
}
