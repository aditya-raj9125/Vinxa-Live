import type { Config } from 'tailwindcss';

/**
 * Maps the design tokens from docs/06 §2 to Tailwind utilities.
 * Components must use these utilities (or the CSS variables directly),
 * never hard-coded colour values.
 */
const preset: Partial<Config> = {
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        surface2: 'var(--surface-2)',
        line: 'var(--border)',
        fg: 'var(--text)',
        muted: 'var(--text-muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          ink: 'var(--accent-ink)',
        },
        info: 'var(--info)',
        rec: 'var(--rec)',
        success: 'var(--success)',
        warn: 'var(--warn)',
        navyA: 'var(--navy-a)',
        navyB: 'var(--navy-b)',
      },
      borderRadius: {
        sm: '8px',
        DEFAULT: '12px',
        lg: '20px',
        xl: '28px',
        pill: '9999px',
      },
      fontFamily: {
        display: ['var(--font-display)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', 'ui-serif', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 8px 30px rgb(0 0 0 / 0.08)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'rec-pulse': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.82)' },
        },
        'float-chip': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'rec-pulse': 'rec-pulse 1.2s ease-in-out infinite',
        'float-chip': 'float-chip 6s ease-in-out infinite',
        'fade-up': 'fade-up 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
};

export default preset;
