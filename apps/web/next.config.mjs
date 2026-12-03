/** @type {import('next').NextConfig} */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const isDev = process.env.NODE_ENV !== 'production';

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://vercel.live${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://vercel.live",
  "font-src 'self' https://fonts.gstatic.com https://vercel.live data:",
  `connect-src 'self' ${supabaseUrl} https://*.supabase.co wss://*.supabase.co https://api.deepgram.com wss://api.deepgram.com https://generativelanguage.googleapis.com https://api.groq.com https://vercel.live wss://ws.vercel.live`,
  "img-src 'self' data: blob: https://vercel.live",
  "media-src 'self' blob:",
  "frame-src https://vercel.live",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@vinxa/shared', '@vinxa/ui', '@vinxa/capture-core'],
  serverExternalPackages: ['pdfkit'],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'microphone=(self), display-capture=(self), camera=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
