import Link from 'next/link';

const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { label: 'Web Recorder', href: '/app/record' },
      { label: 'Chrome & Edge Extension', href: '/extension' },
      { label: 'Search Notes', href: '/app/search' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: 'Dashboard', href: '/app' },
      { label: 'Connect Extension', href: '/extension/connect' },
      { label: 'Settings & Hotkeys', href: '/app/settings' },
    ],
  },
  {
    heading: 'Legal / Security',
    links: [
      { label: 'Privacy & Consent', href: '/privacy' },
      { label: 'Permanent Deletion', href: '/privacy#deletion' },
    ],
  },
  {
    heading: 'Workflows',
    links: [
      { label: 'Google Meet', href: '/#how-it-works' },
      { label: 'Microsoft Teams', href: '/#how-it-works' },
      { label: 'Zoom Web', href: '/#how-it-works' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="px-4 pb-8 pt-12 sm:px-8 lg:px-10">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-accent/10 p-8 shadow-sm sm:p-12">
        <div className="relative z-10 grid gap-10 lg:grid-cols-[1.2fr_2fr]">
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              When Calls End,
              <br />
              <span className="font-serif font-normal italic text-warn dark:text-accent">
                Vinxa Delivers!
              </span>
            </h2>
            <div>
              <Link
                href="/app"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg"
              >
                Open Dashboard →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading} className="space-y-3">
                <h3 className="text-xs font-semibold text-fg">{col.heading}</h3>
                <ul className="space-y-2 text-xs text-muted">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link href={link.href} className="transition-colors hover:text-fg">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none mt-10 select-none font-display text-5xl font-extrabold tracking-tighter text-fg/[0.05] sm:text-8xl"
        >
          Vinxa Live
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-muted">
        Copyright © 2026 Vinxa Live. Bot-free AI meeting notetaker.
      </p>
    </footer>
  );
}
