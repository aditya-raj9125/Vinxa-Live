'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp } from 'lucide-react';

const FAQS = [
  {
    q: 'What is Vinxa Live?',
    a: 'Vinxa Live is a bot-free AI meeting notetaker for Chrome, Edge, and the web. It captures your microphone and meeting tab audio separately, transcribes live in under 2 seconds, and produces grounded decisions and action items.',
  },
  {
    q: 'How does it work without joining as a bot?',
    a: 'Our MV3 extension captures audio directly from your active browser tab using chrome.tabCapture alongside your microphone in an offscreen document — so no extra participant ever enters your Google Meet, Teams, or Zoom-web call.',
  },
  {
    q: 'How do you separate "You" from remote speakers?',
    a: 'Your microphone and the remote meeting tab are streamed on two independent Deepgram Nova-3 connections. Your voice is always labeled "You", while remote speakers are diarized separately.',
  },
  {
    q: 'Is my data private? Can I permanently delete meetings?',
    a: 'Yes. Capture never starts without explicit consent and an always-visible REC pill and toolbar badge. One-click deletion removes all Supabase Storage audio files and cascades all database rows with a deletion receipt.',
  },
  {
    q: 'How do I get started?',
    a: 'Create an account on the dashboard, then either start directly from the Browser Recorder or load the MV3 extension in Chrome/Edge and press Alt+Shift+R in your next call.',
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section id="faq" className="px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
              FAQs
            </h2>
            <p className="mt-1 text-sm text-muted">
              Everything you need to know about bot-free capture
            </p>
          </div>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-medium text-fg transition-colors hover:border-teal-500/50"
          >
            Privacy &amp; Trust <span className="text-teal-600 dark:text-teal-400">→</span>
          </Link>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-line bg-surface transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold text-fg sm:text-base">{item.q}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </button>
                {isOpen ? (
                  <p className="px-5 pb-4 text-sm leading-6 text-muted">{item.a}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
